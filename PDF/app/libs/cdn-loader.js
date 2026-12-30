/* ==========================================================================
   APP/LIBS/CDN-LOADER.JS — Bridge to Unified Core CDN Loader
   Delegates to window.CleverCore.cdn so PDF Studio shares the central loader.
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.libs = NS.libs || {};

    if (global.CleverCore && global.CleverCore.cdn) {
        NS.libs.cdn = global.CleverCore.cdn;
        return;
    }

    // Minimal fallback if opened standalone without core/
    const SOURCES = {
        pdfjs: [
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
            "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js"
        ],
        pdfWorker: [
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
            "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js"
        ],
        pdflib: [
            "https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js",
            "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"
        ],
        jszip: ["https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"],
        mammoth: ["https://unpkg.com/mammoth@1.6.0/mammoth.browser.min.js"],
        xlsx: ["https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js"],
        cropperJs: ["https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.1/cropper.min.js"],
        cropperCss: ["https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.1/cropper.min.css"]
    };

    function loadScript(url) {
        return new Promise((resolve, reject) => {
            const el = document.createElement("script");
            el.src = url;
            el.async = true;
            el.crossOrigin = "anonymous";
            el.onload = () => resolve(url);
            el.onerror = () => { el.remove(); reject(new Error("Failed: " + url)); };
            document.head.appendChild(el);
        });
    }

    function loadCss(url) {
        return new Promise((resolve, reject) => {
            if (document.querySelector('link[href="' + url + '"]')) return resolve(url);
            const el = document.createElement("link");
            el.rel = "stylesheet";
            el.href = url;
            el.crossOrigin = "anonymous";
            el.onload = () => resolve(url);
            el.onerror = () => { el.remove(); reject(new Error("Failed: " + url)); };
            document.head.appendChild(el);
        });
    }

    async function ensure(key, checkFn) {
        if (checkFn()) return true;
        for (const url of (SOURCES[key] || [])) {
            try {
                await loadScript(url);
                if (checkFn()) return true;
            } catch (_) {}
        }
        throw new Error("ไม่สามารถโหลดไลบรารี " + key + " ได้");
    }

    NS.libs.cdn = {
        SOURCES,
        ensurePdfJs: () => ensure("pdfjs", () => typeof global.pdfjsLib !== "undefined"),
        ensurePdfLib: () => ensure("pdflib", () => typeof global.PDFLib !== "undefined"),
        ensureJSZip: () => ensure("jszip", () => typeof global.JSZip !== "undefined"),
        ensureMammoth: () => ensure("mammoth", () => typeof global.mammoth !== "undefined"),
        ensureXlsx: () => ensure("xlsx", () => typeof global.XLSX !== "undefined"),
        ensureCropper: async () => {
            for (const url of SOURCES.cropperCss) {
                try { await loadCss(url); break; } catch (_) {}
            }
            return ensure("cropperJs", () => typeof global.Cropper !== "undefined");
        }
    };
})(window);
