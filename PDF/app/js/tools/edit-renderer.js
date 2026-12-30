/* ==========================================================================
   APP/JS/TOOLS/EDIT-RENDERER.JS — Shared Annotation & Ink Layer Engine
   Renders pageItem.annotations (text, stamps, images, watermarks) and
   pageItem.inkStrokes (freehand, dashed, highlighter, shapes, isolated
   partial eraser) onto any HTML5 canvas at any scale!
   Used by: Edit interactive overlay, Standard Viewer, Thumbnails, Expand,
   Print, Compress, and Hybrid Vector+PNG PDF Export!
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.libs = NS.libs || {};

    // 34 Studio Fonts (20 Thai + 14 English) — loaded on-demand when Edit tool opens!
    const STUDIO_FONTS = [
        // 20 Thai
        { name: "Prompt", label: "Prompt (โมเดิร์น)", cat: "thai", sample: "กขค ABC 123" },
        { name: "Sarabun", label: "Sarabun (ราชการ)", cat: "thai", sample: "กขค ABC 123" },
        { name: "Kanit", label: "Kanit (หัวข้อเด่น)", cat: "thai", sample: "กขค ABC 123" },
        { name: "Noto Sans Thai", label: "Noto Sans Thai", cat: "thai", sample: "กขค ABC 123" },
        { name: "Noto Serif Thai", label: "Noto Serif Thai", cat: "thai", sample: "กขค ABC 123" },
        { name: "IBM Plex Sans Thai", label: "IBM Plex Sans Thai", cat: "thai", sample: "กขค ABC 123" },
        { name: "Bai Jamjuree", label: "Bai Jamjuree", cat: "thai", sample: "กขค ABC 123" },
        { name: "Chakra Petch", label: "Chakra Petch (เทค)", cat: "thai", sample: "กขค ABC 123" },
        { name: "Mitr", label: "Mitr (เป็นกันเอง)", cat: "thai", sample: "กขค ABC 123" },
        { name: "K2D", label: "K2D (เรียบหรู)", cat: "thai", sample: "กขค ABC 123" },
        { name: "Athiti", label: "Athiti (บางเบา)", cat: "thai", sample: "กขค ABC 123" },
        { name: "Kodchasan", label: "Kodchasan", cat: "thai", sample: "กขค ABC 123" },
        { name: "Krub", label: "Krub", cat: "thai", sample: "กขค ABC 123" },
        { name: "Niramit", label: "Niramit", cat: "thai", sample: "กขค ABC 123" },
        { name: "Pridi", label: "Pridi (มีหัว)", cat: "thai", sample: "กขค ABC 123" },
        { name: "Trirong", label: "Trirong (ทางการ)", cat: "thai", sample: "กขค ABC 123" },
        { name: "Mali", label: "Mali (ลายมือน่ารัก)", cat: "handwriting", sample: "กขค ABC 123" },
        { name: "Sriracha", label: "Sriracha (ลายมือหนา)", cat: "handwriting", sample: "กขค ABC 123" },
        { name: "Charm", label: "Charm (วิจิตร)", cat: "handwriting", sample: "กขค ABC 123" },
        { name: "Pattaya", label: "Pattaya (ป้ายพู่กัน)", cat: "handwriting", sample: "กขค ABC 123" },
        // 14 English
        { name: "Space Grotesk", label: "Space Grotesk", cat: "en", sample: "Hello PDF 2026" },
        { name: "Inter", label: "Inter (Clean UI)", cat: "en", sample: "Hello PDF 2026" },
        { name: "Roboto", label: "Roboto", cat: "en", sample: "Hello PDF 2026" },
        { name: "Plus Jakarta Sans", label: "Plus Jakarta Sans", cat: "en", sample: "Hello PDF 2026" },
        { name: "Poppins", label: "Poppins", cat: "en", sample: "Hello PDF 2026" },
        { name: "Montserrat", label: "Montserrat", cat: "en", sample: "Hello PDF 2026" },
        { name: "Lora", label: "Lora (Serif)", cat: "en", sample: "Hello PDF 2026" },
        { name: "Merriweather", label: "Merriweather", cat: "en", sample: "Hello PDF 2026" },
        { name: "Playfair Display", label: "Playfair Display", cat: "en", sample: "Hello PDF 2026" },
        { name: "JetBrains Mono", label: "JetBrains Mono", cat: "en", sample: "CODE 0123" },
        { name: "Fira Code", label: "Fira Code", cat: "en", sample: "CODE 0123" },
        { name: "Caveat", label: "Caveat (Signature)", cat: "handwriting", sample: "Signature" },
        { name: "Dancing Script", label: "Dancing Script", cat: "handwriting", sample: "Signature" },
        { name: "Pacifico", label: "Pacifico", cat: "handwriting", sample: "Signature" }
    ];

    let fontsLinkInjected = false;
    const imageCache = new Map(); // dataUrl -> HTMLImageElement

    function ensureStudioFontsLoaded() {
        if (fontsLinkInjected) return;
        fontsLinkInjected = true;
        const alreadyLoaded = new Set(["Prompt", "Sarabun", "Space Grotesk", "JetBrains Mono"]);
        const extra = STUDIO_FONTS
            .filter((f) => !alreadyLoaded.has(f.name))
            .map((f) => "family=" + encodeURIComponent(f.name).replace(/%20/g, "+") + ":wght@400;700")
            .join("&");

        const link = document.createElement("link");
        link.id = "studio-extra-fonts";
        link.rel = "stylesheet";
        link.href = "https://fonts.googleapis.com/css2?" + extra + "&display=swap";
        document.head.appendChild(link);
    }

    function getCachedImage(dataUrl) {
        if (!dataUrl) return null;
        const existing = imageCache.get(dataUrl);
        if (existing) return existing;

        const img = new Image();
        img.src = dataUrl;
        imageCache.set(dataUrl, img);
        return img;
    }

    function ensureImagesDecoded(pageItem) {
        const items = (pageItem && pageItem.annotations) || [];
        const waits = [];
        items.forEach((it) => {
            if (it.type === "image" && it.dataUrl) {
                const img = getCachedImage(it.dataUrl);
                if (img && !img.complete) {
                    waits.push(new Promise((res) => {
                        img.addEventListener("load", res, { once: true });
                        img.addEventListener("error", res, { once: true });
                    }));
                }
            }
        });
        return Promise.all(waits);
    }

    /* ----------------------------------------------------------------------
       TEXT MEASUREMENT & LETTER-SPACING RENDERER
       ---------------------------------------------------------------------- */
    function measureTextLine(ctx, text, letterSpacing) {
        const ls = Number(letterSpacing) || 0;
        if (ls <= 0 || !text) return ctx.measureText(text || "").width;
        const chars = Array.from(text);
        let total = 0;
        for (let i = 0; i < chars.length; i++) {
            total += ctx.measureText(chars[i]).width;
            if (i < chars.length - 1) total += ls;
        }
        return total;
    }

    function drawTextLineWithSpacing(ctx, text, x, y, letterSpacing) {
        const ls = Number(letterSpacing) || 0;
        if (ls <= 0 || !text) {
            ctx.fillText(text || "", x, y);
            return;
        }
        const chars = Array.from(text);
        let curX = x;
        for (let i = 0; i < chars.length; i++) {
            ctx.fillText(chars[i], curX, y);
            curX += ctx.measureText(chars[i]).width + ls;
        }
    }

    function buildFontCss(item, scale) {
        const style = item.italic ? "italic " : "";
        const weight = item.fontWeight || "400";
        const sizePx = Math.max(6, (Number(item.fontSize) || 18) * scale);
        const family = item.fontFamily || "Prompt";
        return `${style}${weight} ${sizePx}px "${family}", "Prompt", "Sarabun", sans-serif`;
    }

    /**
     * Computes bounding box in page-pt coordinates { x, y, w, h } for any annotation item.
     */
    function getItemBoundsPt(item, ctx) {
        if (!item) return { x: 0, y: 0, w: 0, h: 0 };
        if (item.type === "image") {
            return { x: item.x, y: item.y, w: item.w || 120, h: item.h || 80 };
        }
        if (item.type === "text" || item.type === "watermark") {
            const lines = String(item.text || "").split("\n");
            const fontSize = Number(item.fontSize) || 18;
            const lineH = fontSize * 1.36;
            const ls = Number(item.letterSpacing) || 0;
            const padX = item.hasBg || item.borderColor ? Math.max(8, fontSize * 0.42) : 4;
            const padY = item.hasBg || item.borderColor ? Math.max(4, fontSize * 0.24) : 2;

            let maxW = 24;
            if (ctx) {
                ctx.save();
                ctx.font = buildFontCss(item, 1);
                lines.forEach((ln) => {
                    const lw = measureTextLine(ctx, ln, ls);
                    if (lw > maxW) maxW = lw;
                });
                ctx.restore();
            } else {
                lines.forEach((ln) => {
                    maxW = Math.max(maxW, ln.length * fontSize * 0.56);
                });
            }

            const w = maxW + padX * 2;
            const h = Math.max(lineH, lines.length * lineH) + padY * 2;
            if (item.type === "watermark") {
                return { x: item.x - w / 2, y: item.y - h / 2, w, h };
            }
            return { x: item.x, y: item.y, w, h };
        }
        return { x: item.x || 0, y: item.y || 0, w: 40, h: 40 };
    }

    /* ----------------------------------------------------------------------
       ISOLATED INK LAYER RENDERER (Freehand, Dashed, Highlighter, Shapes, Partial Eraser)
       ---------------------------------------------------------------------- */
    function drawSingleInkStroke(ctx, st, scale) {
        if (!st || !st.points || !st.points.length) return;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        if (st.kind === "eraser_partial") {
            ctx.globalCompositeOperation = "destination-out";
            ctx.strokeStyle = "rgba(0,0,0,1)";
            ctx.lineWidth = Math.max(2, (st.size || 20) * scale);
        } else {
            const isHigh = st.kind === "highlighter";
            ctx.globalAlpha = isHigh
                ? Math.min(0.42, (Number(st.opacity) || 40) / 100)
                : Math.max(0.05, Math.min(1, (Number(st.opacity) || 100) / 100));
            ctx.strokeStyle = st.color || "#E11D48";
            ctx.fillStyle = st.color || "#E11D48";
            ctx.lineWidth = Math.max(1, (st.size || 3) * (isHigh ? 2.4 : 1) * scale);
            if (st.kind === "dashed") {
                ctx.setLineDash([8 * scale, 6 * scale]);
            }
        }

        const pts = st.points;

        if (st.kind === "line" && pts.length >= 2) {
            const a = pts[0];
            const b = pts[pts.length - 1];
            ctx.beginPath();
            ctx.moveTo(a.x * scale, a.y * scale);
            ctx.lineTo(b.x * scale, b.y * scale);
            ctx.stroke();
        } else if ((st.kind === "rect" || st.kind === "rectFill") && pts.length >= 2) {
            const a = pts[0];
            const b = pts[pts.length - 1];
            const x = Math.min(a.x, b.x) * scale;
            const y = Math.min(a.y, b.y) * scale;
            const w = Math.abs(b.x - a.x) * scale;
            const h = Math.abs(b.y - a.y) * scale;
            if (st.kind === "rectFill") {
                ctx.fillRect(x, y, w, h);
            } else {
                ctx.strokeRect(x, y, w, h);
            }
        } else if (st.kind === "circle" && pts.length >= 2) {
            const a = pts[0];
            const b = pts[pts.length - 1];
            const cx = ((a.x + b.x) / 2) * scale;
            const cy = ((a.y + b.y) / 2) * scale;
            const rx = Math.max(1, (Math.abs(b.x - a.x) / 2) * scale);
            const ry = Math.max(1, (Math.abs(b.y - a.y) / 2) * scale);
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
        } else {
            // Quadratic smoothed freehand (solid, dashed, highlighter, eraser_partial)
            ctx.beginPath();
            ctx.moveTo(pts[0].x * scale, pts[0].y * scale);
            if (pts.length === 1) {
                ctx.lineTo(pts[0].x * scale + 0.2, pts[0].y * scale + 0.2);
            } else {
                for (let i = 1; i < pts.length - 1; i++) {
                    const mx = ((pts[i].x + pts[i + 1].x) / 2) * scale;
                    const my = ((pts[i].y + pts[i + 1].y) / 2) * scale;
                    ctx.quadraticCurveTo(pts[i].x * scale, pts[i].y * scale, mx, my);
                }
                const last = pts[pts.length - 1];
                ctx.lineTo(last.x * scale, last.y * scale);
            }
            ctx.stroke();
        }
        ctx.restore();
    }

    function renderInkLayerOnto(ctx, strokes, widthPx, heightPx, scale) {
        if (!strokes || !strokes.length) return;
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.round(widthPx));
        off.height = Math.max(1, Math.round(heightPx));
        const octx = off.getContext("2d");

        for (let i = 0; i < strokes.length; i++) {
            drawSingleInkStroke(octx, strokes[i], scale);
        }
        ctx.drawImage(off, 0, 0);
    }

    /* ----------------------------------------------------------------------
       ANNOTATION ITEMS RENDERER (Watermarks, Images, Text, Stamps)
       ---------------------------------------------------------------------- */
    function drawAnnotationItem(ctx, item, scale, widthPx, heightPx) {
        if (!item) return;
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(1, (item.opacity != null ? item.opacity : 100) / 100));

        if (item.type === "image") {
            const img = getCachedImage(item.dataUrl);
            if (img && img.complete && img.naturalWidth > 0) {
                ctx.drawImage(
                    img,
                    item.x * scale,
                    item.y * scale,
                    (item.w || 120) * scale,
                    (item.h || 80) * scale
                );
            }
            ctx.restore();
            return;
        }

        if (item.type === "watermark") {
            const lines = String(item.text || "").split("\n");
            const fontSize = (Number(item.fontSize) || 44) * scale;
            const lineH = fontSize * 1.28;
            const rawAngle = Number(item.angle);
            const angleRad = ((Number.isFinite(rawAngle) ? rawAngle : -35) * Math.PI) / 180;
            ctx.font = buildFontCss(item, scale);
            ctx.fillStyle = item.color || "#64748B";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            const totalH = lines.length * lineH;

            if (item.tiled && widthPx && heightPx) {
                let maxLineW = fontSize * 3;
                lines.forEach((ln) => {
                    const m = ctx.measureText(ln).width;
                    if (m > maxLineW) maxLineW = m;
                });
                const stepX = Math.max(maxLineW + fontSize * 1.6, widthPx * 0.34);
                const stepY = Math.max(totalH + fontSize * 2.1, heightPx * 0.24);
                const diag = Math.hypot(widthPx, heightPx);
                ctx.translate(widthPx / 2, heightPx / 2);
                ctx.rotate(angleRad);
                for (let gy = -diag * 0.65; gy <= diag * 0.65; gy += stepY) {
                    const rowShift = (Math.round(gy / stepY) % 2 === 0) ? 0 : stepX * 0.5;
                    for (let gx = -diag * 0.65; gx <= diag * 0.65; gx += stepX) {
                        lines.forEach((ln, idx) => {
                            ctx.fillText(ln, gx + rowShift, gy - totalH / 2 + lineH * (idx + 0.5));
                        });
                    }
                }
            } else {
                ctx.translate(item.x * scale, item.y * scale);
                ctx.rotate(angleRad);
                lines.forEach((ln, idx) => {
                    ctx.fillText(ln, 0, -totalH / 2 + lineH * (idx + 0.5));
                });
            }
            ctx.restore();
            return;
        }

        if (item.type === "text") {
            const lines = String(item.text || "").split("\n");
            const fontSize = (Number(item.fontSize) || 18) * scale;
            const lineH = fontSize * 1.36;
            const ls = (Number(item.letterSpacing) || 0) * scale;
            const padX = (item.hasBg || item.borderColor ? Math.max(8, (item.fontSize || 18) * 0.42) : 4) * scale;
            const padY = (item.hasBg || item.borderColor ? Math.max(4, (item.fontSize || 18) * 0.24) : 2) * scale;

            ctx.font = buildFontCss(item, scale);
            ctx.textBaseline = "top";

            let maxW = 24 * scale;
            const widths = lines.map((ln) => {
                const w = measureTextLine(ctx, ln, ls);
                if (w > maxW) maxW = w;
                return w;
            });

            const boxX = item.x * scale;
            const boxY = item.y * scale;
            const boxW = maxW + padX * 2;
            const boxH = Math.max(lineH, lines.length * lineH) + padY * 2;

            if (item.hasBg) {
                ctx.fillStyle = item.bgColor || "#FFFFFF";
                const r = 6 * scale;
                ctx.beginPath();
                ctx.roundRect(boxX, boxY, boxW, boxH, r);
                ctx.fill();
            }

            if (item.borderColor) {
                ctx.strokeStyle = item.borderColor;
                ctx.lineWidth = Math.max(1.5, 2.2 * scale);
                const r = 6 * scale;
                ctx.beginPath();
                ctx.roundRect(boxX, boxY, boxW, boxH, r);
                ctx.stroke();
            }

            ctx.fillStyle = item.color || "#1E293B";
            const align = item.align || "left";
            lines.forEach((ln, idx) => {
                let tx = boxX + padX;
                if (align === "center") tx = boxX + padX + (maxW - widths[idx]) / 2;
                else if (align === "right") tx = boxX + padX + (maxW - widths[idx]);
                drawTextLineWithSpacing(ctx, ln, tx, boxY + padY + idx * lineH, ls);
            });
        }
        ctx.restore();
    }

    /**
     * Master shared draw function: draws all watermarks, ink strokes, and annotation items
     * for a unified PageItem onto ctx at given scale (px per PDF pt).
     */
    function drawEditLayersOnCanvas(ctx, pageItem, widthPx, heightPx, scale, options) {
        if (!pageItem) return;
        const opts = options || {};
        const items = pageItem.annotations || [];
        const strokes = pageItem.inkStrokes || [];

        // 1. Watermarks behind ink/text
        items.forEach((it) => {
            if (it.type === "watermark" && it.id !== opts.editingItemId) {
                drawAnnotationItem(ctx, it, scale, widthPx, heightPx);
            }
        });

        // 2. Isolated Ink Layer (+ live active stroke preview if drawing)
        const allStrokes = opts.activeStroke ? strokes.concat([opts.activeStroke]) : strokes;
        if (allStrokes.length) {
            renderInkLayerOnto(ctx, allStrokes, widthPx, heightPx, scale);
        }

        // 3. Images & Text & Status Stamps
        items.forEach((it) => {
            if (it.type !== "watermark" && it.id !== opts.editingItemId) {
                drawAnnotationItem(ctx, it, scale, widthPx, heightPx);
            }
        });

        // 4. Optional Selection Bounding Box + Resize Handle
        if (opts.selectedItemId) {
            const sel = items.find((it) => it.id === opts.selectedItemId);
            if (sel && sel.id !== opts.editingItemId) {
                const b = getItemBoundsPt(sel, ctx);
                const rx = b.x * scale;
                const ry = b.y * scale;
                const rw = b.w * scale;
                const rh = b.h * scale;

                ctx.save();
                ctx.strokeStyle = "#E11D48";
                ctx.lineWidth = Math.max(1.5, 1.5 * Math.min(scale, 2));
                ctx.setLineDash([5, 4]);
                ctx.strokeRect(rx, ry, rw, rh);
                ctx.setLineDash([]);

                // Bottom-right resize handle
                if (sel.type === "text" || sel.type === "image") {
                    const hs = Math.max(9, 10);
                    ctx.fillStyle = "#FFFFFF";
                    ctx.strokeStyle = "#E11D48";
                    ctx.lineWidth = 2;
                    ctx.fillRect(rx + rw - hs / 2, ry + rh - hs / 2, hs, hs);
                    ctx.strokeRect(rx + rw - hs / 2, ry + rh - hs / 2, hs, hs);
                }
                ctx.restore();
            }
        }
    }

    function hasEditLayers(pageItem) {
        return Boolean(
            pageItem &&
            ((pageItem.annotations && pageItem.annotations.length > 0) ||
             (pageItem.inkStrokes && pageItem.inkStrokes.length > 0))
        );
    }

    /**
     * 24-bit Uncompressed BMP Encoder (for Edit Export Images -> BMP format).
     */
    function canvasToBmpBytes(canvas) {
        const w = canvas.width;
        const h = canvas.height;
        const rgba = canvas.getContext("2d").getImageData(0, 0, w, h).data;
        const rowStride = (w * 3 + 3) & ~3;
        const pixelDataSize = rowStride * h;
        const fileSize = 54 + pixelDataSize;
        const buf = new ArrayBuffer(fileSize);
        const dv = new DataView(buf);
        const out = new Uint8Array(buf);

        // BMP File Header (14 bytes)
        dv.setUint8(0, 0x42); dv.setUint8(1, 0x4D); // "BM"
        dv.setUint32(2, fileSize, true);
        dv.setUint32(10, 54, true);

        // DIB Header (BITMAPINFOHEADER, 40 bytes)
        dv.setUint32(14, 40, true);
        dv.setInt32(18, w, true);
        dv.setInt32(22, h, true);
        dv.setUint16(26, 1, true);
        dv.setUint16(28, 24, true);
        dv.setUint32(34, pixelDataSize, true);

        // Pixel Data (bottom-up BGR)
        let offset = 54;
        for (let y = h - 1; y >= 0; y--) {
            let rowPos = offset;
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                out[rowPos++] = rgba[i + 2]; // B
                out[rowPos++] = rgba[i + 1]; // G
                out[rowPos++] = rgba[i];     // R
            }
            offset += rowStride;
        }
        return out;
    }

    NS.libs.editRenderer = {
        STUDIO_FONTS,
        ensureStudioFontsLoaded,
        ensureImagesDecoded,
        getCachedImage,
        getItemBoundsPt,
        drawEditLayersOnCanvas,
        hasEditLayers,
        canvasToBmpBytes
    };
})(window);
