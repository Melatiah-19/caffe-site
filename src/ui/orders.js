// src/ui/orders.js — 我的订单：顾客实时查看制作进度与店主备注
import { initI18n, setLang, t, getLang } from '../core/i18n.js';
import { initAtmosphere } from '../core/atmosphere.js';
import { initTypeface } from '../core/typeface.js';
import { loadMenu } from '../modules/menu.js';
import { formatPrice } from '../core/price.js';
import { getOrders } from '../modules/orders.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const nameIn = (o, lang) => (o && (o[lang] || o.zh)) || '';

const ui = { menu: null };
const el = { list: $('[data-slot="list"]'), empty: $('[data-slot="empty"]') };
const STEPS = ['pending', 'making', 'ready', 'done'];

function fmt(ts, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : lang === 'it' ? 'it-IT' : 'en-US', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

function statusLabel(status, lang) {
  const map = { unpaid: 'orders.statusUnpaid', pending: 'orders.statusPending', making: 'orders.statusMaking', ready: 'orders.statusReady', done: 'orders.statusDone' };
  return t(map[status] || 'orders.statusPending', null, lang);
}

function orderHtml(o, lang) {
  const items = (o.items || [])
    .map((it) => {
      const item = ui.menu && ui.menu.items ? ui.menu.items.find((x) => x.id === it.id) : null;
      const nm = item ? nameIn(item.name, lang) : it.id;
      return `<li><span>${esc(nm)} ×${it.qty}${it.note ? `（${esc(it.note)}）` : ''}</span><span>${esc(formatPrice(it.price * it.qty, lang))}</span></li>`;
    })
    .join('');
  const idx = STEPS.indexOf(o.status);
  const steps = STEPS.map((s, i) => {
    const cls = idx >= 0 && i < idx ? 'is-done' : i === idx ? 'is-current' : '';
    return `<li class="order-step ${cls}"><span class="order-step-dot" aria-hidden="true"></span>${esc(statusLabel(s, lang))}</li>`;
  }).join('');
  const unpaidBar =
    o.status === 'unpaid'
      ? `<div class="order-paybar"><span class="order-badge is-unpaid">${esc(statusLabel('unpaid', lang))}</span><a class="btn btn-primary btn-small" href="pay.html?id=${encodeURIComponent(o.id)}">${esc(t('orders.goPay', null, lang))}</a></div>`
      : `<ol class="order-steps">${steps}</ol>`;
  const note = o.ownerNote
    ? `<p class="order-ownernote"><strong>${esc(t('orders.ownerNote', null, lang))}</strong>${esc(o.ownerNote)}</p>`
    : '';
  return `<article class="order-card" id="${esc(o.id)}" data-status="${esc(o.status)}">
    <header class="order-card-head">
      <span class="order-no">${esc(o.no)}</span>
      <span class="order-status" data-status="${esc(o.status)}">${esc(statusLabel(o.status, lang))}</span>
    </header>
    <p class="order-meta">${esc(t('orders.placedAt', { time: fmt(o.createdAt, lang) }, lang))}</p>
    <ul class="done-lines order-lines">${items}</ul>
    ${unpaidBar}
    ${note}
    <footer class="order-card-foot"><span>${esc(t('orders.itemsLine', { n: (o.items || []).reduce((n, x) => n + x.qty, 0) }, lang))}</span><strong>${esc(formatPrice(o.totalCny, lang))}</strong></footer>
  </article>`;
}

function render() {
  if (!ui.menu) return;
  const lang = getLang();
  const list = getOrders().slice().reverse();
  el.empty.hidden = list.length > 0;
  el.list.innerHTML = list.map((o) => orderHtml(o, lang)).join('');
}

function bind() {
  $$('[data-set-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.setLang)));
  document.addEventListener('cafe:langchange', () => {
    $$('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === getLang())));
    render();
  });
  // 实时：另一标签页改了订单 → 立刻重绘；同时每 2 秒兜底轮询
  window.addEventListener('storage', (e) => {
    if (e.key === 'cafe.v1.orders' || e.key === null) render();
  });
  setInterval(() => {
    if (!document.hidden) render();
  }, 2000);
}

async function init() {
  await initI18n();
  initAtmosphere();
  initTypeface();
  $$('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === getLang())));
  bind();
  try {
    ui.menu = await loadMenu();
  } catch {
    ui.menu = { items: [] };
  }
  render();
}
init();
