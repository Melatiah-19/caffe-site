# CAFFÈ · 意式复古咖啡店官网

一段停顿，不是一场赶路。

纯静态、零后端、三语（中 / EN / IT）的虚构意式咖啡馆官网：菜单实时状态、此刻的店（虚拟座位与制作队列）、店主故事、到店信息、活动、小票收银台，以及只有店主能进的视角与管理台。

## 功能一览

- **菜单**：6 类 22 项，卡片 / 列表两种视图；按当日种子生成「供应中 / 仅剩少量 / 今日售罄 / 尚未供应 / 今日无」；收藏、加入小票、上次浏览记忆。
- **此刻的店**：8 个虚拟座位（空闲 / 有人 / 即将空出 / 已预订）、在店人数、制作队列（单号、前面还有、预计完成、四步工序）。
- **我的**：烘焙度身份（浅烘 · 初来 / 中烘 · 慢慢熟 / 深烘 · 老朋友）、集章、收藏、小票合计、清除痕迹。
- **故事 · 到店 · 活动**：三段店主故事与三位人物、地址电话与营业时间（含复制地址、高德外链）、三个活动与报名占位。
- **视角**：点左上角 `CAFFÈ` 展开下拉，在「顾客 / 店主」之间切换；顾客视角显示提示与此刻推荐，店主视角显示今日盘点。
- **店主系统**：演示账号 `owner`（`config/roles.js`，可改），正确登录后 12 小时内免重复登录；店主视角可改今日备货（标售罄/恢复）、推进制作队列、调到店人数。
- **店主管理台** `manage.html`：独立页面管理——商品增 / 删 / 改、座位实时切换有人/空闲、到店人数、活动增 / 删、恢复默认；改完另一个标签页的首页自动同步。
- **错误页**：根 `404.html`、`errors/offline.html`（断网自动跳转）、`errors/busy.html`（数据不可用兜底）；三语切换。
- **三语与币种**：中文 / English / Italiano，价格随语言切 ¥ / $ / €。
- **底纹与字体接口**：按日期自动切换 6 套氛围主题（`?atmosphere=snow` 等可预览）；支持花体字体（`?typeface=script`）。

## 技术栈

原生 HTML5 + CSS3 + JavaScript ES Modules：无框架、无构建、无依赖（U04）。
数据全部是仓库里的 JSON / JS 配置；用户侧状态存 `localStorage`（`cafe.v1.*` 前缀）。

## 本地运行

任选其一：

1. VS Code 安装 Live Server 插件 → 右键 `index.html` → Open with Live Server → `http://127.0.0.1:5500`。
2. 或在项目根目录执行 `python -m http.server 8765` → `http://127.0.0.1:8765`。

> 直接双击 `index.html` 以 `file://` 打开会因浏览器限制无法加载 ES Modules 与 JSON，请务必用本地服务器。

## 目录结构

```
index.html          首页
ticket.html         我的小票（收银台）
manage.html         店主管理台（需店主登录）
404.html            根 404 页
favicon.ico
styles/             tokens / base / app / sections / ticket / manage / atmosphere / typography
src/core/           clock 时钟 · seed 种子 · store 存储 · rules 规则 · i18n 多语 · cache 快照 · price 价格 · atmosphere 主题 · typeface 字体
src/modules/        menu 菜单 · now 座位队列 · content 故事活动 · ticket 小票 · owner 店主数据层
src/ui/             home 首页 · ticket 小票页 · manage 管理台
config/             hours 营业时间 · currency 汇率 · atmosphere 主题 · typography 字体 · place 地址电话 · roles 店主账号
data/               menu.json · events.json · stories.json · i18n/{zh,en,it}.json
assets/             images/menu（原图 800 + s/ 400w + m/ 720w）· icons · og
errors/             404 / offline / busy 错误页
dev/                s3-check.html 底座自检页
```

## 三语与币种

- 文案在 `data/i18n/{zh,en,it}.json`（每份 236 个 key），页面通过 `data-i18n` 应用。
- 默认语言取浏览器语言；切换后记住在 `cafe.v1.lang`。
- 价格基准为人民币，`config/currency.js` 里配置 USD / EUR 汇率，按语言自动换币。

## 店主与管理员账号

- 账号写在 `config/roles.js`，默认 **`owner`**（不区分大小写）。这只是本地演示校验，不是真实登录。
- 登录后 `cafe.v1.role` 12 小时有效；店主视角下首页各板块旁会出现「管理菜单 / 管理座位 / 管理活动」入口。
- 店主改过的今日内容（备货、队列、人数、座位、活动）按日期自动失效；商品与活动增删改长期保存在浏览器本地。

## 本地存储（localStorage）

| 键（前缀 `cafe.v1.`） | 用途 |
| --- | --- |
| `lang` / `currency` | 语言与币种 |
| `visits` / `lastSeen` / `eventsSeen` | 来访次数、上次浏览分类、已看活动 |
| `favorites` / `ticket` / `notes` | 收藏、小票、备注 |
| `events` | 行为日志（最多 30 条） |
| `role` / `roleAt` | 店主登录态（12 小时） |
| `ownerStock` / `ownerQueue` / `ownerPeople` / `ownerSeats` | 当日店主操作 |
| `ownerMenu` / `ownerEvents` | 商品与活动的增删改 |
| `ownerText` | 旧版页面文字覆盖（保留兼容） |
| `atmosphere` / `typeface` | 手动指定的主题 / 字体 |
| `cache.*` | 断网快照 |

「清除我的痕迹」会清空 `cafe.v1.*` 全部键（包括店主状态与修改）。

## 部署

线上地址（GitHub Pages）：<https://melatiah-19.github.io/caffe-site/>

推荐 Cloudflare Pages（U12）：

1. 推送到 GitHub（`main` 分支）。
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git → 选仓库。
3. Framework preset：None；Build command：留空；Build output directory：`/`。
4. 部署完成后，把 `index.html` 里 `og:image` / `twitter:image` 改成 `https://<你的域名>/assets/og/og-cover.jpg`，并补 `og:url`。

## 文档

- [ROADMAP.md](ROADMAP.md) 阶段与后续计划
- [MAINTENANCE.md](MAINTENANCE.md) 维护指南（改什么、在哪改、注意什么）
- [TOOLS.md](TOOLS.md) 工具标准与使用情况
- [CHANGELOG.md](CHANGELOG.md) 版本变更记录
