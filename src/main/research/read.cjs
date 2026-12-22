'use strict';
// Turns a fetched page into plain text, links, tables and dates. Scripts on the page never run.
const { parseHTML } = require('linkedom'), { Readability } = require('@mozilla/readability');
const pdf = require('../knowledge/pdf-text.cjs'); const { clip } = require('../core/util.cjs'), { WebError } = require('./web.cjs');
const tidy = t => String(t || '').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const day = v => { const d = new Date(v); return v && !isNaN(d) && d.getFullYear() > 1990 && d < Date.now() + 864e5 ? d.toISOString().slice(0, 10) : ''; };
const BLOCK = new Set('P DIV SECTION ARTICLE LI UL OL H1 H2 H3 H4 H5 H6 TR TABLE BR HR DL DT DD HEADER FOOTER MAIN ASIDE BLOCKQUOTE PRE FIGCAPTION ADDRESS'.split(' ')), SKIP = new Set('SCRIPT STYLE NOSCRIPT TEMPLATE SVG IFRAME FORM BUTTON SELECT NAV'.split(' '));
function textOf(node) { let out = ''; const walk = n => { if (n.nodeType === 3) { out += n.textContent.replace(/\s+/g, ' '); return; } if (n.nodeType !== 1 || SKIP.has(n.tagName)) return; const b = BLOCK.has(n.tagName); if (b) out += '\n'; for (const c of n.childNodes) walk(c); if (n.tagName === 'TD' || n.tagName === 'TH') out += ' | '; if (b) out += '\n'; }; walk(node); return tidy(out); }
async function read(page) {
  const site = new URL(page.url).hostname.replace(/^www\./, '');
  if (page.type === 'application/pdf') { const text = await pdf.extract(page.body); return { url: page.url, title: clip(text.split('\n').find(l => l.trim().length > 6 && !/^Page \d+$/.test(l)) || site, 160), publisher: site, published: '', text, links: [], tables: 0 }; }
  if (/^text\/(plain|markdown|csv)$/.test(page.type)) return { url: page.url, title: decodeURIComponent(new URL(page.url).pathname.split('/').pop() || site), publisher: site, published: '', text: tidy(page.body.toString('utf8')).slice(0, 200000), links: [], tables: 0 };
  if (!/html|xml/.test(page.type)) throw new WebError('That is a file Golem cannot read as a page.', 'type');
  let html; const cs = page.charset || /<meta[^>]+charset=["']?([\w-]+)/i.exec(page.body.toString('latin1', 0, 3000))?.[1] || 'utf-8'; try { html = new TextDecoder(cs).decode(page.body); } catch { html = page.body.toString('utf8'); }
  const { document } = parseHTML(html); if (!document?.documentElement) throw new WebError('That page is empty.', 'empty');
  const meta = (...names) => { for (const n of names) { const v = document.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.getAttribute('content'); if (v) return v.trim(); } return ''; };
  const title = clip(meta('og:title') || document.querySelector('title')?.textContent?.trim() || document.querySelector('h1')?.textContent?.trim() || site, 200), publisher = clip(meta('og:site_name') || site, 100);
  let published = day(meta('article:modified_time', 'article:published_time', 'date', 'dc.date', 'last-modified') || document.querySelector('time[datetime]')?.getAttribute('datetime')); if (!published) { const m = /"date(?:Modified|Published)"\s*:\s*"([^"]+)"/.exec(html); published = day(m?.[1]); }
  const seen = new Set(), links = []; for (const a of document.querySelectorAll('a[href]')) { let u; try { u = new URL(a.getAttribute('href'), page.url); } catch { continue; } u.hash = ''; const text = clip(a.textContent.replace(/\s+/g, ' ').trim(), 120); if (!/^https?:$/.test(u.protocol) || !text || seen.has(u.href) || u.href === page.url) continue; seen.add(u.href); links.push({ text, url: u.href }); if (links.length >= 400) break; }
  const mails = [...new Set([...document.querySelectorAll('a[href^="mailto:"]')].map(a => `${a.textContent.trim()} ${decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0])}`.trim()))].slice(0, 80), tables = document.querySelectorAll('table').length, whole = textOf(document.body || document.documentElement);
  let main = ''; try { const r = new Readability(parseHTML(html).document, { charThreshold: 400 }).parse(); if (r?.content) main = textOf(parseHTML(`<body>${r.content}</body>`).document.body); } catch { /* the whole page is used */ }
  let text = main.length > 600 && main.length > whole.length * 0.35 ? main : whole; if (mails.length) text += '\n\nEmail links on the page:\n' + mails.join('\n');
  if (text.length < 80) throw new WebError('That page has almost no readable text. It may need a browser.', 'empty'); if (text.length < 1500 && /(verify|confirm|prove) (that )?you are (a )?human|enable javascript and cookies to continue|checking your browser/i.test(text)) throw new WebError(`${site} asks visitors to prove they are human, so Golem stopped.`, 'closed');
  return { url: page.url, title, publisher, published, text: text.slice(0, 300000), links, tables };
}
module.exports = { read, textOf };
