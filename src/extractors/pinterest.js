import * as cheerio from 'cheerio';

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

function findPinJsonObjects($) {
  const candidates = [];
  $('script').each((_, el) => {
    const id = $(el).attr('id') || '';
    const type = $(el).attr('type') || '';
    const text = $(el).html() || '';
    if (!text) return;
    if (
      id === '__PWS_DATA__' ||
      id === '__PWS_INITIAL_PROPS__' ||
      type === 'application/json' ||
      text.includes('"video_list"') ||
      text.includes('"images"')
    ) {
      try {
        const cleaned = text.trim();
        if (cleaned.startsWith('{') || cleaned.startsWith('[')) {
          candidates.push(JSON.parse(cleaned));
        }
      } catch {
        // Ignore non-JSON script blocks
      }
    }
  });
  return candidates;
}

function collectMediaFromJson(node, found = { videos: [], images: [], title: null, author: null }) {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const item of node) collectMediaFromJson(item, found);
    return found;
  }

  if (!found.title && typeof node.title === 'string' && node.title.trim()) {
    found.title = node.title.trim();
  }
  if (!found.title && typeof node.grid_title === 'string' && node.grid_title.trim()) {
    found.title = node.grid_title.trim();
  }
  if (!found.author && node.pinner && typeof node.pinner.full_name === 'string') {
    found.author = node.pinner.full_name;
  }

  // Video list inside Pinterest pin data
  if (node.video_list && typeof node.video_list === 'object') {
    for (const [variant, info] of Object.entries(node.video_list)) {
      if (info && typeof info.url === 'string' && info.url.includes('.mp4')) {
        found.videos.push({
          url: info.url,
          width: info.width || 0,
          height: info.height || 0,
          variant,
        });
      }
    }
  }

  // Original / high-res images
  if (node.images && typeof node.images === 'object') {
    const orig = node.images.orig || node.images['736x'] || node.images['564x'];
    if (orig && typeof orig.url === 'string') {
      found.images.push({
        url: orig.url,
        width: orig.width || 0,
        height: orig.height || 0,
      });
    }
  }

  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') {
      collectMediaFromJson(val, found);
    }
  }
  return found;
}

function upgradePinterestImageUrl(imgUrl) {
  if (!imgUrl) return imgUrl;
  return imgUrl.replace(
    /https:\/\/i\.pinimg\.com\/(?:\d+x\d*|\d+x|originals)\//i,
    'https://i.pinimg.com/originals/'
  );
}

async function resolvePinUrl(url) {
  const res = await fetch(url, {
    redirect: 'follow',
    headers: BROWSER_HEADERS,
  });
  if (!res.ok) {
    throw new Error(`Pinterest returned HTTP ${res.status}`);
  }
  const html = await res.text();
  return { finalUrl: res.url || url, html };
}

export async function extractPinterestPin(url) {
  const { finalUrl, html } = await resolvePinUrl(url);
  const $ = cheerio.load(html);

  const ogTitle =
    $('meta[property="og:title"]').attr('content') ||
    $('meta[name="twitter:title"]').attr('content') ||
    $('title').text() ||
    'Pinterest Pin';

  const ogImage =
    $('meta[property="og:image"]').attr('content') ||
    $('meta[name="twitter:image"]').attr('content') ||
    null;

  const ogVideo =
    $('meta[property="og:video:secure_url"]').attr('content') ||
    $('meta[property="og:video"]').attr('content') ||
    null;

  const jsonObjects = findPinJsonObjects($);
  const collected = { videos: [], images: [], title: null, author: null };
  for (const obj of jsonObjects) {
    collectMediaFromJson(obj, collected);
  }

  // Also scan raw HTML for direct pinimg mp4 links as last resort
  const mp4Matches = html.match(/https:\/\/v\d*\.pinimg\.com\/videos\/[^"'\s\\]+\.mp4/g) || [];
  for (const mp4 of mp4Matches) {
    collected.videos.push({ url: mp4, width: 0, height: 0, variant: 'direct' });
  }

  // Deduplicate videos & sort highest resolution first
  const uniqueVideos = [];
  const seenVideos = new Set();
  for (const v of collected.videos.sort((a, b) => (b.height || 0) - (a.height || 0))) {
    if (!seenVideos.has(v.url)) {
      seenVideos.add(v.url);
      uniqueVideos.push(v);
    }
  }
  if (ogVideo && ogVideo.includes('.mp4') && !seenVideos.has(ogVideo)) {
    uniqueVideos.unshift({ url: ogVideo, width: 0, height: 0, variant: 'og' });
  }

  // Deduplicate images
  const uniqueImages = [];
  const seenImages = new Set();
  for (const img of collected.images) {
    const clean = upgradePinterestImageUrl(img.url);
    if (!seenImages.has(clean)) {
      seenImages.add(clean);
      uniqueImages.push({ ...img, url: clean });
    }
  }
  if (ogImage) {
    const upgradedOg = upgradePinterestImageUrl(ogImage);
    if (!seenImages.has(upgradedOg)) {
      uniqueImages.unshift({ url: upgradedOg, width: 0, height: 0 });
    }
  }

  if (uniqueVideos.length === 0 && uniqueImages.length === 0) {
    throw new Error('Could not find downloadable video or image on this Pinterest link.');
  }

  const formats = [];
  if (uniqueVideos.length > 0) {
    uniqueVideos.slice(0, 3).forEach((v, idx) => {
      const resLabel = v.height ? `${v.height}p` : idx === 0 ? 'HD' : `Variant ${idx + 1}`;
      formats.push({
        id: `pin-video-${idx}`,
        label: idx === 0 ? `Best Video MP4 (${resLabel})` : `Video MP4 (${resLabel})`,
        badge: 'MP4',
        type: 'video',
        ext: 'mp4',
        mode: 'direct',
        directUrl: v.url,
        sizeLabel: null,
      });
    });
  }

  if (uniqueImages.length > 0) {
    const firstImg = uniqueImages[0].url;
    const extMatch = firstImg.match(/\.(png|jpg|jpeg|webp)(?:\?|$)/i);
    const imgExt = extMatch ? extMatch[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
    formats.push({
      id: 'pin-image-orig',
      label: uniqueVideos.length > 0 ? 'Cover / Pin Image' : 'Original High-Res Image',
      badge: imgExt.toUpperCase(),
      type: 'image',
      ext: imgExt,
      mode: 'direct',
      directUrl: firstImg,
      sizeLabel: null,
    });
  }

  const title = (collected.title || ogTitle)
    .replace(/\s*\|\s*Pinterest.*$/i, '')
    .trim();

  return {
    platform: 'pinterest',
    platformLabel: uniqueVideos.length > 0 ? 'Pinterest Video' : 'Pinterest Pin',
    url: finalUrl,
    title: title || 'Pinterest Pin',
    author: collected.author || null,
    thumbnail: ogImage || uniqueImages[0]?.url || null,
    duration: null,
    mediaType: uniqueVideos.length > 0 ? 'video' : 'image',
    formats,
    items:
      uniqueImages.length > 1
        ? uniqueImages.slice(0, 12).map((img, i) => ({
            index: i + 1,
            title: `${title || 'Pinterest Pin'} #${i + 1}`,
            thumbnail: img.url,
            formats: [
              {
                id: `pin-slide-${i}`,
                label: `Download Image #${i + 1}`,
                badge: 'IMG',
                type: 'image',
                ext: 'jpg',
                mode: 'direct',
                directUrl: img.url,
              },
            ],
          }))
        : [],
    engine: 'pinterest-html',
  };
}
