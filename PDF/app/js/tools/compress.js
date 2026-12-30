/* ==========================================================================
   APP/JS/TOOLS/COMPRESS.JS — Full Live Compress PDF Studio Module
   Operates DIRECTLY on the unified live document (state.document.pages)!
   Features: 3 Presets + Custom DPI/JPEG + Free-Form Target File Size Solver
   (24-step Quality Ladder binary search + strict-cap auto retry), CAS + 2x
   Supersampling, Unsharp Mask, Grayscale, Per-Page & Whole-Doc Size Guard,
   race-guarded Live Size Estimation, 0ms Press-and-Hold Compare Original
   overlay, and Result Preview Modal with "Apply to Workspace".
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.tools = NS.tools || {};

    const PRESET_CONFIGS = {
        extreme: { dpi: 96, quality: 0.55, sharpness: 0.28 },
        recommended: { dpi: 135, quality: 0.75, sharpness: 0.22 },
        high: { dpi: 180, quality: 0.88, sharpness: 0.15 }
    };

    const PRESETS = [
        { id: "extreme", label: "เล็กสุด", desc: "96 DPI · 55%" },
        { id: "recommended", label: "แนะนำ", desc: "135 DPI · 75%" },
        { id: "high", label: "คมชัดสูง", desc: "180 DPI · 88%" },
        { id: "custom", label: "กำหนดเอง", desc: "ปรับอิสระ" }
    ];

    // 24-step Quality Ladder for Binary Search Target Size Solver (high -> compact)
    const QUALITY_LADDER = [
        { dpi: 220, quality: 0.92 }, { dpi: 210, quality: 0.88 }, { dpi: 196, quality: 0.85 },
        { dpi: 180, quality: 0.82 }, { dpi: 170, quality: 0.78 }, { dpi: 160, quality: 0.75 },
        { dpi: 150, quality: 0.72 }, { dpi: 142, quality: 0.68 }, { dpi: 135, quality: 0.65 },
        { dpi: 128, quality: 0.62 }, { dpi: 120, quality: 0.58 }, { dpi: 114, quality: 0.55 },
        { dpi: 108, quality: 0.52 }, { dpi: 102, quality: 0.49 }, { dpi: 96, quality: 0.46 },
        { dpi: 92, quality: 0.43 },  { dpi: 88, quality: 0.40 },  { dpi: 84, quality: 0.38 },
        { dpi: 80, quality: 0.36 },  { dpi: 78, quality: 0.34 },  { dpi: 76, quality: 0.32 },
        { dpi: 74, quality: 0.31 },  { dpi: 72, quality: 0.30 },  { dpi: 72, quality: 0.25 }
    ];

    const local = {
        estimateSeq: 0,
        previewSeq: 0,
        isEstimating: false,
        estimatedBytes: null,
        targetSolvedConfig: null, // { dpi, quality, ladderIdx, status }
        targetNote: "",
        activePreviewDataUrl: null,
        activePreviewPage: 0,
        isHoldingOriginal: false
    };

    function getActiveConfig(state) {
        const opt = state.toolOptions.compress;
        if (local.targetSolvedConfig && opt.targetSize && Number(opt.targetSize) > 0) {
            return {
                dpi: local.targetSolvedConfig.dpi,
                quality: local.targetSolvedConfig.quality,
                sharpness: 0.22,
                useCas: Boolean(opt.useCas),
                useSharpness: Boolean(opt.useSharpness),
                useGrayscale: Boolean(opt.useGrayscale),
                useSizeGuard: Boolean(opt.useSizeGuard)
            };
        }
        if (opt.preset === "custom") {
            return {
                dpi: Number(opt.dpi) || 135,
                quality: Math.max(0.25, Math.min(0.95, (Number(opt.jpegQuality) || 75) / 100)),
                sharpness: 0.20,
                useCas: Boolean(opt.useCas),
                useSharpness: Boolean(opt.useSharpness),
                useGrayscale: Boolean(opt.useGrayscale),
                useSizeGuard: Boolean(opt.useSizeGuard)
            };
        }
        const base = PRESET_CONFIGS[opt.preset] || PRESET_CONFIGS.recommended;
        return {
            dpi: base.dpi,
            quality: base.quality,
            sharpness: base.sharpness,
            useCas: Boolean(opt.useCas),
            useSharpness: Boolean(opt.useSharpness),
            useGrayscale: Boolean(opt.useGrayscale),
            useSizeGuard: Boolean(opt.useSizeGuard)
        };
    }

    function getTargetSizeBytes(opt) {
        const val = parseFloat(opt.targetSize);
        if (!Number.isFinite(val) || val <= 0) return null;
        return opt.targetUnit === "KB" ? Math.round(val * 1024) : Math.round(val * 1024 * 1024);
    }

    /* ----------------------------------------------------------------------
       IMAGE ENHANCEMENT FILTERS (Grayscale, CAS, Unsharp Mask)
       ---------------------------------------------------------------------- */
    function applyGrayscaleFilter(imageData) {
        const d = imageData.data;
        for (let i = 0; i < d.length; i += 4) {
            const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
            d[i] = lum;
            d[i + 1] = lum;
            d[i + 2] = lum;
        }
    }

    function applyCasFilter(imageData, amount) {
        const w = imageData.width;
        const h = imageData.height;
        const src = new Uint8ClampedArray(imageData.data);
        const dst = imageData.data;
        const k = Math.max(0.05, Math.min(0.6, amount || 0.25));

        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const idx = (row + x) * 4;
                const up = ((y - 1) * w + x) * 4;
                const dn = ((y + 1) * w + x) * 4;
                const lt = (row + (x - 1)) * 4;
                const rt = (row + (x + 1)) * 4;

                for (let c = 0; c < 3; c++) {
                    const m = src[idx + c];
                    const a = src[up + c];
                    const b = src[dn + c];
                    const l = src[lt + c];
                    const r = src[rt + c];

                    const mn = Math.min(m, a, b, l, r);
                    const mx = Math.max(m, a, b, l, r);
                    if (mx - mn < 6) continue; // Skip flat regions to prevent noise

                    const contrast = Math.min(mn, 255 - mx) / Math.max(1, mx);
                    const weight = -k * Math.sqrt(Math.max(0, contrast)) * 0.25;
                    const out = (m + weight * (a + b + l + r)) / (1 + 4 * weight);
                    dst[idx + c] = out < 0 ? 0 : out > 255 ? 255 : out;
                }
            }
        }
    }

    function applySharpnessFilter(imageData, amount) {
        const w = imageData.width;
        const h = imageData.height;
        const src = new Uint8ClampedArray(imageData.data);
        const dst = imageData.data;
        const a = Math.max(0.05, Math.min(0.6, amount || 0.2));
        const center = 1 + 4 * a;

        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const idx = (row + x) * 4;
                const up = ((y - 1) * w + x) * 4;
                const dn = ((y + 1) * w + x) * 4;
                const lt = (row + (x - 1)) * 4;
                const rt = (row + (x + 1)) * 4;

                for (let c = 0; c < 3; c++) {
                    const v = center * src[idx + c] - a * (src[up + c] + src[dn + c] + src[lt + c] + src[rt + c]);
                    dst[idx + c] = v < 0 ? 0 : v > 255 ? 255 : v;
                }
            }
        }
    }

    function dataUrlToUint8Array(dataUrl) {
        const b64 = dataUrl.split(",")[1] || "";
        const bin = atob(b64);
        const len = bin.length;
        const arr = new Uint8Array(len);
        for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
        return arr;
    }

    async function renderCompressedPageJpeg(pageItem, sources, cfg, ctx) {
        const eff = ctx.pdf.getEffectivePageSize(pageItem);
        const scale = (cfg.dpi || 135) / 72;
        const targetW = Math.max(1, Math.round(eff.width * scale));
        const targetH = Math.max(1, Math.round(eff.height * scale));

        const finalCanvas = document.createElement("canvas");
        finalCanvas.width = targetW;
        finalCanvas.height = targetH;
        const fctx = finalCanvas.getContext("2d", { alpha: false });
        fctx.fillStyle = "#FFFFFF";
        fctx.fillRect(0, 0, targetW, targetH);

        if (cfg.useCas) {
            const maxDim = Math.max(eff.width, eff.height);
            const ssScale = Math.min(scale * 2, 3000 / Math.max(1, maxDim));
            const hiCanvas = document.createElement("canvas");
            await ctx.pdf.renderUnifiedPageToCanvas(pageItem, sources, hiCanvas, ssScale, 1);
            fctx.imageSmoothingEnabled = true;
            fctx.imageSmoothingQuality = "high";
            fctx.drawImage(hiCanvas, 0, 0, targetW, targetH);
        } else {
            await ctx.pdf.renderUnifiedPageToCanvas(pageItem, sources, finalCanvas, scale, 1);
        }

        if (cfg.useGrayscale || cfg.useCas || cfg.useSharpness) {
            const imgData = fctx.getImageData(0, 0, finalCanvas.width, finalCanvas.height);
            if (cfg.useGrayscale) applyGrayscaleFilter(imgData);
            if (cfg.useCas) applyCasFilter(imgData, 0.30);
            if (cfg.useSharpness) {
                applySharpnessFilter(imgData, cfg.useCas ? (cfg.sharpness * 0.45) : cfg.sharpness);
            }
            fctx.putImageData(imgData, 0, 0);
        }

        const dataUrl = finalCanvas.toDataURL("image/jpeg", cfg.quality);
        const bytes = dataUrlToUint8Array(dataUrl);
        return { dataUrl, bytes, widthPt: eff.width, heightPt: eff.height };
    }

    /* ----------------------------------------------------------------------
       LIVE ESTIMATION & TARGET FILE SIZE SOLVER (SEQUENCE-GUARDED)
       ---------------------------------------------------------------------- */
    function getSampleIndices(total) {
        if (total <= 1) return [0];
        if (total === 2) return [0, 1];
        return [0, Math.floor(total / 2), total - 1];
    }

    async function estimateBytesForConfig(state, cfg, ctx) {
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) return null;
        const sampleIdx = getSampleIndices(doc.pages.length);
        let sampleSum = 0;

        for (const idx of sampleIdx) {
            const res = await renderCompressedPageJpeg(doc.pages[idx], doc.sources, cfg, ctx);
            sampleSum += res.bytes.byteLength;
        }

        const avgPageBytes = sampleSum / sampleIdx.length;
        const overhead = 10240 + doc.pages.length * 1400;
        return Math.round(avgPageBytes * doc.pages.length + overhead);
    }

    async function runLiveEstimateAndPreview(ctx) {
        const state = ctx.store.get();
        if (state.activeTool !== "compress" || !state.document.isLoaded) return;

        const seq = ++local.estimateSeq;
        local.isEstimating = true;
        updateEstimateBadgeOnly(state);

        try {
            const cfg = getActiveConfig(state);
            const est = await estimateBytesForConfig(state, cfg, ctx);
            if (seq !== local.estimateSeq) return; // Stale race cancelled!

            local.estimatedBytes = est;
            local.isEstimating = false;
            updateEstimateBadgeOnly(ctx.store.get());
            await renderLiveCompareOverlay(ctx);
        } catch (err) {
            if (seq === local.estimateSeq) {
                local.isEstimating = false;
                updateEstimateBadgeOnly(ctx.store.get());
            }
        }
    }

    async function solveTargetSize(ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded) return;

        const opt = state.toolOptions.compress;
        const targetBytes = getTargetSizeBytes(opt);
        if (!targetBytes) {
            local.targetSolvedConfig = null;
            local.targetNote = "";
            ctx.refreshInspector();
            runLiveEstimateAndPreview(ctx);
            return;
        }

        if (doc.fileSize > 0 && targetBytes >= doc.fileSize) {
            local.targetSolvedConfig = null;
            local.targetNote = `ไฟล์ต้นฉบับ (${ctx.pdf.formatFileSize(doc.fileSize)}) เล็กกว่าเป้าหมายอยู่แล้ว`;
            ctx.refreshInspector();
            ctx.showToast(local.targetNote, "info");
            return;
        }

        const seq = ++local.estimateSeq;
        ctx.store.setLoading(true, "กำลังคำนวณค่า DPI/Quality ให้ตรงเป้าหมายขนาดไฟล์...");

        try {
            const budget = targetBytes * 0.94;
            let lo = 0;
            let hi = QUALITY_LADDER.length - 1;
            let bestIdx = -1;
            let bestEst = null;

            while (lo <= hi) {
                const mid = (lo + hi) >> 1;
                const rung = QUALITY_LADDER[mid];
                const testCfg = {
                    dpi: rung.dpi,
                    quality: rung.quality,
                    sharpness: 0.22,
                    useCas: Boolean(opt.useCas),
                    useSharpness: Boolean(opt.useSharpness),
                    useGrayscale: Boolean(opt.useGrayscale),
                    useSizeGuard: Boolean(opt.useSizeGuard)
                };
                const est = await estimateBytesForConfig(state, testCfg, ctx);
                if (seq !== local.estimateSeq) return;

                if (est <= budget) {
                    bestIdx = mid;
                    bestEst = est;
                    hi = mid - 1; // Try higher quality!
                } else {
                    lo = mid + 1; // Need smaller size
                }
            }

            if (bestIdx === -1) {
                const lowest = QUALITY_LADDER[QUALITY_LADDER.length - 1];
                const minEst = await estimateBytesForConfig(state, {
                    dpi: lowest.dpi, quality: lowest.quality, sharpness: 0.22,
                    useCas: Boolean(opt.useCas), useSharpness: Boolean(opt.useSharpness),
                    useGrayscale: Boolean(opt.useGrayscale), useSizeGuard: Boolean(opt.useSizeGuard)
                }, ctx);
                local.targetSolvedConfig = { dpi: lowest.dpi, quality: lowest.quality, ladderIdx: QUALITY_LADDER.length - 1, status: "too_small" };
                local.estimatedBytes = minEst;
                local.targetNote = `เป้าหมายเล็กมาก ต่ำสุดที่ทำได้ ~${ctx.pdf.formatFileSize(minEst)}${opt.useGrayscale ? "" : " (ลองเปิดขาว-ดำเพื่อลดเพิ่ม)"}`;
                ctx.showToast(local.targetNote, "warning", 4200);
            } else {
                const chosen = QUALITY_LADDER[bestIdx];
                local.targetSolvedConfig = { dpi: chosen.dpi, quality: chosen.quality, ladderIdx: bestIdx, status: "ok" };
                local.estimatedBytes = bestEst;
                local.targetNote = `พบค่าที่เหมาะสม: ${chosen.dpi} DPI · คุณภาพ ${Math.round(chosen.quality * 100)}%`;
                ctx.showToast(local.targetNote, "success", 3200);
            }

            ctx.refreshInspector();
            await renderLiveCompareOverlay(ctx);
        } catch (err) {
            ctx.showToast("คำนวณเป้าหมายไม่สำเร็จ: " + (err.message || err), "error");
        } finally {
            ctx.store.setLoading(false);
        }
    }

    function updateEstimateBadgeOnly(state) {
        const estEl = document.getElementById("compressEstValue");
        const saveEl = document.getElementById("compressSavedPill");
        if (!estEl) return;

        if (local.isEstimating) {
            estEl.textContent = "กำลังประเมิน...";
            if (saveEl) saveEl.classList.add("hidden");
            return;
        }
        if (local.estimatedBytes == null) {
            estEl.textContent = "—";
            if (saveEl) saveEl.classList.add("hidden");
            return;
        }

        const orig = state.document.fileSize || 0;
        estEl.textContent = "~" + NS.libs.pdf.formatFileSize(local.estimatedBytes);
        if (saveEl && orig > 0) {
            const pct = Math.round(((orig - local.estimatedBytes) / orig) * 100);
            saveEl.textContent = pct >= 0 ? `-${pct}%` : `+${Math.abs(pct)}%`;
            saveEl.classList.remove("hidden");
        }
    }

    /* ----------------------------------------------------------------------
       0ms PRESS-AND-HOLD LIVE COMPARE OVERLAY ON ACTIVE PAGE
       ---------------------------------------------------------------------- */
    async function renderLiveCompareOverlay(ctx) {
        const state = ctx.store.get();
        if (state.activeTool !== "compress" || !state.document.isLoaded) return;

        const docPagesStack = document.getElementById("docPagesStack");
        if (!docPagesStack) return;

        const pageNum = state.document.activePage || 1;
        const pg = state.document.pages[pageNum - 1];
        if (!pg) return;

        const seq = ++local.previewSeq;
        const cfg = getActiveConfig(state);
        try {
            const res = await renderCompressedPageJpeg(pg, state.document.sources, cfg, ctx);
            if (seq !== local.previewSeq || ctx.store.get().activeTool !== "compress") return;

            local.activePreviewDataUrl = res.dataUrl;
            local.activePreviewPage = pageNum;

            docPagesStack.querySelectorAll(".compress-preview-overlay").forEach((el) => el.remove());
            const unit = docPagesStack.querySelector(`.page-unit[data-page="${pageNum}"]`);
            const sheet = unit && unit.querySelector(".page-sheet");
            if (sheet) {
                const img = document.createElement("img");
                img.className = "compress-preview-overlay";
                img.src = res.dataUrl;
                img.style.opacity = local.isHoldingOriginal ? "0" : "1";
                sheet.appendChild(img);
            }
        } catch (_) {}
    }

    function setHoldCompareOriginal(holding) {
        local.isHoldingOriginal = Boolean(holding);
        document.querySelectorAll(".compress-preview-overlay").forEach((img) => {
            img.style.opacity = local.isHoldingOriginal ? "0" : "1";
        });
        const btn = document.getElementById("compressHoldBtn");
        if (btn) {
            btn.classList.toggle("is-holding", local.isHoldingOriginal);
            btn.innerHTML = local.isHoldingOriginal
                ? `<i class="fa-solid fa-eye"></i> กำลังแสดงต้นฉบับเดิม`
                : `<i class="fa-regular fa-eye"></i> กดค้างเทียบต้นฉบับ (0ms)`;
        }
    }

    function bindHoldCompareButton() {
        const btn = document.getElementById("compressHoldBtn");
        if (!btn || btn.dataset.bound === "1") return;
        btn.dataset.bound = "1";
        btn.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            setHoldCompareOriginal(true);
            try { btn.setPointerCapture(e.pointerId); } catch (_) {}
        });
        const release = () => setHoldCompareOriginal(false);
        btn.addEventListener("pointerup", release);
        btn.addEventListener("pointercancel", release);
        btn.addEventListener("lostpointercapture", release);
    }

    /* ----------------------------------------------------------------------
       FULL COMPRESSION PIPELINE (WITH SIZE GUARD & STRICT TARGET RETRY)
       ---------------------------------------------------------------------- */
    async function buildCompressedPdf(state, cfg, ctx) {
        await ctx.pdf.ensureCoreReady();
        const PDFLib = global.PDFLib;
        const doc = state.document;
        const outDoc = await PDFLib.PDFDocument.create();
        let sizeGuardKept = 0;

        for (let i = 0; i < doc.pages.length; i++) {
            const pg = doc.pages[i];
            ctx.store.setLoading(true, `กำลังบีบอัดหน้า ${i + 1} / ${doc.pages.length}...`);

            const jpegRes = await renderCompressedPageJpeg(pg, doc.sources, cfg, ctx);

            // Per-page Size Guard: compare vs single-page vector copy when applicable
            if (cfg.useSizeGuard && pg.kind === "pdf" && !cfg.useGrayscale) {
                try {
                    const origSingleBytes = await ctx.pdf.synthesizePdfFromPages([pg], doc.sources, {});
                    if (origSingleBytes.byteLength <= jpegRes.bytes.byteLength + 1200) {
                        const tmpLoaded = await PDFLib.PDFDocument.load(origSingleBytes);
                        const [copied] = await outDoc.copyPages(tmpLoaded, [0]);
                        outDoc.addPage(copied);
                        sizeGuardKept++;
                        continue;
                    }
                } catch (_) {
                    // Fall through to JPEG embed
                }
            }

            const embeddedJpg = await outDoc.embedJpg(jpegRes.bytes);
            const newPage = outDoc.addPage([jpegRes.widthPt, jpegRes.heightPt]);
            newPage.drawImage(embeddedJpg, {
                x: 0,
                y: 0,
                width: jpegRes.widthPt,
                height: jpegRes.heightPt
            });
        }

        const finalBytes = await outDoc.save({ useObjectStreams: true });
        return { bytes: finalBytes, sizeGuardKept };
    }

    async function runCompressionExport(ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) return;

        const opt = state.toolOptions.compress;
        const targetBytes = getTargetSizeBytes(opt);

        // If user entered targetSize without clicking solve yet, solve first
        if (targetBytes && !local.targetSolvedConfig) {
            await solveTargetSize(ctx);
        }

        let cfg = getActiveConfig(ctx.store.get());
        const baseName = ctx.pdf.sanitizeFilename(doc.fileName.replace(/\.pdf$/i, ""), "document");
        const outName = `${baseName}_compressed.pdf`;

        ctx.store.setLoading(true, "กำลังเริ่มต้นบีบอัดไฟล์ PDF...");
        try {
            // Reference baseline size (actual live synthesized size if modified, else fileSize)
            const origBytesSize = doc.fileSize || 0;
            let result = await buildCompressedPdf(ctx.store.get(), cfg, ctx);

            // Strict Cap Auto-Retry (up to 2 passes if Target Mode output still exceeds target)
            if (targetBytes && result.bytes.byteLength > targetBytes && local.targetSolvedConfig) {
                let rungIdx = local.targetSolvedConfig.ladderIdx || 0;
                for (let attempt = 1; attempt <= 2 && result.bytes.byteLength > targetBytes; attempt++) {
                    rungIdx = Math.min(QUALITY_LADDER.length - 1, rungIdx + 3);
                    const rung = QUALITY_LADDER[rungIdx];
                    cfg = { ...cfg, dpi: rung.dpi, quality: rung.quality };
                    ctx.store.setLoading(true, `ปรับลดขนาดรอบที่ ${attempt + 1} ให้ไม่เกินเป้าหมาย...`);
                    result = await buildCompressedPdf(ctx.store.get(), cfg, ctx);
                }
            }

            // Whole-Document Size Guard fallback (when not using Grayscale or forced target)
            let fellBackToOrig = false;
            if (cfg.useSizeGuard && !cfg.useGrayscale && origBytesSize > 0 && result.bytes.byteLength >= origBytesSize) {
                const origVecBytes = await ctx.pdf.synthesizePdfFromPages(doc.pages, doc.sources, {});
                if (origVecBytes.byteLength < result.bytes.byteLength) {
                    result.bytes = origVecBytes;
                    fellBackToOrig = true;
                }
            }

            const newSize = result.bytes.byteLength;
            const savedPct = origBytesSize > 0
                ? Math.round(((origBytesSize - newSize) / origBytesSize) * 100)
                : 0;

            ctx.store.setLoading(false);

            const subtitleParts = [
                `${ctx.pdf.formatFileSize(origBytesSize)} → ${ctx.pdf.formatFileSize(newSize)}`,
                savedPct > 0 ? `ลดลง ${savedPct}%` : (fellBackToOrig ? "Size Guard คงต้นฉบับ (เล็กสุดแล้ว)" : "ขนาดใกล้เคียงเดิม")
            ];
            if (result.sizeGuardKept > 0) {
                subtitleParts.push(`Size Guard คงเวกเตอร์ ${result.sizeGuardKept} หน้า`);
            }

            await ctx.openResultModal({
                badge: "COMPRESS PDF RESULT",
                title: "บีบอัดไฟล์ PDF สำเร็จ — ตรวจสอบความคมชัดก่อนดาวน์โหลด",
                subtitle: subtitleParts.join(" · "),
                primaryLabel: `ดาวน์โหลด (${ctx.pdf.formatFileSize(newSize)})`,
                files: [{
                    name: outName,
                    bytes: result.bytes,
                    pageCount: doc.pages.length,
                    rangeLabel: `${doc.pages.length} หน้า · ${cfg.dpi} DPI`
                }],
                onDownloadAll: async (files) => {
                    ctx.pdf.downloadBytes(files[0].bytes, files[0].name, "application/pdf");
                    ctx.showToast(`ดาวน์โหลด ${files[0].name} เรียบร้อย`, "success");
                },
                onApplyToWorkspace: async (file) => {
                    await ctx.loadPdfFromBytes(file.bytes, file.name);
                    ctx.showToast("นำไฟล์ที่บีบอัดแล้วเข้าเอกสารกลางพร้อมทำงานต่อแล้ว", "success");
                }
            });
        } catch (err) {
            ctx.store.setLoading(false);
            console.error("[Compress] Failed:", err);
            ctx.showToast("บีบอัดไฟล์ไม่สำเร็จ: " + (err.message || err), "error", 4500);
        }
    }

    /* ----------------------------------------------------------------------
       EXPORTED TOOL MODULE CONTRACT
       ---------------------------------------------------------------------- */
    NS.tools.compress = {
        id: "compress",
        title: "Compress PDF",
        shortLabel: "บีบอัด",
        tag: "OPTIMIZE SIZE",
        description: "ลดขนาดไฟล์ PDF จากเอกสารกลางล่าสุด พร้อม CAS Supersampling, Target Size Solver และเทียบต้นฉบับ 0ms",
        icon: "fa-solid fa-file-zipper",
        accent: "#059669",
        accentRgb: "5, 150, 105",
        shortcut: "5",
        primaryActionLabel: "เริ่มบีบอัดไฟล์ PDF",
        primaryActionIcon: "fa-solid fa-file-zipper",

        onStandardStageActive(_docPagesStack, ctx) {
            bindHoldCompareButton();
            if (ctx.store.get().document.isLoaded) {
                runLiveEstimateAndPreview(ctx);
            }
        },

        onActivePageChanged(_pageNum, ctx) {
            if (ctx.store.get().activeTool === "compress" && ctx.store.get().document.isLoaded) {
                renderLiveCompareOverlay(ctx);
            }
        },

        onOptionChanged(key, _val, ctx) {
            if (key === "preset" || key === "dpi" || key === "jpegQuality") {
                local.targetSolvedConfig = null;
                local.targetNote = "";
                ctx.store.setToolOption("compress", "targetSize", "", { silent: true });
            }
            if (key === "targetSize" || key === "targetUnit") {
                local.targetSolvedConfig = null;
                local.targetNote = "";
                return;
            }
            bindHoldCompareButton();
            runLiveEstimateAndPreview(ctx);
        },

        onInspectorAction(action, _payload, ctx) {
            if (action === "solveTarget") solveTargetSize(ctx);
            else if (action === "clearTarget") {
                local.targetSolvedConfig = null;
                local.targetNote = "";
                ctx.store.setToolOption("compress", "targetSize", "");
                runLiveEstimateAndPreview(ctx);
            }
        },

        async runPrimaryAction(ctx) {
            await runCompressionExport(ctx);
        },

        renderInspector(state) {
            const opt = state.toolOptions.compress;
            const doc = state.document;
            const origSizeText = doc.isLoaded ? NS.libs.pdf.formatFileSize(doc.fileSize) : "—";
            const estText = local.isEstimating
                ? "กำลังประเมิน..."
                : (local.estimatedBytes != null ? "~" + NS.libs.pdf.formatFileSize(local.estimatedBytes) : "—");
            const savedPct = (doc.isLoaded && doc.fileSize > 0 && local.estimatedBytes != null)
                ? Math.round(((doc.fileSize - local.estimatedBytes) / doc.fileSize) * 100)
                : null;

            setTimeout(bindHoldCompareButton, 0);

            return `
                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-chart-simple"></i> ประเมินขนาดแบบสด</span>
                        ${savedPct != null
                            ? `<span id="compressSavedPill" class="compress-saved-pill">${savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`}</span>`
                            : `<span id="compressSavedPill" class="compress-saved-pill hidden"></span>`
                        }
                    </div>
                    <div class="compress-stat-box">
                        <div class="compress-stat-row">
                            <span style="color:var(--text-secondary)">ขนาดปัจจุบัน</span>
                            <strong class="mono">${origSizeText}</strong>
                        </div>
                        <div class="compress-stat-row">
                            <span style="color:var(--text-secondary)">คาดการณ์หลังบีบ</span>
                            <strong id="compressEstValue" class="mono" style="color:var(--tool-accent)">${estText}</strong>
                        </div>
                    </div>
                    <button id="compressHoldBtn" type="button" class="btn btn-secondary btn-sm btn-block compress-hold-btn" ${!doc.isLoaded ? "disabled" : ""}>
                        <i class="fa-regular fa-eye"></i> กดค้างเทียบต้นฉบับ (0ms)
                    </button>
                </div>

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-gauge-high"></i> ระดับการบีบอัด</span>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        ${PRESETS.map((p) => `
                            <button type="button" class="choice-btn ${!local.targetSolvedConfig && opt.preset === p.id ? "is-active" : ""}" data-set-opt="preset" data-val="${p.id}">
                                <span>${p.label}</span>
                                <small class="mono">${p.desc}</small>
                            </button>
                        `).join("")}
                    </div>
                </div>

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-bullseye"></i> เป้าหมายขนาดไฟล์ (Target Size)</span>
                    </div>
                    <div style="display:flex;gap:6px">
                        <input class="field-input mono" type="number" step="0.1" min="0.1" placeholder="เช่น 2.0" value="${NS.libs.pdf.escapeHtml(opt.targetSize)}" data-opt="targetSize">
                        <select class="field-select mono" style="width:74px;flex-shrink:0" data-opt="targetUnit">
                            <option value="MB" ${opt.targetUnit === "MB" ? "selected" : ""}>MB</option>
                            <option value="KB" ${opt.targetUnit === "KB" ? "selected" : ""}>KB</option>
                        </select>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <button type="button" class="btn btn-tool btn-sm" data-tool-action="solveTarget" ${!doc.isLoaded ? "disabled" : ""}>
                            <i class="fa-solid fa-calculator"></i> คำนวณค่า
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="clearTarget" ${!opt.targetSize && !local.targetSolvedConfig ? "disabled" : ""}>
                            ล้างเป้า
                        </button>
                    </div>
                    ${local.targetNote ? `<div style="font-size:11.5px;color:var(--tool-accent);line-height:1.45">${NS.libs.pdf.escapeHtml(local.targetNote)}</div>` : ""}
                </div>

                ${opt.preset === "custom" ? `
                    <div class="panel-section">
                        <div class="field-group">
                            <label class="field-label"><span>ความละเอียด (DPI)</span><span class="mono">${opt.dpi} DPI</span></label>
                            <input class="field-range" type="range" min="72" max="240" step="6" value="${opt.dpi}" data-opt="dpi" data-type="number">
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>คุณภาพภาพ (JPEG)</span><span class="mono">${opt.jpegQuality}%</span></label>
                            <input class="field-range" type="range" min="30" max="95" step="5" value="${opt.jpegQuality}" data-opt="jpegQuality" data-type="number">
                        </div>
                    </div>
                ` : ""}

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-sparkles"></i> เอนจินเพิ่มความคมชัด</span>
                    </div>
                    <label class="toggle-row">
                        <span>CAS + 2x Supersampling</span>
                        <input type="checkbox" ${opt.useCas ? "checked" : ""} data-opt="useCas" data-type="bool">
                    </label>
                    <label class="toggle-row">
                        <span>Unsharp Mask ตัวอักษร</span>
                        <input type="checkbox" ${opt.useSharpness ? "checked" : ""} data-opt="useSharpness" data-type="bool">
                    </label>
                    <label class="toggle-row">
                        <span>โหมดขาว-ดำ (Grayscale)</span>
                        <input type="checkbox" ${opt.useGrayscale ? "checked" : ""} data-opt="useGrayscale" data-type="bool">
                    </label>
                    <label class="toggle-row">
                        <span>Per-Page Size Guard</span>
                        <input type="checkbox" ${opt.useSizeGuard ? "checked" : ""} data-opt="useSizeGuard" data-type="bool">
                    </label>
                </div>
            `;
        }
    };
})(window);
