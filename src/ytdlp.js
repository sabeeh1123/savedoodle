import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import { formatBytes, formatDuration } from './platforms.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const BIN_DIR = path.join(ROOT_DIR, 'bin');
const LOCAL_YTDLP = path.join(
  BIN_DIR,
  process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
);

const YTDLP_RELEASE_URL =
  process.platform === 'win32'
    ? 'https://github.com/yt-dlp/yt-dlp-nightly-builds/releases/latest/download/yt-dlp.exe'
    : 'https://github.com/yt-dlp/yt-dlp-nightly-builds/releases/latest/download/yt-dlp';

let downloadPromise = null;

function commandExists(cmd) {
  return new Promise((resolve) => {
    const child = spawn(cmd, ['--version'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    child.on('error', () => resolve(false));
    child.on('exit', (code) => resolve(code === 0));
  });
}

export async function getYtDlpPath() {
  if (fs.existsSync(LOCAL_YTDLP)) {
    return LOCAL_YTDLP;
  }
  if (await commandExists('yt-dlp')) {
    return 'yt-dlp';
  }
  return null;
}

export async function ensureYtDlp(onStatus) {
  const existing = await getYtDlpPath();
  if (existing) return existing;

  if (!downloadPromise) {
    downloadPromise = (async () => {
      await fsp.mkdir(BIN_DIR, { recursive: true });
      if (onStatus) onStatus('Downloading yt-dlp engine (first run)...');

      const res = await fetch(YTDLP_RELEASE_URL, {
        redirect: 'follow',
        headers: { 'User-Agent': 'MediaLink-Downloader/1.0' },
      });
      if (!res.ok || !res.body) {
        throw new Error(`Failed to download yt-dlp (${res.status})`);
      }

      const tmpPath = `${LOCAL_YTDLP}.tmp`;
      const buffer = Buffer.from(await res.arrayBuffer());
      await fsp.writeFile(tmpPath, buffer);
      if (process.platform !== 'win32') {
        await fsp.chmod(tmpPath, 0o755);
      }
      await fsp.rename(tmpPath, LOCAL_YTDLP);
      return LOCAL_YTDLP;
    })().finally(() => {
      downloadPromise = null;
    });
  }

  return downloadPromise;
}

export async function getEngineStatus() {
  const ytDlp = await getYtDlpPath();
  let ytDlpVersion = null;
  if (ytDlp) {
    ytDlpVersion = await new Promise((resolve) => {
      const child = spawn(ytDlp, ['--version'], { windowsHide: true });
      let out = '';
      child.stdout.on('data', (d) => {
        out += d.toString();
      });
      child.on('error', () => resolve(null));
      child.on('exit', (code) => resolve(code === 0 ? out.trim() : null));
    });
  }

  return {
    ytDlpReady: Boolean(ytDlp),
    ytDlpVersion,
    ffmpegReady: Boolean(ffmpegPath && fs.existsSync(ffmpegPath)),
  };
}

function runYtDlpJson(bin, args, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Metadata lookup timed out.'));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        const msg =
          stderr
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(-3)
            .join(' ') || `yt-dlp exited with code ${code}`;
        reject(new Error(msg));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error('Failed to parse media metadata from yt-dlp.'));
      }
    });
  });
}

function buildFormatOptions(info, platform) {
  const formats = Array.isArray(info.formats) ? info.formats : [];
  const options = [];

  const videoHeights = new Map();
  let bestAudioBytes = 0;

  for (const f of formats) {
    const hasVideo = f.vcodec && f.vcodec !== 'none';
    const hasAudio = f.acodec && f.acodec !== 'none';
    const size = f.filesize || f.filesize_approx || 0;

    if (!hasVideo && hasAudio && size > bestAudioBytes) {
      bestAudioBytes = size;
    }

    if (hasVideo && f.height) {
      const h = Number(f.height);
      const existing = videoHeights.get(h);
      const estimated =
        hasAudio && size ? size : size ? size + bestAudioBytes : 0;
      if (!existing || estimated > existing.bytes) {
        videoHeights.set(h, {
          height: h,
          bytes: estimated,
          ext: f.ext || 'mp4',
        });
      }
    }
  }

  const sortedHeights = [...videoHeights.values()]
    .sort((a, b) => b.height - a.height)
    .filter((v, idx, arr) => {
      if (platform === 'youtube') return v.height >= 240;
      return idx === 0 || v.height !== arr[idx - 1].height;
    });

  options.push({
    id: 'video-best',
    label: 'Best Quality MP4',
    badge: sortedHeights[0] ? `${sortedHeights[0].height}p` : 'HD',
    type: 'video',
    ext: 'mp4',
    mode: 'ytdlp',
    formatSelector:
      'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b',
    sizeLabel: sortedHeights[0]?.bytes ? formatBytes(sortedHeights[0].bytes) : null,
  });

  if (platform === 'youtube') {
    const targetHeights = [2160, 1440, 1080, 720, 480, 360];
    for (const h of targetHeights) {
      const match = sortedHeights.find((v) => v.height === h);
      if (match && !(sortedHeights[0]?.height === h && options.length === 1)) {
        const tag =
          h >= 2160 ? '4K' : h >= 1440 ? '2K' : h >= 720 ? 'HD' : 'SD';
        options.push({
          id: `video-${h}`,
          label: `MP4 ${h}p`,
          badge: tag,
          type: 'video',
          ext: 'mp4',
          mode: 'ytdlp',
          formatSelector: `bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/b[height<=${h}][ext=mp4]/bv*[height<=${h}]+ba/b[height<=${h}]/b`,
          sizeLabel: match.bytes ? formatBytes(match.bytes) : null,
        });
      }
    }
  } else {
    for (const v of sortedHeights.slice(1, 4)) {
      options.push({
        id: `video-${v.height}`,
        label: `MP4 ${v.height}p`,
        badge: v.height >= 720 ? 'HD' : 'SD',
        type: 'video',
        ext: 'mp4',
        mode: 'ytdlp',
        formatSelector: `bv*[height<=${v.height}]+ba/b[height<=${v.height}]/b`,
        sizeLabel: v.bytes ? formatBytes(v.bytes) : null,
      });
    }
  }

  options.push({
    id: 'audio-mp3',
    label: 'Audio MP3',
    badge: 'MP3',
    type: 'audio',
    ext: 'mp3',
    mode: 'ytdlp-audio',
    audioFormat: 'mp3',
    formatSelector: 'ba/b',
    sizeLabel: bestAudioBytes ? formatBytes(bestAudioBytes) : null,
  });

  if (platform === 'youtube' || platform === 'soundcloud') {
    options.push({
      id: 'audio-m4a',
      label: 'Audio M4A',
      badge: 'M4A',
      type: 'audio',
      ext: 'm4a',
      mode: 'ytdlp-audio',
      audioFormat: 'm4a',
      formatSelector: 'ba[ext=m4a]/ba/b',
      sizeLabel: bestAudioBytes ? formatBytes(bestAudioBytes) : null,
    });
  }

  if (info.thumbnail) {
    options.push({
      id: 'cover-thumb',
      label: 'Cover Thumbnail',
      badge: 'JPG',
      type: 'image',
      ext: 'jpg',
      mode: 'direct',
      directUrl: info.thumbnail,
      sizeLabel: null,
    });
  }

  return options;
}

export async function probeWithYtDlp(url, platformInfo, { cookiesPath } = {}) {
  const bin = await ensureYtDlp();
  const args = [
    '--dump-single-json',
    '--no-playlist',
    '--no-warnings',
    '--skip-download',
    '--js-runtimes',
    'node',
  ];
  if (ffmpegPath) {
    args.push('--ffmpeg-location', ffmpegPath);
  }
  if (cookiesPath && fs.existsSync(cookiesPath)) {
    args.push('--cookies', cookiesPath);
  }
  args.push(url);

  const info = await runYtDlpJson(bin, args);

  // Handle multi-item entries (e.g., carousel reel/post)
  if (Array.isArray(info.entries) && info.entries.length > 0) {
    const items = info.entries
      .filter(Boolean)
      .map((entry, idx) => ({
        index: idx + 1,
        title: entry.title || info.title || `${platformInfo.label} #${idx + 1}`,
        thumbnail: entry.thumbnail || info.thumbnail || null,
        duration: formatDuration(entry.duration),
        webpageUrl: entry.webpage_url || entry.url || url,
        formats: buildFormatOptions(entry, platformInfo.platform),
      }));

    return {
      platform: platformInfo.platform,
      platformLabel: platformInfo.label,
      url: info.webpage_url || url,
      title: info.title || `${platformInfo.label} Media`,
      author: info.uploader || info.channel || info.uploader_id || null,
      thumbnail: info.thumbnail || items[0]?.thumbnail || null,
      duration: formatDuration(info.duration),
      mediaType: items.length > 1 ? 'carousel' : 'video',
      formats: items[0]?.formats || [],
      items,
      engine: 'yt-dlp',
    };
  }

  return {
    platform: platformInfo.platform,
    platformLabel: platformInfo.label,
    url: info.webpage_url || url,
    title: info.title || `${platformInfo.label} Video`,
    author: info.uploader || info.channel || info.uploader_id || null,
    thumbnail: info.thumbnail || null,
    duration: formatDuration(info.duration),
    mediaType: 'video',
    formats: buildFormatOptions(info, platformInfo.platform),
    items: [],
    engine: 'yt-dlp',
  };
}

export async function downloadWithYtDlp({
  url,
  formatSelector,
  mode,
  audioFormat,
  clipStart,
  clipEnd,
  outputDir,
  baseName,
  cookiesPath,
  onProgress,
  signal,
}) {
  const bin = await ensureYtDlp();
  await fsp.mkdir(outputDir, { recursive: true });

  const outTemplate = path.join(outputDir, `${baseName}.%(ext)s`);
  const args = [
    '--no-playlist',
    '--no-warnings',
    '--newline',
    '--progress',
    '--js-runtimes',
    'node',
    '-o',
    outTemplate,
  ];

  if (ffmpegPath) {
    args.push('--ffmpeg-location', ffmpegPath);
  }
  if (cookiesPath && fs.existsSync(cookiesPath)) {
    args.push('--cookies', cookiesPath);
  }
  if (clipStart || clipEnd) {
    const startPart = clipStart || '0';
    const endPart = clipEnd || 'inf';
    args.push('--download-sections', `*${startPart}-${endPart}`);
    args.push('--force-keyframes-at-cuts');
  }

  if (mode === 'ytdlp-audio') {
    args.push('-f', formatSelector || 'ba/b', '-x', '--audio-format', audioFormat || 'mp3', '--audio-quality', '0');
  } else {
    args.push('-f', formatSelector || 'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b', '--merge-output-format', 'mp4');
  }

  args.push(url);

  await new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true });
    let stderr = '';

    const onAbort = () => {
      child.kill('SIGKILL');
      reject(new Error('Download cancelled.'));
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const handleLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;

      const dlMatch = trimmed.match(
        /\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+~?\s*([^\s]+)(?:\s+at\s+([^\s]+))?(?:\s+ETA\s+([^\s]+))?/i
      );
      if (dlMatch) {
        onProgress?.({
          stage: 'downloading',
          percent: Math.min(99, Math.round(parseFloat(dlMatch[1]))),
          totalSize: dlMatch[2],
          speed: dlMatch[3] || null,
          eta: dlMatch[4] || null,
        });
        return;
      }

      if (trimmed.startsWith('[Merger]') || trimmed.startsWith('[ExtractAudio]') || trimmed.startsWith('[Fixup')) {
        onProgress?.({
          stage: 'processing',
          percent: 96,
          message: 'Merging & finalizing media with FFmpeg...',
        });
      }
    };

    let buf = '';
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const l of lines) handleLine(l);
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      signal?.removeEventListener('abort', onAbort);
      reject(err);
    });

    child.on('exit', (code) => {
      signal?.removeEventListener('abort', onAbort);
      if (buf) handleLine(buf);
      if (code !== 0) {
        const msg =
          stderr
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(-3)
            .join(' ') || `Download failed (code ${code})`;
        reject(new Error(msg));
        return;
      }
      resolve();
    });
  });

  const files = await fsp.readdir(outputDir);
  const candidate = files
    .map((f) => ({
      name: f,
      fullPath: path.join(outputDir, f),
      stat: fs.statSync(path.join(outputDir, f)),
    }))
    .filter((f) => f.stat.isFile() && !f.name.endsWith('.part') && !f.name.endsWith('.ytdl'))
    .sort((a, b) => b.stat.size - a.stat.size)[0];

  if (!candidate) {
    throw new Error('Download completed, but output file was not found.');
  }

  return candidate.fullPath;
}
