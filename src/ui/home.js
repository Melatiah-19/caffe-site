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
import { loadStories, loadEvents } from '../modules/content.js';
import place from '../../config/place.js';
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
  eventsList: $('[data-slot="events"]')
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
  bindEvents();
  bindClear();

  try {
    ui.menu = await loadMenu();
    el.loading.hidden = true;
    renderWelcome();
    renderTabs();
    renderCards();
    renderMine();
  } catch (err) {
    el.loading.hidden = true;
    el.error.hidden = false;
    el.error.textContent = t('error.moduleFail');
  }

  // 故事与活动（失败不阻塞页面，显示占位提示）
  try {
    const [stories, events] = await Promise.all([loadStories(), loadEvents()]);
    ui.stories = stories;
    ui.events = events;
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
  }, 60000);
}

init();
