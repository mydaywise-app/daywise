/* Daywise landing: campaign links, store order and gentle fade-ins. Stores nothing, sends nothing.
   Without this script every link still works and everything is visible. */
(function () {
  'use strict';
  var L = window.DaywiseLinks;
  var lang = document.documentElement.lang === 'he' ? 'he' : 'en';
  var search = location.search;

  if (L) {
    var code = L.campaignCode(search);
    document.querySelectorAll('a.store.apple').forEach(function (a) {
      var href = L.campaignHref(a.getAttribute('href'), code, a.dataset.pt || null);
      if (href) a.setAttribute('href', href);
    });
    document.querySelectorAll('a.lang-switch').forEach(function (a) {
      a.setAttribute('href', L.langSwitchHref(lang, search));
    });
    var order = L.storeOrder(navigator.userAgent);
    document.querySelectorAll('.stores').forEach(function (box) {
      order.forEach(function (store) {
        var el = box.querySelector('[data-store="' + store + '"]');
        if (el) box.appendChild(el);
      });
    });
  }

  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.remove('pending');
      io.unobserve(e.target);
    });
  }, { threshold: 0.15 });
  var fold = window.innerHeight;
  document.querySelectorAll('.reveal').forEach(function (el) {
    if (el.getBoundingClientRect().top <= fold) return;
    el.classList.add('pending');
    io.observe(el);
  });
})();
