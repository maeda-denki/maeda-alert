/* マエダ Alert ── 通知の受け口（Service Worker・Phase B）
   アプリを閉じていても、ここが通知を受け取って表示し、タップでアプリを開く。
   ▼2026-08-26 自前実装に全面書き換え（依存ゼロ）
     理由：Firebase v10のcompat部品は中でwindowを参照しており、Service Workerでは
     評価した瞬間に落ちる（「CORS-cross-origin」等の誤表示の正体）。部品を読まなければ
     この問題ごと消える。通知の表示とタップ処理は下の素のWeb Push APIで足りる。
   ▼v6（2026-09-24）通知の札（tag）を GAS から受け取る＝続けて来た地震・津波・SOS の通知が消えない */

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

// 通知が届いたら表示する（GAS側は notification{title,body} と data.link・data.tag を入れて送る）
self.addEventListener('push', function (e) {
  var p = {};
  try { p = e.data ? e.data.json() : {}; } catch (err) {}
  var n = p.notification || {};
  var d = p.data || {};
  var title = n.title || d.title || 'マエダ Alert';
  var opts = {
    body: n.body || d.body || '',
    icon: n.icon || './icon-192.png',
    badge: './icon-192.png',
    // 通知の札（v6）：同じ札の通知だけ置き換える。GAS が決める＝発報（安否確認など）は発報ごと、
    // それ以外は1回ごとに別の札（地震→津波・SOS が続いても前の通知が消えない）。札が無い古い送り方は今までどおり1件にまとめる
    tag: (typeof d.tag === 'string' && d.tag) ? d.tag.slice(0, 64) : 'maeda-alert',
    renotify: true,
    data: { link: d.link || (p.fcmOptions && p.fcmOptions.link) || './' }
  };
  e.waitUntil(self.registration.showNotification(title, opts));
  // ホーム画面アイコンに赤いバッジを付ける（未確認の印。アプリを開くと消える・iOS 16.4+）
  try { if (navigator.setAppBadge) e.waitUntil(navigator.setAppBadge(1).catch(function () {})); } catch (err) {}
});

// 通知をタップ → 開いているアプリがあれば前面に、なければ開く
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {}); } catch (err) {}
  var link = (e.notification.data && e.notification.data.link) || './';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if ('focus' in list[i]) { list[i].navigate && list[i].navigate(link); return list[i].focus(); }
      }
      if (self.clients.openWindow) return self.clients.openWindow(link);
    })
  );
});
