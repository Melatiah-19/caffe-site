// src/ui/manage.js — 店主管理台（独立页面）
// 商品增删改 / 座位实时切换 / 到店人数 / 活动增删；数据存在 localStorage，首页会同步。

import clock from '../core/clock.js';
import store from '../core/store.js';
import { initI18n, setLang, t, getLang, apply as applyI18n, hasDict } from '../core/i18n.js';
import { loadMenu } from '../modules/menu.js';
import { loadEvents } from '../modules/content.js';
import { seats, peopleCount } from '../modules/now.js';
import {
  currentRole,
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
  return ['menu', 'seats', 'events'].includes(hash) ? hash : 'menu';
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

function renderAll() {
  renderMenuList();
  renderSeatGrid();
  renderPeople();
  renderEventsList();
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
  syncLangButtons();
  bindLang();
  bindGate();
  bindMenu();
  bindSeats();
  bindEventsPanel();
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
