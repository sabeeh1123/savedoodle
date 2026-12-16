const urlInput = document.getElementById('urlInput');
const resolveForm = document.getElementById('resolveForm');
const fetchBtn = document.getElementById('fetchBtn');
const pasteBtn = document.getElementById('pasteBtn');
const clearInputBtn = document.getElementById('clearInputBtn');
const detectedPlatformChip = document.getElementById('detectedPlatformChip');
const errorBanner = document.getElementById('errorBanner');

const resultSection = document.getElementById('resultSection');
const resultPlatformBadge = document.getElementById('resultPlatformBadge');
const resultTypeBadge = document.getElementById('resultTypeBadge');
const resultEngineBadge = document.getElementById('resultEngineBadge');
const closeResultBtn = document.getElementById('closeResultBtn');
const resultThumb = document.getElementById('resultThumb');
const resultDuration = document.getElementById('resultDuration');
const resultTitle = document.getElementById('resultTitle');
const resultAuthor = document.getElementById('resultAuthor');
const customNameInput = document.getElementById('customNameInput');
const clipStartInput = document.getElementById('clipStartInput');
const clipEndInput = document.getElementById('clipEndInput');
const formatsGrid = document.getElementById('formatsGrid');
const carouselWrap = document.getElementById('carouselWrap');
const carouselGrid = document.getElementById('carouselGrid');

const progressWrap = document.getElementById('progressWrap');
const progressText = document.getElementById('progressText');
const progressBar = document.getElementById('progressBar');
const cancelJobBtn = document.getElementById('cancelJobBtn');
const saveAgainWrap = document.getElementById('saveAgainWrap');
const saveAgainLink = document.getElementById('saveAgainLink');

const historyGrid = document.getElementById('historyGrid');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

const engineDot = document.getElementById('engineDot');
const footerEngineStatus = document.getElementById('footerEngineStatus');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const modalEngineInfo = document.getElementById('modalEngineInfo');
const initEngineBtn = document.getElementById('initEngineBtn');
const cookiesTextarea = document.getElementById('cookiesTextarea');
const saveCookiesBtn = document.getElementById('saveCookiesBtn');
const clearCookiesBtn = document.getElementById('clearCookiesBtn');
const cookiesStatusMsg = document.getElementById('cookiesStatusMsg');

const openLegalBtn = document.getElementById('openLegalBtn');
const footerLegalBtn = document.getElementById('footerLegalBtn');
const legalModal = document.getElementById('legalModal');
const closeLegalBtn = document.getElementById('closeLegalBtn');
const apiBaseInput = document.getElementById('apiBaseInput');
const saveApiBaseBtn = document.getElementById('saveApiBaseBtn');
const resetApiBaseBtn = document.getElementById('resetApiBaseBtn');

const HISTORY_KEY = 'savedoodle_history_v1';
const API_BASE_KEY = 'savedoodle_api_base_v1';
const DEFAULT_API_BASE = window.location.hostname.endsWith('.vercel.app')
  ? ''
  : 'https://savedoodllyy.onrender.com';
let activeJobId = null;
let activeEventSource = null;

function getApiBase() {
  return (localStorage.getItem(API_BASE_KEY) || DEFAULT_API_BASE).replace(/\/+$/, '');
}

function apiUrl(path) {
  return `${getApiBase()}${path}`;
}

function setupRevealObserver() {
  const nodes = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    nodes.forEach((n) => n.classList.add('is-visible'));
    return;
  }
  const obs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12 }
  );
  nodes.forEach((n) => obs.observe(n));
}

function detectChip(raw) {
  const value = raw.trim().toLowerCase();
  detectedPlatformChip.className = 'platform-chip';
  if (!value) {
    detectedPlatformChip.textContent = 'Any public link';
    return;
  }
  if (value.includes('youtube.com') || value.includes('youtu.be')) {
    detectedPlatformChip.textContent = value.includes('/shorts/') ? 'Video Short' : 'Video Link';
    detectedPlatformChip.classList.add('video');
  } else if (value.includes('instagram.com') || value.includes('instagr.am')) {
    detectedPlatformChip.textContent = value.includes('/reel') ? 'Short Reel' : 'Social Post';
    detectedPlatformChip.classList.add('reel');
  } else if (value.includes('pinterest.') || value.includes('pin.it')) {
    detectedPlatformChip.textContent = 'Pin Board';
    detectedPlatformChip.classList.add('pin');
  } else if (value.includes('tiktok.com')) {
    detectedPlatformChip.textContent = 'Short Clip';
    detectedPlatformChip.classList.add('reel');
  } else if (value.includes('x.com') || value.includes('twitter.com')) {
    detectedPlatformChip.textContent = 'Post Video';
    detectedPlatformChip.classList.add('video');
  } else if (value.includes('reddit.com') || value.includes('redd.it')) {
    detectedPlatformChip.textContent = 'Forum Clip';
    detectedPlatformChip.classList.add('video');
  } else if (value.includes('soundcloud.com')) {
    detectedPlatformChip.textContent = 'Audio Track';
    detectedPlatformChip.classList.add('audio');
  } else if (value.includes('threads.') || value.includes('facebook.com') || value.includes('fb.watch') || value.includes('vimeo.com')) {
    detectedPlatformChip.textContent = 'Media Clip';
    detectedPlatformChip.classList.add('video');
  } else {
    detectedPlatformChip.textContent = 'Link';
  }
}

function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.classList.remove('hidden');
}

function clearError() {
  errorBanner.textContent = '';
  errorBanner.classList.add('hidden');
}

function getPastedUrl(text) {
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;

  const candidate = match[0].replace(/[),.!?;:]+$/, '');
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function resolvePastedText(text) {
  const url = getPastedUrl(text);
  if (!url) return false;

  urlInput.value = url;
  detectChip(url);
  clearInputBtn.classList.remove('hidden');
  resolveLink(url);
  return true;
}

function setLoading(loading) {
  fetchBtn.disabled = loading;
  const label = fetchBtn.querySelector('.btn-label');
  const spinner = fetchBtn.querySelector('.btn-spinner');
  label.textContent = loading ? 'Inspecting...' : 'Inspect Link';
  spinner.classList.toggle('hidden', !loading);
}

function triggerFileSave(href, filename) {
  const a = document.createElement('a');
  a.href = href;
  if (filename) a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function closeActiveStream() {
  if (activeEventSource) {
    activeEventSource.close();
    activeEventSource = null;
  }
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveHistoryItem(media) {
  const existing = loadHistory().filter((item) => item.url !== media.url);
  const next = [
    {
      url: media.url,
      title: media.title,
      platformLabel: media.platformLabel,
      thumbnail: media.thumbnail,
      mediaType: media.mediaType,
      savedAt: Date.now(),
    },
    ...existing,
  ].slice(0, 6);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  renderHistory();
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHistory() {
  const items = loadHistory();
  historyGrid.innerHTML = '';

  if (items.length === 0) {
    clearHistoryBtn.classList.add('hidden');
    historyGrid.innerHTML = `
      <article class="showcase-card">
        <div class="showcase-visual">
          <div class="empty-art">
            <span class="badge badge-peach">Videos · Shorts · Audio</span>
            <div class="empty-art-title">4K MP4, MP3 &amp; Custom Clips</div>
          </div>
        </div>
        <div class="showcase-body">
          <h3 class="showcase-title">Trim &amp; Archive</h3>
          <div class="showcase-meta">START → END CLIPPING · AUDIO EXTRACT</div>
          <p class="modal-text">Inspect any video or audio link above, optionally set Start/End timestamps, and save clean MP4 or MP3 files.</p>
        </div>
      </article>
      <article class="showcase-card">
        <div class="showcase-visual sage">
          <div class="empty-art">
            <span class="badge badge-peach">Reels · Pins · Carousels</span>
            <div class="empty-art-title">Short Clips &amp; Original Images</div>
          </div>
        </div>
        <div class="showcase-body">
          <h3 class="showcase-title">Sketchbook History</h3>
          <div class="showcase-meta">LOCAL BROWSER STORAGE · PRIVATE</div>
          <p class="modal-text">Your recent personal saves appear right here for quick re-inspection—stored only in your browser.</p>
        </div>
      </article>
    `;
    return;
  }

  clearHistoryBtn.classList.remove('hidden');
  for (const item of items) {
    const card = document.createElement('article');
    card.className = 'showcase-card';

    const visual = document.createElement('div');
    visual.className = 'showcase-visual peach';
    if (item.thumbnail) {
      const img = document.createElement('img');
      img.src = apiUrl(`/api/thumbnail?url=${encodeURIComponent(item.thumbnail)}`);
      img.alt = item.title;
      visual.appendChild(img);
    }

    const body = document.createElement('div');
    body.className = 'showcase-body';
    body.innerHTML = `
      <div class="showcase-meta">${escapeHtml(item.platformLabel)} · ${escapeHtml(item.mediaType || 'media')}</div>
      <h3 class="showcase-title">${escapeHtml(item.title)}</h3>
    `;

    const actions = document.createElement('div');
    actions.className = 'showcase-actions';
    const reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.className = 'btn btn-ink btn-sm';
    reloadBtn.textContent = 'Load Again';
    reloadBtn.addEventListener('click', () => {
      urlInput.value = item.url;
      detectChip(item.url);
      clearInputBtn.classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      resolveLink(item.url);
    });
    actions.appendChild(reloadBtn);

    body.appendChild(actions);
    card.appendChild(visual);
    card.appendChild(body);
    historyGrid.appendChild(card);
  }
}

async function startFormatDownload(media, format) {
  clearError();
  closeActiveStream();
  saveAgainWrap.classList.add('hidden');

  const chosenName = (customNameInput.value || media.title || 'media').trim();
  const clipStart = clipStartInput.value.trim();
  const clipEnd = clipEndInput.value.trim();

  if (format.mode === 'direct' && format.directUrl) {
    const downloadUrl = apiUrl(
      `/api/proxy-download?url=${encodeURIComponent(
        format.directUrl
      )}&filename=${encodeURIComponent(chosenName)}&ext=${encodeURIComponent(
        format.ext || 'mp4'
      )}`
    );
    progressWrap.classList.remove('hidden');
    progressText.textContent = `Saving ${format.label}...`;
    progressBar.style.width = '100%';
    cancelJobBtn.classList.add('hidden');
    saveAgainLink.href = downloadUrl;
    saveAgainWrap.classList.remove('hidden');
    triggerFileSave(downloadUrl, `${chosenName}.${format.ext || 'mp4'}`);
    saveHistoryItem(media);
    return;
  }

  progressWrap.classList.remove('hidden');
  cancelJobBtn.classList.remove('hidden');
  progressText.textContent = 'Starting download job...';
  progressBar.style.width = '6%';

  try {
    const res = await fetch(apiUrl('/api/jobs'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: media.url,
        title: chosenName,
        formatSelector: format.formatSelector,
        mode: format.mode,
        audioFormat: format.audioFormat,
        clipStart,
        clipEnd,
        ext: format.ext,
      }),
    });
    const job = await res.json();
    if (!res.ok) throw new Error(job.error || 'Could not start download.');

    activeJobId = job.id;
    const es = new EventSource(apiUrl(`/api/jobs/${job.id}/events`));
    activeEventSource = es;

    es.addEventListener('status', (evt) => {
      const data = JSON.parse(evt.data);
      const pct = data.progress?.percent ?? 0;
      progressBar.style.width = `${pct}%`;
      progressText.textContent = data.progress?.message || 'Downloading...';

      if (data.status === 'ready' && data.downloadUrl) {
        closeActiveStream();
        activeJobId = null;
        cancelJobBtn.classList.add('hidden');
        progressBar.style.width = '100%';
        progressText.textContent = 'Ready! Saving to your downloads...';
        const fullDownloadUrl = apiUrl(data.downloadUrl);
        saveAgainLink.href = fullDownloadUrl;
        saveAgainWrap.classList.remove('hidden');
        triggerFileSave(fullDownloadUrl, data.filename);
        saveHistoryItem(media);
      } else if (data.status === 'error' || data.status === 'cancelled') {
        closeActiveStream();
        activeJobId = null;
        cancelJobBtn.classList.add('hidden');
        showError(data.error || 'Download did not complete.');
      }
    });

    es.onerror = () => {
      closeActiveStream();
    };
  } catch (err) {
    showError(err.message || 'Download failed.');
  }
}

function renderMediaResult(media) {
  resultPlatformBadge.textContent = media.platformLabel || media.platform;
  resultTypeBadge.textContent = (media.mediaType || 'video').toUpperCase();
  resultEngineBadge.textContent = media.engine || 'engine';
  resultTitle.textContent = media.title || 'Untitled Media';
  resultAuthor.textContent = media.author ? `by ${media.author}` : media.url;
  customNameInput.value = media.title || 'media';
  clipStartInput.value = '';
  clipEndInput.value = '';

  if (media.thumbnail) {
    resultThumb.src = apiUrl(`/api/thumbnail?url=${encodeURIComponent(media.thumbnail)}`);
    resultThumb.classList.remove('hidden');
  } else {
    resultThumb.removeAttribute('src');
  }

  if (media.duration) {
    resultDuration.textContent = media.duration;
    resultDuration.classList.remove('hidden');
  } else {
    resultDuration.classList.add('hidden');
  }

  formatsGrid.innerHTML = '';
  (media.formats || []).forEach((fmt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `format-btn ${idx === 0 ? 'primary' : ''}`;
    btn.innerHTML = `
      <span class="format-tag">${escapeHtml(fmt.badge || fmt.ext?.toUpperCase() || 'DL')}</span>
      <span>${escapeHtml(fmt.label)}</span>
      ${fmt.sizeLabel ? `<span class="format-size">(${escapeHtml(fmt.sizeLabel)})</span>` : ''}
    `;
    btn.addEventListener('click', () => startFormatDownload(media, fmt));
    formatsGrid.appendChild(btn);
  });

  if (Array.isArray(media.items) && media.items.length > 1) {
    carouselWrap.classList.remove('hidden');
    carouselGrid.innerHTML = '';
    media.items.forEach((item) => {
      const tile = document.createElement('div');
      tile.className = 'carousel-item';
      if (item.thumbnail) {
        const img = document.createElement('img');
        img.src = apiUrl(`/api/thumbnail?url=${encodeURIComponent(item.thumbnail)}`);
        img.alt = item.title || `Item ${item.index}`;
        tile.appendChild(img);
      }
      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'btn btn-ink btn-sm';
      dlBtn.textContent = `Save #${item.index}`;
      const targetFormat = item.formats?.[0];
      dlBtn.addEventListener('click', () => {
        if (targetFormat) {
          startFormatDownload(
            {
              ...media,
              url: item.webpageUrl || media.url,
              title: item.title || `${media.title}-${item.index}`,
            },
            targetFormat
          );
        }
      });
      tile.appendChild(dlBtn);
      carouselGrid.appendChild(tile);
    });
  } else {
    carouselWrap.classList.add('hidden');
    carouselGrid.innerHTML = '';
  }

  progressWrap.classList.add('hidden');
  saveAgainWrap.classList.add('hidden');
  resultSection.classList.remove('hidden');
  resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function resolveLink(rawUrl) {
  clearError();
  setLoading(true);
  try {
    const res = await fetch(apiUrl('/api/resolve'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: rawUrl.trim() }),
    });
    const text = await res.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(
        'Backend API unavailable here. Deploy with Netlify Functions (Git/CLI) or set a Custom Backend API URL in Engine & Cookies.'
      );
    }
    if (!res.ok) {
      throw new Error(data.error || 'Could not inspect this link.');
    }
    renderMediaResult(data);
  } catch (err) {
    showError(err.message || 'Failed to inspect media link.');
  } finally {
    setLoading(false);
  }
}

async function refreshHealth() {
  try {
    const res = await fetch(apiUrl('/api/health'));
    const data = await res.json();
    if (data.mode === 'netlify-serverless') {
      engineDot.classList.add('ready');
      initEngineBtn.classList.add('hidden');
      const msg = 'Netlify serverless mode active. YouTube may require a hosted backend if its bot check blocks this site.';
      footerEngineStatus.textContent = msg;
      modalEngineInfo.textContent = msg;
      return;
    }
    initEngineBtn.classList.remove('hidden');
    const { ytDlpReady, ytDlpVersion, ffmpegReady } = data.engine || {};
    engineDot.classList.toggle('ready', Boolean(ytDlpReady && ffmpegReady));
    const msg = `yt-dlp: ${ytDlpReady ? `ready (${ytDlpVersion || 'ok'})` : 'not downloaded yet'} · FFmpeg: ${
      ffmpegReady ? 'ready' : 'missing'
    } · Cookies: ${data.hasCookies ? 'configured' : 'none'}`;
    footerEngineStatus.textContent = msg;
    modalEngineInfo.textContent = msg;
  } catch {
    const msg = 'Static UI mode — set a Backend API URL in Engine & Cookies or deploy with Netlify Functions.';
    footerEngineStatus.textContent = msg;
    modalEngineInfo.textContent = msg;
  }
}

// Event Listeners
urlInput.addEventListener('input', () => {
  detectChip(urlInput.value);
  clearInputBtn.classList.toggle('hidden', !urlInput.value.trim());
});

urlInput.addEventListener('paste', (event) => {
  const text = event.clipboardData?.getData('text');
  if (!text || !getPastedUrl(text)) return;

  event.preventDefault();
  resolvePastedText(text);
});

clearInputBtn.addEventListener('click', () => {
  urlInput.value = '';
  detectChip('');
  clearInputBtn.classList.add('hidden');
  clearError();
  urlInput.focus();
});

pasteBtn.addEventListener('click', async () => {
  try {
    const clip = await navigator.clipboard.readText();
    if (clip) {
      if (resolvePastedText(clip)) return;
      urlInput.value = clip.trim();
      detectChip(clip);
      clearInputBtn.classList.remove('hidden');
      resolveLink(clip);
    }
  } catch {
    urlInput.focus();
    showError('Clipboard permission denied—please paste manually with Ctrl+V.');
  }
});

resolveForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!urlInput.value.trim()) return;
  resolveLink(urlInput.value);
});

closeResultBtn.addEventListener('click', () => {
  resultSection.classList.add('hidden');
});

cancelJobBtn.addEventListener('click', async () => {
  if (!activeJobId) return;
  await fetch(apiUrl(`/api/jobs/${activeJobId}`), { method: 'DELETE' });
  closeActiveStream();
  activeJobId = null;
  progressWrap.classList.add('hidden');
});

clearHistoryBtn.addEventListener('click', () => {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

openSettingsBtn.addEventListener('click', () => {
  apiBaseInput.value = getApiBase();
  settingsModal.classList.remove('hidden');
  refreshHealth();
});

saveApiBaseBtn.addEventListener('click', () => {
  const val = apiBaseInput.value.trim().replace(/\/+$/, '');
  if (val) {
    localStorage.setItem(API_BASE_KEY, val);
  } else {
    localStorage.removeItem(API_BASE_KEY);
  }
  refreshHealth();
});

resetApiBaseBtn.addEventListener('click', () => {
  apiBaseInput.value = '';
  localStorage.removeItem(API_BASE_KEY);
  refreshHealth();
});

closeModalBtn.addEventListener('click', () => {
  settingsModal.classList.add('hidden');
});

settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) settingsModal.classList.add('hidden');
});

openLegalBtn.addEventListener('click', () => {
  legalModal.classList.remove('hidden');
});

footerLegalBtn.addEventListener('click', () => {
  legalModal.classList.remove('hidden');
});

closeLegalBtn.addEventListener('click', () => {
  legalModal.classList.add('hidden');
});

legalModal.addEventListener('click', (e) => {
  if (e.target === legalModal) legalModal.classList.add('hidden');
});

initEngineBtn.addEventListener('click', async () => {
  initEngineBtn.disabled = true;
  initEngineBtn.textContent = 'Initializing...';
  try {
    const res = await fetch(apiUrl('/api/engine/init'), { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    await refreshHealth();
  } catch (err) {
    modalEngineInfo.textContent = err.message;
  } finally {
    initEngineBtn.disabled = false;
    initEngineBtn.textContent = 'Initialize / Verify yt-dlp';
  }
});

saveCookiesBtn.addEventListener('click', async () => {
  cookiesStatusMsg.textContent = '';
  const content = cookiesTextarea.value.trim();
  if (!content) {
    cookiesStatusMsg.textContent = 'Paste cookies first.';
    return;
  }
  const res = await fetch(apiUrl('/api/cookies'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  if (res.ok) {
    cookiesTextarea.value = '';
    cookiesStatusMsg.textContent = 'Saved locally!';
    refreshHealth();
  }
});

clearCookiesBtn.addEventListener('click', async () => {
  await fetch(apiUrl('/api/cookies'), { method: 'DELETE' });
  cookiesStatusMsg.textContent = 'Cookies removed.';
  refreshHealth();
});

// Init
setupRevealObserver();
renderHistory();
refreshHealth();
