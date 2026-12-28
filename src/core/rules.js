// src/core/rules.js
// 菜单状态规则：结合 clock（时段/休店）与 seed（配额）算出每个品项此刻的状态
// 状态码对应 i18n 的 menu.* 文案：
//   available        -> menu.available        供应中
//   lowStock         -> menu.lowStock         仅剩少量
//   soldOut          -> menu.soldOut          今日售罄
//   notYet           -> menu.notYet           尚未供应
//   unavailableToday -> menu.unavailableToday 今日无

import clock from './clock.js';
import store from './store.js';
import { rngFor } from './seed.js';

export const STATES = {
  AVAILABLE: 'available',
  LOW: 'lowStock',
  SOLD_OUT: 'soldOut',
  NOT_YET: 'notYet',
  UNAVAILABLE: 'unavailableToday'
};

export const STATE_KEYS = {
  available: 'menu.available',
  lowStock: 'menu.lowStock',
  soldOut: 'menu.soldOut',
  notYet: 'menu.notYet',
  unavailableToday: 'menu.unavailableToday'
};

/** 状态对应的 i18n key */
export function stateLabelKey(code) {
  return STATE_KEYS[code] || 'menu.unavailableToday';
}

/**
 * 某品项今日还剩多少份（由当日种子决定，全天一致）
 * @returns {number|null} 没有 quota 的品项返回 null
 */
export function quotaLeft(item, date = clock.now()) {
  if (!item || item.quota == null) return null;
  const rng = rngFor(`quota:${item.id}`, date);
  const roll = rng.next();
  const limit = lowStockThreshold(item.quota);
  // 约 8% 概率今天已卖完
  if (roll < 0.08) return 0;
  // 约 20% 概率「仅剩少量」（1 – 阈值）
  if (roll < 0.28) return rng.int(1, Math.max(1, limit));
  // 其余：正常供应（阈值以上到配额上限）
  const low = Math.min(item.quota, limit + 1);
  return rng.int(low, item.quota);
}

/** 仅剩阈值：配额 ≤ 6 时是 1，否则取 20% */
export function lowStockThreshold(quota) {
  if (quota == null) return 0;
  return Math.max(1, Math.ceil(quota * 0.2));
}

/**
 * 时段窗信息
 * @returns {{ from: string, to: string, before: boolean, within: boolean, after: boolean } | null}
 */
export function windowInfo(item, date = clock.now()) {
  if (!item || !item.window) return null;
  const m = clock.minutesOfDay(date);
  const from = clock.toMinutes(item.window.from);
  const to = clock.toMinutes(item.window.to);
  return {
    from: item.window.from,
    to: item.window.to,
    before: m < from,
    within: m >= from && m < to,
    after: m >= to
  };
}

/**
 * 一个品项此刻的状态
 * @returns {{ code: string, quotaLeft: number|null, window: object|null }}
 */
/** 店主今日改过的备货（只认今天的操作） */
function ownerStockOverride(itemId, date = clock.now()) {
  const v = store.get('ownerStock', null);
  if (!v || v.day !== clock.dateKey(date) || !v.map) return null;
  return v.map[itemId] || null;
}

export function itemState(item, date = clock.now()) {
  const left = quotaLeft(item, date);
  const win = windowInfo(item, date);

  if (!item || item.hidden) {
    return { code: STATES.UNAVAILABLE, quotaLeft: left, window: win };
  }
  if (clock.isClosedToday(date)) {
    return { code: STATES.UNAVAILABLE, quotaLeft: left, window: win };
  }
  if (win && win.before) {
    return { code: STATES.NOT_YET, quotaLeft: left, window: win };
  }
  if (win && win.after) {
    return { code: STATES.UNAVAILABLE, quotaLeft: left, window: win };
  }
  // 店主今日手动改过的备货优先于当日种子
  const ov = ownerStockOverride(item.id, date);
  if (ov === 'soldOut') {
    return { code: STATES.SOLD_OUT, quotaLeft: 0, window: win, owner: true };
  }
  if (ov === 'available') {
    const floor = Math.max(1, lowStockThreshold(item.quota) + 1);
    const q = item.quota == null ? null : Math.max(left || 0, floor);
    return { code: STATES.AVAILABLE, quotaLeft: q, window: win, owner: true };
  }
  if (left === 0) {
    return { code: STATES.SOLD_OUT, quotaLeft: 0, window: win };
  }
  if (left != null && left <= lowStockThreshold(item.quota)) {
    return { code: STATES.LOW, quotaLeft: left, window: win };
  }
  return { code: STATES.AVAILABLE, quotaLeft: left, window: win };
}

/** 某分类下的品项（已过滤 hidden，并附带 state） */
export function categoryItems(items, categoryId, date = clock.now()) {
  return items
    .filter((it) => !it.hidden && it.category === categoryId)
    .map((it) => ({ ...it, state: itemState(it, date) }));
}

/** 全部品项（已过滤 hidden，并附带 state） */
export function allItems(items, date = clock.now()) {
  return items
    .filter((it) => !it.hidden)
    .map((it) => ({ ...it, state: itemState(it, date) }));
}

/** 状态汇总：{ available: n, lowStock: n, ... } */
export function summarize(items, date = clock.now()) {
  const out = {};
  for (const it of items) {
    const { code } = itemState(it, date);
    out[code] = (out[code] || 0) + 1;
  }
  return out;
}

/** 这个品项现在能不能点（加入小票） */
export function isOrderable(item, date = clock.now()) {
  const { code } = itemState(item, date);
  return code === STATES.AVAILABLE || code === STATES.LOW;
}

const rules = {
  STATES,
  STATE_KEYS,
  stateLabelKey,
  quotaLeft,
  lowStockThreshold,
  windowInfo,
  itemState,
  categoryItems,
  allItems,
  summarize,
  isOrderable
};
export default rules;
