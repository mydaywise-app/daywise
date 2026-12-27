/* Daywise landing: link logic. A classic script (no modules), loaded in <head> so the Hebrew redirect
   happens before paint. It stores nothing and sends nothing; it only reads the address and the browser's
   language list. */
(function () {
  'use strict';

  var CODE = /^[A-Za-z0-9_-]{1,40}$/;

  /** The post's campaign code from `?c=…`, or null when missing or not a short safe code. */
  function campaignCode(search) {
    var c = new URLSearchParams(search || '').get('c');
    return c && CODE.test(c) ? c : null;
  }

  /** The App Store address with Apple's campaign tokens, when both the code and the provider token exist. */
  function campaignHref(base, code, providerToken) {
    if (!base) return null;
    if (!code || !providerToken) return base;
    try {
      var url = new URL(base);
      url.searchParams.set('pt', providerToken);
      url.searchParams.set('ct', code);
      url.searchParams.set('mt', '8');
      return url.toString();
    } catch (e) {
      return base;
    }
  }

  function withCode(path, search, extra) {
    var params = new URLSearchParams();
    var code = campaignCode(search);
    if (code) params.set('c', code);
    if (extra) params.set(extra[0], extra[1]);
    var query = params.toString();
    return query ? path + '?' + query : path;
  }

  /** On the root page: 'he/' (keeping the code) when the browser's first language is Hebrew and the visitor didn't choose English. */
  function autoLangTarget(languages, search) {
    var first = (languages && languages[0]) || '';
    if (!/^(he|iw)\b/i.test(first)) return null;
    if (new URLSearchParams(search || '').get('lang') === 'en') return null;
    return withCode('he/', search);
  }

  /** Where the header's language switch leads, keeping the code. English is marked so the root doesn't send it back. */
  function langSwitchHref(fromLang, search) {
    return fromLang === 'he' ? withCode('../', search, ['lang', 'en']) : withCode('he/', search);
  }

  /** Android visitors see Google Play first; everyone else sees the App Store first. */
  function storeOrder(userAgent) {
    return /Android/.test(userAgent || '') ? ['google', 'apple'] : ['apple', 'google'];
  }

  var api = {
    campaignCode: campaignCode,
    campaignHref: campaignHref,
    autoLangTarget: autoLangTarget,
    langSwitchHref: langSwitchHref,
    storeOrder: storeOrder,
  };
  globalThis.DaywiseLinks = api;

  if (typeof document !== 'undefined' && document.documentElement.dataset.autolang === '1') {
    var langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
    var target = autoLangTarget(langs, location.search);
    if (target) location.replace(target + location.hash);
  }
})();
