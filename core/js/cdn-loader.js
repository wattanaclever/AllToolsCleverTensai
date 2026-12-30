/* ==========================================================================
   CLEVERTENSAI CORE — MULTI-CDN FALLBACK & ON-DEMAND LIBRARY LOADER
   Centralizes external client-side libraries (PDF.js, PDF-lib, JSZip,
   SheetJS/XLSX, Mammoth, Cropper.js) so every studio shares one loader.
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = (global.CleverCore = global.CleverCore || {});
    if (Core.cdn) return;

    const SOURCES = {
        pdfjs: [
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
            "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js",
            "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js"
        ],
        pdfWorker: [
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
            "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js",
            "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js"
        ],
        pdflib: [
            "https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js",
            "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js",
            "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"
        ],
        jszip: [
            "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
            "https://unpkg.com/jszip@3.10.1/dist/jszip.min.js",
            "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"
        ],
        mammoth: [
            "https://unpkg.com/mammoth@1.6.0/mammoth.browser.min.js",
            "https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js"
        ],
        xlsx: [
            "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
            "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
            "https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js"
        ],
        cropperJs: [
            "https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.1/cropper.min.js",
            "https://unpkg.com/cropperjs@1.6.1/dist/cropper.min.js"
        ],
        cropperCss: [
            "https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.1/cropper.min.css",
            "https://unpkg.com/cropperjs@1.6.1/dist/cropper.min.css"
        ],
        leafletJs: [
            "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js",
            "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
            "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"
        ],
        leafletCss: [
            "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css",
            "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
            "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css"
        ]
    };

    const inflight = new Map();

    function loadScript(url) {
        return new Promise((resolve, reject) => {
            const el = document.createElement("script");
            el.src = url;
            el.async = true;
            el.crossOrigin = "anonymous";
            el.onload = () => resolve(url);
            el.onerror = () => {
                el.remove();
                reject(new Error("Failed to load script: " + url));
            };
            document.head.appendChild(el);
        });
    }

    function loadStylesheet(url) {
        return new Promise((resolve, reject) => {
            if (document.querySelector('link[href="' + url + '"]')) {
                resolve(url);
                return;
            }
            const el = document.createElement("link");
            el.rel = "stylesheet";
            el.href = url;
            el.crossOrigin = "anonymous";
            el.onload = () => resolve(url);
            el.onerror = () => {
                el.remove();
                reject(new Error("Failed to load stylesheet: " + url));
            };
            document.head.appendChild(el);
        });
    }

    async function loadSequential(urls, checkFn, isCss) {
        if (checkFn && checkFn()) return true;
        for (let i = 0; i < urls.length; i++) {
            const url = urls[i];
            try {
                if (isCss) {
                    await loadStylesheet(url);
                    return true;
                }
                await loadScript(url);
                if (!checkFn || checkFn()) return true;
            } catch (_) {
                // Try next mirror
            }
        }
        return checkFn ? checkFn() : false;
    }

    function ensureLibrary(key, checkFn) {
        if (checkFn()) return Promise.resolve(true);
        if (inflight.has(key)) return inflight.get(key);

        const promise = loadSequential(SOURCES[key], checkFn, false)
            .then((ok) => {
                inflight.delete(key);
                if (!ok) {
                    throw new Error("ไม่สามารถโหลดไลบรารี " + key + " ได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต");
                }
                return true;
            })
            .catch((err) => {
                inflight.delete(key);
                throw err;
            });

        inflight.set(key, promise);
        return promise;
    }

    Core.cdn = {
        SOURCES,
        ensureLibrary,
        loadScript,
        loadStylesheet,
        ensurePdfJs: () => ensureLibrary("pdfjs", () => typeof global.pdfjsLib !== "undefined"),
        ensurePdfLib: () => ensureLibrary("pdflib", () => typeof global.PDFLib !== "undefined"),
        ensureJSZip: () => ensureLibrary("jszip", () => typeof global.JSZip !== "undefined"),
        ensureMammoth: () => ensureLibrary("mammoth", () => typeof global.mammoth !== "undefined"),
        ensureXlsx: () => ensureLibrary("xlsx", () => typeof global.XLSX !== "undefined"),
        ensureCropper: async () => {
            await loadSequential(SOURCES.cropperCss, null, true);
            return ensureLibrary("cropperJs", () => typeof global.Cropper !== "undefined");
        },
        ensureLeaflet: async () => {
            await loadSequential(SOURCES.leafletCss, null, true);
            return ensureLibrary("leafletJs", () => typeof global.L !== "undefined");
        }
    };
})(window);
