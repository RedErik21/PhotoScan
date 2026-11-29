// Multi-language (i18n) runtime for PhotoScan: persistence, locale detection, and DOM translator.
import { LANGUAGES, DICTS } from './locales.js';
import { store } from './store.js';

export { LANGUAGES };

const LANG_KEY = 'fotoscan.lang';
const BY_CODE = Object.fromEntries(LANGUAGES.map((l) => [l.code, l]));

let activeCode = 'it';
let observer = null;

function detectBrowserLang() {
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language || 'it'];
  for (const raw of langs) {
    const code = String(raw || '').toLowerCase().split(/[-_]/)[0];
    if (BY_CODE[code]) return code;
  }
  return 'it';
}

export function getLang() {
  return activeCode;
}

export function getLangMeta(code = activeCode) {
  return BY_CODE[code] || BY_CODE.it;
}

export function getLocale() {
  return getLangMeta().locale;
}

export function initLang() {
  let saved = null;
  try { saved = localStorage.getItem(LANG_KEY); } catch { /* ignore */ }
  activeCode = saved && BY_CODE[saved] ? saved : detectBrowserLang();
  const meta = getLangMeta(activeCode);
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir;
  store.set('lang', activeCode);
  return activeCode;
}

export function setLang(code, { reload = true } = {}) {
  if (!BY_CODE[code]) return;
  activeCode = code;
  try { localStorage.setItem(LANG_KEY, code); } catch { /* ignore */ }
  const meta = getLangMeta(code);
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir;
  store.set('lang', code);
  if (reload) location.reload();
}

/** Translate an Italian UI string into the active language (exact match + common dynamic patterns). */
export function t(text) {
  if (activeCode === 'it' || typeof text !== 'string' || !text) return text;
  const dict = DICTS[activeCode];
  if (!dict) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;

  const direct = dict[trimmed];
  if (direct) return text.replace(trimmed, direct);

  // Common dynamic suffix/prefix patterns (e.g. "123 foto", "Tema: scuro. Cambia tema")
  if (trimmed.startsWith('Tema: ')) {
    const m = /^Tema:\s*(sistema|chiaro|scuro)\.\s*Cambia tema$/i.exec(trimmed);
    if (m) {
      const modeMap = { sistema: 'Sistema', chiaro: 'Chiaro', scuro: 'Scuro' };
      const modeLabel = dict[modeMap[m[1].toLowerCase()]] || m[1];
      return `${dict['Tema'] || 'Theme'}: ${modeLabel}`;
    }
  }
  const etaM = /^circa\s+(\d+)\s+min$/i.exec(trimmed);
  if (etaM) return `~${etaM[1]} min`;
  const etaHM = /^circa\s+(\d+)\s+h\s+(\d+)\s+min$/i.exec(trimmed);
  if (etaHM) return `~${etaHM[1]}h ${etaHM[2]}m`;

  return text;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'NOSCRIPT']);
const TRANS_ATTRS = ['placeholder', 'title', 'aria-label', 'label'];

function shouldSkip(el) {
  let cur = el;
  while (cur && cur.nodeType === 1) {
    if (SKIP_TAGS.has(cur.tagName) || cur.hasAttribute('data-no-i18n')) return true;
    cur = cur.parentElement;
  }
  return false;
}

function translateNode(node) {
  if (activeCode === 'it' || !node) return;
  if (node.nodeType === 3) {
    if (node.parentElement && shouldSkip(node.parentElement)) return;
    const orig = node.nodeValue;
    const next = t(orig);
    if (next !== orig) node.nodeValue = next;
    return;
  }
  if (node.nodeType !== 1 || shouldSkip(node)) return;
  for (const attr of TRANS_ATTRS) {
    const val = node.getAttribute(attr);
    if (val) {
      const next = t(val);
      if (next !== val) node.setAttribute(attr, next);
    }
  }
  for (const child of node.childNodes) translateNode(child);
}

/** Installs a lightweight MutationObserver so dynamically rendered views translate automatically. */
export function installDomTranslator() {
  if (activeCode === 'it') return;
  translateNode(document.body);
  if (observer) return;
  observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') {
        translateNode(m.target);
      } else if (m.type === 'attributes') {
        const val = m.target.getAttribute(m.attributeName);
        if (val && !shouldSkip(m.target)) {
          const next = t(val);
          if (next !== val) m.target.setAttribute(m.attributeName, next);
        }
      } else {
        for (const n of m.addedNodes) translateNode(n);
      }
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: TRANS_ATTRS,
  });
}
