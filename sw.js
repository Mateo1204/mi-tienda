const CACHE = 'mitienda-v9', DATA = 'mitienda-data';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE && x !== DATA).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.endsWith('__notif.json')) return;
  if (u.origin !== location.origin && u.hostname !== 'www.gstatic.com') return;   // la nube (Firebase) va directo
  e.respondWith(fetch(e.request, u.origin === location.origin ? { cache: 'no-cache' } : {}).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./'))); });

/* Avisos con la app cerrada (Chrome Android con la app instalada) */
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const diff = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
const money = n => '$' + Math.round(n).toLocaleString('es-CO');
async function bgNotify() {
  const url = new URL('./__notif.json', self.registration.scope).href;
  const c = await caches.open(DATA), r = await c.match(url); if (!r) return;
  const d = await r.json(), N = d.N || {}, t = dstr(new Date());
  if (!N.on || d.last === t) return;
  const open = await self.clients.matchAll({ type: 'window' }); if (open.length) return;
  const lines = [], inst = d.inst || [];
  if (N.vencidas) { const v = {}; inst.filter(q => q.due < t).forEach(q => { v[q.n] = (v[q.n] || 0) + q.amt; }); const k = Object.keys(v);
    if (k.length) lines.push(`⚠️ ${k.length} ${k.length === 1 ? 'cliente tiene' : 'clientes tienen'} cuotas vencidas: ${k.slice(0, 3).map(n => n + ' ' + money(v[n])).join(', ')}`); }
  if (N.pronto) { const p = inst.filter(q => q.due >= t && diff(t, q.due) <= (N.dias || 3)).sort((a, b) => a.due < b.due ? -1 : 1);
    if (p.length) lines.push(`📅 ${p.length} ${p.length === 1 ? 'cuota vence' : 'cuotas vencen'} pronto: ${p.slice(0, 3).map(q => { const x = diff(t, q.due); return q.n + (x === 0 ? ' hoy' : x === 1 ? ' mañana' : ` en ${x} días`); }).join(', ')}`); }
  if (N.stock && (d.low || []).length) lines.push(`📦 Poco inventario: ${d.low.slice(0, 3).join(', ')}${d.low.length > 3 ? ` y ${d.low.length - 3} más` : ''}`);
  if (!lines.length) return;
  await self.registration.showNotification(`🔔 ${d.shop || 'Mi Tienda'}`, { body: lines.join('\n'), icon: 'icon-192.png', badge: 'icon-192.png', tag: 'mitienda' });
  d.last = t; await c.put(url, new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json' } }));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'cobros') e.waitUntil(bgNotify().catch(() => {})); });
