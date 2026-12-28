# TOOLS · 统一工具标准使用情况

| 编号 | 工具 | 实际使用 |
| --- | --- | --- |
| U01 | VS Code + Live Server + Prettier | 开发与本地预览（`127.0.0.1:5500`） |
| U02 | Microsoft Edge + DevTools | 调试、F12 控制台、手机模拟 |
| U03 | Git + GitHub（私有仓库 `caffe-site`） | 版本管理与推送 |
| U04 | 原生 HTML5 / CSS3 / JS（ES Modules） | 无框架、无构建、无 Node 运行时 |
| U05 | 三语对照表 | 已体现在 `data/i18n/*.json` |
| U06 | DeepL / AI + 人工校对 | 三语文案校对 |
| U07 | 系统字体栈 + 花体字体接口 | 未引入外部字体文件；`config/typography.js` 提供 script 选项 |
| U08 | Lucide SVG 内联 | 顶栏收银机、心形、加号等图标为内联 SVG |
| U09 | WebP 图片 | 22 张菜单图 800×800，另有 720w / 400w 变体 |
| U10 | 高德地图外链 | 「在图中打开」按钮（`config/place.js`） |
| U11 | 金数据表单 | 占位：活动报名 `signup.url` 目前为空，显示说明文案 |
| U12 | Cloudflare Pages | 部署目标（构建命令留空、输出目录 `/`） |
| U13 | Lighthouse | 移动端：Performance 99 / Accessibility 100 / Best Practices 100 / SEO 100 |
| U14 | 分享预览图 1200×630 | `assets/og/og-cover.jpg` |
| U15 | Markdown 五件套 | README / ROADMAP / MAINTENANCE / TOOLS / CHANGELOG |
| U16 | 手机真机 | 已用 390px 视口模拟验证；建议上线后真机再走一遍 |
