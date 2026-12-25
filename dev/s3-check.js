// dev/s3-check.js —— S3 底座自检页逻辑（只在开发时使用）
import clock from '../src/core/clock.js';
import { dayKey, rngFor } from '../src/core/seed.js';
import store, { PREFIX, isPersistent } from '../src/core/store.js';
import { itemState, quotaLeft } from '../src/core/rules.js';
import { initI18n, setLang, t, getLang, defaultCurrency } from '../src/core/i18n.js';
import {
  trackVisit,
  recentEvents,
  logEvent,
  saveSnapshot,
  loadSnapshot,
  fetchWithCache,
  clearSnapshots
} from '../src/core/cache.js';

const $ = (s) => document.querySelector(s);
const json = (v) => JSON.stringify(v, null, 2);

/* ---------- 模拟时间：找一个周四 / 周日 ---------- */

function thursday(h, m) {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  const diff = (4 - d.getDay() + 7) % 7; // 4 = 周四
  d.setDate(d.getDate() + diff);
  return d;
}

function sunday(h, m) {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  const diff = (7 - d.getDay()) % 7; // 0 = 周日
  d.setDate(d.getDate() + diff);
  return d;
}

/* ---------- 1 时钟 ---------- */

function showClock() {
  const now = clock.now();
  $('#clock-out').textContent = json({
    now: now.toString(),
    星期: now.getDay(),
    dateKey: clock.dateKey(now),
    hm: clock.formatHM(now),
    status: clock.status(now),
    period: clock.period(now),
    nextOpening: clock.nextOpening(now)
  });
}

document.querySelectorAll('[data-mock]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const v = btn.dataset.mock;
    if (v === 'now') clock.setNow(null);
    else if (v.startsWith('th-')) {
      const [h, m] = v.slice(3).split(':').map(Number);
      clock.setNow(thursday(h, m));
    } else if (v.startsWith('sun-')) {
      const [h, m] = v.slice(4).split(':').map(Number);
      clock.setNow(sunday(h, m));
    }
    showClock();
    showSeed();
    renderRules();
  });
});

/* ---------- 2 种子 ---------- */

function showSeed() {
  const d = clock.now();
  const a = rngFor('demo', d);
  const b = rngFor('demo', d);
  const first = Array.from({ length: 5 }, () => Number(a.next().toFixed(4)));
  const second = Array.from({ length: 5 }, () => Number(b.next().toFixed(4)));
  $('#seed-out').textContent = json({
    dayKey: dayKey(d),
    seed: a.seed,
    first5: first,
    同一天两次生成一致: JSON.stringify(first) === JSON.stringify(second),
    cornetto_今日剩余: rngFor('quota:cornetto', d).int(0, 30)
  });
}

/* ---------- 3 存储 ---------- */

function showStore() {
  $('#store-out').textContent = json({
    持久可用: isPersistent(),
    前缀: PREFIX,
    keys: store.keys(),
    demo: store.get('demo', '(未写入)'),
    'demo.short（1.5 秒过期）': store.get('demo.short', '(已过期或未写入)'),
    lang: store.get('lang', '(未设置)')
  });
}

$('#st-write').addEventListener('click', () => {
  store.set('demo', { at: new Date().toISOString(), ok: true });
  showStore();
});
$('#st-ttl').addEventListener('click', () => {
  store.set('demo.short', '只活 1.5 秒', { ttl: 1500 });
  showStore();
  setTimeout(showStore, 1800);
});
$('#st-read').addEventListener('click', showStore);
$('#st-clear').addEventListener('click', () => {
  store.clearAll();
  showStore();
  showCache();
});

/* ---------- 4 规则 ---------- */

let menu = null;

async function loadMenu() {
  try {
    const res = await fetch(new URL('../data/menu.json', import.meta.url));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    menu = await res.json();
  } catch (e) {
    $('#rules-out').textContent = '读取 menu.json 失败：' + e.message;
  }
}

function renderRules() {
  if (!menu) return;
  const d = clock.now();
  const summary = {};
  const lines = menu.items.map((it) => {
    const s = itemState(it, d);
    summary[s.code] = (summary[s.code] || 0) + 1;
    const rest = s.quotaLeft === null ? '-' : s.quotaLeft;
    return `${String(it.no).padStart(2, ' ')}  ${it.id.padEnd(12)}  ${s.code.padEnd(17)}  剩余=${rest}`;
  });
  $('#rules-out').textContent =
    `模拟时间：${clock.formatHM(d)}  ${clock.dateKey(d)}\n` +
    `状态汇总：${json(summary)}\n\n` +
    lines.join('\n');
}

/* ---------- 5 语言 ---------- */

function showI18n() {
  const lang = getLang();
  $('#i18n-out').textContent = json({
    lang,
    htmlLang: document.documentElement.lang,
    默认币种: defaultCurrency(lang),
    'status.open': t('status.open'),
    'menu.quotaLeft{n:3}': t('menu.quotaLeft', { n: 3 }),
    'error.busyBody{sec:30}': t('error.busyBody', { sec: 30 }),
    'status.closedHint{open:"07:00"}': t('status.closedHint', { open: '07:00' })
  });
  document
    .querySelectorAll('#lang-btns [data-lang]')
    .forEach((b) => b.classList.toggle('is-active', b.dataset.lang === lang));
}

document.querySelectorAll('#lang-btns [data-lang]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    await setLang(btn.dataset.lang);
    showI18n();
  });
});

/* ---------- 6 缓存 ---------- */

function showCache() {
  $('#cache-out').textContent = json({
    visits: store.get('visits', null),
    events: recentEvents(5),
    menuSnapshot: loadSnapshot('menu') ? '已缓存' : '无'
  });
}

$('#cache-visit').addEventListener('click', () => {
  trackVisit();
  showCache();
});
$('#cache-event').addEventListener('click', () => {
  logEvent('demo', { note: '手动记录' });
  showCache();
});
$('#cache-load').addEventListener('click', async () => {
  const r = await fetchWithCache(new URL('../data/menu.json', import.meta.url), { name: 'menu' });
  $('#cache-out').textContent = json({
    source: r.source,
    items: r.data ? r.data.items.length : 0,
    visits: store.get('visits', null),
    events: recentEvents(5),
    menuSnapshot: loadSnapshot('menu') ? '已缓存' : '无'
  });
});
$('#cache-clear').addEventListener('click', () => {
  clearSnapshots();
  showCache();
});

/* ---------- 启动 ---------- */

async function main() {
  await initI18n();
  trackVisit();
  showClock();
  showSeed();
  showStore();
  showCache();
  showI18n();
  await loadMenu();
  renderRules();
  document.addEventListener('cafe:langchange', () => showI18n());
}

main().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<pre style="margin:16px;background:#7f3418;color:#fff">启动失败：${e.message}</pre>`
  );
});
