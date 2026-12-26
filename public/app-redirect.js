// RM20773: /app sends a phone straight to its own store. The App Hosting CDN hands the server
// "Google" as every visitor's user agent, so the device is read here, in the browser. The store
// links and the fallback come from the page (app/[locale]/app/route.ts, from lib/links.ts).
// Devon, 10 Dec 2026: the visit is counted once on our own server (/api/m, never Google) as
// app_redirect_opened: the page, the app's src= tag, the store platform and the device class only.
// The beacon is queued, not awaited, so the redirect is not delayed. lib/web-event.ts holds the same
// lists and device patterns; lib/app-redirect.test.mjs keeps the two equal.
(function () {
  var s = document.currentScript, ua = navigator.userAgent || ''
  var ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 0)
  var android = /android/i.test(ua)
  try {
    var bot = !ua || navigator.webdriver || /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor/i.test(ua)
    var tracked = navigator.doNotTrack === '1' || navigator.globalPrivacyControl
    if (s.hasAttribute('data-count') && !bot && !tracked && navigator.sendBeacon) {
      var device = /ipad|tablet|android(?!.*mobile)/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'phone' : 'computer'
      var src = new URLSearchParams(location.search).get('src')
      var body = { e: 'app_redirect_opened', p: /^\/id\//.test(location.pathname) ? '/id/app' : '/app', platform: android ? 'android' : ios ? 'ios' : 'other', device: device }
      if (['share', 'place', 'table', 'crown', 'email', 'whatsapp', 'qr', 'invite'].indexOf(src) >= 0) body.source = src
      navigator.sendBeacon('/api/m', new Blob([JSON.stringify(body)], { type: 'application/json' }))
    }
  } catch { /* counting never blocks the redirect */ }
  location.replace((android && s.getAttribute('data-android')) || (ios && s.getAttribute('data-ios')) || s.getAttribute('data-fallback') || '/#get')
})()
