// src/modules/ticket.js
// 小票（加购）数据层：所有行存在 localStorage 的 cafe.v1.ticket 里
// 结构：[{ id, qty, note }]；备注随小票一起保存，刷新/跳转页面都保留。
import store, { KEYS } from '../core/store.js';

/** 读取小票行（过滤脏数据） */
export function getTicket() {
  const list = store.get(KEYS.ticket, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((l) => l && typeof l.id === 'string' && Number(l.qty) > 0)
    .map((l) => ({ id: l.id, qty: Number(l.qty), note: typeof l.note === 'string' ? l.note : '' }));
}

function save(list) {
  store.set(KEYS.ticket, list);
}

/** 小票上的总杯数（角标用） */
export function ticketCount() {
  return getTicket().reduce((sum, l) => sum + l.qty, 0);
}

/** 某品项当前数量 */
export function qtyOf(id) {
  const line = getTicket().find((l) => l.id === id);
  return line ? line.qty : 0;
}

/** 加一份；没有就新建一行（备注保留原样） */
export function addToTicket(id, qty = 1) {
  const list = getTicket();
  const line = list.find((l) => l.id === id);
  if (line) line.qty += qty;
  else list.push({ id, qty, note: '' });
  save(list);
  return getTicket();
}

/** 改数量；<= 0 时移除该行 */
export function setQty(id, qty) {
  const list = getTicket();
  const line = list.find((l) => l.id === id);
  if (!line) return getTicket();
  line.qty = Number(qty) || 0;
  save(list.filter((l) => l.qty > 0));
  return getTicket();
}

/** 记某品项的备注（最多 120 字） */
export function setNote(id, note) {
  const list = getTicket();
  const line = list.find((l) => l.id === id);
  if (!line) return;
  line.note = String(note ?? '').slice(0, 120);
  save(list);
}

export function removeFromTicket(id) {
  save(getTicket().filter((l) => l.id !== id));
}

export function clearTicket() {
  store.remove(KEYS.ticket);
}

/** 与小票合并后的行：[{ item, qty, note }]（找不到品项的行忽略） */
export function ticketLines(menu) {
  const byId = new Map(((menu && menu.items) || []).map((it) => [it.id, it]));
  return getTicket()
    .map((l) => ({ item: byId.get(l.id), qty: l.qty, note: l.note || '' }))
    .filter((l) => !!l.item);
}

/** 合计（CNY 原价） */
export function totalCny(menu) {
  return ticketLines(menu).reduce((sum, l) => sum + l.item.price * l.qty, 0);
}

const ticket = {
  getTicket,
  ticketCount,
  qtyOf,
  addToTicket,
  setQty,
  setNote,
  removeFromTicket,
  clearTicket,
  ticketLines,
  totalCny
};
export default ticket;
