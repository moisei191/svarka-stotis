const CACHE = 'stotis-v42';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(async () => {
        // Новая версия приложения активирована — принудительно обновляем
        // открытые вкладки, чтобы они не остались на старом коде из кэша.
        try {
          const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
          for (const c of list) { try { await c.navigate(c.url); } catch (err) {} }
        } catch (err) {}
      })
  );
});

// Сеть в приоритете: всегда подтягиваем свежий код, кэш — только как офлайн-запас
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  // API и чужие домены не кэшируем
  if (url.pathname.includes('/api/')) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
  );
});
