self.addEventListener('push', event => {
  let data
  try {
    data = event.data?.json()
  } catch {
    data = null
  }

  const body = typeof data?.body === 'string' ? data.body.slice(0, 180) : 'You have a LifeFlow reminder.'
  event.waitUntil(self.registration.showNotification('LifeFlow', {
    body,
    tag: data?.notification ? String(data.notification) : 'lifeflow-reminder',
    icon: '/lifeflow.svg'
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/notifications'))
})
const shell = self.LIFEFLOW_SHELL
if (shell) {
  const prefix = 'lifeflow-shell-'
  const cacheName = prefix + shell.version
  const assets = new Set(shell.assets)

  self.addEventListener('install', event => {
    event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell.assets)))
  })
  self.addEventListener('activate', event => {
    event.waitUntil(caches.keys().then(keys => Promise.all(keys
      .filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)))))
  })
  self.addEventListener('fetch', event => {
    const url = new URL(event.request.url)
    if (event.request.method !== 'GET' || url.origin !== self.location.origin ||
        /^\/(api|health)(\/|$)/.test(url.pathname)) return
    if (event.request.mode === 'navigate') {
      event.respondWith(fetch(event.request).catch(async () =>
        await (await caches.open(cacheName)).match('/index.html', { ignoreVary: true }) ?? Response.error()))
    } else if (assets.has(url.pathname) && !url.search) {
      event.respondWith(caches.open(cacheName).then(async cache =>
        await cache.match(url.pathname, { ignoreVary: true }) ?? fetch(event.request)))
    }
  })
}
