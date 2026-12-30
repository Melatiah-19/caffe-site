// src/ui/manage.js — 店主管理台（独立页面）
// 商品增删改 / 座位实时切换 / 到店人数 / 活动增删；数据存在 localStorage，首页会同步。

import clock from '../core/clock.js';
import store, { KEYS } from '../core/store.js';
import { initI18n, setLang, t, getLang, apply as applyI18n, hasDict } from '../core/i18n.js';
import { loadMenu } from '../modules/menu.js';
import { loadEvents } from '../modules/content.js';
import { seats, peopleCount } from '../modules/now.js';
import { itemState, stateLabelKey } from '../core/rules.js';
import { formatPrice } from '../core/price.js';
import { getBookings, removeBooking, todayISO } from '../modules/booking.js';
import { getOrders, setOrderStatus, setOrderOwnerNote, removeOrder } from '../modules/orders.js';
import * as atmo from '../core/atmosphere.js';
import {
  currentRole,
  roleExpiresAt,
  loginOwner,
  ownerMenuData,
  saveOwnerMenuData,
  effectiveMenu,
  ownerEventsData,
  saveOwnerEventsData,
  effectiveEvents,
  ownerSeatMap,
  saveOwnerSeatMap
} from '../modules/owner.js';
import roles from '../../config/roles.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) =>
  String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const nameIn = (obj, lang) => (typeof obj === 'string' ? obj : (obj && (obj[lang] || obj.zh)) || '');

const el = {
  gate: $('[data-slot="gate"]'),
  gateForm: $('[data-slot="gate-form"]'),
  gateInput: $('[data-slot="gate-input"]'),
  gateError: $('[data-slot="gate-error"]'),
  app: $('[data-slot="app"]'),
  tabs: $('[data-slot="tabs"]'),

  menuForm: $('[data-slot="menu-form"]'),
  menuFormTitle: $('[data-slot="menu-form-title"]'),
  menuCancel: $('[data-slot="menu-cancel"]'),
  menuClear: $('[data-slot="menu-clear"]'),
  menuList: $('[data-slot="menu-list"]'),
  menuReset: $('[data-slot="menu-reset"]'),

  seatGrid: $('[data-slot="seat-grid"]'),
  seatsFree: $('[data-slot="seats-free"]'),
  seatsTaken: $('[data-slot="seats-taken"]'),
  seatsReset: $('[data-slot="seats-reset"]'),
  people: $('[data-slot="manage-people"]'),

  eventForm: $('[data-slot="event-form"]'),
  eventList: $('[data-slot="event-list"]'),
  eventsReset: $('[data-slot="events-reset"]'),

  dataStats: $('[data-slot="data-stats"]'),
  dataOwner: $('[data-slot="data-owner"]'),
  dataGuest: $('[data-slot="data-guest"]'),
  dataRefresh: $('[data-slot="data-refresh"]'),
  exportAll: $('[data-slot="export-all"]'),
  exportMenu: $('[data-slot="export-menu"]'),
  exportCsv: $('[data-slot="export-csv"]'),
  exportMenuCsv: $('[data-slot="export-menu-csv"]'),
  exportMenuHtml: $('[data-slot="export-menu-html"]'),
  filterRange: $('[data-slot="filter-range"]'),
  filterFrom: $('[data-slot="filter-from"]'),
  filterTo: $('[data-slot="filter-to"]'),
  filterKeyword: $('[data-slot="filter-keyword"]'),
  filterClear: $('[data-slot="filter-clear"]'),
  filterSummary: $('[data-slot="filter-summary"]'),
  importFile: $('[data-slot="import-file"]'),
  bookingAdmin: $('[data-slot="booking-admin"]'),
  dataTicket: $('[data-slot="data-ticket"]'),
  dataBookings: $('[data-slot="data-bookings"]'),
  dataMenu: $('[data-slot="data-menu"]'),
  dataOrders: $('[data-slot="data-orders"]'),
  ordersAdmin: $('[data-slot="orders-admin"]'),

  themeForm: $('[data-slot="theme-form"]'),
  themesList: $('[data-slot="themes-list"]'),
  themesNow: $('[data-slot="themes-now"]'),
  themesReset: $('[data-slot="themes-reset"]'),
  timeNow: $('[data-slot="time-now"]'),

  toast: $('[data-slot="toast"]')
};

let baseMenu = null;
let baseEvents = null;
let menuEditingId = null;
let menuEditingAdded = false;

/* ---------- 小工具 ---------- */
let toastTimer = null;
function toast(msg) {
  if (!el.toast) return;
  el.toast.textContent = msg;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 1600);
}

function field(form, name) {
  return form ? form.querySelector(`[data-field="${name}"]`) : null;
}

function val(form, name) {
  const f = field(form, name);
  return f ? String(f.value || '').trim() : '';
}

function tri(form, keyZh, keyEn, keyIt) {
  const zh = val(form, keyZh);
  const en = val(form, keyEn) || zh;
  const it = val(form, keyIt) || zh;
  if (!zh && !en && !it) return null;
  return { zh: zh || en || it, en, it };
}

function updateControlsText() {
  const lang = getLang();
  if (el.menuFormTitle) {
    el.menuFormTitle.textContent = t(menuEditingId ? 'manage.editItem' : 'manage.addItem', null, lang);
  }
  const tabs = el.tabs ? $$('.manage-tab', el.tabs) : [];
  tabs.forEach((a) => {
    const on = a.getAttribute('href') === `#${activePanel()}`;
    a.classList.toggle('is-active', on);
  });
  if (el.menuCancel) el.menuCancel.hidden = !menuEditingId;
}

function syncLangButtons() {
  const cur = getLang();
  $$('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === cur)));
}

/* ---------- 登录闸门 ---------- */
function showGate() {
  if (el.gate) el.gate.hidden = false;
  if (el.app) el.app.hidden = true;
}

async function showApp() {
  if (el.gate) el.gate.hidden = true;
  if (el.app) el.app.hidden = false;
  await boot();
  focusHash();
}

/* ---------- 商品 ---------- */
function renderMenuList() {
  if (!el.menuList || !baseMenu) return;
  const lang = getLang();
  const menu = effectiveMenu(baseMenu);
  const ov = ownerMenuData();
  const cats = {};
  (menu.categories || []).forEach((c) => {
    cats[c.id] = nameIn(c.name, lang);
  });
  el.menuList.innerHTML = menu.items
    .map((it) => {
      const added = (ov.added || []).some((a) => a.id === it.id);
      const edited = !!ov.edits[it.id];
      const quota = it.quota == null ? '—' : it.quota;
      return `<li class="manage-row" data-id="${esc(it.id)}">
        <div class="manage-row-main">
          <p class="manage-row-title">
            <span class="manage-row-name">${esc(nameIn(it.name, lang))}</span>
            <span class="manage-tag">${esc(cats[it.category] || it.category || '')}</span>
            ${added ? `<span class="manage-tag is-new">${esc(t('event.new', null, lang))}</span>` : ''}
            ${edited ? `<span class="manage-tag is-edited">✎</span>` : ''}
          </p>
          <p class="manage-row-meta">¥${esc(it.price)} · ${esc(t('manage.fieldQuota', null, lang).split('（')[0])} ${esc(quota)}</p>
        </div>
        <div class="manage-row-actions">
          <button class="btn btn-ghost btn-small" type="button" data-menu-edit="${esc(it.id)}">${esc(t('manage.editItem', null, lang))}</button>
          <button class="btn btn-ghost btn-small manage-del" type="button" data-menu-del="${esc(it.id)}">${esc(t('manage.delete', null, lang))}</button>
        </div>
      </li>`;
    })
    .join('');
  // 填充分类下拉
  const sel = field(el.menuForm, 'category');
  if (sel) {
    const cur = sel.value;
    sel.innerHTML = (menu.categories || [])
      .map((c) => `<option value="${esc(c.id)}">${esc(nameIn(c.name, lang))}</option>`)
      .join('');
    if (cur && menu.categories.some((c) => c.id === cur)) sel.value = cur;
  }
}

function fillMenuForm(item) {
  const f = el.menuForm;
  if (!f || !item) return;
  const n = item.name || {};
  const d = item.desc || {};
  const set = (name, v) => {
    const inp = field(f, name);
    if (inp) inp.value = v == null ? '' : v;
  };
  set('nzh', n.zh || '');
  set('nen', n.en || '');
  set('nit', n.it || '');
  set('dzh', d.zh || '');
  set('den', d.en || '');
  set('dit', d.it || '');
  set('price', item.price ?? '');
  set('quota', item.quota == null ? '' : item.quota);
  set('image', item.image || '');
  const cat = field(f, 'category');
  if (cat) cat.value = item.category || cat.value;
}

function resetMenuForm() {
  menuEditingId = null;
  menuEditingAdded = false;
  const f = el.menuForm;
  if (f) {
    ['nzh', 'nen', 'nit', 'dzh', 'den', 'dit', 'price', 'quota', 'image'].forEach((k) => {
      const inp = field(f, k);
      if (inp) inp.value = '';
    });
  }
  updateControlsText();
}

async function saveMenuForm() {
  const f = el.menuForm;
  if (!f) return;
  const name = tri(f, 'nzh', 'nen', 'nit');
  if (!name) {
    const inp = field(f, 'nzh');
    if (inp) inp.focus();
    return;
  }
  const desc = tri(f, 'dzh', 'den', 'dit') || { zh: '', en: '', it: '' };
  const priceRaw = Number(val(f, 'price'));
  const price = Number.isFinite(priceRaw) && priceRaw > 0 ? Math.round(priceRaw) : 0;
  if (!price) {
    const inp = field(f, 'price');
    if (inp) inp.focus();
    return;
  }
  const quotaRaw = val(f, 'quota');
  const quota = quotaRaw === '' ? null : Number(quotaRaw);
  const cat = val(f, 'category') || 'caffe';
  const image = val(f, 'image') || 'assets/images/menu/espresso.webp';

  const data = ownerMenuData();

  if (menuEditingId) {
    if (menuEditingAdded) {
      const idx = data.added.findIndex((a) => a.id === menuEditingId);
      if (idx >= 0) {
        const cur = data.added[idx];
        data.added[idx] = { ...cur, name, desc, price, quota: quota == null ? null : Math.max(0, Math.round(quota)), category: cat, image };
      }
    } else {
      data.edits[menuEditingId] = { name, desc, price, quota: quota == null ? null : Math.max(0, Math.round(quota)), image };
    }
  } else {
    const maxNo = effectiveMenu(baseMenu).items.reduce((m, it) => Math.max(m, Number(it.no) || 0), 0);
    const item = {
      id: `custom-${Date.now()}`,
      no: maxNo + 1,
      category: cat,
      name,
      price,
      desc,
      tags: [],
      window: null,
      quota: quota == null ? null : Math.max(0, Math.round(quota)),
      scale: {},
      pairing: null,
      image,
      imageAlt: { zh: name.zh, en: name.en, it: name.it }
    };
    data.added.push(item);
  }
  saveOwnerMenuData(data);
  resetMenuForm();
  renderMenuList();
  toast(t('manage.saveOk'));
}

async function deleteMenuItem(id) {
  const data = ownerMenuData();
  const idx = data.added.findIndex((a) => a.id === id);
  if (idx >= 0) {
    data.added.splice(idx, 1);
  } else {
    if (!data.removed.includes(id)) data.removed.push(id);
    delete data.edits[id];
  }
  delete data.edits[id];
  saveOwnerMenuData(data);
  if (menuEditingId === id) resetMenuForm();
  renderMenuList();
  toast(t('manage.saveOk'));
}

function editMenuItem(id) {
  const menu = effectiveMenu(baseMenu);
  const item = (menu.items || []).find((it) => it.id === id);
  if (!item) return;
  menuEditingId = id;
  menuEditingAdded = ownerMenuData().added.some((a) => a.id === id);
  fillMenuForm(item);
  updateControlsText();
  const f = el.menuForm;
  if (f && typeof f.scrollIntoView === 'function') f.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const inp = field(f, 'nzh');
  if (inp) setTimeout(() => inp.focus(), 150);
}

/* ---------- 座位与人数 ---------- */
function renderSeatGrid() {
  if (!el.seatGrid) return;
  const lang = getLang();
  const list = seats(clock.now());
  el.seatGrid.innerHTML = list
    .map((s) => {
      const free = s.code === 'free';
      const stateKey = free ? 'manage.seatFree' : 'manage.seatTaken';
      const act = free ? 'taken' : 'free';
      const label = free ? t('manage.setTaken', null, lang) : t('manage.setFree', null, lang);
      return `<button class="manage-seat" type="button" data-seat-toggle="${esc(s.id)}" data-state="${esc(s.code)}">
        <span class="manage-seat-no">${String(s.no).padStart(2, '0')}</span>
        <span class="manage-seat-state">${esc(t(stateKey, null, lang))}</span>
        <span class="manage-seat-act">${esc(label)}</span>
        <span class="manage-seat-raw" hidden>${esc(s.code)}</span>
      </button>`;
    })
    .join('');
}

function renderPeople() {
  if (!el.people) return;
  const n = peopleCount(clock.now());
  el.people.innerHTML = `<button class="people-btn" type="button" data-people-step="-1" aria-label="−">−</button>
    <strong class="people-val">${n}</strong>
    <button class="people-btn" type="button" data-people-step="1" aria-label="＋">＋</button>`;
}

/* ---------- 活动 ---------- */
function renderEventsList() {
  if (!el.eventList || !baseEvents) return;
  const lang = getLang();
  const data = effectiveEvents(baseEvents);
  const ov = ownerEventsData();
  const list = data.events || [];
  el.eventList.innerHTML = list
    .map((ev) => {
      const added = (ov.added || []).some((a) => a.id === ev.id);
      const title = nameIn(ev.title, lang);
      const desc = nameIn(ev.desc, lang);
      const when = nameIn(ev.when && ev.when.text, lang);
      return `<li class="manage-row" data-id="${esc(ev.id)}">
        <div class="manage-row-main">
          <p class="manage-row-title">
            <span class="manage-row-name">${esc(title)}</span>
            ${ev.isNew ? `<span class="manage-tag is-new">${esc(t('event.new', null, lang))}</span>` : ''}
            ${added ? `<span class="manage-tag is-new">+</span>` : ''}
          </p>
          <p class="manage-row-meta">${esc(when)}</p>
          <p class="manage-row-meta">${esc(desc)}</p>
        </div>
        <div class="manage-row-actions">
          <button class="btn btn-ghost btn-small manage-del" type="button" data-event-del="${esc(ev.id)}">${esc(t('manage.delete', null, lang))}</button>
        </div>
      </li>`;
    })
    .join('');
}

function saveEventForm() {
  const f = el.eventForm;
  if (!f) return;
  const title = tri(f, 'tzh', 'ten', 'tit');
  if (!title) {
    const inp = field(f, 'tzh');
    if (inp) inp.focus();
    return;
  }
  const when = tri(f, 'wzh', 'wen', 'wit') || { zh: '', en: '', it: '' };
  const desc = tri(f, 'ezh', 'een', 'eit') || { zh: '', en: '', it: '' };
  const isNewEl = field(f, 'isNew');
  const ev = {
    id: `custom-${Date.now()}`,
    title,
    desc,
    when: { days: [], from: null, to: null, text: when },
    isNew: !!(isNewEl && isNewEl.checked),
    signup: null
  };
  const data = ownerEventsData();
  data.added.push(ev);
  saveOwnerEventsData(data);
  ['tzh', 'ten', 'tit', 'wzh', 'wen', 'wit', 'ezh', 'een', 'eit'].forEach((k) => {
    const inp = field(f, k);
    if (inp) inp.value = '';
  });
  if (isNewEl) isNewEl.checked = false;
  renderEventsList();
  toast(t('manage.saveOk'));
}

function deleteEvent(id) {
  const data = ownerEventsData();
  const idx = data.added.findIndex((a) => a.id === id);
  if (idx >= 0) data.added.splice(idx, 1);
  else if (!data.removed.includes(id)) data.removed.push(id);
  saveOwnerEventsData(data);
  renderEventsList();
  toast(t('manage.saveOk'));
}

/* ---------- 标签页与滚动定位 ---------- */
function activePanel() {
  const hash = (location.hash || '#menu').replace('#', '');
  return ['menu', 'seats', 'events', 'orders', 'data', 'themes'].includes(hash) ? hash : 'menu';
}

function focusHash() {
  const id = activePanel();
  const panel = document.getElementById(id);
  if (panel && typeof panel.scrollIntoView === 'function') {
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  updateControlsText();
}

/* ---------- 语言 ---------- */
function bindLang() {
  $$('[data-set-lang]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const lang = btn.dataset.setLang;
      if (!hasDict(lang)) {
        /* 由 setLang 加载词典 */
      }
      await setLang(lang);
      syncLangButtons();
      applyI18n(document);
      renderAll();
    })
  );
}

/* ---------- 通用：表格 / CSV ---------- */
function escText(v) {
  return String(v == null ? '' : v);
}

/* ---------- 数据筛选（时间范围 + 关键词） ---------- */
const dataFilter = { range: 'all', from: '', to: '', keyword: '' };

function isoShift(days) {
  const base = clock.now();
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return todayISO(d);
}

function filterBounds() {
  if (dataFilter.range === 'today') {
    const td = todayISO(clock.now());
    return { from: td, to: td };
  }
  if (dataFilter.range === '7') return { from: isoShift(-6), to: todayISO(clock.now()) };
  if (dataFilter.range === '30') return { from: isoShift(-29), to: todayISO(clock.now()) };
  if (dataFilter.range === 'custom') return { from: dataFilter.from || '', to: dataFilter.to || '' };
  return null;
}

function inDateRange(iso) {
  const b = filterBounds();
  if (!b) return true;
  if (!iso) return false;
  if (b.from && iso < b.from) return false;
  if (b.to && iso > b.to) return false;
  return true;
}

function inTsRange(ts) {
  if (!ts) return false;
  return inDateRange(todayISO(new Date(ts)));
}

function kwMatch(...parts) {
  const kw = dataFilter.keyword.trim().toLowerCase();
  if (!kw) return true;
  return parts
    .map((x) => String(x == null ? '' : x))
    .join(' ')
    .toLowerCase()
    .includes(kw);
}

function filterActive() {
  return dataFilter.range !== 'all' || !!dataFilter.keyword.trim();
}

function filterParts() {
  const parts = [];
  const b = filterBounds();
  if (b) {
    if (b.from && b.to) parts.push(b.from === b.to ? b.from : `${b.from} ~ ${b.to}`);
    else if (b.from) parts.push(`≥ ${b.from}`);
    else if (b.to) parts.push(`≤ ${b.to}`);
  }
  const kw = dataFilter.keyword.trim();
  if (kw) parts.push(`“${kw}”`);
  return parts;
}

function tableHtml(headers, rows, aligns = []) {
  if (!rows.length) return `<p class="manage-hint">${esc(t('manage.none'))}</p>`;
  const cls = (i) => (aligns[i] === 'num' ? ' class="is-num"' : '');
  const head = headers.map((h, i) => `<th${cls(i)}>${esc(h)}</th>`).join('');
  const body = rows
    .map((r) => `<tr>${r.map((c, i) => `<td${cls(i)}>${c && c.html ? c.html : esc(escText(c))}</td>`).join('')}</tr>`)
    .join('');
  return `<table class="data-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><p class="data-count">${esc(
    t('manage.tableRows', { n: rows.length })
  )}</p>`;
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvText(rows) {
  return `\ufeff${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

function downloadFile(name, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function fmtTime(ts, lang) {
  if (!ts) return t('manage.none', null, lang);
  try {
    return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : lang === 'it' ? 'it-IT' : 'en-US', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

function seatNo(seatId) {
  return String(Number(String(seatId).replace('s', '')) || 0).padStart(2, '0');
}

/* ---------- 数据源：页面表格与 CSV 共用 ---------- */
function statEntries(lang) {
  const visits = store.get(KEYS.visits, null) || {};
  const favs = store.get(KEYS.favorites, []) || [];
  const rawTicket = store.get(KEYS.ticket, null);
  const ticketItems = Array.isArray(rawTicket) ? rawTicket : Array.isArray(rawTicket && rawTicket.items) ? rawTicket.items : [];
  const log = store.get(KEYS.events, []) || [];
  const ticketQty = ticketItems.reduce((n, it) => n + (Number(it && it.qty) || 0), 0);
  let bytes = 0;
  try {
    store.keys().forEach((k) => {
      bytes += (localStorage.getItem(store.PREFIX + k) || '').length;
    });
  } catch {
    /* ignore */
  }
  const storageTxt = bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
  const end = roleExpiresAt();
  const roleTxt = currentRole() === 'owner' ? t('manage.roleSigned', { time: end ? clock.formatHM(end) : '—' }, lang) : t('manage.roleGuest', null, lang);
  return {
    visits,
    favs,
    ticketItems,
    log,
    stats: [
      [t('manage.statVisits', null, lang), String(visits.count || 0)],
      [t('manage.statFirst', null, lang), fmtTime(visits.firstAt, lang)],
      [t('manage.statLast', null, lang), fmtTime(visits.lastAt, lang)],
      [t('manage.statFavs', null, lang), t('manage.itemsUnit', { n: favs.length }, lang)],
      [t('manage.statTicket', null, lang), t('manage.itemsUnit', { n: ticketQty }, lang)],
      [t('manage.statLog', null, lang), t('manage.itemsUnit', { n: log.length }, lang)],
      [t('manage.statStorage', null, lang), storageTxt],
      [t('manage.statLang', null, lang), String(store.get(KEYS.lang, getLang()) || getLang()).toUpperCase()],
      [t('manage.statRole', null, lang), roleTxt]
    ]
  };
}

function ownerEntries(lang) {
  const stock = store.get('ownerStock', null);
  const stockN = stock && stock.day === clock.dateKey() && stock.map ? Object.keys(stock.map).length : 0;
  const qOv = store.get('ownerQueue', null);
  const qTxt = qOv && qOv.day === clock.dateKey() ? `${qOv.done || 0} / ${qOv.step == null ? '—' : qOv.step}` : t('manage.none', null, lang);
  const pOv = store.get('ownerPeople', null);
  const pTxt = pOv && pOv.day === clock.dateKey() ? String(pOv.count) : `${peopleCount(clock.now())} (auto)`;
  const seatN = Object.keys(ownerSeatMap()).length;
  const menuOv = ownerMenuData();
  const evOv = ownerEventsData();
  const menuTxt = `${menuOv.edits ? Object.keys(menuOv.edits).length : 0} / ${menuOv.removed ? menuOv.removed.length : 0} / ${menuOv.added ? menuOv.added.length : 0}`;
  const evTxt = `${evOv.removed ? evOv.removed.length : 0} / ${evOv.added ? evOv.added.length : 0}`;
  return [
    [t('manage.ownerStockLabel', null, lang), t('manage.itemsUnit', { n: stockN }, lang)],
    [t('manage.ownerQueueLabel', null, lang), qTxt],
    [t('manage.ownerPeopleLabel', null, lang), pTxt],
    [t('manage.ownerSeatsLabel', null, lang), t('manage.itemsUnit', { n: seatN }, lang)],
    [t('manage.ownerMenuLabel', null, lang), menuTxt],
    [t('manage.ownerEventsLabel', null, lang), evTxt]
  ].filter(([a, b]) => kwMatch(a, b));
}

function guestEntries(lang) {
  const { favs, ticketItems, log } = statEntries(lang);
  const menu = baseMenu ? effectiveMenu(baseMenu) : { items: [] };
  const itemName = (id) => {
    const it = (menu.items || []).find((x) => x.id === id);
    return it ? nameIn(it.name, lang) : id;
  };
  const seen = store.get(KEYS.eventsSeen, []) || [];
  const notes = store.get(KEYS.notes, {}) || {};
  const lastSeen = store.get(KEYS.lastSeen, null);
  const ticketTxt = ticketItems.length ? ticketItems.map((it) => `${itemName(it.id)} ×${it.qty}`).join('、') : t('manage.ticketEmpty', null, lang);
  const favTxt = favs.length ? favs.map((id) => itemName(id)).join('、') : t('manage.none', null, lang);
  const lastTxt = lastSeen ? `${lastSeen.category || '—'}${lastSeen.itemId ? ' · ' + itemName(lastSeen.itemId) : ''} · ${fmtTime(lastSeen.at, lang)}` : t('manage.none', null, lang);
  const noteEntries = Object.entries(notes).filter(([, v]) => String(v || '').trim());
  const notesTxt = noteEntries.length ? noteEntries.map(([id, v]) => `${itemName(id)}：${v}`).join('；') : t('manage.none', null, lang);
  const flog = log.filter(
    (e) =>
      inTsRange(e.at) &&
      kwMatch(e.type, typeof e.detail === 'string' ? e.detail : JSON.stringify(e.detail || ''), fmtTime(e.at, lang))
  );
  const logTxt = flog.length
    ? flog
        .slice(-8)
        .reverse()
        .map((e) => `${e.type}${e.detail ? ' · ' + (typeof e.detail === 'string' ? e.detail : JSON.stringify(e.detail)) : ''} · ${fmtTime(e.at, lang)}`)
        .join(' | ')
    : t('manage.none', null, lang);
  return [
    [t('manage.guestTicket', null, lang), ticketTxt],
    [t('manage.guestFavs', null, lang), favTxt],
    [t('manage.guestLast', null, lang), lastTxt],
    [t('manage.guestNotes', null, lang), notesTxt],
    [t('manage.guestLog', null, lang), logTxt],
    [t('manage.eventsTitle', null, lang), t('manage.itemsUnit', { n: seen.length }, lang)]
  ].filter(([a, b]) => kwMatch(a, b));
}

function ticketRows(lang) {
  const menu = baseMenu ? effectiveMenu(baseMenu) : { items: [] };
  const { ticketItems } = statEntries(lang);
  return ticketItems
    .map((it) => {
      const item = (menu.items || []).find((x) => x.id === it.id);
      return [item ? nameIn(item.name, lang) : it.id, String(it.qty || 0), it.note || ''];
    })
    .filter((r) => kwMatch(r[0], r[1], r[2]));
}

function menuRows(lang) {
  const menu = baseMenu ? effectiveMenu(baseMenu) : { items: [], categories: [] };
  const cats = [...((menu.categories) || [])];
  const catName = (id) => {
    const c = cats.find((x) => x.id === id);
    return c ? nameIn(c.name, lang) : id;
  };
  const now = clock.now();
  return (menu.items || [])
    .filter((it) => !it.hidden)
    .sort((a, b) => (a.no ?? 0) - (b.no ?? 0))
    .map((it) => {
      const st = itemState(it, now);
      return [
        String(it.no ?? ''),
        catName(it.category),
        nameIn(it.name, lang),
        String(it.price),
        it.quota == null ? t('manage.quotaUnlimited', null, lang) : String(it.quota),
        t(stateLabelKey(st.code), null, lang)
      ];
    })
    .filter((r) => kwMatch(r[0], r[1], r[2], r[3], r[4], r[5]));
}

function bookingRows(lang) {
  return getBookings()
    .map((b) => [seatNo(b.seatId), b.date, `${b.from}–${b.to}`, b.name || '—'])
    .filter((r) => inDateRange(r[1]) && kwMatch(r[0], r[1], r[2], r[3]));
}

/* ---------- 订单（收银台提交） ---------- */
function orderItemsText(order, lang) {
  const menu = baseMenu ? effectiveMenu(baseMenu) : { items: [] };
  return (order.items || [])
    .map((it) => {
      const item = (menu.items || []).find((x) => x.id === it.id);
      const nm = item ? nameIn(item.name, lang) : it.id;
      return `${nm} ×${it.qty}${it.note ? ` (${it.note})` : ''}`;
    })
    .join('、');
}

function orderStatusText(status, lang) {
  const map = {
    unpaid: 'manage.orderUnpaid',
    pending: 'manage.orderPending',
    making: 'manage.orderMaking',
    ready: 'manage.orderReady',
    done: 'manage.orderDone'
  };
  return t(map[status] || 'manage.orderPending', null, lang);
}

function ordersRows(lang) {
  return getOrders()
    .slice()
    .reverse()
    .map((o) => [
      o.no,
      fmtTime(o.createdAt, lang),
      orderItemsText(o, lang),
      formatPrice(o.totalCny, lang),
      orderStatusText(o.status, lang)
    ])
    .filter((r) => inTsRange(parseOrderTs(r[0])) && kwMatch(r[0], r[1], r[2], r[3], r[4]));
}

function parseOrderTs(no) {
  const o = getOrders().find((x) => x.no === no);
  return o ? o.createdAt : null;
}

function renderOrdersAdmin() {
  if (!el.ordersAdmin) return;
  const lang = getLang();
  const all = getOrders().slice().reverse();
  const todo = all.filter((o) => ['pending', 'making', 'ready'].includes(o.status));
  const rest = all.filter((o) => !['pending', 'making', 'ready'].includes(o.status));
  const menu = baseMenu ? effectiveMenu(baseMenu) : { items: [] };
  const nextOf = (st) => (st === 'pending' ? { next: 'making', key: 'manage.orderStart' } : st === 'making' ? { next: 'ready', key: 'manage.orderReadyBtn' } : st === 'ready' ? { next: 'done', key: 'manage.orderFinish' } : null);

  let html = `<h2 class="manage-subtitle">${esc(t('manage.orderTodoTitle', null, lang))}</h2>`;
  if (!todo.length) {
    html += `<p class="manage-hint">${esc(t('manage.orderTodoNone', null, lang))}</p>`;
  } else {
    html += `<div class="todo-list">`;
    todo.forEach((o) => {
      const act = nextOf(o.status);
      const items = (o.items || [])
        .map((it) => {
          const item = (menu.items || []).find((x) => x.id === it.id);
          const nm = item ? nameIn(item.name, lang) : it.id;
          return `<li>${esc(nm)} ×${it.qty}${it.note ? `（${esc(it.note)}）` : ''}</li>`;
        })
        .join('');
      const qty = (o.items || []).reduce((n, x) => n + x.qty, 0);
      html += `<article class="todo-card" data-status="${esc(o.status)}" data-order-id="${esc(o.id)}">
        <header class="todo-head">
          <strong class="order-no">${esc(o.no)}</strong>
          <span class="order-status" data-status="${esc(o.status)}">${esc(orderStatusText(o.status, lang))}</span>
        </header>
        <p class="order-meta">${esc(fmtTime(o.createdAt, lang))}</p>
        <ul class="todo-items">${items}</ul>
        <div class="todo-foot"><span>${esc(t('orders.itemsLine', { n: qty }, lang))}</span><strong>${esc(formatPrice(o.totalCny, lang))}</strong></div>
        <div class="todo-note">
          <label class="admin-label" for="onote-${esc(o.id)}">${esc(t('manage.orderNoteLabel', null, lang))}</label>
          <textarea id="onote-${esc(o.id)}" data-order-note="${esc(o.id)}" maxlength="200">${esc(o.ownerNote || '')}</textarea>
        </div>
        <div class="todo-actions">
          ${act ? `<button class="btn btn-primary btn-small" type="button" data-order-next="${act.next}" data-order-id="${esc(o.id)}">${esc(t(act.key, null, lang))}</button>` : ''}
          <button class="btn btn-ghost btn-small" type="button" data-order-note-save="${esc(o.id)}">${esc(t('manage.saveNote', null, lang))}</button>
          <button class="btn btn-ghost btn-small" type="button" data-order-del="${esc(o.id)}">${esc(t('manage.delete', null, lang))}</button>
        </div>
      </article>`;
    });
    html += `</div>`;
  }

  html += `<h2 class="manage-subtitle" style="margin-top:18px">${esc(t('manage.orderAllTitle', null, lang))}</h2>`;
  if (!rest.length) {
    html += `<p class="manage-hint">${esc(t('manage.none', null, lang))}</p>`;
  } else {
    const rows = rest.map((o) => [
      o.no,
      fmtTime(o.createdAt, lang),
      orderItemsText(o, lang),
      formatPrice(o.totalCny, lang),
      orderStatusText(o.status, lang),
      { html: `<button class="btn btn-ghost btn-small" type="button" data-order-del="${esc(o.id)}">${esc(t('manage.delete', null, lang))}</button>` }
    ]);
    html += tableHtml(
      [
        t('queue.ticketNo', null, lang),
        t('manage.orderTime', null, lang),
        t('manage.thItem', null, lang),
        t('manage.thPrice', null, lang),
        t('manage.thState', null, lang),
        t('manage.thAction', null, lang)
      ],
      rows
    );
  }
  el.ordersAdmin.innerHTML = html;
}

function bindOrdersAdmin() {
  if (!el.ordersAdmin) return;
  el.ordersAdmin.addEventListener('click', (e) => {
    const nextBtn = e.target.closest('[data-order-next]');
    if (nextBtn) {
      setOrderStatus(nextBtn.dataset.orderId, nextBtn.dataset.orderNext);
      renderAll();
      toast(t('manage.saveOk'));
      return;
    }
    const noteBtn = e.target.closest('[data-order-note-save]');
    if (noteBtn) {
      const id = noteBtn.dataset.orderNoteSave;
      const ta = el.ordersAdmin.querySelector(`textarea[data-order-note="${id}"]`);
      setOrderOwnerNote(id, ta ? ta.value : '');
      renderAll();
      toast(t('manage.saveOk'));
      return;
    }
    const del = e.target.closest('[data-order-del]');
    if (del) {
      removeOrder(del.dataset.orderDel);
      renderAll();
      toast(t('manage.saveOk'));
    }
  });
  // 顾客在别的标签页提交 / 支付 → 待办列表即时刷新
  window.addEventListener('storage', (e) => {
    if (e.key === 'cafe.v1.orders') {
      try {
        renderOrdersAdmin();
        renderData();
      } catch {
        /* ignore */
      }
    }
  });
}

/* ---------- 主题页 ---------- */
function themeName(th, lang) {
  return th && th.name ? nameIn(th.name, lang) : th ? th.id : '';
}

function renderThemes() {
  const lang = getLang();
  const list = atmo.themesAll();
  const active = atmo.current();
  if (el.themesNow) {
    const cur = list.find((t) => t.id === active);
    el.themesNow.textContent = `${cur ? themeName(cur, lang) : active}${cur && cur.custom ? ` · ${t('manage.themeCustom', null, lang)}` : ''}`;
  }
  if (el.timeNow) {
    const tm = atmo.timeModeFor(new Date());
    const names = { morning: t('manage.timeMorning', null, lang), day: t('manage.timeDay', null, lang), dusk: t('manage.timeDusk', null, lang), night: t('manage.timeNight', null, lang) };
    el.timeNow.textContent = `${clock.formatHM(new Date())} · ${names[tm] || tm}`;
  }
  if (!el.themesList) return;
  if (!list.length) {
    el.themesList.innerHTML = '';
    return;
  }
  const rows = list.map((th) => {
    const rangeTxt =
      th.type === 'time' || th.timeRange
        ? `${th.from}–${th.to}`
        : th.type === 'day'
          ? String(th.from)
          : Array.isArray(th.range) && th.range[0]
            ? `${th.range[0]} – ${th.range[1]}`
            : '—';
    const typeTxt = th.type === 'time' ? t('manage.themeTypeTime', null, lang) : th.type === 'day' ? t('manage.themeTypeDay', null, lang) : th.type === 'range' || th.range ? t('manage.themeTypeRange', null, lang) : '—';
    const kind = th.custom ? t('manage.themeCustom', null, lang) : t('manage.themeBuiltin', null, lang);
    const isActive = th.id === active;
    const actions = [
      `<a class="btn btn-ghost btn-small" href="index.html?atmosphere=${encodeURIComponent(th.id)}" target="_blank" rel="noopener">${esc(t('manage.themePreview', null, lang))}</a>`,
      th.custom
        ? `<button class="btn btn-ghost btn-small" type="button" data-theme-act="delete" data-theme-id="${esc(th.id)}">${esc(t('manage.themeDelete', null, lang))}</button>`
        : `<button class="btn btn-ghost btn-small" type="button" data-theme-act="disable" data-theme-id="${esc(th.id)}">${esc(t('manage.themeDisable', null, lang))}</button>`
    ].join(' ');
    return [themeName(th, lang), kind, typeTxt, rangeTxt, isActive ? `● ${t('manage.themesNow', null, lang)}` : '', { html: actions }];
  });
  const disabledRows = atmo.customThemes().removed.map((id) => {
    const th = atmo.listThemes().find((t) => t.id === id);
    return [
      `${th ? themeName(th, lang) : id}`,
      t('manage.themeBuiltin', null, lang),
      '—',
      '—',
      t('manage.themeDisable', null, lang),
      {
        html: `<button class="btn btn-ghost btn-small" type="button" data-theme-act="enable" data-theme-id="${esc(id)}">${esc(t('manage.themeEnable', null, lang))}</button>`
      }
    ];
  });
  el.themesList.innerHTML = tableHtml(
    ['名称', t('manage.themeType', null, lang), '类型', t('manage.themeFrom', null, lang) + ' – ' + t('manage.themeTo', null, lang), '状态', t('manage.thAction', null, lang)],
    [...rows, ...disabledRows]
  );
}

function renderBookingAdmin() {
  if (!el.bookingAdmin) return;
  const lang = getLang();
  const list = getBookings();
  if (!list.length) {
    el.bookingAdmin.innerHTML = `<p class="manage-hint">${esc(t('manage.bookingsNone', null, lang))}</p>`;
    return;
  }
  const rows = list.map((b) => [
    seatNo(b.seatId),
    b.date,
    `${b.from}–${b.to}`,
    b.name || '—',
    {
      html: `<button class="btn btn-ghost btn-small" type="button" data-booking-del="${esc(b.id)}">${esc(t('manage.delete', null, lang))}</button>`
    }
  ]);
  el.bookingAdmin.innerHTML = tableHtml(
    [
      t('manage.thSeat', null, lang),
      t('manage.thDate', null, lang),
      t('manage.thTime', null, lang),
      t('manage.thName', null, lang),
      t('manage.thAction', null, lang)
    ],
    rows
  );
}

function bindBookingAdmin() {
  if (!el.bookingAdmin) return;
  el.bookingAdmin.addEventListener('click', (e) => {
    const del = e.target.closest('[data-booking-del]');
    if (!del) return;
    removeBooking(del.dataset.bookingDel);
    renderAll();
    toast(t('manage.saveOk'));
  });
}

function bindThemes() {
  if (el.themeForm) {
    // 背景风格选项来自内置主题
    const styleSel = el.themeForm.querySelector('[data-field="style"]');
    if (styleSel) {
      const opts = atmo
        .listThemes()
        .map((th) => `<option value="${esc(th.id)}">${esc(nameIn(th.name, getLang()) || th.id)}</option>`)
        .join('');
      styleSel.innerHTML = opts;
    }
    el.themeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const lang = getLang();
      const f = (n) => el.themeForm.querySelector(`[data-field="${n}"]`);
      const name = String((f('name') && f('name').value) || '').trim();
      const type = f('type') ? f('type').value : 'range';
      const from = String((f('from') && f('from').value) || '').trim();
      const to = String((f('to') && f('to').value) || '').trim();
      if (!name) {
        toast(t('manage.themeEmptyName', null, lang));
        return;
      }
      const timeRe = /^\d{2}:\d{2}$/;
      const dateRe = /^\d{2}-\d{2}$/;
      if (type === 'time') {
        if (!timeRe.test(from) || !timeRe.test(to)) {
          toast(t('manage.themeEmptyRange', null, lang));
          return;
        }
      } else if (type === 'day') {
        if (!dateRe.test(from)) {
          toast(t('manage.themeEmptyRange', null, lang));
          return;
        }
      } else if (!dateRe.test(from) || !dateRe.test(to)) {
        toast(t('manage.themeEmptyRange', null, lang));
        return;
      }
      atmo.addCustomTheme({
        name: { zh: name, en: name, it: name },
        type,
        from,
        to: type === 'day' ? from : to,
        style: f('style') ? f('style').value : 'day',
        bg: f('bg') && f('bg').value && f('bg').value.toLowerCase() !== '#f5eee0' ? f('bg').value : '',
        accent: f('accent') && f('accent').value && f('accent').value.toLowerCase() !== '#a8472a' ? f('accent').value : ''
      });
      el.themeForm.reset();
      renderAll();
      toast(t('manage.saveOk'));
    });
  }
  if (el.themesList) {
    el.themesList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme-act]');
      if (!btn) return;
      const { themeAct, themeId } = btn.dataset;
      if (themeAct === 'delete') atmo.removeCustomTheme(themeId);
      else if (themeAct === 'disable') atmo.disableBuiltinTheme(themeId);
      else if (themeAct === 'enable') atmo.enableBuiltinTheme(themeId);
      renderAll();
      toast(t('manage.saveOk'));
    });
  }
  if (el.themesReset) {
    el.themesReset.addEventListener('click', () => {
      atmo.resetThemeTags();
      renderAll();
      toast(t('manage.saveOk'));
    });
  }
}

/* ---------- 数据页 ---------- */
function renderData() {
  if (!el.dataStats) return;
  const lang = getLang();
  const { stats } = statEntries(lang);
  el.dataStats.innerHTML = stats
    .map(
      ([label, value]) =>
        `<div class="data-stat"><span class="data-stat-label">${esc(label)}</span><strong class="data-stat-value${
          String(value).length > 9 ? ' is-small' : ''
        }">${esc(value)}</strong></div>`
    )
    .join('');

  const ownerRows = ownerEntries(lang);
  const guestRows = guestEntries(lang);
  const ticketRs = ticketRows(lang);
  const bookingRs = bookingRows(lang);
  const orderRs = ordersRows(lang);
  const menuRs = menuRows(lang);

  if (el.dataOwner) {
    el.dataOwner.innerHTML = tableHtml([t('manage.thItem', null, lang), t('manage.thValue', null, lang)], ownerRows);
  }
  if (el.dataGuest) {
    el.dataGuest.innerHTML = tableHtml([t('manage.thItem', null, lang), t('manage.thValue', null, lang)], guestRows);
  }
  if (el.dataTicket) {
    el.dataTicket.innerHTML = ticketRs.length
      ? tableHtml([t('manage.thItem', null, lang), t('manage.thQty', null, lang), t('manage.thNote', null, lang)], ticketRs, [null, 'num', null])
      : `<p class="manage-hint">${esc(t('manage.ticketEmpty', null, lang))}</p>`;
  }
  if (el.dataBookings) {
    el.dataBookings.innerHTML = bookingRs.length
      ? tableHtml(
          [t('manage.thSeat', null, lang), t('manage.thDate', null, lang), t('manage.thTime', null, lang), t('manage.thName', null, lang)],
          bookingRs
        )
      : `<p class="manage-hint">${esc(t('manage.bookingsNone', null, lang))}</p>`;
  }
  if (el.dataOrders) {
    el.dataOrders.innerHTML = orderRs.length
      ? tableHtml(
          [
            t('queue.ticketNo', null, lang),
            t('manage.orderTime', null, lang),
            t('manage.thItem', null, lang),
            t('manage.thPrice', null, lang),
            t('manage.thState', null, lang)
          ],
          orderRs
        )
      : `<p class="manage-hint">${esc(t('manage.ordersNone', null, lang))}</p>`;
  }
  if (el.dataMenu) {
    el.dataMenu.innerHTML = menuRs.length
      ? tableHtml(
          [
            t('manage.thNo', null, lang),
            t('manage.thCategory', null, lang),
            t('manage.thNameItem', null, lang),
            t('manage.thPrice', null, lang),
            t('manage.thQuota', null, lang),
            t('manage.thState', null, lang)
          ],
          menuRs,
          ['num', null, null, 'num', 'num', null]
        )
      : `<p class="manage-hint">${esc(t('manage.none', null, lang))}</p>`;
  }
  if (el.filterSummary) {
    const total = ownerRows.length + guestRows.length + ticketRs.length + bookingRs.length + orderRs.length + menuRs.length;
    el.filterSummary.textContent = filterActive()
      ? t('manage.filterSummary', { parts: filterParts().join(' · ') || '—', n: total }, lang)
      : t('manage.filterSummaryAll', { n: total }, lang);
  }
}

/* ---------- 导出 / 导入 ---------- */
function collectBackup() {
  const keys = {};
  try {
    store.keys().forEach((k) => {
      if (k.startsWith('cache.')) return; // 断网快照不导出
      const v = store.get(k, null);
      if (v !== null && v !== undefined) keys[k] = v;
    });
  } catch {
    /* ignore */
  }
  return { app: 'CAFFE', site: 'caffe-site', version: '1.0', exportedAt: new Date().toISOString(), keys };
}

function downloadJson(name, data) {
  downloadFile(name, JSON.stringify(data, null, 2), 'application/json');
}

function exportAllData() {
  const day = new Date().toISOString().slice(0, 10);
  const name = `caffe-backup-${day}.json`;
  downloadJson(name, collectBackup());
  toast(t('manage.exportDone', { name }));
}

function exportMenuData() {
  const day = new Date().toISOString().slice(0, 10);
  const name = `caffe-menu-${day}.json`;
  const menu = baseMenu ? effectiveMenu(baseMenu) : { items: [], categories: [] };
  downloadJson(name, { app: 'CAFFE', kind: 'menu', exportedAt: new Date().toISOString(), menu });
  toast(t('manage.exportDone', { name }));
}

function exportCsvData() {
  const lang = getLang();
  const day = new Date().toISOString().slice(0, 10);
  const name = `caffe-table-${day}.csv`;
  const rows = [];
  rows.push(['CAFFÈ · ' + t('manage.dataTitle', null, lang)]);
  if (filterActive()) rows.push(['筛选 / Filter: ' + filterParts().join(' · ')]);
  rows.push([]);
  rows.push(['== ' + t('manage.tabsData', null, lang) + ' ==']);
  rows.push(['', '']);
  statEntries(lang).stats.forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(['== ' + t('manage.dataOwnerTitle', null, lang) + ' ==']);
  ownerEntries(lang).forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(['== ' + t('manage.dataGuestTitle', null, lang) + ' ==']);
  guestEntries(lang).forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(['== ' + t('manage.ticketDetailTitle', null, lang) + ' ==']);
  rows.push([t('manage.thItem', null, lang), t('manage.thQty', null, lang), t('manage.thNote', null, lang)]);
  ticketRows(lang).forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(['== ' + t('manage.bookingsTitle', null, lang) + ' ==']);
  rows.push([t('manage.thSeat', null, lang), t('manage.thDate', null, lang), t('manage.thTime', null, lang), t('manage.thName', null, lang)]);
  bookingRows(lang).forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(['== ' + t('manage.ordersTitle', null, lang) + ' ==']);
  rows.push([t('queue.ticketNo', null, lang), t('manage.orderTime', null, lang), t('manage.thItem', null, lang), t('manage.thPrice', null, lang), t('manage.thState', null, lang)]);
  ordersRows(lang).forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(['== ' + t('manage.menuNowTitle', null, lang) + ' ==']);
  rows.push([t('manage.thNo', null, lang), t('manage.thCategory', null, lang), t('manage.thNameItem', null, lang), t('manage.thPrice', null, lang), t('manage.thQuota', null, lang), t('manage.thState', null, lang)]);
  menuRows(lang).forEach((r) => rows.push(r));
  downloadFile(name, csvText(rows), 'text/csv;charset=utf-8');
  toast(t('manage.exportDone', { name }));
}

function exportMenuCsvData() {
  const lang = getLang();
  const day = new Date().toISOString().slice(0, 10);
  const name = `caffe-menu-${day}.csv`;
  const menu = baseMenu ? effectiveMenu(baseMenu) : { items: [], categories: [] };
  const rows = [];
  rows.push([t('manage.thNo', null, lang), t('manage.thCategory', null, lang), '名称(中)', '名称(EN)', '名称(IT)', t('manage.thPrice', null, lang), t('manage.thQuota', null, lang), t('manage.thState', null, lang), '简介(中)']);
  const cats = menu.categories || [];
  const catName = (id) => {
    const c = cats.find((x) => x.id === id);
    return c ? nameIn(c.name, lang) : id;
  };
  const now = clock.now();
  (menu.items || [])
    .filter((it) => !it.hidden)
    .filter((it) => kwMatch(it.no, nameIn(it.name, 'zh'), nameIn(it.name, 'en'), nameIn(it.name, 'it'), nameIn(it.desc, 'zh')))
    .sort((a, b) => (a.no ?? 0) - (b.no ?? 0))
    .forEach((it) => {
      const st = itemState(it, now);
      rows.push([
        String(it.no ?? ''),
        catName(it.category),
        nameIn(it.name, 'zh'),
        nameIn(it.name, 'en'),
        nameIn(it.name, 'it'),
        String(it.price),
        it.quota == null ? '' : String(it.quota),
        t(stateLabelKey(st.code), null, lang),
        nameIn(it.desc, 'zh')
      ]);
    });
  downloadFile(name, csvText(rows), 'text/csv;charset=utf-8');
  toast(t('manage.exportDone', { name }));
}

/* ---------- 导出：可视化菜单（独立 HTML，可打印成 PDF） ---------- */
async function toDataUrl(src) {
  try {
    const res = await fetch(src);
    if (!res.ok) return '';
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => resolve('');
      fr.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function exportMenuVisual() {
  const lang = getLang();
  const menu = baseMenu ? effectiveMenu(baseMenu) : { items: [], categories: [] };
  const cats = (menu.categories || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const now = clock.now();
  const items = (menu.items || [])
    .filter((it) => !it.hidden)
    .filter((it) =>
      kwMatch(it.no, nameIn(it.name, 'zh'), nameIn(it.name, 'en'), nameIn(it.name, 'it'), nameIn(it.desc, 'zh'), nameIn(it.desc, 'en'), nameIn(it.desc, 'it'))
    );

  // 预取小图并转 dataURL（导出后脱机也能看）
  const imgMap = {};
  for (const it of items) {
    const small = /^assets\/images\/menu\/[^/]+\.webp$/.test(it.image || '') ? it.image.replace('/menu/', '/menu/s/') : it.image || '';
    imgMap[it.id] = small ? await toDataUrl(small) : '';
  }

  const sections = cats
    .map((c) => {
      const list = items.filter((it) => it.category === c.id).sort((a, b) => (a.no ?? 0) - (b.no ?? 0));
      if (!list.length) return '';
      const cards = list
        .map((it) => {
          const st = itemState(it, now);
          const sold = st.code === 'soldOut' || st.code === 'unavailableToday';
          const img = imgMap[it.id];
          const tags = (Array.isArray(it.tags) ? it.tags : [])
            .map((tag) => `<span class="tag">${escHtml(t(`tags.${tag}`, null, lang))}</span>`)
            .join('');
          return `<article class="dish${sold ? ' is-sold' : ''}">
            <div class="dish-pic">${img ? `<img src="${img}" alt="${escHtml(nameIn(it.name, lang))}" />` : ''}${sold ? `<span class="sold">${escHtml(t(stateLabelKey(st.code), null, lang))}</span>` : ''}</div>
            <div class="dish-body">
              <div class="dish-head"><span class="dish-no">No. ${escHtml(it.no ?? '')}</span><h3>${escHtml(nameIn(it.name, lang))}</h3></div>
              <p class="dish-desc">${escHtml(nameIn(it.desc, lang))}</p>
              <div class="dish-foot">${tags}<span class="price">${escHtml(formatPrice(it.price, lang))}</span></div>
            </div>
          </article>`;
        })
        .join('');
      return `<section class="cat"><h2>${escHtml(nameIn(c.name, lang))}</h2><div class="dishes">${cards}</div></section>`;
    })
    .join('');

  const stamp = `${todayISO(now)} ${clock.formatHM(now)}`;
  const html = `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : lang === 'it' ? 'it-IT' : 'en-US'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>CAFFÈ · ${escHtml(t('manage.menuPreviewTitle', null, lang))} · ${escHtml(todayISO(now))}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px; background: #f5eee0; color: #3d2a1e; font-family: "Noto Serif CJK SC", "Songti SC", Georgia, "Times New Roman", serif; }
  .sheet { max-width: 980px; margin: 0 auto; background: #fffaf1; border: 1px solid #e4d4bc; border-radius: 18px; padding: 34px 36px 30px; }
  header.menu-head { text-align: center; padding-bottom: 18px; border-bottom: 1px solid #e4d4bc; margin-bottom: 20px; }
  header.menu-head h1 { margin: 0; font-size: 46px; letter-spacing: .18em; }
  header.menu-head .rule { width: 84px; height: 3px; margin: 12px auto; background: #a8472a; border-radius: 3px; }
  header.menu-head p { margin: 4px 0 0; color: #6e5847; font-size: 15px; }
  header.menu-head .meta { color: #766350; font-size: 12px; margin-top: 8px; letter-spacing: .04em; }
  .cat { margin: 22px 0 6px; }
  .cat h2 { font-size: 20px; margin: 0 0 10px; letter-spacing: .06em; }
  .dishes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .dish { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 12px; padding: 10px; border: 1px solid #e4d4bc; border-radius: 12px; background: #fffdf8; break-inside: avoid; }
  .dish.is-sold { opacity: .55; }
  .dish-pic { position: relative; width: 96px; height: 96px; border-radius: 10px; overflow: hidden; background: #fbf4e7; }
  .dish-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .sold { position: absolute; left: 4px; bottom: 4px; padding: 1px 6px; border-radius: 99px; background: #a8472a; color: #fffaf1; font-size: 10px; }
  .dish-body { display: flex; flex-direction: column; min-width: 0; }
  .dish-head { display: flex; align-items: baseline; gap: 8px; }
  .dish-no { font-size: 10px; color: #766350; letter-spacing: .08em; }
  .dish h3 { margin: 0; font-size: 17px; }
  .dish-desc { margin: 4px 0 8px; font-size: 12.5px; line-height: 1.55; color: #6e5847; flex: 1; }
  .dish-foot { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .tag { font-size: 10px; padding: 1px 6px; border: 1px solid #e4d4bc; border-radius: 99px; color: #6e5847; }
  .price { margin-left: auto; font-size: 17px; font-weight: 700; color: #a8472a; }
  footer.foot { margin-top: 22px; padding-top: 12px; border-top: 1px dashed #e4d4bc; text-align: center; color: #766350; font-size: 11px; }
  .print-btn { position: fixed; right: 22px; bottom: 22px; padding: 10px 18px; border: 0; border-radius: 99px; background: #a8472a; color: #fffaf1; font: inherit; font-size: 14px; cursor: pointer; box-shadow: 0 10px 26px rgba(61,42,30,.25); }
  @media print {
    body { background: #fff; padding: 0; }
    .sheet { border: 0; border-radius: 0; padding: 8mm 6mm; max-width: none; background: #fff; }
    .print-btn { display: none; }
    .dishes { gap: 8px; }
    @page { size: A4; margin: 8mm; }
  }
  @media (max-width: 640px) { .dishes { grid-template-columns: 1fr; } body { padding: 12px; } .sheet { padding: 20px 16px; } }
</style>
</head>
<body>
<button class="print-btn" onclick="window.print()">${escHtml(t('manage.printMenu', null, lang))}</button>
<div class="sheet">
  <header class="menu-head">
    <h1>CAFFÈ</h1>
    <div class="rule"></div>
    <p>${escHtml(t('site.tagline', null, lang))}</p>
    <p class="meta">${escHtml(t('manage.menuExportedFor', { time: stamp }, lang))}${filterActive() ? ' · ' + escHtml(filterParts().join(' · ')) : ''}</p>
  </header>
  ${sections || `<p style="text-align:center;color:#6e5847">${escHtml(t('manage.none', null, lang))}</p>`}
  <footer class="foot">${escHtml(t('manage.menuPreviewFoot', null, lang))}</footer>
</div>
</body>
</html>`;

  const day = new Date().toISOString().slice(0, 10);
  const name = `caffe-menu-${day}.html`;
  downloadFile(name, html, 'text/html;charset=utf-8');
  toast(t('manage.exportDone', { name }));
}

async function importBackupFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const map = data && data.keys && typeof data.keys === 'object' ? data.keys : null;
    if (!map) throw new Error('bad backup');
    let n = 0;
    Object.keys(map).forEach((k) => {
      if (k.startsWith('cache.')) return;
      const v = map[k];
      if (v === null || v === undefined) store.remove(k);
      else {
        store.set(k, v);
        n += 1;
      }
    });
    await boot();
    toast(t('manage.importDone', { n }));
  } catch {
    toast(t('manage.importFail'));
  }
}

function bindData() {
  if (el.dataRefresh) el.dataRefresh.addEventListener('click', () => renderData());
  if (el.exportAll) el.exportAll.addEventListener('click', () => exportAllData());
  if (el.exportMenu) el.exportMenu.addEventListener('click', () => exportMenuData());
  if (el.exportCsv) el.exportCsv.addEventListener('click', () => exportCsvData());
  if (el.exportMenuCsv) el.exportMenuCsv.addEventListener('click', () => exportMenuCsvData());
  if (el.exportMenuHtml) el.exportMenuHtml.addEventListener('click', () => exportMenuVisual());

  // 筛选栏
  if (el.filterRange) {
    el.filterRange.addEventListener('change', () => {
      dataFilter.range = el.filterRange.value;
      const custom = dataFilter.range === 'custom';
      if (el.filterFrom) el.filterFrom.disabled = !custom;
      if (el.filterTo) el.filterTo.disabled = !custom;
      if (!custom) {
        dataFilter.from = '';
        dataFilter.to = '';
        if (el.filterFrom) el.filterFrom.value = '';
        if (el.filterTo) el.filterTo.value = '';
      }
      renderData();
    });
  }
  if (el.filterFrom) {
    el.filterFrom.addEventListener('change', () => {
      dataFilter.from = el.filterFrom.value;
      dataFilter.range = 'custom';
      if (el.filterRange) el.filterRange.value = 'custom';
      renderData();
    });
  }
  if (el.filterTo) {
    el.filterTo.addEventListener('change', () => {
      dataFilter.to = el.filterTo.value;
      dataFilter.range = 'custom';
      if (el.filterRange) el.filterRange.value = 'custom';
      renderData();
    });
  }
  if (el.filterKeyword) {
    el.filterKeyword.addEventListener('input', () => {
      dataFilter.keyword = el.filterKeyword.value || '';
      renderData();
    });
  }
  if (el.filterClear) {
    el.filterClear.addEventListener('click', () => {
      dataFilter.range = 'all';
      dataFilter.from = '';
      dataFilter.to = '';
      dataFilter.keyword = '';
      if (el.filterRange) el.filterRange.value = 'all';
      if (el.filterFrom) {
        el.filterFrom.value = '';
        el.filterFrom.disabled = true;
      }
      if (el.filterTo) {
        el.filterTo.value = '';
        el.filterTo.disabled = true;
      }
      if (el.filterKeyword) el.filterKeyword.value = '';
      renderData();
    });
  }
  if (el.filterFrom) el.filterFrom.disabled = true;
  if (el.filterTo) el.filterTo.disabled = true;
  if (el.importFile) {
    el.importFile.addEventListener('change', async () => {
      const file = el.importFile.files && el.importFile.files[0];
      await importBackupFile(file);
      el.importFile.value = '';
    });
  }
}

function renderAll() {
  renderMenuList();
  renderSeatGrid();
  renderPeople();
  renderBookingAdmin();
  renderOrdersAdmin();
  renderEventsList();
  renderData();
  renderThemes();
  updateControlsText();
}

/* ---------- 事件绑定 ---------- */
function bindGate() {
  if (!el.gateForm) return;
  el.gateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const want = String((roles && roles.owner && roles.owner.account) || '').trim().toLowerCase();
    const got = String((el.gateInput && el.gateInput.value) || '').trim().toLowerCase();
    if (got && got === want) {
      loginOwner();
      if (el.gateError) el.gateError.hidden = true;
      await showApp();
    } else if (el.gateError) {
      el.gateError.hidden = false;
      el.gateError.textContent = t('manage.wrong');
      if (el.gateInput) el.gateInput.focus();
    }
  });
}

function bindMenu() {
  if (el.menuForm) {
    el.menuForm.addEventListener('submit', (e) => {
      e.preventDefault();
      saveMenuForm();
    });
  }
  if (el.menuCancel) el.menuCancel.addEventListener('click', () => resetMenuForm());
  if (el.menuClear) el.menuClear.addEventListener('click', () => resetMenuForm());
  if (el.menuReset) {
    el.menuReset.addEventListener('click', () => {
      store.remove('ownerMenu');
      resetMenuForm();
      renderMenuList();
      toast(t('manage.saveOk'));
    });
  }
  if (el.menuList) {
    el.menuList.addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-menu-edit]');
      if (editBtn) {
        editMenuItem(editBtn.dataset.menuEdit);
        return;
      }
      const delBtn = e.target.closest('[data-menu-del]');
      if (delBtn) deleteMenuItem(delBtn.dataset.menuDel);
    });
  }
}

function bindSeats() {
  if (el.seatGrid) {
    el.seatGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-seat-toggle]');
      if (!btn) return;
      const id = btn.dataset.seatToggle;
      const cur = btn.dataset.state === 'free' ? 'taken' : 'free';
      const map = ownerSeatMap();
      map[id] = cur;
      saveOwnerSeatMap(map);
      renderSeatGrid();
      renderPeople();
    });
  }
  if (el.seatsFree) {
    el.seatsFree.addEventListener('click', () => {
      const map = {};
      seats(clock.now()).forEach((s) => {
        map[s.id] = 'free';
      });
      saveOwnerSeatMap(map);
      renderSeatGrid();
      renderPeople();
    });
  }
  if (el.seatsTaken) {
    el.seatsTaken.addEventListener('click', () => {
      const map = {};
      seats(clock.now()).forEach((s) => {
        map[s.id] = 'taken';
      });
      saveOwnerSeatMap(map);
      renderSeatGrid();
      renderPeople();
    });
  }
  if (el.seatsReset) {
    el.seatsReset.addEventListener('click', () => {
      saveOwnerSeatMap({});
      renderSeatGrid();
      renderPeople();
    });
  }
  if (el.people) {
    el.people.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-people-step]');
      if (!btn) return;
      const cur = peopleCount(clock.now());
      const next = Math.min(8, Math.max(0, cur + Number(btn.dataset.peopleStep || 0)));
      store.set('ownerPeople', { day: clock.dateKey(), count: next });
      renderPeople();
    });
  }
}

function bindEventsPanel() {
  if (el.eventForm) {
    el.eventForm.addEventListener('submit', (e) => {
      e.preventDefault();
      saveEventForm();
    });
  }
  if (el.eventsReset) {
    el.eventsReset.addEventListener('click', () => {
      store.remove('ownerEvents');
      renderEventsList();
      toast(t('manage.saveOk'));
    });
  }
  if (el.eventList) {
    el.eventList.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-event-del]');
      if (delBtn) deleteEvent(delBtn.dataset.eventDel);
    });
  }
}

function bindTabs() {
  if (el.tabs) {
    el.tabs.addEventListener('click', () => {
      setTimeout(focusHash, 0);
    });
  }
  window.addEventListener('hashchange', focusHash);
}

/* ---------- 启动 ---------- */
async function boot() {
  try {
    const [menu, events] = await Promise.all([loadMenu(), loadEvents()]);
    baseMenu = menu;
    baseEvents = events;
  } catch (err) {
    baseMenu = baseMenu || { items: [], categories: [] };
    baseEvents = baseEvents || { events: [] };
  }
  renderAll();
}

async function init() {
  await initI18n();
  try {
    atmo.initAtmosphere();
  } catch {
    /* ignore */
  }
  syncLangButtons();
  bindLang();
  bindGate();
  bindMenu();
  bindSeats();
  bindEventsPanel();
  bindData();
  bindBookingAdmin();
  bindOrdersAdmin();
  bindThemes();
  bindTabs();
  updateControlsText();
  document.addEventListener('cafe:langchange', () => {
    syncLangButtons();
    applyI18n(document);
    renderAll();
  });
  if (currentRole() === 'owner') await showApp();
  else showGate();
}

init();
