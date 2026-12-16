// Builds the keyword tool pages (/reels/, /video/, /audio/, /photo/) from web/index.html.
// Run after you change index.html:  npm run build:pages
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(__dirname, '..', 'web');
const SITE = 'https://savedoodllyy.onrender.com';

const BURST =
  '<svg class="doodle-burst anim-burst" viewBox="0 0 36 36" fill="none" aria-hidden="true"><path d="M6 20L15 11M18 24L29 21M12 6L15 15" stroke="#1D2C38" stroke-width="2.4" stroke-linecap="round"/></svg>';

const TOOLS = [
  {
    slug: 'reels',
    nav: 'Reels',
    cardTitle: 'Reels Downloader',
    cardText: 'Save Instagram reels as MP4, MP3, or JPG. No watermark.',
    title: 'Instagram Reels Downloader — Save Reels in HD, No Watermark | savedoodle',
    description:
      'Free Instagram Reels downloader. Paste a reel link and save it as MP4 in original quality, no watermark. Also save the audio as MP3 or the cover as JPG. No app, no login.',
    eyebrow: 'INSTAGRAM REELS DOWNLOADER · FREE · NO WATERMARK',
    h1: { lines: ['Download', 'Instagram Reels'], pill: 'in one paste.' },
    copy: 'Paste an Instagram reel link. Get the original MP4 in HD with no watermark. You can also save the sound as MP3 or the cover image as JPG. No app, no login, always free.',
    placeholder: 'Paste an Instagram reel link — it starts by itself...',
    intro: {
      eyebrow: 'INSTAGRAM REELS DOWNLOADER',
      heading: 'What you get from the Reels downloader',
      paragraphs: [
        'Instagram has no download button. This page gives you the original reel file. Paste a public link and save it as MP4 in the quality the creator uploaded. No logo or watermark is added.',
        'You can also save only the sound as MP3 or M4A, save the cover image as JPG, or cut a short clip from a start time to an end time. Only public reels work. Private accounts are not supported.',
      ],
      bullets: [
        { title: 'Original MP4, no watermark', text: 'The same quality the creator uploaded, in vertical reel format.' },
        { title: 'Sound only as MP3 or M4A', text: 'Save the audio track of a reel as a music or speech file.' },
        { title: 'Cover image as JPG', text: 'Save the thumbnail of a reel as a photo.' },
        { title: 'Clip trimmer', text: 'Type a start time and an end time to save only that part.' },
      ],
    },
    steps: {
      eyebrow: 'DOWNLOAD INSTAGRAM REELS IN 3 STEPS',
      heading: ['Save a reel in', '3 quick steps.'],
      sub: 'No screen recording. No watermark added. No login. The original file comes to your device.',
      items: [
        { title: 'Copy the reel link', text: 'Open the reel in the app. Tap Share, then copy the link. On a computer, copy the address from the browser bar.' },
        { title: 'Paste it in the box', text: 'Paste the link at the top of this page. The download starts by itself. A link copied with a caption works too.' },
        { title: 'Pick MP4, MP3, or JPG', text: 'Choose the quality or format you want. Tap save. The file goes to your Downloads folder or phone gallery.' },
      ],
    },
    faqs: [
      { q: 'How do I download an Instagram Reel?', a: 'Copy the link of the reel: tap Share, then Copy link. Paste it in the box on this page. Pick the MP4 quality and tap save.' },
      { q: 'Can I download Instagram Reels without a watermark?', a: 'Yes. savedoodle saves the original reel file. It adds no logo, text, or watermark.' },
      { q: 'Can I save the audio from a Reel as MP3?', a: 'Yes. Paste the reel link, then pick MP3 or M4A in the format list to save only the sound.' },
      { q: 'Do I need to log in or install an app?', a: 'No. The downloader works in your browser on Android, iPhone, and computer. You do not need an account and you never give us a password.' },
      { q: 'Can I download Reels from private accounts?', a: 'No. Only public reels can be saved. Private accounts and private reels are not supported.' },
      { q: 'Is there a limit or a fee?', a: 'No. The Reels downloader is free and has no daily limit. There is no subscription.' },
    ],
  },
  {
    slug: 'video',
    nav: 'Video',
    cardTitle: 'Video Downloader',
    cardText: 'Save public videos as MP4 in HD or 4K.',
    title: 'Video Downloader — Save MP4 Videos in HD & 4K, No Watermark | savedoodle',
    description:
      'Free video downloader for public links. Paste a video link from Instagram, YouTube, TikTok, X, Reddit, Facebook, or Vimeo and save it as MP4 in HD or 4K. No watermark, no app, no login.',
    eyebrow: 'VIDEO DOWNLOADER · HD & 4K MP4 · FREE',
    h1: { lines: ['Download', 'videos in HD'], pill: 'with one paste.' },
    copy: 'Paste a public video link. Pick the quality you want, up to 4K, and save the MP4. You can also cut a short clip from a start time to an end time. Free, no watermark, no app.',
    placeholder: 'Paste a video link (Instagram, YouTube, TikTok, X...) — it starts by itself...',
    intro: {
      eyebrow: 'VIDEO DOWNLOADER',
      heading: 'What you get from the video downloader',
      paragraphs: [
        'Paste any public video link and pick the file you want. savedoodle reads the link and shows every MP4 quality the source offers, from 360p up to 4K. No app and no account are needed.',
        'It works with Instagram, YouTube, TikTok, X (Twitter), Reddit, Facebook, Vimeo, Threads, and Pinterest. You can also set a start and end time to save only a short part of a longer video. Private links and login-only posts are not supported.',
      ],
      bullets: [
        { title: 'MP4 in every quality', text: 'Pick 360p, 720p, 1080p, or 4K when the source has it.' },
        { title: 'Clip trimmer', text: 'Type a start time and an end time to save just that part.' },
        { title: '9+ public sites', text: 'Instagram, YouTube, TikTok, X, Reddit, Facebook, Vimeo, Threads, Pinterest.' },
        { title: 'No watermark added', text: 'The file is saved as it comes from the source.' },
      ],
    },
    steps: {
      eyebrow: 'DOWNLOAD VIDEOS IN 3 STEPS',
      heading: ['Save a video in', '3 quick steps.'],
      sub: 'No watermark. No app. The video comes to your device in the quality the creator uploaded.',
      items: [
        { title: 'Copy the video link', text: 'Copy the link from the app share menu or from the address bar in your browser.' },
        { title: 'Paste it in the box', text: 'Paste the link at the top of this page. The tool reads the video by itself.' },
        { title: 'Pick the quality', text: 'Choose MP4 up to 4K, or set a start and end time to cut a clip. Tap save.' },
      ],
    },
    faqs: [
      { q: 'Which sites does the video downloader support?', a: 'You can paste public links from Instagram, YouTube, TikTok, X (Twitter), Reddit, Facebook, Vimeo, Threads, and Pinterest.' },
      { q: 'Can I download a video in 4K?', a: 'Yes, when the creator uploaded it in 4K. savedoodle offers every quality the source has, including 1080p and 4K MP4.' },
      { q: 'How do I cut a short part of a video?', a: 'Open the video result, type a start time and an end time in the clip fields (for example 0:10 and 0:30), then tap save. Only that part is saved.' },
      { q: 'Is there a watermark on the saved video?', a: 'No. savedoodle saves the file as it comes from the source. It adds no logo or watermark.' },
      { q: 'Can I save a video from a private account?', a: 'No. Only public links work. Private accounts and login-only posts are not supported.' },
      { q: 'Does it work on iPhone and Android?', a: 'Yes. Open the site in your phone browser, paste the link, and save the file. The MP4 goes to your Files or Gallery app.' },
    ],
  },
  {
    slug: 'audio',
    nav: 'Audio',
    cardTitle: 'Audio Downloader',
    cardText: 'Save the sound from a link as MP3 or M4A.',
    title: 'Audio Downloader — Save MP3 & M4A from Any Public Link | savedoodle',
    description:
      'Free audio downloader. Paste a video or music link and save the sound as MP3 or M4A. Works with Instagram Reels, TikTok, SoundCloud, YouTube, and more. No app, no login.',
    eyebrow: 'AUDIO DOWNLOADER · MP3 & M4A · FREE',
    h1: { lines: ['Download', 'audio as MP3'], pill: 'from any link.' },
    copy: 'Paste a public link from a reel, video, or music track. Pick MP3 or M4A and save only the sound. You can also trim a start-to-end clip. Free, no app, no login.',
    placeholder: 'Paste a video or music link — it starts by itself...',
    intro: {
      eyebrow: 'AUDIO DOWNLOADER',
      heading: 'What you get from the audio downloader',
      paragraphs: [
        'The audio downloader takes the sound from a public video or music link and saves it as MP3 or M4A. Use it for Instagram Reels, TikTok videos, SoundCloud tracks, YouTube videos, and more.',
        'You can also set a start time and an end time to save only the part you want, for example a ringtone or a quote. Only public links work.',
      ],
      bullets: [
        { title: 'MP3 and M4A output', text: 'Pick the format that fits your phone or music app.' },
        { title: 'Sound from reels and videos', text: 'Save the audio from Instagram, TikTok, SoundCloud, YouTube, X, Reddit, Facebook, and Vimeo.' },
        { title: 'Clip trimmer', text: 'Type a start and an end time to save a short sound clip.' },
        { title: 'No app, no login, no limit', text: 'Works in your browser and costs nothing.' },
      ],
    },
    steps: {
      eyebrow: 'DOWNLOAD AUDIO IN 3 STEPS',
      heading: ['Save the sound in', '3 quick steps.'],
      sub: 'Get an MP3 or M4A from any public video or music link. No app, no login, no watermark.',
      items: [
        { title: 'Copy the link', text: 'Copy the link of the reel, video, or music track.' },
        { title: 'Paste it in the box', text: 'Paste the link at the top of this page. The tool finds the sound by itself.' },
        { title: 'Pick MP3 or M4A', text: 'Choose the audio format, or set a clip start and end. Tap save.' },
      ],
    },
    faqs: [
      { q: 'How do I download audio as MP3?', a: 'Paste the link in the box. Choose MP3 or M4A in the format list, then tap save. Only the sound is saved.' },
      { q: 'Which links can I use for audio?', a: 'Any public link with sound: Instagram Reels, TikTok, SoundCloud, YouTube, X, Reddit, Facebook, and Vimeo.' },
      { q: 'Can I save just a short part of the audio?', a: 'Yes. Type a start time and an end time in the clip fields before you save. The MP3 contains only that part.' },
      { q: 'Is the sound quality good?', a: 'Yes. The audio is taken from the best quality the source offers. You get clear stereo sound for music and speech.' },
      { q: 'Do I need to install an app for MP3?', a: 'No. savedoodle runs in your browser on Android, iPhone, and computer. Nothing to install and no account needed.' },
      { q: 'Is the audio downloader free?', a: 'Yes. It is free and has no daily limit. There is no subscription and no hidden cost.' },
    ],
  },
  {
    slug: 'photo',
    nav: 'Photo',
    cardTitle: 'Photo Downloader',
    cardText: 'Save photos, covers, and carousel JPGs.',
    title: 'Photo Downloader — Save Instagram Photos, Covers & Carousel JPGs | savedoodle',
    description:
      'Free photo downloader. Paste a public post link and save the photo, cover image, or carousel slide as a JPG in original quality. Works on Instagram, Pinterest, and more. No app, no login.',
    eyebrow: 'PHOTO DOWNLOADER · JPG · ORIGINAL QUALITY',
    h1: { lines: ['Save photos', 'and covers'], pill: 'in one paste.' },
    copy: 'Paste a public post or pin link. Save the photo, the cover image, or each carousel slide as a JPG in the original quality. Free, no watermark, no app.',
    placeholder: 'Paste a photo post or pin link — it starts by itself...',
    intro: {
      eyebrow: 'PHOTO DOWNLOADER',
      heading: 'What you get from the photo downloader',
      paragraphs: [
        'Some posts are photos, not videos. Paste a public post link from Instagram, Pinterest, X, Reddit, or Threads. savedoodle shows the image files it finds, and the cover image of a video or reel.',
        'Pick the JPG you want and save it to your device. Carousel posts show every slide, so you can save each one. Only public posts work.',
      ],
      bullets: [
        { title: 'Original JPG photos', text: 'The image comes in the size the creator uploaded.' },
        { title: 'Every carousel slide', text: 'Save each photo of a multi-image post one by one.' },
        { title: 'Video cover image', text: 'Save the cover of a reel or video as a JPG.' },
        { title: 'Pins and posts', text: 'Works with Instagram, Pinterest, X, Reddit, Threads, and Facebook.' },
      ],
    },
    steps: {
      eyebrow: 'DOWNLOAD PHOTOS IN 3 STEPS',
      heading: ['Save a photo in', '3 quick steps.'],
      sub: 'Original JPG files, no watermark, no app. Works with public posts and pins.',
      items: [
        { title: 'Copy the post link', text: 'Copy the link of the public photo post or pin.' },
        { title: 'Paste it in the box', text: 'Paste the link at the top of this page. The tool finds the images by itself.' },
        { title: 'Pick a JPG', text: 'Choose the JPG you want. For a carousel, save each slide. Tap save.' },
      ],
    },
    faqs: [
      { q: 'How do I download a photo from Instagram?', a: 'Copy the link of the public post. Paste it in the box on this page. Pick a JPG in the format list and tap save.' },
      { q: 'Can I save all photos from a carousel post?', a: 'Yes. When the post has more than one image, a carousel list appears. You can save each slide one by one.' },
      { q: 'What image quality do I get?', a: 'You get the image in the size the creator uploaded. savedoodle does not shrink the photo and adds no watermark.' },
      { q: 'Can I save the cover image of a reel or video?', a: 'Yes. Paste the reel or video link. The cover image is offered as a JPG in the format list.' },
      { q: 'Can I download photos from Pinterest or X?', a: 'Yes. Public photo posts and pins from Pinterest, X, Reddit, Threads, and Facebook work the same way.' },
      { q: 'Do I need an app to save photos?', a: 'No. It works in any mobile or computer browser. No app, no login, no password.' },
    ],
  },
];

function esc(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function pageUrl(tool) {
  return `${SITE}/${tool.slug}/`;
}

function toolsGridHtml(currentSlug) {
  const cards = TOOLS.map((t) => {
    const current = t.slug === currentSlug ? ' is-current' : '';
    return `            <a class="tool-link${current}" href="/${t.slug}/">
              <strong>${esc(t.cardTitle)}</strong>
              <span>${esc(t.cardText)}</span>
            </a>`;
  }).join('\n');
  return `        <!-- Free Downloader Tools -->
        <section id="tools" class="tools-section reveal">
          <div class="eyebrow">
            <span class="eyebrow-dot"></span>
            FREE DOWNLOADER TOOLS
          </div>
          <h2 class="section-heading">
            Pick your
            <span class="pill-highlight pill-peach">tool.</span>
          </h2>
          <p class="skills-sub steps-sub">
            One box for every format. Open the page for what you want to save.
          </p>
          <div class="tools-grid">
${cards}
          </div>
        </section>`;
}

function footerToolsHtml(currentSlug) {
  const links = [{ slug: '', nav: 'Home', href: '/' }, ...TOOLS.map((t) => ({ slug: t.slug, nav: t.nav, href: `/${t.slug}/` }))]
    .map((l) => `          <a href="${l.href}"${l.slug === currentSlug && currentSlug !== null ? ' aria-current="page"' : ''}>${esc(l.nav)}</a>`)
    .join('\n');
  return `        <nav class="footer-tools" aria-label="Downloader tools">
${links}
        </nav>`;
}

function introHtml(tool) {
  const bullets = tool.intro.bullets
    .map(
      (b) => `            <li>
              <span class="why-check" aria-hidden="true">✓</span>
              <div>
                <strong>${esc(b.title)}</strong>
                <p>${esc(b.text)}</p>
              </div>
            </li>`
    )
    .join('\n');
  return `        <!-- Tool Intro -->
        <section class="steps-section tool-intro reveal">
          <div class="eyebrow">
            <span class="eyebrow-dot"></span>
            ${esc(tool.intro.eyebrow)}
          </div>
          <h2 class="section-heading">${esc(tool.intro.heading)}</h2>
          ${tool.intro.paragraphs.map((p) => `<p class="tool-copy">${esc(p)}</p>`).join('\n          ')}
          <ul class="why-list">
${bullets}
          </ul>
        </section>`;
}

function stepsHtml(tool) {
  const cards = tool.steps.items
    .map(
      (s, i) => `            <article class="step-card">
              <span class="step-num">${i + 1}</span>
              <h3>${esc(s.title)}</h3>
              <p>${esc(s.text)}</p>
            </article>`
    )
    .join('\n');
  return `        <!-- How To Download Steps -->
        <section id="how" class="steps-section reveal">
          <div class="eyebrow">
            <span class="eyebrow-dot"></span>
            ${esc(tool.steps.eyebrow)}
          </div>
          <h2 class="section-heading">
            ${esc(tool.steps.heading[0])}
            <span class="pill-highlight pill-peach">
              ${esc(tool.steps.heading[1])}
            </span>
          </h2>
          <p class="skills-sub steps-sub">
            ${esc(tool.steps.sub)}
          </p>

          <div class="steps-grid">
${cards}
          </div>
        </section>`;
}

function faqListHtml(tool) {
  const items = tool.faqs
    .map(
      (f, i) => `            <details class="faq-item"${i === 0 ? ' open' : ''}>
              <summary>${esc(f.q)}</summary>
              <p>${esc(f.a)}</p>
            </details>`
    )
    .join('\n');
  return `<div class="faq-list">
${items}
          </div>`;
}

function jsonLdBlock(data) {
  const body = JSON.stringify(data, null, 2)
    .split('\n')
    .map((line) => `      ${line}`)
    .join('\n');
  return `    <script type="application/ld+json">\n${body}\n    </script>`;
}

function faqSchema(tool) {
  return jsonLdBlock({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: tool.faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  });
}

function howToSchema(tool) {
  return jsonLdBlock({
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: tool.steps.heading.join(' ').replace(/\.$/, ''),
    step: tool.steps.items.map((s) => ({
      '@type': 'HowToStep',
      name: s.title,
      text: s.text,
    })),
  });
}

function webAppSchema(tool) {
  return jsonLdBlock({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: `${tool.cardTitle} — savedoodle`,
    url: pageUrl(tool),
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Any',
    description: tool.description,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  });
}

function buildPage(baseHtml, tool) {
  let html = baseHtml;
  const url = pageUrl(tool);
  const htmlTitle = esc(tool.title);
  const htmlDesc = esc(tool.description);

  const swap = (regex, replacement) => {
    if (!regex.test(html)) throw new Error(`Pattern not found for ${tool.slug}: ${regex}`);
    html = html.replace(regex, () => replacement);
  };

  swap(/<title>[\s\S]*?<\/title>/, `<title>${htmlTitle}</title>`);
  swap(
    /<meta\s+name="description"\s+content="[\s\S]*?"\s+\/>/,
    `<meta\n      name="description"\n      content="${htmlDesc}"\n    />`
  );
  swap(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`);
  swap(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`);
  swap(
    /<meta\s+property="og:title"\s+content="[\s\S]*?"\s+\/>/,
    `<meta\n      property="og:title"\n      content="${htmlTitle}"\n    />`
  );
  swap(
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s+\/>/,
    `<meta\n      property="og:description"\n      content="${htmlDesc}"\n    />`
  );
  swap(
    /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s+\/>/,
    `<meta\n      name="twitter:title"\n      content="${htmlTitle}"\n    />`
  );
  swap(
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s+\/>/,
    `<meta\n      name="twitter:description"\n      content="${htmlDesc}"\n    />`
  );

  swap(
    /<script type="application\/ld\+json">\s*\{\s*"@context": "https:\/\/schema\.org",\s*"@type": "WebApplication"[\s\S]*?<\/script>/,
    webAppSchema(tool)
  );
  swap(
    /<script type="application\/ld\+json">\s*\{\s*"@context": "https:\/\/schema\.org",\s*"@type": "FAQPage"[\s\S]*?<\/script>/,
    faqSchema(tool)
  );
  swap(
    /<script type="application\/ld\+json">\s*\{\s*"@context": "https:\/\/schema\.org",\s*"@type": "HowTo"[\s\S]*?<\/script>/,
    howToSchema(tool)
  );

  // Hero
  {
    const eyebrowRe =
      /(<div class="hero-left reveal">\s*<div class="eyebrow">\s*<span class="eyebrow-dot"><\/span>)[\s\S]*?(<\/div>)/;
    if (!eyebrowRe.test(html)) throw new Error(`Hero eyebrow pattern not found for ${tool.slug}`);
    html = html.replace(eyebrowRe, (_m, open, close) => `${open}\n              ${esc(tool.eyebrow)}\n            ${close}`);
  }
  swap(
    /<h1 class="hero-title">[\s\S]*?<\/h1>/,
    `<h1 class="hero-title">\n              ${esc(tool.h1.lines[0])}<br />\n              ${esc(tool.h1.lines[1])}<br />\n              <span class="pill-highlight pill-ink">\n                ${esc(tool.h1.pill)}\n                ${BURST}\n              </span>\n            </h1>`
  );
  swap(/<p class="hero-copy">[\s\S]*?<\/p>/, `<p class="hero-copy">\n              ${esc(tool.copy)}\n            </p>`);
  swap(/placeholder="Paste an Instagram reel or video link[^"]*"/, `placeholder="${esc(tool.placeholder)}"`);

  // Tools strip, steps, intro, FAQ, footer
  swap(/        <!-- Free Downloader Tools -->[\s\S]*?<\/section>/, toolsGridHtml(tool.slug));
  swap(
    /        <!-- How To Download Steps -->[\s\S]*?<\/section>/,
    `${introHtml(tool)}\n\n${stepsHtml(tool)}`
  );
  swap(/<div class="faq-list">[\s\S]*?<\/div>/, faqListHtml(tool));
  swap(/<nav class="footer-tools"[\s\S]*?<\/nav>/, footerToolsHtml(tool.slug));

  return html;
}

function buildSitemap() {
  const urls = [
    { loc: `${SITE}/`, priority: '1.0' },
    ...TOOLS.map((t) => ({ loc: pageUrl(t), priority: '0.9' })),
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls
      .map(
        (u) =>
          `  <url>\n    <loc>${u.loc}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n') +
    '\n</urlset>\n'
  );
}

const indexPath = path.join(WEB_DIR, 'index.html');
const baseHtml = fs.readFileSync(indexPath, 'utf8').replace(/\r\n/g, '\n');

for (const tool of TOOLS) {
  const dir = path.join(WEB_DIR, tool.slug);
  fs.mkdirSync(dir, { recursive: true });
  const page = buildPage(baseHtml, tool);
  fs.writeFileSync(path.join(dir, 'index.html'), page, 'utf8');
  console.log(`built ${tool.slug}/index.html (${page.length} bytes)`);
}

fs.writeFileSync(path.join(WEB_DIR, 'sitemap.xml'), buildSitemap(), 'utf8');
console.log('built sitemap.xml with', TOOLS.length + 1, 'urls');
