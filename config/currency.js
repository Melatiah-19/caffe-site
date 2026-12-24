// 币种显示配置：价格数据统一以 CNY 存储，显示时按语言换算
export default {
  base: 'CNY',
  symbol: { CNY: '¥', USD: '$', EUR: '€' },
  rate: { CNY: 1, USD: 0.14, EUR: 0.13 }, // 1 CNY = ?
  decimals: { CNY: 0, USD: 1, EUR: 1 },
  locale: { zh: 'zh-CN', en: 'en-US', it: 'it-IT' },
  byLang: { zh: 'CNY', en: 'USD', it: 'EUR' }, // 语言 -> 默认币种
  round: 0.1 // 换算后取到 0.1
};
