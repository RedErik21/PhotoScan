// Multi-language (i18n) runtime for PhotoScan: persistence, locale detection,
// on-demand JSON dictionary loading (`js/locales/<lang>.json`), and DOM translator.
import { store } from './store.js';

export const LANGUAGES = [
  { code: 'it', locale: 'it-IT', dir: 'ltr', name: 'Italiano', short: 'IT' },
  { code: 'en', locale: 'en-US', dir: 'ltr', name: 'English', short: 'EN' },
  { code: 'es', locale: 'es-ES', dir: 'ltr', name: 'Español', short: 'ES' },
  { code: 'fr', locale: 'fr-FR', dir: 'ltr', name: 'Français', short: 'FR' },
  { code: 'de', locale: 'de-DE', dir: 'ltr', name: 'Deutsch', short: 'DE' },
  { code: 'pt', locale: 'pt-BR', dir: 'ltr', name: 'Português', short: 'PT' },
  { code: 'zh', locale: 'zh-CN', dir: 'ltr', name: '中文 (简体)', short: '中文' },
  { code: 'ja', locale: 'ja-JP', dir: 'ltr', name: '日本語', short: '日本語' },
  { code: 'hi', locale: 'hi-IN', dir: 'ltr', name: 'हिन्दी', short: 'हिन्दी' },
  { code: 'ar', locale: 'ar',    dir: 'rtl', name: 'العربية', short: 'AR' },
];

const LANG_KEY = 'fotoscan.lang';
const BY_CODE = Object.fromEntries(LANGUAGES.map((l) => [l.code, l]));

let activeCode = 'it';
let activeDict = null;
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

export async function initLang() {
  let saved = null;
  try { saved = localStorage.getItem(LANG_KEY); } catch { /* ignore */ }
  activeCode = saved && BY_CODE[saved] ? saved : detectBrowserLang();
  const meta = getLangMeta(activeCode);
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir;
  store.set('lang', activeCode);
  if (activeCode !== 'it') {
    try {
      const url = new URL(`./locales/${activeCode}.json`, import.meta.url);
      const res = await fetch(url);
      if (res.ok) activeDict = await res.json();
    } catch (e) {
      console.warn('i18n locale load failed:', activeCode, e);
    }
  }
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

function translateCore(trimmed, dict) {
  const direct = dict[trimmed];
  if (direct) return direct;

  // "Label (count or size)" e.g. "Identici (120)", "Cestina solo le copie (90 GB)"
  const paren = /^(.+?)\s*\(([^()]+)\)$/.exec(trimmed);
  if (paren) {
    const head = dict[paren[1].trim()];
    if (head) {
      const inner = dict[paren[2].trim()] || paren[2];
      return `${head} (${inner})`;
    }
  }

  // "123 foto", "5 video", "12 gruppi", "42 file", "2 foto selezionate"
  const numNoun = /^([\d.,]+)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ '’]*)$/.exec(trimmed);
  if (numNoun) {
    const noun = dict[numNoun[2].trim()];
    if (noun) return `${numNoun[1]} ${noun}`;
  }

  // "Tema: scuro. Cambia tema"
  if (trimmed.startsWith('Tema: ')) {
    const m = /^Tema:\s*(sistema|chiaro|scuro)\.\s*Cambia tema$/i.exec(trimmed);
    if (m) {
      const modeMap = { sistema: 'Sistema', chiaro: 'Chiaro', scuro: 'Scuro' };
      const modeLabel = dict[modeMap[m[1].toLowerCase()]] || m[1];
      return `${dict['Tema'] || 'Theme'}: ${modeLabel}`;
    }
  }

  // "Spostamento nel Cestino: 120 / 4.500 (18 GB liberati)…"
  const trashProg = /^Spostamento nel Cestino:\s*(.+)$/.exec(trimmed);
  if (trashProg) {
    const prefix = dict['Spostamento nel Cestino'] || dict['Sposta nel Cestino'] || 'Moving to Trash';
    return `${prefix}: ${trashProg[1]}`;
  }

  const etaM = /^circa\s+(\d+)\s+min$/i.exec(trimmed);
  if (etaM) return `~${etaM[1]} min`;
  const etaHM = /^circa\s+(\d+)\s+h\s+(\d+)\s+min$/i.exec(trimmed);
  if (etaHM) return `~${etaHM[1]}h ${etaHM[2]}m`;

  return null;
}

/** Translate an Italian UI string into the active language (exact match + composite/dynamic patterns). */
export function t(text) {
  if (activeCode === 'it' || !activeDict || typeof text !== 'string' || !text) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;

  const hit = translateCore(trimmed, activeDict);
  if (hit) return text.replace(trimmed, hit);

  // Middot-separated status lines: "Archivio pronto · 48.682 file"
  if (trimmed.includes(' · ')) {
    const parts = trimmed.split(' · ');
    let changed = false;
    const mapped = parts.map((p) => {
      const tr = translateCore(p.trim(), activeDict);
      if (tr) { changed = true; return tr; }
      return p;
    });
    if (changed) return text.replace(trimmed, mapped.join(' · '));
  }

  return text;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'NOSCRIPT']);
const TRANS_ATTRS = ['placeholder', 'title', 'aria-label', 'label', 'supporting-text'];

function shouldSkip(el) {
  let cur = el;
  while (cur && cur.nodeType === 1) {
    if (SKIP_TAGS.has(cur.tagName) || cur.hasAttribute('data-no-i18n')) return true;
    cur = cur.parentElement;
  }
  return false;
}

function translateNode(node) {
  if (activeCode === 'it' || !activeDict || !node) return;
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
  if (activeCode === 'it' || !activeDict) return;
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
