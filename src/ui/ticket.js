// src/ui/ticket.js — 收银台 / 我的小票 页面
// 负责：渲染小票行、改数量、删除、备注（自动保存）、合计、清空；与首页共用语言与主题
import { initI18n, setLang, t, getLang } from '../core/i18n.js';
import { initAtmosphere } from '../core/atmosphere.js';
import { initTypeface } from '../core/typeface.js';
import { formatPrice } from '../core/price.js';
import { loadMenu } from '../modules/menu.js';
import {
  ticketLines,
  totalCny,
  setQty,
  setNote,
  removeFromTicket,
  clearTicket,
  ticketCount
} from '../modules/ticket.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const nameIn = (obj, lang) => (obj && (obj[lang] || obj.zh)) || '';

const TRASH =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6.5 7l1 12h9l1-12"/><path d="M10 11v5M14 11v5"/></svg>';

const ui = { menu: null };
const el = {
  lines: $('[data-slot="lines"]'),
  empty: $('[data-slot="empty"]'),
  foot: $('[data-slot="foot"]'),
  total: $('[data-slot="total"]'),
  clear: $('[data-slot="clear"]'),
  error: $('[data-slot="error"]'),
  count: $('[data-slot="ticket-count"]')
};

function updateBadge() {
  if (!el.count) return;
  const n = ticketCount();
  el.count.textContent = n > 99 ? '99+' : String(n);
  el.count.hidden = n === 0;
}

function lineHtml({ item, qty, note }, lang) {
  const name = nameIn(item.name, lang);
  const desc = nameIn(item.desc, lang);
  const alt = (item.imageAlt && (item.imageAlt[lang] || item.imageAlt.zh)) || name;
  return `<li class="ticket-line" data-id="${esc(item.id)}">
      <img class="tl-art" src="${esc(item.image)}" alt="${esc(alt)}" width="96" height="96" loading="lazy" />
      <div class="tl-main">
        <div class="tl-top">
          <h2 class="tl-name">${esc(name)}</h2>
          <span class="tl-price">${esc(formatPrice(item.price * qty, lang))}</span>
        </div>
        <p class="tl-desc">${esc(desc)}</p>
        <div class="tl-row">
          <div class="qty">
            <button class="qty-btn" type="button" data-qty="-1" aria-label="${esc(t('ticket.subOne', null, lang))}">−</button>
            <span class="qty-num" aria-live="polite">${qty}</span>
            <button class="qty-btn" type="button" data-qty="1" aria-label="${esc(t('ticket.addOne', null, lang))}">＋</button>
          </div>
          <button class="tl-remove" type="button" data-remove aria-label="${esc(t('ticket.remove', null, lang))}" title="${esc(
            t('ticket.remove', null, lang)
          )}">${TRASH}</button>
        </div>
        <label class="tl-note">
          <span class="tl-note-label">${esc(t('menu.note', null, lang))}</span>
          <input class="tl-note-input" type="text" data-note maxlength="120" value="${esc(note)}" placeholder="${esc(
            t('menu.notePlaceholder', null, lang)
          )}" />
        </label>
      </div>
    </li>`;
}

function render() {
  if (!ui.menu) return;
  const lang = getLang();
  const lines = ticketLines(ui.menu);
  updateBadge();
  const empty = lines.length === 0;
  el.empty.hidden = !empty;
  el.foot.hidden = empty;
  el.lines.innerHTML = lines.map((l) => lineHtml(l, lang)).join('');
  el.total.textContent = formatPrice(totalCny(ui.menu), lang);
}

function syncLangButtons() {
  const lang = getLang();
  $$('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
}

function bind() {
  $$('[data-set-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.setLang)));

  document.addEventListener('cafe:langchange', () => {
    syncLangButtons();
    render();
  });

  el.lines.addEventListener('click', (e) => {
    const li = e.target.closest('.ticket-line');
    if (!li) return;
    const id = li.dataset.id;
    const qBtn = e.target.closest('[data-qty]');
    if (qBtn) {
      const num = li.querySelector('.qty-num');
      const cur = num ? Number(num.textContent) || 1 : 1;
      setQty(id, cur + Number(qBtn.dataset.qty));
      render();
      return;
    }
    if (e.target.closest('[data-remove]')) {
      removeFromTicket(id);
      render();
    }
  });

  // 备注：边输边存（不重渲染，保留光标）
  el.lines.addEventListener('input', (e) => {
    const input = e.target.closest('[data-note]');
    if (!input) return;
    const li = input.closest('.ticket-line');
    if (li) setNote(li.dataset.id, input.value);
  });

  el.clear.addEventListener('click', () => {
    if (window.confirm(t('mine.clearConfirm'))) {
      clearTicket();
      render();
    }
  });
}

async function init() {
  await initI18n();
  initAtmosphere();
  initTypeface();
  syncLangButtons();
  bind();
  try {
    ui.menu = await loadMenu();
    render();
  } catch (err) {
    if (el.error) {
      el.error.hidden = false;
      el.error.textContent = t('error.moduleFail');
    }
  }
}

init();
