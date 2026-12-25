// src/core/price.js
// 价格换算与格式化：菜单价格统一以 CNY（config/currency.js 的 base）存储，
// 显示时按当前语言对应的币种换算（zh→CNY / en→USD / it→EUR）。
import currency from '../../config/currency.js';

/** 语言 -> 默认币种（读取 config/currency.js 的 byLang） */
export function currencyForLang(lang = 'zh') {
  return (currency.byLang && currency.byLang[lang]) || currency.base || 'CNY';
}

/** 把 CNY 金额换算成目标币种，并按 currency.round 取整（默认 0.1） */
export function convert(amountCny, code) {
  const rate = currency.rate[code] ?? 1;
  const step = currency.round || 0.1;
  const raw = Number(amountCny) * rate;
  return Math.round(raw / step) * step;
}

/** 格式化价格：formatPrice(18, 'zh') -> '¥18'；formatPrice(18, 'en') -> '$2.5' */
export function formatPrice(amountCny, lang = 'zh', code = null) {
  const cur = code || currencyForLang(lang);
  const value = convert(amountCny, cur);
  const decimals = currency.decimals[cur] ?? 0;
  const locale = (currency.locale && currency.locale[lang]) || 'zh-CN';
  const symbol = (currency.symbol && currency.symbol[cur]) || '';
  const num = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(value);
  return `${symbol}${num}`;
}

const price = { currencyForLang, convert, formatPrice };
export default price;
