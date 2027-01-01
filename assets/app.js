/* 叶麒圣 · 演出档案
 * 零依赖模块化渲染引擎：页面由 data/layout.js 的模块列表决定。
 * 数据：window.SHOWS_DATA / PRODUCTIONS_DATA / SITE_DATA / GEO_DATA
 */
(function () {
  'use strict';

  /* ================= 基础工具 ================= */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* 把简介文本按换行拆成多个 <p>，每段首行自动缩进 2em */
  function introHTML(text) {
    var paras = String(text || '').split(/\n+/).map(function (p) { return p.trim(); }).filter(Boolean);
    if (!paras.length) return '<p>' + esc(text) + '</p>';
    return paras.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
  }
  function pad2(v) { return String(v).length < 2 ? '0' + v : String(v); }

  /* ================= 图片基础路径 =================
   * 所有图片地址都经过 imgUrl()：IMG_BASE + 相对路径。
   * 数据文件里只存相对路径（如 "works/w16/poster.jpg"），
   * 迁移到对象存储 / CDN 时只改 data/config.js 里的 IMG_BASE 一行。
   * 绝对地址（https://、//host、data:、blob:）原样返回，便于挂外部原图。
   */
  var IMG_BASE = window.IMG_BASE || 'assets/img/';
  function imgUrl(p, opt) {
    var s = p == null ? '' : String(p).trim();
    if (!s) return '';
    if (/^(?:[a-z]+:)?\/\//i.test(s)) return s;
    if (/^data:|^blob:/i.test(s)) return s;
    if (s.charAt(0) === '/') return s;
    var u = IMG_BASE + s;
    /* 缩略图：图片名后加 .t（still-01.webp → still-01.t.webp） */
    if (opt && opt.thumb) u = u.replace(/\.(jpe?g|png|webp)$/i, '.t.$1');
    /* 中等图：图片名后加 .m（still-01.webp → still-01.m.webp），用于 lightbox */
    if (opt && opt.medium) u = u.replace(/\.(jpe?g|png|webp)$/i, '.m.$1');
    /* 超小图：图片名后加 .s（still-01.webp → still-01.s.webp），用于日历 */
    if (opt && opt.small) u = u.replace(/\.(jpe?g|png|webp)$/i, '.s.$1');
    return u;
  }
  /* 肖像轮播列表 */
  function portraitList() {
    var list = [];
    for (var i = 1; i <= 16; i++) {
      var p = 'portrait-' + (i < 10 ? '0' + i : i) + '.webp';
      list.push(p);
    }
    return list;
  }
  /* 肖像轮播自动切换 */
  function initPortraitRotation() {
    var container = document.getElementById('portrait-rotation');
    if (!container) return;
    var links = container.querySelectorAll('a.portrait-link');
    var imgs = container.querySelectorAll('img');
    if (imgs.length <= 1) return;
    var idx = 0;
    setInterval(function () {
      imgs[idx].classList.remove('active');
      if (links[idx]) links[idx].classList.remove('active');
      idx = (idx + 1) % imgs.length;
      imgs[idx].classList.add('active');
      if (links[idx]) links[idx].classList.add('active');
    }, 3000);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function debounce(fn, ms) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }
  function toDate(dstr) { return new Date(String(dstr) + 'T00:00:00'); }
  /* 统一排序键：日期+时间（同一天多场按时间先后）；asc=true 正序，false 倒序 */
  function timeCmp(a, b, asc) {
    var ka = a.date + 'T' + (a.time || '00:00');
    var kb = b.date + 'T' + (b.time || '00:00');
    if (ka < kb) return asc ? -1 : 1;
    if (ka > kb) return asc ? 1 : -1;
    return 0;
  }
  var WEEK = '日一二三四五六';
  function weekdayOf(dstr) {
    var d = toDate(dstr);
    return isNaN(d) ? '' : '星期' + WEEK.charAt(d.getDay());
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function diffDays(a, b) {
    return Math.round((toDate(b) - toDate(a)) / 86400000);
  }
  function fmtDate(dstr, sep) {
    if (!dstr) return '—';
    var p = String(dstr).split('-');
    if (p.length < 3) return dstr;
    return p[0] + (sep || '.') + p[1] + (sep || '.') + p[2];
  }
  function mdOf(dstr) { return String(dstr).slice(5).replace('-', '.'); }
  /* 星期：全称 星期一 … 星期日 */
  function weekShort(dstr) { return weekdayOf(dstr); }
  /* 调休标记：工作日放假（休）、周末补班（班） */
  function dayMark(dstr) {
    var f = dayFlag(dstr);
    return f === 'holiday' ? '（休）' : f === 'workday' ? '（班）' : '';
  }
  function weekdayTagged(dstr) { return weekdayOf(dstr) + dayMark(dstr); }
  /* 去重成集合（返回对象，键为值） */
  function distinct(list) {
    var o = {};
    list.forEach(function (v) { if (v) o[v] = 1; });
    return o;
  }
  /* 轮次划分：相邻两场间隔超过 30 天视为新一轮（入参需按日期升序） */
  function splitRounds(list) {
    var out = [], cur = [];
    list.forEach(function (s) {
      if (cur.length && diffDays(cur[cur.length - 1].date, s.date) > 30) {
        out.push(cur); cur = [];
      }
      cur.push(s);
    });
    if (cur.length) out.push(cur);
    return out;
  }
  /* 轮次名：saoju 名称通常自带城市（上海首轮 / 2023北京站），否则补城市前缀 */
  function roundLabel(city, name) {
    if (!name) return city;
    if (/^\d{4}/.test(name)) return name;
    return name.indexOf(city) >= 0 ? name : city + ' · ' + name;
  }
  /* 轮次名 HTML：以年份开头的名称在年份后换行（2025全国巡演 → 2025 / 全国巡演） */
  function roundNameHTML(city, name) {
    var label = roundLabel(city, name);
    var m = label.match(/^(\d{4})([\s\S]+)$/);
    if (m) {
      var rest = m[2].replace(/^[\s·・•\-—]+/, '');
      if (rest) return esc(m[1]) + '<br>' + esc(rest);
    }
    return esc(label);
  }
  /* 人工修正轮次：saoju 把同一巡演里同城的多次驻演合并成一轮时，这里拆开或改名；
     也可以用来补充 saoju 缺失的轮次（按日期区间直接匹配所有场次） */
  var ROUND_FIX = {
    'w25|上海': [
      { from: '2024-12-24', to: '2025-01-12', name: '上海首轮' },
      { from: '2025-12-23', to: '2026-01-04', name: '上海二轮' }
    ],
    /* 沉默的真相：saoju 只记录了四轮/五轮及之后，前三轮缺失，这里补全 */
    'w29|上海': [
      { from: '2021-09-12', to: '2021-09-12', name: '预演' },
      { from: '2021-09-19', to: '2021-10-31', name: '上海一轮' },
      { from: '2021-12-31', to: '2022-01-22', name: '上海二轮' },
      { from: '2022-09-22', to: '2022-10-16', name: '上海三轮' },
      { from: '2022-12-08', to: '2023-01-02', name: '上海四轮' },
      { from: '2023-09-28', to: '2023-10-22', name: '上海五轮' },
      { from: '2024-04-26', to: '2024-05-05', name: '2024演出' },
      { from: '2024-09-27', to: '2024-10-07', name: '2024演出', full: true }
    ],
    /* 以下作品：预演/试演场单独拆出 */
    'w01|东莞': [
      { from: '2013-04-15', to: '2013-04-15', name: '预演' }
    ],
    'w02|东莞': [
      { from: '2015-05-29', to: '2015-06-06', name: '试演' }
    ],
    'w03|东莞': [
      { from: '2017-04-21', to: '2017-04-27', name: '试演' }
    ],
    'w12|上海': [
      { from: '2021-11-13', to: '2021-11-13', name: '预演' }
    ],
    'w22|北京': [
      { from: '2024-08-03', to: '2024-08-03', name: '预演' }
    ],
    /* 以下：saoju 把同城不同剧场合并成同一轮，拆开 */
    'w07|上海': [
      { from: '2020-08-15', to: '2020-08-15', name: '文化广场户外舞台' },
      { from: '2020-08-29', to: '2022-09-15', name: '星空间1号' },
      { from: '2024-08-13', to: '2024-08-13', name: '前滩31', full: true }
    ],
    'w18|苏州': [
      { from: '2024-01-28', to: '2024-01-28', name: '苏州湾大剧院' },
      { from: '2025-01-19', to: '2025-01-19', name: '苏州湾大剧院' },
      { from: '2025-10-26', to: '2025-10-26', name: '苏州湾大剧院' },
      { from: '2025-12-21', to: '2025-12-21', name: '苏州狮山大剧院', full: true }
    ],
    'w19|上海': [
      { from: '2023-08-18', to: '2023-09-24', name: '人民大舞台' },
      { from: '2024-01-20', to: '2024-02-08', name: '人民大舞台' },
      { from: '2024-08-27', to: '2024-08-28', name: '人民大舞台' },
      { from: '2025-05-31', to: '2025-06-01', name: '上海大剧院' },
      { from: '2025-10-04', to: '2025-10-04', name: '黄浦文化中心' },
      { from: '2026-04-30', to: '2026-05-03', name: '黄浦文化中心', full: true }
    ],
    'w21|上海': [
      { from: '2024-06-05', to: '2024-06-08', name: '上海大剧院' },
      { from: '2024-12-28', to: '2024-12-29', name: '北外滩友邦大剧院' },
      { from: '2025-04-12', to: '2025-04-19', name: '上海大剧院' },
      { from: '2025-12-13', to: '2025-12-17', name: '上海西岸大剧院' },
      { from: '2026-03-28', to: '2026-03-29', name: '上海文化广场' },
      { from: '2026-11-19', to: '2026-11-22', name: '上海西岸大剧院', full: true }
    ],
    'w25|上海': [
      { from: '2024-12-24', to: '2025-01-12', name: '上剧场' },
      { from: '2025-05-01', to: '2025-05-17', name: '上剧场' },
      { from: '2025-12-24', to: '2026-01-04', name: '上海西岸大剧院' },
      { from: '2026-06-12', to: '2026-06-21', name: '上海文化广场' },
      { from: '2026-12-17', to: '2026-12-27', name: '上海西岸大剧院', full: true }
    ],
    'w26|上海': [
      { from: '2026-05-21', to: '2026-05-22', name: '上海文化广场' },
      { from: '2027-01-22', to: '2027-01-24', name: '上海西岸大剧院', full: true }
    ]
  };
  function applyRoundFix(workId, city, groups, allShows) {
    var fix = ROUND_FIX[workId + '|' + city];
    if (!fix) return groups;
    /* 如果 ROUND_FIX 定义了完整规则，直接用规则匹配所有场次（含 rest） */
    if (allShows) {
      var out = [];
      var pool = allShows.slice();
      fix.forEach(function (f) {
        var hit = pool.filter(function (s) {
          return s.date >= f.from && (!f.to || s.date <= f.to);
        });
        if (!hit.length) return;
        pool = pool.filter(function (s) { return hit.indexOf(s) < 0; });
        out.push({ name: f.name, list: hit });
      });
      if (pool.length) out.push({ name: '其他', list: pool });
      return out;
    }
    /* 否则从已有 groups 里拆分 */
    var out2 = [];
    groups.forEach(function (g) {
      var pool = g.list.slice();
      fix.forEach(function (f) {
        var hit = pool.filter(function (s) {
          return s.date >= f.from && (!f.to || s.date <= f.to);
        });
        if (!hit.length) return;
        pool = pool.filter(function (s) { return hit.indexOf(s) < 0; });
        out2.push({ name: f.name, list: hit });
      });
      if (pool.length) out2.push({ name: g.name, list: pool });
    });
    return out2;
  }
  /* 城市与剧场表：日期区间两端各占一行，保证每行都是一个完整日期 */
  function rangeLinesHTML(list) {
    if (!list.length) return '—';
    var a = list[0].date, b = list[list.length - 1].date;
    if (a === b) return esc(fmtDate(a));
    return esc(fmtDate(a)) + '<br>' + esc(fmtDate(b));
  }
  /* 城市与剧场表：多个剧场分行；名称放不下时从「——」前换行 */
  function venueLinesHTML(list) {
    var names = Object.keys(distinct(list.map(function (s) { return s.venue || '待补'; })));
    return names.map(function (n) {
      var seg = String(n).split('——');
      if (seg.length < 2) return '<span class="vt">' + esc(n) + '</span>';
      return '<span class="vt">' + esc(seg[0]) + '<wbr><span class="vh">——' +
        esc(seg.slice(1).join('——')) + '</span></span>';
    }).join('');
  }
  /* 把某城市的场次归入 saoju 轮次：同城 + 日期落在该轮该站档期内 */
  function assignRounds(list, tours) {
    var groups = [], used = {};
    var rest = [];
    list.forEach(function (s) {
      var hit = null;
      tours.forEach(function (t) {
        if (hit) return;
        t.items.forEach(function (it) {
          if (hit || it.city !== s.city) return;
          if (it.begin && s.date < it.begin) return;
          if (it.end && s.date > it.end) return;
          hit = t;
        });
      });
      /* 城市名不一致（如温岭 vs 台州）时，退而按日期落在哪一站判定 */
      if (!hit) {
        tours.forEach(function (t) {
          if (hit) return;
          t.items.forEach(function (it) {
            if (hit) return;
            if (it.begin && s.date < it.begin) return;
            if (it.end && s.date > it.end) return;
            hit = t;
          });
        });
      }
      if (!hit) { rest.push(s); return; }
      if (!used[hit.name]) {
        used[hit.name] = { name: hit.name, list: [] };
        groups.push(used[hit.name]);
      }
      used[hit.name].list.push(s);
    });
    /* 未落入任何轮次的场次：并入日期最近的轮次，避免出现无名的散场 */
    rest.forEach(function (s) {
      if (!groups.length) return;
      var best = groups[0];
      groups.forEach(function (g) {
        if (Math.abs(diffDays(g.list[0].date, s.date)) < Math.abs(diffDays(best.list[0].date, s.date))) best = g;
      });
      best.list.push(s);
    });
    return { groups: groups, rest: groups.length ? [] : rest };
  }
  /* 日期范围：同年省略后一个年份 */
  function rangeText(list) {
    if (!list.length) return '—';
    var a = list[0].date, b = list[list.length - 1].date;
    if (a === b) return fmtDate(a);
    if (a.slice(0, 4) === b.slice(0, 4)) return fmtDate(a) + '–' + mdOf(b);
    return fmtDate(a) + '–' + fmtDate(b);
  }
  /* 未演场次：直接显示倒计时（不再单独标「待演出」） */
  function futureTagHTML(s) {
    if (!s.date || s.date <= TODAY) return '';
    var n = diffDays(TODAY, s.date);
    return tagHTML(n > 0 ? n + ' 天后' : '今天', 'gray');
  }

  var TYPE_LABEL = {
    musical: '音乐剧', concert: '音乐会', play: '话剧',
    reading: '读本会', variety: '综艺', event: '活动', other: '其他', film: '影视'
  };
  var STATUS_LABEL = { cancel: '已取消', postpone: '已延期', change: '场次变更', cast: '卡司变更' };
  var PLACEHOLDER = /^(待补|待定|暂无|不详|未知|空|无|—|-|\/)$/;

  /* ================= 数据 ================= */
  var DATA = window.SHOWS_DATA || { meta: {}, shows: [] };
  var META = DATA.meta || {};
  var SHOWS = (DATA.shows || []).slice().sort(function (a, b) {
    var ka = (a.date || '') + ' ' + (a.time || '');
    var kb = (b.date || '') + ' ' + (b.time || '');
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  var BY_ID = {};
  SHOWS.forEach(function (s) { BY_ID[s.id] = s; });

  function isActualShow(s) { return s.status !== 'cancel' && s.status !== 'postpone'; }
  /* 本人未上台的场次：取消 / 延期，或卡司变更但备注写明因伤（病）未参演 */
  function noShow(s) {
    if (s.status === 'cancel' || s.status === 'postpone') return true;
    return /未参演|未演|缺席|未出席|未登台/.test(s.change_note || '');
  }
  function isStage(s) { return s.stage !== false; }
  /* 计入场次统计的舞台演出：舞台演艺+音乐现场，排除彩蛋返场、展演、声音出演 */
  function isStageCountable(s) {
    if (!isStage(s)) return false;
    if (s.type_raw === '彩蛋' || s.type_raw === '展演' || s.type_raw === '声音出演') return false;
    if (noShow(s)) return false;
    return true;
  }

  var TODAY = todayStr();

  var PRODUCTIONS = ((window.PRODUCTIONS_DATA || {}).works || []);
  /* 轮次：来源 y.saoju.net 音乐剧数据库（作品页「过往演出」），无数据时回退自动划分 */
  var ROUNDS = (window.ROUNDS_DATA || {}).works || {};
  var SITE = window.SITE_DATA || {};
  var GEO = window.GEO_DATA || { paths: [], cities: {} };

  /* 年终总结：每年一组长图，靠年份区分；图片在 assets/img/annual/ */
  var ANNUAL_TITLE = '年终总结';
  var ANNUAL_EDITIONS = [
    {
      year: '2026',
      cover: 'annual/cover.webp',
      thumb: 'annual/cover-thumb.webp',
      pages: ['annual/p1.webp', 'annual/p2.webp', 'annual/p3.webp', 'annual/p4.webp', 'annual/p5.webp', 'annual/p6.webp']
    },
    {
      year: '2025',
      cover: 'annual/2025-cover.webp',
      thumb: 'annual/2025-thumb.webp',
      pages: ['annual/2025-p1.webp', 'annual/2025-p2.webp', 'annual/2025-p3.webp', 'annual/2025-p4.webp', 'annual/2025-p5.webp', 'annual/2025-p6.webp']
    }
  ];
  function annualEdition(year) {
    var list = ANNUAL_EDITIONS;
    if (!list.length) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].year === year) return list[i];
    }
    return list[0];
  }

  var WORK_BY_ID = {};
  var WORK_BY_TITLE = {};
  PRODUCTIONS.forEach(function (w) {
    WORK_BY_ID[w.id] = w;
    WORK_BY_TITLE[w.title] = w;
  });

  /* 兼容旧版转换器产出的 shows.js：缺字段时按标题 / 类型补齐 */
  SHOWS.forEach(function (s) {
    if (s.stage === undefined) {
      s.stage = s.category ? (s.category === '舞台演艺' || s.category === '音乐现场')
        : ['musical', 'play', 'concert', 'reading'].indexOf(s.type) >= 0;
    }
    if (!s.production) {
      var w = WORK_BY_TITLE[s.title];
      if (w) s.production = w.id;
    }
    if (!s.cast) s.cast = [];
  });

  var ACTUAL = SHOWS.filter(isActualShow);
  var ACTUAL_STAGE = ACTUAL.filter(isStage);
  /* 已演出：早于今天（今天当天的演出等今天过去后才计入已演） */
  var PERFORMED = ACTUAL_STAGE.filter(function (s) { return s.date < TODAY; });
  /* 报告口径：已公布排期也算，含今天之后才演的场次 */
  var REPORT_STAGE = ACTUAL_STAGE.filter(function (s) { return s.type === 'musical' || s.type === 'play'; });
  /* 音乐剧：以类型目录「舞台演艺-音乐剧」为准，音乐剧作品里的音乐会版不计入 */
  var MUSICAL = REPORT_STAGE.filter(function (s) { return s.type === 'musical'; });
  /* 话剧：总报告的「演出剧目」含话剧 */
  var PLAYS = REPORT_STAGE.filter(function (s) { return s.type === 'play'; });
  var REPORT = MUSICAL.concat(PLAYS).sort(function (a, b) { return timeCmp(a, b, true); });

  /* 媒体 / 活动：专访、采访、综艺、刊物、宣发、商务等，只做展示，不进演出统计 */
  var MEDIA_CATS = { '媒体宣传': 1, '线下宣发': 1, '文娱盛典': 1, '图文刊物': 1, '品牌商务': 1 };
  var MEDIA = ACTUAL.filter(function (s) { return MEDIA_CATS[s.category] === 1; })
    .sort(function (a, b) { return timeCmp(a, b, false); });
  /* 全部工作口径：演出 + 媒体 + 活动 + 发行 …，只去掉取消 / 延期 */
  var ALL_WORK = ACTUAL;

  /* 作品统计：count 只算已演场次；城市 / 场馆 / 年份含已公布待演场次，future 单列 */
  var PST = {};
  PRODUCTIONS.forEach(function (w) {
    PST[w.id] = { count: 0, future: 0, first: '', last: '', cities: {}, venues: {}, years: {}, allYears: {} };
  });
  ACTUAL_STAGE.forEach(function (s) {
    var p = s.production && PST[s.production];
    if (!p) return;
    if (!p.first || s.date < p.first) p.first = s.date;
    if (!p.last || s.date > p.last) p.last = s.date;
    p.allYears[s.date.slice(0, 4)] = 1;
    if (s.city) p.cities[s.city] = 1;
    if (s.venue) p.venues[s.venue] = 1;
    p.years[s.date.slice(0, 4)] = 1;
    if (s.date >= TODAY) { p.future++; return; }
    /* 只计本人实际舞台演出（排除彩蛋/展演/声音出演/因伤未参演） */
    if (!isStageCountable(s)) return;
    p.count++;
  });

  /* 每部作品记录里最早的实际演出日 */
  var WORK_START = {};
  ACTUAL_STAGE.forEach(function (s) {
    if (!s.production) return;
    if (!WORK_START[s.production] || s.date < WORK_START[s.production]) WORK_START[s.production] = s.date;
  });

  function worksByType(label) {
    return PRODUCTIONS.filter(function (w) {
      return w.kind === 'stage' && w.typeLabel === label;
    }).length;
  }

  /* ================= 音乐作品清单 ================= */
  /* 演出记录里的音乐发行（OST / EP / 专辑 / MV）+ site.js 的人工补充，按标题去重 */
  /* 音乐卡片：日期 | 歌名+简介同一行分两栏 | 制作简介第二行 */
  function musicCardHTML(x) {
    var s = x.s;
    if (!s) return '';
    var intro = s.full && s.full !== s.title ? s.full : '';
    /* 制作简介尽量一行显示，放不下时从最近的 ； 后换行 */
    var credit = s.change_note ? esc(s.change_note).replace(/；/g, '；<wbr>') : '';
    return '<a class="ov-row music-card" href="' + recordHref(s) + '">' +
      '<span class="ov-date"><b>' + esc(mdOf(s.date)) + '</b>' +
        '<em class="ov-year">' + esc(s.date.slice(0, 4)) + '</em></span>' +
      '<span class="ov-main">' +
        '<span class="music-line"><b class="music-title">' + esc(x.title) + '</b>' +
          (intro ? '<i class="music-intro">' + esc(intro) + '</i>' : '') + '</span>' +
        (credit ? '<span class="music-credit">' + credit + '</span>' : '') +
      '</span>' +
    '</a>';
  }

  function musicRows() {
    var out = [], seen = [];
    var GROUP = { '专辑': '专辑 / EP', 'EP': '单曲 / OST', 'OST': '单曲 / OST', '宣传曲': '单曲 / OST', 'MV': 'MV' };
    /* 同一条目在不同来源写法不同（《星与光》/ 电视剧《以爱为营》插曲《星与光》），
       标题互相包含即视为重复，保留先入的更完整写法 */
    function dup(key) {
      return seen.some(function (k) {
        return k.indexOf(key) >= 0 || key.indexOf(k) >= 0;
      });
    }
    SHOWS.forEach(function (s) {
      var g = GROUP[s.type_raw];
      if (!g) return;
      var key = String(s.title || '').replace(/[\s《》「」]/g, '');
      if (!key || dup(key)) return;
      seen.push(key);
      var songs = (s.songs || []).filter(Boolean);
      /* note 顺序：曲目简介(full) · 制作简介(change_note) · 平台(venue) */
      var intro = s.full && s.full !== s.title ? s.full : '';
      out.push({
        date: s.date, title: s.title, group: g, kind: s.type_raw,
        tag: s.type_raw === 'OST' ? 'OST' : '',
        note: [intro, s.change_note, s.venue].filter(Boolean).join(' · '),
        s: s
      });
    });
    var m = SITE.media || {};
    [['album', '专辑 / EP'], ['single', '单曲 / OST'], ['lyric', '单曲 / OST'], ['mv', 'MV']]
      .forEach(function (pair) {
        (m[pair[0]] || []).forEach(function (x) {
          var key = String(x.title || '').replace(/[\s《》「」]/g, '');
          if (!key || dup(key)) return;
          seen.push(key);
          out.push({
            date: x.date || '', title: x.title, group: pair[1], kind: x.tag || '',
            tag: x.tag || '', note: [x.role, x.note].filter(Boolean).join(' · ')
          });
        });
      });
    out.sort(function (a, b) { return (b.date || '') < (a.date || '') ? -1 : 1; });
    return out;
  }

  /* ================= 配置 ================= */
  var STORAGE_KEY = 'yqs_layout_v1';
  var DEFAULTS = window.PAGE_CONFIG || {
    version: 3,
    site: { title: '叶麒圣演出档案', subtitle: '', footer: '', accent: '#7d8b7a' },
    pages: [{ id: 'home', label: '首页', modules: [{ type: 'hero' }] }]
  };

  function loadConfig() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var c = JSON.parse(raw);
        if (c && c.version >= 3 && c.pages && c.pages.length) return c;
      }
    } catch (e) { /* file:// 下可能不可用 */ }
    return clone(DEFAULTS);
  }

  var config = loadConfig();

  /* ================= 状态 ================= */
  var state = {
    page: (config.pages[0] || {}).id || 'home',
    q: '', fromY: '', fromM: '', toY: '', toM: '', cities: [], types: [], scope: '',
    calYear: 0, calMonth: 1, calDay: '', calPop: false,
    limit: 60,
    workId: '', showId: '', workFilter: 'all', workJump: '', rangeY: '', rangeM: '', rangeY2: '', rangeM2: '',
    reportTab: 'annual', reportYear: '',
    calMode: 'month', dirWork: '', dirSort: 'desc', dirStageOnly: true
  };

  /* 报告卡片跳转总览时携带的口径（舞台 / 舞台演艺 / 音乐现场） */
  var SCOPE_LABEL = { stage: '舞台演艺 + 音乐现场', theatre: '舞台演艺', live: '音乐现场' };
  function scopeMatch(s, scope) {
    if (s.status === 'cancel' || s.status === 'postpone') return false;
    if (noShow(s)) return false;
    var cat = s.category;
    if (scope === 'stage') {
      return (cat === '舞台演艺' || cat === '音乐现场') && s.type_raw !== '彩蛋' && s.type_raw !== '声音出演' && s.type_raw !== '展演';
    }
    if (scope === 'theatre') return cat === '舞台演艺' && s.type_raw !== '彩蛋' && s.type_raw !== '展演';
    if (scope === 'live') return cat === '音乐现场' && s.type_raw !== '彩蛋' && s.type_raw !== '声音出演' && s.type_raw !== '展演';
    return true;
  }

  /* 年月筛选已选状态统一显示为 yyyy-mm（总报告、总览、剧场、城市一致） */
  function ymText(y, m, defM, emptyText) {
    return y ? y + '-' + (m || defM) : (emptyText || '全部年份');
  }
  /* 报告页跳转剧场/城市时携带当前时间范围（from/to 为 yyyy-mm） */
  function rangeQS(from, to) {
    var p = [];
    if (from) p.push('from=' + from);
    if (to) p.push('to=' + to);
    return p.length ? '?' + p.join('&') : '';
  }

  /* 总览 / 剧场 / 城市共用的开始—结束年月范围（与总报告一致） */
  function clearDateRange() {
    state.fromY = ''; state.fromM = ''; state.toY = ''; state.toM = '';
  }
  function inSelectedRange(s) {
    var from = state.fromY ? state.fromY + '-' + (state.fromM || '01') : '';
    var to = state.toY ? state.toY + '-' + (state.toM || '12') : '';
    if (!from && !to) return true;
    var d = String(s.date || '');
    var key = d.length >= 7 ? d.slice(0, 7) : d.slice(0, 4) + '-01';
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  }

  /* ================= 数据查询 ================= */
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return SHOWS.filter(function (s) {
      if (!inSelectedRange(s)) return false;
      if (state.cities.length && state.cities.indexOf(s.city) < 0) return false;
      if (state.types.length && state.types.indexOf(s.type_raw) < 0) return false;
      if (state.scope && !scopeMatch(s, state.scope)) return false;
      if (q) {
        var work = s.production && WORK_BY_ID[s.production];
        var castText = isStage(s) ? (s.cast || []).join(' ') : '';
        var hay = [s.id, s.title, s.venue, s.role, s.tour, s.city, s.change_note, s.special,
          castText, work ? work.title : '']
          .filter(Boolean).join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function filteredStage() { return filtered().filter(isStage); }

  function tally(list, keyFn) {
    var map = {};
    list.forEach(function (s) {
      var k = keyFn(s);
      if (!k || PLACEHOLDER.test(String(k).trim())) return;
      map[k] = (map[k] || 0) + 1;
    });
    return Object.keys(map).map(function (k) { return { k: k, v: map[k] }; })
      .sort(function (a, b) { return b.v - a.v; });
  }

  function groupByYear(list) {
    var out = {};
    list.forEach(function (s) {
      var y = String(s.date).slice(0, 4);
      (out[y] || (out[y] = [])).push(s);
    });
    return out;
  }

  /* 角色：人间失格按场次标注拆分；弗兰肯斯坦「维克多&雅克」不拆 */
  function roleDisplay(s) {
    if (!s.role) return '';
    if (s.title === '弗兰肯斯坦') return '维克多 & 雅克';
    return s.role.replace(/、/g, ' / ');
  }
  function roleTokens(s) {
    if (!s.role) return [];
    if (s.title === '弗兰肯斯坦') return ['维克多&雅克'];
    return s.role.split('、').map(function (r) { return r.trim(); }).filter(Boolean);
  }

  function specialTags(s) {
    if (!s.special) return [];
    return s.special.split(/[、,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function specialClass(t) {
    if (/首演|预演|试演|首场/.test(t)) return 'red';
    if (/末场|末演/.test(t)) return 'ink';
    if (/签售|生日|特返|加场|加演|百场|场$/.test(t)) return 'gold';
    return 'gray';
  }

  function shortTitle(t) {
    var s = String(t || '');
    var m = s.match(/《([^》]+)》/);
    if (m) s = m[1];
    return s.replace(/^音乐剧/, '').replace(/^《|》$/g, '');
  }

  /* 记录标题：音乐剧 / 话剧用「相关剧目」（作品名），其余类型用详细「剧目」列 */
  function recTitle(s) {
    var work = s.production && WORK_BY_ID[s.production];
    /* 音乐剧沿用作品短名 */
    if (s.type === 'musical') return (work && work.title) || s.title || '';
    /* 音乐发行：标题用歌名（s.title），简介（s.full）单独展示 */
    if (s.category === '音乐发行') return s.title || s.full || '';
    /* 音乐会、文娱盛典（节目）：用「剧目」列（s.full 或 s.title），不回退到作品名 */
    if (s.category === '音乐现场' || s.category === '文娱盛典') {
      return s.full || s.title || (work ? work.title : '');
    }
    return s.full || s.title || (work ? work.title : '');
  }

  /* ================= 通用片段 ================= */
  function tagHTML(text, cls) {
    return '<i class="tag ' + (cls || 'gray') + '">' + esc(text) + '</i>';
  }
  function statusTag(s) {
    if (!STATUS_LABEL[s.status]) return '';
    if (s.status === 'cancel' || s.status === 'postpone') return tagHTML(STATUS_LABEL[s.status], 'warn');
    /* 官方口径统一叫「卡司变更」，无论是否本人未上台（划线已足够区分） */
    return tagHTML(STATUS_LABEL[s.status], s.status === 'cast' && noShow(s) ? 'warn' : 'gray');
  }
  var TYPE_CLASS = {
    '舞台演艺': 't-stage', '音乐现场': 't-live', '文娱盛典': 't-gala',
    '媒体宣传': 't-media', '线下宣发': 't-promo', '品牌商务': 't-brand',
    '图文刊物': 't-print', '音乐发行': 't-audio'
  };
  /* 分类目录（大类 → 类型），来自原数据表「类型目录」sheet；顺序固定 */
  var CAT_ORDER = ['舞台演艺', '音乐现场', '音乐发行', '影视剧', '媒体宣传', '线下宣发', '文娱盛典', '图文刊物', '品牌商务'];
  /* 日历色块 / 圆点按大类着色；取消 / 延期统一为 off */
  var CAT_DOT = {
    '舞台演艺': 'musical', '音乐现场': 'concert', '音乐发行': 'audio',
    '影视剧': 'film', '媒体宣传': 'media', '线下宣发': 'promo', '文娱盛典': 'gala',
    '图文刊物': 'print', '品牌商务': 'brand'
  };
  function typeText(s) {
    return s.type_raw || TYPE_LABEL[s.type] || s.type || '';
  }
  function typeTag(s) {
    var label = typeText(s);
    if (!label) return '';
    return tagHTML(label, TYPE_CLASS[s.category] || 'gray');
  }
  function workHref(s) {
    if (s.production && WORK_BY_ID[s.production]) return '#/works/' + s.production;
    return '#/overview?q=' + encodeURIComponent(s.title || '');
  }
  function recordHref(s) {
    return '#/record/' + encodeURIComponent(s.id);
  }
  /* 筛选栏按钮文字：render 构建字符串与 bind 手动同步共用，避免两处不一致 */
  function typeFilterLabel() {
    if (state.types.length === 1) return state.types[0];
    if (state.types.length > 1) return state.types.length + ' 个类型';
    return '全部类型';
  }
  function cityFilterLabel() {
    if (state.cities.length === 1) return state.cities[0];
    if (state.cities.length > 1) return state.cities.length + ' 个城市';
    return '全部城市';
  }
  /* 弹层按钮的下拉箭头（总览筛选 / 报告筛选共用） */
  var POP_CARET = '<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
  function kpiHTML(v, label) {
    return '<div class="kpi"><b>' + esc(v) + '</b><span>' + esc(label) + '</span></div>';
  }
  function kpiLinkHTML(v, label, href) {
    return '<a class="kpi is-link" href="' + esc(href) + '"><b>' + esc(v) + '</b><span>' + esc(label) + '</span></a>';
  }
  function barPanel(title, rows, limit, unit, note, scroll) {
    var top = rows.slice(0, limit || 12);
    if (!top.length) return '';
    var max = Math.max.apply(null, top.map(function (r) { return r.v; }).concat([1]));
    return '<div class="panel' + (scroll ? ' panel-scroll' : '') + '"><h2>' + esc(title) +
      (scroll ? '<span class="count">共 ' + rows.length + ' 部</span>' : '') + '</h2>' +
      (scroll ? '<p class="panel-note panel-note-top">列表可上下滑动查看全部</p>' : '') +
      '<div class="bar-list">' + top.map(function (r) {
        return '<div class="bar-row">' +
          '<div class="bar-label" title="' + esc(r.k) + '">' + esc(r.k) + '</div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' +
            Math.max(2, Math.round(r.v / max * 100)) + '%"></div></div>' +
          '<div class="bar-val">' + r.v + (unit || '') + '</div>' +
        '</div>';
      }).join('') + '</div>' +
      (note ? '<p class="panel-note">' + esc(note) + '</p>' : '') + '</div>';
  }

  function downloadBlob(text, filename, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }

  function icsFor(s) {
    var work = s.production && WORK_BY_ID[s.production];
    var title = recTitle(s);
    var start = s.date.replace(/-/g, '');
    var hm = (s.time || '19:30').replace(':', '');
    var dtStart = start + 'T' + hm + '00';
    var endH = parseInt(hm.slice(0, 2), 10) + 2;
    var dtEnd = start + 'T' + pad2(endH) + hm.slice(2) + '00';
    var desc = [];
    if (s.role) desc.push('饰 ' + roleDisplay(s));
    if (s.special) desc.push(s.special);
    if (s.status && STATUS_LABEL[s.status]) desc.push(STATUS_LABEL[s.status]);
    if (s.cast && s.cast.length) {
      var others = s.cast.filter(function(n){ return n !== '叶麒圣'; });
      if (others.length) desc.push('同场：' + others.join('、'));
    }
    if (s.change_note) desc.push('备注：' + s.change_note);
    desc.push('数据来源：叶麒圣演出档案');
    function ics(s2) {
      return String(s2).replace(/\\/g, '\\\\').replace(/;/g, '\\;')
        .replace(/,/g, '\\,').replace(/\n/g, '\\n');
    }
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//YQS Archive//CN', 'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:' + s.id + '@yqs-archive',
      'DTSTAMP:' + stamp,
      'DTSTART:' + dtStart,
      'DTEND:' + dtEnd,
      'SUMMARY:' + ics(((work && work.typeLabel) || TYPE_LABEL[s.type] || '演出') + '《' + title + '》'),
      'LOCATION:' + ics([s.city, s.venue].filter(Boolean).join(' · ')),
      'DESCRIPTION:' + ics(desc.join(' / ')),
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
  }

  /* ================= 模块 ================= */
  /* 社交平台：各平台账号头像 + @ID + 平台名，首页照片下方横排一行 */
  function socialHTML() {
    var list = SITE.social || [];
    if (!list.length) return '';
    return '<div class="soc-row">' + list.map(function (x) {
      var handle = (x.at === false ? '' : '@') + x.name;
      return '<a class="soc" href="' + esc(x.url) + '" target="_blank" rel="noopener" title="' +
          esc(x.label + ' · ' + handle + (x.note ? ' · ' + x.note : '')) + '">' +
        '<span class="soc-av">' + (x.avatar
          ? '<img src="' + esc(imgUrl(x.avatar)) + '" alt="' + esc(x.label + ' 账号头像') + '" loading="lazy">'
          : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.6" r="3.5"/>' +
            '<path d="M5.2 20c.6-3.6 3.4-5.8 6.8-5.8s6.2 2.2 6.8 5.8"/></svg>') + '</span>' +
        '<span class="soc-id">' + esc(handle) + '</span>' +
        '<span class="soc-plat">' + esc(x.label) + '</span></a>';
    }).join('') + '</div>';
  }
  function nextShowHTML() {
    /* "下一场"算舞台演艺 + 音乐现场（排除彩蛋/声音出演/展演），不含采访等 */
    var up = ACTUAL.filter(function (s) { return s.date >= TODAY && isStageCountable(s); })
      .sort(function (a, b) { return timeCmp(a, b, true); });
    if (!up.length) {
      return '<div class="next-show is-empty"><p class="eyebrow">下一场</p>' +
        '<h2>暂未公布新的排期</h2>' +
        '<p>已有记录更新至 ' + esc(META.updated_at || '—') + '，新场次公布后会出现在这里。</p></div>';
    }
    var s = up[0];
    var work = s.production && WORK_BY_ID[s.production];
    var n = diffDays(TODAY, s.date);
    return '' +
      '<div class="next-show is-link" data-href="' + recordHref(s) + '" role="link" tabindex="0">' +
        '<div class="ns-main">' +
          '<p class="eyebrow">下一场</p>' +
          '<h2 class="ns-title"><a href="' + recordHref(s) + '">' + esc(recTitle(s)) + '</a>' +
            (s.role ? '<span class="ns-role">饰 ' + esc(roleDisplay(s)) + '</span>' : '') + '</h2>' +
          '<p class="ns-meta">' + esc(fmtDate(s.date)) + ' ' + esc(weekdayTagged(s.date)) +
            (s.time ? ' ' + timeHTML(s.time) : '') +
            specialTags(s).map(function (t) {
              return '<span class="ns-tag">' + esc(t) + '</span>';
            }).join('') + '</p>' +
          ([s.city, s.venue].filter(Boolean).length
            ? '<p class="ns-place">' + esc([s.city, s.venue].filter(Boolean).join(' · ')) + '</p>' : '') +
        '</div>' +
        '<div class="ns-count"><b>' + (n === 0 ? '今' : n) + '</b><span>' + (n === 0 ? '天' : '天后') + '</span></div>' +
      '</div>';
  }

  function bindNextShow(root) {
    var card = root.querySelector('.next-show[data-href]');
    if (!card) return;
    function go() {
      var href = card.getAttribute('data-href') || '';
      if (href) location.hash = href.replace(/^#/, '');
    }
    card.addEventListener('click', function (e) {
      if (e.target.closest('a')) return;
      go();
    });
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
    });
  }

  function showDetailHTML(id) {
    var s = BY_ID[id];
    if (!s) {
      return '<div class="panel"><p class="panel-note">未找到这条演出记录。</p>' +
        '<a class="btn" href="#/overview">返回总览</a></div>';
    }
    var work = s.production && WORK_BY_ID[s.production];
    var dayOnly = String(s.date || '').length === 10;
    var dateText = fmtDate(s.date) + (dayOnly ? ' ' + weekdayOf(s.date) : '');
    var precision = s.date_precision === 'month' ? '日期仅精确到月'
      : s.date_precision === 'year' ? '日期仅精确到年' : '';
    var isMedia = MEDIA_CATS[s.category] === 1;
    var rows = isMedia
      ? [
          ['平台 / 场地', s.venue],
          ['类型', s.type_raw],
          ['分类', s.category],
          ['城市', s.city],
          ['日期精度', precision]
        ]
      : [
          ['城市', s.city],
          ['剧场', s.venue],
          ['分类', s.category],
          ['巡演', s.tour],
          ['日期精度', precision]
        ];
    rows = rows.filter(function (r) { return r[1]; });

    var fullRows;
    if (s.category === '音乐发行') {
      /* 音乐发行：制作简介（曲目简介已在 hero 标题下方展示） */
      fullRows = [
        ['制作简介', s.change_note]
      ].filter(function (r) { return r[1]; });
    } else {
      fullRows = [
        ['卡司', (s.cast || []).join('、')],
        ['备注', s.change_note]
      ].filter(function (r) { return r[1]; });
    }

    var heroPoster = (work && work.poster) ? work.poster : '';

    return '<div class="record-detail">' +
      '<a class="back-link" href="#/overview">‹ 返回总览</a>' +
      '<div class="rd-hero' + (heroPoster ? ' has-poster' : '') + '">' +
        (heroPoster ? '<a class="rd-poster" href="' + esc(workHref(s)) + '"><img src="' + esc(imgUrl(heroPoster, { thumb: true })) + '" alt="' + esc(work.title) + '海报" loading="lazy"></a>' : '') +
        '<div class="rd-hero-text">' +
          '<p class="rd-date">' + esc(dateText) + (s.time ? ' · <b>' + esc(s.time) + '</b>' : '') + '</p>' +
          '<p class="rd-code" title="素材按此编号命名">编号 ' + esc(s.id) + '</p>' +
          '<h2 class="rd-title">' + (work ? '<a href="' + workHref(s) + '">' + esc(recTitle(s)) + '</a>' : esc(recTitle(s) || '未命名场次')) + '</h2>' +
          (s.category === '音乐发行' && s.full && s.full !== s.title ? '<p class="rd-intro">' + esc(s.full) + '</p>' : '') +
          (s.role ? '<p class="rd-role">饰 ' + esc(roleDisplay(s)) + '</p>' : '') +
          '<div class="rd-tags">' + typeTag(s) +
            specialTags(s).map(function (t) { return tagHTML(t, specialClass(t)); }).join('') +
            statusTag(s) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="panel"><h2>' + (isMedia ? '本条信息' : '本场信息') + '</h2>' +
        '<dl class="rd-grid">' + rows.map(function (r) {
          return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
        }).join('') + '</dl>' +
        (fullRows.length ? '<dl class="rd-full">' + fullRows.map(function (r) {
          /* 制作简介：每个 ； 后换行（音乐发行条目） */
          var val = r[1];
          if (r[0] === '制作简介') val = esc(val).replace(/；/g, '；<br>');
          else val = esc(val);
          return '<div><dt>' + esc(r[0]) + '</dt><dd>' + val + '</dd></div>';
        }).join('') + '</dl>' : '') +
      '</div>' +
      photosPanelHTML(s.photos, '图片', recTitle(s)) +
      linksPanelHTML(s.links, '相关链接', '') +
      (work ? '<div class="rd-more"><a class="btn" href="' + workHref(s) + '">查看作品档案 →</a></div>' : '') +
    '</div>';
  }

  var MODULES = {

    /* ---------- 首页 ---------- */
    hero: {
      label: '首页头图',
      render: function () {
        var citySet = {};
        PERFORMED.forEach(function (s) { if (s.city) citySet[s.city] = 1; });
        var cities = Object.keys(citySet).length;
        var startYear = PERFORMED.length ? String(PERFORMED[0].date).slice(0, 4) : '2013';
        var bioLines = String(SITE.bio || '').split('\n').filter(function (x) { return x.trim(); });
        return '' +
          '<section class="hero">' +
            '<div class="hero-main">' +
              '<p class="hero-bio">' + bioLines.map(function (line) {
                return '<span>' + esc(line) + '</span>';
              }).join('') + '</p>' +
              '<button type="button" class="bio-award-btn" data-award-open>获奖记录</button>' +
            '</div>' +
            '<div class="hero-shot' + (SITE.portrait ? ' has-img' : '') + '">' +
              (SITE.portrait
                ? '<div class="portrait-rotation" id="portrait-rotation">' +
                    portraitList().map(function (p, i) {
                      return '<a href="' + esc(imgUrl(p)) + '" data-gallery="1" class="portrait-link' + (i === 0 ? ' active' : '') + '"><img src="' + esc(imgUrl(p)) + '" alt="叶麒圣肖像 ' + (i + 1) + '" class="' + (i === 0 ? 'active' : '') + '"></a>';
                    }).join('') +
                  '</div>' +
                  '<span class="portrait-hint">点击查看图集</span>'
                : '<span>肖像 / 剧照</span><em>素材待补</em>') +
            '</div>' +
          '</section>' +
          socialHTML() +
          nextShowHTML() +
          '<div class="stat-strip">' +
            (annualEdition('') ? '<a class="kpi is-link stat-annual" href="#/annual" title="2026年终总结"><img src="' + esc(imgUrl(annualEdition('').thumb)) + '" alt="2026年终总结"></a>' : '') +
            (annualEdition('2025') ? '<a class="kpi is-link stat-annual" href="#/annual/2025" title="2025年终总结"><img src="' + esc(imgUrl(annualEdition('2025').thumb)) + '" alt="2025年终总结"></a>' : '') +
            kpiLinkHTML(worksByType('音乐剧'), '部音乐剧', '#/works?wf=musical') +
            kpiLinkHTML(cities, '个城市', '#/cities') +
            '<a class="kpi is-link kpi-year" href="#/report?tab=total"><b>' + esc(startYear) + '</b><span>年至今</span></a>' +
          '</div>';
      },
      bind: function (root) {
        initPortraitRotation();
        initLightbox(root);
        bindNextShow(root);
        var btn = root.querySelector('[data-award-open]');
        if (!btn) return;
        btn.addEventListener('click', function () {
          var list = (SITE.awards || []).map(function (a, i) {
            var dateStr = a.date || "";
            // 2014-04-08 → yyyy 换行 mm.dd
            var year = "", md = "";
            if (dateStr.length >= 10) {
              year = dateStr.slice(0, 4);
              md = dateStr.slice(5, 7) + "." + dateStr.slice(8, 10);
            }
            return '<li><span class="aw-year"><b>' + esc(year) + '</b><em>' + esc(md) + '</em></span>' +
              '<span class="aw-title"><b>' + esc(a.title) + '</b>' +
              (a.note ? '<em>' + esc(a.note) + '</em>' : '') + '</span></li>';
          }).join('');
          var wrap = document.createElement('div');
          wrap.className = 'aw-modal an-modal';
          wrap.innerHTML =
            '<div class="an-modal-box aw-modal-box" role="dialog" aria-modal="true" aria-label="获奖记录">' +
              '<button type="button" class="an-modal-x" aria-label="关闭">×</button>' +
              '<header class="aw-modal-head">' +
                '<span class="aw-modal-kicker">AWARDS</span>' +
                '<h3 class="aw-modal-title">获奖记录</h3>' +
              '</header>' +
              '<ul class="awards aw-modal-list">' + (list || '<li class="aw-empty">暂无记录</li>') + '</ul>' +
            '</div>';
          document.body.appendChild(wrap);
          function close() {
            wrap.parentNode && wrap.parentNode.removeChild(wrap);
            document.removeEventListener('keydown', onKey);
          }
          function onKey(e) { if (e.key === 'Escape') close(); }
          wrap.addEventListener('click', function (e) {
            if (e.target === wrap || e.target.classList.contains('an-modal-x')) close();
          });
          document.addEventListener('keydown', onKey);
        });
      }
    },

    nextshow: {
      label: '下一场倒计时',
      render: function () {
        return nextShowHTML();
      },
      bind: function (root) {
        bindNextShow(root);
      }
    },

    entries: {
      label: '页面入口',
      render: function () {
        /* 快捷入口已删：日历/报告/作品/总览与底部导航重复，年终入口并入首页统计行 */
        return '';
      },
      /* 首页首次进入弹一次年终总结封面（每个会话只弹一次） */
      bind: function (root) {
        var ed = annualEdition('');
        if (state.page !== 'home' || !ed) return;
        var KEY = 'yqs-annual-tip';
        try { if (sessionStorage.getItem(KEY) === '1') return; } catch (e) { return; }
        var wrap = document.createElement('div');
        wrap.className = 'an-modal';
        wrap.innerHTML =
          '<div class="an-modal-box" role="dialog" aria-modal="true" aria-label="' + esc(ANNUAL_TITLE) + '">' +
            '<button type="button" class="an-modal-x" aria-label="关闭">×</button>' +
            '<a class="an-modal-img" href="#/annual/' + esc(ed.year) + '"><img src="' + esc(imgUrl(ed.cover)) +
              '" alt="' + esc(ANNUAL_TITLE) + ' 首图"></a>' +
          '</div>';
        document.body.appendChild(wrap);
        function close() {
          try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
          wrap.parentNode && wrap.parentNode.removeChild(wrap);
          document.removeEventListener('keydown', onKey);
        }
        function onKey(e) { if (e.key === 'Escape') close(); }
        wrap.addEventListener('click', function (e) {
          if (e.target === wrap || e.target.classList.contains('an-modal-x')) close();
          else if (e.target.closest && e.target.closest('a')) close();
        });
        document.addEventListener('keydown', onKey);
      }
    },

    recent: {
      label: '近期演出',
      render: function () {
        var past = ACTUAL_STAGE.filter(function (s) { return s.date < TODAY; }).slice(-3).reverse();
        /* 未演 3 场：倒序排，最近的一场贴着「今天」 */
        var future = ACTUAL_STAGE.filter(function (s) { return s.date >= TODAY; }).slice(0, 3).reverse();
        if (!past.length && !future.length) return '';
        var now = toDate(TODAY);
        var nowRow = '<div class="tl-now"><span class="tl-now-k">今天</span>' +
          '<b>' + pad2(now.getMonth() + 1) + '.' + pad2(now.getDate()) + '</b>' +
          (weekShort(TODAY) ? '<em>' + esc(weekdayTagged(TODAY)) + '</em>' : '') + '</div>';
        var rows = function (list) { return list.map(ovRowHTML).join(''); };
        var tip = '<svg class="rail-tip" viewBox="0 0 13 8" aria-hidden="true">' +
          '<path d="M1 7 L6.5 1.5 L12 7" fill="none" stroke="currentColor" stroke-width="1.3" ' +
          'stroke-linecap="round" stroke-linejoin="round"/></svg>';
        return '<div class="home-search">' +
            '<input id="home-q" type="search" placeholder="搜剧目、角色、城市或同场演员" autocomplete="off">' +
            '<button class="btn primary sm" id="home-go" type="button">搜索</button>' +
          '</div>' +
          '<div class="panel is-link"><div class="panel-head"><h2>近期演出</h2>' +
          '<a class="more" href="#/calendar">全部日历 →</a></div>' +
          '<div class="recent-wrap">' +
            (future.length
              ? '<div class="recent-grp">' +
                  '<div class="recent-rail rail-up">' + tip + '<i class="rail-label">Upcoming</i></div>' +
                  '<div class="recent-block ov-list">' + rows(future) + '</div>' +
                '</div>'
              : '') +
            nowRow +
            (past.length
              ? '<div class="recent-grp">' +
                  '<div class="recent-rail rail-down">' + tip + '<i class="rail-label">Past</i></div>' +
                  '<div class="recent-block ov-list">' + rows(past) + '</div>' +
                '</div>'
              : '') +
          '</div></div>';
      },
      bind: function (root) {
        var input = root.querySelector('#home-q');
        var btn = root.querySelector('#home-go');
        if (input && btn) {
          var go = function () {
            var v = (input.value || '').trim();
            if (!v) { input.focus(); return; }
            location.hash = '#/overview?q=' + encodeURIComponent(v);
          };
          btn.addEventListener('click', go);
          input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') go();
          });
        }
        /* 整张近期演出卡片可点：跳到日历 */
        var panel = root.querySelector('.panel.is-link');
        if (panel) {
          panel.addEventListener('click', function (e) {
            if (e.target.closest('a')) return;
            location.hash = '#/calendar';
          });
        }
      }
    },

    featured: {
      label: '代表作品',
      render: function () {
        var picks = ['w19', 'w25', 'w18', 'w29', 'w21', 'w20'];
        var list = picks.map(function (id) { return WORK_BY_ID[id]; }).filter(Boolean);
        return '<div class="panel"><div class="panel-head"><h2>代表作品</h2>' +
          '<a class="more" href="#/works">全部作品 →</a></div>' +
          '<div class="work-grid">' + list.map(workCardHTML).join('') + '</div></div>';
      }
    },

    career: {
      label: '职业时间轴与荣誉',
      render: function () {
        var tl = (SITE.timeline || []).map(function (x) {
          return '<li><span class="tl-date">' + esc(x.date) + '</span>' +
            '<div class="tl-body"><b>' + esc(x.title) + '</b><p>' + esc(x.text) + '</p></div></li>';
        }).join('');
        var aw = (SITE.awards || []).map(function (a) {
          var fmt = (a.date || "").replace(/-/g, ".");
          return '<li><span class="aw-year">' + esc(fmt) + '</span><span class="aw-title">' + esc(a.title) + '</span></li>';
        }).join('');
        return '<div class="two-col">' +
          '<div class="panel"><h2>职业时间轴</h2><ul class="tl">' + tl + '</ul></div>' +
          '<div class="panel"><h2>获奖与荣誉</h2><ul class="awards">' + aw + '</ul></div>' +
        '</div>';
      }
    },

    about: {
      label: '音乐作品与链接',
      render: function () {
        /* 首页代表作品：固定 9 首 */
        var picks = ['s1275', 's0823', 's1034', 's0860', 's0330', 's1284', 's1023', 's1059', 's0682'];
        var list = picks.map(function (id) {
          var s = SHOWS.find(function (x) { return x.id === id; });
          if (!s) return null;
          return { date: s.date, title: s.title, group: '', kind: s.type_raw, intro: s.full, credit: s.change_note, s: s };
        }).filter(Boolean);
        return '<div class="panel"><div class="panel-head"><h2>音乐作品</h2>' +
          '<a class="more" href="#/works" data-jump="music">全部音乐作品 →</a></div>' +
          list.map(musicCardHTML).join('') + '</div>';
      },
      bind: function (root) {
        var link = root.querySelector('[data-jump]');
        if (link) link.addEventListener('click', function (e) {
          e.preventDefault();
          state.workJump = link.getAttribute('data-jump');
          state.page = 'works';
          refreshData();
        });
      }
    },

    /* ---------- 日历 ---------- */
    cal: {
      label: '排期日历',
      data: true,
      render: function () {
        if (!state.calYear) initCalMonth();
        var nextHTML = nextShowHTML();
        var monthShows = calList();
        if (!state.calDay) {
          var todayIn = monthShows.filter(function (s) { return s.date === TODAY; })[0];
          var nextIn = monthShows.filter(function (s) { return s.date > TODAY; })[0];
          var lastPast = monthShows.filter(function (s) { return s.date < TODAY; }).slice(-1)[0];
          var pick = todayIn || nextIn || lastPast;
          state.calDay = pick ? pick.date.slice(8, 10) : '01';
        }

        var years = {};
        SHOWS.forEach(function (s) { years[String(s.date).slice(0, 4)] = 1; });

        return '' +
          nextHTML +
          '<div class="cal-head">' +
            '<div class="cal-picker">' +
              '<button id="cal-date-btn" class="f-citybtn' + (state.calPop ? ' is-active' : '') + '" type="button">' +
                '<span>' + esc(state.calYear + ' 年 ' + state.calMonth + ' 月') + '</span>' + POP_CARET +
              '</button>' +
            '</div>' +
            '<div class="cal-head-actions">' +
              '<button class="ghost sm" data-nav="-1" type="button" aria-label="上个月">‹</button>' +
              '<button class="ghost sm" data-today="1" type="button">今天</button>' +
              '<button class="ghost sm" data-nav="1" type="button" aria-label="下个月">›</button>' +
            '</div>' +
          '</div>' +
          '<div class="city-pop' + (state.calPop ? ' is-open' : '') + '" id="cal-pop">' +
            '<div class="cp-head"><b>选择年月：先选年份，再选月份</b></div>' +
            '<div class="cp-body"><ul class="cp-col cp-prov"></ul><ul class="cp-col cp-city"></ul></div>' +
          '</div>' +
          '<div class="cal-legend">' +
            CAT_ORDER.map(function (c) {
              return '<span><i class="dot ' + (CAT_DOT[c] || 'other') + '"></i>' + esc(c) + '</span>';
            }).join('') +
            '<span><i class="dot off"></i>取消 / 延期</span>' +
          '</div>' +
          '<div class="cal-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>' +
          '<div class="cal-grid">' + calGridHTML(monthShows) + '</div>' +
          '<div class="cal-day">' +
            '<div class="cal-day-head">' +
              '<div class="seg cal-mode">' +
                '<button type="button" data-cmode="month" class="' + (state.calMode === 'month' ? 'is-on' : '') + '">本月全部</button>' +
                '<button type="button" data-cmode="day" class="' + (state.calMode === 'day' ? 'is-on' : '') + '">只看当日</button>' +
              '</div>' +
            '</div>' +
            calDayListHTML(monthShows) +
          '</div>';
      },
      bind: function (root) {
        bindNextShow(root);
        root.querySelectorAll('[data-nav]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.calMonth += parseInt(btn.getAttribute('data-nav'), 10);
            if (state.calMonth < 1) { state.calMonth = 12; state.calYear--; }
            if (state.calMonth > 12) { state.calMonth = 1; state.calYear++; }
            state.calDay = '';
            refreshData();
          });
        });
        var todayBtn = root.querySelector('[data-today]');
        if (todayBtn) todayBtn.addEventListener('click', function () {
          state.calYear = +TODAY.slice(0, 4);
          state.calMonth = +TODAY.slice(5, 7);
          state.calDay = TODAY.slice(8, 10);
          refreshData();
        });
        /* 年月筛选：与总览一致的两级弹层（左年右月，均带计数，无「全部」） */
        var yc = {}, ymc = {};
        SHOWS.forEach(function (s) {
          var d = String(s.date || '');
          if (d.length >= 4) { var y4 = d.slice(0, 4); yc[y4] = (yc[y4] || 0) + 1; }
          if (d.length >= 7) { var k7 = d.slice(0, 7); ymc[k7] = (ymc[k7] || 0) + 1; }
        });
        mountTwoLevel(root, {
          btnSel: '#cal-date-btn', popId: 'cal-pop', flag: 'calPop', noAll: true,
          getLefts: function () {
            return Object.keys(yc).sort().map(function (y) {
              return { val: y, label: y + ' 年', count: yc[y] };
            });
          },
          getRights: function (y) {
            var out = [];
            for (var m = 1; m <= 12; m++) {
              var mm = pad2(m), c = y ? (ymc[y + '-' + mm] || 0) : 0;
              if (c) out.push({ val: String(m), label: m + ' 月', count: c });
            }
            return out;
          },
          curLeft: function () { return String(state.calYear); },
          curRight: function () { return String(state.calMonth); },
          onLeft: function (v) { if (v) { state.calYear = +v; state.calDay = ''; } },
          onRight: function (v) {
            if (!v) return;
            state.calMonth = +v;
            state.calDay = '';
            state.calMode = 'month';
          },
          label: function () { return state.calYear + ' 年 ' + state.calMonth + ' 月'; },
          isOn: function () { return false; }
        });
        var grid = root.querySelector('.cal-grid');
        if (grid) grid.addEventListener('click', function (e) {
          var cell = e.target.closest('.cal-cell.has');
          if (!cell) return;
          state.calDay = cell.getAttribute('data-day');
          state.calMode = 'day';
          refreshData();
          var detail = document.querySelector('.cal-day');
          if (detail && detail.scrollIntoView) detail.scrollIntoView();
        });
        root.querySelectorAll('[data-cmode]').forEach(function (b) {
          b.addEventListener('click', function () {
            state.calMode = b.getAttribute('data-cmode');
            refreshData();
          });
        });
        root.querySelectorAll('.day-card[data-href]').forEach(function (card) {
          card.addEventListener('click', function () {
            location.hash = card.getAttribute('data-href').replace(/^#/, '');
          });
        });
      }
    },

    /* ---------- 报告 ---------- */
    report: {
      label: '演出报告',
      data: true,
      render: function () {
        var years = tally(MUSICAL, function (s) { return s.date.slice(0, 4); })
          .map(function (r) { return r.k; }).sort().reverse();
        if (!state.reportYear || years.indexOf(state.reportYear) === -1) {
          /* 默认显示 2026 年 */
          state.reportYear = years.indexOf('2026') >= 0 ? '2026' : (years[0] || String(new Date().getFullYear()));
        }
        var annual = MUSICAL.filter(function (s) { return s.date.slice(0, 4) === state.reportYear; });
        var head = '<div class="report-head">' +
          '<div class="seg" role="tablist">' +
            '<button type="button" data-tab="annual" class="' + (state.reportTab === 'annual' ? 'is-on' : '') + '">年度报告</button>' +
            '<button type="button" data-tab="total" class="' + (state.reportTab === 'total' ? 'is-on' : '') + '">总报告</button>' +
          '</div>' +
          (state.reportTab === 'annual' ?
            '<div class="report-year-wrap">' +
              '<button id="rep-annual-btn" class="rep-annual' + (state.annualPop ? ' is-open' : '') +
                '" type="button"><span>年终总结</span>' + POP_CARET + '</button>' +
              '<button id="rep-year-btn" class="f-citybtn' + (state.repYearPop ? ' is-active' : '') + '" type="button">' +
                '<span>' + esc(state.reportYear + ' 年') + '</span>' + POP_CARET + '</button>' +
            '</div>' : '') +
          (state.reportTab === 'total' ? rangeBarHTML() : '') +
        '</div>' +
        (state.reportTab === 'annual' ?
          '<div class="city-pop' + (state.repYearPop ? ' is-open' : '') + '" id="rep-year-pop">' +
            '<div class="cp-head"><b>选择报告年份</b></div>' +
            '<div class="cp-body single"><ul class="cp-col cp-prov"></ul></div>' +
          '</div>' : '') +
        (state.reportTab === 'annual' ?
          '<div class="city-pop' + (state.annualPop ? ' is-open' : '') + '" id="rep-annual-pop">' +
            '<div class="cp-head"><b>选择年终总结</b></div>' +
            '<div class="cp-body single"><ul class="cp-col cp-prov"></ul></div>' +
          '</div>' : '') +
        (state.reportTab === 'total' ? rangePopsHTML() : '');
        return '<div class="report-top">' + head + '</div>' +
          (state.reportTab === 'annual' ? annualReport(annual) : totalReport());
      },
      bind: function (root) {
        root.querySelectorAll('[data-tab]').forEach(function (b) {
          b.addEventListener('click', function () {
            state.reportTab = b.getAttribute('data-tab');
            refreshData();
          });
        });
        /* 年度报告：年份单级弹层（与总览筛选同形式） */
        mountTwoLevel(root, {
          btnSel: '#rep-year-btn', popId: 'rep-year-pop', flag: 'repYearPop', single: true,
          getLefts: function () {
            return tally(MUSICAL, function (s) { return s.date.slice(0, 4); })
              .map(function (r) { return { val: r.k, label: r.k + ' 年', count: r.v }; })
              .sort(function (a, b) { return a.val < b.val ? 1 : -1; });
          },
          curLeft: function () { return state.reportYear; },
          onLeft: function (v) { if (v) state.reportYear = v; },
          label: function () { return state.reportYear + ' 年'; },
          isOn: function () { return false; }
        });
        /* 年度报告：年终总结下拉（按年份进入长图） */
        mountTwoLevel(root, {
          btnSel: '#rep-annual-btn', popId: 'rep-annual-pop', flag: 'annualPop', single: true,
          getLefts: function () {
            return ANNUAL_EDITIONS.map(function (e) {
              return { val: e.year, label: e.year + ' ' + ANNUAL_TITLE };
            });
          },
          curLeft: function () { return state.annualYear || (ANNUAL_EDITIONS[0] || {}).year; },
          onLeft: function (v) { if (v) location.hash = '#/annual/' + v; },
          label: function () { return '年终总结'; },
          isOn: function () { return false; }
        });
        /* 总报告：开始 / 结束年月，左年右月两级弹层（与总览同形式） */
        function rangeYears() {
          return tally(REPORT, function (s) { return s.date.slice(0, 4); })
            .map(function (r) { return { val: r.k, label: r.k + ' 年', count: r.v }; })
            .sort(function (a, b) { return a.val < b.val ? 1 : -1; });
        }
        function rangeMonths(year) {
          var counts = {};
          REPORT.forEach(function (s) {
            if (year && s.date.slice(0, 4) !== year) return;
            var m = s.date.slice(5, 7);
            counts[m] = (counts[m] || 0) + 1;
          });
          return Object.keys(counts).sort().map(function (m) {
            return { val: m, label: m + ' 月', count: counts[m] };
          });
        }
        mountTwoLevel(root, {
          btnSel: '#rep-from', popId: 'range-pop', flag: 'rangePop',
          leftAllLabel: '全部年份', rightAllLabel: '全年',
          getLefts: rangeYears, getRights: rangeMonths,
          curLeft: function () { return state.rangeY; },
          curRight: function () { return state.rangeM; },
          onLeft: function (v) { state.rangeY = v; state.rangeM = ''; },
          onRight: function (v) { state.rangeM = v; },
          onClear: function () { state.rangeY = ''; state.rangeM = ''; },
          label: function () { return ymText(state.rangeY, state.rangeM, '01', '全部'); },
          isOn: function () { return !!state.rangeY; }
        });
        mountTwoLevel(root, {
          btnSel: '#rep-to', popId: 'range2-pop', flag: 'range2Pop',
          leftAllLabel: '全部年份', rightAllLabel: '全年',
          getLefts: rangeYears, getRights: rangeMonths,
          curLeft: function () { return state.rangeY2; },
          curRight: function () { return state.rangeM2; },
          onLeft: function (v) { state.rangeY2 = v; state.rangeM2 = ''; },
          onRight: function (v) { state.rangeM2 = v; },
          onClear: function () { state.rangeY2 = ''; state.rangeM2 = ''; },
          label: function () { return ymText(state.rangeY2, state.rangeM2, '12', '全部'); },
          isOn: function () { return !!state.rangeY2; }
        });
        root.querySelectorAll('[data-range]').forEach(function (b) {
          b.addEventListener('click', function () {
            var v = b.getAttribute('data-range');
            if (!v) { state.rangeY = ''; state.rangeM = ''; state.rangeY2 = ''; state.rangeM2 = ''; }
            else { state.rangeY = v.slice(0, 4); state.rangeM = v.slice(5, 7); state.rangeY2 = ''; state.rangeM2 = ''; }
            refreshData();
          });
        });
        bindRoleClouds(root);
      }
    },

    /* ---------- 作品档案 ---------- */
    works: {
      label: '作品档案',
      data: true,
      render: function () {
        if (state.workId && WORK_BY_ID[state.workId]) return workDetailHTML(WORK_BY_ID[state.workId]);
        var filters = [
          ['all', '全部'], ['musical', '音乐剧'],
          ['play', '话剧'], ['concert', '音乐会'], ['program', '节目'], ['screen', '影视']
        ];
        /* 第二行：按全部档案大类分类，只跳到页面里对应的卡片 */
        var filters2 = [
          ['music', '音乐作品'], ['文娱盛典', '文娱盛典'],
          ['媒体宣传', '媒体宣传'], ['线下宣发', '线下宣发'],
          ['图文刊物', '图文刊物'], ['品牌商务', '品牌商务'],
          ['获奖记录', '获奖记录']
        ];
        var seg1 = '<div class="seg work-seg">' + filters.map(function (f) {
          return '<button type="button" data-wf="' + f[0] + '" class="' + (state.workFilter === f[0] ? 'is-on' : '') + '">' + f[1] + '</button>';
        }).join('') + '</div>';
        var seg2 = '<div class="seg work-seg seg-two">' + filters2.map(function (f) {
          var label = f[1].length > 2 ? f[1].slice(0, 2) + '<br>' + f[1].slice(2) : f[1];
          var anchor = 'sec-' + f[0];
          return '<button type="button" data-jump="' + f[0] + '" data-anchor="' + anchor + '" class="' +
            (state.workJump === f[0] ? 'is-on' : '') + '">' + label + '</button>';
        }).join('') + '</div>';
        var html = '<div class="work-filters">' + seg1 + seg2 + '</div>';

        /* 音乐作品板块（嵌入 works 模块内，layout 不再单独挂载 music 模块） */
        var musicRowsAll = musicRows();
        var list = PRODUCTIONS.filter(function (w) { return matchWorkFilter(w); })
          .sort(function (a, b) { return workStart(a) < workStart(b) ? 1 : -1; });
        var music = list.filter(function (w) { return w.typeLabel === '音乐剧'; });
        var play = list.filter(function (w) { return w.typeLabel === '话剧'; });
        var concerts = list.filter(function (w) { return w.category === '音乐现场'; });
        var programs = list.filter(function (w) { return w.category === '文娱盛典'; });
        var screens = list.filter(function (w) { return w.kind === 'screen'; });

        function section(title, arr, note) {
          if (!arr.length) return '';
          var scrollable = arr.length > 10;
          return '<div class="panel work-section"><div class="panel-head"><h2>' + esc(title) +
            '<span class="count">' + arr.length + '</span></h2>' +
            (note ? '<em class="panel-sub">' + esc(note) + '</em>' : '') + '</div>' +
            '<div class="work-grid' + (scrollable ? ' work-scroll' : '') + '">' + arr.map(workCardHTML).join('') + '</div>' +
            '</div>';
        }
        html += section('音乐剧', music);
        html += section('话剧', play);
        html += section('音乐会', concerts);
        html += section('节目', programs);

        /* 影视板块：按指定顺序，高度1行只露2个，其余横滑 */
        var screenOrder = ['f01', 'f02', 'f04', 'f03'];
        var screensOrdered = screenOrder.map(function (id) {
          return PRODUCTIONS.find(function (w) { return w.id === id; });
        }).filter(Boolean);
        html += '<div class="panel work-section"><div class="panel-head"><h2>影视' +
          '<span class="count">' + screensOrdered.length + '</span></h2>' +
          '<em class="panel-sub">电影 / 剧集 / 网剧</em></div>' +
          '<div class="work-grid work-scroll work-row-1">' +
          screensOrdered.map(workCardHTML).join('') +
          '</div></div>';

        /* 音乐作品板块（第二部分） */
        if (musicRowsAll.length) {
          var mGroups = [];
          ['专辑 / EP', '单曲 / OST', 'MV'].forEach(function (g) {
            var arr = musicRowsAll.filter(function (x) { return x.group === g; });
            if (arr.length) mGroups.push([g, arr]);
          });
          html += '<div class="panel" id="sec-music"><div class="panel-head"><h2>音乐作品' +
            '<span class="count">' + musicRowsAll.length + '</span></h2>' +
            '<em class="panel-sub">专辑 · 单曲 · OST · 作词 · MV</em></div>' +
            mGroups.map(function (g) {
              return '<div class="media-group"><h3>' + esc(g[0]) + '</h3>' +
                '<div class="music-scroll">' + g[1].map(musicCardHTML).join('') + '</div></div>';
            }).join('') +
            '</div>';
        }

        var allMedia = MEDIA;
        ['文娱盛典', '媒体宣传', '线下宣发', '图文刊物', '品牌商务'].forEach(function (c) {
          html += mediaPanelHTML(allMedia.filter(function (s) { return s.category === c; }), c, '', 'sec-' + c);
        });

        /* 获奖记录模块：与媒体板块同格式 */
        var awList = (SITE.awards || []);
        if (awList.length) {
          var awRows = awList.map(function (a) {
            var d = a.date || "";
            var y = d.slice(0, 4);
            var md = d.slice(5, 7) + "." + d.slice(8, 10);
            var meta = [a.note || ''].filter(Boolean).join(' · ');
            return '<div class="mini-row media-row award-row">' +
              '<span class="mr-date">' + esc(md) + '<em>' + esc(y) + '</em></span>' +
              '<span class="mr-main"><b>' + esc(a.title) + '</b>' +
                (meta ? '<i>' + esc(meta) + '</i>' : '') + '</span>' +
              '</div>';
          }).join('');
          html += '<div class="panel media-panel" id="sec-获奖记录">' +
            '<div class="panel-head"><h2>获奖记录' +
            '<span class="count">' + awList.length + '</span></h2></div>' +
            '<div class="mini-list">' + awRows + '</div></div>';
        }
        return html;
      },
      bind: function (root) {
        root.querySelectorAll('[data-wf]').forEach(function (b) {
          b.addEventListener('click', function () {
            state.workFilter = b.getAttribute('data-wf');
            state.workJump = '';
            refreshData();
          });
        });
        root.querySelectorAll('[data-jump]').forEach(function (b) {
          b.addEventListener('click', function () {
            state.workJump = b.getAttribute('data-jump');
            refreshData();
            scrollToSection(b.getAttribute('data-anchor'));
          });
        });
        var bar = root.querySelector('.work-filters');
        if (bar) mountWorkBar(bar);
        /* 从首页跳转过来时滚动到对应板块 */
        if (state.workJump) {
          var target = root.querySelector('#sec-' + state.workJump);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          state.workJump = '';
        }
        /* 城市与剧场：按实际行高裁到「表头 + 7 行」，其余滚动查看 */
        root.querySelectorAll('.place-scroll[data-rows]').forEach(function (box) {
          var rows = box.querySelectorAll('tbody tr');
          var head = box.querySelector('thead tr');
          var h = head ? head.getBoundingClientRect().height : 0;
          var n = Math.min(7, rows.length);
          for (var i = 0; i < n; i++) h += rows[i].getBoundingClientRect().height;
          if (h > 0) box.style.maxHeight = Math.ceil(h) + 'px';
        });
        initLightbox(root);
      }
    },

    /* ---------- 音乐作品 ---------- */
    music: {
      label: '音乐作品',
      data: true,
      render: function () {
        if (state.workId) return '';
        var rows = musicRows();
        if (!rows.length) return '';
        var groups = [];
        ['专辑 / EP', '单曲 / OST', 'MV'].forEach(function (g) {
          var arr = rows.filter(function (x) { return x.group === g; });
          if (arr.length) groups.push([g, arr]);
        });
        return '<div class="panel" id="sec-music"><div class="panel-head"><h2>音乐作品' +
          '<span class="count">' + rows.length + '</span></h2>' +
          '<em class="panel-sub">专辑 · 单曲 · OST · 作词 · MV</em></div>' +
          groups.map(function (g) {
            return '<div class="media-group"><h3>' + esc(g[0]) + '</h3>' +
              '<div class="music-scroll">' + g[1].map(musicCardHTML).join('') + '</div></div>';
          }).join('') +
          '</div>';
      }
    },

    /* ---------- 总览 ---------- */
    overview: {
      label: '记录总览',
      data: true,
      render: function () {
        if (state.showId) return showDetailHTML(state.showId);
        var list = filtered().slice().reverse();
        var shown = list.slice(0, state.limit);
        return '' +
          '<div class="ov-head">' +
            '<div><b>' + list.length + '</b> 条记录<span>演出记录收录，早期可能不全</span></div>' +
          '</div>' +
          (shown.length ? '<div class="ov-list">' + shown.map(ovRowHTML).join('') + '</div>' :
            '<div class="empty">没有符合条件的记录</div>') +
          (list.length > state.limit ?
            '<button class="load-more" id="more-btn" type="button">加载更多（还有 ' +
            (list.length - state.limit) + ' 条）</button>' : '');
      },
      bind: function (root) {
        var more = root.querySelector('#more-btn');
        if (more) more.addEventListener('click', function () {
          state.limit += 80;
          refreshData();
        });
        initLightbox(root);
      }
    },

    /* ---------- 筛选栏 ---------- */
    filters: {
      label: '筛选栏',
      render: function () {
        if (state.showId) return '';
        var caret = '<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
        function fbtn(id, label, on, active) {
          return '<button id="' + id + '" class="f-citybtn' + (on ? ' is-on' : '') +
            (active ? ' is-active' : '') + '" type="button"><span>' + esc(label) + '</span>' + caret + '</button>';
        }
        return '' +
          '<div class="filters">' +
            '<input id="q" type="search" placeholder="搜剧目 / 角色 / 城市 / 同场演员" autocomplete="off" value="' + esc(state.q) + '">' +
            filterRangeBarHTML() +
            '<div class="filter-row">' +
              fbtn('f-city', cityFilterLabel(), !!state.cities.length, !!state.cityPop) +
              fbtn('f-type', typeFilterLabel(), !!state.types.length, !!state.typePop) +
              '<button id="reset" class="ghost" type="button">重置</button>' +
            '</div>' +
            '<div class="f-chips" id="f-chips"></div>' +
          '</div>' +
          '<div class="city-pop' + (state.cityPop ? ' is-open' : '') + '" id="city-pop">' +
            '<div class="cp-head"><b>按城市筛选 · 可多选</b><button type="button" class="cp-clear">清除</button></div>' +
            '<div class="cp-body"><ul class="cp-col cp-prov"></ul><ul class="cp-col cp-city"></ul></div>' +
          '</div>' +
          '<div class="city-pop' + (state.typePop ? ' is-open' : '') + '" id="type-pop">' +
            '<div class="cp-head"><b>按类型筛选 · 可多选</b><button type="button" class="cp-clear">清除</button></div>' +
            '<div class="cp-body"><ul class="cp-col cp-prov"></ul><ul class="cp-col cp-city"></ul></div>' +
          '</div>';
      },
      bind: function (root) {
        if (state.showId) return;
        /* ---------- 开始 / 结束年月 + 省 / 市 / 类型多选 ---------- */
        var rangePicker = mountFilterRange(root);
        var recordPicker = mountCityTypeFilters(root, true);

        /* ---------- 搜索框 ---------- */
        var qEl = root.querySelector('#q');
        qEl.addEventListener('input', debounce(function (e) {
          state.q = e.target.value;
          state.limit = 60;
          refreshData();
        }, 160));

        /* ---------- 重置：清空全部筛选并同步所有弹层按钮 ---------- */
        root.querySelector('#reset').addEventListener('click', function () {
          state.q = ''; state.scope = '';
          clearDateRange();
          state.cities = []; state.types = [];
          state.limit = 60;
          state.cityPop = false; state.typePop = false;
          state.fltFromPop = false; state.fltToPop = false;
          qEl.value = '';
          if (recordPicker) recordPicker.sync();
          if (rangePicker) rangePicker.sync();
          refreshData();
        });
      }
    },

    /* ---------- 兼容旧模块 ---------- */
    timeline: {
      label: '年表（旧）',
      data: true,
      settings: [{ key: 'order', label: '排序', type: 'select', options: [['desc', '新的在上'], ['asc', '旧的在上']] }],
      render: function (st) {
        var desc = (st.order || 'desc') === 'desc';
        var list = filtered().slice().sort(function (a, b) {
          return timeCmp(a, b, !desc);
        });
        if (!list.length) return '<div class="empty">没有符合条件的记录</div>';
        var counts = {};
        list.forEach(function (s) {
          if (!isActualShow(s)) return;
          var y = String(s.date || '').slice(0, 4);
          counts[y] = (counts[y] || 0) + 1;
        });
        var html = '', curY = null;
        list.forEach(function (s) {
          var y = String(s.date || '').slice(0, 4);
          if (y !== curY) {
            if (curY !== null) html += '</div>';
            curY = y;
            html += '<div class="year-block"><div class="year-head"><strong>' + esc(y) + '</strong><span>' +
              (counts[y] || 0) + ' 场</span></div>';
          }
          html += recHTML(s);
        });
        return html + (curY !== null ? '</div>' : '');
      }
    },

    stats: {
      label: '统计（旧）',
      data: true,
      settings: [{ key: 'topN', label: '榜单条数', type: 'number', min: 3, max: 30 }],
      render: function (st) {
        var topN = parseInt(st.topN, 10) || 12;
        var list = filteredStage();
        var years = tally(list, function (s) { return String(s.date || '').slice(0, 4); });
        var titles = tally(list, function (s) { return s.title; });
        var cities = tally(list, function (s) { return s.city; });
        return '<div class="kpis">' + kpiHTML(titles.length, '剧目') +
          kpiHTML(cities.length, '城市') + kpiHTML(years.length, '年份') + '</div>' +
          barPanel('剧目 Top ' + topN, titles, topN, ' 场') +
          barPanel('城市分布', cities, 10, ' 场');
      }
    },

    note: {
      label: '文字段落',
      settings: [{ key: 'text', label: '内容', type: 'textarea' }],
      render: function (st) {
        if (!st.text) return '<p class="mod-note">（空文字段落，可在编辑模式里填写内容）</p>';
        return '<p class="mod-note">' + esc(st.text) + '</p>';
      }
    },

    divider: {
      label: '分隔线',
      render: function () { return '<hr class="mod-hr">'; }
    },

    /* ---------- 年终总结：长图逐张满屏阅读 ---------- */
    annual: {
      label: '年终总结',
      render: function () {
        var ed = annualEdition(state.annualYear);
        if (!ed || !ed.pages.length) return '<p class="mod-err">年终总结图片待补。</p>';
        state.annualYear = ed.year;
        var n = ed.pages.length;
        var slides = ed.pages.map(function (src, i) {
          return '<section class="an-slide' + (i === 0 ? ' is-on' : '') + '" data-i="' + i + '">' +
            '<div class="an-loading">加载中…</div>' +
            '<img src="' + esc(imgUrl(src)) + '" alt="' + esc(ed.year + ' ' + ANNUAL_TITLE) + ' 第 ' + (i + 1) + ' 张"' +
            (i ? ' loading="lazy"' : '') + ' onload="this.parentNode.classList.add(\'is-loaded\')" onerror="this.remove()">' +
          '</section>';
        }).join('');
        var dots = ed.pages.map(function (_, i) {
          return '<button type="button" class="an-dot' + (i === 0 ? ' is-on' : '') +
            '" data-go="' + i + '" aria-label="第 ' + (i + 1) + ' 张"></button>';
        }).join('');
        return '<div class="annual">' +
          '<div class="an-top">' +
            '<a class="an-back" href="#/report">‹ 报告</a>' +
            '<b class="an-title">' + esc(ed.year + ' ' + ANNUAL_TITLE) + '</b>' +
            '<span class="an-count"><b id="an-cur">1</b> / ' + n + '</span>' +
          '</div>' +
          '<div class="an-body" id="an-body">' + slides + '</div>' +
          '<div class="an-bot">' +
            '<button type="button" class="an-btn" id="an-prev" aria-label="上一张" disabled>‹</button>' +
            '<div class="an-dots">' + dots + '</div>' +
            '<button type="button" class="an-btn" id="an-next" aria-label="下一张">›</button>' +
          '</div>' +
        '</div>';
      },
      bind: function (root) {
        var body = root.querySelector('#an-body');
        if (!body) return;
        var slides = [].slice.call(body.querySelectorAll('.an-slide'));
        var n = slides.length, i = 0;
        var cur = root.querySelector('#an-cur');
        var prev = root.querySelector('#an-prev'), next = root.querySelector('#an-next');
        var dots = [].slice.call(root.querySelectorAll('.an-dot'));
        function go(k) {
          k = Math.max(0, Math.min(n - 1, k));
          i = k;
          slides.forEach(function (s, j) {
            s.classList.toggle('is-on', j === k);
            if (j === k) s.scrollTop = 0;
          });
          dots.forEach(function (d, j) { d.classList.toggle('is-on', j === k); });
          if (cur) cur.textContent = String(k + 1);
          if (prev) prev.disabled = k === 0;
          if (next) next.disabled = k === n - 1;
        }
        if (prev) prev.addEventListener('click', function () { go(i - 1); });
        if (next) next.addEventListener('click', function () { go(i + 1); });
        dots.forEach(function (d) {
          d.addEventListener('click', function () { go(+d.getAttribute('data-go')); });
        });
        /* 左右滑动翻张；上下滑动留给长图本身 */
        var sx = 0, sy = 0;
        body.addEventListener('touchstart', function (e) {
          var t = e.touches[0];
          sx = t.clientX; sy = t.clientY;
        }, { passive: true });
        body.addEventListener('touchend', function (e) {
          var t = e.changedTouches[0];
          var dx = t.clientX - sx, dy = t.clientY - sy;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.2) go(i + (dx < 0 ? 1 : -1));
        }, { passive: true });
        function onKey(e) {
          if (!document.body.contains(root)) {
            document.removeEventListener('keydown', onKey);
            return;
          }
          if (e.key === 'ArrowRight') go(i + 1);
          if (e.key === 'ArrowLeft') go(i - 1);
        }
        document.addEventListener('keydown', onKey);
      }
    },

    /* ---------- 剧场目录 / 城市列表（报告卡片 3、4 的明细页） ---------- */
    venues: {
      label: '剧场目录',
      data: true,
      render: function () {
        var list = dirRecords('venue');
        var vN = tally(list, function (s) { return s.venue; }).length;
        var byCity = {};
        var asc = state.dirSort === 'asc';
        list.forEach(function (s) { (byCity[s.city] || (byCity[s.city] = [])).push(s); });
        /* 单组最近一场演出日期 */
        function latestDate(arr) {
          var m = '';
          arr.forEach(function (s) { var d = String(s.date || ''); if (d > m) m = d; });
          return m;
        }
        /* 演出记录按时间正/倒序（排序按钮只控制这一层） */
        function byDate(arr) {
          return arr.slice().sort(function (x, y) {
            var dx = String(x.date || ''), dy = String(y.date || '');
            return asc ? (dx < dy ? -1 : 1) : (dy < dx ? -1 : 1);
          });
        }
        /* 城市固定按场次多寡排 */
        var cities = Object.keys(byCity).sort(function (a, b) {
          return byCity[b].length - byCity[a].length || (a < b ? -1 : 1);
        });
        var body = cities.map(function (city) {
          var cl = byCity[city], vmap = {};
          cl.forEach(function (s) { (vmap[s.venue] || (vmap[s.venue] = [])).push(s); });
          /* 剧场按场次多寡排 */
          var venues = Object.keys(vmap).sort(function (a, b) {
            return vmap[b].length - vmap[a].length || (a < b ? -1 : 1);
          });
          return '<div class="panel dir-panel"><div class="panel-head"><h2>' + esc(city) +
            '<span class="count">' + cl.length + ' 场</span></h2>' +
            '<em class="panel-sub">' + venues.length + ' 座剧场</em>' +
            '<button type="button" class="dir-collapse" data-collapse aria-label="收起/展开"></button></div>' +
            '<div class="dir-list">' + venues.map(function (v) {
              return dirRowHTML(v, vmap[v].length, byDate(vmap[v]).map(ovRowHTML).join(''));
            }).join('') + '</div></div>';
        }).join('');
        return dirHeadHTML('剧场目录', cities.length + ' 个城市 · ' + vN + ' 座剧场') +
          (body || '<div class="empty">没有符合条件的剧场记录</div>');
      },
      bind: function (root) {
        dirBindFilters(root); sizeDirShows(root);
        /* 城市卡片：+/- 按钮整体收起/展开该城市剧场列表 */
        root.querySelectorAll('[data-collapse]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var panel = btn.closest('.dir-panel');
            var list = panel && panel.querySelector('.dir-list');
            if (!list) return;
            var collapsed = list.classList.toggle('collapsed');
            btn.classList.toggle('collapsed', collapsed);
          });
        });
      }
    },

    cities: {
      label: '城市列表',
      data: true,
      render: function () {
        var list = dirRecords('city');
        var cityN = tally(list, function (s) { return s.city; }).length;
        var byProv = {};
        var asc = state.dirSort === 'asc';
        list.forEach(function (s) {
          var p = (GEO.cityProv || {})[s.city] || '其他';
          byProv[p] = byProv[p] || {};
          (byProv[p][s.city] || (byProv[p][s.city] = [])).push(s);
        });
        /* 演出记录按时间正/倒序（排序按钮只控制这一层） */
        function byDate(arr) {
          return arr.slice().sort(function (x, y) {
            var dx = String(x.date || ''), dy = String(y.date || '');
            return asc ? (dx < dy ? -1 : 1) : (dy < dx ? -1 : 1);
          });
        }
        /* 省份固定按场次多寡排 */
        var provs = Object.keys(byProv).sort(function (a, b) {
          return dirProvCount(byProv[b]) - dirProvCount(byProv[a]) || (a < b ? -1 : 1);
        });
        var body = provs.map(function (p) {
          var cmap = byProv[p];
          /* 城市固定按场次多寡排 */
          var names = Object.keys(cmap).sort(function (a, b) {
            return cmap[b].length - cmap[a].length || (a < b ? -1 : 1);
          });
          return '<div class="panel dir-panel"><div class="panel-head"><h2>' + esc(p) +
            '<span class="count">' + dirProvCount(cmap) + ' 项</span></h2>' +
            '<em class="panel-sub">' + names.length + ' 个城市</em></div>' +
            '<div class="dir-list">' + names.map(function (c) {
              return dirRowHTML(c, cmap[c].length, byDate(cmap[c]).map(ovRowHTML).join(''), ' 项');
            }).join('') + '</div></div>';
        }).join('');
        return dirHeadHTML('城市列表', provs.length + ' 个省份 · ' + cityN + ' 个城市') +
          (body || '<div class="empty">没有符合条件的城市记录</div>');
      },
      bind: function (root) {
        dirBindFilters(root); sizeDirShows(root);
      }
    }
  };

  /* 目录页（剧场 / 城市）数据口径：默认与报告页一致（舞台演艺+音乐现场，排除彩蛋/声音出演）；用户手动选类型/重置后突破默认 */
  function dirRecords(kind) {
    return ACTUAL.filter(function (s) {
      if (!inSelectedRange(s)) return false;
      if (state.cities.length && state.cities.indexOf(s.city) < 0) return false;
      if (state.types.length && state.types.indexOf(s.type_raw) < 0) return false;
      if (state.dirWork && s.production !== state.dirWork) return false;
      if (state.dirStageOnly) {
        /* 默认口径：与报告页 KPI 一致（排除彩蛋/声音出演、只算舞台类） */
        if (!scopeMatch(s, 'stage')) return false;
      } else if (kind === 'venue') {
        /* 突破模式：剧场目录仍限定舞台类（媒体/宣发的 venue 不是剧场），只放开彩蛋/声音出演 */
        if (s.category !== '舞台演艺' && s.category !== '音乐现场') return false;
      }
      /* 突破模式：城市列表不按 category 过滤（彩蛋/宣发/媒体带 city 的记录可见） */
      if (kind === 'venue') return !!s.venue && !!s.city;
      return !!s.city;
    });
  }
  function dirProvCount(cmap) {
    return Object.keys(cmap).reduce(function (a, c) { return a + cmap[c].length; }, 0);
  }
  function dirHeadHTML(title, sub) {
    return '<a class="back" href="#/report">‹ 返回报告</a>' +
      '<div class="dir-head"><h2>' + esc(title) + '</h2>' +
      (sub ? '<p class="dir-sub"><span>' + esc(sub) + '</span></p>' : '') + '</div>' +
      dirFilterBarHTML();
  }
  /* 目录页顶部：开始—结束年月；省 / 市、类型、剧目与重置同一行 */
  function dirFilterBarHTML() {
    function fbtn(id, label, on, active) {
      return '<button id="' + id + '" class="f-citybtn' + (on ? ' is-on' : '') +
        (active ? ' is-active' : '') + '" type="button"><span>' + esc(label) + '</span>' + POP_CARET + '</button>';
    }
    return '<div class="filters dir-filters">' +
        filterRangeBarHTML(true) +
        '<div class="filter-row">' +
          fbtn('f-city', cityFilterLabel(), !!state.cities.length, !!state.cityPop) +
          fbtn('f-type', typeFilterLabel(), !!state.types.length, !!state.typePop) +
          fbtn('dir-work-btn', dirWorkLabel(), !!state.dirWork, !!state.dirWorkPop) +
          '<button id="dir-reset" class="ghost" type="button">重置</button>' +
        '</div><div class="f-chips" id="f-chips"></div>' +
      '</div>' +
      '<div class="city-pop' + (state.cityPop ? ' is-open' : '') + '" id="city-pop">' +
        '<div class="cp-head"><b>按城市筛选 · 可多选</b><button type="button" class="cp-clear">清除</button></div>' +
        '<div class="cp-body"><ul class="cp-col cp-prov"></ul><ul class="cp-col cp-city"></ul></div></div>' +
      '<div class="city-pop' + (state.typePop ? ' is-open' : '') + '" id="type-pop">' +
        '<div class="cp-head"><b>按类型筛选 · 可多选</b><button type="button" class="cp-clear">清除</button></div>' +
        '<div class="cp-body"><ul class="cp-col cp-prov"></ul><ul class="cp-col cp-city"></ul></div></div>' +
      '<div class="city-pop' + (state.dirWorkPop ? ' is-open' : '') + '" id="dir-work-pop">' +
        '<div class="cp-head"><b>按剧目筛选</b><button type="button" class="cp-clear">清除</button></div>' +
        '<div class="cp-body single"><ul class="cp-col cp-prov"></ul></div>' +
      '</div>';
  }
  function dirWorkLabel() {
    if (!state.dirWork) return '全部剧目';
    var w = WORK_BY_ID[state.dirWork];
    return w ? w.title : '全部剧目';
  }
  function dirWorkOptions() {
    var c = {};
    ACTUAL.forEach(function (s) {
      if (!inSelectedRange(s)) return;
      if (state.cities.length && state.cities.indexOf(s.city) < 0) return;
      if (state.types.length && state.types.indexOf(s.type_raw) < 0) return;
      if (!s.production || !WORK_BY_ID[s.production]) return;
      if (s.category !== '舞台演艺' && s.category !== '音乐现场') return;
      c[s.production] = (c[s.production] || 0) + 1;
    });
    var rows = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).map(function (id) {
      return { val: id, label: WORK_BY_ID[id].title, count: c[id] };
    });
    return [{ val: '', label: '全部剧目' }].concat(rows);
  }
  function dirBindFilters(root) {
    var rp = mountFilterRange(root);
    var cp = mountCityTypeFilters(root, false);
    var wp = mountTwoLevel(root, {
      btnSel: '#dir-work-btn', popId: 'dir-work-pop', flag: 'dirWorkPop', single: true,
      leftAllLabel: '全部剧目',
      getLefts: dirWorkOptions,
      curLeft: function () { return state.dirWork; },
      onLeft: function (v) { state.dirWork = v; state.limit = 60; },
      onClear: function () { state.dirWork = ''; state.limit = 60; },
      label: dirWorkLabel,
      isOn: function () { return !!state.dirWork; }
    });
    var reset = root.querySelector('#dir-reset');
    if (reset) reset.addEventListener('click', function () {
      clearDateRange();
      state.cities = []; state.types = [];
      state.dirWork = ''; state.dirStageOnly = false; state.limit = 60;
      state.fltFromPop = false; state.fltToPop = false;
      state.cityPop = false; state.typePop = false; state.dirWorkPop = false;
      if (rp) rp.sync();
      if (cp) cp.sync();
      if (wp) wp.sync();
      refreshData();
    });
  }
  function dirRowHTML(name, count, rowsHTML, unit) {
    return '<details class="dir-row" open><summary>' +
      '<span class="dir-name">' + esc(name) + '</span>' +
      '<span class="dir-val">' + count + (unit || ' 场') + '</span><i class="dir-plus" aria-hidden="true"></i></summary>' +
      '<div class="ov-list dir-shows">' + rowsHTML + '</div></details>';
  }

  /* 总览 / 目录页共用：与总报告相同的开始、结束年月筛选 */
  function filterRangeBarHTML(showSort) {
    var from = state.fromY ? state.fromY + '-' + (state.fromM || '01') : '';
    var to = state.toY ? state.toY + '-' + (state.toM || '12') : '';
    function btn(id, flag, text, on) {
      return '<button id="' + id + '" class="f-citybtn' + (on ? ' is-on' : '') +
        (state[flag] ? ' is-active' : '') + '" type="button">' +
        '<span>' + esc(text) + '</span>' + POP_CARET + '</button>';
    }
    function pop(id, flag, title) {
      return '<div class="city-pop' + (state[flag] ? ' is-open' : '') + '" id="' + id + '">' +
        '<div class="cp-head"><b>' + esc(title) + '</b><button type="button" class="cp-clear">清除</button></div>' +
        '<div class="cp-body"><ul class="cp-col cp-prov"></ul><ul class="cp-col cp-city"></ul></div></div>';
    }
    return '<div class="range-bar filter-range">' +
        '<div class="rb-grp"><span class="rb-label">开始</span><div class="rb-ctl">' +
          btn('flt-from', 'fltFromPop', ymText(state.fromY, state.fromM, '01'), !!state.fromY) +
        '</div></div><span class="rb-dash">–</span>' +
        '<div class="rb-grp"><span class="rb-label">结束</span><div class="rb-ctl">' +
          btn('flt-to', 'fltToPop', ymText(state.toY, state.toM, '12'), !!state.toY) +
        '</div></div>' +
        '<div class="rb-acts">' +
          (showSort ? '<button type="button" class="dir-sortbtn" data-dir-sort title="按时间排序">' +
            '<span class="ds-arrow">' + (state.dirSort === 'asc' ? '↑' : '↓') + '</span></button>' : '') +
          /* 【2020-07 起】与【全部】互斥：同一时刻只展示一个，均为浅色未选中态 */
          ((from || to)
            ? '<button type="button" class="ghost sm" data-flt-range="">全部</button>'
            : '<button type="button" class="ghost sm" data-flt-range="2020-07">2020-07 起</button>') +
        '</div></div>' +
      pop('flt-range-pop', 'fltFromPop', '开始年月：先选年份，再选月份') +
      pop('flt-range2-pop', 'fltToPop', '结束年月：先选年份，再选月份');
  }
  function mountFilterRange(root) {
    if (!root.querySelector('#flt-from')) return null;
    var years = tally(SHOWS, function (s) { return String(s.date || '').slice(0, 4); })
      .map(function (r) { return { val: r.k, label: r.k + ' 年', count: r.v }; })
      .sort(function (a, b) { return a.val < b.val ? 1 : -1; });
    function months(year) {
      var counts = {};
      SHOWS.forEach(function (s) {
        var d = String(s.date || '');
        if (year && d.slice(0, 4) !== year) return;
        var m = d.slice(5, 7);
        if (m) counts[m] = (counts[m] || 0) + 1;
      });
      return Object.keys(counts).sort().map(function (m) {
        return { val: m, label: m + ' 月', count: counts[m] };
      });
    }
    function updateQuick() {
      /* 【2020-07 起】↔【全部】互斥切换由 render 时根据 state 生成 HTML，
         state 变化后模块自动重绘，这里无需手动操作 DOM */
    }
    var fromPicker = mountTwoLevel(root, {
      btnSel: '#flt-from', popId: 'flt-range-pop', flag: 'fltFromPop',
      leftAllLabel: '全部年份', rightAllLabel: '全年',
      getLefts: function () { return years; }, getRights: months,
      curLeft: function () { return state.fromY; }, curRight: function () { return state.fromM; },
      onLeft: function (v) { state.fromY = v; state.fromM = ''; state.limit = 60; updateQuick(); },
      onRight: function (v) { state.fromM = v; state.limit = 60; updateQuick(); },
      onClear: function () { state.fromY = ''; state.fromM = ''; state.limit = 60; updateQuick(); },
      label: function () { return ymText(state.fromY, state.fromM, '01'); },
      isOn: function () { return !!state.fromY; }
    });
    var toPicker = mountTwoLevel(root, {
      btnSel: '#flt-to', popId: 'flt-range2-pop', flag: 'fltToPop',
      leftAllLabel: '全部年份', rightAllLabel: '全年',
      getLefts: function () { return years; }, getRights: months,
      curLeft: function () { return state.toY; }, curRight: function () { return state.toM; },
      onLeft: function (v) { state.toY = v; state.toM = ''; state.limit = 60; updateQuick(); },
      onRight: function (v) { state.toM = v; state.limit = 60; updateQuick(); },
      onClear: function () { state.toY = ''; state.toM = ''; state.limit = 60; updateQuick(); },
      label: function () { return ymText(state.toY, state.toM, '12'); },
      isOn: function () { return !!state.toY; }
    });
    function sync() {
      if (fromPicker) fromPicker.sync();
      if (toPicker) toPicker.sync();
      updateQuick();
    }
    root.querySelectorAll('[data-flt-range]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-flt-range');
        if (!v) clearDateRange();
        else {
          state.fromY = v.slice(0, 4); state.fromM = v.slice(5, 7);
          state.toY = ''; state.toM = '';
        }
        state.limit = 60;
        state.fltFromPop = false; state.fltToPop = false;
        sync();
        refreshData();
      });
    });
    root.querySelectorAll('[data-dir-sort]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.dirSort = state.dirSort === 'asc' ? 'desc' : 'asc';
        state.limit = 60;
        refreshData();
      });
    });
    sync();
    return { sync: sync };
  }
  function sizeDirShows(root) {
    root.querySelectorAll('.dir-shows').forEach(function (box) {
      if (!box.offsetHeight) return;
      box.style.maxHeight = '';
      box.classList.remove('is-scroll');
      var rows = box.children;
      if (rows.length <= 3) return;
      var h = 0;
      for (var i = 0; i < 3; i++) h += rows[i].offsetHeight;
      if (!h) return;
      box.style.maxHeight = (h + 1) + 'px';
      box.classList.add('is-scroll');
    });
    if (!window.__dirShowResize) {
      window.__dirShowResize = debounce(function () {
        var page = document.getElementById('page');
        if (page) sizeDirShows(page);
      }, 120);
      window.addEventListener('resize', window.__dirShowResize);
    }
  }

  /* 路由兜底：即使本地版式没有这两页，卡片链接也能打开 */
  var DIR_PAGES = {
    venues: { id: 'venues', label: '剧场目录', hidden: true, modules: [{ type: 'venues', settings: {} }] },
    cities: { id: 'cities', label: '城市列表', hidden: true, modules: [{ type: 'cities', settings: {} }] },
    annual: { id: 'annual', label: '年终总结', hidden: true, modules: [{ type: 'annual', settings: {} }] }
  };

  /* ================= 作品卡片 / 详情 ================= */
  function workKindClass(w) {
    if (w.kind === 'screen') return 'k-screen';
    if (w.kind === 'concert') return 'k-concert';
    return 'k-stage';
  }
  function matchWorkFilter(w) {
    if (w.hidden) return false;
    var f = state.workFilter;
    if (f === 'all') return true;
    if (f === 'stage') return w.kind === 'stage';
    if (f === 'concert') return w.category === '音乐现场';
    if (f === 'program') return w.category === '文娱盛典';
    if (f === 'screen') return w.kind === 'screen';
    if (f === 'musical') return w.typeLabel === '音乐剧';
    if (f === 'play') return w.typeLabel === '话剧';
    return true;
  }
  function workTypeText(w) {
    return w.typeLabel;
  }
  function workStart(w) {
    return w.premiere || WORK_START[w.id] || (w.year ? w.year + '-01-01' : '0000-01-01');
  }
  function workYear(w) {
    var st = PST[w.id];
    var years = st ? Object.keys(st.allYears || {}).sort() : [];
    if (!years.length) return w.year ? String(w.year) : (w.premiere ? w.premiere.slice(0, 4) : '');
    var ranges = [], start = years[0], prev = start;
    for (var i = 1; i <= years.length; i++) {
      var y = years[i];
      if (y && Number(y) === Number(prev) + 1) { prev = y; continue; }
      ranges.push(start === prev ? start : start + '-' + prev);
      if (y) { start = y; prev = y; }
    }
    return ranges.join('，');
  }
  /* 封面统一用 <img loading="lazy">：CSS 背景图不会懒加载，列表 43 张会一次性全部下载 */
  function posterImgHTML(src, alt) {
    return '<img src="' + esc(imgUrl(src)) + '" alt="' + esc(alt) + '" loading="lazy" ' +
      'onerror="this.remove()">';
  }
  /* 卡片封面：cover-<slot>.webp 优先，文件不存在就退到该槽位原图的 .t 缩略图 */
  function coverImgHTML(w, slot) {
    var cover = 'works/' + w.id + '/cover-' + slot + '.webp';
    var base = '';
    if (slot === 'poster') {
      base = w.poster || '';
    } else if (slot === 'still') {
      /* still 槽位：优先定妆照，其次剧照，不能回退到 poster */
      var still = (w.photos || []).find(function (p) { return p.indexOf('still-') >= 0; });
      var scene = (w.photos || []).find(function (p) { return p.indexOf('scene-') >= 0; });
      base = still || scene || '';
    }
    var fb = base ? imgUrl(base, { thumb: true }) : '';
    return '<img src="' + esc(imgUrl(cover)) + '" alt="" loading="lazy" decoding="async"' +
      (fb ? ' data-fb="' + esc(fb) + '"' : '') +
      ' onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.removeAttribute(\'data-fb\')}else{this.remove()}">';
  }
  /* 找定妆照或剧照（非 poster） */
  function secondImg(w) {
    var still = (w.photos || []).find(function (p) { return p.indexOf('still-') >= 0; });
    var scene = (w.photos || []).find(function (p) { return p.indexOf('scene-') >= 0; });
    var img = still || scene || '';
    var label = still ? '定妆照' : (scene ? '剧照' : '');
    return { img: img, label: label };
  }
  function posterHTML(w, big) {
    var cls = 'poster ' + workKindClass(w) + (big ? ' big' : '');
    var sec = secondImg(w);
    var second = sec.img;

    if (big) {
      var hero = w.poster || second;
      if (!hero) {
        return '<span class="' + cls + ' no-img" role="img" aria-label="' + esc(w.title) + ' 海报与定妆照待补"></span>';
      }
      return '<span class="' + cls + ' has-img">' +
        '<a class="poster-zoom" href="' + esc(imgUrl(hero, { medium: true })) + '" data-gallery="poster">' +
        '<img src="' + esc(imgUrl(hero, { medium: true })) + '" alt="' + esc(w.title) + '" loading="lazy" onerror="this.remove()">' +
        '</a></span>';
    }

    /* 有海报 + 第二张图（定妆照或剧照），且不是同一张 */
    if (w.poster && second && w.poster !== second) {
      return '<span class="' + cls + ' is-pair" role="img" aria-label="' + esc(w.title) + ' 海报与' + sec.label + '">' +
        '<span class="poster-part">' + coverImgHTML(w, 'poster') + '</span>' +
        '<span class="poster-part">' + coverImgHTML(w, 'still') + '</span>' +
      '</span>';
    }
    var image = w.poster || second;
    if (image) {
      var imageLabel = w.poster ? '海报' : sec.label;
      return '<span class="' + cls + ' is-pair has-img" role="img" aria-label="' + esc(w.title) + ' ' + imageLabel + '">' +
        coverImgHTML(w, w.poster ? 'poster' : 'still') + '</span>';
    }
    return '<span class="' + cls + ' no-img" role="img" aria-label="' + esc(w.title) + ' 海报与定妆照待补"></span>';
  }
  function workCardHTML(w) {
    var st = PST[w.id] || { count: 0, future: 0 };
    var countText = st.count ? st.count + ' 场'
      : (st.future ? '已公布 ' + st.future + ' 场' : '');
    /* 音乐会/节目 不显示饰演角色 */
    var noRoles = w.category === '音乐现场' || w.category === '文娱盛典';
    var rolesHTML = (!noRoles && w.roles && w.roles.length)
      ? '<i>' + esc('饰 ' + w.roles.join(' / ')) + '</i>'
      : '';
    return '<a class="work-card" href="#/works/' + esc(w.id) + '">' +
      posterHTML(w) +
      '<span class="work-body"><b>' + esc(w.title) + '</b>' +
        rolesHTML +
        '<span class="work-meta">' + esc(workYear(w) || '年份待补') +
          (countText ? ' · ' + countText : '') + '</span>' +
      '</span>' +
    '</a>';
  }

  function workDetailHTML(w) {
    var st = PST[w.id] || { count: 0, future: 0, first: '', last: '', cities: {}, venues: {}, years: {} };
    var cityN = Object.keys(st.cities).length;
    var venueN = Object.keys(st.venues).length;
    var shows = ACTUAL_STAGE.filter(function (s) { return s.production === w.id; })
      .sort(function (a, b) {
        var ka = a.date + 'T' + (a.time || '00:00');
        var kb = b.date + 'T' + (b.time || '00:00');
        return ka < kb ? 1 : ka > kb ? -1 : 0;
      });
    var performedShows = shows.filter(function (s) { return s.date < TODAY; });
    var futureN = shows.length - performedShows.length;
    var firstAll = shows.length ? shows[shows.length - 1].date : '';
    var lastAll = shows.length ? shows[0].date : '';
    var byYear = groupByYear(shows);
    var years = Object.keys(byYear).sort().reverse();
    var workMediaAll = MEDIA.filter(function (s) { return s.production === w.id; });
    /* 电影路演从「相关媒体 / 活动」拆出，单独成模块（表格格式同城市与剧场） */
    var roadshows = workMediaAll.filter(function (s) { return s.type_raw === '电影路演'; })
      .sort(function (a, b) { return timeCmp(a, b, true); });
    var workMedia = workMediaAll.filter(function (s) { return s.type_raw !== '电影路演'; });
    var intro = w.intro || '剧情简介、主创信息与剧照整理中。当前页面先按演出记录汇总，作品元数据以百科 / 官方信息为准，后续补充。';
    var isScreen = w.kind === 'screen';
    var rolesText = w.roles && w.roles.length ? w.roles.join(' / ') : '待补';

    var recordHTML = '';
    var seqN = 0;
    /* 序号 = 该作品的第 N 场（按时间正序编号，列表仍新的在上）；
       首演（第 1 场）、50/100/150/200 等整数场、以及 174 场（叶麒圣谐音）高亮
       因伤未参演、彩蛋返场不标序号（不计入场数） */
    var workSeq = {};
    var seqIdx = 0;
    shows.slice().sort(function (a, b) {
      var ka = a.date + 'T' + (a.time || '00:00');
      var kb = b.date + 'T' + (b.time || '00:00');
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    })
      .forEach(function (s) {
        /* 序号只给「舞台演艺」场次：音乐现场（concert）等非正剧不标序号 */
        if (!isStageCountable(s)) return;
        if (s.category !== '舞台演艺') return;
        seqIdx++;
        workSeq[s.id] = seqIdx;
      });
    function isKeyShow(n) { return n === 1 || n === 174 || n % 50 === 0; }
    /* 影视/线上综艺（screen 类）不显示演出记录卡片 */
    if (!isScreen && shows.length) {
      var recSub = [];
      if (cityN) recSub.push('共 ' + cityN + ' 个城市');
      if (venueN) recSub.push(venueN + ' 个场馆');
      if (futureN) recSub.push('其中 ' + futureN + ' 场待演');
      /* 面板计数 = 本人实际演出场次（排除因伤未参演、彩蛋） */
      var actualCount = Object.keys(workSeq).length;
      recordHTML = '<div class="panel"><div class="panel-head"><h2>演出记录<span class="count">' + actualCount + '</span></h2>' +
        (recSub.length ? '<em class="panel-sub">' + recSub.join(' · ') + '</em>' : '') + '</div>' +
        '<div class="year-details">' + years.map(function (y, i) {
          var yrShows = byYear[y];
          var yrActual = yrShows.filter(function (s) { return isStageCountable(s); }).length;
          return '<details class="year-det"' + (i === 0 ? ' open' : '') + '>' +
            '<summary><b>' + y + '</b><span>' + yrActual + ' 场</span></summary>' +
            /* 与「总览」一致的行结构：日期 / 标题+角色 / 城市·剧场 / 右侧标签，最左侧加序号 */
            byYear[y].map(function (s) {
              var n = workSeq[s.id] || 0;
              var noSeq = !n || !isStageCountable(s);
              return '<div class="rec-line"><span class="rec-no' + (!noSeq && isKeyShow(n) ? ' is-key' : '') + '">' + (noSeq ? '' : n) + '</span>' +
                ovRowHTML(s) + '</div>';
            }).join('') + '</details>';
        }).join('') + '</div></div>';
    } else if (!isScreen) {
      recordHTML = '<div class="panel"><h2>演出记录</h2><p class="panel-note">演出记录中暂未收录该作品的舞台场次。' +
        (isScreen ? '影视作品的年份、类型与角色按百度百科整理。' : '') + '</p></div>';
    }

    var kpis = isScreen
      ? kpiHTML(workYear(w) || '—', '年份') + kpiHTML(w.typeLabel, '类型', '百度百科')
      : (st.count || futureN
          ? kpiHTML(st.count, '场已演' + (futureN ? ' · ' + futureN + ' 场待演' : '')) +
            kpiHTML(cityN, '个城市') +
            kpiHTML(venueN, '个场馆') +
            kpiHTML(workYear(w) || '—', '演出年份')
          : kpiHTML(0, '场已演', '尚无已演出场次') +
            kpiHTML(0, '场待演', '暂无已公布排期') +
            kpiHTML(workYear(w) || '—', '演出年份'));

    var metaRows = isScreen
      ? [['类型', workTypeText(w)], ['年份', workYear(w) || '待补'], ['角色', rolesText]]
      : [['类型', workTypeText(w)], ['记录首场', firstAll || w.premiere || '待补'],
         ['记录末场', lastAll || '—'], ['角色', rolesText]];

    var placesHTML = '';
    /* 城市与剧场含已公布待演场次（场次列 = 已演 + 待演） */
    if (!isScreen && shows.length) {
      var cityRows = tally(shows, function (s) { return s.city; });
      var venueN2 = Object.keys(distinct(shows.map(function (s) { return s.venue; }))).length;
      var byCity = {};
      shows.forEach(function (s) {
        var c = s.city || '待补';
        (byCity[c] = byCity[c] || []).push(s);
      });
      var tableRows = '';
      var workRounds = (ROUNDS[w.id] || {}).tours || [];
      Object.keys(byCity).sort(function (a, b) {
        /* 按该城市首演时间正序排（早的在前）；byCity 是倒序，[length-1] 即首场 */
        var da = byCity[a][byCity[a].length - 1].date;
        var db = byCity[b][byCity[b].length - 1].date;
        return da < db ? -1 : da > db ? 1 : 0;
      })
        .forEach(function (city) {
          var arr = byCity[city].slice().sort(function (a, b) { return timeCmp(a, b, true); });
          /* 优先用 saoju 的真实轮次名；该城市没有任何匹配时回退到按日期划分 */
          var res = workRounds.length ? assignRounds(arr, workRounds) : { groups: [], rest: arr };
          var parts = res.groups.length
            ? res.groups.slice().sort(function (a, b) { return a.list[0].date < b.list[0].date ? -1 : 1; })
            : splitRounds(res.rest.length ? res.rest : arr).map(function (r, i) {
                return { name: '第 ' + (i + 1) + ' 轮', list: r };
              });
          /* full=true 的规则直接匹配所有场次；否则从已有 groups 里拆分 */
          var fixRule = ROUND_FIX[w.id + '|' + city];
          var isFull = fixRule && fixRule.some(function (f) { return f.full; });
          parts = applyRoundFix(w.id, city, parts, isFull ? arr : null).sort(function (a, b) {
            return a.list[0].date < b.list[0].date ? -1 : 1;
          });
          if (parts.length <= 1) {
            var one = parts[0] ? parts[0].list : arr;
            var nmLabel = parts.length ? roundLabel(city, parts[0].name) : '';
            tableRows += '<tr><td><b>' + esc(city) + '</b>' +
                (nmLabel && nmLabel !== city ? '<em class="rn">' + roundNameHTML(city, parts[0].name) + '</em>' : '') + '</td>' +
              '<td>' + rangeLinesHTML(one) + '</td>' +
              '<td>' + venueLinesHTML(one) + '</td><td>' + one.length + ' 场</td></tr>';
          } else {
            tableRows += '<tr class="city-sum"><td>' + esc(city) + '</td>' +
              '<td colspan="2" class="cs-blank"></td><td>' + arr.length + ' 场</td></tr>';
            parts.forEach(function (p) {
              tableRows += '<tr class="city-round"><td>' + roundNameHTML(city, p.name) + '</td>' +
                '<td>' + rangeLinesHTML(p.list) + '</td>' +
                '<td>' + venueLinesHTML(p.list) + '</td>' +
                '<td>' + p.list.length + ' 场</td></tr>';
            });
          }
        });
      var rowN = (tableRows.match(/<tr/g) || []).length;
      var scrollable = rowN > 7;
      placesHTML = '<div class="panel"><div class="panel-head"><h2>城市与剧场</h2>' +
        '<em class="panel-sub">' + cityRows.length + ' 个城市 · ' + venueN2 + ' 个剧场</em></div>' +
        '<div class="place-scroll' + (scrollable ? ' is-scroll' : '') + '"' + (scrollable ? ' data-rows="7"' : '') + '>' +
        '<table class="place-table"><thead><tr><th>城市</th><th>日期</th><th>剧院</th><th>场次</th></tr></thead>' +
        '<tbody>' + tableRows + '</tbody></table></div></div>';
    }

    var heroSrc = w.poster || ((w.photos && w.photos[0]) || '');
    var galleryItems = (w.photos || []).filter(function (src) { return src !== heroSrc; });
    var galleryRows = galleryItems.length <= 3 ? 1 : 2;
    var gallery = galleryItems.length
      ? '<div class="panel photo-panel"><div class="panel-head"><h2>图集<span class="count">' + galleryItems.length + '</span></h2></div><div class="photo-scroll' + (galleryRows === 1 ? ' photo-rows-1' : '') + '">' +
        galleryItems.map(function (src, i) {
          return '<a class="photo" href="' + esc(imgUrl(src)) + '" data-index="' + i + '" data-gallery="1">' +
            '<img src="' + esc(imgUrl(src, { thumb: true })) + '" alt="' + esc(w.title) + ' 图集" loading="lazy" ' +
            'onerror="this.onerror=null;this.src=\'' + esc(imgUrl(src)) + '\'" ' +
            'onload="if(this.naturalWidth>this.naturalHeight)this.parentNode.classList.add(\'photo-landscape\')"></a>';
        }).join('') + '</div></div>'
      : '';

    return '' +
      '<a class="back" href="#/works">‹ 返回作品列表</a>' +
      '<div class="work-hero">' +
        posterHTML(w, true) +
        '<div class="work-hero-info">' +
          '<p class="eyebrow">' + esc(workTypeText(w)) + (workYear(w) ? ' · ' + esc(workYear(w)) : '') + '</p>' +
          '<h2>' + esc(w.title) + '</h2>' +
          '<p class="work-role">' + (w.roles && w.roles.length ? '饰 ' + esc(rolesText) : '角色信息待补') + '</p>' +
          '<div class="work-intro">' + introHTML(intro) + '</div>' +
        '</div>' +
      '</div>' +
      gallery +
      '<div class="kpis work-kpis">' + kpis + '</div>' +
      '<div class="panel"><h2>作品信息</h2><div class="meta-grid">' +
        metaRows.map(function (r) {
          return '<div><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>';
        }).join('') +
      '</div>' +
      (!isScreen ? '<p class="panel-note">首演口径：取该作品记录中最早的实际演出场次，可能包含预演 / 试演；官方首演日期如有不同，以官方为准。</p>' : '') +
      '</div>' +
      placesHTML +
      roadshowPanelHTML(roadshows) +
      mediaPanelHTML(workMedia, '相关媒体 / 活动', '与本作品关联的专访 · 采访 · 奖项 · 宣发') +
      linksPanelHTML(w.links, '外部链接', '官方物料 · 平台条目') +
      recordHTML;
  }

  /* 通用：外部链接面板（作品 / 单条记录都可挂，数据为空时不渲染） */
  function linksPanelHTML(list, title, sub) {
    if (!list || !list.length) return '';
    return '<div class="panel"><div class="panel-head"><h2>' + esc(title) +
      '<span class="count">' + list.length + '</span></h2>' +
      (sub ? '<em class="panel-sub">' + esc(sub) + '</em>' : '') + '</div>' +
      '<div class="link-list">' + list.map(function (l) {
        return '<a class="link-row" href="' + esc(l.url) + '" target="_blank" rel="noopener">' +
          '<span class="lk-label">' + esc(l.label || l.platform || '链接') + '</span>' +
          (l.note ? '<em class="lk-note">' + esc(l.note) + '</em>' : '') +
          '<span class="lk-go">↗</span></a>';
      }).join('') + '</div></div>';
  }
  /* 通用：图片面板（单条工作的现场照 / 官方图，数据为空时不渲染） */
  function photosPanelHTML(list, title, alt) {
    if (!list || !list.length) return '';
    return '<div class="panel photo-panel"><div class="panel-head"><h2>' + esc(title) +
      '<span class="count">' + list.length + '</span></h2>' +
      '<em class="panel-sub"></em></div><div class="photo-grid">' +
      list.map(function (src, i) {
        return '<a class="photo" href="' + esc(imgUrl(src)) + '" data-index="' + i + '" data-gallery="1">' +
          '<img src="' + esc(imgUrl(src, { thumb: true })) + '" alt="' + esc(alt || title) + '" loading="lazy" ' +
          'onerror="this.onerror=null;this.src=\'' + esc(imgUrl(src)) + '\'" ' +
          'onload="if(this.naturalWidth>this.naturalHeight)this.parentNode.classList.add(\'photo-landscape\')"></a>';
      }).join('') + '</div></div>';
  }

  /* 内置 Lightbox：左右滑动切换大图 */
  function initLightbox(root) {
    var links = root.querySelectorAll('a[data-gallery="1"]');
    if (!links.length) return;
    var list = Array.prototype.map.call(links, function (a) { return a.href; });
    var cur = 0;
    var wrap = document.createElement('div');
    wrap.className = 'lb-wrap';
    wrap.innerHTML =
      '<div class="lb-nav lb-prev">‹</div>' +
      '<div class="lb-loading">加载中…</div>' +
      '<img class="lb-img" src="" alt="" style="opacity:0">' +
      '<div class="lb-nav lb-next">›</div>' +
      '<div class="lb-close">×</div>' +
      '<div class="lb-counter"></div>';
    document.body.appendChild(wrap);
    function show(i) {
      cur = (i + list.length) % list.length;
      var img = wrap.querySelector('.lb-img');
      var loading = wrap.querySelector('.lb-loading');
      img.style.opacity = 0;
      loading.style.display = 'flex';
      img.onload = function () {
        img.style.opacity = 1;
        loading.style.display = 'none';
      };
      img.src = list[cur];
      wrap.querySelector('.lb-counter').textContent = (cur + 1) + ' / ' + list.length;
    }
    links.forEach(function (a, i) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        show(i);
        wrap.classList.add('open');
      });
    });
    wrap.querySelector('.lb-prev').addEventListener('click', function () { show(cur - 1); });
    wrap.querySelector('.lb-next').addEventListener('click', function () { show(cur + 1); });
    wrap.querySelector('.lb-close').addEventListener('click', function () { wrap.classList.remove('open'); });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) wrap.classList.remove('open'); });
    document.addEventListener('keydown', function (e) {
      if (!wrap.classList.contains('open')) return;
      if (e.key === 'ArrowLeft') show(cur - 1);
      if (e.key === 'ArrowRight') show(cur + 1);
      if (e.key === 'Escape') wrap.classList.remove('open');
    });
  }

  /* 电影路演：按城市分组，表格列与「城市与剧场」一致（城市 / 日期 / 影院 / 场次） */
  function roadshowPanelHTML(list) {
    if (!list.length) return '';
    var byCity = {};
    list.forEach(function (s) {
      var c = s.city || '待补';
      (byCity[c] = byCity[c] || []).push(s);
    });
    var cities = Object.keys(byCity).sort(function (a, b) { return byCity[b].length - byCity[a].length; });
    var venueN = Object.keys(distinct(list.map(function (s) { return s.venue; }))).length;
    var rows = cities.map(function (city) {
      var arr = byCity[city].slice().sort(function (a, b) { return timeCmp(a, b, true); });
      return '<tr><td><b>' + esc(city) + '</b></td>' +
        '<td>' + rangeLinesHTML(arr) + '</td>' +
        '<td>' + venueLinesHTML(arr) + '</td><td>' + arr.length + ' 场</td></tr>';
    }).join('');
    var scrollable = cities.length > 7;
    return '<div class="panel"><div class="panel-head"><h2>电影路演<span class="count">' + list.length + '</span></h2>' +
      '<em class="panel-sub">' + cities.length + ' 个城市 · ' + venueN + ' 家影院</em></div>' +
      '<div class="place-scroll' + (scrollable ? ' is-scroll' : '') + '"' + (scrollable ? ' data-rows="7"' : '') + '>' +
      '<table class="place-table"><thead><tr><th>城市</th><th>日期</th><th>影院</th><th>场次</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div></div>';
  }

  /* ================= 总览行 ================= */
  /* 19:30 是常规开演时间，其余时间高亮提醒 */
  function isSpecialTime(t) { return !!t && t !== '19:30'; }
  function timeHTML(t, cls) {
    if (!t) return '';
    return '<span class="' + (cls || '') + (isSpecialTime(t) ? ' t-special' : '') + '">' + esc(t) + '</span>';
  }

  function ovRowHTML(s) {
    var work = s.production && WORK_BY_ID[s.production];
    var typeT = typeTag(s);
    var rest = specialTags(s).map(function (t) { return tagHTML(t, specialClass(t)); });
    var st = statusTag(s);
    if (st) rest.push(st);
    var fut = futureTagHTML(s);
    if (fut) rest.push(fut);
    return '<a class="ov-row' + (noShow(s) ? ' is-off' : '') + '" href="' + recordHref(s) + '">' +
      '<span class="ov-date"><b>' + esc(mdOf(s.date)) + '</b>' +
        (s.time ? '<i class="ov-time' + (isSpecialTime(s.time) ? ' t-special' : '') + '">' + esc(s.time) + '</i>' : '') +
        (weekShort(s.date) ? '<i class="ov-week">' + esc(weekShort(s.date)) +
          (dayMark(s.date) ? '<span class="hd">' + esc(dayMark(s.date)) + '</span>' : '') + '</i>' : '') +
        '<em class="ov-year">' + esc(s.date.slice(0, 4)) + '</em>' +
      '</span>' +
      '<span class="ov-main"><span class="ov-line"><b class="ov-title' + (noShow(s) ? ' is-strike' : '') + '">' + esc(recTitle(s)) + '</b>' +
        (s.role ? '<em class="ov-role">饰 ' + esc(roleDisplay(s)) + '</em>' : '') + '</span>' +
        '<span class="ov-sub">' + esc([s.city, s.venue].filter(Boolean).join(' · ') || '—') + '</span>' +
      '</span>' +
      '<span class="ov-side"><span class="ov-tagwrap">' +
        (typeT ? '<span class="ov-type">' + typeT + '</span>' : '') +
        (rest.length ? '<span class="ov-rest">' + rest.join('') + '</span>' : '') +
      '</span><span class="ov-go">›</span></span>' +
    '</a>';
  }

  /* ================= 日历实现 ================= */
  function initCalMonth() {
    var next = ACTUAL.filter(function (s) { return s.date >= TODAY; })[0];
    var base = next ? toDate(next.date) : (SHOWS.length ? toDate(SHOWS[SHOWS.length - 1].date) : new Date());
    state.calYear = base.getFullYear();
    state.calMonth = base.getMonth() + 1;
  }
  function calList() {
    var key = state.calYear + '-' + pad2(state.calMonth);
    /* 日历收录所有有日期的工作：演出 + 音乐现场 / 发行 / 媒体 / 活动 / 刊物等 */
    return SHOWS.filter(function (s) {
      return String(s.date || '').slice(0, 7) === key;
    }).sort(function (a, b) {
      return timeCmp(a, b, true);
    });
  }
  function typeDot(s) {
    if (!isActualShow(s)) return 'off';
    return CAT_DOT[s.category] || 'other';
  }
  /* 日历格子里的迷你海报：舞台演出用作品海报；晚会 / 活动等只有在该条记录补了照片（photo）后才显示图，
     否则不借用作品海报，直接显示文字 */
  function calChip(s) {
    var work = s.production && WORK_BY_ID[s.production];
    var label = shortTitle(recTitle(s));
    /* 优先 s.photo，其次 s.photos[0]，舞台演艺再退到 work.poster */
    var poster = s.photo || (s.photos && s.photos[0]) || (s.category === '舞台演艺' ? (work && work.poster) : '');
    return '<span class="ev-poster ' + typeDot(s) + (poster ? ' has-img' : '') + '"' +
      (poster ? ' style="background-image:url(' + esc(imgUrl(poster, { small: true })) + ')"' : '') + '>' +
      '<em>' + esc(label.slice(0, 6)) + '</em>' +
      (s.time ? '<i class="' + (isSpecialTime(s.time) ? 't-special' : '') + '">' + esc(s.time) + '</i>' : '') +
    '</span>';
  }
  function calGridHTML(list) {
    var first = new Date(state.calYear, state.calMonth - 1, 1);
    /* 周一为一周第一天：周日(0) → 第 6 格 */
    var startPad = (first.getDay() + 6) % 7;
    var days = new Date(state.calYear, state.calMonth, 0).getDate();
    var bucket = {};
    list.forEach(function (s) {
      var d = String(s.date).slice(8, 10);
      (bucket[d] || (bucket[d] = [])).push(s);
    });
    var todayKey = TODAY;
    var html = '', i;
    for (i = 0; i < startPad; i++) html += '<div class="cal-cell is-blank"></div>';
    for (i = 1; i <= days; i++) {
      var dd = pad2(i);
      var key = state.calYear + '-' + pad2(state.calMonth) + '-' + dd;
      var arr = bucket[dd] || [];
      var off = arr.length && arr.every(function (s) { return !isActualShow(s); });
      var flag = dayFlag(key);
      var cls = 'cal-cell' + (arr.length ? ' has' : '') + (off ? ' is-off' : '') +
        (flag === 'weekend' ? ' is-weekend' : '') + (flag === 'holiday' ? ' is-holiday' : '') +
        (flag === 'workday' ? ' is-workday' : '') +
        (key === todayKey ? ' is-today' : '') + (dd === state.calDay ? ' is-selected' : '');
      var chips = arr.slice(0, 2).map(calChip).join('');
      var dots = arr.slice(0, 4).map(function (s) {
        return '<i class="dot ' + typeDot(s) + '"></i>';
      }).join('');
      html += '<button type="button" class="' + cls + '" data-day="' + dd + '">' +
        '<span class="cal-dh"><b class="d">' + i + '</b>' +
          (flag === 'holiday' ? '<i class="flag xiu">休</i>' : '') +
          (flag === 'workday' ? '<i class="flag ban">班</i>' : '') +
        '</span>' +
        (arr.length > 1 ? '<em class="cnt">' + arr.length + '</em>' : '') +
        (arr.length ? '<span class="cal-chips">' + chips + (arr.length > 2 ? '<span class="more">+' + (arr.length - 2) + '</span>' : '') + '</span>' +
          '<span class="cal-dots">' + dots + (arr.length > 4 ? '<em>' + arr.length + '</em>' : '') + '</span>' : '') +
      '</button>';
    }
    return html;
  }

  /* 双休 / 法定节假日 / 调休补班 */
  function dayFlag(key) {
    var h = (SITE.holidays || {})[key.slice(0, 4)];
    var wd = new Date(key + 'T00:00:00').getDay();
    var isWeekend = (wd === 0 || wd === 6);
    if (h) {
      if ((h.work || []).indexOf(key) >= 0) return 'workday';
      if ((h.off || []).indexOf(key) >= 0) {
        /* 周末本来就休息，不用再标"休" */
        return isWeekend ? 'weekend' : 'holiday';
      }
    }
    return isWeekend ? 'weekend' : '';
  }

  function calDayListHTML(monthList) {
    if (state.calMode === 'day' && state.calDay) return calDayHTML(monthList);
    return calMonthListHTML(monthList);
  }

  /* 本月全部：按日期分组列出当月演出 */
  function calMonthListHTML(monthList) {
    if (!monthList.length) return '<p class="cal-empty">本月没有收录的工作记录。</p>';
    var byDay = {};
    monthList.forEach(function (s) { (byDay[s.date] || (byDay[s.date] = [])).push(s); });
    var dates = Object.keys(byDay).sort();
    return '<h3>' + state.calYear + ' 年 ' + state.calMonth + ' 月 · ' + monthList.length +
      ' 项</h3>' +
      dates.map(function (d) {
        return '<div class="cal-day-group">' +
          '<h4>' + esc(fmtDate(d)) + ' ' + esc(weekdayTagged(d)) + '</h4>' +
          byDay[d].map(dayCardHTML).join('') + '</div>';
      }).join('');
  }

  function calDayHTML(monthList) {
    if (!state.calDay) return '';
    var date = state.calYear + '-' + pad2(state.calMonth) + '-' + state.calDay;
    var rows = monthList.filter(function (s) { return String(s.date).slice(8, 10) === state.calDay; });
    if (!rows.length) {
      return '<h3>' + esc(fmtDate(date)) + ' ' + esc(weekdayTagged(date)) + '</h3>' +
        '<p class="cal-empty">当日没有收录的工作记录。</p>';
    }
    return '<h3>' + esc(fmtDate(date)) + ' ' + esc(weekdayTagged(date)) + '</h3>' +
      rows.map(dayCardHTML).join('');
  }

  function dayCardHTML(s) {
    var work = s.production && WORK_BY_ID[s.production];
    var n = diffDays(TODAY, s.date);
    var actual = isActualShow(s);
    var countdown = actual ? (n > 0 ? '<span class="cd">' + n + ' 天后</span>' : n === 0 ? '<span class="cd">今天</span>' : '') : '';
    var future = n >= 0;
    var placeText = [s.city, s.venue].filter(Boolean).join(' · ');
    var metaHTML = (placeText ? esc(placeText) : '') +
      (s.role ? (placeText ? ' · ' : '') + '饰 ' + esc(roleDisplay(s)) : '');
    return '<article class="day-card' + (isActualShow(s) ? '' : ' is-off') + '" data-href="' + recordHref(s) + '">' +
      '<div class="dc-head">' +
        (s.time ? '<span class="dc-time">' + timeHTML(s.time) + '</span>' : '') +
        '<a class="dc-title" href="' + recordHref(s) + '">' + esc(recTitle(s)) + '</a>' +
        countdown +
      '</div>' +
      (metaHTML ? '<div class="dc-meta">' + metaHTML + '</div>' : '') +
      '<div class="dc-tags">' + typeTag(s) +
        specialTags(s).map(function (t) { return tagHTML(t, specialClass(t)); }).join('') +
        statusTag(s) + '</div>' +
      (s.cast && s.cast.length ? (function(){
        var others = s.cast.filter(function(n){ return n !== '叶麒圣'; });
        return others.length ? '<div class="dc-cast"><span>同场</span>' +
          esc(others.slice(0, 12).join('、')) + (others.length > 12 ? ' 等' : '') + '</div>' : '';
      })() : '') +
      (s.change_note ? '<div class="dc-note">变更说明：' + esc(s.change_note) + '</div>' : '') +
      '<div class="dc-actions">' +
        (!isActualShow(s) ? '<span class="ticket">' + esc(STATUS_LABEL[s.status] || '已取消') + '</span>' : '') +
      '</div>' +
    '</article>';
  }

  /* ================= 报告实现 ================= */
  function annualReport(list) {
    var y = state.reportYear;
    var titles = tally(list, function (s) { return s.production && WORK_BY_ID[s.production] ? WORK_BY_ID[s.production].title : s.title; });
    var cities = tally(list, function (s) { return s.city; });
    var costars = tallyCast(list);
    var futureN = list.filter(function (s) { return s.date > TODAY; }).length;
    var months = [];
    for (var m = 1; m <= 12; m++) months.push({ k: m + ' 月', v: list.filter(function (s) { return +s.date.slice(5, 7) === m; }).length });
    var others = ACTUAL_STAGE.filter(function (s) {
      return s.date.slice(0, 4) === y && s.type !== 'musical';
    }).sort(function (a, b) { return timeCmp(a, b, false); });
    var online = SHOWS.filter(function (s) {
      return isActualShow(s) && !isStage(s) && s.category === '音乐发行' &&
        s.date.slice(0, 4) === y && s.date < TODAY;
    }).sort(function (a, b) { return timeCmp(a, b, false); });
    /* 顶部卡片：统一口径——舞台演艺 + 音乐现场（音乐现场不含彩蛋、声音出演） */
    var base = ACTUAL.filter(function (s) {
      return String(s.date || '').slice(0, 4) === y && scopeMatch(s, 'stage');
    });
    var cStage = base.length;
    var cTheatre = base.filter(function (s) { return s.category === '舞台演艺'; }).length;
    var cLive = base.filter(function (s) { return s.category === '音乐现场'; }).length;
    var wStage = tally(base, function (s) {
      return s.production && WORK_BY_ID[s.production] ? WORK_BY_ID[s.production].title : s.title;
    }).length;
    var cityN = tally(base, function (s) { return s.city; }).length;
    return '' +
      '<div class="kpis kpis-report">' +
        kpiLinkHTML(cStage, '演出场次', '#/overview?scope=stage&y=' + y) +
        '<div class="kpi-group">' +
          kpiLinkHTML(cTheatre, '场音乐剧 / 话剧', '#/overview?scope=theatre&y=' + y) +
          kpiLinkHTML(cLive, '场音乐会等舞台', '#/overview?scope=live&y=' + y) +
        '</div>' +
        kpiHTML(wStage, '部剧目') +
        kpiLinkHTML(cityN, '个城市', '#/cities?y=' + y) +
      '</div>' +
      '<div class="panel"><h2>' + y + ' 年月度演出</h2>' + monthChart(months) + '</div>' +
      barPanel('年度音乐剧', titles, 8, ' 场') +
      '<div class="panel"><div class="panel-head"><h2>年度城市</h2><em class="panel-sub">矩形面积 = 场次</em></div>' +
        treemapHTML(cities, 8) + '</div>' +
      '<div class="panel panel-cloud"><h2>年度角色</h2>' + roleCloud(list, 18) + '</div>' +
      otherShowsPanel(others, y) +
      onlinePanel(online, y) +
      mediaPanelHTML(MEDIA.filter(function (s) { return s.date.slice(0, 4) === y; }),
        '媒体与活动', y + ' 年专访 · 采访 · 综艺 · 刊物 · 宣发') +
      '<div class="panel"><h2>年度同场演员</h2>' + castChipsFold(costars, 10) +
        '<p class="panel-note">按同场卡司列统计；早年记录以备注为主，可能不完整。</p></div>';
  }

  function onlinePanel(list, y) {
    if (!list.length) return '';
    return '<div class="panel"><div class="panel-head"><h2>线上作品<span class="count">' + list.length + '</span></h2>' +
      '<em class="panel-sub">' + y + ' 年 OST · 专辑 · EP · MV</em></div>' +
      '<div class="mini-list">' + list.map(function (s) {
        var songs = (s.songs || []).filter(Boolean);
        var kind = typeText(s);
        return '<div class="mini-row">' +
          '<span class="mr-date">' + esc(mdOf(s.date)) + '<em>' + esc(s.date.slice(0, 4)) + '</em></span>' +
          '<span class="mr-main"><b>' + esc(s.title) + '</b>' +
            '<i>' + esc([
              songs.length ? '单曲《' + songs.join('》《') + '》' : '',
              kind, s.venue, s.role ? '饰 ' + s.role : ''
            ].filter(Boolean).join(' · ')) + '</i></span>' +
          '<span class="mr-go"></span>' +
        '</div>';
      }).join('') + '</div>' +
      '</div>';
  }

  /* 媒体 / 活动行：每条都能点进单条详情 */
  function mediaRowHTML(s) {
    var meta = [s.type_raw || TYPE_LABEL[s.type] || '', s.venue, s.city].filter(Boolean).join(' · ');
    return '<a class="mini-row media-row" href="#/record/' + esc(s.id) + '">' +
      '<span class="mr-date">' + esc(mdOf(s.date)) + '<em>' + esc(String(s.date).slice(0, 4)) + '</em></span>' +
      '<span class="mr-main"><b>' + esc(recTitle(s) || '未命名') + '</b>' +
        '<i>' + esc(meta) + '</i></span>' +
      '<span class="mr-go">›</span></a>';
  }
  /* 滚到指定卡片：offset 让出吸顶标题 + 吸顶筛选条 */
  function scrollToSection(id) {
    var el = document.getElementById(id);
    if (!el) return;
    var head = document.querySelector('.site-head');
    var bar = document.querySelector('.work-filters');
    var off = (head ? head.offsetHeight : 0) + (bar ? bar.offsetHeight : 0) + 8;
    var y = el.getBoundingClientRect().top + (window.pageYOffset || 0) - off;
    window.scrollTo(0, Math.max(0, y));
  }

  /* 作品页筛选条：sticky 到 works 模块底部会被顶走，滑过之后改用 fixed 固定在页顶 */
  var PIN = { bar: null, sp: null };
  function syncWorkBar() {
    var bar = PIN.bar;
    if (!bar || !document.body.contains(bar)) return;
    var head = document.querySelector('.site-head');
    var limit = head ? head.offsetHeight : 0;
    if (!bar.classList.contains('is-pinned')) {
      if (bar.getBoundingClientRect().top < limit - 0.5) {
        PIN.sp.style.height = (bar.offsetHeight + 8) + 'px';
        PIN.sp.style.display = 'block';
        bar.classList.add('is-pinned');
      }
    } else if (PIN.sp.getBoundingClientRect().top > limit) {
      bar.classList.remove('is-pinned');
      PIN.sp.style.display = 'none';
      PIN.sp.style.height = '';
    }
  }
  function mountWorkBar(bar) {
    var sp = document.createElement('div');
    sp.className = 'work-filters-space';
    bar.parentNode.insertBefore(sp, bar);
    PIN.bar = bar; PIN.sp = sp;
    syncWorkBar();
  }

  function mediaPanelHTML(list, title, sub, anchor) {
    if (!list.length) return '';
    var scrollable = list.length > 10;
    return '<div class="panel media-panel"' + (anchor ? ' id="' + esc(anchor) + '"' : '') +
      '><div class="panel-head"><h2>' + esc(title) +
      '<span class="count">' + list.length + '</span></h2>' +
      (sub ? '<em class="panel-sub">' + esc(sub) + '</em>' : '') + '</div>' +
      '<div class="mini-list' + (scrollable ? ' media-scroll' : '') + '">' + list.map(mediaRowHTML).join('') + '</div>' +
      '</div>';
  }

  function otherShowsPanel(list, y) {
    if (!list.length) return '';
    return '<div class="panel"><div class="panel-head"><h2>其他演出<span class="count">' + list.length + '</span></h2>' +
      '<em class="panel-sub">' + y + ' 年音乐会 · 话剧 · 其他舞台</em></div>' +
      '<div class="ov-list">' + list.map(ovRowHTML).join('') + '</div></div>';
  }

  /* 总报告筛选条：开始 / 结束 各一个年月弹层按钮（与总览筛选同形式），快捷区间保留 */
  function rangePopsHTML() {
    function pop(id, flag, title) {
      return '<div class="city-pop' + (state[flag] ? ' is-open' : '') + '" id="' + id + '">' +
        '<div class="cp-head"><b>' + esc(title) + '</b><button type="button" class="cp-clear">清除</button></div>' +
        '<div class="cp-body"><ul class="cp-col cp-prov"></ul><ul class="cp-col cp-city"></ul></div>' +
      '</div>';
    }
    return pop('range-pop', 'rangePop', '开始年月：先选年份，再选月份') +
      pop('range2-pop', 'range2Pop', '结束年月：先选年份，再选月份');
  }
  function rangeBarHTML() {
    var from = state.rangeY ? state.rangeY + '-' + (state.rangeM || '01') : '';
    var to = state.rangeY2 ? state.rangeY2 + '-' + (state.rangeM2 || '12') : '';
    function btn(id, flag, text, on) {
      return '<button id="' + id + '" class="f-citybtn' + (on ? ' is-on' : '') +
        (state[flag] ? ' is-active' : '') + '" type="button">' +
        '<span>' + esc(text) + '</span>' + POP_CARET + '</button>';
    }
    return '<div class="range-bar' + (from && to ? ' has-dates' : '') + '">' +
        '<div class="rb-grp"><span class="rb-label">开始</span><div class="rb-ctl">' +
          btn('rep-from', 'rangePop', ymText(state.rangeY, state.rangeM, '01', '全部'), !!state.rangeY) +
        '</div></div>' +
        '<span class="rb-dash">–</span>' +
        '<div class="rb-grp"><span class="rb-label">结束</span><div class="rb-ctl">' +
          btn('rep-to', 'range2Pop', ymText(state.rangeY2, state.rangeM2, '12', '全部'), !!state.rangeY2) +
        '</div></div>' +
        /* 【2020-07 起】与【全部】互斥：同一时刻只展示一个，均为浅色未选中态 */
        '<div class="rb-acts">' +
          ((from || to)
            ? '<button type="button" class="ghost sm" data-range="">全部</button>'
            : '<button type="button" class="ghost sm" data-range="2020-07">2020-07 起</button>') +
        '</div>' +
      '</div>';
  }

  function totalReport() {
    var from = state.rangeY ? state.rangeY + '-' + (state.rangeM || '01') : '';
    var to = state.rangeY2 ? state.rangeY2 + '-' + (state.rangeM2 || '12') : '';
    var list = REPORT.filter(function (s) {
      var m = s.date.slice(0, 7);
      if (from && m < from) return false;
      if (to && m > to) return false;
      return true;
    });
    var mediaList = MEDIA.filter(function (s) {
      var m = s.date.slice(0, 7);
      if (from && m < from) return false;
      if (to && m > to) return false;
      return true;
    });
    var workList = ALL_WORK.filter(function (s) {
      var m = s.date.slice(0, 7);
      if (from && m < from) return false;
      if (to && m > to) return false;
      return true;
    });
    var workCats = tally(workList, function (s) { return s.category; });
    var workSub = '含 ' + workCats.map(function (c) { return c.k; }).join(' · ');
    var titles = tally(list, function (s) { return s.production && WORK_BY_ID[s.production] ? WORK_BY_ID[s.production].title : s.title; });
    var years = tally(list, function (s) { return s.date.slice(0, 4); });
    var cities = tally(list, function (s) { return s.city; });
    var venues = tally(list, function (s) { return s.venue; });
    var costars = tallyCast(list);
    /* 顶部卡片：统一口径——舞台演艺 + 音乐现场（音乐现场不含彩蛋、声音出演） */
    var base = workList.filter(function (s) { return scopeMatch(s, 'stage'); });
    var workN = tally(base, function (s) {
      return s.production && WORK_BY_ID[s.production] ? WORK_BY_ID[s.production].title : s.title;
    }).length;
    var musicalN = tally(base.filter(function (s) { return s.type === 'musical'; }),
      function (s) { return s.production; }).length;
    var playN = tally(base.filter(function (s) { return s.type === 'play'; }),
      function (s) { return s.production; }).length;
    var venueN = tally(base.filter(function (s) { return s.venue; }),
      function (s) { return s.venue; }).length;
    var cityN = tally(base, function (s) { return s.city; }).length;
    return '' +
      '<div class="kpis kpis-report">' +
        kpiLinkHTML(workN, '部演出剧目', '#/overview?scope=stage') +
        '<div class="kpi-group">' +
          kpiLinkHTML(musicalN, '部音乐剧', '#/works?wf=musical') +
          kpiLinkHTML(playN, '部话剧', '#/works?wf=play') +
        '</div>' +
        kpiLinkHTML(venueN, '座剧场', '#/venues' + rangeQS(from, to)) +
        kpiLinkHTML(cityN, '个城市', '#/cities' + rangeQS(from, to)) +
      '</div>' +
      '<div class="panel"><h2>年度场次</h2>' + yearChart(years.slice().sort(function (a, b) { return a.k - b.k; })) + '</div>' +
      barPanel('作品场次', titles, titles.length, ' 场', '', true) +
      '<div class="panel" id="city-map"><div class="panel-head"><h2>Top 10 城市</h2><em class="panel-sub">圆面积 = 演出场次 · 随时间筛选变化</em></div>' +
        cityMapHTML(base) + '</div>' +
      '<div class="panel panel-cloud"><h2>角色词云</h2>' + roleCloud(list, 30) + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>合作演员索引</h2><em class="panel-sub">点击姓名检索全部记录（含取消 / 延期）</em></div>' +
        castChipsFold(costars, 10) + '</div>' +
      mediaPanelHTML(mediaList, '媒体与活动', '所选时间范围内的专访 · 采访 · 综艺 · 刊物 · 宣发');
  }

  function monthChart(months) {
    var max = Math.max.apply(null, months.map(function (m) { return m.v; }).concat([1]));
    var W = 640, H = 150, padL = 10, padR = 10, padT = 12, padB = 24;
    var bw = (W - padL - padR) / 12;
    var bars = '', labels = '';
    months.forEach(function (m, i) {
      var h = Math.round((H - padT - padB) * m.v / max);
      var x = padL + i * bw + bw * 0.22;
      var y = H - padB - h;
      var w = bw * 0.56;
      bars += '<rect class="bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) +
        '" height="' + h.toFixed(1) + '" rx="2"><title>' + m.k + ' · ' + m.v + ' 场</title></rect>';
      if (m.v) bars += '<text class="bar-v" x="' + (x + w / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle">' + m.v + '</text>';
      labels += '<text class="bar-l" x="' + (padL + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + (i + 1) + '</text>';
    });
    return '<div class="chart-wrap"><svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' +
      '<line class="axis" x1="' + padL + '" y1="' + (H - padB) + '" x2="' + (W - padR) + '" y2="' + (H - padB) + '"/>' +
      bars + labels + '</svg></div>';
  }

  /* 年度柱状图：横轴为年份 */
  function yearChart(rows) {
    if (!rows.length) return '<div class="empty">暂无年度数据</div>';
    var max = Math.max.apply(null, rows.map(function (r) { return r.v; }).concat([1]));
    var W = 640, H = 190, padL = 14, padR = 14, padT = 18, padB = 30;
    var bw = (W - padL - padR) / rows.length;
    var bars = '', labels = '';
    rows.forEach(function (r, i) {
      var h = Math.round((H - padT - padB) * r.v / max);
      var x = padL + i * bw + bw * 0.2;
      var y = H - padB - h;
      var w = Math.max(4, bw * 0.6);
      bars += '<rect class="bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) +
        '" height="' + h.toFixed(1) + '" rx="2"><title>' + esc(r.k + ' 年 · ' + r.v + ' 场') + '</title></rect>';
      if (r.v) bars += '<text class="bar-v" x="' + (x + w / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) +
        '" text-anchor="middle" style="font-size:11px">' + r.v + '</text>';
      labels += '<text class="bar-l" x="' + (padL + i * bw + bw / 2).toFixed(1) + '" y="' + (H - 7) +
        '" text-anchor="middle" style="font-size:11px">' + esc(r.k) + '</text>';
    });
    return '<div class="chart-wrap"><svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' +
      '<line class="axis" x1="' + padL + '" y1="' + (H - padB) + '" x2="' + (W - padR) + '" y2="' + (H - padB) + '"/>' +
      bars + labels + '</svg></div>';
  }

  /* 矩形数图（treemap）：面积 = 场次，方案B 浅色底深字 */
  function treemapHTML(rows, limit) {
    var top = rows.slice(0, limit || 8);
    if (!top.length) return '<div class="empty">暂无城市数据</div>';
    var W = 640, H = 300;

    /* squarified 算法（Bruls et al. 2000） */
    function worstRatio(row, w) {
      var s = row.reduce(function (a, r) { return a + r.area; }, 0);
      var mx = Math.max.apply(null, row.map(function (r) { return r.area; }));
      var mn = Math.min.apply(null, row.map(function (r) { return r.area; }));
      return Math.max(w * w * mn / (s * s), s * s / (w * w * mn));
    }
    function squarifyArea(items, x, y, w, h, total) {
      var rects = [];
      items = items.slice().sort(function (a, b) { return b.v - a.v; });
      items.forEach(function (r) { r.area = r.v / total * w * h; });
      var idx = 0, curX = x, curY = y, curW = w, curH = h;
      while (idx < items.length) {
        var row = [], rowArea = 0, shorter = Math.min(curW, curH);
        while (idx < items.length) {
          var r = items[idx];
          if (row.length) {
            var curWorst = worstRatio(row, shorter);
            var newWorst = worstRatio(row.concat([r]), shorter);
            if (newWorst > curWorst) break;
          }
          row.push(r); rowArea += r.area; idx++;
        }
        if (curW >= curH) {
          var rh = rowArea / curW, rx = curX;
          row.forEach(function (r) { rects.push({ x: rx, y: curY, w: r.area / rh, h: rh, k: r.k, v: r.v }); rx += r.area / rh; });
          curH -= rh; curY += rh;
        } else {
          var rw = rowArea / curH, ry = curY;
          row.forEach(function (r) { rects.push({ x: curX, y: ry, w: rw, h: r.area / rw, k: r.k, v: r.v }); ry += r.area / rw; });
          curW -= rw; curX += rw;
        }
      }
      return rects;
    }

    /* 布局：最大块占比 >35% 时独占左列，其余城市在右列 2 列等高分格
       —— 彻底避免 squarify 把小块压成扁平横条 */
    var total = top.reduce(function (a, r) { return a + r.v; }, 0) || 1;
    var sorted = top.slice().sort(function (a, b) { return b.v - a.v; });
    var rects = [];
    var maxRatio = sorted[0].v / total;
    if (maxRatio > 0.35 && sorted.length >= 2) {
      /* 左列：最大块，宽度按面积占比精确分配 w = v/total * W */
      var leftW = sorted[0].v / total * W;
      rects.push({ x: 0, y: 0, w: leftW, h: H, k: sorted[0].k, v: sorted[0].v });
      /* 右列：拆 2 小列，交替分配城市平衡面积，每列内等高分格 */
      var rightX = leftW + 4, rightW = W - rightX;
      var colW = rightW / 2;
      var rest = sorted.slice(1);
      var col1 = [], col2 = [], sum1 = 0, sum2 = 0;
      rest.forEach(function (r) {
        if (sum1 <= sum2) { col1.push(r); sum1 += r.v; }
        else { col2.push(r); sum2 += r.v; }
      });
      function layoutCol(items, x, w, y, h) {
        var cellH = h / items.length;
        items.forEach(function (r, i) {
          rects.push({ x: x, y: y + i * cellH, w: w, h: cellH - 3, k: r.k, v: r.v });
        });
      }
      layoutCol(col1, rightX, colW - 2, 0, H);
      layoutCol(col2, rightX + colW + 2, colW - 2, 0, H);
    } else {
      rects = squarifyArea(sorted, 0, 0, W, H, total);
    }

    /* 渲染：最大块浅底深字，其余城市按莫兰迪低饱和色系循环上色 */
    /* 莫兰迪 palette：灰调蓝/砖红/绿/金/灰蓝/紫/青/褐（低饱和、明度高） */
    var PALETTE = ['#a8b8c8', '#d4b5a5', '#b5c4a8', '#d4c8a8', '#a8bcc8', '#c4b5c0', '#a5c4be', '#c8b0a8'];
    var maxK = sorted[0].k;
    var LIGHT_FILL = '#f0ece0', LIGHT_TXT = '#3a3a3a';
    var cells = '';
    rects.forEach(function (r) {
      var pad = 3;
      var x = r.x + pad / 2, y = r.y + pad / 2, w = r.w - pad, h = r.h - pad;
      if (w < 6 || h < 6) return;
      /* 最大块：浅底深字；其余城市按名次循环莫兰迪色，深灰字 */
      var fill, txt;
      if (r.k === maxK) {
        fill = LIGHT_FILL; txt = LIGHT_TXT;
      } else {
        var rank = sorted.findIndex(function (s) { return s.k === r.k; });
        fill = PALETTE[(rank < 0 ? 0 : rank - 1) % PALETTE.length];
        txt = '#f5f0e6';
      }
      /* 文字撑满方块 */
      var cw = w - 10, ch = h - 10;
      var nameLen = r.k.length;
      var fsName = Math.max(10, Math.min(60, cw / (nameLen * 0.95), ch * 0.42));
      var fsVal = fsName * 0.55;
      cells += '<g><rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) +
        '" height="' + h.toFixed(1) + '" rx="8" fill="' + fill + '"><title>' +
        esc(r.k + ' · ' + r.v + ' 场') + '</title></rect>' +
        '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (y + h / 2 - fsVal / 2 - 1).toFixed(1) +
        '" text-anchor="middle" dominant-baseline="middle" fill="' + txt + '" style="font-size:' +
        fsName.toFixed(1) + 'px;font-weight:700">' + esc(r.k) + '</text>' +
        '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (y + h / 2 + fsName / 2 + 1).toFixed(1) +
        '" text-anchor="middle" dominant-baseline="middle" fill="' + txt + '" opacity=".85" style="font-size:' +
        fsVal.toFixed(1) + 'px;font-weight:500">' + r.v + ' 场</text></g>';
    });
    return '<div class="chart-wrap"><svg class="treemap" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="城市场次矩形数图">' +
      cells + '</svg></div>';
  }

  /* Top 10 城市气泡图：数据随传入列表变化（总报告已按时间筛选） */
  function cityMapHTML(list) {
    var rows = tally(list || REPORT, function (s) { return s.city; }).slice(0, 10);
    if (!rows.length || !GEO.paths.length) return '<div class="empty">暂无城市数据</div>';
    var max = rows[0].v;
    /* 邻近城市标签错开方向，避免文字重叠 */
    var labelPos = {
      '上海': 'bottom', '苏州': 'left', '无锡': 'left', '南通': 'left',
      '南京': 'right', '杭州': 'bottom', '宁波': 'bottom', '常州': 'left',
      '北京': 'top', '天津': 'right', '哈尔滨': 'top', '沈阳': 'right',
      '深圳': 'bottom', '东莞': 'left', '广州': 'left', '佛山': 'left',
      '成都': 'left', '重庆': 'left', '武汉': 'right', '长沙': 'bottom',
      '西安': 'left', '青岛': 'top', '厦门': 'right', '福州': 'right',
      '合肥': 'top', '郑州': 'top', '济南': 'top', '潍坊': 'top',
      '淄博': 'top', '秦皇岛': 'top', '廊坊': 'left', '鄂尔多斯': 'top',
      '温岭': 'bottom', '湖州': 'left', '衢州': 'bottom', '泉州': 'right'
    };
    var paths = GEO.paths.map(function (d) { return '<path d="' + d + '"/>'; }).join('');
    var bubbles = rows.map(function (r) {
      var c = GEO.cities[r.k];
      if (!c) return '';
      var cx = +c.x, cy = +c.y;
      var rad = 4 + Math.sqrt(r.v / max) * 30;
      var pos = labelPos[r.k] || 'right';
      var lx, ly, anchor, line;
      /* 指示线终点（标签位置），从气泡边缘延伸出去 */
      if (pos === 'bottom') { lx = cx; ly = cy + rad + 28; anchor = 'middle'; }
      else if (pos === 'top') { lx = cx; ly = cy - rad - 20; anchor = 'middle'; }
      else if (pos === 'left') { lx = cx - rad - 50; ly = cy; anchor = 'end'; }
      else { lx = cx + rad + 50; ly = cy; anchor = 'start'; }
      /* 从气泡边缘到标签的指示线 */
      var ex, ey;
      if (pos === 'bottom') { ex = cx; ey = cy + rad + 2; }
      else if (pos === 'top') { ex = cx; ey = cy - rad - 2; }
      else if (pos === 'left') { ex = cx - rad - 2; ey = cy; }
      else { ex = cx + rad + 2; ey = cy; }
      line = '<line x1="' + ex.toFixed(1) + '" y1="' + ey.toFixed(1) +
        '" x2="' + lx.toFixed(1) + '" y2="' + ly.toFixed(1) + '" stroke="var(--ink-3)" stroke-width="0.6"/>';
      return '<g class="bub' + (r.k === '上海' ? ' is-key' : '') + '"><title>' + esc(r.k + ' · ' + r.v + ' 场') + '</title>' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + rad.toFixed(1) + '"/>' +
        line +
        '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="' + anchor + '">' +
          esc(r.k) + '<tspan class="bub-n" dx="3">' + r.v + '</tspan></text></g>';
    }).join('');
    return '<div class="map-wrap"><svg class="map" viewBox="' + esc(GEO.viewBox) + '" role="img" aria-label="城市演出场次气泡图">' +
      '<g class="map-land">' + paths + '</g><g class="map-bubbles">' + bubbles + '</g></svg></div>';
  }

  function roleCloud(list, limit) {
    var map = {};
    list.forEach(function (s) {
      roleTokens(s).forEach(function (r) {
        if (PLACEHOLDER.test(r)) return;
        map[r] = (map[r] || 0) + 1;
      });
    });
    var rows = Object.keys(map).map(function (k) { return { k: k, v: map[k] }; })
      .sort(function (a, b) { return b.v - a.v || (a.k < b.k ? -1 : 1); }).slice(0, limit || 30);
    if (!rows.length) return '<div class="empty">暂无角色数据</div>';
    return '<div class="cloud-wrap"><canvas class="cloud-canvas" data-words="' +
      encodeURIComponent(JSON.stringify(rows)) + '" aria-label="角色词云"></canvas></div>';
  }

  function drawRoleCloud(canvas) {
    var raw = canvas.getAttribute('data-words') || '';
    var rows;
    try { rows = JSON.parse(decodeURIComponent(raw)); } catch (e) { return; }
    if (!rows || !rows.length) return;
    var host = canvas.parentElement;
    var W = Math.round((host && host.clientWidth) || canvas.clientWidth || 560);
    if (W < 80) W = 560;
    var H = Math.round(Math.max(280, Math.min(420, W * 0.82)));
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.height = H + 'px';
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var max = rows[0].v || 1;
    var palette = ['#356fa8', '#d46645', '#668d43', '#bd8b2e', '#557f9e', '#946487', '#3d887d', '#aa6259'];
    var placed = [];
    var painted = [];
    var cx = W / 2, cy = H / 2;
    var leafLength = H * 0.74;
    var halfWidth = Math.min(W * 0.32, H * 0.34);
    var tilt = 0.42, cos = Math.cos(tilt), sin = Math.sin(tilt);
    var scale = Math.min(1, Math.max(0.7, W / 560));

    function toLeaf(x, y) {
      var dx = x - cx, dy = y - cy;
      return { u: dx * cos + dy * sin, v: -dx * sin + dy * cos };
    }
    function halfAt(v) {
      var t = (v + leafLength / 2) / leafLength;
      if (t <= 0 || t >= 1) return 0;
      return halfWidth * Math.pow(Math.sin(Math.PI * t), 0.78) * (0.88 + 0.18 * t);
    }
    function insideLeaf(x, y, w, h) {
      var points = [
        [-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2],
        [0, -h / 2], [0, h / 2], [-w / 2, 0], [w / 2, 0]
      ];
      for (var i = 0; i < points.length; i++) {
        var p = toLeaf(x + points[i][0], y + points[i][1]);
        if (Math.abs(p.v) >= leafLength / 2 || Math.abs(p.u) > halfAt(p.v) - 3) return false;
      }
      return true;
    }
    function hitTest(x, y, w, h) {
      var l = x - w / 2, r = x + w / 2, t = y - h / 2, b = y + h / 2;
      for (var i = 0; i < placed.length; i++) {
        var p = placed[i];
        if (l < p.r && r > p.l && t < p.b && b > p.t) return true;
      }
      return false;
    }
    rows.forEach(function (r, i) {
      var size = Math.max(10, Math.round((10 + Math.sqrt(r.v / max) * 28) * scale));
      var x = cx, y = cy, w = 0, h = 0, ok = false;
      for (var attempt = 0; attempt < 4 && !ok; attempt++) {
        if (attempt) size = Math.max(9, size - 2);
        ctx.font = (i < 6 ? '600 ' : '500 ') + size + 'px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
        w = ctx.measureText(r.k).width + 7;
        h = size * 1.12;
        var angle = 0, rad = 0;
        for (var step = 0; step < 10000; step++) {
          var sx = Math.cos(angle) * rad, sy = Math.sin(angle) * rad * 0.86;
          x = cx + sx * cos - sy * sin;
          y = cy + sx * sin + sy * cos;
          if (insideLeaf(x, y, w, h) && !hitTest(x, y, w, h)) { ok = true; break; }
          angle += 0.18;
          rad += 0.085;
        }
      }
      if (!ok) return;
      placed.push({ l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 });
      painted.push({ text: r.k, x: x, y: y, font: ctx.font, color: palette[i % palette.length], alpha: i < 6 ? 1 : 0.9 });
    });
    if (!painted.length) return;

    /* 按文字实际范围裁掉画布空白，并适度放大铺满卡片宽度 */
    var minL = Infinity, maxR = -Infinity, minT = Infinity, maxB = -Infinity;
    placed.forEach(function (p) {
      if (p.l < minL) minL = p.l;
      if (p.r > maxR) maxR = p.r;
      if (p.t < minT) minT = p.t;
      if (p.b > maxB) maxB = p.b;
    });
    var pad = 6;
    var bw = maxR - minL + pad * 2, bh = maxB - minT + pad * 2;
    var zoom = Math.max(0.7, Math.min(1.4, (W - 4) / bw));
    var outW = Math.round(bw * zoom), outH = Math.round(bh * zoom);
    canvas.width = Math.round(outW * dpr);
    canvas.height = Math.round(outH * dpr);
    canvas.style.width = outW + 'px';
    canvas.style.height = outH + 'px';
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
    ctx.clearRect(0, 0, outW / zoom, outH / zoom);
    painted.forEach(function (p) {
      ctx.font = p.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.fillText(p.text, p.x - minL + pad, p.y - minT + pad);
    });
    ctx.globalAlpha = 1;
  }

  function bindRoleClouds(root) {
    root.querySelectorAll('.cloud-canvas').forEach(drawRoleCloud);
    if (!window.__cloudResizeBound) {
      window.__cloudResizeBound = true;
      var timer = 0;
      window.addEventListener('resize', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          document.querySelectorAll('.cloud-canvas').forEach(drawRoleCloud);
        }, 160);
      });
    }
  }

  function tallyCast(list) {
    var map = {};
    list.forEach(function (s) {
      if (s.status === 'cancel' || s.status === 'postpone') return;  /* 取消/延期不计入计数 */
      (s.cast || []).forEach(function (n) {
        if (n === '叶麒圣') return;  /* 排除自己 */
        map[n] = (map[n] || 0) + 1;
      });
    });
    return Object.keys(map).map(function (k) { return { k: k, v: map[k] }; })
      .sort(function (a, b) { return b.v - a.v; });
  }

  function castChips(rows, limit) {
    if (!rows.length) return '<div class="empty">暂无同场演员数据</div>';
    var top = rows.slice(0, limit || 40);
    return '<div class="costars">' + top.map(function (r) {
      return '<a class="cast-chip" href="#/overview?q=' + encodeURIComponent(r.k) + '">' +
        esc(r.k) + '<b>' + r.v + '</b></a>';
    }).join('') + '</div>' +
      (rows.length > (limit || 40) ? '<p class="panel-note">共 ' + rows.length + ' 位，显示前 ' + (limit || 40) + ' 位。</p>' : '');
  }

  /* 只显示前 n 位，其余收进「展开」 */
  function castChipsFold(rows, n) {
    if (!rows.length) return '<div class="empty">暂无同场演员数据</div>';
    /* 不再折叠，全部放入同一容器，靠 CSS max-height + 卡片内滑动 */
    return '<div class="costars">' + rows.map(function (r) {
      return '<a class="cast-chip" href="#/overview?q=' + encodeURIComponent(r.k) + '">' +
        esc(r.k) + '<b>' + r.v + '</b></a>';
    }).join('') + '</div>';
  }

  /* ================= 记录片段（旧模块用） ================= */
  function recHTML(s) {
    var tags = [typeTag(s)].concat(specialTags(s).map(function (t) { return tagHTML(t, specialClass(t)); }));
    if (statusTag(s)) tags.push(statusTag(s));
    var line = [s.city, s.venue].filter(Boolean).join(' · ');
    if (line && s.time) line += ' · ' + s.time;
    else if (s.time) line = s.time;
    return '<article class="rec' + (noShow(s) ? ' is-off' : '') + '">' +
      '<div class="rec-date"><b>' + esc(String(s.date).slice(8, 10)) + '</b>' + esc(weekdayTagged(s.date)) + '</div>' +
      '<div class="rec-body">' +
        '<div class="rec-title"><a href="' + workHref(s) + '">' + esc(s.title) + '</a></div>' +
        (line ? '<div class="rec-sub">' + esc(line) + '</div>' : '') +
        (tags.length ? '<div class="rec-tags">' + tags.join('') + '</div>' : '') +
        (s.change_note ? '<div class="rec-note">' + esc(s.change_note) + '</div>' : '') +
      '</div></article>';
  }

  /* ================= 模块工具 ================= */
  function fill(sel, values, firstLabel) {
    var html = '<option value="">' + firstLabel + '</option>';
    values.forEach(function (v) {
      if (Array.isArray(v)) {
        html += '<option value="' + esc(v[0]) + '">' + esc(v[1]) + '</option>';
      } else {
        html += '<option value="' + esc(v) + '">' + esc(v) + '</option>';
      }
    });
    sel.innerHTML = html;
  }

  /* 通用两级选择弹层（左列大类 + 右列细项），形式与「省市」一致。
     用于 年/月、大类/类型。模块非 data:true，选中后由调用方手动 sync 按钮 + refreshData。
     opts: { btnSel, popId, flag, leftAllLabel, rightAllLabel(可传函数),
             getLefts()->[{val,label,count}], getRights(left)->[{val,label,count}],
             curLeft(), curRight(), onLeft(v), onRight(v), onClear(), label(), isOn() }
     返回 { sync } 供外部（如重置）强制刷新按钮与列表。 */
  function mountTwoLevel(root, opts) {
    var btn = root.querySelector(opts.btnSel);
    var pop = root.querySelector('#' + opts.popId);
    if (!btn || !pop) return null;
    var leftUl = pop.querySelector('.cp-prov');
    var rightUl = pop.querySelector('.cp-city');
    function onFlag() { return !!state[opts.flag]; }
    function itemCls(on) { return 'cp-item' + (on ? ' is-sel' : ''); }
    function rightAllText() {
      return typeof opts.rightAllLabel === 'function' ? opts.rightAllLabel() : opts.rightAllLabel;
    }
    function renderLeft() {
      var all = (opts.single || opts.noAll ? [] : [{ val: '', label: opts.leftAllLabel }]).concat(opts.getLefts());
      leftUl.innerHTML = all.map(function (it) {
        return '<li class="' + itemCls(opts.curLeft() === it.val) + '" data-val="' + esc(it.val) + '">' +
          esc(it.label) + (it.count != null ? '<em>' + it.count + '</em>' : '') + '</li>';
      }).join('');
    }
    function renderRight() {
      if (opts.single || !rightUl) return;
      var all = (opts.noAll ? [] : [{ val: '', label: rightAllText() }]).concat(opts.getRights(opts.curLeft()));
      rightUl.innerHTML = all.map(function (it) {
        return '<li class="' + itemCls(opts.curRight() === it.val) + '" data-val="' + esc(it.val) + '">' +
          esc(it.label) + (it.count != null ? '<em>' + it.count + '</em>' : '') + '</li>';
      }).join('');
    }
    function syncBtn() {
      var sp = btn.querySelector('span');
      if (sp) sp.textContent = opts.label();
      btn.classList.toggle('is-on', !!opts.isOn());
      btn.classList.toggle('is-active', onFlag());
      pop.classList.toggle('is-open', onFlag());
    }
    function sync() { syncBtn(); renderLeft(); renderRight(); }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      state[opts.flag] = !state[opts.flag];
      sync();
    });
    leftUl.addEventListener('click', function (e) {
      var li = e.target.closest('.cp-item');
      if (!li) return;
      opts.onLeft(li.getAttribute('data-val') || '');
      /* single 模式（如年度报告选年份）：选左列即确定并关闭；两级模式选左列保持展开 */
      state[opts.flag] = !opts.single;
      sync();
      refreshData();
    });
    if (rightUl) rightUl.addEventListener('click', function (e) {
      var li = e.target.closest('.cp-item');
      if (!li) return;
      opts.onRight(li.getAttribute('data-val') || '');
      state[opts.flag] = false;
      sync();
      refreshData();
    });
    var clearBtn = pop.querySelector('.cp-clear');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      opts.onClear();
      state[opts.flag] = false;
      sync();
      refreshData();
    });
    /* 点击弹层外部关闭：所有两级弹层共享一个 document 监听（只注册一次） */
    registerPopover(opts.popId, opts.flag, opts.btnSel);
    sync();
    return { sync: sync };
  }

  /* 弹层外部点击关闭：注册到全局，只装一个 document 监听 */
  function registerPopover(popId, flag, btnSel) {
    window.__popRegistry = window.__popRegistry || [];
    var regged = false;
    window.__popRegistry.forEach(function (r) { if (r.popId === popId) regged = true; });
    if (!regged) window.__popRegistry.push({ popId: popId, flag: flag, btnSel: btnSel });
    if (!window.__popDocClick) {
      window.__popDocClick = function (e) {
        if (!document.body.contains(e.target)) return;
        (window.__popRegistry || []).forEach(function (reg) {
          if (!state[reg.flag]) return;
          var p = document.getElementById(reg.popId);
          var b = document.querySelector(reg.btnSel);
          if ((p && p.contains(e.target)) || (b && b.contains(e.target))) return;
          state[reg.flag] = false;
          if (p) p.classList.remove('is-open');
          if (b) b.classList.remove('is-active');
        });
      };
      document.addEventListener('click', window.__popDocClick);
    }
  }

  /* 多选弹层：左列只切换右侧列表，右列点选可多选（再次点击取消） */
  function mountMultiPicker(root, opts) {
    var btn = root.querySelector(opts.btnSel);
    var pop = root.querySelector('#' + opts.popId);
    if (!btn || !pop) return null;
    var leftUl = pop.querySelector('.cp-prov');
    var rightUl = pop.querySelector('.cp-city');
    if (!leftUl || !rightUl) return null;
    var leftVal = '';
    function itemCls(on) { return 'cp-item' + (on ? ' is-sel' : ''); }
    function renderLeft() {
      var items = [{ val: '', label: opts.allLabel }].concat(opts.getLefts());
      leftUl.innerHTML = items.map(function (it) {
        return '<li class="' + itemCls(leftVal === it.val) + '" data-val="' + esc(it.val) + '">' +
          esc(it.label) + '</li>';
      }).join('');
    }
    function renderRight() {
      var sel = opts.selected();
      var items = opts.getRights(leftVal);
      /* 全选本类：选中当前大类下所有未选中项 */
      var allVals = items.map(function (it) { return it.val; });
      var allOn = allVals.length && allVals.every(function (v) { return sel.indexOf(v) >= 0; });
      var html = '<li class="cp-item cp-all' + (allOn ? ' is-sel' : '') + '" data-all="1">' +
        '<span>全选本类</span><span class="cp-num">' + (allOn ? '<i class="cp-ck">✓</i>' : '') + '</span></li>';
      html += items.length ? items.map(function (it) {
        var on = sel.indexOf(it.val) >= 0;
        return '<li class="' + itemCls(on) + '" data-val="' + esc(it.val) + '">' +
          '<span>' + esc(it.label) + '</span>' +
          '<span class="cp-num">' + (it.count != null ? '<em>' + it.count + '</em>' : '') +
          (on ? '<i class="cp-ck">✓</i>' : '') + '</span></li>';
      }).join('') : '<li class="cp-empty">暂无可选项</li>';
      rightUl.innerHTML = html;
    }
    function sync() {
      var sp = btn.querySelector('span');
      if (sp) sp.textContent = opts.label();
      btn.classList.toggle('is-on', !!opts.selected().length);
      btn.classList.toggle('is-active', !!state[opts.flag]);
      pop.classList.toggle('is-open', !!state[opts.flag]);
      renderLeft();
      renderRight();
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      state[opts.flag] = !state[opts.flag];
      sync();
    });
    leftUl.addEventListener('click', function (e) {
      var li = e.target.closest('.cp-item');
      if (!li) return;
      leftVal = li.getAttribute('data-val') || '';
      renderLeft();
      renderRight();
    });
    rightUl.addEventListener('click', function (e) {
      var li = e.target.closest('.cp-item');
      if (!li) return;
      if (li.getAttribute('data-all')) {
        /* 全选/取消全选当前大类下所有类型 */
        var items = opts.getRights(leftVal);
        var allVals = items.map(function (it) { return it.val; });
        var sel = opts.selected();
        var allOn = allVals.length && allVals.every(function (v) { return sel.indexOf(v) >= 0; });
        if (allOn) {
          allVals.forEach(function (v) {
            var i = sel.indexOf(v);
            if (i >= 0) sel.splice(i, 1);
          });
        } else {
          allVals.forEach(function (v) {
            if (sel.indexOf(v) < 0) sel.push(v);
          });
        }
        state.limit = 60;
      } else {
        opts.onToggle(li.getAttribute('data-val') || '');
      }
      sync();
      if (opts.after) opts.after();
      refreshData();
    });
    var clearBtn = pop.querySelector('.cp-clear');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      opts.onClear();
      sync();
      if (opts.after) opts.after();
      refreshData();
    });
    registerPopover(opts.popId, opts.flag, opts.btnSel);
    sync();
    return { sync: sync };
  }

  /* 总览 / 目录页共用：省—市与大类—类型多选、已选条件删除 */
  function mountCityTypeFilters(root, includeScope) {
    if (!root.querySelector('#f-city') || !root.querySelector('#f-type')) return null;
    function py(a, b) { return String(a).localeCompare(String(b), 'zh-Hans-CN'); }
    var catCount = {}, typeByCat = {}, typeAll = {}, cityCount = {};
    SHOWS.forEach(function (s) {
      var c = s.category;
      if (c) {
        catCount[c] = (catCount[c] || 0) + 1;
        if (s.type_raw) {
          typeByCat[c] = typeByCat[c] || {};
          typeByCat[c][s.type_raw] = (typeByCat[c][s.type_raw] || 0) + 1;
          typeAll[s.type_raw] = (typeAll[s.type_raw] || 0) + 1;
        }
      }
      if (s.city) cityCount[s.city] = (cityCount[s.city] || 0) + 1;
    });
    function chipHTML(kind, val, label) {
      return '<button type="button" class="f-chip" data-kind="' + kind + '" data-val="' + esc(val) + '">' +
        esc(label) + '<i aria-hidden="true">×</i></button>';
    }
    function renderChips() {
      var el = root.querySelector('#f-chips');
      if (!el) return;
      var out = [];
      if (includeScope && state.scope && SCOPE_LABEL[state.scope]) {
        out.push(chipHTML('scope', '', SCOPE_LABEL[state.scope]));
      }
      state.cities.forEach(function (c) { out.push(chipHTML('city', c, c)); });
      state.types.forEach(function (t) { out.push(chipHTML('type', t, t)); });
      el.innerHTML = out.join('');
      el.classList.toggle('is-empty', !out.length);
    }
    var typePicker = mountMultiPicker(root, {
      btnSel: '#f-type', popId: 'type-pop', flag: 'typePop', allLabel: '全部大类',
      getLefts: function () {
        return CAT_ORDER.filter(function (c) { return catCount[c]; }).map(function (c) {
          return { val: c, label: c, count: catCount[c] };
        });
      },
      getRights: function (cat) {
        var map = cat ? typeByCat[cat] : typeAll;
        return Object.keys(map || {}).sort(py).map(function (t) {
          return { val: t, label: t, count: map[t] };
        });
      },
      selected: function () { return state.types; },
      onToggle: function (v) {
        if (!v) return;
        var i = state.types.indexOf(v);
        if (i >= 0) state.types.splice(i, 1); else state.types.push(v);
        /* 选了彩蛋/声音出演 → 突破默认口径，让这些记录可见 */
        if (state.types.indexOf('彩蛋') >= 0 || state.types.indexOf('声音出演') >= 0) state.dirStageOnly = false;
        state.limit = 60;
      },
      onClear: function () { state.types = []; state.dirStageOnly = false; state.limit = 60; },
      label: typeFilterLabel, after: renderChips
    });
    var PROV = GEO.provinces || {};
    var provNames = Object.keys(PROV).sort(py);
    function cityOpts(prov) {
      var list = prov ? (PROV[prov] || []) : Object.keys(cityCount);
      return list.filter(function (c) { return cityCount[c]; }).sort(py);
    }
    var cityPicker = mountMultiPicker(root, {
      btnSel: '#f-city', popId: 'city-pop', flag: 'cityPop', allLabel: '全部省份',
      getLefts: function () {
        return provNames.filter(function (p) { return cityOpts(p).length; }).map(function (p) {
          return { val: p, label: p, count: cityOpts(p).length };
        });
      },
      getRights: function (prov) {
        var list = cityOpts(prov);
        var extra = state.cities.filter(function (c) { return cityCount[c] && list.indexOf(c) < 0; });
        return list.concat(extra).map(function (c) {
          return { val: c, label: c, count: cityCount[c] };
        });
      },
      selected: function () { return state.cities; },
      onToggle: function (v) {
        if (!v) return;
        var i = state.cities.indexOf(v);
        if (i >= 0) state.cities.splice(i, 1); else state.cities.push(v);
        state.limit = 60;
      },
      onClear: function () { state.cities = []; state.limit = 60; },
      label: cityFilterLabel, after: renderChips
    });
    function sync() {
      if (cityPicker) cityPicker.sync();
      if (typePicker) typePicker.sync();
      renderChips();
    }
    var chips = root.querySelector('#f-chips');
    if (chips) chips.addEventListener('click', function (e) {
      var b = e.target.closest('.f-chip');
      if (!b) return;
      var kind = b.getAttribute('data-kind'), val = b.getAttribute('data-val');
      if (kind === 'scope' && includeScope) state.scope = '';
      else if (kind === 'city') state.cities = state.cities.filter(function (x) { return x !== val; });
      else if (kind === 'type') state.types = state.types.filter(function (x) { return x !== val; });
      state.limit = 60;
      sync();
      refreshData();
    });
    renderChips();
    return { sync: sync, renderChips: renderChips };
  }

  /* ================= 页面渲染 ================= */
  function currentPage() {
    var p = (config.pages || []).filter(function (x) { return x.id === state.page; })[0];
    return p || DIR_PAGES[state.page] || (config.pages || [])[0] || { id: 'home', label: '首页', modules: [] };
  }

  function paint(sec, mod) {
    var def = MODULES[mod.type];
    if (!def) {
      sec.innerHTML = '<div class="mod-err">未知模块：' + esc(mod.type) + '</div>';
      return;
    }
    try {
      sec.innerHTML = def.render(mod.settings || {});
      if (def.bind) def.bind(sec);
    } catch (err) {
      sec.innerHTML = '<div class="mod-err">模块「' + esc(def.label || mod.type) + '」渲染失败：' + esc(err.message) + '</div>';
    }
  }

  function renderPage() {
    var page = currentPage();
    /* 进入城市列表 / 剧场目录时，排序按钮重置为默认时间倒序，口径重置为默认舞台类 */
    if (page && (page.id === 'venues' || page.id === 'cities')) { state.dirSort = 'desc'; state.dirStageOnly = true; }
    var host = document.getElementById('page');
    host.innerHTML = '';
    (page.modules || []).forEach(function (mod, idx) {
      if (mod.hidden) return;
      var sec = document.createElement('section');
      sec.className = 'mod mod-' + mod.type;
      sec.setAttribute('data-idx', idx);
      host.appendChild(sec);
      paint(sec, mod);
    });
    syncTabs();
    applySite();
    syncPageTitle();
  }

  /* 置顶标题：叶麒圣-首页 / -日历 … */
  function syncPageTitle() {
    var page = currentPage();
    var base = ((config.site || {}).title || '叶麒圣').replace(/\.*$/, '').replace(/\s+$/, '');
    var label = (page && page.label) || '';
    document.title = label ? base + '-' + label : base;
  }

  function refreshData() {
    var page = currentPage();
    var host = document.getElementById('page');
    Array.prototype.forEach.call(host.children, function (sec) {
      var idx = parseInt(sec.getAttribute('data-idx'), 10);
      var mod = (page.modules || [])[idx];
      if (!mod) return;
      var def = MODULES[mod.type];
      if (def && def.data) paint(sec, mod);
    });
  }

  var ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9.5 21v-6h5v6"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M7.5 14h3M13.5 14h3M7.5 17.5h3M13.5 17.5h3"/></svg>',
    report: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V9M10 20V4M16 20v-7M22 20H2"/></svg>',
    works: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4.5h7a3 3 0 0 1 3 3V21a2.5 2.5 0 0 0-2.5-2.5H4z"/><path d="M20 4.5h-3.5a3 3 0 0 0-3 3V21a2.5 2.5 0 0 1 2.5-2.5H20z"/></svg>',
    overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>'
  };

  function syncTabs() {
    var tabs = document.getElementById('tabs');
    var pages = (config.pages || []).filter(function (p) { return !p.hidden; });
    tabs.innerHTML = pages.map(function (p) {
      return '<button class="tab' + (p.id === state.page ? ' is-active' : '') +
        '" data-page="' + esc(p.id) + '" type="button">' +
        '<span class="tab-ico">' + (ICONS[p.id] || ICONS.overview) + '</span>' +
        '<span class="tab-label">' + esc(p.label || p.id) + '</span></button>';
    }).join('');
    Array.prototype.forEach.call(tabs.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () {
        location.hash = '#/' + b.getAttribute('data-page');
      });
    });
  }

  /* ================= 站点头部 ================= */
  function applySite() {
    var site = config.site || DEFAULTS.site || {};
    var h1 = document.getElementById('site-title');

    var siteName = SITE.name || '叶麒圣';
    h1.innerHTML = '<span class="sh-kicker">' + esc(SITE.role || '音乐剧演员') + '</span>' +
      '<span class="sh-row"><b class="sh-name">' + esc(siteName) + '</b>' +
      '<i class="sh-suffix">演出档案</i>' +
      '<span class="sh-mascots">' +
        '<img class="sh-mascot" src="assets/img/mascot.webp" alt="" aria-hidden="true">' +
        '<img class="sh-mascot" src="assets/img/mascot-closed.webp" alt="" aria-hidden="true">' +
      '</span>' +
      '</span>';
    document.getElementById('site-sub').innerHTML =
      '<span>制作@甜叶种植基地</span><span>更新至 ' + esc(META.updated_at || '—') + '</span>';

    var notes = (SITE.notes || []).map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('');
    document.getElementById('site-foot-text').innerHTML = notes || (site.footer || '');
    if (site.accent) document.documentElement.style.setProperty('--accent', site.accent);
  }

  /* ================= 路由 ================= */
  function parseQS(qs) {
    var out = {};
    (qs || '').split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = i >= 0 ? kv.slice(0, i) : kv;
      var v = i >= 0 ? kv.slice(i + 1) : '';
      out[k] = v.replace(/\+/g, ' ');
    });
    return out;
  }

  function resetFilters() {
    state.q = '';
    clearDateRange();
    state.cities = []; state.types = []; state.scope = '';
    state.limit = 60;
    state.workJump = '';
    state.dirWork = '';
  }

  function applyHash() {
    var raw = decodeURIComponent((location.hash || '').replace(/^#\/?/, ''));
    var qi = raw.indexOf('?');
    var path = qi >= 0 ? raw.slice(0, qi) : raw;
    var params = parseQS(qi >= 0 ? raw.slice(qi + 1) : '');
    var prev = state.page;
    var prevWork = state.workId;
    var reset = true;
    state.showId = '';

    if (path.indexOf('record/') === 0) {
      state.page = 'overview';
      state.showId = path.slice(7);
      state.workId = '';
      reset = false;
    } else if (path.indexOf('works/') === 0) {
      state.page = 'works';
      state.workId = path.slice(6);
      reset = false;
    } else if (path.indexOf('day/') === 0) {
      var d = path.slice(4);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        state.page = 'calendar';
        state.calYear = +d.slice(0, 4);
        state.calMonth = +d.slice(5, 7);
        state.calDay = d.slice(8, 10);
        reset = false;
      }
    } else if (path.indexOf('show/') === 0) {
      var title = path.slice(5);
      var w = WORK_BY_TITLE[title];
      state.page = 'works';
      if (w) state.workId = w.id;
      else { state.page = 'overview'; state.q = title; reset = false; }
    } else if (path === 'annual' || path.indexOf('annual/') === 0) {
      state.page = 'annual';
      var ay = path.split('/')[1] || '';
      state.annualYear = /^\d{4}$/.test(ay) ? ay : '';
      reset = false;
    } else {
      var id = path;
      var exists = (config.pages || []).some(function (p) { return p.id === id; }) || !!DIR_PAGES[id];
      state.page = exists ? id : ((config.pages[0] || {}).id || 'home');
      state.workId = '';
    }

    if (params.q) { state.q = params.q; state.limit = 60; }
    else if (reset && (prev !== state.page || (state.page === 'overview' && !prevWork))) {
      resetFilters();
    }
    /* 报告卡片跳转：口径 + 年份 / 月份，转换为开始—结束范围 */
    if (params.scope && SCOPE_LABEL[params.scope]) state.scope = params.scope;
    if (/^\d{4}$/.test(params.y || '')) {
      state.fromY = params.y; state.fromM = /^\d{2}$/.test(params.m || '') ? params.m : '01';
      state.toY = params.y; state.toM = /^\d{2}$/.test(params.m || '') ? params.m : '12';
      state.limit = 60;
    }
    /* 报告页跳详情：携带完整时间范围 from=yyyy-mm / to=yyyy-mm */
    if (/^\d{4}-\d{2}$/.test(params.from || '')) {
      state.fromY = params.from.slice(0, 4); state.fromM = params.from.slice(5, 7);
      state.limit = 60;
    }
    if (/^\d{4}-\d{2}$/.test(params.to || '')) {
      state.toY = params.to.slice(0, 4); state.toM = params.to.slice(5, 7);
      state.limit = 60;
    }
    if (state.page === 'works' && params.wf) {
      state.workFilter = params.wf;
      state.workId = '';
    }
    if (state.page === 'report' && params.tab) {
      state.reportTab = params.tab === 'total' ? 'total' : 'annual';
    }

    renderPage();
    var anchor = params.anchor && document.getElementById(params.anchor);
    if (anchor && anchor.scrollIntoView) {
      anchor.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }

  /* ================= 启动 ================= */
  function boot() {
    // 公开可通过链接访问，但告诉搜索引擎不要收录，避免陌生人搜索误入
    if (!document.querySelector('meta[name="robots"]')) {
      var m = document.createElement('meta');
      m.name = 'robots';
      m.content = 'noindex,nofollow';
      document.head.appendChild(m);
    }
    // 移除底部「编辑版式」入口，全站不再展示
    var footActions = document.querySelector('.foot-actions');
    if (footActions) footActions.remove();
    // 报告页筛选吸顶：按头部真实高度设置偏移
    function syncHeadHeight() {
      var head = document.querySelector('.site-head');
      if (!head) return;
      document.documentElement.style.setProperty('--head-h', head.offsetHeight + 'px');
    }
    syncHeadHeight();
    window.addEventListener('resize', debounce(syncHeadHeight, 120));
    /* 作品页筛选条固定在页顶（见 syncWorkBar） */
    window.addEventListener('scroll', syncWorkBar, { passive: true });
    window.addEventListener('resize', debounce(syncWorkBar, 120));
    if (!location.hash) {
      location.hash = '#/' + state.page;
    } else {
      applyHash();
    }
    window.addEventListener('hashchange', applyHash);
    syncHeadHeight();
    window.addEventListener('load', syncHeadHeight);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncHeadHeight);
  }

  /* ================= 对外接口 ================= */
  window.APP = {
    MODULES: MODULES,
    config: function () { return config; },
    setConfig: function (c) {
      config = c;
      if (!(config.version >= 3)) config.version = 3;
      if (!(config.pages || []).some(function (p) { return p.id === state.page; })) {
        state.page = (config.pages[0] || {}).id || 'home';
      }
      applySite();
      renderPage();
      location.hash = '#/' + state.page;
    },
    renderPage: renderPage,
    refresh: refreshData,
    saveLocal: function () {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(config)); return true; }
      catch (e) { return false; }
    },
    hasLocal: function () {
      try { return !!localStorage.getItem(STORAGE_KEY); } catch (e) { return false; }
    },
    clearLocal: function () {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    },
    defaults: function () { return clone(DEFAULTS); },
    state: state
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
