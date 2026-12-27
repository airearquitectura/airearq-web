/* Genera dist/: una página HTML real por sección y por proyecto (SEO + rastreable por IA sin JS),
   404, sitemap, robots, llms.txt y cabeceras. Sin dependencias: `node build.js`.
   Contenido: si existe la variable SANITY_PROJECT_ID lo trae de Sanity; si no, de data/*.json.
   En Netlify corre en cada deploy (ver netlify.toml) y toma el dominio de la variable URL. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SRC = __dirname;
const OUT = path.join(SRC, 'dist');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const slug = (p) => p.slug || slugify(p.title);

/* ---------- medidas de imágenes locales (lee la cabecera JPEG/PNG, sin librerías) ---------- */
function imgSize(file) {
  try {
    const b = fs.readFileSync(file);
    if (b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  } catch (e) { /* sin medida */ }
  return null;
}

/* ---------- Sanity (opcional) ---------- */
async function fromSanity(S) {
  const id = process.env.SANITY_PROJECT_ID, ds = process.env.SANITY_DATASET || 'production';
  const groq = encodeURIComponent(`{
    "settings": *[_id == "siteSettings"][0]{_updatedAt, seo_description, phones[]{name, display, number}, phone_display, whatsapp_number, instagram_url, instagram_handle, email, studio, studio_full, hero_word,
      "contact": {"intro": contact_intro},
      "about": {"city": city, "address": address, "paragraphs": about}},
    "projects": *[_type == "project" && !(_id in path("drafts.**"))] | order(order asc, year desc){
      _updatedAt, title, "slug": slug.current, year, category, location, area, status, team, description, featured, order,
      "hero": portadaHorizontal.asset->url, "cover": portadaVertical.asset->url,
      "images": images[].asset->url,
      "cats": images[].categoria,
      "dims": images[].asset->metadata.dimensions{width, height},
      "planos": planos[]{title, "url": asset->url}
    }
  }`);
  // api (no apicdn): el build corre justo después de publicar y necesita el dato fresco
  const r = await fetch(`https://${id}.api.sanity.io/v2024-01-01/data/query/${ds}?query=${groq}`);
  if (!r.ok) throw new Error('Sanity ' + r.status);
  const { result } = await r.json();
  const st = result.settings || {};
  Object.keys(st).forEach((k) => {
    if (st[k] == null) return;
    if (k === '_updatedAt') { S._updatedAt = st[k]; return; }
    if (k === 'contact') { S.contact = Object.assign({}, S.contact, Object.fromEntries(Object.entries(st.contact).filter(([, v]) => v != null))); return; }
    if (k === 'about') { S.about = Object.assign({}, S.about, Object.fromEntries(Object.entries(st.about).filter(([, v]) => v != null))); return; }
    S[k] = st[k];
  });
  return (result.projects || []).map((p) => {
    // imágenes, categorías y medidas van en paralelo: se descartan juntas las que no tienen archivo
    const keep = (p.images || []).map((u, k) => k).filter((k) => p.images[k]);
    return Object.assign({}, p, {
      images: keep.map((k) => p.images[k]),
      cats: keep.map((k) => (p.cats || [])[k] || 'Foto'),
      dims: keep.map((k) => { const d = (p.dims || [])[k]; return d ? [d.width, d.height] : null; }),
      planos: (p.planos || []).filter((d) => d && d.url)
    });
  });
}

(async function main() {
  const S = JSON.parse(read('data/settings.json'));
  let P = JSON.parse(read('data/projects.json')).projects || [];
  if (process.env.SANITY_PROJECT_ID) {
    P = await fromSanity(S);
    console.log(`Sanity: ${P.length} proyectos`);
  } else {
    P = P.map((p) => Object.assign({}, p, { dims: p.dims || (p.images || []).map((im) => imgSize(path.join(SRC, im))) }));
  }

  // solo vista previa (netlify.toml, deploy-preview): superpone los cambios que en Sanity siguen en borrador
  if (process.env.BORRADORES_PREVIA) {
    const drafts = JSON.parse(read('data/borradores-previa.json'));
    const live = P.map(slug);
    P.forEach((p) => Object.assign(p, drafts[slug(p)]));
    Object.keys(drafts).filter((k) => !live.includes(k)).forEach((k) => P.push(drafts[k])); // proyectos nuevos
  }

  const SITE = String(process.env.URL || S.site_url || '').replace(/\/+$/, '');
  const NOINDEX = !!S.noindex; // demo: nadie la indexa hasta tener el contenido real
  // CDN de imágenes de Netlify: siempre en Netlify, o forzado desde settings (sirve también con dominio propio y deploy a mano)
  const CDN = process.env.IMAGE_CDN ? process.env.IMAGE_CDN === '1' : (process.env.NETLIFY === 'true' || S.image_cdn === 'netlify');
  const abs = (u) => (SITE ? SITE + u : u);
  const absImg = (p) => (!p ? '' : /^https?:/.test(p) ? p : abs('/' + String(p).replace(/^\/+/, '')));
  const studio = S.studio || 'AIRE';
  const fullName = studio + (S.studio_full ? ' — ' + S.studio_full : '');
  const baseDesc = S.seo_description || '';
  // primera imagen del hero (misma regla que aire.js): portada horizontal si existe
  // mismo orden que aire.js: número "Orden" de Sanity; sin número, al final por año desc → estado → nombre
  const RANK = (st) => { st = (st || '').toLowerCase(); return /terminad|en obra/.test(st) ? 0 : /proceso|progreso/.test(st) ? 1 : /proyecto|propuesta/.test(st) ? 2 : 3; };
  const ORD = (p) => (typeof p.order === 'number' ? p.order : 1e9);
  P.sort((a, b) => ORD(a) - ORD(b) || (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0) || RANK(a.status) - RANK(b.status) || String(a.title).localeCompare(String(b.title), 'es', { numeric: true }));
  const heroP = P.filter((p) => p.hero), heroF = heroP.filter((p) => p.featured);
  const firstImg = heroP.length ? [(heroF[0] || heroP[0]).hero] : (P.find((p) => p.featured && p.images && p.images[0]) || P.find((p) => p.images && p.images[0]) || {}).images;
  // misma URL que arma main.js, para que el preload de la portada sea la misma descarga
  const imgUrl = (p, w) => {
    if (/^https:\/\/cdn\.sanity\.io\/images\//.test(p)) return p.split('?')[0] + '?w=' + w + '&q=75&auto=format&fit=max';
    if (/^https?:/.test(p)) return p;
    const u = '/' + String(p).replace(/^\/+/, '');
    return CDN ? '/.netlify/images?url=' + encodeURIComponent(u) + '&w=' + w + '&q=72' : u;
  };

  // portada de un proyecto para compartir: primera foto de obra terminada (nunca un plano)
  const coverOf = (p) => {
    if (p.hero) return p.hero;
    const im = p.images || [], c = p.cats || [];
    let k = im.findIndex((u, i) => ['Terminado', 'Foto', undefined, ''].includes(c[i]));
    if (k < 0) k = im.findIndex((u, i) => c[i] !== 'Dibujo');
    return im[k < 0 ? 0 : k];
  };
  const heroSet = heroF.length ? heroF : heroP;
  const featured = heroSet.concat(P.filter((p) => heroSet.indexOf(p) < 0));
  const ogPick = (n) => { const p = featured[n % Math.max(1, featured.length)]; return p ? { image: coverOf(p), imageAlt: 'Fotografía del proyecto ' + p.title + ' de ' + (S.studio_full || studio) } : {}; };
  /* ---------- copia ---------- */
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'data'), { recursive: true });
  ['fonts', 'aire.js', 'aire.css', 'main.js', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'logo.png', 'site.webmanifest']
    .forEach((rel) => { const from = path.join(SRC, rel); if (fs.existsSync(from)) fs.cpSync(from, path.join(OUT, rel), { recursive: true }); });
  try {
    const esb = require('esbuild');
    ['aire.js', 'main.js', 'aire.css'].forEach((f) => {
      const out = esb.transformSync(read(f), { loader: f.endsWith('.css') ? 'css' : 'js', minify: true, target: f.endsWith('.css') ? ['chrome90', 'safari14'] : 'es2018', legalComments: 'none' });
      fs.writeFileSync(path.join(OUT, f), out.code);
    });
    console.log('minificado con esbuild');
  } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  fs.writeFileSync(path.join(OUT, 'data/settings.json'), JSON.stringify(S));
  fs.writeFileSync(path.join(OUT, 'data/projects.json'), JSON.stringify({ projects: P }));

  const V = crypto.createHash('md5').update(read('aire.js') + read('aire.css') + read('main.js')).digest('hex').slice(0, 8);
  const tpl = read('index.html').replace(/__V__/g, V).replace('__CDN__', CDN ? ' data-cdn' : '');

  const org = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    '@id': abs('/#estudio'),
    name: S.studio_full || studio,
    alternateName: studio,
    description: baseDesc,
    url: SITE || undefined,
    logo: absImg('logo.png'),
    image: firstImg ? absImg(firstImg[0]) : absImg('logo.png'),
    telephone: (S.phones && S.phones.length) ? S.phones.map((p) => p.display) : (S.phone_display || undefined),
    email: S.email || undefined,
    address: (S.about && S.about.address) ? { '@type': 'PostalAddress', streetAddress: S.about.address, addressLocality: S.about.city, addressCountry: 'AR' } : undefined,
    areaServed: 'AR',
    knowsAbout: (S.services || []).length ? S.services.map((s) => s.title) : undefined,
    sameAs: S.instagram_url ? [S.instagram_url] : undefined
  };

  /* ---------- HTML que leen buscadores e IA sin ejecutar JS (oculto a la vista; la app lo reemplaza al cargar) ---------- */
  const nav = '<nav aria-label="Principal"><a href="/">Inicio</a> · <a href="/trabajos/">Trabajos</a> · <a href="/contenido/">Contenido</a> · <a href="/info/">Info</a> · <a href="/contacto/">Contacto</a></nav>';
  const tel = S.whatsapp_number ? `https://wa.me/${esc(S.whatsapp_number)}` : '';
  const footer = '<footer><p>' + esc(fullName) + (S.about ? ' · ' + esc(S.about.address) + ', ' + esc(S.about.city) : '') + '</p><p>' +
    ((S.phones && S.phones.length) ? S.phones.map((p) => `<a href="https://wa.me/${esc(p.number)}">WhatsApp ${esc(p.name)} ${esc(p.display)}</a>`).join(' · ') : (tel ? `<a href="${tel}">WhatsApp ${esc(S.phone_display)}</a>` : '')) +
    (S.instagram_url ? ` · <a href="${esc(S.instagram_url)}">Instagram ${esc(S.instagram_handle || '')}</a>` : '') +
    (S.email ? ` · <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : '') + '</p></footer>';
  const projItem = (p) => `<li><a href="/proyecto/${slug(p)}/">${esc(p.title)}</a> — ${[p.category, p.year, p.location].filter(Boolean).map(esc).join(', ')}</li>`;
  const projList = '<ul>' + P.map(projItem).join('') + '</ul>';
  const ssr = (body) => '<header><a href="/">' + esc(studio) + '</a> ' + nav + '</header><main>' + body + '</main>' + footer;

  function page({ route, title, desc, image, imageAlt, type, jsonld, body, noindex, preload }) {
    const url = route === null ? null : abs(route);
    const head = [
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(desc)}">`,
      noindex || NOINDEX ? '<meta name="robots" content="noindex,nofollow">' : '<meta name="robots" content="index,follow,max-image-preview:large">',
      url && SITE ? `<link rel="canonical" href="${esc(url)}">` : '',
      `<meta property="og:type" content="${type || 'website'}">`,
      `<meta property="og:site_name" content="${esc(fullName)}">`,
      '<meta property="og:locale" content="es_AR">',
      `<meta property="og:title" content="${esc(title)}">`,
      `<meta property="og:description" content="${esc(desc)}">`,
      url && SITE ? `<meta property="og:url" content="${esc(url)}">` : '',
      ...(SITE ? (() => {
        const src = absImg(image || 'logo.png'), san = /^https:\/\/cdn\.sanity\.io\/images\//.test(src);
        const og = san ? src.split('?')[0] + '?w=1200&h=630&fit=crop&crop=entropy&fm=jpg&q=80' : src;
        const alt = esc(imageAlt || title);
        return [`<meta property="og:image" content="${esc(og)}">`, `<meta property="og:image:secure_url" content="${esc(og)}">`,
          san ? '<meta property="og:image:type" content="image/jpeg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">' : '<meta property="og:image:type" content="image/png">',
          `<meta property="og:image:alt" content="${alt}">`,
          '<meta name="twitter:card" content="summary_large_image">',
          `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(desc)}">`,
          `<meta name="twitter:image" content="${esc(og)}">`, `<meta name="twitter:image:alt" content="${alt}">`];
      })() : []),
      preload || '',
      jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''
    ].filter(Boolean).join('\n');
    return tpl.replace('<!--HEAD-->', head).replace('<!--SSR-->', body ? ssr(body) : '');
  }
  const write = (route, html) => {
    const dir = path.join(OUT, route);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html);
  };

  // preload de la primera foto de portada (es el LCP): mismo srcset que arma aire.js
  const heroWs = [800, 1200, 1600, 2000, 2400];
  const heroPreload = firstImg && firstImg[0] ? (() => {
    const urls = heroWs.map((w) => imgUrl(firstImg[0], w));
    return urls[0] !== urls[urls.length - 1]
      ? `<link rel="preload" as="image" imagesrcset="${urls.map((u, k) => esc(u) + ' ' + heroWs[k] + 'w').join(', ')}" imagesizes="100vw" fetchpriority="high">`
      : `<link rel="preload" as="image" href="${esc(urls[0])}" fetchpriority="high">`;
  })() : '';

  const about = ((S.about && S.about.paragraphs) || []).map((t) => `<p>${esc(t)}</p>`).join('');
  const services = (S.services || []).length ? '<h2>Servicios</h2><ul>' + S.services.map((s) => `<li><strong>${esc(s.title)}</strong>: ${esc(s.text)}</li>`).join('') + '</ul>' : '';
  const urls = [];
  const pages = [
    { route: '/', title: fullName, desc: baseDesc, ...ogPick(0), jsonld: org, preload: heroPreload,
      body: `<h1>${esc(fullName)}</h1><p>${esc(baseDesc)}</p><h2>Proyectos</h2>${projList}` },
    { route: '/trabajos/', title: 'Trabajos — ' + studio, desc: 'Proyectos de arquitectura e interiorismo de ' + fullName + '.', ...ogPick(1),
      body: `<h1>Trabajos</h1>${projList}` },
    { route: '/contenido/', title: 'Contenido — ' + studio, desc: 'Listado completo de proyectos de ' + studio + ': tipo, año y estado.', ...ogPick(2),
      body: `<h1>Contenido</h1>${projList}` },
    { route: '/info/', title: 'Info — ' + studio, desc: 'Sobre ' + (S.studio_full || studio) + ': estudio de arquitectura en ' + ((S.about && S.about.city) || 'Buenos Aires') + '. Enfoque, servicios y equipo.', ...ogPick(3), jsonld: org,
      body: `<h1>Info</h1>${about}${services}` },
    { route: '/contacto/', title: 'Contacto — ' + studio, desc: (S.contact && S.contact.intro) || baseDesc, ...ogPick(4), jsonld: org,
      body: `<h1>Contacto</h1><p>${esc(S.contact && S.contact.intro)}</p>` }
  ];
  // fecha real de última edición (Sanity): proyectos por su cuenta; listados = el cambio más reciente; info/contacto = ajustes generales
  const day = (t) => (t ? String(t).slice(0, 10) : null);
  const newest = [S._updatedAt].concat(P.map((p) => p._updatedAt)).filter(Boolean).sort().pop();
  const pageMod = (r) => (/info|contacto/.test(r || '') ? day(S._updatedAt) : day(newest));
  pages.forEach((pg) => { write(pg.route, page(pg)); urls.push({ u: pg.route, mod: pageMod(pg.route) }); });

  P.forEach((p) => {
    const route = '/proyecto/' + slug(p) + '/';
    const desc = (p.description || '').slice(0, 155) || `${p.title}: ${[p.category, p.location, p.year].filter(Boolean).join(', ')}. Proyecto de ${fullName}.`;
    const imgs = p.images || [];
    const jsonld = [
      {
        '@context': 'https://schema.org', '@type': 'CreativeWork', name: p.title, description: p.description || undefined,
        dateCreated: p.year ? String(p.year) : undefined, locationCreated: p.location ? { '@type': 'Place', name: p.location } : undefined,
        genre: p.category, image: imgs.slice(0, 10).map(absImg), creator: { '@id': abs('/#estudio'), '@type': 'Organization', name: S.studio_full || studio },
        url: SITE ? abs(route) : undefined
      },
      {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Inicio', item: abs('/') },
          { '@type': 'ListItem', position: 2, name: 'Trabajos', item: abs('/trabajos/') },
          { '@type': 'ListItem', position: 3, name: p.title, item: abs(route) }
        ]
      }
    ];
    const dl = [['Tipo', p.category], ['Año', p.year], ['Ubicación', p.location], ['Superficie', p.area], ['Estado', p.status], ['Equipo', p.team]]
      .filter((r) => r[1]).map((r) => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('');
    // sin <img> acá: estaría todo junto "en pantalla" y el navegador bajaría las 30 fotos antes de que monte la app.
    // Google encuentra las imágenes por el sitemap (image:image) y el JSON-LD.
    const body = `<article><h1>${esc(p.title)}</h1>${p.description ? `<p>${esc(p.description)}</p>` : ''}<dl>${dl}</dl><p>${imgs.length} imágenes del proyecto.</p>` +
      '</article><p><a href="/trabajos/">← Todos los trabajos</a></p>';
    write(route, page({ route, title: p.title + ' — ' + studio, desc, image: coverOf(p), imageAlt: 'Fotografía del proyecto ' + p.title + (p.location ? ', ' + p.location : ''), type: 'article', jsonld, body }));
    urls.push({ u: route, imgs, mod: day(p._updatedAt) });
  });

  fs.writeFileSync(path.join(OUT, '404.html'), page({ route: null, title: 'Página no encontrada — ' + studio, desc: baseDesc, noindex: true, body: '<h1>Página no encontrada</h1>' }));

  /* ---------- sitemap (con imágenes), robots y llms.txt ---------- */
  const today = new Date().toISOString().slice(0, 10);
  if (SITE) {
    fs.writeFileSync(path.join(OUT, 'sitemap.xml'),
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
      urls.map((x) => `  <url><loc>${esc(SITE + x.u)}</loc><lastmod>${x.mod || today}</lastmod>` +
        (x.imgs || []).slice(0, 20).map((im) => `<image:image><image:loc>${esc(absImg(im))}</image:loc></image:image>`).join('') + '</url>').join('\n') + '\n</urlset>\n');
  }
  // buscadores e IA (respuesta y búsqueda) tienen acceso explícito cuando el sitio es indexable
  const bots = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended'];
  fs.writeFileSync(path.join(OUT, 'robots.txt'), NOINDEX
    ? 'User-agent: *\nDisallow: /\n'
    : bots.map((b) => `User-agent: ${b}`).join('\n') + '\nAllow: /\n\nUser-agent: *\nAllow: /\n' + (SITE ? `\nSitemap: ${SITE}/sitemap.xml\n` : ''));
  fs.writeFileSync(path.join(OUT, 'llms.txt'),
    `# ${fullName}\n\n> ${baseDesc}\n\n` +
    (S.about ? `Estudio en ${S.about.city}. ${((S.about.paragraphs || [])[0] || '')}\n\n` : '') +
    `Contacto: WhatsApp ${(S.phones && S.phones.length) ? S.phones.map((p) => p.name + ' ' + p.display).join(', ') : (S.phone_display || '')}${S.instagram_url ? ' · Instagram ' + S.instagram_url : ''}${S.email ? ' · ' + S.email : ''}\n\n` +
    '## Secciones\n\n' + [['Trabajos', '/trabajos/'], ['Contenido (listado)', '/contenido/'], ['Info y servicios', '/info/'], ['Contacto', '/contacto/']].map(([t, u]) => `- [${t}](${abs(u)})`).join('\n') +
    '\n\n## Proyectos\n\n' + P.map((p) => `- [${p.title}](${abs('/proyecto/' + slug(p) + '/')}): ${[p.category, p.year, p.location].filter(Boolean).join(', ')}`).join('\n') + '\n');

  /* ---------- cabeceras: seguridad (CSP incluida) y caché ---------- */
  const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob: https://cdn.sanity.io; connect-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none'; frame-ancestors 'none'; upgrade-insecure-requests";
  fs.writeFileSync(path.join(OUT, '_headers'), `/*
${NOINDEX ? '  X-Robots-Tag: noindex, nofollow\n' : ''}  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Cross-Origin-Opener-Policy: same-origin
/aire.js
  Cache-Control: public, max-age=31536000, immutable
/aire.css
  Cache-Control: public, max-age=31536000, immutable
/main.js
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/data/*
  Cache-Control: public, max-age=0, must-revalidate
`);

  console.log(`dist/ listo: ${urls.length} páginas + 404 · CDN ${CDN ? 'sí' : 'no'}${SITE ? ' · dominio ' + SITE : ''}`);
})().catch((e) => { console.error(e); process.exit(1); });
