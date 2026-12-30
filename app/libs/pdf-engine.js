/* ==========================================================================
   APP/LIBS/PDF-ENGINE.JS — Unified PDF.js & pdf-lib Engine
   Handles safe worker init (works on both HTTP and file://), encryption
   validation, HiDPI canvas rendering with race cancellation, demo/blank
   PDF synthesis, and proper memory cleanup.
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.libs = NS.libs || {};

    let workerConfigured = false;
    let forceDisableWorker = false;
    const activeRenderTasks = new WeakMap();

    async function configurePdfWorker() {
        if (workerConfigured) return;
        const pdfjsLib = global.pdfjsLib;
        if (!pdfjsLib || !pdfjsLib.GlobalWorkerOptions) return;

        // Under file:// or opaque sandboxed origin, web workers from CDN often hit CORS/SecurityError.
        const isLocalFile = global.location && global.location.protocol === "file:";
        const isOpaqueOrigin = global.origin === "null" || global.self !== global.top;

        if (isLocalFile || isOpaqueOrigin) {
            forceDisableWorker = true;
            workerConfigured = true;
            return;
        }

        const workerUrls = (NS.libs.cdn && NS.libs.cdn.SOURCES && NS.libs.cdn.SOURCES.pdfWorker) || [];
        for (const url of workerUrls) {
            try {
                const res = await fetch(url, { mode: "cors" });
                if (!res.ok) continue;
                const code = await res.text();
                const blob = new Blob([code], { type: "application/javascript" });
                pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
                workerConfigured = true;
                return;
            } catch (_) {
                // Fall through to next mirror or disableWorker
            }
        }

        if (workerUrls[0]) {
            pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrls[0];
        } else {
            forceDisableWorker = true;
        }
        workerConfigured = true;
    }

    async function ensureCoreReady() {
        await Promise.all([
            NS.libs.cdn.ensurePdfJs(),
            NS.libs.cdn.ensurePdfLib()
        ]);
        await configurePdfWorker();
    }

    async function getPdfJsDocument(bytes) {
        await ensureCoreReady();
        const pdfjsLib = global.pdfjsLib;

        try {
            const task = pdfjsLib.getDocument({
                data: bytes.slice(0),
                disableWorker: forceDisableWorker
            });
            return await task.promise;
        } catch (err) {
            // Retry once with worker disabled if worker bootstrap failed
            if (!forceDisableWorker) {
                forceDisableWorker = true;
                const retryTask = pdfjsLib.getDocument({
                    data: bytes.slice(0),
                    disableWorker: true
                });
                return await retryTask.promise;
            }
            throw err;
        }
    }

    async function openPdfBytes(rawBytes, fileName) {
        await ensureCoreReady();
        const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);

        // Quick PDF header check
        const header = String.fromCharCode(bytes[0] || 0, bytes[1] || 0, bytes[2] || 0, bytes[3] || 0);
        if (header !== "%PDF") {
            throw new Error("ไฟล์ที่เลือกไม่ใช่เอกสาร PDF ที่ถูกต้อง");
        }

        // Check encryption via pdf-lib (allow owner-password read-only fallback with notice)
        let isEncrypted = false;
        try {
            await global.PDFLib.PDFDocument.load(bytes.slice(0), { ignoreEncryption: false });
        } catch (err) {
            const msg = String(err && err.message || "");
            if (/encrypt/i.test(msg)) {
                isEncrypted = true;
            } else {
                throw new Error("ไม่สามารถอ่านโครงสร้าง PDF ได้: " + msg);
            }
        }

        let pdfjsDoc;
        try {
            pdfjsDoc = await getPdfJsDocument(bytes);
        } catch (err) {
            if (err && (err.name === "PasswordException" || /password/i.test(String(err.message)))) {
                throw new Error("ไฟล์ PDF นี้ติดรหัสผ่านเปิดอ่าน (Password Protected)");
            }
            throw err;
        }

        const pageCount = pdfjsDoc.numPages;
        const pageSizes = [];
        for (let p = 1; p <= pageCount; p++) {
            const page = await pdfjsDoc.getPage(p);
            const vp = page.getViewport({ scale: 1 });
            pageSizes.push({
                width: vp.width,
                height: vp.height,
                rotation: page.rotate || 0
            });
        }

        return {
            fileName: fileName || "Untitled.pdf",
            fileSize: bytes.byteLength,
            bytes,
            pdfjsDoc,
            pageCount,
            pageSizes,
            isEncrypted
        };
    }

    function destroyPdfDoc(pdfjsDoc) {
        if (!pdfjsDoc) return;
        try {
            if (typeof pdfjsDoc.destroy === "function") {
                const res = pdfjsDoc.destroy();
                if (res && typeof res.catch === "function") res.catch(() => {});
            }
        } catch (_) {
            // Safe ignore
        }
    }

    async function renderPageToCanvas(pdfjsDoc, pageNumber, canvas, scale, maxDpr) {
        if (!pdfjsDoc || !canvas) return;

        // Cancel any in-flight render on the same canvas to avoid race overwrites
        const prevTask = activeRenderTasks.get(canvas);
        if (prevTask && typeof prevTask.cancel === "function") {
            try { prevTask.cancel(); } catch (_) {}
        }

        const page = await pdfjsDoc.getPage(pageNumber);
        const dpr = Math.min(global.devicePixelRatio || 1, maxDpr || 2);
        const cssViewport = page.getViewport({ scale });
        const renderViewport = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));
        canvas.style.width = Math.floor(cssViewport.width) + "px";
        canvas.style.height = Math.floor(cssViewport.height) + "px";

        const ctx = canvas.getContext("2d", { alpha: false });
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const renderTask = page.render({
            canvasContext: ctx,
            viewport: renderViewport
        });
        activeRenderTasks.set(canvas, renderTask);

        try {
            await renderTask.promise;
        } catch (err) {
            if (err && err.name === "RenderingCancelledException") return;
            throw err;
        } finally {
            if (activeRenderTasks.get(canvas) === renderTask) {
                activeRenderTasks.delete(canvas);
            }
        }
    }

    async function createBlankA4PdfBytes() {
        await ensureCoreReady();
        const { PDFDocument } = global.PDFLib;
        const doc = await PDFDocument.create();
        doc.addPage([595.28, 841.89]); // Standard A4 portrait
        return await doc.save();
    }

    async function createDemoPdfBytes() {
        await ensureCoreReady();
        const { PDFDocument, StandardFonts, rgb } = global.PDFLib;
        const doc = await PDFDocument.create();
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const fontReg = await doc.embedFont(StandardFonts.Helvetica);

        const pagesMeta = [
            {
                title: "CLEVERTENSAI PDF STUDIO",
                subtitle: "Unified Single-Screen Document Workspace — Page 1",
                accent: rgb(0.88, 0.11, 0.28),
                bullets: [
                    "100% Client-Side Processing — Files stay securely in your browser.",
                    "6 Integrated Studios: Edit, Merge, Split, Crop, Compress & Convert.",
                    "Smooth Zoom (Ctrl + Wheel), Drag-to-Pan & Instant Page Thumbnails.",
                    "Switch tools anytime without losing your open document state."
                ]
            },
            {
                title: "DOCUMENT ARCHITECTURE & OVERVIEW",
                subtitle: "Centralized State & Modular Engine — Page 2",
                accent: rgb(0.39, 0.40, 0.95),
                bullets: [
                    "app/css/   -> Minimal Luxury Light & Soft Charcoal Dark tokens.",
                    "app/libs/  -> Resilient PDF.js + pdf-lib engine with auto cleanup.",
                    "app/js/state.js -> Reactive central store shared across all 6 tools.",
                    "app/js/tools/   -> Isolated tool inspectors ready for Phase 2 logic."
                ]
            },
            {
                title: "PRINT & EXPORT READY",
                subtitle: "High-DPI Canvas Preview & Direct WYSIWYG Print — Page 3",
                accent: rgb(0.05, 0.58, 0.53),
                bullets: [
                    "Use the left Pages sidebar to jump directly to any page.",
                    "Use the floating bottom capsule to zoom or fit page width.",
                    "Try switching between Edit, Merge, Split, Crop, Compress & Convert.",
                    "Press Ctrl+K to open the Quick Tool Switcher anytime."
                ]
            }
        ];

        pagesMeta.forEach((info, idx) => {
            const page = doc.addPage([595.28, 841.89]);
            const { width, height } = page.getSize();

            // Top accent band
            page.drawRectangle({
                x: 0,
                y: height - 110,
                width,
                height: 110,
                color: rgb(0.08, 0.10, 0.15)
            });
            page.drawRectangle({
                x: 0,
                y: height - 114,
                width,
                height: 4,
                color: info.accent
            });

            page.drawText(info.title, {
                x: 48,
                y: height - 56,
                size: 20,
                font: fontBold,
                color: rgb(1, 1, 1)
            });

            page.drawText(info.subtitle, {
                x: 48,
                y: height - 82,
                size: 11,
                font: fontReg,
                color: rgb(0.75, 0.78, 0.85)
            });

            // Body card
            page.drawRectangle({
                x: 48,
                y: height - 430,
                width: width - 96,
                height: 270,
                color: rgb(0.98, 0.98, 0.99),
                borderColor: rgb(0.88, 0.90, 0.94),
                borderWidth: 1
            });

            page.drawText("WORKSPACE HIGHLIGHTS", {
                x: 68,
                y: height - 196,
                size: 11,
                font: fontBold,
                color: info.accent
            });

            info.bullets.forEach((line, bIdx) => {
                const yPos = height - 236 - bIdx * 42;
                page.drawCircle({
                    x: 74,
                    y: yPos + 4,
                    size: 3.5,
                    color: info.accent
                });
                page.drawText(line, {
                    x: 88,
                    y: yPos,
                    size: 11.5,
                    font: fontReg,
                    color: rgb(0.15, 0.19, 0.27)
                });
            });

            // Visual layout mock blocks
            for (let col = 0; col < 3; col++) {
                page.drawRectangle({
                    x: 48 + col * 172,
                    y: 160,
                    width: 156,
                    height: 180,
                    color: rgb(0.96, 0.97, 0.99),
                    borderColor: rgb(0.88, 0.90, 0.94),
                    borderWidth: 1
                });
                page.drawRectangle({
                    x: 62 + col * 172,
                    y: 300,
                    width: 72,
                    height: 10,
                    color: info.accent
                });
                page.drawRectangle({
                    x: 62 + col * 172,
                    y: 276,
                    width: 124,
                    height: 7,
                    color: rgb(0.82, 0.85, 0.90)
                });
                page.drawRectangle({
                    x: 62 + col * 172,
                    y: 258,
                    width: 104,
                    height: 7,
                    color: rgb(0.86, 0.88, 0.92)
                });
            }

            // Footer
            page.drawLine({
                start: { x: 48, y: 68 },
                end: { x: width - 48, y: 68 },
                thickness: 0.8,
                color: rgb(0.86, 0.88, 0.92)
            });
            page.drawText("CLEVERTENSAI PDF Studio — Demo Document", {
                x: 48,
                y: 48,
                size: 9.5,
                font: fontReg,
                color: rgb(0.45, 0.50, 0.58)
            });
            page.drawText("Page " + (idx + 1) + " / " + pagesMeta.length, {
                x: width - 108,
                y: 48,
                size: 9.5,
                font: fontBold,
                color: rgb(0.30, 0.35, 0.44)
            });
        });

        return await doc.save();
    }

    function downloadBytes(bytes, filename, mimeType) {
        const blob = new Blob([bytes], { type: mimeType || "application/pdf" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename || "document.pdf";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function formatFileSize(bytes) {
        if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
        return (bytes / (1024 * 1024)).toFixed(2) + " MB";
    }

    function ptToMm(pt) {
        return Math.round((pt * 25.4) / 72);
    }

    function escapeHtml(str) {
        return String(str == null ? "" : str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function normalizeAngle(deg) {
        return ((Math.round(Number(deg) || 0) % 360) + 360) % 360;
    }

    function sanitizeFilename(name, fallback) {
        const cleaned = String(name || "")
            .replace(/[\\/:*?"<>|]+/g, "_")
            .replace(/\s+/g, " ")
            .trim();
        return cleaned || fallback || "document";
    }

    /**
     * Parses page range text like "1, 3-5, 8" into sorted unique 1-based page numbers.
     */
    function parsePageRange(text, maxPage) {
        const max = Math.max(0, Math.floor(Number(maxPage) || 0));
        if (!max || !text) return [];
        const result = new Set();
        const parts = String(text).split(/[,;\s]+/).filter(Boolean);

        for (const raw of parts) {
            const match = raw.match(/^(\d+)(?:-(\d+))?$/);
            if (!match) continue;
            let start = Number(match[1]);
            let end = match[2] ? Number(match[2]) : start;
            if (start > end) {
                const tmp = start;
                start = end;
                end = tmp;
            }
            start = Math.max(1, Math.min(max, start));
            end = Math.max(1, Math.min(max, end));
            for (let p = start; p <= end; p++) {
                result.add(p);
            }
        }
        return Array.from(result).sort((a, b) => a - b);
    }

    /**
     * Formats an array of 1-based page numbers into compact notation like "1, 3-5, 8".
     */
    function formatPageRange(pages) {
        if (!pages || !pages.length) return "";
        const sorted = Array.from(new Set(pages.map(Number).filter((n) => Number.isFinite(n) && n >= 1))).sort((a, b) => a - b);
        if (!sorted.length) return "";
        const ranges = [];
        let start = sorted[0];
        let prev = sorted[0];
        for (let i = 1; i < sorted.length; i++) {
            const cur = sorted[i];
            if (cur === prev + 1) {
                prev = cur;
            } else {
                ranges.push(start === prev ? String(start) : `${start}-${prev}`);
                start = cur;
                prev = cur;
            }
        }
        ranges.push(start === prev ? String(start) : `${start}-${prev}`);
        return ranges.join(", ");
    }

    /**
     * Converts any browser-supported image File (PNG/JPG/WebP) into embed-ready PNG or JPG bytes + preview dataUrl.
     */
    function loadImageFileForPdf(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
            reader.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error("รูปแบบรูปภาพไม่รองรับ: " + file.name));
                img.onload = async () => {
                    const width = img.naturalWidth || 595;
                    const height = img.naturalHeight || 842;
                    const isJpg = /image\/jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name);
                    const isPng = /image\/png/i.test(file.type) || /\.png$/i.test(file.name);

                    if (isJpg || isPng) {
                        const buf = await file.arrayBuffer();
                        resolve({
                            kind: isJpg ? "jpg" : "png",
                            bytes: new Uint8Array(buf),
                            dataUrl: reader.result,
                            width,
                            height
                        });
                        return;
                    }

                    // Convert WebP / GIF / BMP etc. to PNG via offscreen canvas
                    const canvas = document.createElement("canvas");
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext("2d");
                    ctx.drawImage(img, 0, 0);
                    const dataUrl = canvas.toDataURL("image/png");
                    const res = await fetch(dataUrl);
                    const buf = await res.arrayBuffer();
                    resolve({
                        kind: "png",
                        bytes: new Uint8Array(buf),
                        dataUrl,
                        width,
                        height
                    });
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    const A4_W = 595.28;
    const A4_H = 841.89;

    function getRotatedBaseSize(pageItem) {
        const w = (pageItem && pageItem.width) || A4_W;
        const h = (pageItem && pageItem.height) || A4_H;
        const rot = normalizeAngle(pageItem && pageItem.rotation);
        const swapped = rot === 90 || rot === 270;
        return {
            width: swapped ? h : w,
            height: swapped ? w : h,
            rotation: rot
        };
    }

    function getEffectivePageSize(pageItem) {
        const base = getRotatedBaseSize(pageItem);
        const crop = pageItem && pageItem.crop;
        if (crop && crop.w > 0 && crop.h > 0) {
            return {
                width: Math.max(18, base.width * crop.w),
                height: Math.max(18, base.height * crop.h),
                rotation: base.rotation,
                isCropped: true
            };
        }
        return {
            width: base.width,
            height: base.height,
            rotation: base.rotation,
            isCropped: false
        };
    }

    /**
     * Transforms a normalized visual crop rect {x,y,w,h} when the page rotates by deltaDeg (90, 180, 270).
     */
    function transformNormalizedRect(rect, deltaDeg) {
        if (!rect) return null;
        const d = normalizeAngle(deltaDeg);
        const { x, y, w, h } = rect;
        if (d === 90) {
            return { x: 1 - (y + h), y: x, w: h, h: w };
        }
        if (d === 180) {
            return { x: 1 - (x + w), y: 1 - (y + h), w, h };
        }
        if (d === 270) {
            return { x: y, y: 1 - (x + w), w: h, h: w };
        }
        return { x, y, w, h };
    }

    /**
     * Maps a visual top-left normalized crop rect {x,y,w,h} on a page with totalRotation
     * back to PDF raw bottom-left coordinates inside baseBox {x, y, width, height}.
     * Uses actual CropBox (fixes OLD/CropPDF MediaBox misalignment on pre-cropped PDFs!).
     */
    function mapVisualCropToRawPdfBox(crop, baseBox, totalRotation) {
        const rot = normalizeAngle(totalRotation);
        const bx = baseBox.x || 0;
        const by = baseBox.y || 0;
        const bw = baseBox.width;
        const bh = baseBox.height;

        // Convert visual normalized top-left (vx, vy, vw, vh) into raw top-left normalized (rx, ry, rw, rh)
        let rx, ry, rw, rh;
        if (rot === 0) {
            rx = crop.x;
            ry = crop.y;
            rw = crop.w;
            rh = crop.h;
        } else if (rot === 90) {
            rx = crop.y;
            ry = 1 - (crop.x + crop.w);
            rw = crop.h;
            rh = crop.w;
        } else if (rot === 180) {
            rx = 1 - (crop.x + crop.w);
            ry = 1 - (crop.y + crop.h);
            rw = crop.w;
            rh = crop.h;
        } else {
            // 270
            rx = 1 - (crop.y + crop.h);
            ry = crop.x;
            rw = crop.h;
            rh = crop.w;
        }

        // Convert raw top-left normalized to PDF bottom-left coordinates
        const rawX = bx + rx * bw;
        const rawW = rw * bw;
        const rawH = rh * bh;
        const rawY = by + (1 - (ry + rh)) * bh;
        return { x: rawX, y: rawY, width: rawW, height: rawH };
    }

    /**
     * Renders any unified PageItem ('pdf' | 'image' | 'blank') with user rotation, crop,
     * and (unless skipEditLayers is set) Edit annotations & ink strokes onto a <canvas>.
     */
    async function renderUnifiedPageToCanvas(pageItem, sources, canvas, scale, maxDpr, options) {
        if (!pageItem || !canvas) return;
        const skipEdit = Boolean(options && options.skipEditLayers);

        const prevTask = activeRenderTasks.get(canvas);
        if (prevTask && typeof prevTask.cancel === "function") {
            try { prevTask.cancel(); } catch (_) {}
        }

        const base = getRotatedBaseSize(pageItem);
        const crop = pageItem.crop || { x: 0, y: 0, w: 1, h: 1 };
        const eff = getEffectivePageSize(pageItem);
        const dpr = Math.min(global.devicePixelRatio || 1, maxDpr || 2);
        const cssW = Math.max(1, Math.floor(eff.width * scale));
        const cssH = Math.max(1, Math.floor(eff.height * scale));
        const pxW = Math.max(1, Math.floor(eff.width * scale * dpr));
        const pxH = Math.max(1, Math.floor(eff.height * scale * dpr));

        canvas.width = pxW;
        canvas.height = pxH;
        canvas.style.width = cssW + "px";
        canvas.style.height = cssH + "px";

        const ctx = canvas.getContext("2d", { alpha: false });
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, pxW, pxH);

        const drawOverlayIfPresent = async (targetCtx, cw, ch) => {
            const er = NS.libs.editRenderer;
            if (skipEdit || !er || !er.hasEditLayers(pageItem)) return;
            await er.ensureImagesDecoded(pageItem);
            const effScale = cw / Math.max(1, eff.width);
            er.drawEditLayersOnCanvas(targetCtx, pageItem, cw, ch, effScale);
        };

        if (pageItem.kind === "blank") {
            await drawOverlayIfPresent(ctx, pxW, pxH);
            return;
        }

        const src = pageItem.sourceId && sources ? sources[pageItem.sourceId] : null;
        if (!src) {
            await drawOverlayIfPresent(ctx, pxW, pxH);
            return;
        }

        if (pageItem.kind === "image") {
            await new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    const fullW = Math.max(1, Math.floor(base.width * scale * dpr));
                    const fullH = Math.max(1, Math.floor(base.height * scale * dpr));
                    const off = document.createElement("canvas");
                    off.width = fullW;
                    off.height = fullH;
                    const octx = off.getContext("2d", { alpha: false });
                    octx.fillStyle = "#FFFFFF";
                    octx.fillRect(0, 0, fullW, fullH);
                    octx.save();
                    octx.translate(fullW / 2, fullH / 2);
                    octx.rotate((base.rotation * Math.PI) / 180);
                    const drawW = base.rotation === 90 || base.rotation === 270 ? fullH : fullW;
                    const drawH = base.rotation === 90 || base.rotation === 270 ? fullW : fullH;
                    const fit = Math.min(drawW / (img.naturalWidth || 1), drawH / (img.naturalHeight || 1));
                    const w = (img.naturalWidth || 1) * fit;
                    const h = (img.naturalHeight || 1) * fit;
                    octx.drawImage(img, -w / 2, -h / 2, w, h);
                    octx.restore();

                    ctx.drawImage(
                        off,
                        crop.x * fullW,
                        crop.y * fullH,
                        crop.w * fullW,
                        crop.h * fullH,
                        0,
                        0,
                        pxW,
                        pxH
                    );
                    resolve();
                };
                img.onerror = () => resolve();
                img.src = src.dataUrl || "";
            });
            await drawOverlayIfPresent(ctx, pxW, pxH);
            return;
        }

        // PDF page with combined base + user rotation + crop transform offset
        if (!src.pdfjsDoc) return;
        const page = await src.pdfjsDoc.getPage(pageItem.sourcePageIndex || 1);
        const totalRot = normalizeAngle((page.rotate || 0) + base.rotation);
        const fullViewport = page.getViewport({ scale: scale * dpr, rotation: totalRot });

        const offsetX = Math.round(crop.x * fullViewport.width);
        const offsetY = Math.round(crop.y * fullViewport.height);
        const cropPxW = Math.max(1, Math.round(crop.w * fullViewport.width));
        const cropPxH = Math.max(1, Math.round(crop.h * fullViewport.height));

        canvas.width = cropPxW;
        canvas.height = cropPxH;
        const renderCtx = canvas.getContext("2d", { alpha: false });
        renderCtx.fillStyle = "#FFFFFF";
        renderCtx.fillRect(0, 0, cropPxW, cropPxH);

        const renderParams = {
            canvasContext: renderCtx,
            viewport: fullViewport
        };
        if (offsetX !== 0 || offsetY !== 0) {
            renderParams.transform = [1, 0, 0, 1, -offsetX, -offsetY];
        }

        const renderTask = page.render(renderParams);
        activeRenderTasks.set(canvas, renderTask);

        try {
            await renderTask.promise;
            await drawOverlayIfPresent(renderCtx, cropPxW, cropPxH);
        } catch (err) {
            if (err && err.name === "RenderingCancelledException") return;
            throw err;
        } finally {
            if (activeRenderTasks.get(canvas) === renderTask) {
                activeRenderTasks.delete(canvas);
            }
        }
    }

    function drawRotationAwarePageNumber(page, text, font, pos, PDFLib) {
        const { width, height } = page.getSize();
        const rot = normalizeAngle(page.getRotation().angle || 0);
        const fontSize = 10;
        const textWidth = font.widthOfTextAtSize(text, fontSize);
        const marginX = 26;
        const marginY = 20;
        const isCenter = pos === "bottom-center";

        let x = 0;
        let y = 0;

        if (rot === 0) {
            x = isCenter ? (width - textWidth) / 2 : (width - marginX - textWidth);
            y = marginY;
        } else if (rot === 90) {
            x = width - marginY;
            y = isCenter ? (height - textWidth) / 2 : (height - marginX - textWidth);
        } else if (rot === 180) {
            x = isCenter ? (width + textWidth) / 2 : (marginX + textWidth);
            y = height - marginY;
        } else {
            x = marginY;
            y = isCenter ? (height + textWidth) / 2 : (marginX + textWidth);
        }

        page.drawText(text, {
            x,
            y,
            size: fontSize,
            font,
            color: PDFLib.rgb(0.32, 0.36, 0.44),
            rotate: PDFLib.degrees(rot)
        });
    }

    async function overlayEditPngOntoPdfPage(outDoc, pdfPage, pageItem, PDFLib) {
        const er = NS.libs.editRenderer;
        if (!er || !er.hasEditLayers(pageItem)) return;

        await er.ensureImagesDecoded(pageItem);
        const eff = getEffectivePageSize(pageItem);
        const exportScale = 2.6;
        const ovCanvas = document.createElement("canvas");
        ovCanvas.width = Math.max(1, Math.round(eff.width * exportScale));
        ovCanvas.height = Math.max(1, Math.round(eff.height * exportScale));
        const octx = ovCanvas.getContext("2d");
        er.drawEditLayersOnCanvas(octx, pageItem, ovCanvas.width, ovCanvas.height, exportScale);

        const dataUrl = ovCanvas.toDataURL("image/png");
        const b64 = dataUrl.split(",")[1] || "";
        const bin = atob(b64);
        const pngBytes = new Uint8Array(bin.length);
        for (let k = 0; k < bin.length; k++) pngBytes[k] = bin.charCodeAt(k);

        const embeddedPng = await outDoc.embedPng(pngBytes);
        const box = pdfPage.getCropBox() || pdfPage.getMediaBox();
        const rot = normalizeAngle(pdfPage.getRotation().angle || 0);

        if (rot === 0) {
            pdfPage.drawImage(embeddedPng, { x: box.x, y: box.y, width: box.width, height: box.height });
        } else if (rot === 90) {
            pdfPage.drawImage(embeddedPng, { x: box.x + box.width, y: box.y, width: box.height, height: box.width, rotate: PDFLib.degrees(90) });
        } else if (rot === 180) {
            pdfPage.drawImage(embeddedPng, { x: box.x + box.width, y: box.y + box.height, width: box.width, height: box.height, rotate: PDFLib.degrees(180) });
        } else {
            // 270
            pdfPage.drawImage(embeddedPng, { x: box.x, y: box.y + box.height, width: box.height, height: box.width, rotate: PDFLib.degrees(270) });
        }
    }

    /**
     * Synthesizes a PDF Uint8Array from any list of unified PageItems + sources map.
     * Supports multi-PDF vector copy, Vector CropBox (using actual getCropBox!),
     * Hybrid Vector + 2.6x PNG Edit Overlay (unedited pages remain 100% pure vector!),
     * image cropping, rotations, Normalize A4, and Auto Page Numbering.
     */
    async function synthesizePdfFromPages(pageItems, sources, options) {
        await ensureCoreReady();
        const PDFLib = global.PDFLib;
        const opts = options || {};
        const normalizeA4 = Boolean(opts.normalizeA4);
        const addPageNumbers = Boolean(opts.addPageNumbers);
        const pageNumberPos = opts.pageNumberPos || "bottom-right";

        const outDoc = await PDFLib.PDFDocument.create();
        const loadedPdfDocs = {};

        for (let i = 0; i < pageItems.length; i++) {
            const pg = pageItems[i];
            const userRot = normalizeAngle(pg.rotation || 0);
            const hasCrop = Boolean(pg.crop && (pg.crop.x > 0.0005 || pg.crop.y > 0.0005 || pg.crop.w < 0.9995 || pg.crop.h < 0.9995));
            let addedPage = null;

            if (pg.kind === "blank") {
                const eff = getEffectivePageSize(pg);
                addedPage = outDoc.addPage([eff.width, eff.height]);
                if (!hasCrop && userRot !== 0) addedPage.setRotation(PDFLib.degrees(userRot));
                await overlayEditPngOntoPdfPage(outDoc, addedPage, pg, PDFLib);
                continue;
            }

            const src = pg.sourceId && sources ? sources[pg.sourceId] : null;
            if (!src) continue;

            if (pg.kind === "image") {
                let imgBytes = src.bytes;
                let imgKind = src.imgKind;
                let imgW = src.width;
                let imgH = src.height;

                if (hasCrop || userRot !== 0) {
                    const eff = getEffectivePageSize(pg);
                    const scale = Math.min(2.0, 2200 / Math.max(eff.width, eff.height));
                    const off = document.createElement("canvas");
                    await renderUnifiedPageToCanvas(pg, sources, off, scale, 1, { skipEditLayers: true });
                    const dataUrl = off.toDataURL("image/png");
                    const res = await fetch(dataUrl);
                    imgBytes = new Uint8Array(await res.arrayBuffer());
                    imgKind = "png";
                    imgW = off.width;
                    imgH = off.height;
                }

                const embeddedImg = imgKind === "jpg"
                    ? await outDoc.embedJpg(imgBytes)
                    : await outDoc.embedPng(imgBytes);

                let targetW = A4_W;
                let targetH = A4_H;
                if (!normalizeA4) {
                    const maxDim = Math.max(embeddedImg.width, embeddedImg.height);
                    const scaleToPt = maxDim > 1000 ? (A4_H / maxDim) : 0.75;
                    targetW = Math.max(120, embeddedImg.width * scaleToPt);
                    targetH = Math.max(120, embeddedImg.height * scaleToPt);
                }

                addedPage = outDoc.addPage([targetW, targetH]);
                const pad = normalizeA4 ? 18 : 0;
                const availW = targetW - pad * 2;
                const availH = targetH - pad * 2;
                const fit = Math.min(availW / imgW, availH / imgH);
                const drawW = imgW * fit;
                const drawH = imgH * fit;

                addedPage.drawImage(embeddedImg, {
                    x: (targetW - drawW) / 2,
                    y: (targetH - drawH) / 2,
                    width: drawW,
                    height: drawH
                });
                await overlayEditPngOntoPdfPage(outDoc, addedPage, pg, PDFLib);
                continue;
            }

            // PDF page
            if (!loadedPdfDocs[src.id]) {
                loadedPdfDocs[src.id] = await PDFLib.PDFDocument.load(src.bytes.slice(0), {
                    ignoreEncryption: true
                });
            }
            const srcDoc = loadedPdfDocs[src.id];
            const zeroIdx = (pg.sourcePageIndex || 1) - 1;

            if (normalizeA4 && !hasCrop) {
                const [embedded] = await outDoc.embedPdf(srcDoc, [zeroIdx]);
                const isLand = embedded.width > embedded.height;
                const pageW = isLand ? A4_H : A4_W;
                const pageH = isLand ? A4_W : A4_H;
                addedPage = outDoc.addPage([pageW, pageH]);
                const fit = Math.min(pageW / embedded.width, pageH / embedded.height);
                const drawW = embedded.width * fit;
                const drawH = embedded.height * fit;
                addedPage.drawPage(embedded, {
                    x: (pageW - drawW) / 2,
                    y: (pageH - drawH) / 2,
                    width: drawW,
                    height: drawH
                });
                if (userRot !== 0) addedPage.setRotation(PDFLib.degrees(userRot));
            } else {
                const [copied] = await outDoc.copyPages(srcDoc, [zeroIdx]);
                const existingAngle = copied.getRotation().angle || 0;
                const finalAngle = normalizeAngle(existingAngle + userRot);
                if (finalAngle !== existingAngle) {
                    copied.setRotation(PDFLib.degrees(finalAngle));
                }

                if (hasCrop) {
                    const baseBox = copied.getCropBox() || copied.getMediaBox();
                    const box = mapVisualCropToRawPdfBox(pg.crop, baseBox, finalAngle);
                    copied.setCropBox(box.x, box.y, box.width, box.height);
                    copied.setMediaBox(box.x, box.y, box.width, box.height);
                    copied.setTrimBox(box.x, box.y, box.width, box.height);
                    copied.setBleedBox(box.x, box.y, box.width, box.height);
                }

                addedPage = outDoc.addPage(copied);
            }

            await overlayEditPngOntoPdfPage(outDoc, addedPage, pg, PDFLib);
        }

        if (addPageNumbers) {
            const fontBold = await outDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);
            const allPages = outDoc.getPages();
            const total = allPages.length;
            allPages.forEach((p, idx) => {
                drawRotationAwarePageNumber(p, `${idx + 1} / ${total}`, fontBold, pageNumberPos, PDFLib);
            });
        }

        return await outDoc.save({ useObjectStreams: true });
    }

    NS.libs.pdf = {
        A4_W,
        A4_H,
        ensureCoreReady,
        openPdfBytes,
        getPdfJsDocument,
        destroyPdfDoc,
        renderPageToCanvas,
        renderUnifiedPageToCanvas,
        synthesizePdfFromPages,
        getRotatedBaseSize,
        getEffectivePageSize,
        transformNormalizedRect,
        mapVisualCropToRawPdfBox,
        createBlankA4PdfBytes,
        createDemoPdfBytes,
        downloadBytes,
        formatFileSize,
        ptToMm,
        escapeHtml,
        normalizeAngle,
        sanitizeFilename,
        parsePageRange,
        formatPageRange,
        loadImageFileForPdf
    };
})(window);
