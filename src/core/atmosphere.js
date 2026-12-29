// src/core/atmosphere.js
// 网页主题 / 背景接口 v2：
//   · 内置主题来自 config/atmosphere.js（季节 + 节日）
//   · 店主可在管理台新增自定义主题标签（日期区间 / 单个日期 / 每日时段 + 背景风格 + 可选颜色），
//     也可以停用内置主题 → 存 cafe.v1.ownerThemes = { added: [...], removed: [...] }
//   · 另有「时间模式」：按当前钟点写 <html data-time="morning|day|dusk|night">，CSS 调纸色光感
//   · 优先级：URL ?atmosphere=xxx（预览） > 手动指定（cafe.v1.atmosphere） > 自动（自定义 → 节日 → 季节 → 默认）
import base from '../../config/atmosphere.js';
import store from './store.js';

const STORE_KEY = 'atmosphere';
const CUSTOM_KEY = 'ownerThemes';

export function listThemes() {
  return base.themes.map((t) => ({ ...t, style: t.id, builtin: true }));
}

/** 店主自定义 / 停用数据 */
export function customThemes() {
  const v = store.get(CUSTOM_KEY, null);
  const added = v && Array.isArray(v.added) ? v.added.filter((t) => t && t.id && t.style && t.from) : [];
  const removed = v && Array.isArray(v.removed) ? v.removed.filter((x) => typeof x === 'string') : [];
  return { added, removed };
}

function saveCustom(data) {
  if (!data.added.length && !data.removed.length) store.remove(CUSTOM_KEY);
  else store.set(CUSTOM_KEY, data);
}

function normalizeCustom(c) {
  const type = ['range', 'day', 'time'].includes(c.type) ? c.type : 'range';
  const name = c.name && typeof c.name === 'object' ? c.name : { zh: c.name || c.id, en: c.name || c.id, it: c.name || c.id };
  return {
    id: c.id,
    name,
    type,
    from: c.from,
    to: c.to || c.from,
    style: c.style || 'day',
    bg: c.bg || '',
    accent: c.accent || '',
    custom: true
  };
}

/** 全部生效的主题：自定义在前，内置在后（被停用的内置不再出现） */
export function themesAll() {
  const { added, removed } = customThemes();
  const custom = added.map(normalizeCustom).map((c) => ({
    ...c,
    range: c.type === 'range' ? [c.from, c.to] : c.type === 'day' ? [c.from, c.from] : undefined,
    timeRange: c.type === 'time' ? [c.from, c.to] : undefined,
    builtin: false
  }));
  const builtin = base.themes.filter((t) => !removed.includes(t.id)).map((t) => ({ ...t, style: t.id, builtin: true }));
  return [...custom, ...builtin];
}

function themeDef(id) {
  return themesAll().find((t) => t.id === id) || null;
}

export function isValid(id) {
  return !!themeDef(id);
}

let currentId = base.default;
let currentStyle = base.default;

/** 当前生效的主题 id（自定义主题返回自定义 id） */
export function current() {
  return currentId;
}

function mmdd(date) {
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function inRange(key, from, to) {
  return from <= to ? key >= from && key <= to : key >= from || key <= to;
}

function hm(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function inTime(time, from, to) {
  return from <= to ? time >= from && time < to : time >= from || time < to;
}

/** 按当前日期 + 钟点解析主题（自定义优先，其次内置从上往下先命中） */
export function resolveFor(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const list = themesAll();
  const t = hm(d);
  // 1) 每日时段型主题
  for (const th of list) {
    if (th.timeRange && inTime(t, th.timeRange[0], th.timeRange[1])) return th.id;
  }
  // 2) 日期区间型主题
  const key = mmdd(d);
  for (const th of list) {
    if (Array.isArray(th.range) && th.range.length === 2 && th.range[0] && th.range[1] && inRange(key, th.range[0], th.range[1])) return th.id;
  }
  return base.default;
}

/** 时间模式：早上 05–11 / 白天 11–17 / 黄昏 17–19 / 夜晚 19–05 */
export function timeModeFor(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'day';
  if (h >= 17 && h < 19) return 'dusk';
  return 'night';
}

function applyAttr() {
  if (typeof document === 'undefined') return;
  const def = themeDef(currentId);
  currentStyle = (def && def.style) || currentId || base.default;
  const root = document.documentElement;
  root.dataset.atmosphere = currentStyle;
  root.dataset.atmosphereId = currentId;
  // 自定义颜色（可选）
  if (def && def.custom && def.bg) root.style.setProperty('--c-paper', def.bg);
  else root.style.removeProperty('--c-paper');
  if (def && def.custom && def.accent) root.style.setProperty('--c-accent', def.accent);
  else root.style.removeProperty('--c-accent');
  root.dataset.time = timeModeFor(new Date());
  document.dispatchEvent(new CustomEvent('cafe:atmospherechange', { detail: { id: currentId, style: currentStyle } }));
}

/** 手动指定主题（存起来，跨刷新有效）；传 null / 'auto' 恢复自动 */
export function setAtmosphere(id, { persist = true } = {}) {
  if (!id || id === 'auto' || !isValid(id)) return resetAtmosphere();
  currentId = id;
  if (persist) store.set(STORE_KEY, id);
  applyAttr();
  return currentId;
}

/** 恢复「按日期 / 时段自动」 */
export function resetAtmosphere() {
  store.remove(STORE_KEY);
  currentId = resolveFor(new Date());
  applyAttr();
  return currentId;
}

/** 重新计算（主题列表变动 / 跨时间后调用） */
export function refreshAtmosphere(date = new Date()) {
  const saved = store.get(STORE_KEY, null);
  currentId = saved && isValid(saved) ? saved : resolveFor(date);
  applyAttr();
  return currentId;
}

/** 页面启动：URL ?atmosphere=xxx（预览） > 手动指定 > 自动；?atmosphere=auto 清手动指定 */
export function initAtmosphere() {
  let urlId = null;
  try {
    urlId = new URLSearchParams(location.search).get('atmosphere');
  } catch {
    /* ignore */
  }
  if (urlId === 'auto') return resetAtmosphere();
  if (urlId && isValid(urlId)) {
    currentId = urlId;
    applyAttr();
    return currentId;
  }
  return refreshAtmosphere(new Date());
}

/* ---------- 店主自定义主题标签（管理台用） ---------- */
export function addCustomTheme(input) {
  const { added, removed } = customThemes();
  const item = normalizeCustom({
    id: `t-${Date.now()}`,
    name: input.name && input.name.zh ? input.name : { zh: input.name || 'Custom', en: input.name || 'Custom', it: input.name || 'Custom' },
    type: input.type,
    from: input.from,
    to: input.to,
    style: input.style,
    bg: input.bg,
    accent: input.accent
  });
  saveCustom({ added: [...added, item], removed });
  refreshAtmosphere(new Date());
  return item;
}

export function removeCustomTheme(id) {
  const { added, removed } = customThemes();
  saveCustom({ added: added.filter((t) => t.id !== id), removed });
  if (store.get(STORE_KEY, null) === id) store.remove(STORE_KEY);
  refreshAtmosphere(new Date());
}

export function disableBuiltinTheme(id) {
  const { added, removed } = customThemes();
  if (!removed.includes(id)) saveCustom({ added, removed: [...removed, id] });
  if (store.get(STORE_KEY, null) === id) store.remove(STORE_KEY);
  refreshAtmosphere(new Date());
}

export function enableBuiltinTheme(id) {
  const { added, removed } = customThemes();
  saveCustom({ added, removed: removed.filter((x) => x !== id) });
  refreshAtmosphere(new Date());
}

export function resetThemeTags() {
  store.remove(CUSTOM_KEY);
  store.remove(STORE_KEY);
  refreshAtmosphere(new Date());
}

const atmosphere = {
  listThemes,
  themesAll,
  customThemes,
  isValid,
  current,
  resolveFor,
  timeModeFor,
  setAtmosphere,
  resetAtmosphere,
  refreshAtmosphere,
  initAtmosphere,
  addCustomTheme,
  removeCustomTheme,
  disableBuiltinTheme,
  enableBuiltinTheme,
  resetThemeTags
};
export default atmosphere;
