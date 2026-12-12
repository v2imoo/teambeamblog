/* teambeam.blog static generator — zero dependencies.
 * Run: node build.js
 * Reads /content/*.md, writes /site.
 * JSON-LD is always built from JS objects via JSON.stringify, so a
 * malformed-structured-data error (like a stray doubled quote) is impossible.
 * A validation gate at the end re-parses every emitted ld+json block and fails loudly on any error.
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(ROOT, 'site');
const ASSETS = path.join(ROOT, 'assets');

/* ---------------------------------------------------------------- CONFIG */
const SITE = {
  name: 'TeamBeam Blog',
  brand: 'TeamBeam',
  origin: 'https://teambeam.blog',
  tagline: 'Designed. Delivered. Measured.',
  strap: 'People · Teams · Organisations · Beyond',
  email: 'start@teambeam.in',
  emails: { in: 'start@teambeam.in', us: 'start@teambeam.us' },
  homes: { in: 'https://teambeam.in', us: 'https://teambeam.us', go: 'https://teambeam.in/go' },
  social: {
    LinkedIn: 'https://www.linkedin.com/company/teambeam',
    Instagram: 'https://www.instagram.com/teambeamoutings',
    X: 'https://x.com/teambeamoutings',
    YouTube: 'https://www.youtube.com/@teambeamoutings',
    Facebook: 'https://www.facebook.com/teambeamoutings'
  },
  ogImage: 'https://teambeam.blog/assets/img/og-default.png'
};

// Fixed pillar colour system — each pillar owns one accent that never changes between updates.
const PILLARS = {
  P1:  { slug: 'team-health',       name: 'Team Health',            color: '#F4634E', blurb: 'The eight dimensions of a working team, at team and organisation level.' },
  P2:  { slug: 'measurement',       name: 'Measurement & Proof',    color: '#E8940F', blurb: 'How we know a team investment worked — the Day 14/30/60 view.' },
  P3:  { slug: 'the-method',        name: 'The Method',             color: '#0FA3A3', blurb: 'Diagnostic-first design: read the team before you design the day.' },
  P4:  { slug: 'moments',           name: 'Moments That Matter',    color: '#7C5CD6', blurb: 'Onboarding, merger, restructure, burnout, kickoff, milestone.' },
  P5:  { slug: 'roles',             name: 'Roles & Decisions',      color: '#1565C0', blurb: 'Written to the real problem of each person who decides.' },
  P6:  { slug: 'functions',         name: 'Functions & Units',      color: '#2E9E5B', blurb: 'Sales, engineering, support, operations, finance, leadership.' },
  P7:  { slug: 'industries',        name: 'Industries',             color: '#3B4CCA', blurb: 'High-value sectors across India and the USA. GCCs as the bridge.' },
  P8:  { slug: 'human-layer-ai',    name: 'The Human Layer & AI',   color: '#D6297A', blurb: 'What AI changes about team work — and what it cannot.' },
  P9:  { slug: 'occasions',         name: 'Occasions',              color: '#F07A1E', blurb: 'Marking the calendar so it means something. Secular, inclusive.' },
  P10: { slug: 'behind-the-work',   name: 'Behind the Work',        color: '#5A6B7B', blurb: 'Facilitators, venue and experience partners, collaborators.' }
};
const BEAM = Object.values(PILLARS).map(p => p.color); // the spectrum strip
const BUILD_ID = Date.now(); // cache-bust the stylesheet on every deploy

/* The eight offerings, market-neutral. Each is a "window" — a quiet route into the
 * reader's own home (teambeam.in by default; upgraded to teambeam.us for US readers by the
 * data-geo-svc handler in the footer). No comparison, no "go to the India site" — just doors. */
const OFFERINGS = [
  { name:'Team Experiences',          path:'/team-experiences',         blurb:'Focused experiences that build the one thing a team is missing — a few hours to a full day.' },
  { name:'Offsites & Retreats',       path:'/offsites-retreats',        blurb:'Multi-day offsites and retreats, sourced, planned and run end to end, anywhere in the world.' },
  { name:'Development & Facilitation', path:'/development-facilitation', blurb:'Expert facilitation, leadership sessions and assessment-led development.' },
  { name:'Impact & CSR',              path:'/impact-csr',               blurb:'Team days that give back — building, greening and community work, done for real.' },
  { name:'Beam Occasions',            path:'/beam-occasions',           blurb:'Marking the calendar so it means something. Secular, inclusive, never clichéd.' },
  { name:'Beam Journeys',             path:'/beam-journeys',            blurb:'Longer arcs that move a team over weeks, not a single afternoon.' },
  { name:'The Beam Platform',         path:'/beam-platform',            blurb:'Always-on team health — diagnostic, planning and measurement in one place.' },
  { name:'Self-Serve & Kits',         path:'/self-serve-kits',          blurb:'Run it yourself. Ready-made kits and playbooks for teams that lead their own.' }
];

/* ---------------------------------------------------------------- HELPERS */
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function attr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;');}

function parseFrontmatter(raw){
  const m = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if(!m) return { meta:{}, body: raw };
  const meta = {}; const body = m[2];
  m[1].split('\n').forEach(line=>{
    if(!line.trim() || /^\s*#/.test(line)) return;
    const i = line.indexOf(':'); if(i<0) return;
    const k = line.slice(0,i).trim(); let v = line.slice(i+1).trim();
    if(v.length>1 && ((v[0]==='"'&&v.slice(-1)==='"')||(v[0]==="'"&&v.slice(-1)==="'"))) v = v.slice(1,-1).trim(); // strip wrapping quotes
    if(typeof v==='string' && !v.startsWith('[') && !v.startsWith('{')) v = v.replace(/\\"/g,'"');
    if(v.startsWith('[')||v.startsWith('{')){ try{ v = JSON.parse(v);}catch(e){/* leave string */} }
    meta[k]=v;
  });
  return { meta, body };
}

// Minimal, deterministic Markdown -> HTML for the subset we author.
function md(src, heads){
  const used={};
  const lines = src.replace(/\r\n/g,'\n').split('\n');
  const out=[]; let i=0;
  const inline = t => esc(t)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,x,u)=>`<a href="${attr(u)}">${x}</a>`)
    .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*]+)\*/g,'$1<em>$2</em>');
  while(i<lines.length){
    let line=lines[i];
    if(!line.trim()){i++;continue;}
    if(/^#{1,6}\s/.test(line)){const l=line.match(/^#+/)[0].length;const raw=line.replace(/^#+\s/,'');let id=slugify(raw.replace(/[*_`]/g,''))||'section';if(used[id]){used[id]++;id+='-'+used[id];}else used[id]=1;if(heads&&l===2)heads.push({id,text:raw.replace(/[*_`]/g,'')});out.push(`<h${l} id="${id}">${inline(raw)}</h${l}>`);i++;continue;}
    if(/^---\s*$/.test(line)){out.push('<hr>');i++;continue;}
    if(/^>\s?/.test(line)){const b=[];while(i<lines.length&&/^>\s?/.test(lines[i])){b.push(lines[i].replace(/^>\s?/,''));i++;}out.push(`<blockquote>${inline(b.join(' '))}</blockquote>`);continue;}
    if(/^\s*[-*]\s+/.test(line)){const items=[];while(i<lines.length&&/^\s*[-*]\s+/.test(lines[i])){items.push(`<li>${inline(lines[i].replace(/^\s*[-*]\s+/,''))}</li>`);i++;}out.push(`<ul>${items.join('')}</ul>`);continue;}
    if(/^\s*\d+\.\s+/.test(line)){const items=[];while(i<lines.length&&/^\s*\d+\.\s+/.test(lines[i])){items.push(`<li>${inline(lines[i].replace(/^\s*\d+\.\s+/,''))}</li>`);i++;}out.push(`<ol>${items.join('')}</ol>`);continue;}
    const para=[];while(i<lines.length&&lines[i].trim()&&!/^(#{1,6}\s|>|---|\s*[-*]\s|\s*\d+\.\s)/.test(lines[i])){para.push(lines[i]);i++;}
    if(para.length===0){i++;continue;} // guard: never stall
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return out.join('\n');
}

function readTime(body){const w=body.split(/\s+/).length;return Math.max(2,Math.round(w/200))+' min read';}

// US deep-leaf parity — every path below is verified present on teambeam.us (from the live sitemap).
const US_SHARED = new Set([
  '/why-teambeam','/why-teambeam-the-method','/why-teambeam-measurement-impact','/why-teambeam-results',
  '/who-we-serve','/development-facilitation','/beam-occasions','/careers',
  '/what-we-do','/destinations','/resources','/about',
  '/occasions','/who-we-serve-industries-technology','/who-we-serve-moments-onboarding',
  '/who-we-serve-moments-post-merger','/who-we-serve-moments-sales-kickoff'
]);
function usTargetFor(path){
  if(!path) return '';
  if(US_SHARED.has(path)) return path;                 // exact page confirmed on both homes
  if(path === '/occasions') return '/beam-occasions';  // safety net for any unverified path
  if(path.startsWith('/who-we-serve')) return '/who-we-serve';
  return path;
}

/* ---------------------------------------------------------------- CONFIG (v3: additions)
 * Everything an editor may want to change without touching templates lives here. */
Object.assign(SITE, {
  // Same name, address, phone on all three sites and Google Business Profile.
  offices: [
    { name:'TeamBeam Pune', street:'WeWork Futura, Magarpatta, Hadapsar', city:'Pune', region:'Maharashtra', postal:'411013', country:'IN', phone:'+91 75175 00777', email:'start@teambeam.in' },
    { name:'TeamBeam San Francisco', street:'600 California St, 11th Floor', city:'San Francisco', region:'CA', postal:'94108', country:'US', phone:'+1 415 404-9200', email:'start@teambeam.us' }
  ],
  // Newsletter. Leave newsletterAction empty until the list tool (double opt-in) exists:
  // the form then falls back to a plain email request. Set it to the tool's form URL to go live.
  newsletterName: 'TeamBeam Notes',
  newsletterAction: '',
  // Pages on the home sites. Only add a link here after the page is live.
  legal: [['Privacy','https://teambeam.in/privacy'],['Terms','https://teambeam.in/terms'],['Accessibility','https://teambeam.in/accessibility']]   // add more pairs only after the page is live
});
// Bylines. In an article's frontmatter write:  author: v2   or   author: komal
// No author line = "TeamBeam team" (never guessed).
const AUTHORS = {
  komal: { name:'Komal Vijay', role:'Founder and Managing Partner' },
  v2:    { name:'Vijay W.',    role:'Founder' },
  vani:  { name:'Vani',        role:'Leader' }
};
// Default author by pillar when an article has no author line (edit freely; an article's own author line wins).
const PILLAR_AUTHOR = { P1:'vani', P2:'v2', P3:'v2', P4:'komal', P5:'v2', P6:'vani', P7:'komal', P8:'v2', P9:'komal', P10:'komal' };
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function niceDate(d){ if(!d) return ''; const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? (+m[3])+' '+MONTHS[+m[2]-1]+' '+m[1] : String(d); }
function authorKey(a){ const k=String(a.author||'').toLowerCase(); return AUTHORS[k]?k:null; }
function authorOf(a){ const k=authorKey(a); return k?AUTHORS[k]:null; }
// Timestamps: article time is optional (time: 14:30 in frontmatter, India time); default 09:00 IST.
function stamp(d,t){ return d+'T'+(t||'09:00')+':00+05:30'; }
function niceTime(t){ const m=String(t||'09:00').match(/^(\d{1,2}):(\d{2})/); if(!m) return ''; let h=+m[1]; const ap=h>=12?'pm':'am'; h=h%12||12; return h+':'+m[2]+' '+ap+' IST'; }
function slugify(s){ return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''); }

/* ---------------------------------------------------------------- JSON-LD (always via stringify) */
const ORG_ID = SITE.homes.in + '/#organization';
function orgNode(){
  return {
    '@type':'Organization', '@id':ORG_ID, name:'TeamBeam', alternateName:'TeamBeam Outings', url:SITE.homes.in, email:SITE.email,
    logo: SITE.origin + '/assets/img/apple-touch-icon.png',
    slogan:'We build teams. And we prove it.',
    contactPoint: SITE.offices.map(o=>({'@type':'ContactPoint',telephone:o.phone,email:o.email,areaServed:o.country,contactType:'customer service',availableLanguage:'English'})),
    location: SITE.offices.map(o=>({'@type':'Place',name:o.name,address:{'@type':'PostalAddress',streetAddress:o.street,addressLocality:o.city,addressRegion:o.region,postalCode:o.postal,addressCountry:o.country}})),
    description:'TeamBeam designs, delivers and measures corporate team experiences. Diagnostic-first design and Day 14/30/60 measurement.',
    sameAs:[SITE.homes.us, ...Object.values(SITE.social)]
  };
}
function personNode(key){
  const p = AUTHORS[key]; if(!p) return null;
  return { '@type':'Person', '@id':SITE.origin+'/about/#'+key, name:p.name, jobTitle:p.role, worksFor:{'@id':ORG_ID} };
}
function jsonLd(obj){
  const s = JSON.stringify(obj).replace(/</g,'\\u003c'); // safe inside <script>
  JSON.parse(s);
  return `<script type="application/ld+json">${s}</script>`;
}

/* ---------------------------------------------------------------- SHELL */
function head(p){
  const url = SITE.origin + p.path;
  const graph = { '@context':'https://schema.org', '@graph':[ orgNode(), ...p.nodes ] };
  const art = p.article ? `
<meta property="article:published_time" content="${attr(p.article.published)}">
<meta property="article:modified_time" content="${attr(p.article.modified)}">
<meta property="article:section" content="${attr(p.article.section)}">
<meta name="author" content="${attr(p.article.author)}">` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${attr(p.desc)}">
<meta name="ai-summary" content="${attr(p.ai||p.desc)}">
<link rel="canonical" href="${attr(url)}">
<link rel="alternate" hreflang="en" href="${attr(url)}">
<link rel="alternate" hreflang="x-default" href="${attr(url)}">
<meta name="robots" content="${p.noindex?'noindex,follow':'index,follow,max-image-preview:large,max-snippet:-1'}">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<meta property="og:type" content="${p.ogType||'website'}">
<meta property="og:locale" content="en_IN">
<meta property="og:locale:alternate" content="en_US">
<meta property="og:site_name" content="TeamBeam Blog">
<meta property="og:title" content="${attr(p.title)}">
<meta property="og:description" content="${attr(p.desc)}">
<meta property="og:url" content="${attr(url)}">
<meta property="og:image" content="${attr(SITE.ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${attr(p.title)}">
<meta name="twitter:description" content="${attr(p.desc)}">
<meta name="twitter:image" content="${attr(SITE.ogImage)}">${art}
<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/Bricolage.woff2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/Jakarta.woff2" crossorigin>
<link rel="stylesheet" href="/assets/styles.css?v=${BUILD_ID}">
<link rel="alternate" type="application/rss+xml" title="TeamBeam Blog" href="/rss.xml">
<link rel="alternate" type="application/feed+json" title="TeamBeam Blog" href="/feed.json">
${jsonLd(graph)}
</head>
<body class="${p.body||''}">
${header()}
<main id="main">`;
}

// Menu data is filled once per build (see run()).
let MENU = { trending:[], roles:[], moments:[] };

function miniLinks(list){ return list.map(a=>`<a class="mega__link" href="/${a.slug}/"><span>${esc(a.title)}</span><small>${esc(a.read)}</small></a>`).join(''); }

function header(){
  const pill = Object.values(PILLARS).map(p=>`<a class="mega__item" href="/${p.slug}/" style="--c:${p.color}"><span class="dot"></span>${esc(p.name)}</a>`).join('');
  const startHere = MENU.trending.length ? `<div class="mega__side"><span class="mega__h">Start here</span>${miniLinks(MENU.trending)}</div>` : '';
  const services = OFFERINGS.map(o=>`<a class="mega__item" data-geo-svc data-path="${attr(o.path)}" href="${attr(SITE.homes.in+o.path)}" rel="noopener"><span class="dot" style="--c:var(--amber)"></span>${esc(o.name)}</a>`).join('');
  return `<a class="skip" href="#main">Skip to content</a>
<header class="nav" id="nav">
  <div class="util"><div class="util__in">
    <span class="util__l">One business, two homes</span>
    <span class="util__r"><a href="${SITE.homes.in}" rel="noopener">teambeam.in</a><a href="${SITE.homes.us}" rel="noopener">teambeam.us</a><a href="/insights/">Search</a><a data-geo-cta href="${SITE.homes.go}">Contact us</a></span>
  </div></div>
  <div class="nav__in">
    <a class="brand" href="/" aria-label="TeamBeam Blog home">
      <span class="brand__mark" aria-hidden="true">&#923;</span>
      <span class="brand__word">TEAM<b>BEAM</b></span>
      <span class="brand__blog">blog</span>
    </a>
    <nav class="nav__links" aria-label="Primary">
      <div class="has-mega"><button class="megabtn" aria-expanded="false" aria-controls="mega-topics">Topics <span aria-hidden="true">&#9662;</span></button>
        <div class="mega" id="mega-topics"><div class="mega__in"><div class="mega__main"><span class="mega__h">Ten pillars</span><div class="mega__grid">${pill}</div></div>${startHere}</div></div></div>
      <div class="has-mega"><button class="megabtn" aria-expanded="false" aria-controls="mega-who">Who it is for <span aria-hidden="true">&#9662;</span></button>
        <div class="mega" id="mega-who"><div class="mega__in"><div class="mega__main"><span class="mega__h">By role</span>${miniLinks(MENU.roles)}<a class="mega__all" href="/${PILLARS.P5.slug}/">All roles &rarr;</a></div><div class="mega__side"><span class="mega__h">By moment</span>${miniLinks(MENU.moments)}<a class="mega__all" href="/${PILLARS.P4.slug}/">All moments &rarr;</a></div></div></div></div>
      <div class="has-mega"><button class="megabtn" aria-expanded="false" aria-controls="mega-work">Our work <span aria-hidden="true">&#9662;</span></button>
        <div class="mega" id="mega-work"><div class="mega__in"><div class="mega__main"><span class="mega__h">What we make</span><div class="mega__grid">${services}</div></div><div class="mega__side"><span class="mega__h">How we work</span><a class="mega__link" href="/${PILLARS.P3.slug}/"><span>The method: Scan, Design, Build, Deliver, Measure</span></a><a class="mega__link" href="/${PILLARS.P2.slug}/"><span>Measurement and proof</span></a></div></div></div></div>
      <a href="/insights/">All insights</a>
      <a href="/about/">About</a>
      <a class="cta" data-geo-cta href="${SITE.homes.go}">Talk to us</a>
    </nav>
    <button class="burger" aria-label="Menu" aria-expanded="false" aria-controls="drawer"><span></span><span></span><span></span></button>
  </div>
  <div class="beam" aria-hidden="true"></div>
</header>
<div class="drawer" id="drawer">
  <a href="/insights/">All insights</a>
  ${Object.values(PILLARS).map(p=>`<a href="/${p.slug}/" style="--c:${p.color}"><span class="dot"></span>${esc(p.name)}</a>`).join('')}
  <a href="/about/">About</a>
  <a href="${SITE.homes.in}" rel="noopener">teambeam.in &#8599;</a>
  <a href="${SITE.homes.us}" rel="noopener">teambeam.us &#8599;</a>
  <a class="cta" data-geo-cta href="${SITE.homes.go}">Talk to us</a>
</div>`;
}

function mailBoth(){
  return `<a href="mailto:${SITE.emails.in}">${SITE.emails.in}</a> for India and the world, or <a href="mailto:${SITE.emails.us}">${SITE.emails.us}</a> for the USA`;
}
const HOMES_NAV = [
  ['What we do','/what-we-do'], ['How we work','/why-teambeam'], ["Who it's for",'/who-we-serve'],
  ['Where we go','/destinations'], ['Tools','/resources'], ['About','/about']
];

function newsletterBlock(){
  const act = SITE.newsletterAction;
  const consent = 'We use your email only to send this newsletter. One click unsubscribes you. Your details are handled under India’s Digital Personal Data Protection Act and, for US readers, CAN-SPAM.';
  const form = act
    ? `<form class="nl__form" action="${attr(act)}" method="post"><label class="sr" for="nl-email">Email address</label><input id="nl-email" name="email" type="email" required autocomplete="email" placeholder="you@company.com"><button class="cta" type="submit">Subscribe</button></form>`
    : `<a class="cta" href="mailto:${SITE.emails.in}?subject=${encodeURIComponent('Subscribe me to '+SITE.newsletterName)}&body=${encodeURIComponent('Please add me to '+SITE.newsletterName+'. I agree to receive it by email.')}">Subscribe by email</a>`;
  return `<section class="nl" aria-labelledby="nl-h"><div class="nl__in">
    <div class="nl__t">${beamHead('nl__head')}<div><h2 id="nl-h">${esc(SITE.newsletterName)}</h2><p>One story, one guide and one idea a month, on how teams work and how to prove it. No filler.</p></div>
    <div>${form}<p class="nl__fine">${esc(consent)}</p></div>
  </div></section>`;
}

function footer(opts){
  opts = opts||{};
  const soc = Object.entries(SITE.social).map(([n,u])=>`<a href="${attr(u)}" rel="noopener">${esc(n)}</a>`).join('');
  const cols = Object.values(PILLARS).map(p=>`<a href="/${p.slug}/">${esc(p.name)}</a>`).join('');
  const homes = HOMES_NAV.map(([n,p])=>`<span class="fh"><span class="fh__n">${esc(n)}</span><a href="${attr(SITE.homes.in+p)}" rel="noopener">India <span aria-hidden="true">&#8599;</span></a><a href="${attr(SITE.homes.us+p)}" rel="noopener">US <span aria-hidden="true">&#8599;</span></a></span>`).join('');
  const legal = SITE.legal.map(([n,u])=>`<a href="${attr(u)}" rel="noopener">${esc(n)}</a>`).join(' · ');
  const addr = SITE.offices.map(o=>`<address class="foot__addr"><b>${esc(o.name)}</b><br>${esc(o.street)}, ${esc(o.city)} ${esc(o.postal)}<br><a href="tel:${o.phone.replace(/[^+\d]/g,'')}">${esc(o.phone)}</a> · <a href="mailto:${o.email}">${esc(o.email)}</a></address>`).join('');
  return `</main>
${opts.noNewsletter?'':newsletterBlock()}
<section class="ready"><div class="ready__in"><h2>Ready to get started?</h2><p>Tell us what you are trying to change. We reply within one working day.</p><a class="cta cta--light" data-geo-cta href="${SITE.homes.go}">Talk to us</a></div></section>
<footer class="foot">
  <div class="foot__in">
    <div class="foot__brand">
      <span class="brand__mark" aria-hidden="true">&#923;</span>
      <span class="brand__word">TEAM<b>BEAM</b> <span class="brand__blog">blog</span></span>
      <p class="foot__line">${esc(SITE.tagline)}<br>${esc(SITE.strap)}</p>
      <p class="foot__write">Have a view, a question, or a story? Write to us at ${mailBoth()}.</p>
      <div class="foot__soc">${soc}</div>
    </div>
    <nav class="foot__col" aria-label="Pillars"><span class="foot__h">Topics</span>${cols}</nav>
    <nav class="foot__col" aria-label="Read"><span class="foot__h">Read</span><a href="/insights/">All insights</a><a href="/about/">About</a><a href="/rss.xml">RSS</a><a href="/feed.json">JSON feed</a><a href="/llms.txt">llms.txt</a><a href="/sitemap.xml">Sitemap</a></nav>
    <div class="foot__col"><span class="foot__h">Offices</span>${addr}</div>
  </div>
  <div class="foot__homes"><span class="foot__homes-h">Explore both homes</span><div class="foot__homes-grid">${homes}</div></div>
  <div class="foot__legal">One business, two homes — <a href="${SITE.homes.in}">teambeam.in</a> for India and the world, <a href="${SITE.homes.us}">teambeam.us</a> for the USA. &copy; ${new Date().getFullYear()} TeamBeam.${legal?'<br>'+legal:''}</div>
</footer>
<script>
(function(){
  var nav=document.getElementById('nav');
  var b=document.querySelector('.burger'),d=document.getElementById('drawer');
  if(b&&d){b.addEventListener('click',function(){var o=!d.classList.contains('open');d.style.top=nav.getBoundingClientRect().bottom+'px';d.classList.toggle('open',o);b.classList.toggle('open',o);b.setAttribute('aria-expanded',String(o));});
    d.querySelectorAll('a').forEach(function(l){l.addEventListener('click',function(){d.classList.remove('open');b.classList.remove('open');b.setAttribute('aria-expanded','false');});});}
  var btns=[].slice.call(document.querySelectorAll('.megabtn'));
  function closeAll(except){btns.forEach(function(x){if(x!==except){x.setAttribute('aria-expanded','false');document.getElementById(x.getAttribute('aria-controls')).classList.remove('open');}});}
  btns.forEach(function(x){var m=document.getElementById(x.getAttribute('aria-controls')),wrap=x.parentNode;
    function open(o){closeAll(o?x:null);x.setAttribute('aria-expanded',String(o));m.classList.toggle('open',o);}
    x.addEventListener('click',function(){open(x.getAttribute('aria-expanded')!=='true');});
    if(window.matchMedia&&matchMedia('(hover:hover)').matches){wrap.addEventListener('mouseenter',function(){open(true);});wrap.addEventListener('mouseleave',function(){open(false);});}});
  document.addEventListener('click',function(e){if(!e.target.closest('.has-mega'))closeAll(null);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeAll(null);});
  try{var tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'';var host='${SITE.homes.go}';
    if(/Kolkata|Calcutta/.test(tz))host='${SITE.homes.in}';else if(/America|US\\/|New_York|Chicago|Denver|Los_Angeles/.test(tz))host='${SITE.homes.us}';
    document.querySelectorAll('[data-geo-cta]').forEach(function(a){a.setAttribute('href',host);});
    var sbase=/Kolkata|Calcutta/.test(tz)?'${SITE.homes.in}':(/America|New_York|Chicago|Denver|Los_Angeles/.test(tz)?'${SITE.homes.us}':'${SITE.homes.in}');
    document.querySelectorAll('[data-geo-svc]').forEach(function(a){var p=a.getAttribute('data-path');if(p)a.setAttribute('href',sbase+p);});}catch(e){}
})();
</script>
</body></html>`;
}


/* ---------------------------------------------------------------- ILLUSTRATIONS + BEAM POSES
 * Spot illustrations are original geometric drawings, one per pillar, built from the pillar colour.
 * Beam is the same character everywhere: poses are real frames of the approved wave clip
 * (assets/img/beam-pose-*-v1.webp) plus a head crop (beam-head-v1.webp). No labels or marks on any of them. */
function spot(key, c){
  const n='#0D2137', a='#E8940F', f=`fill="${c}"`, fn=`fill="${n}"`, fa=`fill="${a}"`;
  let g='';
  if(key==='P1'){ for(let i=0;i<8;i++){const t=i/8*Math.PI*2-Math.PI/2;g+=`<circle cx="${(120+40*Math.cos(t)).toFixed(1)}" cy="${(60+40*Math.sin(t)).toFixed(1)}" r="${i===0?9:7}" ${i===0?fa:f}/>`;} g+=`<circle cx="120" cy="60" r="40" fill="none" stroke="${n}" stroke-opacity=".18" stroke-width="2"/><circle cx="120" cy="60" r="15" ${fn}/>`; }
  else if(key==='P2'){ g=`<rect x="64" y="70" width="28" height="32" rx="4" ${f} opacity=".55"/><rect x="106" y="50" width="28" height="52" rx="4" ${f} opacity=".8"/><rect x="148" y="24" width="28" height="78" rx="4" ${f}/><polyline points="78,62 120,42 162,16" fill="none" stroke="${a}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="162" cy="16" r="6" ${fa}/><line x1="50" y1="102" x2="190" y2="102" stroke="${n}" stroke-opacity=".3" stroke-width="2"/>`; }
  else if(key==='P3'){ for(let i=0;i<5;i++) g+=`<rect x="${42+30*i}" y="${96-(18+14*i)}" width="26" height="${18+14*i}" rx="4" ${i===4?fa:f} opacity="${i===4?1:(.45+i*.13).toFixed(2)}"/>`; }
  else if(key==='P4'){ g=`<line x1="30" y1="70" x2="210" y2="70" stroke="${n}" stroke-opacity=".3" stroke-width="3"/>`; [40,80,120,160,200].forEach((x,i)=>{g+=`<circle cx="${x}" cy="70" r="${i===2?12:7}" ${i===2?fa:f}/><line x1="${x}" y1="70" x2="${x}" y2="${i===2?30:48}" stroke="${n}" stroke-opacity=".35" stroke-width="2"/>`;}); }
  else if(key==='P5'){ const P=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" /><path d="M${x-r*1.7} ${y+r*3.2} q${r*1.7} ${-r*2.6} ${r*3.4} 0z"/>`; g=`<g ${f} opacity=".55">${P(70,48,12)}</g><g ${f} opacity=".55">${P(170,48,12)}</g><g ${fa}>${P(120,40,16)}</g>`; }
  else if(key==='P6'){ for(let r=0;r<2;r++)for(let q=0;q<3;q++) g+=`<rect x="${52+q*52}" y="${22+r*44}" width="44" height="36" rx="6" ${(r===1&&q===1)?fa:f} opacity="${(r===1&&q===1)?1:(.4+q*.15).toFixed(2)}"/>`; }
  else if(key==='P7'){ [[46,44],[70,70],[94,54],[118,82],[142,40],[166,64],[190,50]].forEach(([x,h],i)=>{g+=`<rect x="${x-10}" y="${102-h}" width="22" height="${h}" rx="2" ${i===3?fa:f} opacity="${i===3?1:.6}"/>`;}); g+=`<line x1="30" y1="102" x2="210" y2="102" stroke="${n}" stroke-opacity=".3" stroke-width="2"/>`; }
  else if(key==='P8'){ g=`<circle cx="76" cy="62" r="26" ${f}/><rect x="136" y="38" width="48" height="48" rx="8" ${fn}/><path d="M104 62 C116 30 124 30 136 56" fill="none" stroke="${a}" stroke-width="3" stroke-dasharray="3 6" stroke-linecap="round"/><circle cx="120" cy="30" r="6" ${fa}/>`; }
  else if(key==='P9'){ g=`<rect x="60" y="26" width="120" height="74" rx="8" fill="none" stroke="${n}" stroke-opacity=".3" stroke-width="2"/><rect x="60" y="26" width="120" height="16" rx="8" ${f}/>`; for(let r=0;r<3;r++)for(let q=0;q<5;q++){const x=76+q*22,y=56+r*16,hot=(r===1&&q===3);g+=`<circle cx="${x}" cy="${y}" r="${hot?7:3}" ${hot?fa:f} opacity="${hot?1:.5}"/>`;} }
  else { g=`<line x1="70" y1="100" x2="70" y2="22" stroke="${n}" stroke-width="3"/><line x1="120" y1="100" x2="120" y2="30" stroke="${n}" stroke-width="3"/><line x1="170" y1="100" x2="170" y2="40" stroke="${n}" stroke-width="3"/><path d="M70 22 L108 34 L70 46z" ${f}/><path d="M120 30 L158 42 L120 54z" ${fa}/><path d="M170 40 L204 50 L170 60z" ${f} opacity=".6"/>`; }
  return `<svg class="spot" viewBox="0 0 240 120" role="img" aria-hidden="true" focusable="false">${g}</svg>`;
}
const POSES = { wave:[384,640], hello:[384,640], point:[384,640] };
function beamPose(pose, cls){
  const d=POSES[pose]; return `<img class="beamfig ${cls||''}" src="/assets/img/beam-pose-${pose}-v1.webp" width="${d[0]}" height="${d[1]}" alt="" loading="lazy" decoding="async">`;
}
function beamHead(cls){ return `<img class="beamhead ${cls||''}" src="/assets/img/beam-head-v1.webp" width="240" height="240" alt="" loading="lazy" decoding="async">`; }

function tagList(a){ return String(a.tags||'').split(',').map(t=>t.trim()).filter(Boolean); }
function relatedByTags(a, all, n){
  const t = new Set(tagList(a).map(x=>x.toLowerCase()));
  return all.filter(x=>x.slug!==a.slug).map(x=>({x, sc: tagList(x).filter(y=>t.has(y.toLowerCase())).length*2 + (x.pillar===a.pillar?1:0)}))
    .filter(o=>o.sc>0).sort((p,q)=>q.sc-p.sc || (q.x.date||'').localeCompare(p.x.date||'')).slice(0,n).map(o=>o.x);
}

/* ---------------------------------------------------------------- CARDS */
function card(a, o){
  o = o||{};
  const p = PILLARS[a.pillar];
  const who = authorOf(a);
  return `<a class="card" href="/${a.slug}/" style="--c:${p.color}" data-p="${p.slug}" data-t="${attr((a.title+' '+a.summary+' '+(a.tags||'')).toLowerCase())}">
    <span class="card__art" aria-hidden="true">${spot(a.pillar,p.color)}</span>
    <span class="card__eyebrow">${esc(p.name)}</span>
    ${o.num?`<span class="card__num" aria-hidden="true">${o.num}</span>`:''}
    <span class="card__title">${esc(a.title)}</span>
    <span class="card__sum">${esc(a.summary)}</span>
    <span class="card__meta"><time datetime="${attr(a.date)}">${esc(niceDate(a.date))}</time> · ${esc(a.read)}${who?' · '+esc(who.name):''} <span aria-hidden="true">&rarr;</span></span>
  </a>`;
}

function offerWindow(o, i){
  const c = BEAM[i % BEAM.length];
  return `<div class="offer" style="--c:${c}">
    <span class="offer__edge"></span>
    ${o.tag?`<span class="tagchip">${esc(o.tag)}</span>`:''}
    <span class="offer__name">${esc(o.name)}</span>
    <span class="offer__blurb">${esc(o.blurb)}</span>
    <span class="offer__routes">
      <a class="offer__route" href="${attr(SITE.homes.in+o.path)}" aria-label="${attr(o.name+' — India (teambeam.in)')}">India <span aria-hidden="true">&#8599;</span></a>
      <a class="offer__route" href="${attr(SITE.homes.us+o.path)}" aria-label="${attr(o.name+' — US (teambeam.us)')}">US <span aria-hidden="true">&#8599;</span></a>
    </span>
  </div>`;
}
// Status tags on the eight offerings (the Blanchard "New / Updated / Free" pattern, with TeamBeam's own meanings).
const OFFER_TAGS = { '/team-experiences':'Run by us', '/offsites-retreats':'Run by us', '/development-facilitation':'Run by us', '/impact-csr':'Run by us',
  '/beam-occasions':'Run by us', '/beam-journeys':'Run by us', '/beam-platform':'Platform', '/self-serve-kits':'Facilitator kit' };
OFFERINGS.forEach(o=>{ o.tag = OFFER_TAGS[o.path]||''; });

function relatedBlock(a, all){
  const same = all.filter(x=>x.slug!==a.slug && x.pillar===a.pillar).slice(0,2);
  const others = all.filter(x=>x.slug!==a.slug && x.pillar!==a.pillar).slice(0,3);
  return { same, others };
}

/* ---------------------------------------------------------------- PAGES */
function breadcrumb(items){
  return { '@type':'BreadcrumbList', itemListElement: items.map((it,i)=>({'@type':'ListItem',position:i+1,name:it[0],item:SITE.origin+it[1]})) };
}
function crumbHtml(items){
  return `<nav class="crumbs" aria-label="Breadcrumb">${items.map((it,i)=> i<items.length-1?`<a href="${it[1]}">${esc(it[0])}</a><span aria-hidden="true">/</span>`:`<span aria-current="page">${esc(it[0])}</span>`).join('')}</nav>`;
}

function articlePage(a, all){
  const p = PILLARS[a.pillar];
  const rel = relatedBlock(a, all);
  const faq = Array.isArray(a.faq)? a.faq : [];
  const who = authorOf(a);
  const whoKey = authorKey(a);
  const published = stamp(a.date,a.time), modified = a.updated ? stamp(a.updated,a.utime||a.time) : published;
  const words = a.body.split(/\s+/).filter(Boolean).length;
  const url = SITE.origin+'/'+a.slug+'/';
  const crumbs = [['Home','/'],[p.name,'/'+p.slug+'/'],[a.title,'/'+a.slug+'/']];
  const nodes = [
    breadcrumb(crumbs),
    { '@type':'BlogPosting', '@id':url+'#article', headline:a.title.slice(0,110), description:a.summary, datePublished:published, dateModified:modified,
      author: who ? {'@id':SITE.origin+'/about/#'+whoKey} : {'@id':ORG_ID},
      publisher:{'@id':ORG_ID},
      image:[SITE.ogImage],
      mainEntityOfPage:{'@type':'WebPage','@id':url},
      articleSection:p.name, inLanguage:'en', wordCount:words,
      keywords: a.tags||undefined,
      isPartOf:{'@type':'Blog','@id':SITE.origin+'/#blog'},
      speakable:{'@type':'SpeakableSpecification',cssSelector:['.art__key','.art__head h1']} }
  ];
  const pn = who ? personNode(whoKey) : null; if(pn) nodes.push(pn);
  if(faq.length) nodes.push({ '@type':'FAQPage', mainEntity: faq.map(f=>({'@type':'Question',name:f.q,acceptedAnswer:{'@type':'Answer',text:f.a}})) });

  const svcPath  = a.service_path || '';
  const svcLabel = a.service_label || 'See how we work';
  const svcInUrl = svcPath ? SITE.homes.in + svcPath : (a.service_url || SITE.homes.in);
  const svcUsUrl = svcPath ? SITE.homes.us + usTargetFor(svcPath) : (a.service_url ? '' : SITE.homes.us);

  const heads=[]; const bodyHtml = md(a.body, heads);
  const relTags = relatedByTags(a, all, 4);
  const samePillar = all.filter(x=>x.pillar===a.pillar);
  const idx = samePillar.findIndex(x=>x.slug===a.slug);
  const newer = idx>0 ? samePillar[idx-1] : null, older = idx<samePillar.length-1 ? samePillar[idx+1] : null;
  const picks = MENU.trending.filter(x=>x.slug!==a.slug).slice(0,3);
  const shareUrl = encodeURIComponent(url), shareT = encodeURIComponent(a.title);
  const relHtml = `
    <section class="rel">
      ${rel.same.length?`<div class="rel__grp"><h2 class="rel__h">More from ${esc(p.name)}</h2><div class="grid grid--2">${rel.same.map(x=>card(x)).join('')}</div></div>`:''}
    </section>`;
  const faqHtml = faq.length?`<section class="faq" id="faq"><h2>Common questions</h2>${faq.map(f=>`<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>`:'';
  const keyAns = a.ai_summary ? `<div class="art__key">${beamHead('art__keyhead')}<p><span class="art__keyl">The short answer</span>${esc(a.ai_summary)}</p></div>` : '';
  const ser = a.series ? `<a class="art__series" href="/series/${slugify(a.series)}/">Series: ${esc(a.series)}</a>` : '';
  const tocItems = heads.concat(faq.length?[{id:'faq',text:'Common questions'}]:[]);
  const toc = tocItems.length>2 ? `<details class="toc" open><summary>In this article</summary><ol>${tocItems.map(h=>`<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ol></details>` : '';
  const sideMini = x => `<a class="mini" href="/${x.slug}/" style="--c:${PILLARS[x.pillar].color}"><span class="mini__p">${esc(PILLARS[x.pillar].name)}</span><span class="mini__t">${esc(x.title)}</span><span class="mini__m">${esc(niceDate(x.date))} · ${esc(x.read)}</span></a>`;
  const tagChips = tagList(a).map(t=>`<a class="tagc" href="/insights/?q=${encodeURIComponent(t)}">${esc(t)}</a>`).join('');
  const pnav = (older||newer) ? `<nav class="pn" aria-label="More in ${attr(p.name)}">${older?`<a class="pn__a pn__a--prev" href="/${older.slug}/"><span>Previous in ${esc(p.name)}</span><b>${esc(older.title)}</b></a>`:'<span></span>'}${newer?`<a class="pn__a pn__a--next" href="/${newer.slug}/"><span>Next in ${esc(p.name)}</span><b>${esc(newer.title)}</b></a>`:'<span></span>'}</nav>` : '';

  return head({
    path:'/'+a.slug+'/', title:a.title+' · TeamBeam Blog', desc:a.summary, ai:a.ai_summary||a.summary,
    ogType:'article', nodes,
    article:{ published, modified, section:p.name, author: who? who.name : 'TeamBeam' }
  }) + `
  <div class="progress" aria-hidden="true"><i id="prog" style="background:${p.color}"></i></div>
  <div class="artlayout" style="--c:${p.color}">
  <aside class="side side--l" aria-label="Article tools">
    ${toc}
    <div class="sb sb--share"><span class="sb__h">Share</span>
      <a href="https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}" rel="noopener">LinkedIn</a>
      <a href="https://x.com/intent/post?url=${shareUrl}&amp;text=${shareT}" rel="noopener">X</a>
      <a href="mailto:?subject=${shareT}&amp;body=${shareUrl}">Email</a></div>
    <a class="sb sb--back" href="/${p.slug}/">&larr; All of ${esc(p.name)}</a>
  </aside>
  <article class="art" style="--c:${p.color}">
    ${crumbHtml(crumbs)}
    <div class="art__head">
      <a class="art__pill" href="/${p.slug}/"><span class="dot"></span>${esc(p.name)}</a>
      <h1>${esc(a.title)}</h1>
      <p class="art__sum">${esc(a.summary)}</p>
      <p class="art__meta"><span class="art__by">By ${who?esc(who.name):'the TeamBeam team'}</span> · <time datetime="${attr(published)}">${esc(niceDate(a.date))}, ${esc(niceTime(a.time))}</time>${a.updated&&a.updated!==a.date?` · Updated <time datetime="${attr(modified)}">${esc(niceDate(a.updated))}</time>`:''} · ${esc(a.read)}</p>
      ${ser}
    </div>
    ${keyAns}
    <div class="art__body">${bodyHtml}</div>
    ${faqHtml}
    ${pnav}
  </article>
  <aside class="side side--r" aria-label="Related">
    <section class="sb sb--about"><div class="sb__art" aria-hidden="true">${spot(a.pillar,p.color)}</div>
      <div class="sb__pad"><span class="sb__h">About this article</span>
        <p class="sb__by">${who?`<b>${esc(who.name)}</b><span>${esc(who.role)}</span>`:'<b>The TeamBeam team</b>'}</p>
        <p class="sb__when"><time datetime="${attr(published)}">${esc(niceDate(a.date))}</time> · ${esc(niceTime(a.time))}<br>${esc(a.read)}</p>
        <a class="sb__pillar" href="/${p.slug}/"><span class="dot"></span>${esc(p.name)}</a>
        ${tagChips?`<div class="tagcs">${tagChips}</div>`:''}</div></section>
    ${relTags.length?`<section class="sb"><span class="sb__h">Related reads</span>${relTags.map(sideMini).join('')}</section>`:''}
    <section class="sb sb--cta"><div class="sb__beam" aria-hidden="true">${beamPose('hello')}</div>
      <p class="art__ctahead">Want this for your team?</p>
      <p>Tell us what you are trying to change. Write to ${mailBoth()}, or see the work on either home.</p>
      <span class="offer__routes">
        <a class="offer__route" href="${attr(svcInUrl)}" aria-label="${attr(svcLabel+' — India (teambeam.in)')}">India <span aria-hidden="true">&#8599;</span></a>
        ${svcUsUrl?`<a class="offer__route" href="${attr(svcUsUrl)}" aria-label="${attr(svcLabel+' — US (teambeam.us)')}">US <span aria-hidden="true">&#8599;</span></a>`:''}
      </span></section>
    ${picks.length?`<section class="sb"><span class="sb__h">Start here</span>${picks.map(sideMini).join('')}</section>`:''}
    <section class="sb"><span class="sb__h">Browse by pillar</span><div class="pchips">${Object.values(PILLARS).map(q=>`<a href="/${q.slug}/" style="--c:${q.color}"><span class="dot"></span>${esc(q.name)}</a>`).join('')}</div></section>
  </aside>
  </div>
  ${relHtml}
  <script>
  (function(){var bar=document.getElementById('prog'),art=document.querySelector('.art__body');
  function on(){var r=art.getBoundingClientRect(),h=art.offsetHeight-innerHeight*.5;var v=Math.min(1,Math.max(0,-r.top/Math.max(h,1)));bar.style.width=(v*100)+'%';}
  addEventListener('scroll',on,{passive:true});on();
  var links=[].slice.call(document.querySelectorAll('.toc a'));if(!links.length||!('IntersectionObserver' in window))return;
  var map={};links.forEach(function(l){map[l.getAttribute('href').slice(1)]=l;});
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){links.forEach(function(l){l.classList.remove('on');});var l=map[e.target.id];if(l)l.classList.add('on');}});},{rootMargin:'-20% 0px -70% 0px'});
  Object.keys(map).forEach(function(id){var el=document.getElementById(id);if(el)io.observe(el);});})();
  </script>
  ` + footer();
}

function listPage(o){
  // Shared template for pillar and series pages.
  return head({path:o.path, title:o.title, desc:o.desc, nodes:o.nodes}) + `
  <section class="hub" style="--c:${o.color||'var(--blue)'}">
    ${crumbHtml(o.crumbs)}
    <div class="hub__head hub__head--art">
      <div><span class="hub__eyebrow"><span class="dot"></span>${esc(o.eyebrow)}</span>
      <h1>${esc(o.h1)}</h1>
      <p>${esc(o.lead)}</p></div>
      <div class="hub__fig" aria-hidden="true">${o.pk?spot(o.pk,o.color):''}${beamPose('point')}</div>
    </div>
    ${o.list.length?`<div class="grid grid--3">${o.list.map(x=>card(x)).join('')}</div>`:`<p class="empty">Articles in this pillar are on the way. In the meantime, write to us at ${mailBoth()}.</p>`}
  </section>` + footer();
}
function pillarPage(key, all){
  const p = PILLARS[key];
  const list = all.filter(a=>a.pillar===key);
  const crumbs = [['Home','/'],[p.name,'/'+p.slug+'/']];
  return listPage({ path:'/'+p.slug+'/', title:p.name+' · TeamBeam Blog', desc:p.blurb, color:p.color, pk:key, eyebrow:'Pillar', h1:p.name, lead:p.blurb, list, crumbs,
    nodes:[ { '@type':'CollectionPage', name:p.name+' · TeamBeam Blog', url:SITE.origin+'/'+p.slug+'/', description:p.blurb,
      mainEntity:{'@type':'ItemList',itemListElement:list.map((a,i)=>({'@type':'ListItem',position:i+1,url:SITE.origin+'/'+a.slug+'/',name:a.title}))} }, breadcrumb(crumbs) ] });
}
// Series pages exist only when at least one article carries  series: Name  — so no empty pages ever ship.
function seriesPage(name, list){
  const slug = slugify(name);
  const crumbs = [['Home','/'],['Series','/insights/'],[name,'/series/'+slug+'/']];
  return listPage({ path:'/series/'+slug+'/', title:name+' · series · TeamBeam Blog', desc:'A TeamBeam series: '+name+'. '+list.length+' article'+(list.length===1?'':'s')+'.', eyebrow:'Series', h1:name,
    lead:'A short series on one buyer problem, read in order.', list:list.slice().reverse(), crumbs,
    nodes:[ { '@type':'CollectionPage', name:name, url:SITE.origin+'/series/'+slug+'/' }, breadcrumb(crumbs) ] });
}

const DIMENSIONS = ['Trust','Communication','Alignment','Collaboration','Decision-making','Energy','Belonging','Leadership'];

function homePage(all){
  const bySlug = s => all.find(a=>a.slug===s);
  const startPicks = ['P1','P2','P3','P5'].map(k=>all.find(a=>a.pillar===k)).filter(Boolean);
  const latest = all.slice(0,6);
  const nodes = [
    { '@type':'WebSite', '@id':SITE.origin+'/#website', name:'TeamBeam Blog', url:SITE.origin+'/', publisher:{'@id':ORG_ID}, inLanguage:'en',
      potentialAction:{'@type':'SearchAction',target:{'@type':'EntryPoint',urlTemplate:SITE.origin+'/insights/?q={search_term_string}'},'query-input':'required name=search_term_string'} },
    { '@type':'Blog', '@id':SITE.origin+'/#blog', name:'TeamBeam Blog', url:SITE.origin+'/', description:'How to design, deliver and measure team and organisation experiences.', publisher:{'@id':ORG_ID} },
    { '@type':'ItemList', name:'Start here', itemListElement:startPicks.map((a,i)=>({'@type':'ListItem',position:i+1,url:SITE.origin+'/'+a.slug+'/',name:a.title})) }
  ];
  const challenges = DIMENSIONS.map(d=>{
    const a = all.find(x=>x.pillar==='P1' && String(x.tags||'').split(',')[0].trim().toLowerCase()===d.toLowerCase());
    return a ? `<a class="chal" href="/${a.slug}/"><span class="chal__d">${esc(d)}</span><span class="chal__t">${esc(a.title)}</span></a>` : '';
  }).join('');
  const aud = [
    ['Executives', 'cxo-the-retention-math', 'The retention maths, the board question, and what a team investment has to show.'],
    ['HR and People', 'hr-proving-roi-of-culture-spend', 'How to prove the return on culture spend to finance, without inventing a number.'],
    ['Managers and functions', null, 'Sales, engineering, support and leadership teams: what each one actually needs.']
  ].map(([n,s,t])=>{ const a = s&&bySlug(s); const href = a? '/'+a.slug+'/' : '/'+PILLARS.P6.slug+'/'; return `<a class="aud" href="${href}"><span class="aud__n">${esc(n)}</span><span class="aud__t">${esc(t)}</span><span class="aud__go">Read <span aria-hidden="true">&rarr;</span></span></a>`; }).join('');
  const tiles = Object.values(PILLARS).map(p=>
    `<a class="tile" href="/${p.slug}/" style="--c:${p.color}"><span class="tile__dot"></span><span class="tile__name">${esc(p.name)}</span><span class="tile__blurb">${esc(p.blurb)}</span></a>`).join('');
  const resources = [
    ['Free tool','ROI calculator, Team Health Snapshot, Idea Generator','Work out what a team investment is worth, and read your own team before you spend.','/resources'],
    ['Facilitator kit','Self-Serve and Kits','Ready-made kits and playbooks for teams that lead their own.','/self-serve-kits']
  ].map(([t,n,b,p])=>`<a class="res" data-geo-svc data-path="${p}" href="${SITE.homes.in+p}" rel="noopener"><span class="tagchip">${t}</span><span class="res__n">${esc(n)}</span><span class="res__b">${esc(b)}</span><span class="res__go">Open <span aria-hidden="true">&#8599;</span></span></a>`).join('')
   + `<a class="res" href="/insights/"><span class="tagchip">Reading</span><span class="res__n">${all.length} insights across ten pillars</span><span class="res__b">Plain articles with a short answer at the top and common questions at the bottom.</span><span class="res__go">Browse <span aria-hidden="true">&rarr;</span></span></a>`
   + `<a class="res" href="/rss.xml"><span class="tagchip">Subscribe</span><span class="res__n">RSS and JSON feed</span><span class="res__b">Follow new articles in any reader. No account needed.</span><span class="res__go">Open <span aria-hidden="true">&rarr;</span></span></a>`;

  return head({body:'home', path:'/', title:'TeamBeam Outings — designed, delivered, measured', desc:'TeamBeam Outings designs, delivers and measures corporate team experiences. One business, two homes — teambeam.in for India and the world, teambeam.us for the USA.', ai:'TeamBeam Outings is one business with two homes — teambeam.in (India and worldwide) and teambeam.us (USA). It designs, delivers and measures corporate team experiences, offsites and retreats, using a five-stage method (Scan, Design, Build, Deliver, Measure) and Day 14/30/60 measurement. This site also hosts its insights on team health and the human layer of work.', nodes}) + `
  <section class="hero hero--brand hero--split">
    <div class="hero__lede">
      <p class="hero__eyebrow">TeamBeam Outings · ${esc(SITE.strap)}</p>
      <h1 class="hero__h">Designed. Delivered. <span class="grad">Measured.</span></h1>
      <p class="hero__sub">We design, deliver and measure corporate team experiences — offsites, retreats and the everyday moments that make teams and organisations work.</p>
      <div class="hero__cta"><a class="cta" href="#start">Start here</a><a class="cta cta--ghost" href="#offerings">See what we make</a></div>
    </div>
    <div class="hero__media">
      <div class="hero__media-inner">
        ${beamHero({cta:'.hero__cta .cta', hideOn:'.foot', sizes:'(max-width:820px) 150px, 185px'})}
      </div>
      <div class="hero__media-beam" aria-hidden="true"></div>
    </div>
  </section>

  <section class="sect" id="start">
    <div class="sect__head"><h2>Start here</h2><a class="sech__all" href="/insights/">All insights &rarr;</a></div>
    <ol class="picks">${startPicks.map((a,i)=>`<li>${card(a,{num:String(i+1).padStart(2,'0')})}</li>`).join('')}</ol>
  </section>

  <section class="statband" aria-label="TeamBeam at a glance">
    <div class="statband__in">
      <div class="stat"><span class="stat__n">8</span><span class="stat__l">dimensions of team health we read</span></div>
      <div class="stat"><span class="stat__n">5</span><span class="stat__l">stages: Scan, Design, Build, Deliver, Measure</span></div>
      <div class="stat"><span class="stat__n">14/30/60</span><span class="stat__l">day follow-ups that show what stuck</span></div>
      <div class="stat"><span class="stat__n">${all.length}</span><span class="stat__l">published insights, across ten pillars</span></div>
    </div>
    <p class="statband__note">Method note: these figures describe how we work and what this site publishes, counted from the method and the articles themselves. They are not client results.</p>
  </section>

  <section class="sect">
    <div class="sect__head"><h2>What are you trying to change?</h2></div>
    <p class="sect__lead">Pick the dimension that hurts most. Each link opens the article that starts there.</p>
    <div class="chals">${challenges}</div>
  </section>

  <section class="sect">
    <div class="sect__head"><h2>Insight for the people who decide</h2></div>
    <div class="auds">${aud}</div>
  </section>

  <section class="sect" id="offerings">
    <div class="sect__head"><h2>What we make</h2></div>
    <p class="sect__lead">Eight ways in. Pick the one that fits where your team is, and open it on either home — India or the US.</p>
    <div class="offers__grid">${OFFERINGS.map(offerWindow).join('')}</div>
  </section>

  <section class="method">
    <p class="method__lead">We build team experiences around evidence, not habit — and then we measure whether they worked. Every engagement runs through one method.</p>
    <div class="method__steps" aria-label="Our method">
      <span>Scan</span><span>Design</span><span>Build</span><span>Deliver</span><span>Measure</span>
    </div>
  </section>

  <section class="sect">
    <div class="sect__head"><h2>Browse by pillar</h2></div>
    <div class="tiles__grid">${tiles}</div>
  </section>

  <section class="sect">
    <div class="sect__head"><h2>Latest insights</h2><a class="sech__all" href="/insights/">All insights &rarr;</a></div>
    <div class="grid grid--3">${latest.map(x=>card(x)).join('')}</div>
  </section>

  <section class="sect">
    <div class="sect__head"><h2>Resources</h2></div>
    <div class="ress">${resources}</div>
  </section>

  <section class="homes sect">
    <div class="sect__head"><h2>One business, two homes</h2></div>
    <p class="sect__lead">The same business, the same method, the same people — two front doors, not two companies.</p>
    <div class="homes__grid">
      <a class="homecard" href="${SITE.homes.in}"><span class="homecard__eyebrow">India &amp; worldwide</span><span class="homecard__name">teambeam.in</span><span class="homecard__go">Enter <span aria-hidden="true">&rarr;</span></span></a>
      <a class="homecard" href="${SITE.homes.us}"><span class="homecard__eyebrow">United States</span><span class="homecard__name">teambeam.us</span><span class="homecard__go">Enter <span aria-hidden="true">&rarr;</span></span></a>
    </div>
  </section>` + footer().replace('</body></html>', beamScript() + '\n</body></html>');
}

/* ---------------------------------------------------------------- BEAM MASCOT
 * Home page only. Media is flat in assets/img/ and every name carries -v1, so a new
 * cut of Beam ships as -v2 files (the CDN may hold /assets/* for a year).
 * The script is assets/beam-mascot.js (minified), inlined at the end of the home page. */
const BEAM_IMG = ext => `/assets/img/beam-v1-480.${ext} 288w, /assets/img/beam-v1-960.${ext} 576w`;
function beamHero(o){
  return `<div class="beam-hero" data-beam data-wave="/assets/img/beam-wave-v1.mp4" data-cta="${attr(o.cta)}" data-hide-on="${attr(o.hideOn)}" aria-hidden="true"><picture><source type="image/avif" srcset="${BEAM_IMG('avif')}" sizes="${o.sizes}"><source type="image/webp" srcset="${BEAM_IMG('webp')}" sizes="${o.sizes}"><img class="beam__still" src="/assets/img/beam-v1-480.png" srcset="${BEAM_IMG('png')}" sizes="${o.sizes}" width="576" height="960" alt="" decoding="async"></picture></div>`;
}
function beamScript(){
  return `<script>${fs.readFileSync(path.join(ASSETS,'beam-mascot.js'),'utf8').trim()}</script>`;
}

function insightsPage(all){
  const crumbs = [['Home','/'],['All insights','/insights/']];
  const nodes = [{ '@type':'CollectionPage', name:'All insights · TeamBeam Blog', url:SITE.origin+'/insights/', description:'Every TeamBeam insight, across all pillars.',
    mainEntity:{'@type':'ItemList',itemListElement:all.map((a,i)=>({'@type':'ListItem',position:i+1,url:SITE.origin+'/'+a.slug+'/',name:a.title}))} }, breadcrumb(crumbs)];
  const chips = Object.values(PILLARS).map(p=>`<button type="button" class="chip" data-chip="${p.slug}" style="--c:${p.color}"><span class="dot"></span>${esc(p.name)}</button>`).join('');
  return head({path:'/insights/', title:'All insights · TeamBeam Blog', desc:'Every TeamBeam insight, across all ten pillars. Search by topic.', nodes}) + `
  <section class="hub">
    ${crumbHtml(crumbs)}
    <div class="hub__head hub__head--art"><div><span class="hub__eyebrow">Index</span><h1>All insights</h1><p>Everything we have written, newest first.</p></div><div class="hub__fig" aria-hidden="true">${beamPose('wave')}</div></div>
    <div class="filter"><label class="sr" for="q">Search insights</label><input id="q" type="search" placeholder="Search insights" autocomplete="off"><div class="chips">${chips}</div><p class="filter__n" id="fn" aria-live="polite"></p></div>
    <div class="grid grid--3" id="all">${all.map(x=>card(x)).join('')}</div>
    <p class="empty" id="none" hidden>Nothing matches. Try one word, or write to us at ${mailBoth()}.</p>
  </section>
  <script>
  (function(){var q=document.getElementById('q'),cs=[].slice.call(document.querySelectorAll('.chip')),cards=[].slice.call(document.querySelectorAll('#all .card')),fn=document.getElementById('fn'),none=document.getElementById('none'),on=null;
  function run(){var t=q.value.trim().toLowerCase(),n=0;cards.forEach(function(c){var ok=(!on||c.dataset.p===on)&&(!t||c.dataset.t.indexOf(t)>-1);c.hidden=!ok;if(ok)n++;});none.hidden=n>0;fn.textContent=(t||on)?n+' of '+cards.length+' shown':'';}
  q.addEventListener('input',run);cs.forEach(function(b){b.addEventListener('click',function(){on=(on===b.dataset.chip)?null:b.dataset.chip;cs.forEach(function(x){x.setAttribute('aria-pressed',String(x.dataset.chip===on));});run();});});
  try{var s=new URLSearchParams(location.search).get('q');if(s){q.value=s;run();}}catch(e){}})();
  </script>` + footer();
}

function aboutPage(arts){
  const crumbs = [['Home','/'],['About','/about/']];
  const nodes = [{ '@type':'AboutPage', name:'About · TeamBeam Blog', url:SITE.origin+'/about/' }, breadcrumb(crumbs)];
  return head({path:'/about/', title:'About · TeamBeam Blog', desc:'Why this blog exists, who writes it, and how it connects to teambeam.in and teambeam.us.', nodes}) + `
  <section class="prose">
    ${crumbHtml(crumbs)}
    <span class="hub__eyebrow">About</span>
    <h1>One business. Two homes. One place to think.</h1>
    <p>TeamBeam designs, delivers and measures corporate team experiences. We work as one business with two market homes: <a href="${SITE.homes.in}">teambeam.in</a> for India and the world, and <a href="${SITE.homes.us}">teambeam.us</a> for the USA.</p>
    <p>This blog sits above both. It is where we set out how we think about team health, measurement, and the human layer of work — without a sales pitch on every line. When something here is useful to you, the right home is one link away.</p>
    <p>We do not run a comment section. If you want to push back, add to a point, or ask a question, write to us at ${mailBoth()}. We read every message.</p>
    <a class="cta" data-geo-cta href="${SITE.homes.go}">Talk to us</a>
    <div class="prose__fig" aria-hidden="true">${beamPose('wave')}</div>
  </section>` + footer();
}

function notFoundPage(){
  return head({path:'/404.html', title:'Page not found · TeamBeam Blog', desc:'That page is not here.', nodes:[], noindex:true}) + `
  <section class="prose"><span class="hub__eyebrow">404</span><h1>That page is not here.</h1>
    <p>It may have moved. Try <a href="/insights/">all insights</a>, or go back to the <a href="/">home page</a>.</p><div class="prose__fig" aria-hidden="true"><img class="beamfig" src="/assets/img/beam-v1-480.webp" width="288" height="480" alt="" decoding="async"></div></section>` + footer({noNewsletter:true});
}

/* ---------------------------------------------------------------- BUILD */
function cp(src,dst){fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst);}
function write(rel, html){const f=path.join(OUT,rel,'index.html');fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,html);}
function writeFile(rel, txt){const f=path.join(OUT,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,txt);}
const rfc822 = (d,t) => new Date(stamp(d,t)).toUTCString();

function run(){
  fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT,{recursive:true});

  const files = fs.existsSync(CONTENT)? fs.readdirSync(CONTENT).filter(f=>f.endsWith('.md')):[];
  let arts = files.map(f=>{
    const {meta,body}=parseFrontmatter(fs.readFileSync(path.join(CONTENT,f),'utf8'));
    if(!meta.title||!meta.slug||!meta.pillar) throw new Error('Missing title/slug/pillar in '+f);
    if(!PILLARS[meta.pillar]) throw new Error('Unknown pillar '+meta.pillar+' in '+f);
    if(!meta.date) throw new Error('Missing date in '+f);
    if(meta.author && !AUTHORS[String(meta.author).toLowerCase()]) throw new Error('Unknown author "'+meta.author+'" in '+f+' (use komal, vani or v2)');
    if(!meta.author) meta.author = PILLAR_AUTHOR[meta.pillar]||'';
    return {...meta, body, read: meta.read_time||readTime(body)};
  }).sort((a,b)=> (b.date||'').localeCompare(a.date||''));
  const slugs = new Set(); arts.forEach(a=>{ if(slugs.has(a.slug)) throw new Error('Duplicate slug '+a.slug); slugs.add(a.slug); });

  // menu data
  MENU.trending = ['P1','P2','P3'].map(k=>arts.find(a=>a.pillar===k)).filter(Boolean);
  MENU.roles    = arts.filter(a=>a.pillar==='P5').slice(0,4);
  MENU.moments  = arts.filter(a=>a.pillar==='P4').slice(0,4);

  const seriesMap = {}; arts.forEach(a=>{ if(a.series) (seriesMap[a.series]=seriesMap[a.series]||[]).push(a); });

  write('', homePage(arts));
  write('insights', insightsPage(arts));
  write('about', aboutPage(arts));
  Object.keys(PILLARS).forEach(k=> write(PILLARS[k].slug, pillarPage(k,arts)));
  Object.keys(seriesMap).forEach(n=> write('series/'+slugify(n), seriesPage(n, seriesMap[n])));
  arts.forEach(a=> write(a.slug, articlePage(a,arts)));
  writeFile('404.html', notFoundPage());

  // assets
  cp(path.join(ASSETS,'styles.css'), path.join(OUT,'assets','styles.css'));
  const fdir=path.join(ASSETS,'fonts');
  if(fs.existsSync(fdir)) fs.readdirSync(fdir).forEach(f=>cp(path.join(fdir,f),path.join(OUT,'assets','fonts',f)));
  const idir=path.join(ASSETS,'img');
  if(fs.existsSync(idir)) fs.readdirSync(idir).forEach(f=>cp(path.join(idir,f),path.join(OUT,'assets','img',f)));

  // sitemap (with lastmod)
  const today = new Date().toISOString().slice(0,10);
  const newest = arts.length? (arts[0].updated||arts[0].date) : today;
  const urls = [['/',newest],['/insights/',newest],['/about/',newest],
    ...Object.values(PILLARS).map(p=>{const l=arts.filter(a=>PILLARS[a.pillar]===p);return ['/'+p.slug+'/', l.length?(l[0].updated||l[0].date):newest];}),
    ...Object.keys(seriesMap).map(n=>['/series/'+slugify(n)+'/', seriesMap[n][0].updated||seriesMap[n][0].date]),
    ...arts.map(a=>['/'+a.slug+'/', a.updated||a.date])];
  writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`+
    urls.map(([u,d])=>`  <url><loc>${SITE.origin}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')+`\n</urlset>\n`);

  // robots — open to search and AI answer engines
  const bots = ['GPTBot','OAI-SearchBot','ChatGPT-User','ClaudeBot','Claude-SearchBot','PerplexityBot','Google-Extended','Applebot-Extended','CCBot'];
  writeFile('robots.txt', `User-agent: *\nAllow: /\n\n${bots.map(b=>`User-agent: ${b}\nAllow: /\n`).join('\n')}\nSitemap: ${SITE.origin}/sitemap.xml\n`);

  // llms.txt — a plain-text map for AI answer engines
  const byPillar = Object.values(PILLARS).map(p=>{
    const l = arts.filter(a=>PILLARS[a.pillar]===p);
    return `## ${p.name}\n${p.blurb}\n`+l.map(a=>`- [${a.title}](${SITE.origin}/${a.slug}/): ${a.ai_summary||a.summary}`).join('\n');
  }).join('\n\n');
  writeFile('llms.txt', `# TeamBeam Blog\n\n> TeamBeam designs, delivers and measures corporate team experiences: offsites, retreats and team programmes, with a five-stage method (Scan, Design, Build, Deliver, Measure) and Day 14/30/60 follow-up measurement. One business, two homes: ${SITE.homes.in} (India and worldwide) and ${SITE.homes.us} (USA). This blog holds the articles; each article is published once, here.\n\n## Contact\n${SITE.offices.map(o=>`- ${o.name}: ${o.street}, ${o.city} ${o.postal}, ${o.country}; ${o.phone}; ${o.email}`).join('\n')}\n\n## Site\n- [All insights](${SITE.origin}/insights/)\n- [About](${SITE.origin}/about/)\n- [Sitemap](${SITE.origin}/sitemap.xml)\n- [RSS](${SITE.origin}/rss.xml)\n\n${byPillar}\n`);

  // RSS + JSON feed
  writeFile('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>\n<title>TeamBeam Blog</title><link>${SITE.origin}/</link><atom:link href="${SITE.origin}/rss.xml" rel="self" type="application/rss+xml"/><description>${esc('Designing, delivering and measuring teams.')}</description><language>en</language>\n`+
    arts.map(a=>{const w=authorOf(a);return `<item><title>${esc(a.title)}</title><link>${SITE.origin}/${a.slug}/</link><guid isPermaLink="true">${SITE.origin}/${a.slug}/</guid><pubDate>${rfc822(a.date,a.time)}</pubDate><dc:creator>${esc(w?w.name:'TeamBeam')}</dc:creator><category>${esc(PILLARS[a.pillar].name)}</category><description>${esc(a.summary)}</description></item>`;}).join('\n')+`\n</channel></rss>\n`);
  writeFile('feed.json', JSON.stringify({version:'https://jsonfeed.org/version/1.1',title:'TeamBeam Blog',home_page_url:SITE.origin+'/',feed_url:SITE.origin+'/feed.json',language:'en',
    items:arts.map(a=>{const w=authorOf(a);return {id:SITE.origin+'/'+a.slug+'/',url:SITE.origin+'/'+a.slug+'/',title:a.title,summary:a.summary,date_published:stamp(a.date,a.time),date_modified:a.updated?stamp(a.updated,a.utime||a.time):stamp(a.date,a.time),authors:[{name:w?w.name:'TeamBeam'}],tags:String(a.tags||'').split(',').map(s=>s.trim()).filter(Boolean)};})},null,2));

  // Cloudflare Pages headers
  writeFile('_headers', `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n\n/assets/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/assets/img/*\n  Cache-Control: public, max-age=604800\n\n/assets/styles.css\n  Cache-Control: public, max-age=3600\n`);

  // ---------- VALIDATION GATE ----------
  let checked=0, errors=[];
  function scan(dir){fs.readdirSync(dir,{withFileTypes:true}).forEach(e=>{
    const fp=path.join(dir,e.name);
    if(e.isDirectory()) return scan(fp);
    if(!e.name.endsWith('.html')) return;
    const html=fs.readFileSync(fp,'utf8');
    const blocks=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    blocks.forEach((m,idx)=>{checked++;try{JSON.parse(m[1]);}catch(err){errors.push(fp+' block#'+idx+': '+err.message);}});
  });}
  scan(OUT);

  console.log('Pages written : '+(urls.length+1));
  console.log('Articles      : '+arts.length);
  console.log('Pillars        : '+Object.keys(PILLARS).length);
  console.log('Series pages   : '+Object.keys(seriesMap).length);
  console.log('JSON-LD blocks : '+checked+' checked');
  if(errors.length){ console.error('STRUCTURED DATA ERRORS:\n'+errors.join('\n')); process.exit(1); }
  console.log('JSON-LD        : ALL VALID');
  console.log('Build OK -> /site');
}
run();
