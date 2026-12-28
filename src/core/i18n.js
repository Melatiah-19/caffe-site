// src/core/i18n.js
// 三语界面文案：加载 data/i18n/{zh,en,it}.json、data-i18n 渲染、占位符替换、
// 切换语言并记忆（cafe.v1.lang）、更新 <html lang>、并与 config/currency.js 的 byLang 联动。

import currency from '../../config/currency.js';
import store, { KEYS } from './store.js';

export const LANGS = ['zh', 'en', 'it'];
export const DEFAULT_LANG = 'zh';

const HTML_LANG_FALLBACK = { zh: 'zh-CN', en: 'en-US', it: 'it-IT' };

/** 已加载的词典：lang -> { 'status.open': '营业中', ... } */
const dicts = new Map();
let current = DEFAULT_LANG;

/** 把嵌套 JSON 扁平化成 'a.b.c' -> 字符串 */
export function flatten(dict, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(dict || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

/** 手动登记一份词典（自检 / 预载用） */
export function register(lang, dict) {
  const flat = flatten(dict);
  dicts.set(lang, flat);
  return flat;
}

export function hasDict(lang) {
  return dicts.has(lang);
}

/** i18n JSON 的地址（相对本文件解析，页面放在哪一层都能用） */
export function dictUrl(lang) {
  return new URL(`../../data/i18n/${lang}.json`, import.meta.url);
}

/** 页面内联的词典（index.html 里的 <script id="i18n-xx" type="application/json">） */
function inlineDict(lang) {
  if (typeof document === 'undefined') return null;
  const node = document.getElementById(`i18n-${lang}`);
  if (!node) return null;
  try {
    return JSON.parse(node.textContent);
  } catch {
    return null;
  }
}

/** 加载某语言词典（已加载则直接用缓存） */
export async function load(lang = current) {
  if (dicts.has(lang)) return dicts.get(lang);
  const inline = inlineDict(lang);
  if (inline) return register(lang, inline);
  const res = await fetch(dictUrl(lang));
  if (!res.ok) throw new Error(`i18n: 无法加载 ${lang}.json（HTTP ${res.status}）`);
  const dict = await res.json();
  return register(lang, dict);
}

/** 把 {name} 这类占位符换成 vars 里的值；找不到的占位符原样保留 */
export function interpolate(tpl, vars) {
  if (!vars) return tpl;
  return String(tpl).replace(/\{(\w+)\}/g, (m, k) => (k in vars && vars[k] != null ? String(vars[k]) : m));
}

/**
 * 取文案
 * @param {string} key 例如 'status.open'、'menu.quotaLeft'
 * @param {object} [vars] 占位符，例如 { n: 3 }
 * @param {string} [lang] 默认当前语言
 */
function textOverrides() {
  const ov = store.get('ownerText', null);
  return ov && typeof ov === 'object' ? ov : null;
}

export function t(key, vars, lang = current) {
  const ov = textOverrides();
  const custom = ov && ov[lang] && typeof ov[lang][key] === 'string' ? ov[lang][key] : null;
  const msg = custom ?? dicts.get(lang)?.[key] ?? dicts.get(DEFAULT_LANG)?.[key];
  if (msg == null) return key;
  return interpolate(msg, vars);
}

/** 店主改页面文字：value 为空或与原文相同则删除覆盖 */
export function setTextOverride(key, value, lang = current) {
  const ov = textOverrides() ? { ...textOverrides() } : {};
  const mine = { ...(ov[lang] || {}) };
  const base = dicts.get(lang)?.[key] ?? dicts.get(DEFAULT_LANG)?.[key];
  const txt = value == null ? '' : String(value).trim();
  if (!txt || txt === base) delete mine[key];
  else mine[key] = txt;
  if (Object.keys(mine).length) ov[lang] = mine;
  else delete ov[lang];
  if (Object.keys(ov).length) store.set('ownerText', ov);
  else store.remove('ownerText');
  return txt;
}

export function clearTextOverrides() {
  store.remove('ownerText');
}

export function hasTextOverride(key, lang = current) {
  const ov = textOverrides();
  return !!(ov && ov[lang] && typeof ov[lang][key] === 'string');
}

export function getLang() {
  return current;
}

/** <html lang> 用的值，例如 zh-CN */
export function htmlLang(lang = current) {
  return (currency.locale && currency.locale[lang]) || HTML_LANG_FALLBACK[lang] || lang;
}

/** 该语言默认显示的币种（与 config/currency.js 的 byLang 联动） */
export function defaultCurrency(lang = current) {
  return (currency.byLang && currency.byLang[lang]) || currency.base || 'CNY';
}

/** 初始语言：已保存 > 浏览器语言 > 中文 */
export function detectLang() {
  const saved = store.get(KEYS.lang, null);
  if (LANGS.includes(saved)) return saved;
  const nav =
    (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'zh')
      .slice(0, 2)
      .toLowerCase();
  return LANGS.includes(nav) ? nav : DEFAULT_LANG;
}

/**
 * 渲染页面上的 i18n 占位：
 *   <span data-i18n="status.open"></span>                      -> textContent
 *   <input data-i18n-attr="placeholder:menu.notePlaceholder;aria-label:a11y.language">
 */
export function apply(root = typeof document !== 'undefined' ? document : null) {
  if (!root) return;
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    el.getAttribute('data-i18n-attr')
      .split(';')
      .forEach((pair) => {
        const [attr, key] = pair.split(':').map((s) => s.trim());
        if (attr && key) el.setAttribute(attr, t(key));
      });
  });
}

/**
 * 切换语言：加载词典 -> 记忆 -> 改 <html lang> -> 重新渲染 -> 派发 cafe:langchange 事件
 * 事件 detail：{ lang, prev, currency }
 */
export async function setLang(lang, { root } = {}) {
  if (!LANGS.includes(lang)) lang = DEFAULT_LANG;
  await load(lang);
  if (lang !== DEFAULT_LANG && !hasDict(DEFAULT_LANG)) {
    try {
      await load(DEFAULT_LANG);
    } catch {
      /* 默认语言词典加载失败时不影响当前语言 */
    }
  }
  const prev = current;
  current = lang;
  store.set(KEYS.lang, lang);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = htmlLang(lang);
    apply(root || document);
    document.dispatchEvent(
      new CustomEvent('cafe:langchange', { detail: { lang, prev, currency: defaultCurrency(lang) } })
    );
    // 首次渲染完成前页面保持不可见（防语言切换造成的布局抖动）
    document.documentElement.classList.remove('i18n-pending');
  }
  return lang;
}

/** 页面入口调用：确定语言、加载词典、首次渲染 */
export async function initI18n({ root, lang } = {}) {
  const target = LANGS.includes(lang) ? lang : detectLang();
  return setLang(target, { root });
}

const i18n = {
  LANGS,
  DEFAULT_LANG,
  load,
  t,
  getLang,
  setLang,
  initI18n,
  apply,
  detectLang,
  htmlLang,
  defaultCurrency,
  flatten,
  register,
  interpolate
};
export default i18n;
