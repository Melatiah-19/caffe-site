# MAINTENANCE · 维护指南

## 1. 改菜单

两种方式：

1. **店主管理台（推荐）**：点 `CAFFÈ` → 店主 → 输入 `owner` → 「管理菜单」→ 增 / 删 / 改，保存即生效。
   改动存在浏览器 `cafe.v1.ownerMenu`，只影响当前浏览器。
2. **改源数据**：编辑 `data/menu.json`（22 项，改完刷新）。字段：`id / no / category / name{zh,en,it} / price / desc{...} / tags / window / quota / scale / pairing / image / imageAlt / hidden / note`。
   如需永久生效给所有访客，同时改 `data/menu.json` 并在 `index.html` 中重新内联（见第 8 节）。

## 2. 改活动与故事

- `data/events.json`：`events[]`（`id / title / desc / when{days,from,to,text} / isNew / signup`）。
- `data/stories.json`：`chapters[]`（年份 + 三语标题正文）、`characters[]`、`regularQuote`。
- 也可在管理台「活动」里直接添加 / 删除（存 `cafe.v1.ownerEvents`）。

## 3. 改营业时间、汇率、地址

- `config/hours.js`：周内 07:00–20:00，周日 08:00–14:00，午休 15:00–16:30，特殊停业日 `closedDates`。
- `config/currency.js`：基准 CNY，USD / EUR 汇率与小数位，`byLang` 决定默认币种。
- `config/place.js`：地址、电话、高德地图外链（目前是占位）。

## 4. 改文案（三语）

- `data/i18n/zh.json`、`en.json`、`it.json`：每份 236 个 key，改的时候三份同步改，占位符 `{n}`、`{time}` 保持原样。
- 页面元素上的 `data-i18n="分区.键"` 对应字典里的值。

## 5. 店主账号

`config/roles.js` 中 `owner.account`（默认 `owner`，大小写不敏感）。这只是本地演示校验，不是真实登录。
登录态 12 小时（`cafe.v1.role` + `cafe.v1.roleAt`），过期需重新输入。

## 6. 主题与字体

- `config/atmosphere.js`：day / spring / summer / autumn / snow（12-01–02-28）/ christmas（12-20–12-26）；URL `?atmosphere=snow` 预览，`?atmosphere=auto` 恢复自动。
- `config/typography.js`：serif 默认，script 花体；`?typeface=script` 预览，`?typeface=auto` 恢复。

## 7. 图片规范

- 菜单原图放在 `assets/images/menu/`，800×800 WebP。
- 性能所需缩略图：`assets/images/menu/s/`（400w）与 `assets/images/menu/m/`（720w），文件名与主图一致。
- 新增菜品图建议同时生成三档：800 / 720 / 400，均为同名 `.webp`（可用 Squoosh 或 Pillow）。

## 8. ⚠️ index.html 内联内容（重要）

为性能，`index.html` 内联了：
- `styles/tokens.css` + `styles/base.css` + `styles/typography.css`
- 三份词典 `data/i18n/{zh,en,it}.json`（`<script id="i18n-xx" type="application/json">`）
- 菜单 `data/menu.json`（`<script id="menu-data" type="application/json">`）

**修改了这些源文件后，需要同步更新 index.html 里的内联块**，否则首页不生效。可让脚本重新拼接，或联系助手重新生成。其他页面（ticket / manage）仍从源文件加载。

## 9. 本地存储与重置

- 所有键以 `cafe.v1.` 开头（完整列表见 README）。
- 页面「我的 → 清除我的痕迹」会清掉全部 `cafe.v1.*`。
- 想只重置店主改动：在管理台或首页店主面板点「恢复今日默认 / 恢复默认菜单 / 恢复默认活动」。

## 10. 常见问题

| 现象 | 处理 |
| --- | --- |
| 页面空白 / 卡在「正在打开门……」 | 按 F12 看 Console 红字；常见是缺文件（404）或缓存旧 JS → Ctrl+F5 强刷 |
| 双击 index.html 打不开 | 必须用 Live Server 或 `python -m http.server` |
| 改 CSS / JSON 后首页没变化 | 是否只改了源文件没同步 index.html 内联块；或浏览器缓存 → Ctrl+F5 |
| 管理台改了但首页没同步 | 首页需在另一个标签页保持打开；地址不同则不会同步 |
| 编辑后的商品价格不对 | 价格是基准人民币，en/it 会按汇率换算显示 |
| 断网直接进离线页 | 正常行为（`offline` 事件触发跳转），联网后点「再试一次」 |
