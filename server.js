import fs from 'node:fs';
import fsp from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  extractInstagramFallback,
  extractInstagramWithFastSocial,
  formatInstagramExtractionError,
} from './src/extractors/instagram.js';
import { extractPinterestPin } from './src/extractors/pinterest.js';
import { extractYouTubeServerless } from './src/extractors/youtube.js';
import { jobManager, streamFileResponse } from './src/jobs.js';
import { detectPlatform, sanitizeFilename, sanitizeTimestamp } from './src/platforms.js';
import { ensureYtDlp, getEngineStatus, probeWithYtDlp } from './src/ytdlp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(__dirname, 'web');
const COOKIES_DIR = path.join(__dirname, '.cookies');
const COOKIES_FILE = path.join(COOKIES_DIR, 'cookies.txt');
const PORT = Number(process.env.PORT) || 3456;

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});
app.use(express.static(WEB_DIR));

function getActiveCookiesPath() {
  return fs.existsSync(COOKIES_FILE) ? COOKIES_FILE : null;
}

function isPrivateOrLocalHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h === '::1') return true;
  if (net.isIP(h)) {
    if (h.startsWith('127.') || h.startsWith('10.') || h.startsWith('192.168.') || h.startsWith('169.254.')) {
      return true;
    }
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
    if (h === '0.0.0.0' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

function validateRemoteMediaUrl(raw) {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Invalid media protocol');
  }
  if (isPrivateOrLocalHost(parsed.hostname)) {
    throw new Error('Blocked local or private host');
  }
  return parsed.toString();
}

app.get('/api/health', async (_req, res) => {
  const engine = await getEngineStatus();
  res.json({
    ok: true,
    engine,
    hasCookies: Boolean(getActiveCookiesPath()),
  });
});

app.post('/api/engine/init', async (_req, res) => {
  try {
    await ensureYtDlp();
    const engine = await getEngineStatus();
    res.json({ ok: true, engine });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to initialize yt-dlp' });
  }
});

app.get('/api/cookies', (_req, res) => {
  res.json({ hasCookies: Boolean(getActiveCookiesPath()) });
});

app.post('/api/cookies', async (req, res) => {
  try {
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content) {
      res.status(400).json({ error: 'Cookies text cannot be empty.' });
      return;
    }
    await fsp.mkdir(COOKIES_DIR, { recursive: true });
    await fsp.writeFile(COOKIES_FILE, content, 'utf8');
    res.json({ ok: true, hasCookies: true });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to save cookies.' });
  }
});

app.delete('/api/cookies', async (_req, res) => {
  try {
    await fsp.rm(COOKIES_FILE, { force: true });
    res.json({ ok: true, hasCookies: false });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to clear cookies.' });
  }
});

app.post('/api/resolve', async (req, res) => {
  try {
    const platformInfo = detectPlatform(req.body?.url);
    const cookiesPath = getActiveCookiesPath();

    let result = null;
    if (platformInfo.platform === 'pinterest') {
      try {
        result = await extractPinterestPin(platformInfo.url);
      } catch (pinErr) {
        try {
          result = await probeWithYtDlp(platformInfo.url, platformInfo, { cookiesPath });
        } catch {
          throw pinErr;
        }
      }
    } else if (platformInfo.platform === 'instagram') {
      let fastSocialError = null;
      const fastSocialKey = process.env.FASTSOCIAL_API_KEY?.trim();

      if (fastSocialKey) {
        try {
          result = await extractInstagramWithFastSocial(
            platformInfo.url,
            platformInfo,
            fastSocialKey
          );
        } catch (err) {
          fastSocialError = err;
        }
      }

      if (!result) {
        try {
          result = await probeWithYtDlp(platformInfo.url, platformInfo, { cookiesPath });
        } catch (ytErr) {
          try {
            result = await extractInstagramFallback(platformInfo.url, platformInfo);
          } catch (fallbackErr) {
            const extractionError = formatInstagramExtractionError(ytErr, fallbackErr);
            if (fastSocialError) {
              throw new Error(
                `FastSocial lookup failed: ${fastSocialError.message}. ${extractionError.message}`
              );
            }
            throw extractionError;
          }
        }
      }
    } else if (platformInfo.platform === 'youtube') {
      try {
        result = await probeWithYtDlp(platformInfo.url, platformInfo, { cookiesPath });
      } catch (ytDlpError) {
        try {
          result = await extractYouTubeServerless(platformInfo.url, platformInfo);
        } catch (playerError) {
          throw new Error(
            `yt-dlp failed: ${ytDlpError.message}. YouTube player API fallback failed: ${playerError.message}`
          );
        }
      }
    } else {
      result = await probeWithYtDlp(platformInfo.url, platformInfo, { cookiesPath });
    }

    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err?.message || 'Unable to resolve media from this link.',
    });
  }
});

app.post('/api/jobs', (req, res) => {
  try {
    const { url, title, formatSelector, mode, audioFormat, clipStart, clipEnd, ext } = req.body || {};
    const platformInfo = detectPlatform(url);
    const job = jobManager.create({
      url: platformInfo.url,
      title,
      formatSelector,
      mode,
      audioFormat,
      clipStart: sanitizeTimestamp(clipStart),
      clipEnd: sanitizeTimestamp(clipEnd),
      ext,
      cookiesPath: getActiveCookiesPath(),
    });
    res.status(201).json(jobManager.serialize(job));
  } catch (err) {
    res.status(400).json({ error: err?.message || 'Failed to start download job.' });
  }
});

app.get('/api/jobs/:id/events', (req, res) => {
  const ok = jobManager.subscribe(req.params.id, res);
  if (!ok) {
    res.status(404).json({ error: 'Job not found.' });
  }
});

app.get('/api/jobs/:id/file', (req, res) => {
  const job = jobManager.get(req.params.id);
  if (!job || job.status !== 'ready' || !job.filePath) {
    res.status(404).json({ error: 'File is not ready or has expired.' });
    return;
  }
  streamFileResponse(req, res, job.filePath, job.filename, () => {
    setTimeout(() => jobManager.cleanup(job.id), 30_000);
  });
});

app.delete('/api/jobs/:id', (req, res) => {
  const ok = jobManager.cancel(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Job not found.' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/proxy-download', async (req, res) => {
  try {
    const targetUrl = validateRemoteMediaUrl(String(req.query.url || ''));
    const filename = sanitizeFilename(String(req.query.filename || 'media'), 'media');
    const ext = String(req.query.ext || 'mp4').replace(/[^a-z0-9]/gi, '') || 'mp4';

    const upstream = await fetch(targetUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    });

    if (!upstream.ok || !upstream.body) {
      res.status(502).json({ error: `Upstream media host returned ${upstream.status}` });
      return;
    }

    const fullFilename = `${filename}.${ext}`;
    const safeFallback = fullFilename.replace(/[^\x20-\x7E]/g, '_');
    const encoded = encodeURIComponent(fullFilename);

    const len = upstream.headers.get('content-length');
    if (len) res.setHeader('Content-Length', len);
    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') || 'application/octet-stream'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFallback}"; filename*=UTF-8''${encoded}`
    );

    const nodeStream = Readable.fromWeb(upstream.body);
    req.on('close', () => nodeStream.destroy());
    nodeStream.pipe(res);
  } catch (err) {
    res.status(400).json({ error: err?.message || 'Failed to download media.' });
  }
});

app.get('/api/thumbnail', async (req, res) => {
  try {
    const targetUrl = validateRemoteMediaUrl(String(req.query.url || ''));
    const upstream = await fetch(targetUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    });
    if (!upstream.ok || !upstream.body) {
      res.status(404).end();
      return;
    }
    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') || 'image/jpeg'
    );
    res.setHeader('Cache-Control', 'public, max-age=3600');
    const nodeStream = Readable.fromWeb(upstream.body);
    req.on('close', () => nodeStream.destroy());
    nodeStream.pipe(res);
  } catch {
    res.status(400).end();
  }
});

app.listen(PORT, () => {
  console.log(`MediaLink Downloader running at http://localhost:${PORT}`);
  // Warm up yt-dlp in background if not yet present
  ensureYtDlp().catch(() => {});
});
