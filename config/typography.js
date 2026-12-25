// config/typography.js
// ────────────────────────────────────────────────────────────────
// 字体（花体）接口：想加 / 换字体，在这里加一条，再到 styles/typography.css 写对应规则；
// 或者最省事：直接改 styles/tokens.css 里的 --font-script 那一行（换成自托管花体 woff2）。
//   · id       写到 <html data-typeface="id">
//   · serif    默认（不改任何东西）
//   · script   花体：--font-serif 换成 --font-script
// ────────────────────────────────────────────────────────────────
export default {
  default: 'serif',
  typefaces: [
    { id: 'serif', name: { zh: '衬线（默认）', en: 'Serif (default)', it: 'Graziato (predefinito)' } },
    { id: 'script', name: { zh: '花体', en: 'Script', it: 'Corsivo' } }

    // 新增示例：
    // { id: 'kai', name: { zh: '楷体', en: 'Kai', it: 'Kai' } },
  ]
};
