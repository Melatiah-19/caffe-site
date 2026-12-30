// src/ui/pay.js — 支付页（纯本地模拟）
import { initI18n, setLang, t, getLang } from '../core/i18n.js';
import { initAtmosphere } from '../core/atmosphere.js';
import { initTypeface } from '../core/typeface.js';
import { loadMenu } from '../modules/menu.js';
import { formatPrice } from '../core/price.js';
import { getOrder, setOrderStatus } from '../modules/orders.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const nameIn = (o, lang) => (o && (o[lang] || o.zh)) || '';

const orderId = new URLSearchParams(location.search).get('id');
const ui = { menu: null, paying: false };
const el = {
  pay: $('[data-slot="pay"]'),
  missing: $('[data-slot="missing"]'),
  paid: $('[data-slot="paid"]'),
  meta: $('[data-slot="pay-meta"]'),
  lines: $('[data-slot="pay-lines"]'),
  total: $('[data-slot="pay-total"]'),
  btn: $('[data-slot="pay-btn"]')
};

function fmt(ts, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : lang === 'it' ? 'it-IT' : 'en-US', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

function render() {
  if (!ui.menu) return;
  const lang = getLang();
  const order = orderId ? getOrder(orderId) : null;
  if (!order) {
    el.pay.hidden = true;
    el.paid.hidden = true;
    el.missing.hidden = false;
    return;
  }
  if (order.status !== 'unpaid') {
    el.pay.hidden = true;
    el.missing.hidden = true;
    el.paid.hidden = false;
    el.paid.innerHTML = `<div class="done-mark" aria-hidden="true">✓</div>
      <h2 class="done-title">${esc(t(order.status === 'done' ? 'orders.statusDone' : 'pay.success', null, lang))}</h2>
      <p class="done-note">${esc(t('pay.alreadyPaid', null, lang))}</p>
      <div class="done-foot">
        <a class="btn btn-primary btn-small" href="orders.html">${esc(t('pay.viewProgress', null, lang))}</a>
        <a class="btn btn-ghost btn-small" href="index.html">${esc(t('pay.backHome', null, lang))}</a>
      </div>`;
    return;
  }
  el.missing.hidden = true;
  el.paid.hidden = true;
  el.pay.hidden = false;
  el.meta.textContent = `${t('pay.orderNo', { no: order.no }, lang)} · ${t('orders.placedAt', { time: fmt(order.createdAt, lang) }, lang)}`;
  el.lines.innerHTML = (order.items || [])
    .map((it) => {
      const item = ui.menu.items.find((x) => x.id === it.id);
      const nm = item ? nameIn(item.name, lang) : it.id;
      return `<li><span>${esc(nm)} ×${it.qty}${it.note ? `（${esc(it.note)}）` : ''}</span><span>${esc(formatPrice(it.price * it.qty, lang))}</span></li>`;
    })
    .join('');
  el.total.textContent = formatPrice(order.totalCny, lang);
  if (el.btn) {
    el.btn.disabled = ui.paying;
    el.btn.textContent = ui.paying ? t('pay.paying', null, lang) : t('pay.pay', { amount: formatPrice(order.totalCny, lang) }, lang);
  }
}

function bind() {
  $$('[data-set-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.setLang)));
  document.addEventListener('cafe:langchange', () => {
    $$('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === getLang())));
    render();
  });
  if (el.btn) {
    el.btn.addEventListener('click', () => {
      if (ui.paying) return;
      const order = orderId ? getOrder(orderId) : null;
      if (!order || order.status !== 'unpaid') return;
      const picked = document.querySelector('input[name="pay-method"]:checked');
      const method = picked ? picked.value : 'wechat';
      ui.paying = true;
      render();
      setTimeout(() => {
        setOrderStatus(order.id, 'pending', { payMethod: method });
        ui.paying = false;
        render();
      }, 650);
    });
  }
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
    /* 菜单读不到时用 id 显示 */
    ui.menu = { items: [] };
  }
  render();
}
init();
