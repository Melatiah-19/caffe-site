// src/ui/home.js — 首页入口（S4）
// 负责：顶部语言切换、状态条、欢迎回来条、分类页签、品项卡片（收藏 / lastSeen）、卡片与列表视图
import clock from '../core/clock.js';
import store, { KEYS } from '../core/store.js';
import { stateLabelKey } from '../core/rules.js';
import { initI18n, setLang, t, getLang } from '../core/i18n.js';
import { trackVisit } from '../core/cache.js';
import { initAtmosphere } from '../core/atmosphere.js';
import { formatPrice } from '../core/price.js';
import { loadMenu, sortedCategories, itemById, itemsIn } from '../modules/menu.js';
import { addToTicket, qtyOf, ticketCount } from '../modules/ticket.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC_MAP[c]);

const HEART =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.3s-7.1-4.4-9.5-8.3C.4 8.3 2.3 4.6 6.1 4.6c2 0 3.5 1.05 4.4 2.45.9-1.4 2.4-2.45 4.4-2.45 3.8 0 5.7 3.7 3.6 7.4C19.1 15.9 12 20.3 12 20.3Z"/></svg>';

const PLUS =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

const ui = { menu: null, category: 'all', view: 'grid' };

const el = {
  statusLine: $('[data-slot="status-line"]'),
  statusText: $('[data-slot="status-text"]'),
  statusDetail: $('[data-slot="status-detail"]'),
  statusClock: $('[data-slot="status-clock"]'),
  greet: $('[data-slot="greet"]'),
  welcome: $('[data-slot="welcome"]'),
  welcomeText: $('[data-slot="welcome-text"]'),
  tabs: $('[data-slot="tabs"]'),
  loading: $('[data-slot="menu-loading"]'),
  error: $('[data-slot="menu-error"]'),
  cards: $('[data-slot="cards"]'),
  ticketCount: $('[data-slot="ticket-count"]')
};

const nameIn = (obj, lang) => (obj && (obj[lang] || obj.zh)) || '';

/* ---------- 文档标题 / 描述 ---------- */
function syncDocMeta() {
  document.title = `CAFFÈ · ${t('site.tagline')}`;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', t('site.tagline'));
}

/* ---------- 语言按钮 ---------- */
function syncLangButtons() {
  const lang = getLang();
  $$('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
}

/* ---------- 状态条与时段问候 ---------- */
function statusDetailText(st) {
  if (st.code === 'open') return t('status.closesAt', { time: st.closesAt });
  if (st.code === 'riposo') return t('status.opensAt', { time: st.until });
  if (st.reason === 'beforeOpen') return t('status.opensAt', { time: st.opensAt });
  if (st.next) {
    return st.next.day === 'tomorrow' ? t('status.closedHint', { open: st.next.time }) : t('status.opensAt', { time: st.next.time });
  }
  return '';
}

function renderStatus() {
  const now = clock.now();
  const st = clock.status(now);
  const p = clock.period(now);
  el.statusLine.dataset.status = st.code;
  el.statusText.textContent = st.code === 'closed' && st.reason === 'closedToday' ? t('visit.closed') : t(`status.${st.code}`);
  el.statusDetail.textContent = statusDetailText(st);
  el.statusClock.textContent = clock.formatHM(now);
  if (p) {
    el.greet.textContent = t(`period.${p.key}`);
    el.greet.hidden = false;
  } else {
    el.greet.textContent = '';
    el.greet.hidden = true;
  }
}

/* ---------- 本地记忆小工具 ---------- */
function isFav(id) {
  return (store.get(KEYS.favorites, []) || []).includes(id);
}

function saveLastSeen(patch) {
  const cur = store.get(KEYS.lastSeen, null) || {};
  store.set(KEYS.lastSeen, { ...cur, ...patch, at: Date.now() });
}

function categoryLabel(id, lang = getLang()) {
  if (id === 'all') return t('menu.all', null, lang);
  const cat = ui.menu ? sortedCategories(ui.menu).find((c) => c.id === id) : null;
  return cat ? nameIn(cat.name, lang) : id;
}

/* ---------- 欢迎回来条 ---------- */
function renderWelcome() {
  const visits = store.get(KEYS.visits, null);
  const last = store.get(KEYS.lastSeen, null);
  const show = Boolean(visits && visits.count >= 2 && last && last.category);
  el.welcome.hidden = !show;
  if (!show) return;
  const lang = getLang();
  const a = t('greeting.returning', null, lang);
  const b = t('greeting.lastSeen', { category: categoryLabel(last.category, lang) }, lang);
  el.welcomeText.textContent = lang === 'zh' ? `${a}${b}` : `${a} ${b}`;
}

/* ---------- 分类页签 ---------- */
function syncTabs() {
  $$('.tab', el.tabs).forEach((b) => {
    const on = b.dataset.cat === ui.category;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  el.cards.setAttribute('aria-labelledby', `tab-${ui.category}`);
}

function renderTabs() {
  const lang = getLang();
  const cats = sortedCategories(ui.menu);
  const tabs = [{ id: 'all', label: t('menu.all', null, lang) }].concat(
    cats.map((c) => ({ id: c.id, label: nameIn(c.name, lang) || c.id }))
  );
  if (!tabs.some((x) => x.id === ui.category)) ui.category = 'all';
  el.tabs.innerHTML = tabs
    .map(
      (x) =>
        `<button class="tab" type="button" role="tab" id="tab-${esc(x.id)}" data-cat="${esc(x.id)}" aria-controls="menu-cards" aria-selected="false" tabindex="-1">${esc(x.label)}</button>`
    )
    .join('');
  syncTabs();
}

function selectCategory(id, { save = true } = {}) {
  ui.category = id;
  syncTabs();
  renderCards();
  if (save && id !== 'all') saveLastSeen({ category: id, itemId: null });
}

/* ---------- 品项卡片 ---------- */
function cardHtml(item, s, lang) {
  const name = nameIn(item.name, lang);
  const desc = nameIn(item.desc, lang);
  const alt = (item.imageAlt && (item.imageAlt[lang] || item.imageAlt.zh)) || name;
  const tags = (item.tags || []).map((tag) => `<li class="tag">${esc(t(tag, null, lang))}</li>`).join('');
  const windowTxt = item.window
    ? `<li class="tag tag-window">${esc(t('menu.window', { from: item.window.from, to: item.window.to }, lang))}</li>`
    : '';
  const quotaTxt =
    s.quotaLeft != null && (s.code === 'available' || s.code === 'lowStock')
      ? `<p class="quota">${esc(t('menu.quotaLeft', { n: s.quotaLeft }, lang))}</p>`
      : '';
  const pair = item.pairing ? itemById(ui.menu, item.pairing) : null;
  const pairTxt = pair
    ? `<p class="pair">${esc(t('menu.pairing', null, lang))} · ${esc(nameIn(pair.name, lang))}</p>`
    : '';
  const fav = isFav(item.id);
  const inTicket = qtyOf(item.id);
  return `<article class="card" data-id="${esc(item.id)}" data-state="${esc(s.code)}" tabindex="0" aria-label="${esc(name)}">
      <div class="card-art">
        <img src="${esc(item.image)}" alt="${esc(alt)}" loading="lazy" width="800" height="800" />
        <span class="state-badge">${esc(t(stateLabelKey(s.code), null, lang))}</span>
      </div>
      <div class="card-body">
        <div class="card-top">
          <span class="card-no">${esc(t('menu.no', null, lang))} ${item.no}</span>
          <button class="fav-btn" type="button" data-fav="${esc(item.id)}" aria-pressed="${fav}" aria-label="${esc(
            t(fav ? 'menu.favorited' : 'menu.favorite', null, lang)
          )}" title="${esc(t('menu.favorite', null, lang))}">${HEART}</button>
        </div>
        <h3 class="card-name">${esc(name)}</h3>
        <p class="card-desc">${esc(desc)}</p>
        ${tags || windowTxt ? `<ul class="tags">${windowTxt}${tags}</ul>` : ''}
        ${quotaTxt}
        ${pairTxt}
        <div class="card-meta">
          <span class="price">${esc(formatPrice(item.price, lang))}</span>
          ${inTicket > 0 ? `<span class="ticket-qty" aria-hidden="true">×${inTicket}</span>` : ''}
          <button class="add-btn" type="button" data-add="${esc(item.id)}">${PLUS}<span>${esc(
            t('menu.addToTicket', null, lang)
          )}</span></button>
        </div>
      </div>
    </article>`;
}

function renderCards() {
  if (!ui.menu) return;
  const lang = getLang();
  const entries = itemsIn(ui.menu, ui.category, clock.now());
  el.cards.dataset.viewMode = ui.view;
  if (!entries.length) {
    el.cards.innerHTML = `<p class="menu-state">${esc(t('menu.empty', null, lang))}</p>`;
    return;
  }
  el.cards.innerHTML = entries.map(({ item, state }) => cardHtml(item, state, lang)).join('');
}

/* ---------- 交互 ---------- */
function markSeen(id) {
  if (!ui.menu) return;
  const item = itemById(ui.menu, id);
  if (!item) return;
  saveLastSeen({ category: item.category, itemId: item.id });
  $$('.card.is-seen', el.cards).forEach((c) => c.classList.remove('is-seen'));
  const card = el.cards.querySelector(`.card[data-id="${id}"]`);
  if (card) card.classList.add('is-seen');
}

function toggleFav(btn, id) {
  const set = new Set(store.get(KEYS.favorites, []) || []);
  const on = !set.has(id);
  if (on) set.add(id);
  else set.delete(id);
  store.set(KEYS.favorites, [...set]);
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', t(on ? 'menu.favorited' : 'menu.favorite'));
  btn.title = t('menu.favorite');
}

/* ---------- 小票（加购） ---------- */
function updateTicketBadge() {
  if (!el.ticketCount) return;
  const n = ticketCount();
  el.ticketCount.textContent = n > 99 ? '99+' : String(n);
  el.ticketCount.hidden = n === 0;
}

function refreshTicketChip(id) {
  const card = el.cards.querySelector(`.card[data-id="${id}"]`);
  if (!card) return;
  const btn = card.querySelector('[data-add]');
  if (!btn) return;
  let chip = card.querySelector('.ticket-qty');
  const n = qtyOf(id);
  if (n <= 0) {
    if (chip) chip.remove();
    return;
  }
  if (!chip) {
    chip = document.createElement('span');
    chip.className = 'ticket-qty';
    chip.setAttribute('aria-hidden', 'true');
    btn.insertAdjacentElement('afterend', chip);
  }
  chip.textContent = `×${n}`;
}

function flashAdded(btn) {
  const label = btn.querySelector('span');
  if (!label || btn._timer) return;
  btn.classList.add('is-added');
  label.textContent = t('menu.added');
  btn._timer = setTimeout(() => {
    btn._timer = null;
    btn.classList.remove('is-added');
    const l = btn.querySelector('span');
    if (l) l.textContent = t('menu.addToTicket');
  }, 1200);
}

function bindEvents() {
  // 语言切换
  $$('[data-set-lang]').forEach((b) =>
    b.addEventListener('click', () => {
      setLang(b.dataset.setLang);
    })
  );

  // 分类页签（点击 + 方向键）
  el.tabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (tab) selectCategory(tab.dataset.cat);
  });
  el.tabs.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const tabs = $$('.tab', el.tabs);
    const idx = tabs.indexOf(document.activeElement);
    if (idx < 0) return;
    e.preventDefault();
    let n = idx;
    if (e.key === 'ArrowRight') n = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') n = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = tabs.length - 1;
    selectCategory(tabs[n].dataset.cat);
    tabs[n].focus();
  });

  // 视图切换（卡片 / 列表）
  $$('.view-btn').forEach((btn) =>
    btn.addEventListener('click', () => {
      ui.view = btn.dataset.view;
      $$('.view-btn').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      if (ui.menu) renderCards();
    })
  );

  // 卡片：收藏 / 点选
  el.cards.addEventListener('click', (e) => {
    const addBtn = e.target.closest('[data-add]');
    if (addBtn) {
      const id = addBtn.dataset.add;
      addToTicket(id);
      flashAdded(addBtn);
      refreshTicketChip(id);
      updateTicketBadge();
      return;
    }
    const favBtn = e.target.closest('[data-fav]');
    if (favBtn) {
      toggleFav(favBtn, favBtn.dataset.fav);
      return;
    }
    const card = e.target.closest('.card');
    if (card) markSeen(card.dataset.id);
  });
  el.cards.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('button')) return;
    const card = e.target.closest('.card');
    if (!card) return;
    e.preventDefault();
    markSeen(card.dataset.id);
  });

  // 欢迎回来条：继续上次 / 重新看看
  el.welcome.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'continue') {
      const last = store.get(KEYS.lastSeen, null);
      if (last && last.category) {
        if (last.category === 'all') {
          selectCategory('all', { save: false });
        } else {
          selectCategory(last.category, { save: false });
        }
      }
      document.getElementById('menu').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      store.remove(KEYS.lastSeen);
      el.welcome.hidden = true;
      selectCategory('all', { save: false });
    }
  });

  // 语言变化后，所有由 JS 渲染的文字一起刷新
  document.addEventListener('cafe:langchange', () => {
    syncLangButtons();
    syncDocMeta();
    renderStatus();
    if (ui.menu) {
      renderWelcome();
      renderTabs();
      renderCards();
    }
  });
}

/* ---------- 启动 ---------- */
async function init() {
  await initI18n();
  initAtmosphere();
  updateTicketBadge();
  syncLangButtons();
  syncDocMeta();
  trackVisit();
  renderStatus();
  bindEvents();

  try {
    ui.menu = await loadMenu();
    el.loading.hidden = true;
    renderWelcome();
    renderTabs();
    renderCards();
  } catch (err) {
    el.loading.hidden = true;
    el.error.hidden = false;
    el.error.textContent = t('error.moduleFail');
  }

  // 状态条每 30 秒刷新；卡片状态每分钟刷新一次（跨时段/配额日切时自动跟上）
  setInterval(renderStatus, 30000);
  setInterval(() => {
    if (ui.menu) renderCards();
  }, 60000);
}

init();
