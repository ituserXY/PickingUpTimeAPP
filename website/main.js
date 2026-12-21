/* 拾光官网交互脚本 —— 无依赖，原生 JS */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. 顶栏滚动阴影 ---------- */
  var header = document.querySelector('.site-header');
  function onScroll() {
    if (!header) return;
    header.classList.toggle('scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- 2. 移动端汉堡菜单 ---------- */
  var navToggle = document.getElementById('nav-toggle');
  var siteNav = document.getElementById('site-nav');

  function setMenu(open) {
    if (!navToggle || !siteNav || !header) return;
    siteNav.classList.toggle('open', open);
    header.classList.toggle('menu-open', open);
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    navToggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
  }

  if (navToggle && siteNav) {
    navToggle.addEventListener('click', function () {
      setMenu(!siteNav.classList.contains('open'));
    });
    siteNav.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a') : null;
      if (link) setMenu(false);
    });
    document.addEventListener('click', function (e) {
      if (!siteNav.classList.contains('open')) return;
      if (siteNav.contains(e.target) || navToggle.contains(e.target)) return;
      setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setMenu(false);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 960) setMenu(false);
    });
  }

  /* ---------- 3. 滚动入场动画 ---------- */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) {
      el.classList.add('in');
    });
  } else {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    revealEls.forEach(function (el) {
      io.observe(el);
    });
  }

  /* ---------- 4. 界面预览画廊 ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.gallery-tab'));
  var shot = document.getElementById('gallery-image');
  var caption = document.getElementById('gallery-caption');
  var preloaded = {};

  function preload(name) {
    if (preloaded[name]) return;
    preloaded[name] = true;
    var img = new Image();
    img.src = './assets/screens/' + name + '.png';
  }

  function selectTab(tab, instant) {
    if (!tab || !shot) return;
    tabs.forEach(function (t) {
      var on = t === tab;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var name = tab.getAttribute('data-shot');
    var text = tab.getAttribute('data-caption') || '';
    var src = './assets/screens/' + name + '.png';
    if (instant || reduceMotion) {
      shot.src = src;
      shot.alt = '拾光界面截图：' + (tab.textContent || '').trim();
      if (caption) caption.textContent = text;
      return;
    }
    shot.classList.add('switching');
    window.setTimeout(function () {
      shot.src = src;
      shot.alt = '拾光界面截图：' + (tab.textContent || '').trim();
      if (caption) caption.textContent = text;
      shot.classList.remove('switching');
    }, 180);
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () {
      selectTab(tab);
    });
    tab.addEventListener('mouseenter', function () {
      preload(tab.getAttribute('data-shot'));
    });
    tab.addEventListener('focus', function () {
      preload(tab.getAttribute('data-shot'));
    });
    tab.addEventListener('keydown', function (e) {
      var dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      var next = tabs[(index + dir + tabs.length) % tabs.length];
      next.focus();
      selectTab(next);
    });
  });

  /* ---------- 5. 页脚年份 ---------- */
  var yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- 6. 用真实文件大小刷新 APK 体积 ---------- */
  var sizeEls = Array.prototype.slice.call(document.querySelectorAll('.dl-apk-size'));
  if (sizeEls.length && window.fetch) {
    fetch('./download/shiguang-android-1.2.0.apk', { method: 'HEAD' })
      .then(function (res) {
        if (!res.ok) return null;
        var len = Number(res.headers.get('content-length'));
        return len > 0 ? len : null;
      })
      .then(function (len) {
        if (!len) return;
        var mb = len / (1024 * 1024);
        var label = mb >= 10 ? '约 ' + Math.round(mb) + ' MB' : '约 ' + mb.toFixed(1) + ' MB';
        sizeEls.forEach(function (el) {
          el.textContent = label;
        });
      })
      .catch(function () {
        /* file:// 或服务器未返回 content-length 时保留静态文案 */
      });
  }
})();
