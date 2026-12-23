/* 离线缓存：页面本身存在设备上，没网也能打开；有网时后台取新版本。
   只缓存本站的文件，从不经手 GitHub API 的请求（那里有访问密钥和你的数据）。 */
const VERSION = '6378a81df7';
const CACHE = 'plan2027-' + VERSION;
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'assets/wordmark-niandu-geo.png', 'assets/wordmark-jingjin-song.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
const tidy = () => caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('plan2027-') && k !== CACHE).map(k => caches.delete(k))));
const kept = req => caches.open(CACHE).then(c => c.match(req));                  // 只用这一版存下的文件，不和旧版混用
self.addEventListener('activate', e => e.waitUntil(tidy().then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'version' && e.ports[0]) e.ports[0].postMessage(VERSION); });
const ROOT = new URL('./', self.location).pathname;
const remember = (req, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
const good = res => { if (!res.ok || res.redirected) throw res; return res; };   // 网站临时出错或被转到别处时，宁可用存下的页面
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    if (url.pathname !== ROOT && url.pathname !== ROOT + 'index.html') return;   // 单独打开别的文件，不当成页面存
    // 先等网络 3 秒；慢或断网就用存下的页面，网络回来后后台更新
    const net = fetch(req.url, {cache: 'no-cache'}).then(good).then(res => remember('./', res));   // 总向网站确认是不是最新，不用浏览器自己留的旧页面
    e.respondWith(Promise.race([net, new Promise((_, no) => setTimeout(no, 3000))])
      .catch(() => kept('./').then(hit => hit || net.catch(x => x instanceof Response ? x : Promise.reject(x)))));
    e.waitUntil(net.catch(() => {}).then(tidy));                                   // 旧版收尾时可能又写回一份旧缓存，顺手清掉
    return;
  }
  e.respondWith(kept(req).then(hit => {
    const net = fetch(req).then(res => remember(req, res));
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
