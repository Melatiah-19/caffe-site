// src/modules/booking.js
// 座位时间预约：顾客在首页「此刻的店」选座位 + 日期 + 起始时间 + 时长；
// 数据存 cafe.v1.seatBookings = [{ id, seatId, date:'YYYY-MM-DD', from:'HH:MM', to:'HH:MM', name, createdAt }]
// 同一设备本地保存；超过今天的记录自动忽略。

import clock from '../core/clock.js';
import store, { KEYS } from '../core/store.js';
import hours from '../../config/hours.js';

const pad2 = (n) => String(n).padStart(2, '0');

export function todayISO(date = clock.now()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function valid(b) {
  return (
    b &&
    typeof b.id === 'string' &&
    /^s[1-8]$/.test(b.seatId || '') &&
    /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') &&
    /^\d{2}:\d{2}$/.test(b.from || '') &&
    /^\d{2}:\d{2}$/.test(b.to || '')
  );
}

/** 全部有效预约（今天及以后），按日期 + 开始时间排序 */
export function getBookings() {
  const list = store.get(KEYS.seatBookings, []);
  if (!Array.isArray(list)) return [];
  const today = todayISO();
  return list
    .filter(valid)
    .filter((b) => b.date >= today)
    .sort((a, b) => (a.date === b.date ? a.from.localeCompare(b.from) : a.date.localeCompare(b.date)));
}

/** 某天的预约 */
export function bookingsOn(dateISO, list = getBookings()) {
  return list.filter((b) => b.date === dateISO).sort((a, b) => a.from.localeCompare(b.from));
}

/**
 * 新增一条预约
 * @returns {{ok:true, booking:object} | {ok:false, reason:'invalid'|'past'|'conflict'}}
 */
export function addBooking({ seatId, date, from, minutes = 60, name = '' }) {
  const now = clock.now();
  const dayISO = date || todayISO(now);
  const len = [30, 60, 90, 120].includes(Number(minutes)) ? Number(minutes) : 60;
  if (!/^s[1-8]$/.test(seatId || '') || !/^\d{2}:\d{2}$/.test(from || '')) return { ok: false, reason: 'invalid' };

  const fromM = clock.toMinutes(from);
  const toM = fromM + len;
  if (toM > 24 * 60) return { ok: false, reason: 'invalid' };

  const day = new Date(`${dayISO}T00:00:00`);
  if (Number.isNaN(day.getTime())) return { ok: false, reason: 'invalid' };
  const dh = day.getDay() === 0 ? hours.sunday : { open: hours.open, close: hours.close };
  const openM = clock.toMinutes(dh.open);
  const closeM = clock.toMinutes(dh.close);
  if (fromM < openM || toM > closeM) return { ok: false, reason: 'invalid' };
  if (dayISO < todayISO(now)) return { ok: false, reason: 'past' };
  if (dayISO === todayISO(now) && toM <= clock.minutesOfDay(now)) return { ok: false, reason: 'past' };

  const to = `${pad2(Math.floor(toM / 60))}:${pad2(toM % 60)}`;
  const list = getBookings();
  const conflict = list.some(
    (b) => b.seatId === seatId && b.date === dayISO && clock.toMinutes(b.from) < toM && fromM < clock.toMinutes(b.to)
  );
  if (conflict) return { ok: false, reason: 'conflict' };

  const booking = {
    id: `bk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    seatId,
    date: dayISO,
    from,
    to,
    name: String(name || '').trim().slice(0, 24),
    createdAt: Date.now()
  };
  store.set(KEYS.seatBookings, [...list, booking]);
  return { ok: true, booking };
}

export function removeBooking(id) {
  const list = getBookings().filter((b) => b.id !== id);
  store.set(KEYS.seatBookings, list);
  return list;
}

/** 今天某座位当前/最近的预约：覆盖现在 → active；之后 → upcoming；否则 none */
export function seatBookingToday(seatId, nowDate = clock.now()) {
  const today = todayISO(nowDate);
  const list = bookingsOn(today).filter((b) => b.seatId === seatId);
  if (!list.length) return { status: 'none' };
  const nowM = clock.minutesOfDay(nowDate);
  const active = list.find((b) => nowM >= clock.toMinutes(b.from) && nowM < clock.toMinutes(b.to));
  if (active) return { status: 'active', booking: active };
  const upcoming = list.find((b) => clock.toMinutes(b.from) > nowM);
  if (upcoming) return { status: 'upcoming', booking: upcoming };
  return { status: 'none' };
}

const booking = { todayISO, getBookings, bookingsOn, addBooking, removeBooking, seatBookingToday };
export default booking;
