// src/core/atmosphere.js
// 列表底纹（光影）主题接口：按日期自动选季节/节日主题，也可以手动指定或 URL 预览。
// 换主题不用改 JS：改 config/atmosphere.js 的区间，或在 styles/atmosphere.css 加同名规则。
import config from '../../config/atmosphere.js';
import store from './store.js';

const STORE_KEY = 'atmosphere'; // cafe.v1.atmosphere：手动指定时存这里
const ids = new Set(config.themes.map((t) => t.id));
let currentId = config.default;

export function listThemes() {
  return config.themes;
}

export function isValid(id) {
  return ids.has(id);
}

/** 当前生效的主题 id */
export function current() {
  return currentId;
}

function mmdd(date) {
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function inRange(key, from, to) {
  return from <= to ? key >= from && key <= to : key >= from || key <= to; // 支持跨年区间
}

/** 按日期解析该用哪个主题（先命中的生效，都不中就用默认） */
export function resolveFor(date = new Date()) {
  const key = mmdd(date);
  for (const t of config.themes) {
    if (Array.isArray(t.range) && t.range.length === 2 && inRange(key, t.range[0], t.range[1])) return t.id;
  }
  return config.default;
}

function applyAttr() {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.atmosphere = currentId;
  document.dispatchEvent(new CustomEvent('cafe:atmospherechange', { detail: { id: currentId } }));
}

/**
 * 手动指定主题（并存起来，跨刷新有效）；传 null / 'auto' 则恢复自动
 * 例：setAtmosphere('autumn')；resetAtmosphere()
 */
export function setAtmosphere(id, { persist = true } = {}) {
  if (!id || id === 'auto' || !ids.has(id)) return resetAtmosphere();
  currentId = id;
  if (persist) store.set(STORE_KEY, id);
  applyAttr();
  return currentId;
}

/** 恢复「按日期自动」 */
export function resetAtmosphere() {
  store.remove(STORE_KEY);
  currentId = resolveFor(new Date());
  applyAttr();
  return currentId;
}

/**
 * 页面启动时调用。优先级：
 *   URL ?atmosphere=xxx（预览用，不保存） > 手动指定（store） > 按日期自动
 *   URL 加 ?atmosphere=auto 可清掉手动指定、回到自动
 */
export function initAtmosphere(date = new Date()) {
  let urlId = null;
  try {
    urlId = new URLSearchParams(location.search).get('atmosphere');
  } catch {
    /* 非浏览器环境忽略 */
  }
  if (urlId === 'auto') return resetAtmosphere();
  const saved = store.get(STORE_KEY, null);
  currentId = urlId && ids.has(urlId) ? urlId : saved && ids.has(saved) ? saved : resolveFor(date);
  applyAttr();
  return currentId;
}

const atmosphere = { listThemes, isValid, current, resolveFor, setAtmosphere, resetAtmosphere, initAtmosphere };
export default atmosphere;
