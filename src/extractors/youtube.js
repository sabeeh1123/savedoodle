import { formatBytes, formatDuration } from '../platforms.js';

const YOUTUBE_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ANDROID_CLIENT = {
  clientName: 'ANDROID',
  clientVersion: '20.10.40',
  deviceMake: 'Google',
  deviceModel: 'Pixel 8',
  osName: 'Android',
  osVersion: '14',
  androidSdkVersion: 34,
  platform: 'MOBILE',
  clientFormFactor: 'SMALL_FORM_FACTOR',
  userAgent:
    'com.google.android.youtube/20.10.40 (Linux; U; Android 14; en_US; Pixel 8 Build/AP2A.240905.003) gzip',
};
const IOS_CLIENT = {
  clientName: 'IOS',
  clientVersion: '20.10.4',
  deviceMake: 'Apple',
  deviceModel: 'iPhone16,2',
  osName: 'iOS',
  osVersion: '18.5.0.22F76',
  platform: 'MOBILE',
  clientFormFactor: 'SMALL_FORM_FACTOR',
  userAgent: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_5 like Mac OS X;)',
};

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

function extractJsonValue(source, key) {
  const marker = `"${key}":`;
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) return null;

  let start = markerIndex + marker.length;
  while (/\s/.test(source[start] || '')) start += 1;

  if (source[start] === '"') {
    let end = start + 1;
    while (end < source.length) {
      if (source[end] === '\\') {
        end += 2;
        continue;
      }
      if (source[end] === '"') break;
      end += 1;
    }
    return JSON.parse(source.slice(start, end + 1));
  }

  if (source[start] !== '{' && source[start] !== '[') return null;

  const stack = [];
  let inString = false;
  for (let i = start; i < source.length; i += 1) {
    const char = source[i];
    if (inString) {
      if (char === '\\') i += 1;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      stack.push('}');
    } else if (char === '[') {
      stack.push(']');
    } else if (char === '}' || char === ']') {
      if (stack.pop() !== char) return null;
      if (stack.length === 0) return JSON.parse(source.slice(start, i + 1));
    }
  }
  return null;
}

async function fetchInnertubePlayer(videoId) {
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const page = await fetch(watchUrl, {
    headers: {
      'User-Agent': YOUTUBE_USER_AGENT,
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  if (!page.ok) {
    throw new Error(`YouTube watch page returned HTTP ${page.status}`);
  }

  const html = await page.text();
  const apiKey = extractJsonValue(html, 'INNERTUBE_API_KEY');
  const context = extractJsonValue(html, 'INNERTUBE_CONTEXT');
  const client = context?.client;
  if (!apiKey || !client?.clientVersion || !client?.userAgent) {
    throw new Error('YouTube did not provide the player configuration.');
  }

  const playerUrl = new URL('https://www.youtube.com/youtubei/v1/player');
  playerUrl.searchParams.set('key', apiKey);
  playerUrl.searchParams.set('prettyPrint', 'false');
  const playerClients = [
    { ...client, ...ANDROID_CLIENT },
    { ...client, ...IOS_CLIENT },
    client,
  ];
  const clientNames = { WEB: '1', ANDROID: '3', IOS: '5' };
  let lastError = null;
  let botCheckDetected = false;

  for (const playerClient of playerClients) {
    const res = await fetch(playerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Youtube-Client-Name': clientNames[playerClient.clientName] || '1',
        'X-Youtube-Client-Version': playerClient.clientVersion,
        'User-Agent': playerClient.userAgent,
        Origin: 'https://www.youtube.com',
        Referer: watchUrl,
      },
      body: JSON.stringify({
        videoId,
        context: { ...context, client: playerClient },
      }),
    });

    if (!res.ok) {
      lastError = new Error(
        `YouTube player returned HTTP ${res.status} for ${playerClient.clientName}`
      );
      continue;
    }

    const data = await res.json();
    const status = data?.playabilityStatus?.status;
    if (status === 'OK') return data;

    const reason =
      data?.playabilityStatus?.reason || `Playability status: ${status || 'unknown'}`;
    if (/sign in to confirm.*not a bot/i.test(reason)) {
      botCheckDetected = true;
    }
    lastError = new Error(
      `YouTube player blocked ${playerClient.clientName} extraction (${reason})`
    );
  }

  if (botCheckDetected) {
    throw new Error(
      'YouTube is blocking requests from this Netlify function with a bot check. Set BACKEND_API_URL to a hosted yt-dlp backend, or connect one in Engine & Cookies.'
    );
  }

  throw lastError || new Error('YouTube player did not return downloadable streams.');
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

  for (const f of [...muxed, ...adaptive]
    .filter((format) => format.url && format.mimeType?.startsWith('video/mp4'))
    .sort((a, b) => (b.height || 0) - (a.height || 0))) {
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

  if (!formats.length) {
    throw new Error(
      'YouTube did not return downloadable streams. Try again later or connect a yt-dlp backend.'
    );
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
