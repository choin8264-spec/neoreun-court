// 앱을 닫아 두어도 알림을 받는 부분. 화면 파일을 저장해 두지는 않으므로 앱은 늘 최신으로 열린다
addEventListener("install", () => skipWaiting());
addEventListener("activate", e => e.waitUntil(clients.claim()));
addEventListener("push", e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(Promise.all([
    registration.showNotification(m.title || "새 자리가 났어요", { body: m.body || "", tag: m.tag || "court", renotify: true, icon: "icon-192.png", badge: "badge.png", lang: "ko", data: { url: m.url || "" }, actions: m.url ? [{ action: "book", title: "예약하기" }, { action: "app", title: "앱에서 보기" }] : [] }),
    clients.matchAll({ type: "window" }).then(cs => cs.forEach(c => c.postMessage("push")))
  ]));
});
addEventListener("notificationclick", e => {
  e.notification.close(); const { url } = e.notification.data || {};
  // 자리는 금방 없어지므로 알림을 누르면 예약 페이지로 바로 간다
  if (/^https:\/\//.test(url || "") && e.action !== "app") return e.waitUntil(clients.openWindow(url));
  e.waitUntil(clients.matchAll({ type: "window" }).then(async cs => { const c = cs.find(c => c.url.startsWith(registration.scope)); if (!c) return clients.openWindow("./#my"); await c.focus(); c.postMessage("inbox"); }));
});
