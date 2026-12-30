// src/modules/orders.js — 顾客订单（存 localStorage）
// 状态：unpaid(未支付) → pending(待制作) → making(制作中) → ready(待取) → done(已完成)
// 结构：{ id, no, items:[{id,qty,note,price}], totalCny, lang, pay:{method,paidAt}, ownerNote, status, statusAt:{...}, createdAt }
import clock from '../core/clock.js';
import store, { KEYS } from '../core/store.js';

const MAX_ORDERS = 30;
export const STATUSES = ['unpaid', 'pending', 'making', 'ready', 'done'];

export function getOrders() {
  const list = store.get(KEYS.orders, []);
  return Array.isArray(list) ? list.filter((o) => o && o.id && Array.isArray(o.items)) : [];
}

export function getOrder(id) {
  return getOrders().find((o) => o.id === id) || null;
}

export function addOrder({ items, totalCny, lang = 'zh' }) {
  const now = clock.now();
  const pad2 = (n) => String(n).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 90) + 10);
  const no = `O-${pad2(now.getHours())}${pad2(now.getMinutes())}${rand}`;
  const order = {
    id: `ord-${Date.now()}-${rand}`,
    no,
    items: (items || []).map((it) => ({
      id: String(it.id || ''),
      qty: Math.max(1, Number(it.qty) || 1),
      note: String(it.note || '').slice(0, 120),
      price: Number(it.price) || 0
    })),
    totalCny: Number(totalCny) || 0,
    lang,
    status: 'unpaid',
    pay: null,
    ownerNote: '',
    createdAt: Date.now(),
    statusAt: { unpaid: Date.now() }
  };
  const list = getOrders();
  list.push(order);
  while (list.length > MAX_ORDERS) list.shift();
  store.set(KEYS.orders, list);
  return order;
}

/** 设置状态（顺带记录时间）；支付时传 payMethod */
export function setOrderStatus(id, status, { payMethod = '' } = {}) {
  const next = STATUSES.includes(status) ? status : 'pending';
  const now = Date.now();
  const list = getOrders().map((o) => {
    if (o.id !== id) return o;
    const statusAt = { ...(o.statusAt || {}), [next]: now };
    const pay = next === 'pending' && !o.pay && payMethod ? { method: payMethod, paidAt: now } : o.pay || null;
    return { ...o, status: next, statusAt, pay };
  });
  store.set(KEYS.orders, list);
  return list;
}

/** 店主追加 / 修改订单备注（顾客端实时可见） */
export function setOrderOwnerNote(id, note) {
  const text = String(note || '').trim().slice(0, 200);
  const list = getOrders().map((o) => (o.id === id ? { ...o, ownerNote: text, ownerNoteAt: Date.now() } : o));
  store.set(KEYS.orders, list);
  return list;
}

export function removeOrder(id) {
  const list = getOrders().filter((o) => o.id !== id);
  store.set(KEYS.orders, list);
  return list;
}

const orders = { getOrders, getOrder, addOrder, setOrderStatus, setOrderOwnerNote, removeOrder, STATUSES };
export default orders;
