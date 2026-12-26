// Service worker : fonctionnement hors ligne de l'interface + notifications de rappel.
const CACHE = 'foyer-v1';
// Chemins relatifs au dossier du site (fonctionne aussi dans un sous-dossier, ex. GitHub Pages).
const BASE = self.registration.scope;
const at = (p) => new URL(p, BASE).href;
const SHELL = [at('./'), at('./index.html'), at('./manifest.webmanifest'), at('./icons/icon-192.png')];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // Supabase : toujours le réseau

  if (req.mode === 'navigate') {
    // Page : réseau d'abord (pour avoir la dernière version), sinon la copie en cache.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(at('./index.html'), copy));
          return res;
        })
        .catch(() => caches.match(at('./index.html'))),
    );
    return;
  }

  // Fichiers JS/CSS/images (noms versionnés) : cache d'abord.
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Notre foyer', body: event.data && event.data.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Notre foyer', {
      body: data.body || '',
      icon: at('./icons/icon-192.png'),
      badge: at('./icons/icon-192.png'),
      tag: data.tag,
      data: { url: at(data.url || '?onglet=taches') },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || BASE;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ('focus' in w) {
          w.navigate(target).catch(() => {});
          return w.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
