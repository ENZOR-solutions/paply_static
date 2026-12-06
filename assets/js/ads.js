/* Ad measurement (Meta pixel), same pixel as paply.app, so an ad can be
   followed from this site to a sign-up in the app.
   Off while PIXEL_ID is empty. Unlike analytics.js this sets cookies, so it
   runs only after the visitor allows it in the consent card
   (src/partials/consent.html): until then nothing is loaded from Meta. Do Not
   Track / Global Privacy Control count as a no and the card isn't shown.
   Runs only on the production domains, paply.si and paply.hr.
   Sends: PageView (each page) and SignUpClick (a click on a link to the app's
   registration). No name, e-mail or other personal details are passed. */
(function () {
  'use strict';
  var PIXEL_ID = '1075807983850529'; // Meta Events Manager > Data sources (digits). Same ID as VITE_META_PIXEL_ID in the app.
  var KEY = 'paply-ad-consent';

  if (!PIXEL_ID || !/(^|\.)paply\.(si|hr)$/.test(location.hostname)) return;
  var nav = navigator;
  if (nav.globalPrivacyControl === true) return;
  if ([nav.doNotTrack, window.doNotTrack, nav.msDoNotTrack].some(function (v) { return v === '1' || v === 'yes'; })) return;

  var card = document.getElementById('ad-consent');
  var opener = document.getElementById('ad-consent-open');
  var started = false, waiting = false, answer = null;
  try { answer = localStorage.getItem(KEY); } catch (e) { /* storage blocked: asked again on the next page */ }
  if (answer !== 'granted' && answer !== 'denied') answer = null;

  function start() {
    if (started) { window.fbq('consent', 'grant'); return; }
    // A page loaded in the background (in-app browsers preload ad links)
    // counts nothing until it is actually on screen.
    if (document.visibilityState !== 'visible') {
      if (waiting) return;
      waiting = true;
      document.addEventListener('visibilitychange', function onVisible() {
        if (document.visibilityState !== 'visible') return;
        document.removeEventListener('visibilitychange', onVisible);
        waiting = false;
        if (answer === 'granted') start();
      });
      return;
    }
    started = true;
    // Meta's loader stub: calls wait in a queue until fbevents.js arrives.
    var f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
    if (!window._fbq) window._fbq = f;
    f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
    // No automatic button-click or page-metadata collection.
    f('set', 'autoConfig', false, PIXEL_ID);
    f('init', PIXEL_ID);
    f('track', 'PageView');
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
  }

  function stop() {
    if (started) window.fbq('consent', 'revoke');
    // The pixel's cookies sit on the widest domain it could set (.paply.si).
    var labels = location.hostname.split('.'), domains = [''];
    for (var i = 0; i < labels.length - 1; i++) domains.push('; domain=.' + labels.slice(i).join('.'));
    ['_fbp', '_fbc'].forEach(function (name) {
      domains.forEach(function (d) { document.cookie = name + '=; Max-Age=0; path=/' + d; });
    });
  }

  function show(open) {
    if (card) card.hidden = !open;
    // Once answered, a footer link reopens the card to change the answer.
    if (opener) opener.hidden = open || !answer;
  }

  function choose(value) {
    answer = value;
    try { localStorage.setItem(KEY, value); } catch (e) { /* holds for this page only */ }
    if (value === 'granted') start(); else stop();
    show(false);
  }

  if (card) {
    Array.prototype.forEach.call(card.querySelectorAll('[data-ad-consent]'), function (b) {
      b.addEventListener('click', function () { choose(b.getAttribute('data-ad-consent')); });
    });
  }
  if (opener) opener.addEventListener('click', function () { show(true); });
  show(!answer);
  if (answer === 'granted') start();

  // The ad's click id, from the landing URL or the cookie the pixel made of it.
  function clickId() {
    var q = /[?&]fbclid=([^&#]+)/.exec(location.search);
    if (q) return decodeURIComponent(q[1]);
    var c = /(?:^|; )_fbc=fb\.\d+\.\d+\.([^;]+)/.exec(document.cookie);
    return c ? c[1] : '';
  }

  document.addEventListener('click', function (e) {
    if (answer !== 'granted' || !started) return;
    var a = e.target.closest && e.target.closest('a[href^="https://paply.app"]');
    if (!a) return;
    // paply.app is another domain, so the click id travels in the link:
    // the app's pixel (same ID, its own consent) can then tie a sign-up to the ad.
    var id = clickId();
    if (id && !/[?&]fbclid=/.test(a.href)) a.href += (a.href.indexOf('?') === -1 ? '?' : '&') + 'fbclid=' + encodeURIComponent(id);
    if (a.pathname.replace(/\/+$/, '') !== '/register') return;
    window.fbq('trackCustom', 'SignUpClick', { page_path: location.pathname });
    // The click leaves the site: give the event a moment to be sent.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
    e.preventDefault();
    setTimeout(function () { location.href = a.href; }, 200);
  }, true);
})();
