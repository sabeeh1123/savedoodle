import * as cheerio from 'cheerio';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

function extractShortcode(rawUrl) {
  const parsed = new URL(rawUrl);
  const match = parsed.pathname.match(/\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

function unescapeUrl(str) {
  if (!str) return null;
  return str
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&');
}

function instagramCdnUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.toLowerCase();
    const isInstagramCdn =
      host === 'cdninstagram.com' ||
      host.endsWith('.cdninstagram.com') ||
      host === 'fbcdn.net' ||
      host.endsWith('.fbcdn.net');

    return url.protocol === 'https:' && isInstagramCdn ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function extractInstagramWithFastSocial(rawUrl, platformInfo, apiKey) {
  if (!apiKey?.trim()) {
    throw new Error('FastSocial API key is not configured.');
  }

  const shortcode = extractShortcode(rawUrl);
  if (!shortcode) {
    throw new Error('Could not read the Instagram post shortcode.');
  }

  const endpoint = new URL('https://data.fastsocial.co/v1/media');
  endpoint.searchParams.set('shortcode', shortcode);

  const response = await fetch(endpoint, {
    headers: {
      Accept: 'application/json',
      'X-API-Key': apiKey.trim(),
    },
    signal: AbortSignal.timeout(30_000),
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`FastSocial returned invalid JSON (HTTP ${response.status}).`);
  }

  if (!response.ok || payload?.ok !== true) {
    const code = payload?.error?.code;
    const message = payload?.error?.message;
    const detail = message || code || 'Unexpected API response.';
    throw new Error(`FastSocial API failed (HTTP ${response.status}): ${detail}`);
  }

  const files = Array.isArray(payload.data?.files)
    ? payload.data.files
        .filter((file) => file?.type === 'video' || file?.type === 'image')
        .map((file) => ({
          type: file.type,
          url: instagramCdnUrl(file.url),
          thumbnail: instagramCdnUrl(file.thumbnail_url),
        }))
        .filter((file) => file.url)
    : [];

  if (files.length === 0) {
    throw new Error('FastSocial returned no usable Instagram CDN media URLs.');
  }

  const videoCount = files.filter((file) => file.type === 'video').length;
  const formats = files.map((file, index) => {
    const ext = file.type === 'video' ? 'mp4' : 'jpg';
    const label =
      file.type === 'video'
        ? videoCount === 1
          ? 'Reel / Video MP4'
          : `Video ${index + 1} MP4`
        : `Image ${index + 1} JPG`;

    return {
      id: `ig-fast-social-${index + 1}`,
      label,
      badge: ext.toUpperCase(),
      type: file.type,
      ext,
      mode: 'direct',
      directUrl: file.url,
      sizeLabel: null,
    };
  });

  return {
    platform: 'instagram',
    platformLabel: platformInfo.label,
    url: rawUrl,
    title: `${platformInfo.label} ${shortcode || ''}`.trim(),
    author: payload.data.owner_username || null,
    thumbnail: files.find((file) => file.thumbnail)?.thumbnail ||
      files.find((file) => file.type === 'image')?.url ||
      null,
    duration: null,
    mediaType: videoCount > 0 ? 'video' : 'image',
    formats,
    items: [],
    engine: 'fastsocial',
  };
}

export function formatInstagramExtractionError(ytDlpError, fallbackError) {
  if (!/(?:No video formats found|There is no video in this post)/i.test(ytDlpError?.message || '')) {
    return ytDlpError;
  }

  const reason =
    fallbackError?.message ||
    'Instagram may require sign-in, the post may be private, or it may not contain a video.';
  return new Error(`Instagram could not find playable video formats. ${reason}`);
}

export async function extractInstagramFallback(rawUrl, platformInfo) {
  const shortcode = extractShortcode(rawUrl);
  const targetUrls = [];

  if (shortcode) {
    targetUrls.push(`https://www.instagram.com/p/${shortcode}/embed/captioned/`);
    targetUrls.push(`https://www.instagram.com/reel/${shortcode}/embed/`);
  }
  targetUrls.push(rawUrl);

  let lastErr = null;
  for (const target of targetUrls) {
    try {
      const res = await fetch(target, {
        redirect: 'follow',
        headers: HEADERS,
      });
      if (!res.ok) {
        lastErr = new Error(`Instagram returned HTTP ${res.status}`);
        continue;
      }
      const html = await res.text();
      const $ = cheerio.load(html);

      const videoCandidates = new Set();
      const imageCandidates = new Set();

      const ogVideo = $('meta[property="og:video"]').attr('content');
      if (ogVideo) videoCandidates.add(unescapeUrl(ogVideo));

      const ogImage = $('meta[property="og:image"]').attr('content');
      if (ogImage) imageCandidates.add(unescapeUrl(ogImage));

      $('video source, video').each((_, el) => {
        const src = $(el).attr('src');
        if (src && src.startsWith('http')) videoCandidates.add(unescapeUrl(src));
      });

      $('img.EmbeddedMediaImage').each((_, el) => {
        const src = $(el).attr('src');
        if (src && src.startsWith('http')) imageCandidates.add(unescapeUrl(src));
      });

      const videoRegexMatches = html.match(/"video_url"\s*:\s*"([^"]+)"/g) || [];
      for (const m of videoRegexMatches) {
        const val = m.match(/"video_url"\s*:\s*"([^"]+)"/)?.[1];
        if (val) videoCandidates.add(unescapeUrl(val));
      }

      const displayRegexMatches = html.match(/"display_url"\s*:\s*"([^"]+)"/g) || [];
      for (const m of displayRegexMatches) {
        const val = m.match(/"display_url"\s*:\s*"([^"]+)"/)?.[1];
        if (val) imageCandidates.add(unescapeUrl(val));
      }

      const videos = [...videoCandidates].filter(Boolean);
      const images = [...imageCandidates].filter(Boolean);

      if (videos.length === 0 && images.length === 0) {
        continue;
      }

      const title =
        $('meta[property="og:title"]').attr('content') ||
        $('.Caption').text().trim().slice(0, 90) ||
        `${platformInfo.label} ${shortcode || ''}`.trim();

      const author =
        $('.UsernameText').first().text().trim() ||
        null;

      const formats = [];
      if (videos.length > 0) {
        formats.push({
          id: 'ig-video-best',
          label: 'Reel / Video MP4',
          badge: 'MP4',
          type: 'video',
          ext: 'mp4',
          mode: 'direct',
          directUrl: videos[0],
          sizeLabel: null,
        });
      }
      if (images.length > 0) {
        formats.push({
          id: 'ig-image-best',
          label: videos.length > 0 ? 'Cover Image JPG' : 'Post Image JPG',
          badge: 'JPG',
          type: 'image',
          ext: 'jpg',
          mode: 'direct',
          directUrl: images[0],
          sizeLabel: null,
        });
      }

      return {
        platform: 'instagram',
        platformLabel: platformInfo.label,
        url: rawUrl,
        title,
        author,
        thumbnail: images[0] || null,
        duration: null,
        mediaType: videos.length > 0 ? 'video' : 'image',
        formats,
        items: [],
        engine: 'instagram-embed',
      };
    } catch (err) {
      lastErr = err;
    }
  }

  throw (
    lastErr ||
    new Error(
      'Instagram blocked anonymous extraction for this link. Check that the post is public, or provide cookies only on a private backend you control.'
    )
  );
}
