// src/ui/home.js — 首页入口（S4）
// 负责：顶部语言切换、状态条、欢迎回来条、分类页签、品项卡片（收藏 / lastSeen）、卡片与列表视图
import clock from '../core/clock.js';
import store, { KEYS } from '../core/store.js';
import { stateLabelKey } from '../core/rules.js';
import { initI18n, setLang, t, getLang } from '../core/i18n.js';
import { trackVisit } from '../core/cache.js';
import { initAtmosphere } from '../core/atmosphere.js';
import { initTypeface } from '../core/typeface.js';
import { formatPrice } from '../core/price.js';
import { loadMenu, sortedCategories, itemById, itemsIn } from '../modules/menu.js';
import { addToTicket, qtyOf, ticketCount, totalCny } from '../modules/ticket.js';
import { seats, peopleCount, waitMinutes, queue } from '../modules/now.js';
import { addBooking, getBookings, removeBooking, todayISO } from '../modules/booking.js';
import {
  currentRole,
  ROLE_TTL_MS,
  loginOwner,
  logoutOwner,
  roleExpiresAt,
  effectiveMenu,
  effectiveEvents
} from '../modules/owner.js';
import { loadStories, loadEvents } from '../modules/content.js';
import place from '../../config/place.js';
import roles from '../../config/roles.js';
import hours from '../../config/hours.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC_MAP[c]);

const HEART =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.3s-7.1-4.4-9.5-8.3C.4 8.3 2.3 4.6 6.1 4.6c2 0 3.5 1.05 4.4 2.45.9-1.4 2.4-2.45 4.4-2.45 3.8 0 5.7 3.7 3.6 7.4C19.1 15.9 12 20.3 12 20.3Z"/></svg>';

const PLUS =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

const ui = { menu: null, category: 'all', view: 'grid', stories: undefined, events: undefined };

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
  ticketCount: $('[data-slot="ticket-count"]'),
  nowUpdated: $('[data-slot="now-updated"]'),
  seatSummary: $('[data-slot="seat-summary"]'),
  seats: $('[data-slot="seats"]'),
  seatWait: $('[data-slot="seat-wait"]'),
  queueNo: $('[data-slot="queue-no"]'),
  queueBody: $('[data-slot="queue-body"]'),
  mineRole: $('[data-slot="mine-role"]'),
  mineLast: $('[data-slot="mine-last"]'),
  stamps: $('[data-slot="stamps"]'),
  favPanel: $('[data-slot="fav-panel"]'),
  favList: $('[data-slot="fav-list"]'),
  mineTicketText: $('[data-slot="mine-ticket-text"]'),
  clearBtn: $('[data-slot="clear-btn"]'),
  confirmBox: $('[data-slot="confirm"]'),
  storyChapters: $('[data-slot="story-chapters"]'),
  storyCharacters: $('[data-slot="story-characters"]'),
  storyQuote: $('[data-slot="story-quote"]'),
  visitAddress: $('[data-slot="visit-address"]'),
  visitPhone: $('[data-slot="visit-phone"]'),
  visitMap: $('[data-slot="visit-map"]'),
  visitCopy: $('[data-slot="visit-copy"]'),
  hoursList: $('[data-slot="hours"]'),
  eventsList: $('[data-slot="events"]'),
  lensRole: $('[data-slot="lens-role"]'),
  lensIdentity: $('[data-slot="lens-identity"]'),
  lensTime: $('[data-slot="lens-time"]'),
  lensHint: $('[data-slot="lens-hint"]'),
  lensPick: $('[data-slot="lens-pick"]'),
  brandBtn: $('[data-slot="brand-btn"]'),
  brandDrop: $('[data-slot="brand-drop"]'),
  optGuest: $('[data-role-option="guest"]'),
  optOwner: $('[data-role-option="owner"]'),
  brandDropNow: $('[data-slot="brand-drop-now"]'),
  ownerPanel: $('[data-slot="owner-panel"]'),
  ownerStats: $('[data-slot="owner-stats"]'),
  ownerLow: $('[data-slot="owner-low"]'),
  ownerSold: $('[data-slot="owner-sold"]'),
  ownerItems: $('[data-slot="owner-items"]'),
  ownerQueue: $('[data-slot="owner-queue"]'),
  ownerReset: $('[data-slot="owner-reset"]'),
  ownerPeople: $('[data-slot="owner-people"]'),
  ownerSession: $('[data-slot="owner-session"]'),
  ownerLogout: $('[data-slot="owner-logout"]'),
  adminDialog: $('[data-slot="admin-dialog"]'),
  adminForm: $('[data-slot="admin-form"]'),
  adminInput: $('[data-slot="admin-input"]'),
  adminError: $('[data-slot="admin-error"]'),
  adminCancel: $('[data-slot="admin-cancel"]'),

  bookOpen: $('[data-slot="book-open"]'),
  bookDialog: $('[data-slot="book-dialog"]'),
  bookForm: $('[data-slot="book-form"]'),
  bookSeat: $('[data-slot="book-seat"]'),
  bookDate: $('[data-slot="book-date"]'),
  bookTime: $('[data-slot="book-time"]'),
  bookLen: $('[data-slot="book-len"]'),
  bookName: $('[data-slot="book-name"]'),
  bookError: $('[data-slot="book-error"]'),
  bookCancel: $('[data-slot="book-cancel"]'),
  bookNote: $('[data-slot="book-note"]'),
  ownerBookings: $('[data-slot="owner-bookings"]')
};

const nameIn = (obj, lang) => (typeof obj === 'string' ? obj : (obj && (obj[lang] || obj.zh)) || '');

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
  if (save && id !== 'all') {
    saveLastSeen({ category: id, itemId: null });
    renderMine();
  }
}

/* ---------- 品项卡片 ---------- */
function cardHtml(item, s, lang, idx = 99) {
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
  const inMenuDir = /^assets\/images\/menu\/[^/]+\.webp$/.test(item.image || '');
  const small = inMenuDir ? item.image.replace('/menu/', '/menu/s/') : '';
  const mid = inMenuDir ? item.image.replace('/menu/', '/menu/m/') : '';
  const srcset = inMenuDir
    ? ` srcset="${esc(small)} 400w, ${esc(mid)} 720w, ${esc(item.image)} 800w" sizes="(max-width: 640px) 92vw, (max-width: 1100px) 45vw, 280px"`
    : '';
  const eager = idx < 4;
  return `<article class="card" data-id="${esc(item.id)}" data-state="${esc(s.code)}" tabindex="0" aria-label="${esc(name)}">
      <div class="card-art">
        <img src="${esc(item.image)}"${srcset} alt="${esc(alt)}" loading="${eager ? 'eager' : 'lazy'}"${
          idx === 0 ? ' fetchpriority="high"' : ''
        } width="800" height="800" />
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
  el.cards.innerHTML = entries.map(({ item, state }, i) => cardHtml(item, state, lang, i)).join('');
}

/* ---------- 交互 ---------- */
function markSeen(id) {
  if (!ui.menu) return;
  const item = itemById(ui.menu, id);
  if (!item) return;
  saveLastSeen({ category: item.category, itemId: item.id });
  renderMine();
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


/* ---------- 此刻的店（#now：虚拟座位 + 制作队列） ---------- */
function renderNow() {
  if (!el.seats) return;
  const lang = getLang();
  const now = clock.now();
  const list = seats(now);
  const freeCount = list.filter((s) => s.code === 'free').length;

  el.nowUpdated.textContent = t('seat.updated', { time: clock.formatHM(now) }, lang);
  el.seatSummary.textContent = t('seat.people', { n: peopleCount(now) }, lang);
  el.seatWait.hidden = freeCount > 0;
  if (freeCount === 0) el.seatWait.textContent = t('seat.waitTime', { min: waitMinutes(now) }, lang);

  el.seats.innerHTML = list
    .map((s) => {
      let note = '';
      if (s.code === 'free') note = t('seat.freeNote', null, lang);
      else if (s.code === 'soon' && s.note) note = t('seat.soonNote', { min: s.note.min }, lang);
      else if (s.code === 'reserved' && s.note) note = t('seat.reservedNote', { time: s.note.time }, lang);
      return `<li class="seat" data-seat="${s.id}" data-state="${s.code}">
        <span class="seat-no">${String(s.no).padStart(2, '0')}</span>
        <span class="seat-state">${esc(t(`seat.${s.code}`, null, lang))}</span>
        <span class="seat-note">${esc(note)}</span>
      </li>`;
    })
    .join('');

  if (el.bookNote) {
    const today = todayISO(now);
    const bks = getBookings();
    if (bks.length) {
      el.bookNote.hidden = false;
      el.bookNote.textContent = t('seat.bookList', {
        list: bks
          .map((b) => {
            const d = b.date === today ? t('seat.today', null, lang) : b.date.slice(5).replace('-', '/');
            const no = String(Number(b.seatId.slice(1))).padStart(2, '0');
            return `${d} ${no}${lang === 'zh' ? ' 号' : ''} ${b.from}–${b.to}`;
          })
          .join(lang === 'zh' ? '；' : '; ')
      }, lang);
    } else {
      el.bookNote.hidden = true;
      el.bookNote.textContent = '';
    }
  }

  const q = queue(now);
  el.queueNo.textContent = q.no;
  if (q.ahead === 0) {
    el.queueBody.innerHTML = `<p class="queue-empty">${esc(t('queue.empty', null, lang))}</p>`;
    return;
  }
  const steps = q.steps
    .map(
      (st) =>
        `<li class="step${st === q.step ? ' is-current' : ''}"><span class="step-dot" aria-hidden="true"></span>${esc(
          t(`queue.${st}`, null, lang)
        )}</li>`
    )
    .join('');
  el.queueBody.innerHTML = `<div class="queue-stats">
      <div class="qstat">
        <span class="qstat-label">${esc(t('queue.ahead', null, lang))}</span>
        <strong>${q.ahead}</strong>
        <span class="qstat-sub">${esc(t('queue.cups', { n: q.cups }, lang))}</span>
      </div>
      <div class="qstat">
        <span class="qstat-label">${esc(t('queue.eta', null, lang))}</span>
        <strong>${esc(t('queue.minutes', { n: q.eta }, lang))}</strong>
      </div>
      <div class="qstat">
        <span class="qstat-label">${esc(t('queue.current', null, lang))}</span>
        <strong>${esc(t(`queue.${q.step}`, null, lang))}</strong>
      </div>
    </div>
    <ol class="steps">${steps}</ol>`;
}

/* ---------- 我的（#mine：身份 + 集章 + 收藏 + 小票入口 + 清除痕迹） ---------- */
function renderMine() {
  if (!el.mineRole) return;
  const lang = getLang();
  const visits = store.get(KEYS.visits, null);
  const count = visits && visits.count ? visits.count : 1;
  const roleKey = count >= 5 ? 'mine.neighbor' : count >= 2 ? 'mine.regular' : 'mine.guest';
  el.mineRole.textContent = t(roleKey, null, lang);

  const stampCount = Math.min(count, 10);
  el.stamps.innerHTML = Array.from({ length: 10 }, (_, i) => `<span class="stamp${i < stampCount ? ' is-on' : ''}"></span>`).join(
    ''
  );
  el.stamps.setAttribute('aria-label', `${t('mine.stamps', null, lang)} ${stampCount}/10`);

  const last = store.get(KEYS.lastSeen, null);
  if (last && last.category) {
    const cat = sortedCategories(ui.menu).find((c) => c.id === last.category);
    const label = cat ? nameIn(cat.name, lang) : t('menu.all', null, lang);
    el.mineLast.textContent = t('greeting.lastSeen', { category: label }, lang);
    el.mineLast.hidden = false;
  } else {
    el.mineLast.hidden = true;
  }

  if (!ui.menu) return;

  const favs = (store.get(KEYS.favorites, []) || []).filter((id) => itemById(ui.menu, id));
  el.favPanel.hidden = favs.length === 0;
  if (favs.length) {
    el.favList.innerHTML = favs
      .map((id) => {
        const it = itemById(ui.menu, id);
        return `<li class="fav-chip"><span class="fav-name">${esc(nameIn(it.name, lang))}</span><span class="fav-price">${esc(
          formatPrice(it.price, lang)
        )}</span></li>`;
      })
      .join('');
  }

  const n = ticketCount();
  el.mineTicketText.textContent =
    n > 0 ? `${t('ticket.total', null, lang)} ${formatPrice(totalCny(ui.menu), lang)}` : t('ticket.empty', null, lang);
}

/* ---------- 清除我的痕迹（二次确认） ---------- */
function bindClear() {
  if (!el.clearBtn || !el.confirmBox) return;
  el.clearBtn.addEventListener('click', () => {
    el.confirmBox.hidden = false;
    el.clearBtn.hidden = true;
  });
  el.confirmBox.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'cancel') {
      el.confirmBox.hidden = true;
      el.clearBtn.hidden = false;
    } else if (act.dataset.act === 'confirm') {
      store.clearAll();
      location.reload();
    }
  });
}


/* ---------- 故事（#story） ---------- */
function renderStory() {
  if (!el.storyChapters) return;
  const lang = getLang();
  const data = ui.stories;
  if (data === undefined) return;
  if (!data) {
    el.storyChapters.innerHTML = `<p class="menu-state">${esc(t('error.moduleFail', null, lang))}</p>`;
    return;
  }

  el.storyChapters.innerHTML = (data.chapters || [])
    .map(
      (c) => `<article class="chapter">
        ${c.year ? `<p class="chapter-year">${esc(nameIn(c.year, lang))}</p>` : ''}
        <h3 class="chapter-title">${esc(nameIn(c.title, lang))}</h3>
        <p class="chapter-body">${esc(nameIn(c.body, lang))}</p>
      </article>`
    )
    .join('');

  el.storyCharacters.innerHTML = (data.characters || [])
    .map((p) => {
      const nm = nameIn(p.name, lang);
      return `<li class="character">
        <span class="char-avatar" aria-hidden="true">${esc((nm || '?').slice(0, 1))}</span>
        <div class="char-main">
          <p class="char-top"><span class="char-name">${esc(nm)}</span><span class="char-role">${esc(nameIn(p.role, lang))}</span></p>
          <p class="char-bio">${esc(nameIn(p.bio, lang))}</p>
        </div>
      </li>`;
    })
    .join('');

  const q = data.regularQuote;
  if (q) {
    const qt = nameIn(q.text, lang);
    const quoted = lang === 'zh' ? `「${qt}」` : `“${qt}”`;
    el.storyQuote.hidden = false;
    el.storyQuote.innerHTML = `<p class="panel-label">${esc(t('story.quote', null, lang))}</p>
      <blockquote class="quote-text">${esc(quoted)}</blockquote>
      <p class="quote-by">— ${esc(q.by || 'Marco')}</p>`;
  } else {
    el.storyQuote.hidden = true;
  }
}

/* ---------- 到店（#visit） ---------- */
function weekdayName(dayIndex, lang) {
  const locale = { zh: 'zh-CN', en: 'en-US', it: 'it-IT' }[lang] || 'zh-CN';
  const base = new Date(2024, 0, 7 + dayIndex); // 2024-01-07 是周日
  try {
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(base);
  } catch (err) {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dayIndex] || '';
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (err) {
    return false;
  }
}

function renderVisit() {
  if (!el.visitAddress) return;
  const lang = getLang();
  const now = clock.now();
  const today = now.getDay();
  const closedToday = clock.isClosedToday(now);

  el.visitAddress.textContent = nameIn(place.address, lang);
  el.visitPhone.textContent = place.phone || '—';
  if (el.visitMap) el.visitMap.href = place.mapUrl || '#';

  const rows = [];
  rows.push({
    label: `${weekdayName(1, lang)} – ${weekdayName(6, lang)}`,
    value: `${hours.open}–${hours.close}`,
    today: today !== 0 && !closedToday
  });
  if (hours.sunday) {
    rows.push({
      label: weekdayName(0, lang),
      value: `${hours.sunday.open}–${hours.sunday.close}`,
      today: today === 0 && !closedToday
    });
  }

  let html = rows
    .map(
      (r) => `<li class="hours-row${r.today ? ' is-today' : ''}">
        <span class="hours-day">${esc(r.label)}</span>
        <span class="hours-time">${esc(r.value)}</span>
      </li>`
    )
    .join('');

  const extra = [];
  if (hours.riposo) extra.push(`<li class="hours-note">${esc(t('visit.riposo', null, lang))}</li>`);
  if (Array.isArray(hours.closedDates) && hours.closedDates.length) {
    extra.push(`<li class="hours-note">${esc(hours.closedDates.join(' / '))} · ${esc(t('visit.closed', null, lang))}</li>`);
  }
  if (closedToday) extra.unshift(`<li class="hours-today-closed">${esc(t('visit.closed', null, lang))}</li>`);
  el.hoursList.innerHTML = html + extra.join('');
}

/* ---------- 活动（#visit 内） ---------- */
function markEventSeen(id) {
  const seen = new Set(store.get(KEYS.eventsSeen, []) || []);
  if (seen.has(id)) return false;
  seen.add(id);
  store.set(KEYS.eventsSeen, [...seen].slice(-50));
  return true;
}

function renderEvents() {
  if (!el.eventsList) return;
  const lang = getLang();
  const data = ui.events;
  if (data === undefined) return;
  const list = (data && data.events) || [];
  if (!list.length) {
    el.eventsList.innerHTML = `<li class="event-empty">${esc(t('event.none', null, lang))}</li>`;
    return;
  }
  const seen = new Set(store.get(KEYS.eventsSeen, []) || []);
  el.eventsList.innerHTML = list
    .map((ev) => {
      const isNew = !!ev.isNew && !seen.has(ev.id);
      const title = nameIn(ev.title, lang);
      const desc = nameIn(ev.desc, lang);
      const when = nameIn(ev.when && ev.when.text, lang);
      let action;
      if (ev.signup && ev.signup.url) {
        action = `<a class="btn btn-primary btn-small" href="${esc(ev.signup.url)}" target="_blank" rel="noopener noreferrer">${esc(
          t('event.signup', null, lang)
        )}</a>`;
      } else {
        const note = ev.signup && ev.signup.note ? ` ${nameIn(ev.signup.note, lang)}` : '';
        action = `<p class="event-signup-note">${esc(t('event.signupNote', null, lang) + note)}</p>`;
      }
      return `<li class="event${isNew ? ' is-new' : ''}" data-event="${esc(ev.id)}">
        <div class="event-main">
          <div class="event-top">
            <h4 class="event-name">${esc(title)}${isNew ? `<span class="event-new">${esc(t('event.new', null, lang))}</span>` : ''}</h4>
            <p class="event-when">${esc(when)}</p>
          </div>
          <p class="event-desc">${esc(desc)}</p>
        </div>
        <div class="event-foot">${action}</div>
      </li>`;
    })
    .join('');
}


/* ---------- 视角：顾客 / 店主 × 身份（烘焙度）× 时段 ---------- */

/* ---------- 店主：今日备货 + 队列控制 ---------- */
function ownerStockMap() {
  const v = store.get('ownerStock', null);
  if (!v || v.day !== clock.dateKey() || !v.map) return {};
  return { ...v.map };
}

function saveOwnerStock(map) {
  store.set('ownerStock', { day: clock.dateKey(), map });
}

function ownerQueueState() {
  const v = store.get('ownerQueue', null);
  if (!v || v.day !== clock.dateKey()) return { done: 0, step: null };
  return { done: Number(v.done) || 0, step: v.step == null ? null : Number(v.step) };
}

function saveOwnerQueue(state) {
  store.set('ownerQueue', { day: clock.dateKey(), done: state.done || 0, step: state.step == null ? null : state.step });
}

/* ---------- 店主：刷新带覆盖的菜单 / 活动 ---------- */
async function refreshMenu() {
  ui.menu = effectiveMenu(await loadMenu());
}

async function refreshEvents() {
  ui.events = effectiveEvents(await loadEvents());
}

function renderOwnerPanel(role) {
  if (!el.ownerPanel) return;
  if (role !== 'owner' || !ui.menu) {
    el.ownerPanel.hidden = true;
    return;
  }
  const lang = getLang();
  const sep = lang === 'zh' ? '、' : ', ';
  const colon = lang === 'zh' ? '：' : ': ';
  const now = clock.now();
  const list = itemsIn(ui.menu, 'all', now);
  const counts = { available: 0, lowStock: 0, soldOut: 0, notYet: 0, unavailableToday: 0 };
  const lows = [];
  const solds = [];
  list.forEach(({ item, state }) => {
    counts[state.code] = (counts[state.code] || 0) + 1;
    const nm = nameIn(item.name, lang);
    if (state.code === 'lowStock') lows.push(`${nm} (${t('menu.quotaLeft', { n: state.quotaLeft }, lang)})`);
    if (state.code === 'soldOut') solds.push(nm);
  });

  const statKeys = [
    ['available', 'menu.available'],
    ['lowStock', 'menu.lowStock'],
    ['soldOut', 'menu.soldOut'],
    ['notYet', 'menu.notYet'],
    ['unavailableToday', 'menu.unavailableToday']
  ];
  el.ownerStats.innerHTML = statKeys
    .map(
      ([code, labelKey]) =>
        `<div class="qstat"><span class="qstat-label">${esc(t(labelKey, null, lang))}</span><strong>${counts[code] || 0}</strong></div>`
    )
    .join('');
  el.ownerLow.textContent = `${t('menu.lowStock', null, lang)}${colon}${lows.length ? lows.join(sep) : '—'}`;
  el.ownerSold.textContent = `${t('menu.soldOut', null, lang)}${colon}${solds.length ? solds.join(sep) : '—'}`;

  // 今日备货：每项一行，可改内容 / 标为售罄 / 恢复供应
  if (el.ownerItems) {
    const stock = ownerStockMap();
    el.ownerItems.innerHTML = list
      .map(({ item, state }) => {
        const sold = state.code === 'soldOut';
        const edited = Object.prototype.hasOwnProperty.call(stock, item.id);
        const label = sold ? t('owner.restore', null, lang) : t('owner.markSoldOut', null, lang);
        const act = sold ? 'restore' : 'soldout';
        return `<li class="owner-item${edited ? ' is-edited' : ''}">
          <span class="owner-item-name">${esc(nameIn(item.name, lang))}</span>
          <span class="owner-item-state" data-state="${esc(state.code)}">${esc(t(stateLabelKey(state.code), null, lang))}</span>
          <button class="btn btn-ghost btn-small owner-item-btn" type="button" data-owner-stock="${esc(item.id)}" data-owner-act="${act}">${esc(label)}</button>
        </li>`;
      })
      .join('');
  }

  // 制作队列：店主可以推进一步或完成出杯
  if (el.ownerQueue) {
    const q = queue(now);
    if (!q.ahead) {
      el.ownerQueue.innerHTML = `<p class="owner-queue-empty">${esc(t('owner.queueEmpty', null, lang))}</p>`;
    } else {
      const idx = Math.max(0, q.steps.indexOf(q.step));
      const last = idx >= q.steps.length - 1;
      const chips = q.steps
        .map(
          (st, k) =>
            `<li class="step${k === idx ? ' is-current' : k < idx ? ' is-done' : ''}"><span class="step-dot" aria-hidden="true"></span>${esc(
              t(`queue.${st}`, null, lang)
            )}</li>`
        )
        .join('');
      el.ownerQueue.innerHTML = `<p class="owner-queue-line">
          <span>${esc(t('queue.ticketNo', null, lang))} <strong>${esc(q.no)}</strong></span>
          <span>${esc(t('queue.ahead', null, lang))} <strong>${q.ahead}</strong></span>
        </p>
        <ol class="steps">${chips}</ol>
        <button class="btn btn-primary btn-small owner-queue-btn" type="button" data-owner-qact="advance">${esc(
          t(last ? 'owner.finish' : 'owner.nextStep', null, lang)
        )}</button>`;
    }
  }

  // 到店人数：− / ＋ 调整此刻在店人数
  if (el.ownerPeople) {
    const people = peopleCount(now);
    el.ownerPeople.innerHTML = `<button class="people-btn" type="button" data-people-step="-1" aria-label="−">−</button>
      <strong class="people-val">${people}</strong>
      <button class="people-btn" type="button" data-people-step="1" aria-label="＋">＋</button>`;
  }

  // 座位预约列表（顾客端预约实时同步）
  if (el.ownerBookings) {
    const bks = getBookings();
    if (!bks.length) {
      el.ownerBookings.innerHTML = `<p class="owner-hint">${esc(t('manage.bookingsNone', null, lang))}</p>`;
    } else {
      el.ownerBookings.innerHTML = `<ul class="owner-bk-list">${bks
        .map(
          (b) =>
            `<li class="owner-bk"><span>${b.date.slice(5).replace('-', '/')} · ${String(Number(b.seatId.slice(1))).padStart(2, '0')} 号 · ${esc(
              b.from
            )}–${esc(b.to)}${b.name ? ` · ${esc(b.name)}` : ''}</span><button class="btn btn-ghost btn-small owner-item-btn" type="button" data-owner-bk-del="${esc(
              b.id
            )}">${esc(t('manage.delete', null, lang))}</button></li>`
        )
        .join('')}</ul>`;
    }
  }

  // 会话提示
  if (el.ownerSession) {
    const end = roleExpiresAt() || new Date(now.getTime() + ROLE_TTL_MS);
    el.ownerSession.textContent = t('owner.session', { time: clock.formatHM(end) }, lang);
  }

  el.ownerPanel.hidden = false;
}

function renderLens() {
  if (!el.lensRole) return;
  const lang = getLang();
  const role = currentRole();
  const now = clock.now();
  const p = clock.period(now);
  const visits = store.get(KEYS.visits, null);
  const count = visits && visits.count ? visits.count : 1;
  const identityKey = count >= 5 ? 'mine.neighbor' : count >= 2 ? 'mine.regular' : 'mine.guest';

  el.lensRole.textContent = t(role === 'owner' ? 'view.owner' : 'view.guest', null, lang);
  el.lensRole.dataset.role = role;
  el.lensIdentity.textContent = t(identityKey, null, lang);
  el.lensTime.textContent = p ? t(`period.${p.key}`, null, lang) : t('status.closed', null, lang);

  let hintKey = 'view.hintGuest';
  if (role === 'owner') hintKey = 'view.ownerHint';
  else if (count >= 5) hintKey = 'view.hintNeighbor';
  else if (count >= 2) hintKey = 'view.hintRegular';
  el.lensHint.textContent = t(hintKey, null, lang);

  el.lensPick.textContent = t(p ? `pick.${p.key}` : 'pick.closed', null, lang);

  $$('.owner-jump').forEach((a) => {
    a.hidden = role !== 'owner';
  });
  if (el.optGuest) el.optGuest.setAttribute('aria-checked', String(role === 'guest'));
  if (el.optOwner) el.optOwner.setAttribute('aria-checked', String(role === 'owner'));
  if (el.brandDropNow) el.brandDropNow.textContent = `${t(identityKey, null, lang)} · ${el.lensTime.textContent}`;
  if (typeof document !== 'undefined') document.documentElement.dataset.role = role;

  renderOwnerPanel(role);
}

function setBrandDrop(open) {
  if (!el.brandDrop || !el.brandBtn) return;
  el.brandDrop.hidden = !open;
  el.brandBtn.setAttribute('aria-expanded', String(open));
}

function bindLens() {
  if (!el.brandBtn || !el.brandDrop) return;
  const ownerAccount = String((roles && roles.owner && roles.owner.account) || '').trim().toLowerCase();

  // 左上角 CAFFÈ：点击展开视角选项
  el.brandBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setBrandDrop(el.brandDrop.hidden);
  });

  document.addEventListener('click', (e) => {
    if (el.brandDrop.hidden) return;
    if (!e.target.closest('.brand-menu')) setBrandDrop(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && el.brandDrop && !el.brandDrop.hidden) {
      setBrandDrop(false);
      el.brandBtn.focus();
    }
  });

  function openAdmin() {
    if (el.adminError) el.adminError.hidden = true;
    if (el.adminInput) el.adminInput.value = '';
    if (el.adminDialog && typeof el.adminDialog.showModal === 'function') el.adminDialog.showModal();
    else if (el.adminDialog) el.adminDialog.setAttribute('open', '');
    setTimeout(() => {
      if (el.adminInput) el.adminInput.focus();
    }, 30);
  }

  if (el.optGuest) {
    el.optGuest.addEventListener('click', () => {
      setBrandDrop(false);
      if (currentRole() === 'owner') {
        logoutOwner();
        renderLens();
      }
    });
  }

  if (el.optOwner) {
    el.optOwner.addEventListener('click', () => {
      setBrandDrop(false);
      if (currentRole() === 'owner') return;
      openAdmin();
    });
  }

  if (el.adminCancel) {
    el.adminCancel.addEventListener('click', () => {
      if (!el.adminDialog) return;
      if (typeof el.adminDialog.close === 'function') el.adminDialog.close();
      else el.adminDialog.removeAttribute('open');
    });
  }

  if (el.adminForm) {
    el.adminForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = String((el.adminInput && el.adminInput.value) || '').trim().toLowerCase();
      if (val && val === ownerAccount) {
        loginOwner();
        if (el.adminDialog && typeof el.adminDialog.close === 'function') el.adminDialog.close();
        renderLens();
        // 「跳转」：进入店主视角后滚到今日盘点
        const nowSec = document.getElementById('now');
        if (nowSec && typeof nowSec.scrollIntoView === 'function') {
          nowSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } else {
        if (el.adminError) {
          el.adminError.hidden = false;
          el.adminError.textContent = t('admin.wrong');
        }
        if (el.adminInput) el.adminInput.focus();
      }
    });
  }
}

/* ---------- 弹窗开关 ---------- */
function showDialog(d) {
  if (!d) return;
  if (typeof d.showModal === 'function') d.showModal();
  else d.setAttribute('open', '');
}

function closeDialog(d) {
  if (!d) return;
  if (typeof d.close === 'function') d.close();
  else d.removeAttribute('open');
}

/* ---------- 座位时间预约 ---------- */
const dayHoursOf = (d) => (d.getDay() === 0 ? hours.sunday : { open: hours.open, close: hours.close });
const pad2n = (n) => String(n).padStart(2, '0');

let bookSeatId = 's1';

function renderSeatPicker(selected) {
  if (!el.bookSeat) return;
  const lang = getLang();
  bookSeatId = selected;
  const list = seats(clock.now());
  el.bookSeat.innerHTML = list
    .map(
      (s) =>
        `<button type="button" class="seat-pick${s.id === selected ? ' is-on' : ''}" role="radio" aria-checked="${
          s.id === selected
        }" data-seat-pick="${s.id}" data-state="${esc(s.code)}"><span class="sp-no">${String(s.no).padStart(2, '0')}</span><span class="sp-state">${esc(
          t(`seat.${s.code}`, null, lang)
        )}</span></button>`
    )
    .join('');
}

function openBookDialog(preselect) {
  if (!el.bookDialog) return;
  const now = clock.now();
  const lang = getLang();
  const list = seats(now);
  const firstFree = list.find((s) => s.code === 'free');
  const chosen = preselect && list.some((s) => s.id === preselect) ? preselect : firstFree ? firstFree.id : 's1';
  renderSeatPicker(chosen);
  const dh = dayHoursOf(now);
  const openM = clock.toMinutes(dh.open);
  const closeM = clock.toMinutes(dh.close);
  let day = todayISO(now);
  let slot = Math.ceil((clock.minutesOfDay(now) + 1) / 30) * 30;
  if (slot < openM) slot = openM;
  if (slot + 60 > closeM) {
    const tm = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 10, 0, 0);
    day = todayISO(tm);
    slot = clock.toMinutes(dayHoursOf(tm).open);
  }
  if (el.bookDate) {
    el.bookDate.value = day;
    el.bookDate.min = todayISO(now);
  }
  if (el.bookTime) el.bookTime.value = `${pad2n(Math.floor(slot / 60))}:${pad2n(slot % 60)}`;
  if (el.bookName) el.bookName.value = '';
  if (el.bookError) el.bookError.hidden = true;
  showDialog(el.bookDialog);
}

function bindBook() {
  if (el.bookOpen) el.bookOpen.addEventListener('click', () => openBookDialog());
  // 点座位卡直接打开预约弹窗并选中该座位
  if (el.seats) {
    el.seats.addEventListener('click', (e) => {
      const li = e.target.closest('.seat');
      if (li && li.dataset.seat) openBookDialog(li.dataset.seat);
    });
  }
  if (el.bookSeat) {
    el.bookSeat.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-seat-pick]');
      if (!btn) return;
      renderSeatPicker(btn.dataset.seatPick);
    });
  }
  if (el.bookCancel) el.bookCancel.addEventListener('click', () => closeDialog(el.bookDialog));
  if (el.bookForm) {
    el.bookForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const res = addBooking({
        seatId: bookSeatId || '',
        date: el.bookDate ? el.bookDate.value : '',
        from: el.bookTime ? el.bookTime.value : '',
        minutes: el.bookLen ? Number(el.bookLen.value) : 60,
        name: el.bookName ? el.bookName.value : ''
      });
      if (!res.ok) {
        const key = res.reason === 'conflict' ? 'seat.bookConflict' : res.reason === 'past' ? 'seat.bookPast' : 'seat.bookInvalid';
        if (el.bookError) {
          el.bookError.hidden = false;
          el.bookError.textContent = t(key);
        }
        return;
      }
      closeDialog(el.bookDialog);
      renderNow();
      renderLens();
    });
  }
}

function bindOwner() {
  if (!el.ownerPanel) return;
  el.ownerPanel.addEventListener('click', (e) => {
    const stepBtn = e.target.closest('[data-people-step]');
    if (stepBtn) {
      const cur = peopleCount(clock.now());
      const next = Math.min(8, Math.max(0, cur + Number(stepBtn.dataset.peopleStep || 0)));
      store.set('ownerPeople', { day: clock.dateKey(), count: next });
      renderNow();
      renderOwnerPanel(currentRole());
      return;
    }
    const stockBtn = e.target.closest('[data-owner-stock]');
    if (stockBtn) {
      const id = stockBtn.dataset.ownerStock;
      const act = stockBtn.dataset.ownerAct;
      const map = ownerStockMap();
      map[id] = act === 'restore' ? 'available' : 'soldOut';
      saveOwnerStock(map);
      renderCards();
      renderOwnerPanel(currentRole());
      return;
    }

    const qBtn = e.target.closest('[data-owner-qact]');
    if (qBtn) {
      const q = queue(clock.now());
      const st = ownerQueueState();
      const idx = Math.max(0, q.steps.indexOf(q.step));
      if (idx >= q.steps.length - 1) saveOwnerQueue({ done: st.done + 1, step: 0 });
      else saveOwnerQueue({ done: st.done, step: idx + 1 });
      renderNow();
      renderLens();
      renderOwnerPanel(currentRole());
      return;
    }

    if (e.target.closest('[data-slot="owner-reset"]')) {
      store.remove('ownerStock');
      store.remove('ownerQueue');
      store.remove('ownerPeople');
      store.remove('ownerSeats');
      renderCards();
      renderNow();
      renderLens();
      renderOwnerPanel(currentRole());
      return;
    }

    const bkDel = e.target.closest('[data-owner-bk-del]');
    if (bkDel) {
      removeBooking(bkDel.dataset.ownerBkDel);
      renderNow();
      renderLens();
      return;
    }

    if (e.target.closest('[data-slot="owner-logout"]')) {
      logoutOwner();
      renderCards();
      renderNow();
      renderLens();
      return;
    }
  });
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
      renderMine();
      return;
    }
    const favBtn = e.target.closest('[data-fav]');
    if (favBtn) {
      toggleFav(favBtn, favBtn.dataset.fav);
      renderMine();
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

  if (el.visitCopy) {
    el.visitCopy.addEventListener('click', async () => {
      const ok = await copyText(nameIn(place.address, getLang()));
      el.visitCopy.textContent = ok ? '✓' : '—';
      clearTimeout(el.visitCopy._t);
      el.visitCopy._t = setTimeout(() => {
        el.visitCopy.textContent = t('visit.copyAddress');
      }, 1200);
    });
  }

  if (el.eventsList) {
    el.eventsList.addEventListener('click', (e) => {
      const li = e.target.closest('.event');
      if (!li) return;
      const id = li.dataset.event;
      if (id && markEventSeen(id)) renderEvents();
    });
  }

  // 语言变化后，所有由 JS 渲染的文字一起刷新
  document.addEventListener('cafe:langchange', () => {
    syncLangButtons();
    syncDocMeta();
    renderStatus();
    renderNow();
    renderVisit();
    renderStory();
    renderEvents();
    renderLens();
    if (ui.menu) {
      renderWelcome();
      renderTabs();
      renderCards();
    }
    renderMine();
  });
}

/* ---------- 启动 ---------- */
async function init() {
  // 菜单先发请求，与 i18n / 主题初始化并行，让首屏卡片尽早出现
  const menuP = loadMenu().catch(() => null);
  await initI18n();
  initAtmosphere();
  initTypeface();
  updateTicketBadge();
  syncLangButtons();
  syncDocMeta();
  trackVisit();
  renderStatus();
  renderNow();
  renderVisit();
  renderMine();
  renderLens();
  bindEvents();
  bindClear();
  bindLens();
  bindOwner();
  bindBook();

  // 另一个标签页里改了管理台 → 首页实时跟上
  window.addEventListener('storage', (e) => {
    if (!e.key || !e.key.startsWith('cafe.v1.')) return;
    if (e.key === 'cafe.v1.role' || e.key === 'cafe.v1.roleAt') {
      renderLens();
      return;
    }
    if (e.key === 'cafe.v1.ownerMenu' || e.key === 'cafe.v1.ownerStock') {
      refreshMenu().then(() => {
        if (!ui.menu) return;
        renderWelcome();
        renderTabs();
        renderCards();
        renderMine();
        renderLens();
      });
      return;
    }
    if (e.key === 'cafe.v1.ownerEvents') {
      refreshEvents().then(() => renderEvents());
      return;
    }
    if (e.key === 'cafe.v1.ownerSeats' || e.key === 'cafe.v1.ownerPeople' || e.key === 'cafe.v1.ownerQueue' || e.key === 'cafe.v1.seatBookings') {
      renderNow();
      renderLens();
    }
    if (e.key === 'cafe.v1.orders') renderLens();
  });

  try {
    const baseMenu = await menuP;
    if (!baseMenu) throw new Error('menu unavailable');
    ui.menu = effectiveMenu(baseMenu);
    el.loading.hidden = true;
    renderWelcome();
    renderTabs();
    renderCards();
    renderMine();
    renderLens();
  } catch (err) {
    // 没有数据也没有快照：交给「此刻客人有点多」错误页兜底
    const busy = new URL('errors/busy.html', document.baseURI);
    busy.searchParams.set('sec', '20');
    busy.searchParams.set('lang', getLang());
    location.assign(busy.href);
    return;
  }

  // 故事与活动（失败不阻塞页面，显示占位提示）
  try {
    const [stories, events] = await Promise.all([loadStories(), loadEvents()]);
    ui.stories = stories;
    ui.events = effectiveEvents(events);
  } catch (err) {
    ui.stories = null;
    ui.events = null;
  }
  renderStory();
  renderEvents();

  // 状态条与「此刻的店」每 30 秒刷新；卡片状态每分钟刷新一次（跨时段/配额日切时自动跟上）
  setInterval(() => {
    renderStatus();
    renderNow();
  }, 30000);
  setInterval(() => {
    if (ui.menu) renderCards();
    renderMine();
    renderLens();
  }, 60000);
}

// 断网时直接切到离线错误页（离线页会展示上次的快照）
window.addEventListener('offline', () => {
  if (/\/errors\//.test(location.pathname)) return;
  const off = new URL('errors/offline.html', document.baseURI);
  off.searchParams.set('lang', getLang());
  location.assign(off.href);
});

init();
