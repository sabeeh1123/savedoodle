import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { sanitizeFilename } from './platforms.js';
import { downloadWithYtDlp } from './ytdlp.js';

const TEMP_ROOT = path.join(os.tmpdir(), 'medialink-downloader');
const JOB_TTL_MS = 15 * 60 * 1000;

class JobManager {
  constructor() {
    this.jobs = new Map();
  }

  get(id) {
    return this.jobs.get(id) || null;
  }

  create({ url, title, formatSelector, mode, audioFormat, clipStart, clipEnd, ext, cookiesPath }) {
    const id = crypto.randomUUID();
    const jobDir = path.join(TEMP_ROOT, id);
    const controller = new AbortController();

    const job = {
      id,
      url,
      title: sanitizeFilename(title, 'media'),
      ext: ext || 'mp4',
      jobDir,
      filePath: null,
      filename: `${sanitizeFilename(title, 'media')}.${ext || 'mp4'}`,
      status: 'queued',
      progress: { stage: 'queued', percent: 0, message: 'Starting download...' },
      error: null,
      subscribers: new Set(),
      controller,
      cleanupTimer: null,
      createdAt: Date.now(),
    };

    this.jobs.set(id, job);
    this._run(job, { formatSelector, mode, audioFormat, clipStart, clipEnd, cookiesPath });
    return job;
  }

  subscribe(id, res) {
    const job = this.jobs.get(id);
    if (!job) return false;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (event, payload) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    send('status', this.serialize(job));
    if (job.status === 'ready' || job.status === 'error' || job.status === 'cancelled') {
      res.end();
      return true;
    }

    job.subscribers.add(send);
    res.on('close', () => {
      job.subscribers.delete(send);
    });
    return true;
  }

  serialize(job) {
    return {
      id: job.id,
      status: job.status,
      progress: job.progress,
      filename: job.filename,
      error: job.error,
      downloadUrl: job.status === 'ready' ? `/api/jobs/${job.id}/file` : null,
    };
  }

  _emit(job, event = 'status') {
    const payload = this.serialize(job);
    for (const send of job.subscribers) {
      try {
        send(event, payload);
      } catch {
        // Ignore broken SSE client
      }
    }
    if (job.status === 'ready' || job.status === 'error' || job.status === 'cancelled') {
      job.subscribers.clear();
    }
  }

  async _run(job, { formatSelector, mode, audioFormat, clipStart, clipEnd, cookiesPath }) {
    try {
      job.status = 'running';
      job.progress = {
        stage: 'downloading',
        percent: 2,
        message: 'Fetching media streams...',
      };
      this._emit(job);

      const filePath = await downloadWithYtDlp({
        url: job.url,
        formatSelector,
        mode,
        audioFormat,
        clipStart,
        clipEnd,
        outputDir: job.jobDir,
        baseName: job.title,
        cookiesPath,
        signal: job.controller.signal,
        onProgress: (p) => {
          job.progress = {
            ...p,
            message:
              p.message ||
              (p.speed
                ? `Downloading ${p.percent}% (${p.speed}${p.eta ? ` · ETA ${p.eta}` : ''})`
                : `Downloading ${p.percent}%...`),
          };
          this._emit(job);
        },
      });

      const actualExt = path.extname(filePath).replace(/^\./, '') || job.ext;
      job.filePath = filePath;
      job.filename = `${job.title}.${actualExt}`;
      job.status = 'ready';
      job.progress = {
        stage: 'ready',
        percent: 100,
        message: 'Ready to save!',
      };
      this._emit(job);
      this._scheduleCleanup(job.id);
    } catch (err) {
      if (job.controller.signal.aborted) {
        job.status = 'cancelled';
        job.error = 'Download cancelled.';
      } else {
        job.status = 'error';
        job.error = err?.message || 'Download failed.';
      }
      this._emit(job);
      this._scheduleCleanup(job.id, 30_000);
    }
  }

  cancel(id) {
    const job = this.jobs.get(id);
    if (!job) return false;
    job.controller.abort();
    job.status = 'cancelled';
    this._emit(job);
    this._scheduleCleanup(id, 5_000);
    return true;
  }

  _scheduleCleanup(id, delayMs = JOB_TTL_MS) {
    const job = this.jobs.get(id);
    if (!job) return;
    if (job.cleanupTimer) clearTimeout(job.cleanupTimer);
    job.cleanupTimer = setTimeout(() => this.cleanup(id), delayMs);
  }

  async cleanup(id) {
    const job = this.jobs.get(id);
    if (!job) return;
    if (job.cleanupTimer) clearTimeout(job.cleanupTimer);
    this.jobs.delete(id);
    try {
      await fsp.rm(job.jobDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

export const jobManager = new JobManager();

export function streamFileResponse(req, res, filePath, filename, onFinished) {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Downloaded file expired or missing.' });
    return;
  }

  const stat = fs.statSync(filePath);
  const safeFallback = filename.replace(/[^\x20-\x7E]/g, '_');
  const encoded = encodeURIComponent(filename);

  res.setHeader('Content-Length', stat.size);
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${safeFallback}"; filename*=UTF-8''${encoded}`
  );

  const stream = fs.createReadStream(filePath);
  stream.on('close', () => {
    if (onFinished) onFinished();
  });
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
  });
  req.on('close', () => stream.destroy());
  stream.pipe(res);
}
