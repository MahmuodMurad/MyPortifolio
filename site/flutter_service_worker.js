// The site used to be a Flutter Web app, which registered a service worker at this path
// and cached the old app. This replacement clears those caches, unregisters itself and
// reloads open tabs, so returning visitors get the new static site.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const tabs = await self.clients.matchAll({ type: "window" });
    tabs.forEach((tab) => tab.navigate(tab.url));
  })());
});
