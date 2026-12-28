// src/modules/owner.js
// 店主数据层（本地演示）：登录态、商品增删改、活动增删、座位状态。
// 所有改动都存 localStorage（cafe.v1.owner*），首页 / 管理页共用这一份。

import clock from '../core/clock.js';
import store from '../core/store.js';

/** 店主登录保留时长（12 小时） */
export const ROLE_TTL_MS = 12 * 60 * 60 * 1000;

/* ---------- 登录态 ---------- */
export function currentRole() {
  return store.get('role', 'guest') === 'owner' ? 'owner' : 'guest';
}

export function loginOwner() {
  store.set('role', 'owner', { ttl: ROLE_TTL_MS });
  store.set('roleAt', Date.now());
}

export function logoutOwner() {
  store.remove('role');
  store.remove('roleAt');
}

export function roleExpiresAt() {
  const at = Number(store.get('roleAt', 0));
  return at ? new Date(at + ROLE_TTL_MS) : null;
}

/* ---------- 商品：{ edits, removed, added } ---------- */
export function ownerMenuData() {
  const out = { edits: {}, removed: [], added: [] };
  const v = store.get('ownerMenu', null);
  if (!v || typeof v !== 'object') return out;
  if (v.edits || v.removed || v.added) {
    return {
      edits: { ...(v.edits || {}) },
      removed: Array.isArray(v.removed) ? [...v.removed] : [],
      added: Array.isArray(v.added) ? [...v.added] : []
    };
  }
  // 兼容旧格式：整张对象就是 { id: 修改 }
  return { ...out, edits: { ...v } };
}

export function saveOwnerMenuData(data) {
  const clean = {
    edits: data && data.edits ? data.edits : {},
    removed: data && Array.isArray(data.removed) ? data.removed : [],
    added: data && Array.isArray(data.added) ? data.added : []
  };
  if (!Object.keys(clean.edits).length && !clean.removed.length && !clean.added.length) store.remove('ownerMenu');
  else store.set('ownerMenu', clean);
}

/** 把店主改动叠加到菜单数据上（不改原对象，返回新对象） */
export function effectiveMenu(menu) {
  if (!menu) return menu;
  const ov = ownerMenuData();
  const base = JSON.parse(JSON.stringify(menu));
  let items = (base.items || []).filter((it) => !ov.removed.includes(it.id));
  items = items.map((it) => {
    const o = ov.edits[it.id];
    if (!o) return it;
    if (o.name && typeof o.name === 'object') it.name = { ...(it.name || {}), ...o.name };
    if (o.desc && typeof o.desc === 'object') it.desc = { ...(it.desc || {}), ...o.desc };
    if (Number.isFinite(o.price) && o.price > 0) it.price = o.price;
    if (Number.isFinite(o.quota) && o.quota >= 0) it.quota = o.quota;
    if (typeof o.image === 'string' && o.image) it.image = o.image;
    return it;
  });
  ov.added.forEach((a) => {
    if (a && a.id && !items.some((x) => x.id === a.id)) items.push(JSON.parse(JSON.stringify(a)));
  });
  base.items = items;
  return base;
}

/* ---------- 活动：{ removed, added } ---------- */
export function ownerEventsData() {
  const v = store.get('ownerEvents', null);
  return {
    removed: v && Array.isArray(v.removed) ? [...v.removed] : [],
    added: v && Array.isArray(v.added) ? [...v.added] : []
  };
}

export function saveOwnerEventsData(data) {
  const clean = {
    removed: data && Array.isArray(data.removed) ? data.removed : [],
    added: data && Array.isArray(data.added) ? data.added : []
  };
  if (!clean.removed.length && !clean.added.length) store.remove('ownerEvents');
  else store.set('ownerEvents', clean);
}

/** 把店主改动叠加到活动数据上 */
export function effectiveEvents(data) {
  if (!data) return data;
  const ov = ownerEventsData();
  const base = JSON.parse(JSON.stringify(data));
  const list = (base.events || []).filter((ev) => !ov.removed.includes(ev.id));
  ov.added.forEach((ev) => {
    if (ev && ev.id && !list.some((x) => x.id === ev.id)) list.push(JSON.parse(JSON.stringify(ev)));
  });
  base.events = list;
  return base;
}

/* ---------- 座位：{ day, map: { s1: 'taken'|'free' } } ---------- */
export function ownerSeatMap(date = clock.now()) {
  const v = store.get('ownerSeats', null);
  if (!v || v.day !== clock.dateKey(date) || !v.map) return {};
  return { ...v.map };
}

export function saveOwnerSeatMap(map, date = clock.now()) {
  if (!map || !Object.keys(map).length) store.remove('ownerSeats');
  else store.set('ownerSeats', { day: clock.dateKey(date), map });
}

const owner = {
  ROLE_TTL_MS,
  currentRole,
  loginOwner,
  logoutOwner,
  roleExpiresAt,
  ownerMenuData,
  saveOwnerMenuData,
  effectiveMenu,
  ownerEventsData,
  saveOwnerEventsData,
  effectiveEvents,
  ownerSeatMap,
  saveOwnerSeatMap
};
export default owner;
