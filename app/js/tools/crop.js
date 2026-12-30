/* ==========================================================================
   APP/JS/TOOLS/CROP.JS — Full Live Crop & Rotate PDF Studio Module
   Operates DIRECTLY on state.document.pages (rotation + normalized crop).
   Every crop or rotation updates the shared live document immediately and
   propagates to Edit, Merge, Split, Compress, Print, and Vector PDF Export!
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.tools = NS.tools || {};

    const UNIT_FACTORS = {
        mm: 25.4 / 72,
        cm: 2.54 / 72,
        in: 1 / 72,
        pt: 1,
        px: 96 / 72
    };

    const UNIT_DECIMALS = { mm: 1, cm: 2, in: 2, pt: 0, px: 0 };

    const RATIOS = [
        { id: "free", label: "อิสระ", val: null },
        { id: "a4-portrait", label: "A4 ตั้ง", val: 210 / 297 },
        { id: "a4-landscape", label: "A4 นอน", val: 297 / 210 },
        { id: "1:1", label: "1:1", val: 1 }
    ];

    const local = {
        // Active uncommitted draft crop box on one page: { pageNum, x, y, w, h } normalized 0..1
        draft: null,
        drag: null
    };

    function ptToUnit(pt, unit) {
        const f = UNIT_FACTORS[unit] || UNIT_FACTORS.mm;
        return pt * f;
    }

    function unitToPt(val, unit) {
        const f = UNIT_FACTORS[unit] || UNIT_FACTORS.mm;
        return val / f;
    }

    function fmtUnit(pt, unit) {
        const dec = UNIT_DECIMALS[unit] != null ? UNIT_DECIMALS[unit] : 1;
        return ptToUnit(pt, unit).toFixed(dec);
    }

    function getTargetIndices(state) {
        const doc = state.document;
        const opt = state.toolOptions.crop;
        if (!doc.isLoaded || !doc.pages.length) return [];

        if (opt.scope === "all") {
            return doc.pages.map((_, idx) => idx);
        }
        if (opt.scope === "custom") {
            const parsed = NS.libs.pdf.parsePageRange(opt.customRange, doc.pageCount);
            return parsed.map((p) => p - 1);
        }
        // current
        const idx = Math.max(0, Math.min(doc.pages.length - 1, (doc.activePage || 1) - 1));
        return [idx];
    }

    function getActivePageEffectiveSize(state, pageNum) {
        const doc = state.document;
        const idx = Math.max(0, Math.min(doc.pages.length - 1, (pageNum || doc.activePage || 1) - 1));
        const pg = doc.pages[idx];
        return NS.libs.pdf.getEffectivePageSize(pg);
    }

    function syncMarginInputsFromDraft(state) {
        const opt = state.toolOptions.crop;
        if (!local.draft || !state.document.isLoaded) {
            opt.margins = { top: 0, right: 0, bottom: 0, left: 0 };
            return;
        }
        const eff = getActivePageEffectiveSize(state, local.draft.pageNum);
        const u = opt.unit || "mm";
        const dec = UNIT_DECIMALS[u] != null ? UNIT_DECIMALS[u] : 1;
        opt.margins = {
            top: Number(ptToUnit(local.draft.y * eff.height, u).toFixed(dec)),
            bottom: Number(ptToUnit((1 - (local.draft.y + local.draft.h)) * eff.height, u).toFixed(dec)),
            left: Number(ptToUnit(local.draft.x * eff.width, u).toFixed(dec)),
            right: Number(ptToUnit((1 - (local.draft.x + local.draft.w)) * eff.width, u).toFixed(dec))
        };
    }

    /* ----------------------------------------------------------------------
       ROTATE, COMMIT CROP, RESTORE & AUTO-TRIM
       ---------------------------------------------------------------------- */
    function rotateByScope(deltaDeg, ctx) {
        const state = ctx.store.get();
        const indices = getTargetIndices(state);
        if (!indices.length) {
            ctx.showToast("ไม่พบหน้าที่ตรงกับขอบเขตที่เลือก", "warning");
            return;
        }

        const idxSet = new Set(indices);
        const d = ctx.pdf.normalizeAngle(deltaDeg);

        ctx.store.mutatePages((pages) => {
            pages.forEach((pg, idx) => {
                if (!idxSet.has(idx)) return;
                pg.rotation = ctx.pdf.normalizeAngle((pg.rotation || 0) + d);
                if (pg.crop) {
                    pg.crop = ctx.pdf.transformNormalizedRect(pg.crop, d);
                }
            });
            return pages;
        }, `หมุนหน้า ${deltaDeg > 0 ? "+" : ""}${deltaDeg}° (${indices.length} หน้า)`);

        if (local.draft && idxSet.has(local.draft.pageNum - 1)) {
            const tr = ctx.pdf.transformNormalizedRect(local.draft, d);
            local.draft = { pageNum: local.draft.pageNum, ...tr };
        }
        ctx.showToast(`หมุนเอกสาร ${indices.length} หน้าเรียบร้อย`, "success", 2000);
    }

    function commitDraftCrop(ctx) {
        if (!local.draft) {
            ctx.showToast("กรุณาลากกรอบครอปบนหน้าเอกสาร หรือใช้ Auto-Trim ก่อน", "warning");
            return;
        }
        const state = ctx.store.get();
        const opt = state.toolOptions.crop;
        let indices = getTargetIndices(state);
        if (opt.scope === "current") {
            indices = [local.draft.pageNum - 1];
        }
        if (!indices.length) {
            ctx.showToast("ช่วงหน้าที่ระบุไม่ถูกต้อง", "warning");
            return;
        }

        const draftRect = { x: local.draft.x, y: local.draft.y, w: local.draft.w, h: local.draft.h };
        const idxSet = new Set(indices);

        ctx.store.mutatePages((pages) => {
            pages.forEach((pg, idx) => {
                if (!idxSet.has(idx)) return;
                const prev = pg.crop || { x: 0, y: 0, w: 1, h: 1 };
                // Compose cumulative crop inside existing crop
                const next = {
                    x: Math.max(0, Math.min(1, prev.x + draftRect.x * prev.w)),
                    y: Math.max(0, Math.min(1, prev.y + draftRect.y * prev.h)),
                    w: Math.max(0.03, Math.min(1, draftRect.w * prev.w)),
                    h: Math.max(0.03, Math.min(1, draftRect.h * prev.h))
                };
                if (next.x + next.w > 1) next.w = 1 - next.x;
                if (next.y + next.h > 1) next.h = 1 - next.y;
                pg.crop = next;
            });
            return pages;
        }, `ครอปเอกสาร (${indices.length} หน้า)`);

        local.draft = null;
        syncMarginInputsFromDraft(ctx.store.get());
        ctx.showToast(`ครอปเอกสาร ${indices.length} หน้าแล้ว — ใช้ต่อในทุกโหมดทันที (Ctrl+Z ย้อนกลับได้)`, "success", 3200);
    }

    function restoreCropByScope(allPages, ctx) {
        const state = ctx.store.get();
        if (!state.document.isLoaded) return;
        const indices = allPages
            ? state.document.pages.map((_, i) => i)
            : getTargetIndices(state);
        const idxSet = new Set(indices);

        let restored = 0;
        ctx.store.mutatePages((pages) => {
            pages.forEach((pg, idx) => {
                if (idxSet.has(idx) && pg.crop) {
                    pg.crop = null;
                    restored++;
                }
            });
            return restored > 0 ? pages : null;
        }, allPages ? "คืนค่าครอปทุกหน้า" : "คืนค่าครอปหน้าปัจจุบัน");

        local.draft = null;
        syncMarginInputsFromDraft(ctx.store.get());
        if (restored > 0) {
            ctx.showToast(`คืนค่าขอบเดิม ${restored} หน้าแล้ว`, "info", 2000);
        } else {
            ctx.showToast("หน้านี้ยังไม่ได้ถูกครอป", "info", 1800);
        }
    }

    async function runAutoTrimWhitespace(ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) return;

        const pageNum = doc.activePage || 1;
        const pg = doc.pages[pageNum - 1];
        if (!pg) return;

        ctx.store.setLoading(true, `กำลังสแกนขอบขาวอัตโนมัติหน้า ${pageNum}...`);
        try {
            const eff = ctx.pdf.getEffectivePageSize(pg);
            const scanScale = Math.min(1.5, 900 / Math.max(eff.width, eff.height));
            const off = document.createElement("canvas");
            await ctx.pdf.renderUnifiedPageToCanvas(pg, doc.sources, off, scanScale, 1);

            const w = off.width;
            const h = off.height;
            const imgData = off.getContext("2d").getImageData(0, 0, w, h).data;

            let minX = w, minY = h, maxX = -1, maxY = -1;
            const step = 2;
            for (let y = 0; y < h; y += step) {
                for (let x = 0; x < w; x += step) {
                    const i = (y * w + x) * 4;
                    if (imgData[i + 3] > 20 && (imgData[i] < 245 || imgData[i + 1] < 245 || imgData[i + 2] < 245)) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }

            if (maxX <= minX || maxY <= minY) {
                ctx.showToast("ไม่พบเนื้อหาบนหน้านี้ (หน้าว่างสีขาว)", "warning");
                return;
            }

            // Add 3mm breathing padding
            const padPt = unitToPt(3, "mm");
            const padX = padPt / eff.width;
            const padY = padPt / eff.height;

            const x0 = Math.max(0, minX / w - padX);
            const y0 = Math.max(0, minY / h - padY);
            const x1 = Math.min(1, (maxX + step) / w + padX);
            const y1 = Math.min(1, (maxY + step) / h + padY);

            local.draft = {
                pageNum,
                x: x0,
                y: y0,
                w: Math.max(0.05, x1 - x0),
                h: Math.max(0.05, y1 - y0)
            };

            ctx.store.setToolOption("crop", "mode", "crop", { silent: true });
            syncMarginInputsFromDraft(ctx.store.get());
            ctx.refreshInspector();
            renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
            ctx.showToast("ตรวจพบขอบเนื้อหาแล้ว — ปรับกรอบหรือกด 'ตัดส่วนนี้' (Enter) เพื่อยืนยัน", "success", 3400);
        } catch (err) {
            ctx.showToast("Auto-Trim ไม่สำเร็จ: " + (err.message || err), "error");
        } finally {
            ctx.store.setLoading(false);
        }
    }

    function applyNumericMarginsAsDraft(ctx) {
        const state = ctx.store.get();
        if (!state.document.isLoaded) return;
        const opt = state.toolOptions.crop;
        const pageNum = (local.draft && local.draft.pageNum) || state.document.activePage || 1;
        const eff = getActivePageEffectiveSize(state, pageNum);
        const u = opt.unit || "mm";
        const m = opt.margins || { top: 0, right: 0, bottom: 0, left: 0 };

        const topPt = Math.max(0, unitToPt(Number(m.top) || 0, u));
        const bottomPt = Math.max(0, unitToPt(Number(m.bottom) || 0, u));
        const leftPt = Math.max(0, unitToPt(Number(m.left) || 0, u));
        const rightPt = Math.max(0, unitToPt(Number(m.right) || 0, u));

        if (eff.width - leftPt - rightPt < 18 || eff.height - topPt - bottomPt < 18) {
            ctx.showToast("ระยะขอบมากเกินไป (พื้นที่ที่เหลือต้องกว้าง/สูงอย่างน้อย 18 pt)", "warning");
            return;
        }

        local.draft = {
            pageNum,
            x: leftPt / eff.width,
            y: topPt / eff.height,
            w: (eff.width - leftPt - rightPt) / eff.width,
            h: (eff.height - topPt - bottomPt) / eff.height
        };

        ctx.store.setToolOption("crop", "mode", "crop", { silent: true });
        renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
        ctx.refreshInspector();
    }

    function applyAspectRatioConstraint(ratioId, ctx) {
        const state = ctx.store.get();
        if (!state.document.isLoaded) return;
        const ratioObj = RATIOS.find((r) => r.id === ratioId);
        if (!ratioObj || !ratioObj.val) return;

        const pageNum = (local.draft && local.draft.pageNum) || state.document.activePage || 1;
        const eff = getActivePageEffectiveSize(state, pageNum);
        // Normalized ratio = (w_pt / eff.width) / (h_pt / eff.height) = ratioVal * (eff.height / eff.width)
        const normRatio = ratioObj.val * (eff.height / eff.width);

        let w = local.draft ? local.draft.w : 0.8;
        let h = w / normRatio;
        if (h > 0.92) {
            h = 0.92;
            w = h * normRatio;
        }
        if (w > 0.92) {
            w = 0.92;
            h = w / normRatio;
        }
        const x = local.draft ? Math.max(0, Math.min(1 - w, local.draft.x)) : (1 - w) / 2;
        const y = local.draft ? Math.max(0, Math.min(1 - h, local.draft.y)) : (1 - h) / 2;

        local.draft = { pageNum, x, y, w, h };
        ctx.store.setToolOption("crop", "mode", "crop", { silent: true });
        syncMarginInputsFromDraft(ctx.store.get());
        renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
    }

    /* ----------------------------------------------------------------------
       EXPORT (VECTOR PDF OR PNG/JPG SINGLE/ZIP)
       ---------------------------------------------------------------------- */
    async function runCropExport(ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) return;

        // If user has an uncommitted draft crop, commit it automatically first for smooth UX
        if (local.draft) {
            commitDraftCrop(ctx);
        }

        const latestState = ctx.store.get();
        const latestDoc = latestState.document;
        const opt = latestState.toolOptions.crop;
        const baseName = ctx.pdf.sanitizeFilename(latestDoc.fileName.replace(/\.pdf$/i, ""), "document");

        if (opt.exportFormat === "pdf") {
            ctx.store.setLoading(true, "กำลังส่งออก Vector PDF ที่ครอปแล้ว...");
            try {
                const bytes = await ctx.pdf.synthesizePdfFromPages(latestDoc.pages, latestDoc.sources, {
                    normalizeA4: latestState.toolOptions.merge.normalizeA4,
                    addPageNumbers: latestState.toolOptions.merge.addPageNumbers,
                    pageNumberPos: latestState.toolOptions.merge.pageNumberPos
                });
                const outName = `cropped_${baseName}.pdf`;
                ctx.store.setLoading(false);

                await ctx.openResultModal({
                    badge: "CROP & ROTATE VECTOR PDF",
                    title: "ส่งออกเอกสารที่ครอป/หมุนเรียบร้อย",
                    subtitle: `${outName} · ${latestDoc.pages.length} หน้า · ${ctx.pdf.formatFileSize(bytes.byteLength)}`,
                    primaryLabel: "ดาวน์โหลด PDF (.PDF)",
                    files: [{
                        name: outName,
                        bytes,
                        pageCount: latestDoc.pages.length,
                        rangeLabel: `${latestDoc.pages.length} หน้า (Vector CropBox)`
                    }],
                    onDownloadAll: async (files) => {
                        ctx.pdf.downloadBytes(files[0].bytes, files[0].name, "application/pdf");
                        ctx.showToast(`ดาวน์โหลด ${files[0].name} เรียบร้อย`, "success");
                    },
                    onApplyToWorkspace: async (file) => {
                        await ctx.loadPdfFromBytes(file.bytes, file.name);
                        ctx.showToast("นำไฟล์ที่ครอปแล้วเข้า Workspace พร้อมใช้งานต่อแล้ว", "success");
                    }
                });
            } catch (err) {
                ctx.store.setLoading(false);
                ctx.showToast("ส่งออก PDF ไม่สำเร็จ: " + (err.message || err), "error");
            }
            return;
        }

        // Export PNG / JPG (Current Page single OR All Pages ZIP)
        const mime = opt.exportFormat === "jpg" ? "image/jpeg" : "image/png";
        const ext = opt.exportFormat === "jpg" ? "jpg" : "png";
        const indices = getTargetIndices(latestState);
        if (!indices.length) {
            ctx.showToast("ไม่พบหน้าที่ต้องการส่งออก", "warning");
            return;
        }

        ctx.store.setLoading(true, `กำลังเรนเดอร์รูปภาพ ${ext.toUpperCase()} (${indices.length} หน้า)...`);
        try {
            const off = document.createElement("canvas");
            if (indices.length === 1) {
                const pg = latestDoc.pages[indices[0]];
                await ctx.pdf.renderUnifiedPageToCanvas(pg, latestDoc.sources, off, 2.8, 1);
                const dataUrl = off.toDataURL(mime, 0.94);
                const res = await fetch(dataUrl);
                const bytes = new Uint8Array(await res.arrayBuffer());
                ctx.pdf.downloadBytes(bytes, `${baseName}_p${indices[0] + 1}.${ext}`, mime);
                ctx.showToast(`ดาวน์โหลดรูปหน้า ${indices[0] + 1} (.${ext}) เรียบร้อย`, "success");
            } else {
                await ctx.cdn.ensureJSZip();
                const zip = new global.JSZip();
                const scale = indices.length > 35 ? 2.0 : 2.5;
                for (let k = 0; k < indices.length; k++) {
                    const idx = indices[k];
                    ctx.store.setLoading(true, `กำลังเรนเดอร์หน้า ${k + 1} / ${indices.length}...`);
                    await ctx.pdf.renderUnifiedPageToCanvas(latestDoc.pages[idx], latestDoc.sources, off, scale, 1);
                    const dataUrl = off.toDataURL(mime, 0.93);
                    const b64 = dataUrl.split(",")[1];
                    const pad = String(idx + 1).padStart(String(latestDoc.pageCount).length, "0");
                    zip.file(`${baseName}_p${pad}.${ext}`, b64, { base64: true });
                }
                const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 5 } });
                ctx.pdf.downloadBytes(zipBytes, `${baseName}_cropped_${ext}.zip`, "application/zip");
                ctx.showToast(`ดาวน์โหลดรูป ${indices.length} หน้า (.ZIP) เรียบร้อย`, "success");
            }
        } catch (err) {
            ctx.showToast("ส่งออกรูปภาพไม่สำเร็จ: " + (err.message || err), "error");
        } finally {
            ctx.store.setLoading(false);
        }
    }

    /* ----------------------------------------------------------------------
       INTERACTIVE DRAFT CROP BOX OVERLAY ON STANDARD STAGE (.page-sheet)
       ---------------------------------------------------------------------- */
    function renderDraftOverlays(docPagesStack, ctx) {
        if (!docPagesStack) return;
        const state = ctx.store.get();
        if (state.activeTool !== "crop" || !state.document.isLoaded) return;

        const opt = state.toolOptions.crop;
        const isCropMode = opt.mode === "crop";

        docPagesStack.querySelectorAll(".page-unit").forEach((unit) => {
            const pageNum = Number(unit.dataset.page);
            const sheet = unit.querySelector(".page-sheet");
            if (!sheet) return;

            let layer = sheet.querySelector(".crop-overlay-layer");
            if (!layer) {
                layer = document.createElement("div");
                layer.className = "crop-overlay-layer";
                layer.dataset.cropPage = String(pageNum);
                sheet.appendChild(layer);
                bindOverlayPointerEvents(layer, pageNum, ctx);
            }

            layer.classList.toggle("is-pointer", !isCropMode);

            if (!local.draft || local.draft.pageNum !== pageNum) {
                layer.innerHTML = "";
                return;
            }

            const d = local.draft;
            const eff = getActivePageEffectiveSize(state, pageNum);
            const u = opt.unit || "mm";
            const dimText = `${fmtUnit(d.w * eff.width, u)} × ${fmtUnit(d.h * eff.height, u)} ${u}`;
            const barPosClass = (d.y + d.h) > 0.84 ? "is-above" : "is-below";

            const xPct = (d.x * 100).toFixed(3);
            const yPct = (d.y * 100).toFixed(3);
            const wPct = (d.w * 100).toFixed(3);
            const hPct = (d.h * 100).toFixed(3);
            const rPct = ((1 - d.x - d.w) * 100).toFixed(3);
            const bPct = ((1 - d.y - d.h) * 100).toFixed(3);

            layer.innerHTML = `
                <div class="crop-mask" style="top:0;left:0;right:0;height:${yPct}%"></div>
                <div class="crop-mask" style="bottom:0;left:0;right:0;height:${bPct}%"></div>
                <div class="crop-mask" style="top:${yPct}%;bottom:${bPct}%;left:0;width:${xPct}%"></div>
                <div class="crop-mask" style="top:${yPct}%;bottom:${bPct}%;right:0;width:${rPct}%"></div>

                <div class="crop-box" data-crop-box="1" style="left:${xPct}%;top:${yPct}%;width:${wPct}%;height:${hPct}%">
                    <div class="crop-grid-v1"></div>
                    <div class="crop-grid-v2"></div>
                    <div class="crop-grid-h1"></div>
                    <div class="crop-grid-h2"></div>
                    <span class="crop-dim-pill">${dimText}</span>

                    <div class="crop-handle" data-h="nw"></div>
                    <div class="crop-handle" data-h="n"></div>
                    <div class="crop-handle" data-h="ne"></div>
                    <div class="crop-handle" data-h="e"></div>
                    <div class="crop-handle" data-h="se"></div>
                    <div class="crop-handle" data-h="s"></div>
                    <div class="crop-handle" data-h="sw"></div>
                    <div class="crop-handle" data-h="w"></div>

                    <div class="crop-quick-bar ${barPosClass}">
                        <button type="button" class="btn btn-tool btn-sm" data-draft-confirm="1">
                            <i class="fa-solid fa-check"></i> ตัดส่วนนี้
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-draft-cancel="1">
                            ยกเลิก
                        </button>
                    </div>
                </div>
            `;
        });
    }

    function bindOverlayPointerEvents(layer, pageNum, ctx) {
        layer.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;

            if (e.target.closest("[data-draft-confirm]")) {
                e.stopPropagation();
                commitDraftCrop(ctx);
                return;
            }
            if (e.target.closest("[data-draft-cancel]")) {
                e.stopPropagation();
                local.draft = null;
                syncMarginInputsFromDraft(ctx.store.get());
                renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
                ctx.refreshInspector();
                return;
            }

            const rect = layer.getBoundingClientRect();
            if (!rect.width || !rect.height) return;

            const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

            const handleEl = e.target.closest(".crop-handle");
            const boxEl = e.target.closest("[data-crop-box]");

            ctx.store.setActivePage(pageNum);

            if (handleEl && local.draft && local.draft.pageNum === pageNum) {
                local.drag = {
                    type: "resize",
                    handle: handleEl.getAttribute("data-h"),
                    pageNum,
                    rect,
                    startX: nx,
                    startY: ny,
                    orig: { ...local.draft }
                };
            } else if (boxEl && local.draft && local.draft.pageNum === pageNum) {
                local.drag = {
                    type: "move",
                    pageNum,
                    rect,
                    startX: nx,
                    startY: ny,
                    orig: { ...local.draft }
                };
            } else {
                local.draft = { pageNum, x: nx, y: ny, w: 0.01, h: 0.01 };
                local.drag = {
                    type: "draw",
                    pageNum,
                    rect,
                    anchorX: nx,
                    anchorY: ny
                };
            }

            try { layer.setPointerCapture(e.pointerId); } catch (_) {}
            e.preventDefault();
        });

        layer.addEventListener("pointermove", (e) => {
            if (!local.drag || local.drag.pageNum !== pageNum) return;
            const d = local.drag;
            const nx = Math.max(0, Math.min(1, (e.clientX - d.rect.left) / d.rect.width));
            const ny = Math.max(0, Math.min(1, (e.clientY - d.rect.top) / d.rect.height));

            const state = ctx.store.get();
            const ratioObj = RATIOS.find((r) => r.id === state.toolOptions.crop.aspectRatio);
            const eff = getActivePageEffectiveSize(state, pageNum);
            const normRatio = ratioObj && ratioObj.val ? ratioObj.val * (eff.height / eff.width) : null;
            const MIN = 0.04;

            if (d.type === "draw") {
                let x = Math.min(d.anchorX, nx);
                let y = Math.min(d.anchorY, ny);
                let w = Math.max(MIN, Math.abs(nx - d.anchorX));
                let h = Math.max(MIN, Math.abs(ny - d.anchorY));
                if (normRatio) {
                    h = w / normRatio;
                    if (y + h > 1) { h = 1 - y; w = h * normRatio; }
                    if (x + w > 1) { w = 1 - x; h = w / normRatio; }
                }
                local.draft = { pageNum, x, y, w, h };
            } else if (d.type === "move") {
                const dx = nx - d.startX;
                const dy = ny - d.startY;
                local.draft = {
                    pageNum,
                    x: Math.max(0, Math.min(1 - d.orig.w, d.orig.x + dx)),
                    y: Math.max(0, Math.min(1 - d.orig.h, d.orig.y + dy)),
                    w: d.orig.w,
                    h: d.orig.h
                };
            } else if (d.type === "resize") {
                // Anchor-preserving resize math (fixes OLD/CropPDF left-edge aspect ratio drift!)
                let left = d.orig.x;
                let top = d.orig.y;
                let right = d.orig.x + d.orig.w;
                let bottom = d.orig.y + d.orig.h;
                const hnd = d.handle;

                if (hnd.includes("w")) left = Math.max(0, Math.min(right - MIN, nx));
                if (hnd.includes("e")) right = Math.min(1, Math.max(left + MIN, nx));
                if (hnd.includes("n")) top = Math.max(0, Math.min(bottom - MIN, ny));
                if (hnd.includes("s")) bottom = Math.min(1, Math.max(top + MIN, ny));

                let w = right - left;
                let h = bottom - top;

                if (normRatio) {
                    if (hnd === "n" || hnd === "s") {
                        w = Math.min(1, h * normRatio);
                        const cx = (left + right) / 2;
                        left = Math.max(0, Math.min(1 - w, cx - w / 2));
                        right = left + w;
                    } else {
                        h = w / normRatio;
                        if (hnd.includes("n")) {
                            top = bottom - h;
                            if (top < 0) { top = 0; h = bottom; w = h * normRatio; left = hnd.includes("w") ? right - w : left; }
                        } else {
                            bottom = top + h;
                            if (bottom > 1) { bottom = 1; h = 1 - top; w = h * normRatio; left = hnd.includes("w") ? right - w : left; }
                        }
                    }
                }

                local.draft = {
                    pageNum,
                    x: Math.max(0, Math.min(1 - MIN, left)),
                    y: Math.max(0, Math.min(1 - MIN, top)),
                    w: Math.max(MIN, Math.min(1 - left, w)),
                    h: Math.max(MIN, Math.min(1 - top, h))
                };
            }

            renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
        });

        const endDrag = () => {
            if (!local.drag || local.drag.pageNum !== pageNum) return;
            local.drag = null;
            if (local.draft && (local.draft.w < 0.03 || local.draft.h < 0.03)) {
                local.draft = null;
            }
            syncMarginInputsFromDraft(ctx.store.get());
            renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
            ctx.refreshInspector();
        };

        layer.addEventListener("pointerup", endDrag);
        layer.addEventListener("pointercancel", endDrag);
    }

    /* ----------------------------------------------------------------------
       EXPORTED TOOL MODULE CONTRACT
       ---------------------------------------------------------------------- */
    NS.tools.crop = {
        id: "crop",
        title: "Crop & Rotate",
        shortLabel: "ตัดขอบ",
        tag: "TRIM & ROTATE",
        description: "ลากกรอบครอป หมุนหน้า ±90°/180° ตัดขอบขาวอัตโนมัติ — อัปเดตเอกสารกลางทันทีเพื่อทำต่อในทุกโหมด",
        icon: "fa-solid fa-crop-simple",
        accent: "#0D9488",
        accentRgb: "13, 148, 136",
        shortcut: "4",
        primaryActionLabel: "ส่งออกเอกสารที่ครอป",
        primaryActionIcon: "fa-solid fa-crop-simple",

        onStandardStageActive(docPagesStack, ctx) {
            const state = ctx.store.get();
            // Auto-enable crop crosshair mode when entering Crop tool with a loaded doc for instant usability
            if (state.document.isLoaded && state.toolOptions.crop.mode !== "pointer") {
                state.toolOptions.crop.mode = "crop";
            }
            renderDraftOverlays(docPagesStack, ctx);
        },

        onKeyDown(e, ctx) {
            if (e.key === "Enter" && local.draft) {
                e.preventDefault();
                commitDraftCrop(ctx);
                return true;
            }
            if (e.key === "Escape" && local.draft) {
                e.preventDefault();
                local.draft = null;
                syncMarginInputsFromDraft(ctx.store.get());
                renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
                ctx.refreshInspector();
                return true;
            }
            return false;
        },

        onOptionChanged(key, val, ctx) {
            if (key === "mode") {
                renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
            } else if (key === "unit") {
                syncMarginInputsFromDraft(ctx.store.get());
                renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
                ctx.refreshInspector();
            } else if (key === "aspectRatio") {
                applyAspectRatioConstraint(val, ctx);
            } else if (key === "marginTop" || key === "marginBottom" || key === "marginLeft" || key === "marginRight") {
                const m = ctx.store.get().toolOptions.crop.margins;
                if (key === "marginTop") m.top = Number(val) || 0;
                if (key === "marginBottom") m.bottom = Number(val) || 0;
                if (key === "marginLeft") m.left = Number(val) || 0;
                if (key === "marginRight") m.right = Number(val) || 0;
                applyNumericMarginsAsDraft(ctx);
            }
        },

        onInspectorAction(action, payload, ctx) {
            if (action === "rotate") rotateByScope(Number(payload), ctx);
            else if (action === "autoTrim") runAutoTrimWhitespace(ctx);
            else if (action === "commitDraft") commitDraftCrop(ctx);
            else if (action === "cancelDraft") {
                local.draft = null;
                syncMarginInputsFromDraft(ctx.store.get());
                renderDraftOverlays(document.getElementById("docPagesStack"), ctx);
                ctx.refreshInspector();
            }
            else if (action === "restoreScope") restoreCropByScope(false, ctx);
            else if (action === "restoreAll") restoreCropByScope(true, ctx);
        },

        async runPrimaryAction(ctx) {
            await runCropExport(ctx);
        },

        renderInspector(state) {
            const doc = state.document;
            const opt = state.toolOptions.crop;
            const croppedCount = (doc.pages || []).filter((p) => Boolean(p.crop)).length;
            const m = opt.margins || { top: 0, right: 0, bottom: 0, left: 0 };
            const u = opt.unit || "mm";

            return `
                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-crosshairs"></i> โหมดการทำงาน</span>
                        <span class="mono" style="font-size:11px;color:var(--tool-accent);font-weight:700">ครอปแล้ว ${croppedCount}/${doc.pageCount}</span>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <button type="button" class="choice-btn ${opt.mode === "crop" ? "is-active" : ""}" data-set-opt="mode" data-val="crop">
                            <i class="fa-solid fa-crop-simple"></i><span>ลากกรอบครอป</span>
                        </button>
                        <button type="button" class="choice-btn ${opt.mode === "pointer" ? "is-active" : ""}" data-set-opt="mode" data-val="pointer">
                            <i class="fa-solid fa-hand"></i><span>เลื่อนดูหน้า</span>
                        </button>
                    </div>
                    ${local.draft ? `
                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="btn btn-tool btn-sm" data-tool-action="commitDraft">
                                <i class="fa-solid fa-check"></i> ยืนยันตัด
                            </button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="cancelDraft">
                                ยกเลิกกรอบ
                            </button>
                        </div>
                    ` : ""}
                </div>

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-rotate"></i> ขอบเขต &amp; หมุนหน้า</span>
                    </div>
                    <div class="seg-grid seg-grid-3">
                        <button type="button" class="choice-btn ${opt.scope === "current" ? "is-active" : ""}" data-set-opt="scope" data-val="current">หน้านี้</button>
                        <button type="button" class="choice-btn ${opt.scope === "all" ? "is-active" : ""}" data-set-opt="scope" data-val="all">ทุกหน้า</button>
                        <button type="button" class="choice-btn ${opt.scope === "custom" ? "is-active" : ""}" data-set-opt="scope" data-val="custom">ช่วงหน้า</button>
                    </div>
                    ${opt.scope === "custom" ? `
                        <input class="field-input mono" type="text" placeholder="เช่น 1-3, 5" value="${NS.libs.pdf.escapeHtml(opt.customRange)}" data-opt="customRange">
                    ` : ""}
                    <div class="seg-grid seg-grid-3">
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="rotate" data-payload="-90" ${!doc.isLoaded ? "disabled" : ""}>
                            <i class="fa-solid fa-rotate-left"></i> -90°
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="rotate" data-payload="90" ${!doc.isLoaded ? "disabled" : ""}>
                            <i class="fa-solid fa-rotate-right"></i> +90°
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="rotate" data-payload="180" ${!doc.isLoaded ? "disabled" : ""}>
                            180°
                        </button>
                    </div>
                </div>

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-ruler-combined"></i> สัดส่วน &amp; ระยะขอบ (${u})</span>
                        <select class="field-select mono" style="width:auto;padding:3px 8px;font-size:11px" data-opt="unit">
                            ${Object.keys(UNIT_FACTORS).map((un) => `<option value="${un}" ${u === un ? "selected" : ""}>${un}</option>`).join("")}
                        </select>
                    </div>
                    <div class="seg-grid seg-grid-4">
                        ${RATIOS.map((r) => `
                            <button type="button" class="choice-btn ${opt.aspectRatio === r.id ? "is-active" : ""}" data-set-opt="aspectRatio" data-val="${r.id}">
                                <span>${r.label}</span>
                            </button>
                        `).join("")}
                    </div>
                    <div class="margin-grid-4">
                        <label class="margin-input-box"><span>บน</span><input type="number" step="0.5" min="0" value="${m.top}" data-opt="marginTop" data-type="number"></label>
                        <label class="margin-input-box"><span>ล่าง</span><input type="number" step="0.5" min="0" value="${m.bottom}" data-opt="marginBottom" data-type="number"></label>
                        <label class="margin-input-box"><span>ซ้าย</span><input type="number" step="0.5" min="0" value="${m.left}" data-opt="marginLeft" data-type="number"></label>
                        <label class="margin-input-box"><span>ขวา</span><input type="number" step="0.5" min="0" value="${m.right}" data-opt="marginRight" data-type="number"></label>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm btn-block" data-tool-action="autoTrim" ${!doc.isLoaded ? "disabled" : ""}>
                        <i class="fa-solid fa-wand-magic-sparkles"></i> ตัดขอบขาวอัตโนมัติ (Auto-Trim)
                    </button>
                    ${croppedCount > 0 ? `
                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="btn btn-ghost btn-sm" data-tool-action="restoreScope">คืนค่าขอบนี้</button>
                            <button type="button" class="btn btn-ghost btn-sm" style="color:var(--color-danger)" data-tool-action="restoreAll">คืนค่าทั้งหมด</button>
                        </div>
                    ` : ""}
                </div>

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-file-export"></i> รูปแบบส่งออก</span>
                    </div>
                    <div class="seg-grid seg-grid-3">
                        <button type="button" class="choice-btn ${opt.exportFormat === "pdf" ? "is-active" : ""}" data-set-opt="exportFormat" data-val="pdf">PDF</button>
                        <button type="button" class="choice-btn ${opt.exportFormat === "png" ? "is-active" : ""}" data-set-opt="exportFormat" data-val="png">PNG</button>
                        <button type="button" class="choice-btn ${opt.exportFormat === "jpg" ? "is-active" : ""}" data-set-opt="exportFormat" data-val="jpg">JPG</button>
                    </div>
                </div>
            `;
        }
    };
})(window);
