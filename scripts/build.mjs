// Builds the production site into dist/ from the approved design pages in src/pages/.
// The design-reference HTML is the source of truth: copy, layout and styles are taken
// from it unchanged; this script only swaps in shared components, wires up behaviour,
// optimises assets and adds SEO / AI-discovery files.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import config from '../site.config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REF = path.join(ROOT, 'src', 'pages');     // approved page designs (from need-solutions-site/design-reference)
const ASSETS = path.join(ROOT, 'src', 'assets'); // css, fonts and images (from need-solutions-site/assets)
const OUT = path.join(ROOT, 'dist');

const warnings = [];
const fail = (msg) => { throw new Error(msg); };

const SITE = (config.url
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
).replace(/\/+$/, '');
if (!SITE) warnings.push('url: no site address set, so canonical links, link-preview URLs and sitemap.xml are left out. Set `url` in site.config.mjs.');
const abs = (p) => (SITE ? SITE + p : p);

const BRAND = 'Need Solutions';
const ALT_NAMES = ['NeedSolutions', 'Need Solution', 'needsolution', 'needsolutions'];
// Display names for social profiles
const socialName = (url) => [['x.com', 'X / Twitter'], ['tiktok.com', 'TikTok'], ['instagram.com', 'Instagram'], ['linkedin.com', 'LinkedIn'], ['facebook.com', 'Facebook'], ['youtube.com', 'YouTube']]
  .find(([host]) => url.includes(host))?.[1] || 'Profile';
const BLURB = 'Marketing, software and automation for businesses that are ready to grow.';
const TODAY = new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------- pages
// Descriptions are taken word for word from each page's own approved copy.
const PAGES = [
  {
    ref: 'index.html', route: '/', title: `${BRAND} · We help businesses grow through technology`,
    description: "We'll bring you customers with planned and consistent marketing. Then we'll build the software and automation that lets your team serve them without the chaos.",
    type: 'WebPage',
  },
  {
    ref: 'services.html', route: '/services', nav: 'services', name: 'Services', title: `Services · ${BRAND}`,
    description: 'Three ways we help you grow: Marketing & Growth, Software & Automation and Industry Solutions. Pick one, or all three.',
    type: 'CollectionPage',
  },
  {
    ref: 'marketing.html', route: '/marketing', nav: 'services', parent: 'services', name: 'Marketing & Growth',
    title: `Marketing & Growth: social media, ads and lead generation · ${BRAND}`,
    description: 'Get more of the right customers, every month. We plan your posts, run your ads and follow up every enquiry, so people who see you become people who buy from you.',
    type: 'WebPage', service: { type: 'Customer acquisition', offers: ['Social media management', 'Content strategy', 'Digital marketing', 'Lead generation'] },
  },
  {
    ref: 'software.html', route: '/software', nav: 'services', parent: 'services', name: 'Software & Automation',
    title: `Software & Automation: custom software, automation and AI · ${BRAND}`,
    description: 'Take the busywork off your team. We build tools that do the repetitive work for you, so your team spends its time on customers, not paperwork.',
    type: 'WebPage', service: { type: 'Business infrastructure', offers: ['Custom software', 'Business process automation', 'AI integration', 'Websites and platforms'] },
  },
  {
    ref: 'industry.html', route: '/industry', nav: 'services', parent: 'services', name: 'Industry Solutions',
    title: `Industry Solutions: legal technology and operational systems · ${BRAND}`,
    description: 'Software made for how your industry works. Everyday apps don\'t understand your rules, your paperwork or your customers. We build systems that do.',
    type: 'WebPage', service: { type: 'Specialised solutions', offers: ['Legal technology', 'Industry-specific software', 'Operational systems'] },
  },
  {
    ref: 'work.html', route: '/work', nav: 'work', name: 'Work', title: `Work · ${BRAND}`,
    description: 'Our work in marketing, software and industry solutions, including LIP (Legal Integrated Platform), Artemis, and real ad results.',
    type: 'CollectionPage',
  },
  {
    ref: 'about.html', route: '/about', nav: 'about', name: 'About', title: `About · ${BRAND}`,
    description: 'Need Solutions started because we kept meeting good businesses held back by the same things: too few customers, too much manual work, and software that didn\'t fit.',
    type: 'AboutPage',
  },
  {
    ref: 'contact.html', route: '/contact', name: 'Contact', title: `Contact · Book a free strategy call · ${BRAND}`,
    description: 'Tell us what\'s slowing you down. Share a little about your business and we\'ll come to the call with ideas, not a sales pitch.',
    type: 'ContactPage',
  },
  {
    ref: 'privacy.html', route: '/privacy', name: 'Privacy', title: `Privacy · ${BRAND}`,
    description: 'This page explains what we collect, why we collect it and what you can ask us to do with it. No legal maze, just straight answers.',
    type: 'WebPage',
  },
];
const ROUTES = Object.fromEntries(PAGES.map((p) => [p.ref.replace('.html', ''), p.route]));
const outFile = (route) => (route === '/' ? 'index.html' : route.slice(1) + '.html');

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const stripTags = (s) => decode(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

function replaceOnce(html, from, to, label) {
  const i = html.indexOf(from);
  if (i === -1) fail(`Could not find ${label} in the design reference. Has the design changed?`);
  return html.slice(0, i) + to + html.slice(i + from.length);
}

async function exists(p) { try { await fs.access(p); return true; } catch { return false; } }

// ---------------------------------------------------------------- images
const imageInfo = {}; // file name -> { w, h, webp, small }

async function buildImages() {
  const srcDir = path.join(ASSETS, 'images');
  const outDir = path.join(OUT, 'assets', 'images');
  await fs.mkdir(outDir, { recursive: true });
  for (const file of await fs.readdir(srcDir)) {
    const src = path.join(srcDir, file);
    const base = file.replace(/\.(jpe?g|png)$/i, '');
    const meta = await sharp(src).metadata();
    const info = { w: meta.width, h: meta.height, webp: `${base}.webp` };
    await sharp(src).webp({ quality: 80 }).toFile(path.join(outDir, info.webp));
    // Smaller copies so phones don't download desktop-sized images
    info.variants = [];
    for (const w of [480, 800]) {
      if (meta.width < w * 1.25) continue;
      const name = `${base}-${w}.webp`;
      await sharp(src).resize(w).webp({ quality: 78 }).toFile(path.join(outDir, name));
      info.variants.push({ name, w });
    }
    info.srcset = [...info.variants.map((v) => `/assets/images/${v.name} ${v.w}w`), `/assets/images/${info.webp} ${meta.width}w`].join(', ');
    imageInfo[file] = info;
  }
  // Logo: small copies for nav (40px) and footer (34px) at 2x, the original for structured data
  await fs.copyFile(path.join(srcDir, 'logo.png'), path.join(outDir, 'logo.png'));
  await sharp(path.join(srcDir, 'logo.png')).resize(80).webp({ quality: 90 }).toFile(path.join(outDir, 'logo-80.webp'));
  await sharp(path.join(srcDir, 'logo.png')).resize(68).webp({ quality: 90 }).toFile(path.join(outDir, 'logo-68.webp'));

  // Share image (1200x630) from the hero, as the guide asks
  await sharp(path.join(srcDir, 'hero-architecture.jpg'))
    .resize(1200, 630, { fit: 'cover', position: sharp.strategy.attention })
    .jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(outDir, 'og-image.jpg'));

  // Favicons from logo.png
  const logo = path.join(srcDir, 'logo.png');
  // The logo sits on a cream tile (like the footer logo) so its black pieces stay visible on dark tabs.
  // Small sizes use a bigger logo and smaller margin so the puzzle pieces stay readable.
  const icon = async (size, { rounded = true } = {}) => {
    const scale = size <= 32 ? 0.9 : size <= 64 ? 0.84 : 0.78;
    const inner = Math.round(size * scale);
    const r = rounded ? Math.round(size * 0.22) : 0;
    const tile = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}" fill="#FAF8F5"/></svg>`);
    let mark = sharp(logo).resize(inner, inner, { kernel: 'lanczos3' });
    if (size <= 48) mark = mark.sharpen({ sigma: 0.6 });
    const left = Math.round((size - inner) / 2);
    return sharp(tile).composite([{ input: await mark.png().toBuffer(), left, top: left }]).png().toBuffer();
  };
  const png = (size) => icon(size);
  await fs.writeFile(path.join(OUT, 'favicon-32.png'), await icon(32));
  await fs.writeFile(path.join(OUT, 'favicon-96.png'), await icon(96)); // Google search results use 48px multiples
  await fs.writeFile(path.join(OUT, 'icon-192.png'), await icon(192));
  await fs.writeFile(path.join(OUT, 'icon-512.png'), await icon(512));
  await fs.writeFile(path.join(OUT, 'apple-touch-icon.png'), await icon(180, { rounded: false })); // iOS rounds it itself
  const icoSizes = [16, 32, 48];
  const icoPngs = await Promise.all(icoSizes.map(png));
  const header = Buffer.alloc(6 + 16 * icoSizes.length);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(icoSizes.length, 4);
  let offset = header.length;
  icoSizes.forEach((s, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(s, e); header.writeUInt8(s, e + 1); header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(icoPngs[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
    offset += icoPngs[i].length;
  });
  await fs.writeFile(path.join(OUT, 'favicon.ico'), Buffer.concat([header, ...icoPngs]));
}

function rewriteImages(html) {
  const firstSection = html.indexOf('class="wrap sec"');
  return html.replace(/<img\b([^>]*?)src="\.\.\/assets\/images\/([^"]+)"([^>]*)>/g, (tag, before, file, after, offset) => {
    const info = imageInfo[file];
    if (!info) fail(`Image ${file} is used but missing from assets/images`);
    let attrs = `${before}src="/assets/images/${info.webp}"${after}`;
    const isHero = /class="hero-img"/.test(tag);
    if (info.variants.length) {
      const fixed = tag.match(/style="(?:[^"]*;)?width:(\d+)px/); // images drawn at a fixed CSS width
      const sizes = isHero ? '(max-width: 760px) 100vw, 1120px' : fixed ? `min(${fixed[1]}px, 100vw)` : '(max-width: 760px) 100vw, 50vw';
      attrs += ` srcset="${info.srcset}" sizes="${sizes}"`;
    }
    if (!/\bwidth="/.test(attrs)) attrs += ` width="${info.w}" height="${info.h}"`;
    if (isHero) attrs += ' fetchpriority="high"';
    else if (firstSection === -1 || offset > firstSection) attrs += ' loading="lazy"';
    attrs += ' decoding="async"';
    return `<img${attrs.replace(/\s+/g, ' ').replace(/^(?! )/, ' ')}>`;
  });
}

// ---------------------------------------------------------------- placeholders
const digits = (s) => s.replace(/[^\d]/g, '');
const emailHTML = () => config.email ? `<a class="ph-link" href="mailto:${esc(config.email)}">${esc(config.email)}</a>` : null;
const waHref = () => config.whatsappLink || `https://wa.me/${digits(config.whatsapp)}`;
// WhatsApp is shown as a link, not as a bare number
const waLink = (text) => (config.whatsapp || config.whatsappLink) ? `<a class="ph-link" href="${esc(waHref())}">${text}</a>` : null;

function fillPlaceholders(html) {
  const map = [
    ['[YOUR EMAIL]', emailHTML(), 'email'],
    ['Message us on WhatsApp at [YOUR NUMBER].', waLink('WhatsApp') && `Message us on ${waLink('WhatsApp')}.`, 'whatsapp'],
    ['<b style="font-size:16px">[YOUR NUMBER]</b>', waLink('Chat on WhatsApp') && `<b style="font-size:16px">${waLink('Chat on WhatsApp')}</b>`, 'whatsapp'],
    ['[YOUR WHATSAPP NUMBER]', waLink('WhatsApp'), 'whatsapp'],
    ['[CITY]', config.city ? esc(config.city) : null, 'city'],
    ['[DATE]', config.privacyUpdated ? esc(config.privacyUpdated) : null, 'privacyUpdated'],
  ];
  for (const [token, value] of map) if (value) html = html.split(token).join(value);
  html = html.replace(/\[YOUR STORY:[^\]]*\]/, (m) => (config.story ? esc(config.story) : m));
  let n = 0;
  html = html.replace(/\[NAME\]/g, (m) => { const v = config.team?.[n++]; return v ? esc(v) : m; });
  if (config.dataSafetyConfirmed) html = html.replace(' [CONFIRM DETAILS]', '');
  return html;
}

function collectMissing(allHtml) {
  const found = new Set(allHtml.match(/\[(YOUR [A-Z ]+|CITY|DATE|NAME|CONFIRM DETAILS)[^\]]*\]/g) || []);
  for (const f of found) warnings.push(`placeholder still on the site: ${f.length > 40 ? f.slice(0, 40) + '…]' : f}`);
  if (!config.formAccessKey && !config.formEndpoint) warnings.push('formAccessKey: the contact form has nowhere to send enquiries yet (get a free key at https://web3forms.com).');
}

// ---------------------------------------------------------------- shared components
const NAV_START = `<div class="ns" style="font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#0F0F10;background:transparent">`;
const NAV_END = `</button>\n  </div>\n</div>`;
const FOOT_START = `<div class="ns" style="font-family:'Plus Jakarta Sans',system-ui,sans-serif;background:#0F0F10;color:#FAF8F5">`;

function buildNav(refNav, page) {
  let nav = refNav
    .replace(NAV_START, NAV_START.replace('<div', '<header') + '\n<a class="skip" href="#main">Skip to content</a>')
    .replace(/<\/div>$/, '</header>')
    .replace('<div class="nav-links" style="font-size:15px;font-weight:600">', '<nav class="nav-links" aria-label="Main" style="font-size:15px;font-weight:600">')
    .replace(/(<a href="about\.html"[^>]*>About<\/a>\n\s*)<\/div>/, '$1</nav>')
    .replace('<a href="index.html" style=', '<a href="index.html" aria-label="Need Solutions, home" style=')
    .replace('<button class="nav-menu" aria-label="Open menu"', '<button type="button" class="nav-menu" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu"');
  if (!nav.includes('</nav>') || !nav.includes('aria-controls')) fail('Nav markup changed; update buildNav().');
  if (page.nav) nav = nav.replace(new RegExp(`(<a href="${page.nav}\\.html")`), '$1 aria-current="page"');

  // Services dropdown (desktop): the three service pages, with their taglines from the design
  const services = [
    ['marketing', '1', 'Marketing &amp; Growth', 'Bring in more of the right customers.'],
    ['software', '2', 'Software &amp; Automation', 'Take the busywork off your team.'],
    ['industry', '3', 'Industry Solutions', 'Systems that understand your sector.'],
  ];
  const current = (name) => (page.ref === `${name}.html` ? ' aria-current="page"' : '');
  const servicesLink = nav.match(/<a href="services\.html"[^>]*>Services<\/a>/);
  if (!servicesLink) fail('Services link not found in nav');
  nav = nav.replace(servicesLink[0], `<div class="nav-dd">
        ${servicesLink[0].replace('>Services</a>', '>Services<svg class="nav-dd-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></a>')}
        <div class="nav-dd-menu"><div class="nav-dd-panel">
${services.map(([n, num, name, line]) => `          <a class="nav-dd-item" href="${n}.html"${current(n)}><span class="nav-dd-n" aria-hidden="true">${num}</span><span class="nav-dd-t"><b>${name}</b><span class="nav-dd-d">${line}</span></span><span class="nav-dd-go" aria-hidden="true">→</span></a>`).join('\n')}
          <a class="nav-dd-all" href="services.html">All services<span aria-hidden="true">→</span></a>
        </div></div>
      </div>`);

  const logoRow = refNav.match(/<a href="index\.html"[\s\S]*?<\/a>/)[0];
  const item = (href, label) => `<a href="${href}">${label}<span aria-hidden="true">→</span></a>`;
  const menu = `
<div id="mobile-menu" class="mm" role="dialog" aria-modal="true" aria-label="Menu" aria-hidden="true">
  <div class="wrap" style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding-top:20px;padding-bottom:20px">
    ${logoRow}
    <button type="button" class="mm-close" aria-label="Close menu" style="width:44px;height:44px;border-radius:12px;border:1.5px solid #0F0F10;background:transparent;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F0F10" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
    </button>
  </div>
  <div class="wrap" style="display:flex;flex-direction:column;gap:28px;padding-bottom:32px">
    <nav class="mm-links" aria-label="Mobile">
      ${item('services.html', 'Services')}
      <div class="mm-sub">
        ${item('marketing.html', 'Marketing &amp; Growth')}
        ${item('software.html', 'Software &amp; Automation')}
        ${item('industry.html', 'Industry Solutions')}
      </div>
      ${item('work.html', 'Work')}
      ${item('about.html', 'About')}
    </nav>
    <a class="btn btn-d" href="contact.html" style="min-height:56px;font-size:16px">Book a free call</a>
  </div>
</div>`;
  return nav.replace(/<\/header>$/, menu + '\n</header>');
}

function buildFooter(refFooter) {
  return refFooter
    .replace(FOOT_START, FOOT_START.replace('<div', '<footer'))
    .replace(/<\/div>\s*$/, '</footer>')
    .replace('13cqw', '13vw') // container units -> viewport units (container queries removed)
    .replace(/(white-space:nowrap" aria-hidden="true")>Need Solutions<\/div>/, '$1 class="wordmark" data-text="Need Solutions"></div>')
    .replace('<a href="https://x.com/NSolutions01"', '<a href="https://x.com/NSolutions01" rel="me noopener"')
    // other profiles from site.config.mjs go under X, in the same style
    .replace(/(<a href="https:\/\/x\.com\/NSolutions01"[^>]*>X \/ Twitter<\/a>)/, (m) => m + config.sameAs.filter((u) => !u.includes('x.com'))
      .map((u) => `\n        <a href="${esc(u)}" rel="me noopener" style="text-decoration:none;color:#E4DFD8">${socialName(u)}</a>`).join(''));
}

// ---------------------------------------------------------------- page-specific wiring
function wireContactForm(html) {
  const endpoint = config.formEndpoint || (config.formAccessKey ? 'https://api.web3forms.com/submit' : '');
  const action = endpoint ? ` action="${esc(endpoint)}" method="POST"` : '';
  const subject = 'New enquiry from the Need Solutions website';
  const hidden = config.formEndpoint
    ? `<input type="hidden" name="_subject" value="${subject}">`
    : `<input type="hidden" name="access_key" value="${esc(config.formAccessKey)}"><input type="hidden" name="subject" value="${subject}"><input type="hidden" name="from_name" value="Need Solutions website">`;
  const honeypot = config.formEndpoint ? '_gotcha' : 'botcheck';
  const wa = (config.whatsapp || config.whatsappLink) ? ` data-whatsapp="${esc(waHref())}"` : '';
  html = replaceOnce(html, '<form style="', `<form id="contact-form"${action}${wa} novalidate style="`, 'contact form');
  const fields = [
    ['<input id="f-name" type="text"', '<input id="f-name" name="name" type="text" autocomplete="name" required'],
    ['<input id="f-biz" type="text"', '<input id="f-biz" name="business" type="text" autocomplete="organization"'],
    ['<input id="f-email" type="email"', '<input id="f-email" name="email" type="email" autocomplete="email" required'],
    ['<input id="f-phone" type="tel"', '<input id="f-phone" name="whatsapp" type="tel" autocomplete="tel"'],
    ['<textarea id="f-msg"', '<textarea id="f-msg" name="message"'],
    ['<button type="button" class="btn btn-o"', hidden +
      `<div style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden" aria-hidden="true"><label>Leave empty <input type="text" name="${honeypot}" tabindex="-1" autocomplete="off"></label></div>` +
      '<p id="form-status" class="form-status" role="alert" hidden></p>\n    <button type="submit" class="btn btn-o"'],
  ];
  for (const [from, to] of fields) html = replaceOnce(html, from, to, from);
  html = html.replace(/<input id="(c\d)" type="checkbox"([^>]*)>([^<]+)<\/label>/g,
    (_, id, rest, label) => `<input id="${id}" name="need" value="${esc(decode(label))}" type="checkbox"${rest}>${label}</label>`);
  if ((html.match(/name="need"/g) || []).length !== 4) fail('Expected 4 checkboxes on the contact form.');
  return html;
}

function fixHeadingOrder(html, page) {
  // Same visual classes; only the element level changes so headings never skip a level.
  if (page.ref === 'work.html') html = replaceOnce(html, '<h3 class="h2" style="margin:0">LIP', '<h2 class="h2" style="margin:0">LIP', 'LIP heading')
    .replace('Legal Integrated Platform</span></h3>', 'Legal Integrated Platform</span></h2>');
  if (page.service) html = html.replace(/<h3 class="h3" style="margin-top:12px;margin-bottom:18px">([^<]+)<\/h3>/g,
    '<h2 class="h3" style="margin-top:12px;margin-bottom:18px">$1</h2>');
  return html;
}

function aboutPhotos(html) {
  const slot = (alt, file, ratio, radius) => {
    const info = imageInfo[file];
    if (!info) { warnings.push(`photo ${file} not found in assets/images`); return null; }
    return `<img src="/assets/images/${info.webp}" alt="${esc(alt)}" width="${info.w}" height="${info.h}" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;aspect-ratio:${ratio};object-fit:cover;border-radius:${radius}">`;
  };
  let i = 0;
  return html.replace(/<div data-picture-slot style="width:100%;aspect-ratio:([^;]+);[^"]*border-radius:(\d+px)[^"]*">([^<]+)<\/div>/g, (m, ratio, radius, label) => {
    if (label === 'Team or studio photo') return config.studioPhoto ? slot(`The ${BRAND} team`, config.studioPhoto, ratio, radius) ?? m : m;
    const file = config.portraits?.[i]; const name = config.team?.[i] || ''; i++;
    return file ? slot(name || `${BRAND} team member`, file, ratio, radius) ?? m : m;
  });
}

// ---------------------------------------------------------------- structured data
function faqFrom(html) {
  const re = /<div style="border-bottom:1px solid #E3DCD2;padding:24px 0"><b style="font-size:18px">([\s\S]*?)<\/b><p class="body" style="margin-top:8px">([\s\S]*?)<\/p><\/div>/g;
  const out = [];
  for (const [, q, a] of html.matchAll(re)) {
    const answer = stripTags(a);
    if (/\[[A-Z ]+\]/.test(answer)) continue; // unconfirmed answers stay out of search data
    out.push({ '@type': 'Question', name: stripTags(q), acceptedAnswer: { '@type': 'Answer', text: answer } });
  }
  return out;
}

function jsonLd(page, html) {
  const url = abs(page.route);
  const org = {
    '@type': 'ProfessionalService',
    '@id': abs('/#organization'),
    name: BRAND,
    alternateName: ALT_NAMES,
    url: abs('/'),
    logo: { '@type': 'ImageObject', url: abs('/assets/images/logo.png'), width: 256, height: 256 },
    image: abs('/assets/images/og-image.jpg'),
    description: BLURB,
    slogan: 'We help businesses grow through technology.',
    areaServed: { '@type': 'Country', name: 'Nigeria' },
    address: { '@type': 'PostalAddress', addressCountry: 'NG', ...(config.city && { addressLocality: config.city }) },
    openingHours: 'Mo-Fr 09:00-18:00',
    knowsAbout: ['Social media', 'Content strategy', 'Digital marketing', 'Lead generation', 'Custom software', 'Automation', 'AI integration', 'Websites', 'Legal tech', 'Operational systems'],
    sameAs: config.sameAs,
    ...(config.email && { email: config.email }),
    ...(config.whatsapp && { telephone: config.whatsapp }),
  };
  const website = { '@type': 'WebSite', '@id': abs('/#website'), url: abs('/'), name: BRAND, alternateName: ALT_NAMES, inLanguage: 'en', publisher: { '@id': org['@id'] } };
  const webpage = {
    '@type': page.type, '@id': url + '#webpage', url, name: page.title, description: page.description, inLanguage: 'en',
    isPartOf: { '@id': website['@id'] }, about: { '@id': org['@id'] },
  };
  const graph = [org, website, webpage];
  if (page.route !== '/') {
    const items = [{ name: 'Home', route: '/' }];
    if (page.parent) items.push({ name: 'Services', route: '/services' });
    items.push({ name: page.name, route: page.route });
    const crumbs = { '@type': 'BreadcrumbList', '@id': url + '#breadcrumb', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.route) })) };
    webpage.breadcrumb = { '@id': crumbs['@id'] };
    graph.push(crumbs);
  }
  if (page.service) {
    graph.push({
      '@type': 'Service', '@id': url + '#service', name: page.name, serviceType: page.service.type, description: page.description, url,
      provider: { '@id': org['@id'] }, areaServed: { '@type': 'Country', name: 'Nigeria' },
      hasOfferCatalog: { '@type': 'OfferCatalog', name: page.name, itemListElement: page.service.offers.map((o) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: o } })) },
    });
  }
  const faq = faqFrom(html);
  if (faq.length) graph.push({ '@type': 'FAQPage', '@id': url + '#faq', mainEntity: faq });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// ---------------------------------------------------------------- document
function head(page, css, ld, { noindex = false, preloadHero = false } = {}) {
  const og = abs('/assets/images/og-image.jpg');
  const hero = imageInfo['hero-architecture.jpg'];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">'}
${SITE && !noindex ? `<link rel="canonical" href="${abs(page.route)}">\n` : ''}<meta name="theme-color" content="#FAF8F5">
<meta name="application-name" content="${BRAND}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${BRAND}">
<meta property="og:locale" content="en_NG">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
${SITE ? `<meta property="og:url" content="${abs(page.route)}">\n` : ''}<meta property="og:image" content="${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Abstract orange and cream architecture with a person standing at the top of a staircase">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="${esc(config.twitter)}">
<meta name="twitter:title" content="${esc(page.title)}">
<meta name="twitter:description" content="${esc(page.description)}">
<meta name="twitter:image" content="${og}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/favicon-96.png" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="alternate" type="text/plain" href="/llms.txt" title="${BRAND} summary for AI assistants">
<link rel="preload" href="/assets/fonts/plus-jakarta-sans-variable-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/instrument-serif-italic-latin.woff2" as="font" type="font/woff2" crossorigin>
${preloadHero ? `<link rel="preload" as="image" href="/assets/images/${hero.webp}" imagesrcset="${hero.srcset}" imagesizes="(max-width: 760px) 100vw, 1120px" fetchpriority="high">\n` : ''}<style>${css}</style>
${ld ? `<script type="application/ld+json">${ld}</script>\n` : ''}<script src="/assets/js/site.js" defer></script>
</head>`;
}

function rewriteLinks(html) {
  return html.replace(/href="([a-z]+)\.html(#[\w-]+)?"/g, (m, name, hash = '') => {
    if (!(name in ROUTES)) fail(`Link to unknown page ${name}.html`);
    return `href="${ROUTES[name]}${hash}"`;
  });
}

async function buildCss() {
  const fonts = (await fs.readFile(path.join(ASSETS, 'css', 'fonts.css'), 'utf8')).replace(/url\('\.\.\/fonts\//g, "url('/assets/fonts/");
  const site = (await fs.readFile(path.join(ASSETS, 'css', 'site.css'), 'utf8'))
    .replace(/@container\s*\(/g, '@media (') // guide: container queries -> media queries at the same widths
    .replace(';container-type:inline-size', '');
  if (/@container|container-type/.test(site)) fail('site.css still has container queries');
  const extra = await fs.readFile(path.join(ROOT, 'src', 'extra.css'), 'utf8');
  return (fonts + site + extra).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '').replace(/\s*([{};,])\s*/g, '$1').replace(/;}/g, '}');
}

// ---------------------------------------------------------------- text versions for AI
function pageText(html) {
  let main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  main = main
    .replace(/<header[\s\S]*?<\/header>/g, '')
    .replace(/<form[\s\S]*?<\/form>/g, '')
    .replace(/<div class="marquee-group" aria-hidden="true">[\s\S]*?<\/div>/g, '')
    .replace(/<span aria-hidden="true"[^>]*><\/span>/g, ' · ')
    .replace(/<\/span>\s*<span/g, '</span>\n<span')
    .replace(/<h1[^>]*>/g, '\n\n# ').replace(/<h2[^>]*>/g, '\n\n## ').replace(/<h3[^>]*>/g, '\n\n### ')
    .replace(/<li[^>]*>/g, '\n- ')
    .replace(/<\/(h\d|p|div|li|section|ul|a)>|<br\s*\/?>|<hr[^>]*>/g, '\n')
    .replace(/<b[^>]*>/g, '').replace(/<[^>]+>/g, '');
  return decode(main).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l, i, a) => l && !(l === ' · ') )
    .join('\n').replace(/^· |\n· /g, '\n').replace(/(\n#)/g, '\n$1').trim();
}

// ---------------------------------------------------------------- main
async function main() {
  await fs.rm(OUT, { recursive: true, force: true });
  await fs.mkdir(path.join(OUT, 'assets', 'js'), { recursive: true });
  await fs.cp(path.join(ASSETS, 'fonts'), path.join(OUT, 'assets', 'fonts'), { recursive: true });
  await fs.copyFile(path.join(ROOT, 'src', 'site.js'), path.join(OUT, 'assets', 'js', 'site.js'));
  // Files in public/ go to the site root unchanged (e.g. Google Search Console verification)
  if (await exists(path.join(ROOT, 'public'))) await fs.cp(path.join(ROOT, 'public'), OUT, { recursive: true });
  await buildImages();
  const css = await buildCss();

  const built = {};
  for (const page of PAGES) {
    const src = await fs.readFile(path.join(REF, page.ref), 'utf8');
    let body = src.slice(src.indexOf('<body>') + 6, src.lastIndexOf('</body>')).trim();

    // shared nav
    const ns = body.indexOf(NAV_START);
    const ne = body.indexOf(NAV_END, ns) + NAV_END.length;
    if (ns === -1 || ne < NAV_END.length) fail(`Nav not found in ${page.ref}`);
    const nav = buildNav(body.slice(ns, ne), page);

    // shared footer (the last </div> closes the page wrapper)
    const fs_ = body.indexOf(FOOT_START);
    const fe = body.lastIndexOf('</div>');
    if (fs_ === -1) fail(`Footer not found in ${page.ref}`);
    const footer = buildFooter(body.slice(fs_, fe).trimEnd());

    let content;
    if (page.ref === 'index.html') {
      // The homepage nav sits inside the hero (same cream background), so <main> wraps the hero.
      const heroStart = body.indexOf('<div class="hero-a"');
      content = body.slice(0, heroStart) + '<main id="main">\n' + body.slice(heroStart, ns) + nav + body.slice(ne, fs_) + '</main>\n' + footer + '\n</div>';
    } else {
      content = body.slice(0, ns) + nav + '\n<main id="main">\n' + body.slice(ne, fs_) + '</main>\n' + footer + '\n</div>';
    }

    if (page.ref === 'contact.html') content = wireContactForm(content);
    if (page.ref === 'about.html') content = aboutPhotos(content);
    content = fixHeadingOrder(content, page);
    content = rewriteImages(content);
    content = content.replace(/<img src="\/assets\/images\/logo\.webp" alt="" width="40" height="40"[^>]*>/g,
      '<img src="/assets/images/logo-80.webp" alt="" width="40" height="40" style="display:block;width:40px;height:40px">');
    content = content.replace(/<img src="\/assets\/images\/logo\.webp" alt="" width="34" height="34"[^>]*>/g,
      '<img src="/assets/images/logo-68.webp" alt="" width="34" height="34" loading="lazy" decoding="async" style="display:block;width:34px;height:34px">');
    content = rewriteLinks(content);
    content = fillPlaceholders(content);

    const html = `${head(page, css, jsonLd(page, content), { preloadHero: page.route === '/' })}\n<body>\n${content}\n</body>\n</html>\n`;
    built[page.route] = html;
    await fs.writeFile(path.join(OUT, outFile(page.route)), html);
  }

  // 404 page, built from the same shell
  {
    const page = { route: '/404', title: `Page not found · ${BRAND}`, description: BLURB };
    const idx = built['/about'];
    const shellStart = idx.indexOf('<body>');
    const mainStart = idx.indexOf('<main id="main">') + '<main id="main">'.length;
    const mainEnd = idx.indexOf('</main>');
    const inner = `
<div class="wrap" style="padding-top:64px;padding-bottom:120px">
  <div class="eyebrow">404</div>
  <h1 class="h1" style="margin-top:22px;max-width:900px">This page doesn't exist. <span class="s" style="color:#E8590C">Let's get you back.</span></h1>
  <div class="btns" style="display:flex;gap:12px;flex-wrap:wrap;margin-top:34px">
    <a class="btn btn-d" href="/">Go to the homepage</a>
    <a class="btn btn-l" href="/contact">Book a free call</a>
  </div>
</div>
`;
    const html = head(page, css, null, { noindex: true }) + '\n' + idx.slice(shellStart, mainStart).replace(' aria-current="page"', '') + inner + idx.slice(mainEnd);
    await fs.writeFile(path.join(OUT, '404.html'), html);
  }

  collectMissing(Object.values(built).join('\n'));

  // --- robots.txt: everyone welcome, AI crawlers named explicitly
  const aiBots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'anthropic-ai',
    'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'Bingbot', 'CCBot', 'meta-externalagent', 'DuckAssistBot', 'YouBot', 'Amazonbot'];
  const robots = ['User-agent: *', 'Allow: /', '', '# AI assistants and AI search are welcome to read and cite this site.',
    ...aiBots.flatMap((b) => [`User-agent: ${b}`, 'Allow: /', '']),
    ...(SITE ? [`Sitemap: ${SITE}/sitemap.xml`] : [])].join('\n') + '\n';
  await fs.writeFile(path.join(OUT, 'robots.txt'), robots);

  // --- sitemap.xml
  if (SITE) {
    const prio = { '/': '1.0', '/services': '0.9', '/marketing': '0.9', '/software': '0.9', '/industry': '0.9', '/contact': '0.8', '/work': '0.8', '/about': '0.7', '/privacy': '0.3' };
    const urls = PAGES.map((p) => `  <url><loc>${abs(p.route)}</loc><lastmod>${TODAY}</lastmod><priority>${prio[p.route]}</priority></url>`).join('\n');
    await fs.writeFile(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  }

  // --- llms.txt (https://llmstxt.org) and the full text of every page
  const full = PAGES.map((p) => `<page url="${abs(p.route)}" title="${p.title}">\n${pageText(built[p.route])}\n</page>`).join('\n\n');
  await fs.writeFile(path.join(OUT, 'llms-full.txt'), `# ${BRAND}: full site text\n\n> ${BLURB}\n\n${full}\n`);
  const contactLines = [
    `- Book a free strategy call: ${abs('/contact')}`,
    config.email && `- Email: ${config.email}`,
    (config.whatsapp || config.whatsappLink) && `- WhatsApp: ${waHref()}`,
    ...config.sameAs.map((s) => `- ${socialName(s)}: ${s}`),
  ].filter(Boolean);
  const llms = `# ${BRAND}

> ${BLURB} We help businesses grow through technology.

${BRAND} (also written NeedSolutions) is a marketing, software and automation company based in ${config.city ? config.city + ', ' : ''}Nigeria. We'll bring you customers with planned and consistent marketing. Then we'll build the software and automation that lets your team serve them without the chaos.

## Services

${PAGES.filter((p) => p.service).map((p) => `- [${p.name}](${abs(p.route)}): ${p.description} Includes: ${p.service.offers.join(', ')}.`).join('\n')}

## Pages

${PAGES.filter((p) => !p.service).map((p) => `- [${p.name || 'Home'}](${abs(p.route)}): ${p.description}`).join('\n')}

## Contact

${contactLines.join('\n')}

## Optional

- [Full text of every page](${abs('/llms-full.txt')})
`;
  await fs.writeFile(path.join(OUT, 'llms.txt'), llms);

  // --- manifest (cache headers live in vercel.json)
  await fs.writeFile(path.join(OUT, 'site.webmanifest'), JSON.stringify({
    name: BRAND, short_name: BRAND, description: BLURB, start_url: '/', display: 'browser',
    background_color: '#FAF8F5', theme_color: '#FAF8F5',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  }, null, 2));

  await verify(built);

  console.log(`Built ${PAGES.length} pages + 404 into dist/${SITE ? ` for ${SITE}` : ''}`);
  if (warnings.length) {
    console.log('\nStill to do before launch:');
    for (const w of [...new Set(warnings)]) console.log('  - ' + w);
  }
}

// Check every internal link and anchor resolves.
async function verify(built) {
  const ids = {};
  for (const [route, html] of Object.entries(built)) ids[route] = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const problems = [];
  for (const [route, html] of Object.entries(built)) {
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      if (/^(https?:|mailto:|tel:)/.test(href) || href.startsWith('/assets/') || /^\/[\w.-]+\.(ico|png|webmanifest|txt)$/.test(href)) continue;
      const [p, hash] = href.split('#');
      const target = p === '' ? route : p;
      if (!(target in built)) { problems.push(`${route}: link to missing page ${href}`); continue; }
      if (hash && !ids[target].has(hash)) problems.push(`${route}: missing anchor ${href}`);
    }
    if (/\.html"/.test(html.replace(/\/(index|404)\.html/g, ''))) problems.push(`${route}: still links to a .html file`);
    for (const [, src] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
      if (!(await exists(path.join(OUT, src)))) problems.push(`${route}: missing file ${src}`);
    }
  }
  if (problems.length) fail('Link check failed:\n' + problems.join('\n'));
}

main().catch((e) => { console.error('\nBuild failed: ' + e.message); process.exit(1); });
