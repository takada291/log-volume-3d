// 丸太材積（log-volume-3d）専用 Service Worker（実質PWA・完全オフライン対応）
const CACHE_NAME = 'log-volume-3d-v0.2-proto';
const MODEL_CACHE_NAME = 'log-volume-3d-yolox-v47';
const WASM_CACHE_NAME = 'log-volume-3d-ort-webgpu-v1.31.1-asyncify';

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
                    // 同一ドメイン上の他アプリ（AI検知・層積検尺・丸太本数等）のキャッシュを保護
                    .filter((key) =>
                        key !== CACHE_NAME &&
                        key !== MODEL_CACHE_NAME &&
                        key !== WASM_CACHE_NAME &&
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
    if (url.origin !== self.location.origin) return;

    // 分割大容量ファイルはHTML側の専用キャッシュ制御へ任せる
    if (
        url.pathname.includes('yolox_s_log.onnx.part') ||
        url.pathname.includes('ort-wasm-simd-threaded.asyncify.wasm.part')
    ) {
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
