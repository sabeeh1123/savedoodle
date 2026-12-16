import net from 'node:net';
import { Buffer } from 'node:buffer';
import express from 'express';
import {
  extractInstagramFallback,
  extractInstagramWithFastSocial,
} from '../src/extractors/instagram.js';
import { extractPinterestPin } from '../src/extractors/pinterest.js';
import { extractYouTubeServerless } from '../src/extractors/youtube.js';
import { detectPlatform, sanitizeFilename } from '../src/platforms.js';

const app = express();
app.use(express.json({ limit: '1mb' }));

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

function getBackendApiUrl() {
  const url = process.env.BACKEND_API_URL || process.env.VITE_BACKEND_API_URL || '';
  return url.replace(/\/+$/, '');
}

function isPrivateOrLocalHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h === '::1') return true;
  if (net.isIP(h)) {
    if (
      h.startsWith('127.') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.')
    ) {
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
  const backend = getBackendApiUrl();
  if (backend) {
    try {
      const upstream = await fetch(`${backend}/api/health`);
      if (upstream.ok) {
        const data = await upstream.json();
        res.json({
          ok: true,
          mode: 'vercel-proxied',
          backendUrl: backend,
          engine: data.engine || {},
          hasCookies: data.hasCookies || false,
        });
        return;
      }
    } catch {
      // Fallback if backend is unreachable
    }
  }

  res.json({
    ok: true,
    mode: 'vercel-serverless',
    backendUrl: backend || null,
    engine: {
      ytDlpReady: false,
      ytDlpVersion: null,
      ffmpegReady: false,
    },
    hasCookies: false,
  });
});

app.post('/api/resolve', async (req, res) => {
  try {
    const platformInfo = detectPlatform(req.body?.url);
    const backend = getBackendApiUrl();

    if (platformInfo.platform === 'pinterest') {
      const result = await extractPinterestPin(platformInfo.url);
      res.json(result);
      return;
    }

    if (platformInfo.platform === 'instagram') {
      let fastSocialError = null;
      const fastSocialKey = process.env.FASTSOCIAL_API_KEY?.trim();

      if (fastSocialKey) {
        try {
          const result = await extractInstagramWithFastSocial(
            platformInfo.url,
            platformInfo,
            fastSocialKey
          );
          res.json(result);
          return;
        } catch (err) {
          fastSocialError = err;
        }
      }

      try {
        const result = await extractInstagramFallback(platformInfo.url, platformInfo);
        res.json(result);
        return;
      } catch (err) {
        if (!backend) {
          if (fastSocialError) {
            throw new Error(
              `FastSocial lookup failed: ${fastSocialError.message}. Instagram embed fallback failed: ${err.message}`
            );
          }
          throw err;
        }
      }
    }

    if (platformInfo.platform === 'youtube') {
      try {
        const result = await extractYouTubeServerless(platformInfo.url, platformInfo);
        res.json(result);
        return;
      } catch (err) {
        if (!backend) throw err;
      }
    }

    if (backend) {
      const upstream = await fetch(`${backend}/api/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body),
      });
      const data = await upstream.json();
      res.status(upstream.status).json(data);
      return;
    }

    res.status(400).json({
      error: `${platformInfo.label} requires full backend engine. Connect BACKEND_API_URL in Vercel Environment Variables or Engine & Cookies.`,
    });
  } catch (err) {
    res.status(400).json({
      error: err?.message || 'Unable to resolve media from this link.',
    });
  }
});

app.post('/api/jobs', async (req, res) => {
  const backend = getBackendApiUrl();
  if (!backend) {
    res.status(400).json({
      error: 'Async download jobs require a backend server. Configure BACKEND_API_URL in Vercel Environment Variables.',
    });
    return;
  }
  try {
    const upstream = await fetch(`${backend}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
    });
    const data = await upstream.json();
    res.status(upstream.status).json(data);
  } catch (err) {
    res.status(502).json({ error: err?.message || 'Backend API unreachable.' });
  }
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

    if (!upstream.ok) {
      res.status(502).json({ error: `Upstream media host returned ${upstream.status}` });
      return;
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    // Vercel serverless responses cap at 4.5 MB; redirect larger files directly
    if (contentLength > 4 * 1024 * 1024) {
      res.redirect(302, targetUrl);
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > 4 * 1024 * 1024) {
      res.redirect(302, targetUrl);
      return;
    }

    const fullFilename = `${filename}.${ext}`;
    const safeFallback = fullFilename.replace(/[^\x20-\x7E]/g, '_');
    const encoded = encodeURIComponent(fullFilename);

    res.setHeader('Content-Length', buf.length);
    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') || 'application/octet-stream'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFallback}"; filename*=UTF-8''${encoded}`
    );
    res.status(200).send(buf);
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
    if (!upstream.ok) {
      res.status(404).end();
      return;
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') || 'image/jpeg'
    );
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(buf);
  } catch {
    res.status(400).end();
  }
});

export default app;
