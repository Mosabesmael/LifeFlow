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
