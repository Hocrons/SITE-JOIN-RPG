/* Service worker do Paratus: deixa o site instalável e mostra o aviso "É a sua vez". */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// necessário para o Chrome oferecer "Instalar app" (não guarda nada em cache)
self.addEventListener("fetch", () => {});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { titulo: "Paratus", corpo: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo || "Paratus", {
      body: d.corpo || "",
      icon: "/icone-192.png",
      badge: "/icone-192.png",
      tag: d.tag || "paratus",
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: d.url || "/ficha" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/ficha";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((abertas) => {
      for (const c of abertas) {
        if ("focus" in c) {
          c.navigate(url).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
