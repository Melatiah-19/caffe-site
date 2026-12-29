// src/modules/now.js
// 「此刻的店」数据：虚拟座位 + 制作队列
// 约定：全部由「当日种子」生成 —— 同一天刷新结果不变，换一天自动变化。
import clock from '../core/clock.js';
import store from '../core/store.js';
import { rngFor } from '../core/seed.js';
import { ownerSeatMap } from './owner.js';
import { seatBookingToday } from './booking.js';

/** 座位数（8 个：4×2 网格展示） */
export const SEAT_COUNT = 8;

/**
 * 虚拟座位
 * @returns {{id:string,no:number,code:'free'|'taken'|'soon'|'reserved',note:object|null}[]}
 *   soon -> { min }（约 N 分钟后空出）；reserved -> { time }（{time} 起有人订）
 */
export function seats(date = clock.now()) {
  const list = [];
  const busyTimes = ['12:30', '13:00', '17:00', '18:30', '19:00'];
  for (let i = 0; i < SEAT_COUNT; i++) {
    const r = rngFor(`seat:${i}`, date);
    const roll = r.next();
    let code = 'free';
    let note = null;
    if (roll < 0.4) {
      code = 'free';
    } else if (roll < 0.72) {
      code = 'taken';
    } else if (roll < 0.9) {
      code = 'soon';
      note = { min: r.int(3, 12) };
    } else {
      code = 'reserved';
      note = { time: r.pick(busyTimes) };
    }
    list.push({ id: `s${i + 1}`, no: i + 1, code, note });
  }
  // 店主今日手动改过的座位优先
  const ov = ownerSeatMap(date);
  if (Object.keys(ov).length) {
    list.forEach((s) => {
      const v = ov[s.id];
      if (v === 'taken') {
        s.code = 'taken';
        s.note = null;
      } else if (v === 'free') {
        s.code = 'free';
        s.note = null;
      }
    });
  }
  // 座位时间预约：今天有预约（正在占用或即将到点）→ 已预订，显示开始时间
  list.forEach((s) => {
    const b = seatBookingToday(s.id, date);
    if (b.status === 'active' || b.status === 'upcoming') {
      s.code = 'reserved';
      s.note = { time: b.booking.from };
      s.booking = { id: b.booking.id, from: b.booking.from, to: b.booking.to, name: b.booking.name || '' };
    }
  });
  return list;
}

/** 此刻在店人数（3–9） */
export function peopleCount(date = clock.now()) {
  const v = store.get('ownerPeople', null);
  if (v && v.day === clock.dateKey(date) && Number.isFinite(Number(v.count))) {
    return Math.min(SEAT_COUNT, Math.max(0, Math.round(Number(v.count))));
  }
  return rngFor('people', date).int(3, 9);
}

/** 座位满了的预计等待（5–15 分钟） */
export function waitMinutes(date = clock.now()) {
  return rngFor('seat:wait', date).int(5, 15);
}

/**
 * 制作队列
 * @returns {{no:string,ahead:number,cups:number,eta:number,step:string|null,steps:string[]}}
 */
export function queue(date = clock.now()) {
  const steps = ['grind', 'pull', 'milk', 'serve'];
  const r = rngFor('queue', date);
  const no = `A-${r.int(101, 399)}`;
  let ahead = r.int(0, 4);

  // 店主今日推进的队列：done = 已出杯的单数；step = 当前步骤下标
  const ov = ownerQueueOverride(date);
  if (ov) ahead = Math.max(0, ahead - (ov.done || 0));
  if (ahead === 0) return { no, ahead: 0, cups: 0, eta: 0, step: null, steps };

  const cups = ahead + r.int(0, 3);
  const eta = Math.max(2, 2 + ahead * 2 + r.int(0, 3));
  const step =
    ov && Number.isInteger(ov.step) && ov.step >= 0 && ov.step < steps.length ? steps[ov.step] : steps[r.int(0, 3)];
  return { no, ahead, cups, eta, step, steps };
}

/** 店主今日对队列的操作（只认今天） */
function ownerQueueOverride(date = clock.now()) {
  const v = store.get('ownerQueue', null);
  if (!v || v.day !== clock.dateKey(date)) return null;
  return { done: Number(v.done) || 0, step: v.step == null ? null : Number(v.step) };
}

const now = { SEAT_COUNT, seats, peopleCount, waitMinutes, queue };
export default now;
