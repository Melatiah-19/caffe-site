// errors/error.js —— 错误页脚本（离线 / 拥挤 / 404）
// 文案与主站 i18n 的 error.* 保持一致；页面类型由 <body data-error="..."> 指定。
// 语言优先级：URL ?lang= > 上次保存的 cafe.v1.lang > 浏览器语言 > 中文

const DICT = {
  notFound: {
    zh: {
      code: '404',
      title: '这扇门后面什么都没有',
      body: '回到门口去吧。',
      primary: '回到首页',
      retry: '再试一次',
      ready: ''
    },
    en: {
      code: '404',
      title: 'Nothing behind this door',
      body: "Let's head back to the entrance.",
      primary: 'Back to the entrance',
      retry: 'Try again',
      ready: ''
    },
    it: {
      code: '404',
      title: "Dietro questa porta non c'è niente",
      body: "Torniamo all'ingresso.",
      primary: "Torna all'ingresso",
      retry: 'Riprova',
      ready: ''
    }
  },
  offline: {
    zh: {
      code: 'OFFLINE',
      title: '网络断了，店还开着',
      body: '下面是你上次看到的菜单，地址与营业时间仍然有效。',
      primary: '回到首页',
      retry: '再试一次',
      ready: ''
    },
    en: {
      code: 'OFFLINE',
      title: 'The connection dropped — the café is still open',
      body: "Here's the menu you saw last time. The address and hours still apply.",
      primary: 'Back to the entrance',
      retry: 'Try again',
      ready: ''
    },
    it: {
      code: 'OFFLINE',
      title: 'La connessione è caduta — il caffè è ancora aperto',
      body: "Ecco il menù che hai visto l'ultima volta. Indirizzo e orari valgono ancora.",
      primary: "Torna all'ingresso",
      retry: 'Riprova',
      ready: ''
    }
  },
  busy: {
    zh: {
      code: 'BUSY',
      title: '此刻客人有点多',
      body: '预计 {sec} 秒后轮到你。',
      primary: '先看菜单',
      retry: '再试一次',
      ready: '轮到你了，请进。'
    },
    en: {
      code: 'BUSY',
      title: 'A lot of guests right now',
      body: 'Your turn in about {sec} seconds.',
      primary: 'Browse the menu',
      retry: 'Try again',
      ready: "It's your turn — come on in."
    },
    it: {
      code: 'BUSY',
      title: 'C’è un po’ di ressa adesso',
      body: 'Tocca a te tra circa {sec} secondi.',
      primary: 'Dai un’occhiata al menù',
      retry: 'Riprova',
      ready: 'Tocca a te, entra pure.'
    }
  }
};

// 根目录 404.html 与 errors/*.html 共用同一份脚本：按当前路径决定回首页的相对路径
const ROOT = /\/errors\//.test(location.pathname) ? '../' : '';
const ACTIONS = {
  notFound: { primaryHref: `${ROOT}index.html`, retry: false },
  offline: { primaryHref: `${ROOT}index.html`, retry: true },
  busy: { primaryHref: `${ROOT}index.html#menu`, retry: true }
};

const VALID = ['zh', 'en', 'it'];
const HTML_LANG = { zh: 'zh-CN', en: 'en-US', it: 'it-IT' };
const DEFAULT = 'zh';
const STORE_LANG_KEY = 'cafe.v1.lang';

function savedLang() {
  try {
    const raw = localStorage.getItem(STORE_LANG_KEY);
    if (!raw) return null;
    let v = raw;
    try {
      const box = JSON.parse(raw);
      if (box && typeof box === 'object' && 'v' in box) v = box.v;
    } catch {
      /* 裸字符串也能读 */
    }
    return VALID.includes(v) ? v : null;
  } catch {
    return null;
  }
}

function saveLang(lang) {
  try {
    localStorage.setItem(STORE_LANG_KEY, JSON.stringify({ v: lang, t: Date.now(), exp: null }));
  } catch {
    /* 隐私模式写不了就算了 */
  }
}

function queryParam(name) {
  try {
    return new URLSearchParams(location.search).get(name);
  } catch {
    return null;
  }
}

function detectLang() {
  const q = queryParam('lang');
  if (VALID.includes(q)) return q;
  const s = savedLang();
  if (s) return s;
  const nav = (navigator.language || 'zh').slice(0, 2).toLowerCase();
  return VALID.includes(nav) ? nav : DEFAULT;
}

const type = document.body.dataset.error || 'notFound';
const dict = DICT[type] || DICT.notFound;
const act = ACTIONS[type] || ACTIONS.notFound;
let lang = detectLang();
let sec = Math.max(0, parseInt(queryParam('sec') || '30', 10) || 30);
let timer = null;

function slot(name) {
  return document.querySelector(`[data-slot="${name}"]`);
}

function render() {
  const m = dict[lang] || dict[DEFAULT];
  document.documentElement.lang = HTML_LANG[lang] || 'zh-CN';
  document.title = `${m.code} · ${m.title}`;

  const code = slot('code');
  const title = slot('title');
  const body = slot('body');
  const primary = slot('primary');
  const retry = slot('retry');

  if (code) code.textContent = m.code;
  if (title) title.textContent = m.title;
  if (body) {
    const text = type === 'busy' && sec <= 0 ? m.ready : m.body.replace('{sec}', String(sec));
    body.textContent = text;
  }
  if (primary) {
    primary.textContent = m.primary;
    primary.setAttribute('href', act.primaryHref);
  }
  if (retry) {
    retry.hidden = !act.retry;
    retry.textContent = m.retry;
  }
  document.querySelectorAll('[data-lang-btn]').forEach((b) => {
    const active = b.dataset.langBtn === lang;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}

function switchLang(next) {
  lang = VALID.includes(next) ? next : DEFAULT;
  saveLang(lang);
  render();
}

document.querySelectorAll('[data-lang-btn]').forEach((b) => {
  b.addEventListener('click', () => switchLang(b.dataset.langBtn));
});

const retryBtn = slot('retry');
if (retryBtn) retryBtn.addEventListener('click', () => location.reload());

if (type === 'busy' && sec > 0) {
  timer = setInterval(() => {
    sec -= 1;
    if (sec <= 0) {
      sec = 0;
      clearInterval(timer);
      timer = null;
    }
    render();
  }, 1000);
}

render();
