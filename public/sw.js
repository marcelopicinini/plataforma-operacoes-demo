self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (evento) => {
  let dado = {};
  try {
    dado = evento.data ? evento.data.json() : {};
  } catch {
    dado = { titulo: "Operações Industriais", texto: evento.data ? evento.data.text() : "" };
  }
  const titulo = dado.titulo || "Operações Industriais";
  evento.waitUntil(
    self.registration.showNotification(titulo, {
      body: dado.texto || "",
      icon: "/icone-192.png",
      badge: "/icone-192.png",
      tag: dado.tag || undefined,
      renotify: !!dado.tag,
      data: { url: dado.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const url = (evento.notification.data && evento.notification.data.url) || "/";
  evento.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
      for (const j of janelas) {
        if ("focus" in j) {
          j.navigate(url);
          return j.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
