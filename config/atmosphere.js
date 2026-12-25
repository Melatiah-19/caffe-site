// config/atmosphere.js
// ────────────────────────────────────────────────────────────────
// 列表底纹（光影）主题表：季节 / 节日主题随时在这里加减
//   · id      → 写到 <html data-atmosphere="id">，对应 styles/atmosphere.css 里的同名规则
//   · range   → 自动生效的日期区间（MM-DD，含首尾；可以是跨年的，如 ['12-01','02-28']）
//   · 从上往下匹配，先命中的生效（节日写在前面的、区间短的，会优先于季节）
//   · 没有 range 的主题（如 day）不会被自动选中，只能手动 / URL 指定
// 换节日：改 range 就行；新主题：在这里加一行，再到 atmosphere.css 里加一段同名样式。
// ────────────────────────────────────────────────────────────────
export default {
  default: 'day',
  themes: [
    { id: 'christmas', name: { zh: '圣诞', en: 'Christmas', it: 'Natale' }, range: ['12-20', '12-26'] },
    { id: 'spring', name: { zh: '春', en: 'Spring', it: 'Primavera' }, range: ['03-01', '05-20'] },
    { id: 'summer', name: { zh: '夏', en: 'Summer', it: 'Estate' }, range: ['06-01', '08-31'] },
    { id: 'autumn', name: { zh: '秋', en: 'Autumn', it: 'Autunno' }, range: ['09-01', '11-30'] },
    { id: 'snow', name: { zh: '冬 · 雪花', en: 'Winter · Snow', it: 'Inverno · Neve' }, range: ['12-01', '02-28'] },
    { id: 'day', name: { zh: '素日', en: 'Everyday', it: 'Ogni giorno' } }

    // 新增节日示例（复制这行，换 id / range，并在 atmosphere.css 里加同名规则）：
    // { id: 'valentino', name: { zh: '情人节', en: "Valentine's", it: 'San Valentino' }, range: ['02-13', '02-15'] },
  ]
};
