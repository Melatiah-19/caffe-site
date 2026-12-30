# CHANGELOG

遵循 Keep a Changelog 风格，版本号用语义化版本。

## [1.1.0] - 2026-12-30

线上首发（GitHub Pages：https://melatiah-19.github.io/caffe-site/），补齐 S7 追加功能。

### 新增
- 订单闭环：`ticket.html` 提交后进入 `pay.html` 模拟支付（unpaid → pending），顾客 `orders.html` 查看四步进度（待处理 / 制作中 / 待取餐 / 已完成），2 秒轮询 + 跨标签实时同步，显示店主备注与去支付；店主在 `manage.html#orders` 待办卡片推进状态、写备注、删除订单；订单存 `cafe.v1.orders`。
- 座位时间预约：首页点座位卡或「预约座位」打开弹窗，8 格可视化选座（与店主座位状态同步），按营业时间 / 过期 / 冲突校验；座位变「已预订」，首页显示「我的预约」，店主面板与数据页可查看 / 删除；存 `cafe.v1.seatBookings`。
- 数据页与导出：筛选（时间范围 / 关键词）、表格展示、CSV / JSON / 可视化菜单 HTML 导出、备份导入。
- 主题 v2：新增新年 / 情人节 / 万圣节节日主题（共 9 套）、时间模式调色（morning / day / dusk / night）；管理台「主题」标签可停用、删除、新增自定义主题。
- 新增 `src/modules/orders.js`、`src/modules/booking.js`、`src/ui/pay.js`、`src/ui/orders.js`、`styles/order.css`。

### 修复
- 首页预约弹窗报错 `clock.hoursOfDay is not a function`：`openBookDialog` 与 `addBooking` 改为直接读取 `config/hours.js` 计算营业时间，不再依赖 clock 中不存在的方法。

### 元信息
- `og:image` / `twitter:image` 改为线上绝对地址 `https://melatiah-19.github.io/caffe-site/assets/og/og-cover.jpg`，并补充 `og:url` 与 `canonical`。

## [1.0.0] - 2026-12-28

首个完整版本：纯静态、三语、零后端的意式复古咖啡馆官网。

### 新增
- 菜单：6 类 22 项，卡片 / 列表双视图；供应状态由当日种子生成（供应中 / 仅剩少量 / 今日售罄 / 尚未供应 / 今日无）；收藏、加入小票、上次浏览记忆。
- 此刻的店：8 个虚拟座位、在店人数、制作队列（单号 / 前面还有 / 预计完成 / 四步工序），30 秒自动刷新。
- 我的：烘焙度身份三档、10 格集章、收藏、小票合计、清除痕迹。
- 故事 / 到店 / 活动：三段故事与三位人物、地址电话与营业时间（复制地址、高德外链）、三个活动与「新」标记。
- 视角：左上角 `CAFFÈ` 下拉切换顾客 / 店主；店主需管理员账号（演示 `owner`），登录态保留 12 小时；店主视角显示今日盘点、可改备货 / 队列 / 到店人数。
- 店主管理台 `manage.html`：商品增删改、座位实时切换、活动增删、恢复默认；首页与其它标签实时同步（storage 事件）。
- 三语（中 / EN / IT）与币种自动换算（¥ / $ / €）。
- 底纹主题 6 套（含雪花、圣诞），花体字体接口；颜文字点缀。
- 错误页：根 `404.html`、`errors/offline.html`、`errors/busy.html`，断网与数据不可用自动跳转。
- 收银台 `ticket.html`：数量加减、备注、删除、清空、刷新保留。
- 元信息与图标：favicon、apple-touch-icon、theme-color、OG / Twitter 卡片、1200×630 分享图。
- 交接文档五件套与项目日志。

### 性能与可访问性
- 菜单与三语词典内联；关键 CSS 内联、氛围样式异步加载。
- 菜单图 400w / 720w 变体 + srcset；首屏图片 eager + fetchpriority + preload。
- 移动端首屏整屏海报；消除语言切换与问候语造成的布局偏移（CLS 0）。
- 配色对比度修正（弱化文字 / 琥珀色加深）。
- Lighthouse 移动端：Performance 99 · Accessibility 100 · Best Practices 100 · SEO 100。

### 已知限制
- 所有店主修改只存在浏览器本地（`localStorage`），不会同步到其他设备或访客。
- 管理员账号是本地演示校验，不是真实登录。
- 活动报名为占位，未连接表单服务。
- 中英意之外的文案（故事、活动等）以其 JSON 内三语字段为准。
