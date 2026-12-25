// src/core/clock.js
// 营业时间与时段判定 —— 全站唯一的「时间入口」
// 数据来源：config/hours.js（改营业时间只改配置，不改代码）
// 约定：所有模块取「现在」必须走 clock.now()，方便自检时用 setNow() 模拟。

import hours from '../../config/hours.js';

const pad2 = (n) => String(n).padStart(2, '0');

/** 把 "HH:MM" 转成当日分钟数 */
export function toMinutes(hm) {
  const [h, m] = String(hm).split(':').map(Number);
  return h * 60 + (m || 0);
}

let overrideNow = null;

/** 当前时间（唯一入口）。 */
export function now() {
  return overrideNow ? new Date(overrideNow) : new Date();
}

/** 仅供自检 / 测试：覆盖「现在」，传 null 恢复真实时间。 */
export function setNow(date) {
  overrideNow = date ? new Date(date) : null;
}

export function minutesOfDay(date = now()) {
  return date.getHours() * 60 + date.getMinutes();
}

/** 星期：0 = 周日，1 = 周一 … 6 = 周六 */
export function weekday(date = now()) {
  return date.getDay();
}

/** 当日标识 'MM-DD'，对应 config/hours.js 里的 closedDates */
export function dateKey(date = now()) {
  return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatHM(date = now()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** 今天是不是休店日（closedDates） */
export function isClosedToday(date = now()) {
  const list = Array.isArray(hours.closedDates) ? hours.closedDates : [];
  return list.includes(dateKey(date));
}

/** 当天营业时间（周日用 sunday 特例） */
export function dayRange(date = now()) {
  if (weekday(date) === 0 && hours.sunday) {
    return { open: hours.sunday.open, close: hours.sunday.close };
  }
  return { open: hours.open, close: hours.close };
}

/** 是否在午休（riposo）时段内 */
export function inRiposo(date = now()) {
  if (!hours.riposo) return false;
  const m = minutesOfDay(date);
  return m >= toMinutes(hours.riposo.from) && m < toMinutes(hours.riposo.to);
}

/**
 * 下一次开门时间
 * @returns {{ day: 'today'|'tomorrow'|'later', time: string, date: Date } | null}
 */
export function nextOpening(date = now()) {
  if (!isClosedToday(date)) {
    const { open } = dayRange(date);
    if (minutesOfDay(date) < toMinutes(open)) {
      return { day: 'today', time: open, date: new Date(date) };
    }
  }
  for (let i = 1; i <= 14; i++) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + i, 0, 0, 0, 0);
    if (!isClosedToday(d)) {
      return { day: i === 1 ? 'tomorrow' : 'later', time: dayRange(d).open, date: d };
    }
  }
  return null;
}

/**
 * 当前营业状态
 * code: 'open' | 'riposo' | 'closed'
 * - beforeOpen  ：还没开门，opensAt 是今天开门时间
 * - riposo      ：午休中，until 是重新开门时间
 * - afterClose  ：今天已打烊，next 是下一次开门
 * - closedToday ：今天休店，next 是下一次开门
 */
export function status(date = now()) {
  const range = dayRange(date);

  if (isClosedToday(date)) {
    return { code: 'closed', reason: 'closedToday', next: nextOpening(date), range };
  }

  const m = minutesOfDay(date);
  const openM = toMinutes(range.open);
  const closeM = toMinutes(range.close);

  if (m < openM) {
    return { code: 'closed', reason: 'beforeOpen', opensAt: range.open, next: nextOpening(date), range };
  }
  if (m >= closeM) {
    return { code: 'closed', reason: 'afterClose', next: nextOpening(date), range };
  }
  if (inRiposo(date)) {
    return { code: 'riposo', until: hours.riposo.to, range };
  }
  return { code: 'open', closesAt: range.close, range };
}

/**
 * 当前时段（morning / noon / dusk / night）
 * 只在营业中返回；午休、打烊、休店都返回 null。
 * @returns {{ key: string, from: string, to: string, endsInMin: number } | null}
 */
export function period(date = now()) {
  if (status(date).code !== 'open') return null;
  const m = minutesOfDay(date);
  for (const [key, p] of Object.entries(hours.periods || {})) {
    const from = toMinutes(p.from);
    const to = toMinutes(p.to);
    if (m >= from && m < to) {
      return { key, from: p.from, to: p.to, endsInMin: to - m };
    }
  }
  return null;
}

const clock = {
  now,
  setNow,
  toMinutes,
  minutesOfDay,
  weekday,
  dateKey,
  formatHM,
  isClosedToday,
  dayRange,
  inRiposo,
  nextOpening,
  status,
  period
};

export default clock;
