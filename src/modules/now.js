// src/modules/now.js
// 「此刻的店」数据：虚拟座位 + 制作队列
// 约定：全部由「当日种子」生成 —— 同一天刷新结果不变，换一天自动变化。
import clock from '../core/clock.js';
import { rngFor } from '../core/seed.js';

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
  return list;
}

/** 此刻在店人数（3–9） */
export function peopleCount(date = clock.now()) {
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
  const ahead = r.int(0, 4);
  if (ahead === 0) return { no, ahead: 0, cups: 0, eta: 0, step: null, steps };
  const cups = ahead + r.int(0, 3);
  const eta = 2 + ahead * 2 + r.int(0, 3);
  const step = steps[r.int(0, 3)];
  return { no, ahead, cups, eta, step, steps };
}

const now = { SEAT_COUNT, seats, peopleCount, waitMinutes, queue };
export default now;
