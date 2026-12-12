function unwrapInstagramLoginRedirect(parsed) {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'instagram.com' || !/^\/accounts\/login\/?$/i.test(parsed.pathname)) {
    return parsed;
  }

  let next = parsed.searchParams.get('next');
  const instagramHosts = new Set(['instagram.com', 'm.instagram.com', 'instagr.am']);
  const mediaPath = /^\/(?:reel|reels|p|tv)\/[A-Za-z0-9_-]+\/?$/i;

  for (let attempt = 0; next && attempt < 2; attempt += 1) {
    try {
      const target = new URL(next, parsed.origin);
      const targetHost = target.hostname.toLowerCase().replace(/^www\./, '');
      if (
        (target.protocol === 'http:' || target.protocol === 'https:') &&
        instagramHosts.has(targetHost) &&
        mediaPath.test(target.pathname)
      ) {
        target.search = '';
        target.hash = '';
        return target;
      }
    } catch {
      break;
    }

    if (attempt === 0) {
      try {
        next = decodeURIComponent(next);
      } catch {
        break;
      }
    }
  }

  throw new Error('Instagram sent a login redirect. Paste the original Reel or post link.');
}

export function detectPlatform(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('Please enter a media link.');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL. Please paste a full link starting with https://');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  parsed = unwrapInstagramLoginRedirect(parsed);

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const path = parsed.pathname.toLowerCase();

  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com'
  ) {
    const isShort = path.startsWith('/shorts/');
    return {
      platform: 'youtube',
      label: isShort ? 'Video Short' : 'Video Link',
      url: parsed.toString(),
    };
  }

  if (
    host === 'instagram.com' ||
    host === 'm.instagram.com' ||
    host === 'instagr.am'
  ) {
    let label = 'Social Post';
    if (path.includes('/reel/') || path.includes('/reels/')) {
      label = 'Short Reel';
    } else if (path.includes('/p/')) {
      label = 'Photo / Carousel';
    } else if (path.includes('/tv/')) {
      label = 'Social Video';
    } else if (path.includes('/stories/')) {
      label = 'Story Clip';
    }
    return {
      platform: 'instagram',
      label,
      url: parsed.toString(),
    };
  }

  if (
    host === 'pin.it' ||
    host === 'pinterest.com' ||
    /^([a-z]{2}\.)?pinterest\.[a-z.]+$/.test(host)
  ) {
    return {
      platform: 'pinterest',
      label: 'Pin Board Media',
      url: parsed.toString(),
    };
  }

  if (
    host === 'tiktok.com' ||
    host.endsWith('.tiktok.com')
  ) {
    return {
      platform: 'tiktok',
      label: 'Short Clip (TT)',
      url: parsed.toString(),
    };
  }

  if (host === 'x.com' || host === 'twitter.com' || host === 'mobile.twitter.com') {
    return {
      platform: 'twitter',
      label: 'Post Video / GIF',
      url: parsed.toString(),
    };
  }

  if (host === 'reddit.com' || host.endsWith('.reddit.com') || host === 'redd.it' || host === 'v.redd.it') {
    return {
      platform: 'reddit',
      label: 'Forum Video',
      url: parsed.toString(),
    };
  }

  if (host === 'threads.net' || host === 'threads.com') {
    return {
      platform: 'threads',
      label: 'Thread Clip',
      url: parsed.toString(),
    };
  }

  if (host === 'facebook.com' || host === 'm.facebook.com' || host === 'fb.watch') {
    return {
      platform: 'facebook',
      label: 'Social Reel / Clip',
      url: parsed.toString(),
    };
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    return {
      platform: 'vimeo',
      label: 'HD Clip (Vimeo)',
      url: parsed.toString(),
    };
  }

  if (host === 'soundcloud.com' || host === 'm.soundcloud.com' || host === 'on.soundcloud.com') {
    return {
      platform: 'soundcloud',
      label: 'Audio Track',
      url: parsed.toString(),
    };
  }

  throw new Error(
    'Unsupported link. Supported: Video links, Shorts, Reels, Pin boards, TikTok, X/Twitter, Reddit, Threads, Facebook, Vimeo, and SoundCloud.'
  );
}

export function sanitizeFilename(name, fallback = 'media') {
  if (!name || typeof name !== 'string') return fallback;
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 85)
    .trim();
  return cleaned || fallback;
}

export function sanitizeTimestamp(val) {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  // Allow SS, MM:SS, or HH:MM:SS
  if (/^\d{1,4}(:\d{1,2}){0,2}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function formatBytes(bytes) {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDuration(seconds) {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
