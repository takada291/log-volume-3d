// 丸太材積（log-volume-3d）専用 Service Worker（実質PWA・完全オフライン対応＋OSM林道タイル対応）
const CACHE_NAME = 'log-volume-3d-v0.6.4-rindo-label';
const MODEL_CACHE_NAME = 'log-volume-3d-yolox-v47';
const WASM_CACHE_NAME = 'log-volume-3d-ort-webgpu-v1.31.1-asyncify';
const RINDO_CACHE_NAME = 'log-volume-3d-rindo-cache';

const PRECACHE_URLS = [
    './',
    './index.html',
    './manifest.json',
    './icon-192.png',
    './icon-512.png',
    './ort-webgpu/ort.webgpu.min.js',
    './ort-webgpu/ort-wasm-simd-threaded.asyncify.mjs'
];

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return Promise.allSettled(
                PRECACHE_URLS.map((url) => cache.add(url))
            );
        })
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys
                    .filter((key) =>
                        key !== CACHE_NAME &&
                        key !== MODEL_CACHE_NAME &&
                        key !== WASM_CACHE_NAME &&
                        key !== RINDO_CACHE_NAME &&
                        key.startsWith('log-volume-3d-')
                    )
                    .map((key) => caches.delete(key))
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);
    // 地理院タイルやGA4など外部ドメインはスルー（オフライン時でも本体に影響させない）
    if (url.origin !== self.location.origin) return;

    if (
        url.pathname.includes('yolox_s_log.onnx.part') ||
        url.pathname.includes('ort-wasm-simd-threaded.asyncify.wasm.part')
    ) {
        return;
    }

    // 同一ドメインのOSM林道データ（/rindo-data/）はネット優先・オフライン時キャッシュ再利用
    if (url.pathname.startsWith('/rindo-data/')) {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(RINDO_CACHE_NAME).then((cache) => cache.put(event.request, copy));
                    }
                    return response;
                })
                .catch(() => caches.match(event.request, { ignoreSearch: true }))
        );
        return;
    }

    if (event.request.mode === 'navigate') {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
                    }
                    return response;
                })
                .catch(() => caches.match('./index.html', { ignoreSearch: true }))
        );
        return;
    }

    event.respondWith(
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            return fetch(event.request).then((response) => {
                if (response && response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                }
                return response;
            });
        })
    );
});
