// src/core/typeface.js
// 字体（花体）接口：按 config/typography.js 的清单切换字体。
//   · 默认 serif（不改任何东西）
//   · ?typeface=script 预览花体（不保存）
//   · ?typeface=auto 清除手动指定、回到默认
//   · setTypeface('script') / resetTypeface() 在控制台手动指定（存 cafe.v1.typeface）
import config from '../../config/typography.js';
import store from './store.js';

const STORE_KEY = 'typeface';
const ids = new Set(config.typefaces.map((t) => t.id));
let current = config.default;

export function listTypefaces() {
  return config.typefaces;
}

export function currentTypeface() {
  return current;
}

function apply() {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.typeface = current;
  document.dispatchEvent(new CustomEvent('cafe:typefacechange', { detail: { id: current } }));
}

/** 手动指定字体（并存起来）；传 null / 'auto' / 无效值则回到默认 */
export function setTypeface(id, { persist = true } = {}) {
  if (!id || id === 'auto' || !ids.has(id)) return resetTypeface();
  current = id;
  if (persist) store.set(STORE_KEY, id);
  apply();
  return current;
}

/** 恢复默认 */
export function resetTypeface() {
  store.remove(STORE_KEY);
  current = config.default;
  apply();
  return current;
}

/** 页面启动时调用：URL ?typeface=xxx（预览，不保存） > 手动指定（store） > 默认 */
export function initTypeface() {
  let urlId = null;
  try {
    urlId = new URLSearchParams(location.search).get('typeface');
  } catch {}
  if (urlId === 'auto') return resetTypeface();
  const saved = store.get(STORE_KEY, null);
  current = urlId && ids.has(urlId) ? urlId : saved && ids.has(saved) ? saved : config.default;
  apply();
  return current;
}

const typeface = { listTypefaces, currentTypeface, setTypeface, resetTypeface, initTypeface };
export default typeface;
