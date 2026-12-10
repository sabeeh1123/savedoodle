import { formatBytes, formatDuration } from '../platforms.js';

function extractYouTubeId(rawUrl) {
  const parsed = new URL(rawUrl);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    return parsed.pathname.split('/').filter(Boolean)[0] || null;
  }
  const v = parsed.searchParams.get('v');
  if (v) return v;
  const match = parsed.pathname.match(/\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{6,})/);
  return match ? match[1] : null;
}

async function fetchInnertubePlayer(videoId) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)',
    },
    body: JSON.stringify({
      videoId,
      context: {
        client: {
          clientName: 'IOS',
          clientVersion: '19.29.1',
          deviceMake: 'Apple',
          deviceModel: 'iPhone16,2',
          hl: 'en',
          gl: 'US',
          osName: 'iOS',
          osVersion: '17.5.1.21F90',
        },
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`YouTube player returned HTTP ${res.status}`);
  }
  return res.json();
}

export async function extractYouTubeServerless(rawUrl, platformInfo) {
  const videoId = extractYouTubeId(rawUrl);
  if (!videoId) {
    throw new Error('Could not find a valid video ID in this YouTube link.');
  }

  const data = await fetchInnertubePlayer(videoId);
  const status = data?.playabilityStatus?.status;
  if (status && status !== 'OK') {
    const reason = data?.playabilityStatus?.reason || `Playability status: ${status}`;
    throw new Error(
      `Serverless extractor blocked (${reason}). Connect your local yt-dlp backend URL in Engine & Cookies for full YouTube support.`
    );
  }

  const details = data?.videoDetails || {};
  const streaming = data?.streamingData || {};
  const muxed = Array.isArray(streaming.formats) ? streaming.formats : [];
  const adaptive = Array.isArray(streaming.adaptiveFormats) ? streaming.adaptiveFormats : [];

  const formats = [];
  const seenLabels = new Set();

  for (const f of [...muxed].sort((a, b) => (b.height || 0) - (a.height || 0))) {
    if (!f.url) continue;
    const h = f.height ? `${f.height}p` : 'SD';
    const label = `MP4 ${h}`;
    if (seenLabels.has(label)) continue;
    seenLabels.add(label);
    formats.push({
      id: `yt-mux-${f.itag || h}`,
      label,
      badge: f.height >= 720 ? 'HD' : 'MP4',
      type: 'video',
      ext: 'mp4',
      mode: 'direct',
      directUrl: f.url,
      sizeLabel: f.contentLength ? formatBytes(Number(f.contentLength)) : null,
    });
  }

  const audioFormat = adaptive
    .filter((f) => f.url && String(f.mimeType || '').startsWith('audio/mp4'))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];

  if (audioFormat?.url) {
    formats.push({
      id: 'yt-audio-m4a',
      label: 'Audio M4A',
      badge: 'M4A',
      type: 'audio',
      ext: 'm4a',
      mode: 'direct',
      directUrl: audioFormat.url,
      sizeLabel: audioFormat.contentLength
        ? formatBytes(Number(audioFormat.contentLength))
        : null,
    });
  }

  const thumbs = details?.thumbnail?.thumbnails || [];
  const bestThumb =
    thumbs[thumbs.length - 1]?.url ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  if (bestThumb) {
    formats.push({
      id: 'yt-cover-jpg',
      label: 'Cover Thumbnail',
      badge: 'JPG',
      type: 'image',
      ext: 'jpg',
      mode: 'direct',
      directUrl: bestThumb,
      sizeLabel: null,
    });
  }

  if (formats.length === 0) {
    throw new Error(
      'No direct streams returned in serverless mode. Connect a local yt-dlp backend URL in Engine & Cookies.'
    );
  }

  return {
    platform: 'youtube',
    platformLabel: platformInfo.label,
    url: rawUrl,
    title: details.title || 'YouTube Video',
    author: details.author || null,
    thumbnail: bestThumb,
    duration: formatDuration(Number(details.lengthSeconds)),
    mediaType: 'video',
    formats,
    items: [],
    engine: 'netlify-serverless',
  };
}
