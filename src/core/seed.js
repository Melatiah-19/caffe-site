// src/core/seed.js
// 按「日期 + 命名空间」生成稳定的伪随机数
// 约定：同一日刷新页面，结果不变；换一天，结果自动变。

const pad2 = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD'（按本地时间） */
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** FNV-1a 32 位哈希：把字符串压成一个 uint32 种子 */
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32：小而稳的伪随机数发生器，返回 [0, 1) */
export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 取当日某命名空间的随机数工具
 * @param {string} namespace 例如 'quota:cornetto'、'seat:bar-1'
 * @param {Date} date
 */
export function rngFor(namespace, date = new Date()) {
  const seed = hashString(`${dayKey(date)}::${namespace}`);
  const next = mulberry32(seed);

  return {
    seed,
    next,
    /** [min, max) 之间的浮点数 */
    float(min = 0, max = 1) {
      return min + next() * (max - min);
    },
    /** [min, max] 之间的整数 */
    int(min, max) {
      return Math.floor(next() * (max - min + 1)) + min;
    },
    /** 数组里挑一个 */
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    /** 以概率 p 返回 true */
    bool(p = 0.5) {
      return next() < p;
    },
    /** 返回洗牌后的新数组（不改原数组） */
    shuffle(arr) {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
  };
}

const seed = { dayKey, hashString, mulberry32, rngFor };
export default seed;
