self.addEventListener('push',event=>{const message=event.data?.json()||{};event.waitUntil(self.registration.showNotification(message.title||'TAP update',{body:message.body||'Open your workspace.'}))});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(clients.openWindow('/app'))});
