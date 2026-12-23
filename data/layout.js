/* 版式配置 —— 这个文件决定页面由哪些模块组成、顺序、以及每个页面的标签名。
 * 可以直接手改，也可以用电脑打开页面点「编辑版式」可视化调整后导出覆盖它。
 */
window.PAGE_CONFIG = {
  version: 3,

  site: {
    title: "叶麒圣",
    subtitle: "音乐剧演员 · 2013 年至今 · {cities} 座城市 · 更新至 {updated}",
    footer: "本页为个人演出记录整理，场次以演出记录为准，作品信息以百科 / 主办方官方公告为准。",
    accent: "#6f8474"
  },

  pages: [
    {
      id: "home",
      label: "首页",
      modules: [
        { type: "hero", settings: {} },
        { type: "nextshow", settings: {} },
        { type: "entries", settings: {} },
        { type: "recent", settings: {} },
        { type: "featured", settings: {} },
        { type: "about", settings: {} }
      ]
    },
    {
      id: "calendar",
      label: "日历",
      modules: [
        { type: "cal", settings: {} },
        { type: "note", settings: { text: "日历按场次日期排布，日期旁标注法定节假日（休）与调休补班（班），周末日期为蓝色。已取消 / 延期的原场次灰显。本页只做信息展示，不提供购票跳转；点单场可进入作品详情，「加入日程」会下载 .ics 文件，可导入手机系统日历。" } }
      ]
    },
    {
      id: "report",
      label: "报告",
      modules: [
        { type: "report", settings: {} }
      ]
    },
    {
      id: "works",
      label: "作品",
      modules: [
        { type: "works", settings: {} },
        { type: "music", settings: {} },
        { type: "press", settings: {} }
      ]
    },
    {
      id: "overview",
      label: "总览",
      modules: [
        { type: "filters", settings: {} },
        { type: "overview", settings: {} }
      ]
    },
    {
      /* 报告卡片 3 / 4 的明细页：不在顶部标签出现，只从报告进入 */
      id: "venues",
      label: "剧场目录",
      hidden: true,
      modules: [
        { type: "venues", settings: {} }
      ]
    },
    {
      id: "cities",
      label: "城市列表",
      hidden: true,
      modules: [
        { type: "cities", settings: {} }
      ]
    },
    {
      /* 年终总结：长图阅读页，只从首页和年度报告进入 */
      id: "annual",
      label: "年终总结",
      hidden: true,
      modules: [
        { type: "annual", settings: {} }
      ]
    }
  ]
};
