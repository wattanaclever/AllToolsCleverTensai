/* ==========================================================================
   APP/JS/TOOLS/SPLIT.JS — Unified Live Split PDF Studio Module
   Operates DIRECTLY on state.document.pages & state.document.sources!
   Sees all merged files, rotations, blank pages & images immediately, can
   trim/keep selected pages in-place to continue in Crop/Edit/Compress, OR
   export split parts as .PDF / .ZIP using the unified synthesizer.
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.tools = NS.tools || {};

    const SPLIT_MODES = [
        { id: "select", label: "เลือกหน้า", desc: "คลิก/พิมพ์ช่วง", icon: "fa-solid fa-check-double" },
        { id: "cutPoints", label: "จุดตัดกรรไกร", desc: "ตัดแบ่งเป็นชุด", icon: "fa-solid fa-scissors" },
        { id: "everyN", label: "ทีละ N หน้า", desc: "แบ่งเท่ากัน", icon: "fa-solid fa-table-columns" },
        { id: "all", label: "แยกทุกหน้า", desc: "1 หน้า = 1 ไฟล์", icon: "fa-solid fa-file-zipper" }
    ];

    const PART_COLORS = [
        "#D97706", "#6366F1", "#059669", "#E11D48",
        "#0284C7", "#9333EA", "#0D9488", "#EA580C"
    ];

    const local = {
        lastClickedPage: null,
        observer: null
    };

    /* ----------------------------------------------------------------------
       PART COMPUTATION FOR ALL 4 SPLIT MODES (ON UNIFIED state.document.pages)
       ---------------------------------------------------------------------- */
    function computePartGroups(state) {
        const doc = state.document;
        const opt = state.toolOptions.split;
        const total = doc.pageCount || 0;
        if (!doc.isLoaded || total === 0) return [];

        const baseName = NS.libs.pdf.sanitizeFilename(opt.outputName, "Split_Document").replace(/\.(pdf|zip)$/i, "");
        const padWidth = String(total).length;
        const pad = (n) => String(n).padStart(Math.max(2, padWidth), "0");

        if (opt.mode === "select") {
            const pages = Array.from(new Set(opt.selectedPages || []))
                .filter((p) => p >= 1 && p <= total)
                .sort((a, b) => a - b);
            if (!pages.length) return [];

            if (opt.customOutput === "zip" && pages.length > 1) {
                return pages.map((p, idx) => ({
                    partIndex: idx,
                    color: PART_COLORS[idx % PART_COLORS.length],
                    pages: [p],
                    rangeLabel: `หน้า ${p}`,
                    name: `${baseName}_page_${pad(p)}.pdf`
                }));
            }

            return [{
                partIndex: 0,
                color: PART_COLORS[0],
                pages,
                rangeLabel: `หน้า ${NS.libs.pdf.formatPageRange(pages)}`,
                name: `${baseName}.pdf`
            }];
        }

        if (opt.mode === "cutPoints") {
            const cuts = Array.from(new Set(opt.cutPoints || []))
                .filter((c) => c >= 1 && c < total)
                .sort((a, b) => a - b);

            const groups = [];
            let start = 1;
            const boundaries = cuts.concat([total]);
            boundaries.forEach((end, idx) => {
                const pages = [];
                for (let p = start; p <= end; p++) pages.push(p);
                groups.push({
                    partIndex: idx,
                    color: PART_COLORS[idx % PART_COLORS.length],
                    pages,
                    rangeLabel: start === end ? `หน้า ${start}` : `หน้า ${start}-${end}`,
                    name: boundaries.length === 1
                        ? `${baseName}.pdf`
                        : `${baseName}_part_${pad(idx + 1)}_p${start}-${end}.pdf`
                });
                start = end + 1;
            });
            return groups;
        }

        if (opt.mode === "everyN") {
            const chunk = Math.max(1, Math.min(total, Math.floor(Number(opt.everyN) || 1)));
            const groups = [];
            let idx = 0;
            for (let start = 1; start <= total; start += chunk) {
                const end = Math.min(total, start + chunk - 1);
                const pages = [];
                for (let p = start; p <= end; p++) pages.push(p);
                groups.push({
                    partIndex: idx,
                    color: PART_COLORS[idx % PART_COLORS.length],
                    pages,
                    rangeLabel: start === end ? `หน้า ${start}` : `หน้า ${start}-${end}`,
                    name: `${baseName}_part_${pad(idx + 1)}_p${start}-${end}.pdf`
                });
                idx++;
            }
            return groups;
        }

        // mode === 'all'
        const groups = [];
        for (let p = 1; p <= total; p++) {
            groups.push({
                partIndex: p - 1,
                color: PART_COLORS[(p - 1) % PART_COLORS.length],
                pages: [p],
                rangeLabel: `หน้า ${p}`,
                name: total === 1 ? `${baseName}.pdf` : `${baseName}_page_${pad(p)}.pdf`
            });
        }
        return groups;
    }

    function buildPageToPartMap(groups) {
        const map = new Map();
        groups.forEach((g) => g.pages.forEach((p) => map.set(p, g)));
        return map;
    }

    /* ----------------------------------------------------------------------
       SELECTION, CUT-POINTS & LIVE IN-PLACE TRIM (UNIFIED HISTORY)
       ---------------------------------------------------------------------- */
    function setSelectedPages(nextArr, ctx, label) {
        const total = ctx.store.get().document.pageCount || 0;
        const clean = Array.from(new Set(nextArr.filter((p) => p >= 1 && p <= total))).sort((a, b) => a - b);
        ctx.store.mutateSplitMarks((opt) => {
            opt.selectedPages = clean;
            opt.customRange = ctx.pdf.formatPageRange(clean);
        }, label || "เลือกหน้าเอกสาร");
    }

    function toggleSelectPage(pageNum, isShift, ctx) {
        const cur = new Set(ctx.store.get().toolOptions.split.selectedPages || []);
        if (isShift && local.lastClickedPage != null) {
            const lo = Math.min(local.lastClickedPage, pageNum);
            const hi = Math.max(local.lastClickedPage, pageNum);
            for (let p = lo; p <= hi; p++) cur.add(p);
        } else {
            if (cur.has(pageNum)) cur.delete(pageNum);
            else cur.add(pageNum);
        }
        local.lastClickedPage = pageNum;
        setSelectedPages(Array.from(cur), ctx, `เลือก/ยกเลิกหน้า ${pageNum}`);
    }

    function applySelectPreset(preset, ctx) {
        const state = ctx.store.get();
        const total = state.document.pageCount || 0;
        if (!total) return;

        const curSet = new Set(state.toolOptions.split.selectedPages || []);
        const next = [];
        const half = Math.ceil(total / 2);

        for (let p = 1; p <= total; p++) {
            if (preset === "all") next.push(p);
            else if (preset === "odd" && p % 2 === 1) next.push(p);
            else if (preset === "even" && p % 2 === 0) next.push(p);
            else if (preset === "invert" && !curSet.has(p)) next.push(p);
            else if (preset === "firstHalf" && p <= half) next.push(p);
            else if (preset === "secondHalf" && p > half) next.push(p);
        }
        setSelectedPages(next, ctx, "เลือกหน้าตามชุดคำสั่ง");
    }

    function toggleCutPoint(afterPage, ctx) {
        const total = ctx.store.get().document.pageCount || 0;
        if (afterPage < 1 || afterPage >= total) return;

        ctx.store.mutateSplitMarks((opt) => {
            const cur = new Set(opt.cutPoints || []);
            if (cur.has(afterPage)) cur.delete(afterPage);
            else cur.add(afterPage);
            opt.cutPoints = Array.from(cur).sort((a, b) => a - b);
        }, `สลับจุดตัดหลังหน้า ${afterPage}`);
    }

    function clearCutPoints(ctx) {
        if (!(ctx.store.get().toolOptions.split.cutPoints || []).length) return;
        ctx.store.mutateSplitMarks((opt) => {
            opt.cutPoints = [];
        }, "ล้างรอยตัดทั้งหมด");
        ctx.showToast("ล้างรอยตัดทั้งหมดแล้ว", "info", 1800);
    }

    /**
     * In-place live trim: keeps ONLY selected pages in state.document.pages
     * so user can immediately continue into Edit / Crop / Compress / Merge!
     */
    function keepSelectedInWorkspace(ctx) {
        const state = ctx.store.get();
        const selected = Array.from(new Set(state.toolOptions.split.selectedPages || []))
            .filter((p) => p >= 1 && p <= state.document.pageCount)
            .sort((a, b) => a - b);

        if (!selected.length) {
            ctx.showToast("กรุณาเลือกอย่างน้อย 1 หน้าก่อน", "warning");
            return;
        }
        if (selected.length === state.document.pageCount) {
            ctx.showToast("เลือกครบทุกหน้าอยู่แล้ว", "info");
            return;
        }

        ctx.store.mutatePages((pages) => {
            return selected.map((pNum) => pages[pNum - 1]).filter(Boolean);
        }, `ตัดเก็บเฉพาะ ${selected.length} หน้าที่เลือก`);

        // Clear selection after trim
        ctx.store.setToolOption("split", "selectedPages", [], { silent: true });
        ctx.store.setToolOption("split", "customRange", "", { silent: true });
        ctx.store.notifyToolStage();
        ctx.showToast(`ตัดเอกสารกลางเหลือ ${selected.length} หน้าแล้ว — สลับไปใช้ฟีเจอร์อื่นต่อได้ทันที (Ctrl+Z ย้อนกลับได้)`, "success", 3600);
    }

    /**
     * In-place delete: removes selected pages from state.document.pages.
     */
    function removeSelectedFromWorkspace(ctx) {
        const state = ctx.store.get();
        const delSet = new Set(state.toolOptions.split.selectedPages || []);
        if (!delSet.size) {
            ctx.showToast("กรุณาเลือกหน้าที่ต้องการลบออกก่อน", "warning");
            return;
        }
        if (delSet.size >= state.document.pageCount) {
            ctx.showToast("ไม่สามารถลบทุกหน้าได้ (ต้องเหลืออย่างน้อย 1 หน้า)", "warning");
            return;
        }

        ctx.store.mutatePages((pages) => {
            return pages.filter((_, idx) => !delSet.has(idx + 1));
        }, `ลบ ${delSet.size} หน้าที่เลือกออกจากเอกสาร`);

        ctx.store.setToolOption("split", "selectedPages", [], { silent: true });
        ctx.store.setToolOption("split", "customRange", "", { silent: true });
        ctx.store.notifyToolStage();
        ctx.showToast(`ลบ ${delSet.size} หน้าออกจากเอกสารกลางแล้ว (Ctrl+Z ย้อนกลับได้)`, "info", 2800);
    }

    /* ----------------------------------------------------------------------
       LIVE UNIFIED EXTRACTION & ZIP EXPORT
       ---------------------------------------------------------------------- */
    async function extractSinglePageDownload(pageNum, ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        const pageItem = doc.pages[pageNum - 1];
        if (!doc.isLoaded || !pageItem) return;

        ctx.store.setLoading(true, `กำลังแยกหน้า ${pageNum}...`);
        try {
            const bytes = await ctx.pdf.synthesizePdfFromPages([pageItem], doc.sources, {
                normalizeA4: state.toolOptions.merge.normalizeA4
            });
            const base = ctx.pdf.sanitizeFilename(doc.fileName.replace(/\.pdf$/i, ""), "document");
            ctx.pdf.downloadBytes(bytes, `${base}_page_${pageNum}.pdf`, "application/pdf");
            ctx.showToast(`ดาวน์โหลดหน้า ${pageNum} เรียบร้อย`, "success", 2200);
        } catch (err) {
            ctx.showToast("แยกหน้าไม่สำเร็จ: " + (err.message || err), "error");
        } finally {
            ctx.store.setLoading(false);
        }
    }

    async function runSplitExport(ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) {
            ctx.showToast("กรุณาเปิดไฟล์ PDF ก่อนทำการแยกหน้า", "warning");
            return;
        }

        const groups = computePartGroups(state);
        if (!groups.length) {
            ctx.showToast("กรุณาเลือกอย่างน้อย 1 หน้าที่ต้องการแยกออก", "warning");
            return;
        }

        const opt = state.toolOptions.split;
        const mergeOpt = state.toolOptions.merge;
        const baseName = ctx.pdf.sanitizeFilename(opt.outputName, "Split_Document").replace(/\.(pdf|zip)$/i, "");

        ctx.store.setLoading(true, `กำลังสร้างไฟล์ผลลัพธ์ ${groups.length} ชุดจากเอกสารกลาง...`);
        try {
            const builtFiles = [];
            for (let i = 0; i < groups.length; i++) {
                const g = groups[i];
                const sliceItems = g.pages.map((p) => doc.pages[p - 1]).filter(Boolean);
                const bytes = await ctx.pdf.synthesizePdfFromPages(sliceItems, doc.sources, {
                    normalizeA4: mergeOpt.normalizeA4,
                    addPageNumbers: mergeOpt.addPageNumbers,
                    pageNumberPos: mergeOpt.pageNumberPos
                });

                builtFiles.push({
                    name: g.name,
                    bytes,
                    pageCount: sliceItems.length,
                    rangeLabel: g.rangeLabel
                });
            }

            ctx.store.setLoading(false);

            const isZip = builtFiles.length > 1;
            const primaryLabel = isZip
                ? `ดาวน์โหลดทั้งหมดเป็น .ZIP (${builtFiles.length} ไฟล์)`
                : "ดาวน์โหลดไฟล์ที่แยก (.PDF)";

            await ctx.openResultModal({
                badge: "SPLIT PDF RESULT",
                title: isZip ? `แยกเอกสารเป็น ${builtFiles.length} ไฟล์เรียบร้อย` : "แยกหน้าเอกสารเรียบร้อย",
                subtitle: isZip ? `${baseName}.zip · แยกจาก ${doc.fileName}` : `${builtFiles[0].name} · ${builtFiles[0].rangeLabel}`,
                primaryLabel,
                files: builtFiles,
                onDownloadAll: async (files) => {
                    if (files.length === 1) {
                        ctx.pdf.downloadBytes(files[0].bytes, files[0].name, "application/pdf");
                        ctx.showToast(`ดาวน์โหลด ${files[0].name} เรียบร้อย`, "success");
                        return;
                    }

                    ctx.store.setLoading(true, "กำลังบีบอัดไฟล์ทั้งหมดเป็น .ZIP...");
                    try {
                        await ctx.cdn.ensureJSZip();
                        const zip = new global.JSZip();
                        files.forEach((f) => zip.file(f.name, f.bytes));
                        const zipBytes = await zip.generateAsync({
                            type: "uint8array",
                            compression: "DEFLATE",
                            compressionOptions: { level: 6 }
                        });
                        ctx.pdf.downloadBytes(zipBytes, `${baseName}.zip`, "application/zip");
                        ctx.showToast(`ดาวน์โหลด ${baseName}.zip (${files.length} ไฟล์) เรียบร้อย`, "success");
                    } catch (zipErr) {
                        ctx.showToast("สร้างไฟล์ ZIP ไม่สำเร็จ: " + (zipErr.message || zipErr), "error");
                    } finally {
                        ctx.store.setLoading(false);
                    }
                },
                onApplyToWorkspace: async (file) => {
                    await ctx.loadPdfFromBytes(file.bytes, file.name);
                    ctx.showToast(`เปิด ${file.name} เป็นเอกสารกลางพร้อมทำต่อในทุกโหมดแล้ว`, "success");
                }
            });
        } catch (err) {
            ctx.store.setLoading(false);
            console.error("[Split] Export failed:", err);
            ctx.showToast("แยกไฟล์ไม่สำเร็จ: " + (err.message || err), "error", 4500);
        }
    }

    /* ----------------------------------------------------------------------
       INTERACTIVE CENTER STAGE RENDERER
       ---------------------------------------------------------------------- */
    function disconnectObserver() {
        if (local.observer) {
            local.observer.disconnect();
            local.observer = null;
        }
    }

    function bindStageEvents(container, ctx) {
        container.onclick = (e) => {
            if (e.target.closest("[data-expand-page]")) return;

            const sizeBtn = e.target.closest("[data-split-grid-size]");
            if (sizeBtn) {
                ctx.store.setToolOption("split", "gridSize", sizeBtn.getAttribute("data-split-grid-size"));
                ctx.store.notifyToolStage();
                return;
            }

            const singleDl = e.target.closest("[data-split-dl-page]");
            if (singleDl) {
                e.stopPropagation();
                extractSinglePageDownload(Number(singleDl.getAttribute("data-split-dl-page")), ctx);
                return;
            }

            const cutBtn = e.target.closest("[data-cut-after]");
            if (cutBtn) {
                e.stopPropagation();
                toggleCutPoint(Number(cutBtn.getAttribute("data-cut-after")), ctx);
                return;
            }

            const card = e.target.closest("[data-split-page]");
            if (card) {
                const pageNum = Number(card.getAttribute("data-split-page"));
                const mode = ctx.store.get().toolOptions.split.mode;
                if (mode === "select") {
                    toggleSelectPage(pageNum, e.shiftKey, ctx);
                } else if (mode === "cutPoints") {
                    toggleCutPoint(pageNum, ctx);
                }
            }
        };
    }

    function observeSplitCanvases(container, ctx) {
        disconnectObserver();
        const rootViewport = document.getElementById("stageViewport");

        local.observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const canvas = entry.target;
                if (canvas.dataset.done === "1") return;
                canvas.dataset.done = "1";

                const pNum = Number(canvas.getAttribute("data-split-canvas"));
                const doc = ctx.store.get().document;
                const pg = doc.pages[pNum - 1];
                if (!pg || pg.kind === "blank") return;

                const eff = ctx.pdf.getEffectivePageSize(pg);
                const scale = Math.min(0.65, 280 / Math.max(120, eff.width));
                ctx.pdf.renderUnifiedPageToCanvas(pg, doc.sources, canvas, scale, 1.5).catch(() => {});
            });
        }, {
            root: rootViewport,
            rootMargin: "320px 0px"
        });

        container.querySelectorAll("[data-split-canvas]").forEach((cv) => local.observer.observe(cv));
    }

    /* ----------------------------------------------------------------------
       EXPORTED TOOL MODULE CONTRACT
       ---------------------------------------------------------------------- */
    NS.tools.split = {
        id: "split",
        title: "Split PDF",
        shortLabel: "แยกหน้า",
        tag: "EXTRACT & CUT",
        description: "เลือกตัดเก็บหน้าในเอกสารกลางเพื่อทำงานต่อทันที หรือแยกออกเป็นหลายไฟล์ (.PDF / .ZIP)",
        icon: "fa-solid fa-scissors",
        accent: "#D97706",
        accentRgb: "217, 119, 6",
        shortcut: "3",
        primaryActionLabel: "แยกไฟล์และส่งออก",
        primaryActionIcon: "fa-solid fa-scissors",

        usesCustomStage(state) {
            return state.document.isLoaded;
        },

        canRunPrimaryAction(state) {
            return state.document.isLoaded && computePartGroups(state).length > 0;
        },

        getPrimaryActionLabel(state) {
            if (!state.document.isLoaded) return "แยกไฟล์และส่งออก";
            const groups = computePartGroups(state);
            if (!groups.length) return "เลือกหน้าที่ต้องการแยก";
            return groups.length === 1
                ? `แยกออกเป็น 1 PDF (${groups[0].pages.length} หน้า)`
                : `แยกและตรวจสอบ (${groups.length} ไฟล์)`;
        },

        onOptionChanged(key, val, ctx) {
            const state = ctx.store.get();
            if (key === "customRange") {
                const parsed = ctx.pdf.parsePageRange(val, state.document.pageCount);
                setSelectedPages(parsed, ctx, "ระบุช่วงหน้า");
                return;
            }
            if (key === "everyN") {
                const total = Math.max(1, state.document.pageCount || 1);
                const clamped = Math.max(1, Math.min(total, Math.floor(Number(val) || 1)));
                ctx.store.setToolOption("split", "everyN", clamped, { silent: true });
            }
            if (key === "mode" || key === "everyN" || key === "customOutput" || key === "gridSize") {
                ctx.store.notifyToolStage();
            }
        },

        onLiveInput(key, val, ctx) {
            if (key === "customRange") {
                const state = ctx.store.get();
                const parsed = ctx.pdf.parsePageRange(val, state.document.pageCount);
                ctx.store.setToolOption("split", "selectedPages", parsed, { silent: true });
                ctx.refreshToolStage();
                const btn = document.getElementById("inspectorPrimaryBtn");
                if (btn) {
                    const groups = computePartGroups(ctx.store.get());
                    btn.disabled = groups.length === 0;
                    const label = this.getPrimaryActionLabel(ctx.store.get());
                    btn.innerHTML = `<i class="${this.primaryActionIcon}"></i><span>${ctx.pdf.escapeHtml(label)}</span>`;
                }
            }
        },

        onInspectorAction(action, payload, ctx) {
            if (action === "preset") applySelectPreset(payload, ctx);
            else if (action === "clearCuts") clearCutPoints(ctx);
            else if (action === "keepSelected") keepSelectedInWorkspace(ctx);
            else if (action === "removeSelected") removeSelectedFromWorkspace(ctx);
            else if (action === "stepEveryN") {
                const state = ctx.store.get();
                const cur = Number(state.toolOptions.split.everyN) || 1;
                const next = Math.max(1, Math.min(Math.max(1, state.document.pageCount || 1), cur + Number(payload)));
                ctx.store.setToolOption("split", "everyN", next);
                ctx.store.notifyToolStage();
            }
        },

        async runPrimaryAction(ctx) {
            await runSplitExport(ctx);
        },

        renderStage(container, ctx) {
            const state = ctx.store.get();
            const doc = state.document;
            if (!doc.isLoaded) return;

            const opt = state.toolOptions.split;
            const groups = computePartGroups(state);
            const pagePartMap = buildPageToPartMap(groups);
            const selectedSet = new Set(opt.selectedPages || []);
            const cutSet = new Set(opt.cutPoints || []);

            let hintText = "";
            if (opt.mode === "select") {
                hintText = `เลือกไว้ ${selectedSet.size} / ${doc.pageCount} หน้า (คลิกเลือก หรือ Shift+คลิก เลือกเป็นช่วง)`;
            } else if (opt.mode === "cutPoints") {
                hintText = `จุดตัด ${cutSet.size} จุด → แบ่งออกเป็น ${groups.length} ไฟล์ (คลิกการ์ดหรือปุ่มกรรไกรเพื่อตัดหลังหน้านั้น)`;
            } else if (opt.mode === "everyN") {
                hintText = `แบ่งชุดละ ${opt.everyN} หน้า → ได้ทั้งหมด ${groups.length} ไฟล์`;
            } else {
                hintText = `แยกทุกหน้าเป็นไฟล์เดี่ยว → ได้ทั้งหมด ${groups.length} ไฟล์ (.zip)`;
            }

            const cardsHtml = doc.pages.map((pg, idx) => {
                const p = idx + 1;
                const part = pagePartMap.get(p);
                const isSelected = opt.mode === "select" && selectedSet.has(p);
                const isPartColored = opt.mode !== "select" && Boolean(part);
                const isCutAfter = opt.mode === "cutPoints" && cutSet.has(p);
                const partColor = part ? part.color : "";
                const eff = ctx.pdf.getEffectivePageSize(pg);

                const cardClasses = [
                    "studio-page-card",
                    isSelected ? "is-selected" : "",
                    isPartColored ? "is-part-colored" : ""
                ].filter(Boolean).join(" ");

                return `
                    <article class="${cardClasses}"
                        style="${isPartColored ? `--part-color:${partColor}` : ""}"
                        data-split-page="${p}"
                        data-scroll-page="${p}">
                        <div class="card-head">
                            <span class="mono" style="font-weight:700">หน้า ${p}${eff.rotation ? ` (${eff.rotation}°)` : ""}</span>
                            ${isPartColored
                                ? `<span class="part-badge" style="background:${partColor}">Part ${part.partIndex + 1}</span>`
                                : `<span class="mono" style="color:var(--text-muted)">${ctx.pdf.ptToMm(eff.width)}×${ctx.pdf.ptToMm(eff.height)}</span>`
                            }
                        </div>

                        <div class="card-preview-box">
                            ${opt.mode === "select"
                                ? `<span class="select-check-badge"><i class="fa-solid ${isSelected ? "fa-check" : "fa-plus"}"></i></span>`
                                : ""
                            }
                            <div class="card-canvas-wrap">
                                ${pg.kind === "blank"
                                    ? `<div class="card-blank-placeholder"><i class="fa-regular fa-file" style="font-size:22px"></i><span>A4 BLANK</span></div>`
                                    : `<canvas data-split-canvas="${p}"></canvas>`
                                }
                            </div>
                        </div>

                        <div class="card-foot">
                            <div class="card-foot-meta">
                                <span class="mono truncate" style="font-size:10.5px;color:var(--text-secondary)">
                                    ${opt.mode === "select" ? (isSelected ? "เลือกแล้ว" : "คลิกเพื่อเลือก") : (part ? part.rangeLabel : "")}
                                </span>
                                <div class="card-foot-actions">
                                    <button type="button" class="card-mini-btn" data-expand-page="${p}" title="ขยายดูหน้า ${p} เต็มจอ">
                                        <i class="fa-solid fa-expand"></i>
                                    </button>
                                    <button type="button" class="card-mini-btn" data-split-dl-page="${p}" title="ดาวน์โหลดเฉพาะหน้า ${p} (.pdf)">
                                        <i class="fa-solid fa-download"></i>
                                    </button>
                                </div>
                            </div>
                            ${opt.mode === "cutPoints" && p < doc.pageCount ? `
                                <button type="button" class="cut-toggle-btn ${isCutAfter ? "is-cut" : ""}" data-cut-after="${p}">
                                    <i class="fa-solid fa-scissors"></i>
                                    <span>${isCutAfter ? `ตัดหลังหน้า ${p} แล้ว` : `ตัดหลังหน้า ${p}`}</span>
                                </button>
                            ` : ""}
                        </div>
                    </article>
                `;
            });

            container.innerHTML = `
                <div class="tool-stage-bar">
                    <div class="tool-stage-bar-group">
                        <span style="font-size:12.5px;font-weight:600">${ctx.pdf.escapeHtml(hintText)}</span>
                    </div>
                    <div class="tool-stage-bar-group">
                        <div class="grid-size-pill" title="ขนาดการ์ดหน้า">
                            <button type="button" class="${opt.gridSize === "sm" ? "is-active" : ""}" data-split-grid-size="sm">S</button>
                            <button type="button" class="${(opt.gridSize || "md") === "md" ? "is-active" : ""}" data-split-grid-size="md">M</button>
                            <button type="button" class="${opt.gridSize === "lg" ? "is-active" : ""}" data-split-grid-size="lg">L</button>
                        </div>
                    </div>
                </div>
                <div class="studio-card-grid size-${opt.gridSize || "md"}">
                    ${cardsHtml.join("")}
                </div>
            `;

            bindStageEvents(container, ctx);
            observeSplitCanvases(container, ctx);
        },

        renderInspector(state) {
            const opt = state.toolOptions.split;
            const doc = state.document;
            const groups = computePartGroups(state);
            const ext = groups.length > 1 ? ".zip" : ".pdf";
            const selCount = (opt.selectedPages || []).length;

            let modeControlsHtml = "";
            if (opt.mode === "select") {
                modeControlsHtml = `
                    <div class="panel-section">
                        <div class="panel-section-head">
                            <span class="panel-section-title"><i class="fa-solid fa-list-check"></i> ช่วงหน้าที่ต้องการ</span>
                            <span class="mono" style="font-size:11px;color:var(--tool-accent);font-weight:700">${selCount}/${doc.pageCount}</span>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>พิมพ์ช่วงหน้า (Sync 2 ทาง)</span><span class="mono">เช่น 1, 3-5</span></label>
                            <input class="field-input mono" type="text" placeholder="1-3, 5, 8" value="${NS.libs.pdf.escapeHtml(opt.customRange)}" data-opt="customRange" data-live-input="1">
                        </div>
                        <div class="seg-grid seg-grid-4">
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="preset" data-payload="all">ทั้งหมด</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="preset" data-payload="none">ล้าง</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="preset" data-payload="invert">สลับ</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="preset" data-payload="odd">คี่</button>
                        </div>
                        <div class="seg-grid seg-grid-3">
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="preset" data-payload="even">คู่</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="preset" data-payload="firstHalf">ครึ่งแรก</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="preset" data-payload="secondHalf">ครึ่งหลัง</button>
                        </div>

                        <div style="padding-top:6px;border-top:1px solid var(--border-color);display:flex;flex-direction:column;gap:6px">
                            <button type="button" class="btn btn-secondary btn-sm btn-block" data-tool-action="keepSelected" ${selCount === 0 ? "disabled" : ""}>
                                <i class="fa-solid fa-filter"></i> เก็บเฉพาะ ${selCount} หน้านี้ (ทำต่อในโหมดอื่น)
                            </button>
                            <button type="button" class="btn btn-ghost btn-sm btn-block" style="color:var(--color-danger)" data-tool-action="removeSelected" ${selCount === 0 ? "disabled" : ""}>
                                <i class="fa-solid fa-trash-can"></i> ลบ ${selCount} หน้านี้ออกจากเอกสาร
                            </button>
                        </div>

                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="choice-btn ${opt.customOutput === "single" ? "is-active" : ""}" data-set-opt="customOutput" data-val="single">ส่งออก 1 PDF</button>
                            <button type="button" class="choice-btn ${opt.customOutput === "zip" ? "is-active" : ""}" data-set-opt="customOutput" data-val="zip">ส่งออกเป็น ZIP</button>
                        </div>
                    </div>
                `;
            } else if (opt.mode === "cutPoints") {
                modeControlsHtml = `
                    <div class="panel-section">
                        <div class="panel-section-head">
                            <span class="panel-section-title"><i class="fa-solid fa-scissors"></i> จุดตัดกรรไกร</span>
                            <span class="mono" style="font-size:11px;color:var(--tool-accent);font-weight:700">${(opt.cutPoints || []).length} จุด → ${groups.length} ไฟล์</span>
                        </div>
                        <div style="font-size:12px;color:var(--text-secondary)">
                            คลิกการ์ดหน้าหรือปุ่ม <strong>ตัดหลังหน้า</strong> บนเวทีกลางเพื่อแบ่งเอกสารออกเป็นหลายชุดแยกสีอัตโนมัติ
                        </div>
                        <button type="button" class="btn btn-secondary btn-sm btn-block" data-tool-action="clearCuts" ${(opt.cutPoints || []).length === 0 ? "disabled" : ""}>
                            <i class="fa-solid fa-rotate-left"></i> ล้างรอยตัดทั้งหมด
                        </button>
                    </div>
                `;
            } else if (opt.mode === "everyN") {
                modeControlsHtml = `
                    <div class="panel-section">
                        <div class="panel-section-head">
                            <span class="panel-section-title"><i class="fa-solid fa-table-columns"></i> จำนวนหน้าต่อไฟล์</span>
                            <span class="mono" style="font-size:11px;color:var(--tool-accent);font-weight:700">${groups.length} ไฟล์</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px">
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="stepEveryN" data-payload="-1"><i class="fa-solid fa-minus"></i></button>
                            <input class="field-input mono" style="text-align:center" type="number" min="1" max="${Math.max(1, doc.pageCount || 999)}" value="${opt.everyN}" data-opt="everyN" data-type="number">
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="stepEveryN" data-payload="1"><i class="fa-solid fa-plus"></i></button>
                        </div>
                    </div>
                `;
            } else {
                modeControlsHtml = `
                    <div class="panel-section">
                        <div class="panel-section-head">
                            <span class="panel-section-title"><i class="fa-solid fa-file-zipper"></i> แยกทุกหน้าเป็นไฟล์เดี่ยว</span>
                        </div>
                        <div style="font-size:12px;color:var(--text-secondary)">
                            ${doc.isLoaded
                                ? `จะแยกออกเป็นทั้งหมด <strong class="mono">${doc.pageCount}</strong> ไฟล์ แล้วรวมเป็น <code>.zip</code> ให้ดาวน์โหลดครั้งเดียว`
                                : "เปิดไฟล์ PDF เพื่อเริ่มแยกหน้า"}
                        </div>
                    </div>
                `;
            }

            return `
                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-diagram-project"></i> โหมดการแยกหน้า</span>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        ${SPLIT_MODES.map((m) => `
                            <button type="button" class="choice-btn ${opt.mode === m.id ? "is-active" : ""}" data-set-opt="mode" data-val="${m.id}">
                                <i class="${m.icon}"></i>
                                <span>${m.label}</span>
                                <small>${m.desc}</small>
                            </button>
                        `).join("")}
                    </div>
                </div>

                ${modeControlsHtml}

                <div class="panel-section">
                    <div class="field-group">
                        <label class="field-label"><span>ชื่อไฟล์ผลลัพธ์</span><span class="mono">${ext}</span></label>
                        <input class="field-input" type="text" value="${NS.libs.pdf.escapeHtml(opt.outputName)}" data-opt="outputName">
                    </div>
                </div>
            `;
        }
    };
})(window);
