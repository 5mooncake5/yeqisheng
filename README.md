# 叶麒圣 · 演出档案

一个**零依赖、零构建、免登录**的静态站点。双击 `index.html` 就能在浏览器里打开，不需要装 node、不需要起服务器、不需要任何账号。

页面由「模块」拼装而成，模块的顺序、显示与否、页面怎么分，**不用改代码**——电脑打开点「编辑版式」，拖一拖就行。

---

## 先看能做什么

| 你想要的 | 现在的实现 |
|---|---|
| 手机看着舒服 | 移动优先，390px 宽度下单列卡片、大按钮、大字号 |
| 电脑上单独编辑版式 | 点页脚「编辑版式」，左侧出编辑面板，右侧实时预览 |
| 手动模块化编辑 | 页面 = 模块列表，可加/删/上下移/隐藏，每个模块有自己的设置 |
| 免登录给所有人看 | 纯静态文件，任何托管都能传，谁打开都能看 |
| 数据多端维护 | Excel 放腾讯文档，按「编号」列同步进 data/shows.js |

---

## 怎么开始（3 步）

1. 双击 `index.html` —— 带完整数据的站点（首页 / 日历 / 报告 / 作品 / 总览）。
2. 更新数据：直接改 `data/shows.js` 对应的 Excel 行，或把新版 Excel 交给维护者按「编号」同步。
3. 刷新 `index.html` 即可看到效果；部署见文末。

---

## 目录结构

```
yeqisheng-archive/
├── index.html          外壳：只有几个容器，内容全部由 JS 渲染
├── assets/
│   ├── style.css       全部样式（移动优先，改外观只改这里）
│   ├── app.js          渲染引擎 + 内置模块
│   ├── builder.js      可视化版式编辑器（只在点开时才生效）
│   └── img/
│       ├── portrait.jpg        首页肖像
│       ├── social-*.jpg        社交账号头像
│       └── works/              ★ 每部剧一个文件夹，放海报与剧照
│           └── w16/
│               ├── poster.jpg      主海报（封面）
│               └── still-01.jpg    剧照，顺序即显示顺序
├── data/
│   ├── shows.js        ★ 数据，按「编号」逐条维护，不要改 id
│   ├── config.js       ★ 图片基础路径 window.IMG_BASE（换 CDN 只改这里）
│   └── layout.js       ★ 版式，决定有哪些页面、每页有哪些模块
├── tools/
│   └── photos.html     剧照清单生成器（选文件夹 → 生成要粘贴的代码）
└── README.md
```

**7 个文件。** 没有 node_modules、没有打包器、没有依赖锁文件。

---

## 模块化是怎么设计的

页面不是写死的，而是由 `data/layout.js` 里的一份配置描述出来的：

```js
window.PAGE_CONFIG = {
  site: {
    title: "叶麒圣 · 演出档案",
    subtitle: "共 {total} 场 · 数据更新至 {updated}",  // 两个占位符会自动替换
    footer: "以官方公告为准。",
    accent: "#8c2f2f"                                  // 主题色
  },
  pages: [
    { id: "timeline", label: "年表", modules: [
        { type: "filters",  settings: {} },
        { type: "timeline", settings: { order: "desc" } }
    ]},
    { id: "calendar", label: "月历", modules: [
        { type: "filters",  settings: {} },
        { type: "calendar", settings: {} }
    ]}
  ]
};
```

`pages` 里有几个条目，站点顶部就有几个标签页；每个页面的 `modules` 数组就是从上到下的模块顺序。

### 现有 6 个模块

| type | 名称 | 设置项 | 说明 |
|---|---|---|---|
| `filters` | 筛选栏 | — | 关键词 + 年份 / 城市 / 类型。同一页面放一个就够，重复放会出现两套控件 |
| `timeline` | 年表 | 排序（新的在上 / 旧的在上） | 按年分组、月分组、日期倒序 |
| `calendar` | 月历 | — | 月网格 + 点日期看当天场次 |
| `stats` | 统计 | 榜单条数 | 4 个指标卡 + 5 组柱状图 |
| `note` | 文字段落 | 内容 | 放免责声明、统计口径说明、更新日志 |
| `divider` | 分隔线 | — | 视觉切分 |

想加一个新模块（比如「年度热力图」「巡演地图」），只需要在 `assets/app.js` 的 `MODULES` 里加一个对象，提供 `render(settings)` 和可选的 `bind(root)`，然后它自动出现在编辑器的下拉里——不需要动 `index.html`。

---

## 在电脑上编辑版式

1. 用电脑浏览器打开 `index.html`（双击即可）。
2. 拉到页脚，点 **编辑版式**。左侧弹出面板，右侧实时预览。
3. 能改的东西：
   - **站点信息**：标题、副标题（支持 `{total}` / `{updated}` 占位）、页脚免责声明、主题色
   - **页面**：新增页面、改名、前后移动、删除
   - **模块**：上移、下移、隐藏/显示、删除、以及每个模块自己的设置（比如年表的排序方向、统计的榜单条数、文字段落的内容）
   - **添加模块**：下拉选类型，点「添加模块」
4. 改完点 **导出 layout.js**，把下载的文件覆盖到 `data/layout.js`。

### 一个必须知道的分工

编辑器里的改动**默认只存在你这台电脑的浏览器里**（localStorage），别人打开看不到。要让所有访客都看到新版式，必须做这一步：

> 点「导出 layout.js」→ 覆盖 `data/layout.js` → 重新上传部署。

这样做的好处是：你可以随便试、随便改，试坏了点「恢复默认」就回来了，不会影响已经发布的站点。

---

## 为什么数据是 `shows.js` 而不是 `shows.json`

这是整个骨架里唯一一个「反直觉但很关键」的决定。

如果把数据存成 `.json`，浏览器在 `file://` 协议下用 `fetch` 读它会触发 CORS 限制，**双击打开页面会是一片空白**，必须先起一个本地服务器。

所以数据写成 `shows.js`：内容是一句 `window.SHOWS_DATA = {...}`，用 `<script>` 标签加载。浏览器不阻止 `<script>` 加载本地文件，所以**双击就能跑**。部署到任何静态托管也不受影响。

---

## 数据结构

```js
window.SHOWS_DATA = {
  meta: {
    updated_at: "2026-12-10",   // 页面顶部显示的"数据更新至"
    note: "示例数据，非真实演出记录"
  },
  shows: [
    {
      id: "s0001",
      date: "2026-12-20",        // 排序与分组的主键
      date_precision: "day",     // day | month | year
      time: "19:30",
      title: "人间失格",
      tour: "2026 巡演",          // 轮次/版本，纯展示标签，不做层级
      role: "大庭叶藏",
      type: "musical",           // musical|concert|play|reading|variety|event|other
      city: "上海",
      venue: "上海文化广场",
      status: "ok",              // ok|cancel|postpone|change|cast
      change_note: ""            // 场次/卡司变更的文字说明
    }
  ]
};
```

几个约定：

- 一行 = 一场。同一剧目同日两场就是两行，靠 `time` 区分。
- `date_precision` 为 `month` 或 `year` 时，`date` 分别是 `2026-12` 或 `2026`，这类记录**只出现在年表，不进月历**，并打上「日期待考」标签。为 2013–2016 早期资料准备的。
- `status` 非 `ok` 时卡片自动加变更标签；`cancel` 的整条变灰。
- `tour` 只是标签，不做三层树结构——粉丝看的是"这是哪一轮"，不是"树状目录"。

---

## 三个视图

- **年表**：按年份分组、月分组，最新在最上面。主入口。
- **月历**：周日起排的月网格，格子里显示当天场次数，点一下看当天全部场次。
- **统计**：场次 / 剧目 / 城市 / 年份 四个指标卡，外加年度、剧目、城市、场馆、类型五组柱状条，全部跟着筛选条件实时变化。

---

## 更新的节奏（每月 3 次）

1. 腾讯文档里改表格（手机也能改）。
2. 电脑上导出 `.xlsx`。
3. 把导出的文件交给维护者，按「编号」列同步进 `data/shows.js`。
4. 覆盖 `data/shows.js`，上传部署。

`data/shows.js` 每条记录的 `id` 就是「编号」，已在 `exports/叶麒圣工单-带编号.xlsx` 里回填好。新增记录时在 Excel 的「编号」列手填下一个号（从 `s1261` 起），旧编号不要改动，图片和链接就不会错位。

---

## 加内容 / 改样子

- 改标题、页脚 → 编辑版式面板，或 `data/layout.js`
- 改配色、字号、圆角 → `assets/style.css` 顶部 `:root` 的变量
- 改标签文案（"音乐剧"这类） → `assets/app.js` 的 `TYPE_LABEL` / `STATUS_LABEL`
- 加新筛选维度 → `assets/app.js` 的 `filtered()` 加条件，`filters` 模块加下拉

---

## 加海报和剧照

### 图片基础路径（IMG_BASE）

所有图片地址都由 `data/config.js` 里的一行决定：

```js
window.IMG_BASE = "assets/img/";
```

渲染时统一拼成 `IMG_BASE + 相对路径`，所以**数据文件里只写相对路径**（`works/w16/poster.jpg`），不写前缀。将来把图片搬到对象存储或 CDN，只改这一行，例如：

```js
window.IMG_BASE = "https://cdn.example.com/yeqisheng/";
```

绝对地址（`https://…`、`//host/…`、`data:`、`blob:`）不会被拼接，可以原样放外部图片或外部原图链接。

每部作品一个文件夹，路径固定，**不用在 `productions.js` 里写路径以外的东西**：

```
assets/img/works/w16/poster.jpg      主海报（封面用，竖版最好）
assets/img/works/w16/still-01.jpg    剧照，-01、-02 的顺序就是页面里的显示顺序
assets/img/works/w16/still-02.jpg
```

> `w16` 是 `data/productions.js` 里那部作品的 `id`。文件夹名必须与 `id` 完全一致。

### 自己更新的三步

1. **放图**：把压缩好的图片拷进对应 `assets/img/works/<作品id>/`，按 `poster.jpg`、`still-01.jpg`、`still-02.jpg` 命名。
2. **生成代码**：双击打开 `tools/photos.html`，先选 `assets/img/works` 这一层文件夹，再选 `data/productions.js`。页面会列出每部剧的海报/剧照数量和覆盖率，并生成可以直接粘贴的字段。
3. **粘贴**：打开 `data/productions.js`，找到那部作品，把 `"poster"` 和 `"photos"` 两行替换成生成的内容：

```js
"poster": "works/w16/poster.jpg",
"photos": [
    "works/w16/still-01.jpg",
    "works/w16/still-02.jpg"
],
```

> 数据里只写**相对路径**（`works/...`），不要写 `assets/img/` 前缀——前缀由 `data/config.js` 的 `window.IMG_BASE` 统一拼接，换 CDN 只改那一行。

保存 → 刷新页面，作品页就会多出「定妆照」图片墙（点图看大图）；没有海报的作品，列表里会显示占位色块，不会出现破图。

### 图片要求

| 项目 | 建议 |
|---|---|
| 格式 | WebP 优先，jpg 也可以 |
| 长边 | 海报 1600px，剧照 1600px 足够（手机看不需要更大） |
| 单张体积 | 150–250KB；用 [squoosh](https://squoosh.app) 或 `cwebp -q 80` 压 |
| 命名 | 只用英文小写 + 数字 + 连字符，不要中文和空格 |
| 不要提交 | 手机原图（3–5MB/张），会让仓库变重、页面变慢 |

### 单条工作的图片和链接

「音乐剧演出」以外的每项工作（采访、晚会、杂志、商务…）也可以单独配图和官方链接，写在 `data/shows.js` 对应记录里：

```js
"photos": [
  "works/events/s1236-01.jpg"
],
"links": [
  {"label": "东方卫视官微", "url": "https://weibo.com/...", "note": "微博"},
  {"label": "B站回放", "url": "https://www.bilibili.com/video/BV...", "note": "视频"}
]
```

留空就完全不显示，不会出现空面板。链接支持任意平台，统一新标签打开。

### 图片的容量上限（GitHub Pages）

| 项目 | 限制 |
|---|---|
| 单个文件 | 100MB（超过 50MB 会警告） |
| 站点总大小 | 1GB |
| 文件个数 | 无限制 |
| 每月流量 | 100GB（软限） |

按每部剧 1 海报 + 8 剧照、200KB/张估算，43 部约 **300 张 / 60MB**，离 1GB 很远。


---

## 部署

把整个文件夹传到任意静态托管即可，不需要服务端、数据库、环境变量：

- **EdgeOne Pages / 腾讯云**：国内快，子域名直接可用
- **Cloudflare Pages / Vercel / Netlify**：零配置，但国内访问不稳
- **GitHub Pages**：免费够用

---

## 下一步可以加的（按优先级）

1. 每部剧的独立分享页（现在 `#/show/剧名` 能站内跳转，要被搜索引擎收录需改多页）
2. 剧目海报缩略图（Top 100–150，WebP 200×280，控制在 5MB 内）
3. 分享海报生成（3:4 图片，发小红书用）
4. 深色模式
5. Excel 直读（用地表 API 拉腾讯文档，省掉手动导出这一步）

---

数据与内容仅作演出记录整理，时间、卡司、场次变更均以主办方官方公告为准。
