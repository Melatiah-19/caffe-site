// src/core/store.js
// localStorage 封装：命名空间 cafe.v1.*
// - 所有读写都带 try/catch；localStorage 不可用时自动退回内存（本次会话有效）
// - 值统一包一层 { v, t, exp }：v=值，t=写入时间，exp=过期时间戳（null=不过期）
// - 清「我的痕迹」用 clearAll()，只清 cafe.v1.* 前缀，不动别的网站数据

export const PREFIX = 'cafe.v1.';

/** 各模块使用的键名（只列名字，不列值；前缀自动加） */
export const KEYS = {
  lang: 'lang',            // 语言 zh|en|it
  currency: 'currency',    // 币种 CNY|USD|EUR
  visits: 'visits',        // { count, firstAt, lastAt }
  events: 'events',        // [{ type, detail, at }]
  lastSeen: 'lastSeen',    // { category, itemId, at }
  notes: 'notes',          // { [itemId]: string }
  favorites: 'favorites',  // [itemId]
  ticket: 'ticket',        // { items, createdAt }
  identity: 'identity',    // { type, name, since }
  eventsSeen: 'eventsSeen',// [eventId]
  ownerStock: 'ownerStock',// 店主改过的今日备货：{ day, map: { [itemId]: 'soldOut'|'available' } }
  ownerQueue: 'ownerQueue',// 店主推进的队列：{ day, done, step }
  ownerPeople: 'ownerPeople',// 店主改的在店人数：{ day, count }
  ownerMenu: 'ownerMenu',  // 店主改过的商品内容：{ [itemId]: { name:{lang:txt}, desc:{lang:txt}, price, quota } }
  ownerText: 'ownerText',  // 店主改过的页面文字：{ [lang]: { [i18nKey]: txt } }
  ownerThemes: 'ownerThemes',// 店主自定义主题标签：{ added:[...], removed:[...] }
  seatBookings: 'seatBookings', // 座位预约：[{ id, seatId, date, from, to, name, createdAt }]
  orders: 'orders',        // 收银台提交的订单：[{ id, no, items, totalCny, lang, status, createdAt }]
  snapshot: (name) => `cache.${name}`
};

const memory = new Map();
let storageOk = null; // null=未检测 true/false

function backend() {
  if (storageOk === false) return null;
  try {
    if (typeof localStorage === 'undefined') {
      storageOk = false;
      return null;
    }
    const probe = PREFIX + '__probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    storageOk = true;
    return localStorage;
  } catch {
    storageOk = false;
    return null;
  }
}

/** 浏览器是否允许持久存储（隐私模式/禁用时为 false，会退回内存） */
export function isPersistent() {
  return !!backend();
}

function rawGet(fullKey) {
  const ls = backend();
  if (ls) return ls.getItem(fullKey);
  return memory.has(fullKey) ? memory.get(fullKey) : null;
}

function rawSet(fullKey, raw) {
  const ls = backend();
  try {
    if (ls) ls.setItem(fullKey, raw);
    else memory.set(fullKey, raw);
  } catch {
    memory.set(fullKey, raw);
  }
}

function rawRemove(fullKey) {
  const ls = backend();
  try {
    if (ls) ls.removeItem(fullKey);
  } catch {
    /* ignore */
  }
  memory.delete(fullKey);
}

const MISSING = Symbol('missing');

/**
 * 读一个键
 * @param {string} key 不带前缀
 * @param {*} fallback 不存在 / 已过期 / 解析失败时返回的值
 */
export function get(key, fallback = null) {
  const raw = rawGet(PREFIX + key);
  if (raw == null) return fallback;
  try {
    const box = JSON.parse(raw);
    if (box && typeof box === 'object' && !Array.isArray(box) && 'v' in box) {
      if (box.exp != null && Date.now() > box.exp) {
        rawRemove(PREFIX + key);
        return fallback;
      }
      return box.v;
    }
    return box;
  } catch {
    rawRemove(PREFIX + key);
    return fallback;
  }
}

/**
 * 写一个键
 * @param {string} key
 * @param {*} value
 * @param {{ ttl?: number }} opts ttl：毫秒；不传则不过期
 */
export function set(key, value, { ttl } = {}) {
  const exp = typeof ttl === 'number' && ttl > 0 ? Date.now() + ttl : null;
  const box = { v: value, t: Date.now(), exp };
  rawSet(PREFIX + key, JSON.stringify(box));
  return value;
}

export function remove(key) {
  rawRemove(PREFIX + key);
}

export function has(key) {
  return get(key, MISSING) !== MISSING;
}

/** 所有 cafe.v1.* 下的键名（不含前缀） */
export function keys() {
  const out = new Set();
  const ls = backend();
  if (ls) {
    try {
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.startsWith(PREFIX)) out.add(k.slice(PREFIX.length));
      }
    } catch {
      /* ignore */
    }
  }
  for (const k of memory.keys()) {
    if (k.startsWith(PREFIX)) out.add(k.slice(PREFIX.length));
  }
  return [...out];
}

/** 清掉 cafe.v1.* 下所有键（「清除我的痕迹」） */
export function clearAll() {
  for (const k of keys()) rawRemove(PREFIX + k);
  for (const k of [...memory.keys()]) {
    if (k.startsWith(PREFIX)) memory.delete(k);
  }
}

const store = { PREFIX, KEYS, isPersistent, get, set, remove, has, keys, clearAll };
export default store;
