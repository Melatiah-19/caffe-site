// src/core/cache.js
// 静态快照缓存 + 访问计数 + 事件记录 + 联网状态
// 作用：接口/文件读不到时用上一次的快照兜底；「我的」页面读访问次数；记录新活动等事件。

import store, { KEYS } from './store.js';

const SNAPSHOT_TTL = 7 * 24 * 60 * 60 * 1000; // 快照保留 7 天
const EVENT_LIMIT = 30; // 事件最多留 30 条

/* ---------- 静态快照 ---------- */

export function saveSnapshot(name, data, ttl = SNAPSHOT_TTL) {
  return store.set(KEYS.snapshot(name), data, { ttl });
}

export function loadSnapshot(name) {
  return store.get(KEYS.snapshot(name), null);
}

export function dropSnapshot(name) {
  store.remove(KEYS.snapshot(name));
}

/** 清掉所有快照（cache.*） */
export function clearSnapshots() {
  for (const k of store.keys()) {
    if (k.startsWith('cache.')) store.remove(k);
  }
}

/**
 * 读一个 JSON 地址：成功 -> 用网络数据并写入快照；失败 -> 读快照兜底
 * @returns {Promise<{ data: any, source: 'network'|'cache'|'none' }>}
 */
export async function fetchWithCache(url, { name, ttl } = {}) {
  const key = name || String(url);
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    saveSnapshot(key, data, ttl);
    return { data, source: 'network' };
  } catch {
    const data = loadSnapshot(key);
    return data == null ? { data: null, source: 'none' } : { data, source: 'cache' };
  }
}

/* ---------- 访问计数 ---------- */

/** 记一次访问（每次打开页面调用一次） */
export function trackVisit() {
  const at = Date.now();
  const cur = store.get(KEYS.visits, null) || { count: 0, firstAt: at, lastAt: null };
  cur.count += 1;
  cur.lastAt = at;
  store.set(KEYS.visits, cur);
  return cur;
}

export function visitCount() {
  const v = store.get(KEYS.visits, null);
  return v ? v.count : 0;
}

/* ---------- 事件记录（缓存空间里的「新活动」等） ---------- */

export function logEvent(type, detail = null) {
  const list = store.get(KEYS.events, []);
  list.push({ type, detail, at: Date.now() });
  while (list.length > EVENT_LIMIT) list.shift();
  store.set(KEYS.events, list);
  return list;
}

export function recentEvents(limit = 10) {
  const list = store.get(KEYS.events, []);
  return list.slice(-limit);
}

export function clearEvents() {
  store.remove(KEYS.events);
}

/* ---------- 联网状态 ---------- */

export function isOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

/**
 * 监听联网 / 断网
 * @param {(online: boolean) => void} cb 注册时会立刻回调一次当前状态
 * @returns {() => void} 取消监听
 */
export function onConnectivityChange(cb) {
  if (typeof window === 'undefined') return () => {};
  const on = () => cb(true);
  const off = () => cb(false);
  window.addEventListener('online', on);
  window.addEventListener('offline', off);
  cb(isOnline());
  return () => {
    window.removeEventListener('online', on);
    window.removeEventListener('offline', off);
  };
}

const cache = {
  SNAPSHOT_TTL,
  EVENT_LIMIT,
  saveSnapshot,
  loadSnapshot,
  dropSnapshot,
  clearSnapshots,
  fetchWithCache,
  trackVisit,
  visitCount,
  logEvent,
  recentEvents,
  clearEvents,
  isOnline,
  onConnectivityChange
};
export default cache;
