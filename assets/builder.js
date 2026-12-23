/* 版式编辑器 —— 只在打开「编辑版式」时加载，不影响正常浏览。
 * 改动实时生效并自动存到浏览器本地，可导出 layout.js 覆盖到项目里。
 */
(function () {
  'use strict';

  var draft = null;
  var isOpen = false;
  var panel = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function el(html) {
    var d = document.createElement('div');
    d.innerHTML = html.trim();
    return d.firstChild;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function curPage() {
    var p = (draft.pages || []).filter(function (x) { return x.id === window.APP.state.page; })[0];
    return p || draft.pages[0];
  }

  function apply() {
    window.APP.setConfig(draft);
    window.APP.saveLocal();
    location.hash = '#/' + window.APP.state.page;
  }

  /* ============ 面板骨架 ============ */
  function buildPanel() {
    panel = el(
      '<aside class="builder" id="builder">' +
        '<div class="b-head">' +
          '<strong>版式编辑</strong>' +
          '<button class="b-close" data-act="close" type="button" aria-label="关闭">×</button>' +
        '</div>' +
        '<div class="b-scroll" id="b-scroll"></div>' +
        '<div class="b-foot">' +
          '<button class="b-btn primary" data-act="export" type="button">导出 layout.js</button>' +
          '<button class="b-btn" data-act="reset" type="button">恢复默认</button>' +
        '</div>' +
      '</aside>'
    );
    document.body.appendChild(panel);

    panel.addEventListener('click', onClick);
    panel.addEventListener('input', onInput);
    panel.addEventListener('change', onInput);
  }

  /* ============ 渲染面板内容 ============ */
  function renderPanel() {
    var page = curPage();
    var site = draft.site || (draft.site = {});
    var mods = page.modules || (page.modules = []);

    var modDefs = window.APP.MODULES;
    var addOptions = Object.keys(modDefs).map(function (k) {
      return '<option value="' + k + '">' + esc(modDefs[k].label) + '</option>';
    }).join('');

    var html = '';

    /* 站点信息 */
    html += '<div class="b-sec">' +
      '<h3>站点信息</h3>' +
      '<label class="b-field">标题<input data-site="title" value="' + esc(site.title) + '"></label>' +
      '<label class="b-field">副标题<input data-site="subtitle" value="' + esc(site.subtitle) + '" placeholder="支持 {total} 与 {updated}"></label>' +
      '<label class="b-field">页脚说明<textarea data-site="footer" rows="2">' + esc(site.footer) + '</textarea></label>' +
      '<label class="b-field b-inline">主题色<input type="color" data-site="accent" value="' + esc(site.accent || '#7d8b7a') + '"></label>' +
      '</div>';

    /* 页面 */
    html += '<div class="b-sec"><h3>页面</h3><div class="b-pages">';
    (draft.pages || []).forEach(function (p, i) {
      html += '<div class="b-page' + (p.id === page.id ? ' is-cur' : '') + '" data-page="' + esc(p.id) + '">' +
        '<input class="b-page-name" data-rename="' + esc(p.id) + '" value="' + esc(p.label || p.id) + '">' +
        '<span class="b-page-id">' + esc(p.id) + '</span>' +
        '<button class="b-mini" data-act="page-up" data-i="' + i + '" title="前移" type="button">↑</button>' +
        '<button class="b-mini" data-act="page-down" data-i="' + i + '" title="后移" type="button">↓</button>' +
        '<button class="b-mini" data-act="page-del" data-i="' + i + '" title="删除" type="button">×</button>' +
        '</div>';
    });
    html += '</div><button class="b-btn wide" data-act="add-page" type="button">+ 新增页面</button></div>';

    /* 模块 */
    html += '<div class="b-sec"><h3>模块 <span class="b-cur">' + esc(page.label || page.id) + '</span></h3>';
    if (!mods.length) {
      html += '<p class="b-hint">这个页面还没有模块，从下面添加一个。</p>';
    }
    html += '<div class="b-mods">';
    mods.forEach(function (m, i) {
      var def = modDefs[m.type] || { label: '未知：' + m.type };
      html += '<div class="b-mod' + (m.hidden ? ' is-hidden' : '') + '">' +
        '<div class="b-mod-row">' +
          '<span class="b-mod-name">' + esc(def.label) + '</span>' +
          '<button class="b-mini" data-act="mod-up" data-i="' + i + '" type="button" title="上移">↑</button>' +
          '<button class="b-mini" data-act="mod-down" data-i="' + i + '" type="button" title="下移">↓</button>' +
          '<button class="b-mini" data-act="mod-hide" data-i="' + i + '" type="button" title="显示/隐藏">' + (m.hidden ? '显' : '隐') + '</button>' +
          '<button class="b-mini danger" data-act="mod-del" data-i="' + i + '" type="button" title="删除">×</button>' +
        '</div>';

      if (def.settings && def.settings.length) {
        html += '<div class="b-mod-set">';
        def.settings.forEach(function (f) {
          var v = (m.settings || {})[f.key];
          if (f.type === 'select') {
            html += '<label class="b-field">' + esc(f.label) + '<select data-set="' + i + '" data-key="' + f.key + '">' +
              (f.options || []).map(function (o) {
                return '<option value="' + esc(o[0]) + '"' + (String(v) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
              }).join('') + '</select></label>';
          } else if (f.type === 'number') {
            html += '<label class="b-field">' + esc(f.label) + '<input type="number" data-set="' + i + '" data-key="' + f.key + '" value="' + esc(v == null ? '' : v) + '"></label>';
          } else if (f.type === 'textarea') {
            html += '<label class="b-field">' + esc(f.label) + '<textarea rows="3" data-set="' + i + '" data-key="' + f.key + '">' + esc(v == null ? '' : v) + '</textarea></label>';
          } else {
            html += '<label class="b-field">' + esc(f.label) + '<input data-set="' + i + '" data-key="' + f.key + '" value="' + esc(v == null ? '' : v) + '"></label>';
          }
        });
        html += '</div>';
      }
      html += '</div>';
    });
    html += '</div>';

    html += '<div class="b-add">' +
      '<select id="b-add-type">' + addOptions + '</select>' +
      '<button class="b-btn" data-act="add-mod" type="button">添加模块</button>' +
      '</div></div>';

    var scroll = document.getElementById('b-scroll');
    var keepTop = scroll ? scroll.scrollTop : 0;
    document.getElementById('b-scroll').innerHTML = html;
    document.getElementById('b-scroll').scrollTop = keepTop;
  }

  /* ============ 交互 ============ */
  function onClick(e) {
    var t = e.target.closest('[data-act], .b-page');
    if (!t) return;

    // 点击页面卡片切换当前页（点输入框时不切换，避免打断改名）
    if (t.classList.contains('b-page') && !t.hasAttribute('data-act') &&
        !e.target.closest('button, input, textarea, select')) {
      var pid = t.getAttribute('data-page');
      window.APP.state.page = pid;
      apply();
      renderPanel();
      return;
    }

    var act = t.getAttribute('data-act');
    if (!act) return;
    var page = curPage();
    var i;

    if (act === 'close') { close(); return; }

    if (act === 'add-page') {
      var n = (draft.pages || []).length + 1;
      var id = 'p' + Date.now().toString(36);
      draft.pages.push({ id: id, label: '页面 ' + n, modules: [{ type: 'timeline', settings: { order: 'desc' } }] });
      window.APP.state.page = id;
      apply(); renderPanel(); return;
    }

    if (act === 'page-up' || act === 'page-down') {
      i = parseInt(t.getAttribute('data-i'), 10);
      var j = act === 'page-up' ? i - 1 : i + 1;
      if (j < 0 || j >= draft.pages.length) return;
      var tmp = draft.pages[i]; draft.pages[i] = draft.pages[j]; draft.pages[j] = tmp;
      apply(); renderPanel(); return;
    }

    if (act === 'page-del') {
      if (draft.pages.length <= 1) { toast('至少要保留一个页面'); return; }
      i = parseInt(t.getAttribute('data-i'), 10);
      var removed = draft.pages.splice(i, 1)[0];
      if (removed.id === window.APP.state.page) {
        window.APP.state.page = draft.pages[0].id;
      }
      apply(); renderPanel(); return;
    }

    if (act === 'add-mod') {
      var sel = document.getElementById('b-add-type');
      var type = sel ? sel.value : 'note';
      page.modules.push({ type: type, settings: defaultSettings(type) });
      apply(); renderPanel(); return;
    }

    if (act === 'mod-up' || act === 'mod-down') {
      i = parseInt(t.getAttribute('data-i'), 10);
      var k = act === 'mod-up' ? i - 1 : i + 1;
      if (k < 0 || k >= page.modules.length) return;
      var m2 = page.modules[i]; page.modules[i] = page.modules[k]; page.modules[k] = m2;
      apply(); renderPanel(); return;
    }

    if (act === 'mod-hide') {
      i = parseInt(t.getAttribute('data-i'), 10);
      page.modules[i].hidden = !page.modules[i].hidden;
      apply(); renderPanel(); return;
    }

    if (act === 'mod-del') {
      i = parseInt(t.getAttribute('data-i'), 10);
      page.modules.splice(i, 1);
      apply(); renderPanel(); return;
    }

    if (act === 'export') { exportFile(); return; }

    if (act === 'reset') {
      if (!confirm('恢复成 layout.js 里的默认版式？当前修改会丢失。')) return;
      draft = window.APP.defaults();
      window.APP.clearLocal();
      window.APP.state.page = (draft.pages[0] || {}).id || 'main';
      apply(); renderPanel(); return;
    }
  }

  function onInput(e) {
    var t = e.target;

    // 站点字段
    if (t.hasAttribute('data-site')) {
      var key = t.getAttribute('data-site');
      draft.site = draft.site || {};
      draft.site[key] = t.value;
      apply();
      return;
    }

    // 页面改名
    if (t.hasAttribute('data-rename')) {
      var pid = t.getAttribute('data-rename');
      var pg = draft.pages.filter(function (p) { return p.id === pid; })[0];
      if (pg) {
        pg.label = t.value;
        if (pid === window.APP.state.page) {
          var curEl = panel.querySelector('.b-cur');
          if (curEl) curEl.textContent = t.value;
        }
        apply();
      }
      return;
    }

    // 模块设置
    if (t.hasAttribute('data-set')) {
      var idx = parseInt(t.getAttribute('data-set'), 10);
      var mk = t.getAttribute('data-key');
      var page = curPage();
      var mod = page.modules[idx];
      if (!mod) return;
      mod.settings = mod.settings || {};
      mod.settings[mk] = t.value;
      apply();
      return;
    }
  }

  function defaultSettings(type) {
    if (type === 'timeline') return { order: 'desc' };
    if (type === 'stats') return { topN: 12 };
    if (type === 'heatmap') return { showYear: '1' };
    if (type === 'note') return { text: '在这里写一段说明。' };
    return {};
  }

  /* ============ 导出 ============ */
  function exportFile() {
    var text = '/* 版式配置 —— 由编辑器导出，可直接手改 */\nwindow.PAGE_CONFIG = ' +
      JSON.stringify(draft, null, 2) + ';\n';
    var blob = new Blob([text], { type: 'text/javascript;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'layout.js';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('已导出，覆盖到 data/layout.js 即可');
  }

  /* ============ 提示 ============ */
  var toastTimer = null;
  function toast(msg) {
    var box = document.getElementById('b-toast');
    if (!box) {
      box = el('<div class="b-toast" id="b-toast"></div>');
      document.body.appendChild(box);
    }
    box.textContent = msg;
    box.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove('show'); }, 2400);
  }

  /* ============ 开关 ============ */
  function open() {
    draft = clone(window.APP.config());
    if (!panel) buildPanel();
    isOpen = true;
    document.body.classList.add('editing');
    renderPanel();
    if (window.innerWidth < 900) toast('屏幕较窄，建议在电脑上编辑版式');
  }

  function close() {
    isOpen = false;
    document.body.classList.remove('editing');
    if (panel) panel.remove();
    panel = null;
  }

  function init() {
    var btn = document.getElementById('open-builder');
    if (btn) {
      btn.addEventListener('click', function () {
        if (isOpen) close(); else open();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
