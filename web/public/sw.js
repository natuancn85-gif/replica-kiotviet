// Giữ phần vỏ của app trên máy để mở được màn hình bán hàng khi mất mạng. Không giữ dữ liệu API ở đây.
const KHO = 'sq-vo';

async function napVo(html) {
  const kho = await caches.open(KHO);
  const chu = await html.clone().text();
  const ds = [...chu.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  for (const css of ds.filter((d) => d.endsWith('.css'))) {
    ds.push(...[...(await (await fetch(css)).text()).matchAll(/url\((\/assets\/[^)]+\.woff2)\)/g)].map((m) => m[1]));
  }
  const giu = new Set(ds.map((d) => new URL(d, location.origin).href));
  await Promise.all(ds.map(async (d) => (await kho.match(d)) || kho.add(d)));
  await kho.put('/', html);
  for (const k of await kho.keys()) if (new URL(k.url).pathname !== '/' && !giu.has(k.url)) await kho.delete(k);
}

self.addEventListener('install', (e) =>
  e.waitUntil(
    fetch('/', { cache: 'no-store' })
      .then((r) => (r.ok ? napVo(r) : Promise.reject(new Error('app đang tắt'))))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // Trang xem điểm của khách không phải vỏ của app: giữ nhầm nó thì lúc mất mạng quầy không bán được.
  if (u.pathname.startsWith('/diem/')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          // Cổng HTTPS trả lời thay lúc app đang tắt: coi như mất mạng, mở bản đã giữ trên máy.
          if (r.status >= 502 && r.status <= 504) throw new Error('app đang tắt');
          if (r.ok) e.waitUntil(napVo(r.clone()).catch(() => undefined));
          return r;
        })
        .catch(async () => (await caches.match('/')) ?? Response.error()),
    );
  } else if (u.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then((r) => r ?? fetch(e.request)));
  }
});
