// Runtime UI localization: Chinese source becomes English without touching game data.
// The dictionary is generated from all Chinese UI strings; dynamic text is matched by
// patterns (template placeholders) and by phrase fallback.
import { EN, EN_PATTERNS } from './i18n-en.js';

const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;
const FULLWIDTH = /[，。！？：；、（）「」『』《》\u3000]/;
const ASCII_ALNUM = /[A-Za-z0-9]/;

function normalizePunct(s) {
  return s
    .replace(/，/g, ', ')
    .replace(/。/g, '. ')
    .replace(/：/g, ': ')
    .replace(/；/g, '; ')
    .replace(/！/g, '! ')
    .replace(/？/g, '? ')
    .replace(/、/g, ', ')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/「/g, '"')
    .replace(/」/g, '"')
    .replace(/『/g, '"')
    .replace(/』/g, '"')
    .replace(/《/g, '"')
    .replace(/》/g, '"')
    .replace(/\u3000/g, ' ')
    .replace(/ {2,}/g, ' ');
}
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'aria-description'];
const SKIP = 'script,style,noscript,textarea,pre,code,[data-i18n-skip]';
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let lang = 'zh';
let observer = null;
let started = false;
let cache = new Map();
const textState = new WeakMap();
const attrState = new WeakMap();

const PHRASES = Object.entries(EN)
  .filter(([zh]) => zh.length >= 1 && CJK.test(zh))
  .sort((a, b) => b[0].length - a[0].length);
const PHRASE_MAP = new Map(PHRASES);
const PHRASE_RE = PHRASES.length ? new RegExp(PHRASES.map(([zh]) => escapeRe(zh)).join('|'), 'g') : null;

// Template-derived patterns: parts are literal chunks, captures fill the gaps.
const PATTERNS = (EN_PATTERNS || []).map(p => ({
  re: new RegExp('^' + p.parts.map(escapeRe).join('([\\s\\S]*?)') + '$'),
  en: p.en,
  slots: p.parts.length - 1,
}));

// Whitespace-normalised exact lookup for text nodes with unusual indentation.
const NORMAL = new Map();
for (const [zh, en] of Object.entries(EN)) {
  const key = zh.replace(/\s+/g, ' ').trim();
  if (!NORMAL.has(key)) NORMAL.set(key, en);
  else if (NORMAL.get(key) !== en) NORMAL.set(key, null);
}

function exactLookup(core) {
  if (Object.prototype.hasOwnProperty.call(EN, core)) return EN[core];
  const key = core.replace(/\s+/g, ' ').trim();
  const v = NORMAL.get(key);
  return v == null ? undefined : v;
}

function patternLookup(s) {
  for (const p of PATTERNS) {
    const m = p.re.exec(s);
    if (!m) continue;
    return p.en.replace(/\{(\d+)\}/g, (_, i) => m[Number(i) + 1] ?? '');
  }
  return undefined;
}

function phraseLookup(s) {
  if (!PHRASE_RE) return s;
  return s.replace(PHRASE_RE, (m, offset, whole) => {
    let en = PHRASE_MAP.get(m) ?? m;
    const prev = whole[offset - 1], next = whole[offset + m.length];
    if (prev && ASCII_ALNUM.test(prev) && /^[A-Za-z0-9]/.test(en)) en = ' ' + en;
    if (next && ASCII_ALNUM.test(next) && /[A-Za-z0-9]$/.test(en)) en = en + ' ';
    return en;
  });
}

function translateString(input) {
  if (lang !== 'en' || typeof input !== 'string') return input;
  if (!CJK.test(input)) return FULLWIDTH.test(input) ? normalizePunct(input) : input;
  if (cache.has(input)) return cache.get(input);
  const src = input;
  let s = input;
  for (let pass = 0; pass < 6; pass++) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    if (!m) break;
    const [, lead, core, trail] = m;
    if (!core || !CJK.test(core)) break;
    let next;
    const exact = exactLookup(core);
    if (exact !== undefined) next = lead + exact + trail;
    else {
      next = patternLookup(s);
      if (next === undefined && (lead || trail)) {
        const inner = patternLookup(core);
        if (inner !== undefined) next = lead + inner + trail;
      }
      if (next === undefined) {
        const ph = phraseLookup(s);
        if (ph !== s) next = ph;
      }
    }
    if (next === undefined || next === s) break;
    s = next;
  }
  s = normalizePunct(s);
  if (cache.size > 4096) cache.clear();
  cache.set(src, s);
  return s;
}

/** Translate one string for UI code that bypasses the DOM (canvas, audio, search). */
export function t(text) {
  if (lang !== 'en') return text;
  if (typeof text === 'string' && !CJK.test(text) && !FULLWIDTH.test(text)) return text;
  return translateString(text);
}

export function getLang() { return lang; }

function skipped(el) {
  return !!(el && el.closest && el.closest(SKIP));
}

function translateTextNode(node) {
  if (!node || node.nodeType !== 3) return;
  const cur = node.nodeValue;
  if (!cur || (!CJK.test(cur) && !FULLWIDTH.test(cur))) return;
  if (skipped(node.parentElement)) return;
  const st = textState.get(node);
  if (st && st.out === cur) return;
  const out = translateString(cur);
  textState.set(node, { src: cur, out });
  if (out !== cur) node.nodeValue = out;
}

function translateAttr(el, name) {
  if (!el || el.nodeType !== 1 || skipped(el)) return;
  const cur = el.getAttribute(name);
  if (!cur || (!CJK.test(cur) && !FULLWIDTH.test(cur))) return;
  let map = attrState.get(el);
  if (!map) { map = new Map(); attrState.set(el, map); }
  const st = map.get(name);
  if (st && st.out === cur) return;
  const out = translateString(cur);
  map.set(name, { src: cur, out });
  if (out !== cur) el.setAttribute(name, out);
}

function walk(root) {
  if (!root) return;
  if (root.nodeType === 3) { translateTextNode(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1 && skipped(root)) return;
  if (root.nodeType === 1) ATTRS.forEach(name => { if (root.hasAttribute(name)) translateAttr(root, name); });
  if (!root.querySelectorAll) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) translateTextNode(n);
  // Attributes are cheap enough to sweep explicitly; the count is small.
  for (const name of ATTRS) {
    root.querySelectorAll(`[${name}]`).forEach(el => translateAttr(el, name));
  }
}

function restore(root) {
  if (!root || !root.querySelectorAll) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const st = textState.get(n);
    if (st && n.nodeValue === st.out && st.out !== st.src) n.nodeValue = st.src;
  }
  for (const name of ATTRS) {
    root.querySelectorAll(`[${name}]`).forEach(el => {
      const st = attrState.get(el)?.get(name);
      if (st && el.getAttribute(name) === st.out && st.out !== st.src) el.setAttribute(name, st.src);
    });
  }
}

function startObserver() {
  if (observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver(muts => {
    if (lang !== 'en') return;
    for (const m of muts) {
      if (m.type === 'characterData') translateTextNode(m.target);
      else if (m.type === 'childList') {
        for (const n of m.addedNodes) {
          if (n.nodeType === 3) translateTextNode(n);
          else if (n.nodeType === 1) walk(n);
        }
      } else if (m.type === 'attributes') translateAttr(m.target, m.attributeName);
    }
  });
  observer.observe(document.documentElement, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS,
  });
}

/** Switch UI language. Safe to call before the game menu is built. */
export function setLang(next) {
  next = next === 'en' ? 'en' : 'zh';
  if (!started) started = true;
  document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
  if (next === lang) {
    if (next === 'en' && document.body) walk(document.documentElement);
    return;
  }
  lang = next;
  cache.clear();
  if (lang === 'en') {
    startObserver();
    if (document.documentElement) walk(document.documentElement);
  } else {
    if (observer) { observer.disconnect(); observer = null; }
    if (document.documentElement) restore(document.documentElement);
  }
}

/** Translate a mutation target immediately, e.g. after setting innerHTML before observers run. */
export function localize(root) {
  if (lang === 'en') walk(root || document.documentElement);
  return root;
}
