/* ==========================================================================
   APP/JS/TOOLS/EDIT.JS — Effortless Minimal-Luxury Edit PDF Studio
   Designed for zero friction on both Desktop & Mobile:
   - 4 Intuitive Modes: Select (Context-Aware + Floating Bar), Text (Empty
     placeholder inline typing + 6 quick fonts + 34 full catalog), Pen
     (Unified Draw / Highlighter / Shapes / Isolated Ink Eraser with Live
     Floating Icon Cursor), and Sign/Image (Built-in Signature Pad + Upload).
   - Secondary power tools (Thai Dates, Stamps, Watermark, Page Numbers,
     Insert Pages, 4-Format Image Export) neatly tucked in luxury accordions.
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.tools = NS.tools || {};

    const PRIMARY_MODES = [
        { id: "select", label: "เลือก", icon: "fa-solid fa-arrow-pointer" },
        { id: "text", label: "ข้อความ", icon: "fa-solid fa-font" },
        { id: "pen", label: "ปากกา", icon: "fa-solid fa-pen-nib" },
        { id: "sign", label: "เซ็น/รูป", icon: "fa-solid fa-signature" }
    ];

    const PEN_TABS = [
        { id: "draw", label: "ปากกา", icon: "fa-solid fa-pen-nib" },
        { id: "highlighter", label: "ไฮไลต์", icon: "fa-solid fa-highlighter" },
        { id: "shape", label: "รูปทรง", icon: "fa-solid fa-shapes" },
        { id: "eraser", label: "ยางลบ", icon: "fa-solid fa-eraser" }
    ];

    const SHAPE_STYLES = [
        { id: "line", label: "เส้นตรง" },
        { id: "rect", label: "กรอบ" },
        { id: "rectFill", label: "ทึบ" },
        { id: "circle", label: "วงรี" }
    ];

    const QUICK_FONTS = [
        { name: "Prompt", label: "Prompt" },
        { name: "Sarabun", label: "Sarabun" },
        { name: "Kanit", label: "Kanit" },
        { name: "Mali", label: "Mali ลายมือ" },
        { name: "Space Grotesk", label: "Space" },
        { name: "Caveat", label: "Caveat" }
    ];

    const COLORS = ["#1E293B", "#E11D48", "#2563EB", "#059669", "#D97706", "#7C3AED"];
    const HIGHLIGHT_COLORS = ["#FDE047", "#86EFAC", "#93C5FD", "#FDA4AF", "#DDD6FE"];

    const STAMPS = [
        { id: "ORIGINAL", label: "ORIGINAL", color: "#2563EB", bg: "#EFF6FF" },
        { id: "URGENT", label: "URGENT", color: "#DC2626", bg: "#FEF2F2" },
        { id: "APPROVED", label: "APPROVED", color: "#059669", bg: "#ECFDF5" },
        { id: "VOID", label: "VOID", color: "#64748B", bg: "#F1F5F9" }
    ];

    const THAI_MONTHS = [
        "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
        "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];

    const local = {
        seq: 0,
        penTab: "draw",          // draw | highlighter | shape | eraser
        selectedPageIdx: -1,
        selectedItemId: null,
        editingItemId: null,
        clipboardItem: null,
        stagedImage: null,       // { name, dataUrl, width, height }
        savedSignatures: [],     // Array<{ id, dataUrl, width, height }>
        imgFileInput: null,
        insertDocInput: null,
        drag: null,
        activeStroke: null,
        lastClickTime: 0,
        lastClickId: null,

        // Signature Pad Modal state
        sigBound: false,
        sigColor: "#1D4ED8",
        sigDrawing: false,
        sigHasInk: false,
        sigLastPt: null
    };

    function nextItemId() {
        local.seq += 1;
        return "ed_" + Date.now().toString(36) + "_" + local.seq;
    }

    function getRenderer() {
        return NS.libs.editRenderer;
    }

    function normalizeSubTool(raw) {
        if (raw === "draw" || raw === "eraser") return "pen";
        if (raw === "image") return "sign";
        if (raw === "watermark") return "select";
        return raw || "select";
    }

    function getSelectedPair(state) {
        if (!local.selectedItemId || !state.document.isLoaded) return null;
        const pages = state.document.pages;
        for (let i = 0; i < pages.length; i++) {
            const it = (pages[i].annotations || []).find((a) => a.id === local.selectedItemId);
            if (it) {
                local.selectedPageIdx = i;
                return { pageIdx: i, page: pages[i], item: it };
            }
        }
        local.selectedItemId = null;
        local.selectedPageIdx = -1;
        return null;
    }

    function ensureHiddenInputs(ctx) {
        if (!local.imgFileInput) {
            const inp = document.createElement("input");
            inp.type = "file";
            inp.accept = "image/png,image/jpeg,image/webp,image/gif";
            inp.className = "sr-only";
            inp.addEventListener("change", async (e) => {
                const file = e.target.files && e.target.files[0];
                inp.value = "";
                if (!file) return;
                try {
                    const data = await ctx.pdf.loadImageFileForPdf(file);
                    local.stagedImage = { name: file.name, dataUrl: data.dataUrl, width: data.width, height: data.height };
                    getRenderer().getCachedImage(data.dataUrl);
                    ctx.store.setToolOption("edit", "subTool", "sign");
                    ctx.refreshInspector();
                    ctx.showToast(`โหลดรูป ${file.name} แล้ว — แตะบนหน้าเอกสารเพื่อวางได้เลย`, "success", 2800);
                } catch (err) {
                    ctx.showToast(err.message || "โหลดรูปภาพไม่สำเร็จ", "error");
                }
            });
            document.body.appendChild(inp);
            local.imgFileInput = inp;
        }
        if (!local.insertDocInput) {
            const ins = document.createElement("input");
            ins.type = "file";
            ins.multiple = true;
            ins.accept = "application/pdf,.pdf,image/png,image/jpeg,image/webp";
            ins.className = "sr-only";
            ins.addEventListener("change", async (e) => {
                const files = Array.from(e.target.files || []);
                ins.value = "";
                if (files.length) await ctx.appendFilesToDocument(files, "แทรกหน้าจากไฟล์อื่น");
            });
            document.body.appendChild(ins);
            local.insertDocInput = ins;
        }
    }

    /* ----------------------------------------------------------------------
       BEAUTIFUL LIVE FLOATING DRAW / HIGHLIGHTER / ERASER CURSOR
       ---------------------------------------------------------------------- */
    function hideLiveCursor() {
        const el = document.getElementById("studioLiveCursor");
        if (el) el.classList.add("hidden");
    }

    function updateLiveCursorVisual(clientX, clientY, state) {
        const el = document.getElementById("studioLiveCursor");
        const ring = document.getElementById("liveCursorRing");
        const badge = document.getElementById("liveCursorBadge");
        if (!el || !ring || !badge) return;

        const opt = state.toolOptions.edit;
        const sub = normalizeSubTool(opt.subTool);
        if (state.activeTool !== "edit" || sub !== "pen") {
            el.classList.add("hidden");
            return;
        }

        const zoom = state.document.zoom || 1;
        el.style.left = clientX + "px";
        el.style.top = clientY + "px";
        el.classList.remove("hidden");

        ring.className = "live-cursor-ring";

        if (local.penTab === "eraser") {
            const dia = Math.max(14, Math.min(110, Math.round((Number(opt.eraserSize) || 24) * zoom)));
            ring.classList.add("is-eraser");
            ring.style.width = dia + "px";
            ring.style.height = dia + "px";
            badge.style.color = "#E11D48";
            badge.innerHTML = `<i class="fa-solid fa-eraser"></i>`;
        } else if (local.penTab === "highlighter") {
            const dia = Math.max(12, Math.min(60, Math.round((Number(opt.drawSize) || 6) * 2.2 * zoom)));
            ring.classList.add("is-highlighter");
            ring.style.width = Math.round(dia * 0.55) + "px";
            ring.style.height = dia + "px";
            ring.style.backgroundColor = opt.drawColor || "#FDE047";
            ring.style.border = "1px solid rgba(15,23,42,0.22)";
            badge.style.color = "#D97706";
            badge.innerHTML = `<i class="fa-solid fa-highlighter"></i>`;
        } else if (local.penTab === "shape") {
            ring.style.width = "10px";
            ring.style.height = "10px";
            ring.style.backgroundColor = opt.drawColor || "#E11D48";
            ring.style.border = "none";
            badge.style.color = opt.drawColor || "#E11D48";
            badge.innerHTML = `<i class="fa-solid fa-shapes"></i>`;
        } else {
            const dia = Math.max(6, Math.min(48, Math.round((Number(opt.drawSize) || 3) * zoom)));
            ring.style.width = dia + "px";
            ring.style.height = dia + "px";
            ring.style.backgroundColor = opt.drawColor || "#E11D48";
            ring.style.border = "none";
            badge.style.color = opt.drawColor || "#E11D48";
            badge.innerHTML = `<i class="fa-solid fa-pen-nib"></i>`;
        }
    }

    /* ----------------------------------------------------------------------
       ZERO-FLICKER PERSISTENT FLOATING TOOLBAR ABOVE SELECTED OBJECT
       Reuses DOM element in-place via transform — NEVER flickers!
       Hides smoothly during drag/resize and reappears cleanly on pointerup.
       ---------------------------------------------------------------------- */
    function renderFloatingObjectBar(ctx, isDraggingNow) {
        const state = ctx.store.get();
        const existingBars = document.querySelectorAll(".edit-floating-bar");

        if (state.activeTool !== "edit" || local.editingItemId) {
            existingBars.forEach((n) => n.remove());
            return;
        }

        const pair = getSelectedPair(state);
        if (!pair) {
            existingBars.forEach((n) => n.remove());
            return;
        }

        const pageNum = pair.pageIdx + 1;
        const unit = document.querySelector(`#docPagesStack .page-unit[data-page="${pageNum}"]`);
        const sheet = unit && unit.querySelector(".page-sheet");
        const canvas = unit && unit.querySelector(".edit-overlay-canvas");
        if (!sheet || !canvas) {
            existingBars.forEach((n) => n.remove());
            return;
        }

        // Reuse existing bar inside same sheet if item ID matches -> ZERO DOM rebuild / ZERO flicker!
        let bar = sheet.querySelector(".edit-floating-bar");
        if (bar && bar.dataset.forId !== pair.item.id) {
            bar.remove();
            bar = null;
        }
        // Remove any stray bar on other pages
        existingBars.forEach((n) => { if (n !== bar) n.remove(); });

        const isText = pair.item.type === "text";

        if (!bar) {
            bar = document.createElement("div");
            bar.className = "edit-floating-bar";
            bar.dataset.forId = pair.item.id;
            bar.innerHTML = `
                ${isText ? `
                    <button type="button" data-fb="edit" title="แก้ไขข้อความ"><i class="fa-solid fa-pen"></i><span>แก้</span></button>
                    <span class="fb-sep"></span>
                    <button type="button" data-fb="smaller" title="ลดขนาด">A-</button>
                    <span class="fb-size-badge" data-fb-size="1">${Math.round(pair.item.fontSize || 20)}</span>
                    <button type="button" data-fb="bigger" title="เพิ่มขนาด">A+</button>
                    <span class="fb-sep"></span>
                ` : ""}
                <button type="button" data-fb="dup" title="ทำซ้ำ"><i class="fa-regular fa-copy"></i></button>
                <button type="button" class="is-danger" data-fb="del" title="ลบ"><i class="fa-solid fa-trash"></i></button>
            `;

            bar.addEventListener("pointerdown", (e) => e.stopPropagation());
            bar.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-fb]");
                if (!btn) return;
                e.stopPropagation();
                const curPair = getSelectedPair(ctx.store.get());
                if (!curPair) return;
                const act = btn.getAttribute("data-fb");
                if (act === "edit") openInlineEditor(curPair.pageIdx + 1, curPair.item, ctx, false);
                else if (act === "smaller") {
                    const next = Math.max(8, (Number(curPair.item.fontSize) || 20) - 2);
                    updateSelectedItemProp("fontSize", next, ctx);
                    ctx.store.setToolOption("edit", "fontSize", next, { silent: true });
                } else if (act === "bigger") {
                    const next = Math.min(180, (Number(curPair.item.fontSize) || 20) + 2);
                    updateSelectedItemProp("fontSize", next, ctx);
                    ctx.store.setToolOption("edit", "fontSize", next, { silent: true });
                } else if (act === "dup") duplicateSelectedItem(ctx);
                else if (act === "del") deleteSelectedItem(ctx);
            });

            sheet.appendChild(bar);
        }

        // Update font size badge cleanly in-place
        if (isText) {
            const szBadge = bar.querySelector("[data-fb-size]");
            if (szBadge) szBadge.textContent = String(Math.round(pair.item.fontSize || 20));
        }

        // Smooth hide during active drag/resize
        const dragging = Boolean(isDraggingNow || (local.drag && (local.drag.type === "move" || local.drag.type === "resize") && local.drag.moved));
        bar.classList.toggle("is-hidden-drag", dragging);

        if (!dragging) {
            const bounds = getRenderer().getItemBoundsPt(pair.item, canvas.getContext("2d"));
            const zoom = state.document.zoom || 1;
            const halfW = Math.max(64, (bar.offsetWidth || 160) / 2);
            const centerX = Math.max(halfW + 6, Math.min(sheet.clientWidth - halfW - 6, (bounds.x + bounds.w / 2) * zoom));
            const topY = bounds.y * zoom;
            const showBelow = topY < 48;
            const yPos = showBelow ? Math.min(sheet.clientHeight - 40, (bounds.y + bounds.h) * zoom + 8) : (topY - 42);
            bar.style.transform = `translate3d(${Math.round(centerX - halfW)}px, ${Math.round(Math.max(6, yPos))}px, 0)`;
        }
    }

    /* ----------------------------------------------------------------------
       BUILT-IN MINIMAL LUXURY SIGNATURE PAD MODAL
       ---------------------------------------------------------------------- */
    function closeSignatureModal() {
        const modal = document.getElementById("signaturePadModal");
        if (modal) modal.classList.add("hidden");
        NS.store.setUi({ sigModalOpen: false });
    }

    function clearSigPadCanvas() {
        const cv = document.getElementById("sigPadCanvas");
        const hint = document.getElementById("sigPadHint");
        if (!cv) return;
        const c = cv.getContext("2d");
        c.clearRect(0, 0, cv.width, cv.height);
        local.sigHasInk = false;
        if (hint) hint.classList.remove("hidden");
    }

    function trimSignatureCanvas(srcCanvas) {
        const w = srcCanvas.width;
        const h = srcCanvas.height;
        const data = srcCanvas.getContext("2d").getImageData(0, 0, w, h).data;
        let minX = w, minY = h, maxX = -1, maxY = -1;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                if (data[(y * w + x) * 4 + 3] > 10) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
        if (maxX <= minX || maxY <= minY) return null;
        const pad = 12;
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const sw = Math.min(w - sx, maxX - minX + pad * 2);
        const sh = Math.min(h - sy, maxY - minY + pad * 2);

        const out = document.createElement("canvas");
        out.width = sw;
        out.height = sh;
        out.getContext("2d").drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
        return { dataUrl: out.toDataURL("image/png"), width: sw, height: sh };
    }

    function bindSignatureModalOnce(ctx) {
        if (local.sigBound) return;
        local.sigBound = true;

        const modal = document.getElementById("signaturePadModal");
        const cv = document.getElementById("sigPadCanvas");
        if (!modal || !cv) return;

        const getPt = (e) => {
            const r = cv.getBoundingClientRect();
            return {
                x: ((e.clientX - r.left) / Math.max(1, r.width)) * cv.width,
                y: ((e.clientY - r.top) / Math.max(1, r.height)) * cv.height
            };
        };

        cv.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            local.sigDrawing = true;
            local.sigHasInk = true;
            local.sigLastPt = getPt(e);
            const hint = document.getElementById("sigPadHint");
            if (hint) hint.classList.add("hidden");
            const c = cv.getContext("2d");
            c.fillStyle = local.sigColor;
            c.beginPath();
            c.arc(local.sigLastPt.x, local.sigLastPt.y, 2.2, 0, Math.PI * 2);
            c.fill();
            try { cv.setPointerCapture(e.pointerId); } catch (_) {}
            e.preventDefault();
        });

        cv.addEventListener("pointermove", (e) => {
            if (!local.sigDrawing || !local.sigLastPt) return;
            const pt = getPt(e);
            const c = cv.getContext("2d");
            c.strokeStyle = local.sigColor;
            c.lineWidth = 4.2;
            c.lineCap = "round";
            c.lineJoin = "round";
            c.beginPath();
            c.moveTo(local.sigLastPt.x, local.sigLastPt.y);
            c.lineTo(pt.x, pt.y);
            c.stroke();
            local.sigLastPt = pt;
            e.preventDefault();
        });

        const stopSig = () => { local.sigDrawing = false; local.sigLastPt = null; };
        cv.addEventListener("pointerup", stopSig);
        cv.addEventListener("pointercancel", stopSig);

        modal.querySelectorAll("[data-sig-color]").forEach((dot) => {
            dot.addEventListener("click", () => {
                local.sigColor = dot.getAttribute("data-sig-color");
                modal.querySelectorAll("[data-sig-color]").forEach((d) => d.classList.toggle("is-active", d === dot));
            });
        });

        const btnClear = document.getElementById("btnSigClear");
        const btnClose = document.getElementById("btnCloseSigModal");
        const btnCancel = document.getElementById("btnSigCancel");
        const btnConfirm = document.getElementById("btnSigConfirm");

        if (btnClear) btnClear.addEventListener("click", clearSigPadCanvas);
        if (btnClose) btnClose.addEventListener("click", closeSignatureModal);
        if (btnCancel) btnCancel.addEventListener("click", closeSignatureModal);
        modal.addEventListener("click", (e) => { if (e.target === modal) closeSignatureModal(); });

        if (btnConfirm) {
            btnConfirm.addEventListener("click", () => {
                if (!local.sigHasInk) {
                    ctx.showToast("กรุณาวาดลายเซ็นลงบนพื้นที่ก่อนครับ", "warning");
                    return;
                }
                const trimmed = trimSignatureCanvas(cv);
                if (!trimmed) return;

                const sigEntry = { id: nextItemId(), name: "ลายเซ็น", ...trimmed };
                local.savedSignatures.unshift(sigEntry);
                if (local.savedSignatures.length > 6) local.savedSignatures.pop();
                local.stagedImage = sigEntry;
                getRenderer().getCachedImage(sigEntry.dataUrl);

                closeSignatureModal();

                const st = ctx.store.get();
                if (st.document.isLoaded) {
                    const pNum = st.document.activePage || 1;
                    const eff = ctx.pdf.getEffectivePageSize(st.document.pages[pNum - 1]);
                    placeImageObjectAt(pNum, eff.width / 2, eff.height * 0.65, sigEntry, ctx);
                } else {
                    ctx.refreshInspector();
                }
            });
        }
    }

    function openSignatureModal(ctx) {
        bindSignatureModalOnce(ctx);
        const modal = document.getElementById("signaturePadModal");
        const cv = document.getElementById("sigPadCanvas");
        if (!modal || !cv) return;

        modal.classList.remove("hidden");
        ctx.store.setUi({ sigModalOpen: true });

        // Size canvas crisply at 2x
        const wrap = cv.parentElement;
        cv.width = Math.max(400, (wrap ? wrap.clientWidth : 500) * 2);
        cv.height = Math.max(200, (wrap ? wrap.clientHeight : 220) * 2);
        clearSigPadCanvas();
    }

    /* ----------------------------------------------------------------------
       OVERLAY CANVAS RENDERING
       ---------------------------------------------------------------------- */
    function redrawOverlayForPage(pageNum, ctx) {
        const docPagesStack = document.getElementById("docPagesStack");
        if (!docPagesStack) return;
        const unit = docPagesStack.querySelector(`.page-unit[data-page="${pageNum}"]`);
        const canvas = unit && unit.querySelector(".edit-overlay-canvas");
        if (!canvas) return;

        const state = ctx.store.get();
        const pg = state.document.pages[pageNum - 1];
        if (!pg) return;

        const eff = ctx.pdf.getEffectivePageSize(pg);
        const zoom = state.document.zoom || 1;
        const dpr = Math.min(global.devicePixelRatio || 1, 2);
        const pxW = Math.max(1, Math.round(eff.width * zoom * dpr));
        const pxH = Math.max(1, Math.round(eff.height * zoom * dpr));

        if (canvas.width !== pxW || canvas.height !== pxH) {
            canvas.width = pxW;
            canvas.height = pxH;
        }

        const c = canvas.getContext("2d");
        c.clearRect(0, 0, pxW, pxH);

        const activeStroke = (local.activeStroke && local.activeStroke.pageNum === pageNum)
            ? local.activeStroke.stroke
            : null;

        getRenderer().drawEditLayersOnCanvas(c, pg, pxW, pxH, zoom * dpr, {
            selectedItemId: local.selectedItemId,
            editingItemId: local.editingItemId,
            activeStroke
        });
    }

    function redrawAllOverlays(ctx) {
        const state = ctx.store.get();
        if (state.activeTool !== "edit" || !state.document.isLoaded) return;
        for (let p = 1; p <= state.document.pageCount; p++) {
            redrawOverlayForPage(p, ctx);
        }
        renderFloatingObjectBar(ctx);
    }

    function updateOverlayCursors(docPagesStack, state) {
        if (!docPagesStack) return;
        const sub = normalizeSubTool(state.toolOptions.edit.subTool);
        let cls = "cursor-default";
        if (sub === "text") cls = "cursor-text";
        else if (sub === "pen") cls = "cursor-none"; // Beautiful live custom cursor takes over!
        else if (sub === "sign") cls = "cursor-crosshair";

        docPagesStack.querySelectorAll(".edit-overlay-canvas").forEach((cv) => {
            cv.classList.remove("cursor-text", "cursor-crosshair", "cursor-none", "cursor-move", "cursor-nwse", "cursor-default");
            cv.classList.add(cls);
            // Lock browser native axis-locked scroll on the PDF overlay so our JS handles 360° free pan, 2-finger pinch & 1-finger item/pen seamlessly!
            cv.style.touchAction = "none";
        });
        if (sub !== "pen") hideLiveCursor();
    }

    function mountEditOverlays(docPagesStack, ctx) {
        if (!docPagesStack) return;
        const state = ctx.store.get();
        if (state.activeTool !== "edit" || !state.document.isLoaded) return;

        getRenderer().ensureStudioFontsLoaded();

        docPagesStack.querySelectorAll(".page-unit").forEach((unit) => {
            const pageNum = Number(unit.dataset.page);
            const sheet = unit.querySelector(".page-sheet");
            if (!sheet) return;

            let ov = sheet.querySelector(".edit-overlay-canvas");
            if (!ov) {
                ov = document.createElement("canvas");
                ov.className = "edit-overlay-canvas";
                ov.dataset.editPage = String(pageNum);
                sheet.appendChild(ov);
                bindOverlayInteractions(ov, pageNum, ctx);
            }
            redrawOverlayForPage(pageNum, ctx);
        });

        updateOverlayCursors(docPagesStack, state);
        renderFloatingObjectBar(ctx);
    }

    /* ----------------------------------------------------------------------
       EFFORTLESS INLINE TEXT EDITOR (Clean empty placeholder, auto-discard if blank)
       ---------------------------------------------------------------------- */
    function closeInlineEditor(commit, ctx) {
        const existing = document.querySelector(".edit-inline-editor");
        if (!existing) {
            local.editingItemId = null;
            return;
        }
        const pageNum = Number(existing.dataset.pageNum);
        const itemId = existing.dataset.itemId;
        const isBrandNew = existing.dataset.isNew === "1";
        const newText = existing.value;
        existing.remove();
        local.editingItemId = null;

        if (commit && itemId) {
            const trimmed = newText.trim();
            if (!trimmed) {
                if (isBrandNew) {
                    const pg = ctx.store.get().document.pages[pageNum - 1];
                    if (pg) pg.annotations = (pg.annotations || []).filter((a) => a.id !== itemId);
                    if (local.selectedItemId === itemId) local.selectedItemId = null;
                } else {
                    ctx.store.mutatePages((pages) => {
                        const pg = pages[pageNum - 1];
                        if (!pg) return null;
                        pg.annotations = (pg.annotations || []).filter((a) => a.id !== itemId);
                        return pages;
                    }, "ลบข้อความว่าง", { overlayOnly: true });
                    if (local.selectedItemId === itemId) local.selectedItemId = null;
                }
            } else {
                ctx.store.mutatePages((pages) => {
                    const pg = pages[pageNum - 1];
                    if (!pg) return null;
                    const it = (pg.annotations || []).find((a) => a.id === itemId);
                    if (it) it.text = newText;
                    return pages;
                }, isBrandNew ? "เพิ่มข้อความ" : "แก้ไขข้อความ", { overlayOnly: true });
            }
        }

        // Automatically switch back to "Select" mode after finishing text input so clicking elsewhere NEVER spawns unwanted text boxes!
        if (ctx.store.get().toolOptions.edit.subTool === "text") {
            ctx.store.setToolOption("edit", "subTool", "select", { silent: true });
            updateOverlayCursors(document.getElementById("docPagesStack"), ctx.store.get());
        }

        redrawOverlayForPage(pageNum, ctx);
        renderFloatingObjectBar(ctx, false);
        ctx.refreshInspector();
        return true;
    }

    function openInlineEditor(pageNum, item, ctx, isBrandNew) {
        closeInlineEditor(true, ctx);
        if (!item || item.type !== "text") return;

        const unit = document.querySelector(`#docPagesStack .page-unit[data-page="${pageNum}"]`);
        const sheet = unit && unit.querySelector(".page-sheet");
        if (!sheet) return;

        local.editingItemId = item.id;
        document.querySelectorAll(".edit-floating-bar").forEach((n) => n.remove());
        redrawOverlayForPage(pageNum, ctx);

        const zoom = ctx.store.get().document.zoom || 1;
        const ta = document.createElement("textarea");
        ta.className = "edit-inline-editor";
        ta.dataset.pageNum = String(pageNum);
        ta.dataset.itemId = item.id;
        ta.dataset.isNew = isBrandNew ? "1" : "0";
        ta.placeholder = "พิมพ์ข้อความที่นี่...";
        ta.value = isBrandNew ? "" : (item.text || "");
        ta.style.left = Math.max(4, Math.min(sheet.clientWidth - 130, Math.round(item.x * zoom))) + "px";
        ta.style.top = Math.max(4, Math.min(sheet.clientHeight - 40, Math.round(item.y * zoom))) + "px";
        ta.style.fontFamily = `"${item.fontFamily || "Prompt"}", "Prompt", sans-serif`;
        ta.style.fontSize = Math.max(12, Math.round((item.fontSize || 20) * zoom)) + "px";
        ta.style.fontWeight = item.fontWeight || "400";
        ta.style.fontStyle = item.italic ? "italic" : "normal";
        ta.style.color = item.color || "#1E293B";
        ta.style.textAlign = item.align || "left";
        ta.style.letterSpacing = ((item.letterSpacing || 0) * zoom) + "px";

        const autoResize = () => {
            ta.style.height = "auto";
            ta.style.width = "auto";
            ta.style.height = Math.max(34, ta.scrollHeight + 4) + "px";
            ta.style.width = Math.max(160, Math.min(sheet.clientWidth - parseInt(ta.style.left, 10) - 10, ta.scrollWidth + 24)) + "px";
        };

        ta.addEventListener("input", autoResize);
        ta.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                closeInlineEditor(true, ctx);
            } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                closeInlineEditor(true, ctx);
            }
        });
        ta.addEventListener("blur", () => {
            setTimeout(() => closeInlineEditor(true, ctx), 70);
        });

        sheet.appendChild(ta);
        autoResize();
        ta.focus();
        if (!isBrandNew) ta.select();

        // Keep inline editor visible above mobile virtual keyboard
        if (global.innerWidth <= 960) {
            setTimeout(() => {
                try { ta.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (_) {}
            }, 120);
        }
    }

    /* ----------------------------------------------------------------------
       ANNOTATION CREATION & MANIPULATION
       ---------------------------------------------------------------------- */
    function startNewTextAt(pageNum, xPt, yPt, presetText, extraProps, ctx, openEditorNow) {
        const opt = ctx.store.get().toolOptions.edit;
        const item = {
            id: nextItemId(),
            type: "text",
            text: presetText || "",
            x: Math.max(8, xPt),
            y: Math.max(8, yPt),
            fontFamily: opt.fontFamily || "Prompt",
            fontSize: Number(opt.fontSize) || 20,
            fontWeight: opt.fontWeight || "400",
            italic: Boolean(opt.italic),
            letterSpacing: Number(opt.letterSpacing) || 0,
            align: opt.align || "left",
            color: opt.textColor || "#1E293B",
            hasBg: Boolean(opt.hasBg),
            bgColor: opt.bgColor || "#FFFFFF",
            borderColor: null,
            opacity: 100,
            ...extraProps
        };

        if (openEditorNow && !presetText) {
            // Stage temporarily on page; commits to Undo only when user actually types text!
            const pg = ctx.store.get().document.pages[pageNum - 1];
            if (!pg) return;
            pg.annotations = pg.annotations || [];
            pg.annotations.push(item);
            local.selectedPageIdx = pageNum - 1;
            local.selectedItemId = item.id;
            openInlineEditor(pageNum, item, ctx, true);
            return;
        }

        ctx.store.mutatePages((pages) => {
            const pg = pages[pageNum - 1];
            if (!pg) return null;
            pg.annotations = pg.annotations || [];
            pg.annotations.push(item);
            return pages;
        }, "เพิ่มข้อความ", { overlayOnly: true });

        local.selectedPageIdx = pageNum - 1;
        local.selectedItemId = item.id;
        ctx.store.setToolOption("edit", "subTool", "select", { silent: true });
        renderFloatingObjectBar(ctx);
        ctx.refreshInspector();
    }

    function placeTextCenter(presetText, extraProps, openEditorNow, ctx) {
        const st = ctx.store.get();
        if (!st.document.isLoaded) return;
        const pNum = st.document.activePage || 1;
        const eff = ctx.pdf.getEffectivePageSize(st.document.pages[pNum - 1]);
        startNewTextAt(pNum, eff.width * 0.28, eff.height * 0.42, presetText, extraProps, ctx, openEditorNow);
    }

    function placeThaiDate(format, ctx) {
        const d = new Date();
        const dd = String(d.getDate()).padStart(2, "0");
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const be = d.getFullYear() + 543;
        const txt = format === "full" ? `${d.getDate()} ${THAI_MONTHS[d.getMonth()]} ${be}` : `${dd}/${mm}/${be}`;
        placeTextCenter(txt, {}, false, ctx);
        ctx.showToast(`วางวันที่ "${txt}" แล้ว`, "success", 1800);
    }

    function placeQuickStatusStamp(stampId, ctx) {
        const st = STAMPS.find((s) => s.id === stampId);
        if (!st || !ctx.store.get().document.isLoaded) return;
        placeTextCenter(st.label, {
            fontFamily: "Space Grotesk",
            fontSize: 26,
            fontWeight: "700",
            letterSpacing: 2,
            color: st.color,
            borderColor: st.color,
            hasBg: true,
            bgColor: st.bg,
            opacity: 92
        }, false, ctx);
        ctx.showToast(`ประทับตรา ${st.label} แล้ว`, "success", 1800);
    }

    function placeImageObjectAt(pageNum, xPt, yPt, imgInfo, ctx) {
        if (!imgInfo) return;
        const eff = ctx.pdf.getEffectivePageSize(ctx.store.get().document.pages[pageNum - 1]);
        const maxW = Math.min(eff.width * 0.38, 190);
        const ratio = (imgInfo.height || 1) / Math.max(1, imgInfo.width || 1);
        const w = Math.max(48, maxW);
        const h = Math.max(24, w * ratio);

        const item = {
            id: nextItemId(),
            type: "image",
            dataUrl: imgInfo.dataUrl,
            x: Math.max(6, Math.min(eff.width - w - 6, xPt - w / 2)),
            y: Math.max(6, Math.min(eff.height - h - 6, yPt - h / 2)),
            w,
            h,
            opacity: 100
        };

        ctx.store.mutatePages((pages) => {
            const pg = pages[pageNum - 1];
            if (!pg) return null;
            pg.annotations = pg.annotations || [];
            pg.annotations.push(item);
            return pages;
        }, "วางลายเซ็น/รูปภาพ", { overlayOnly: true });

        local.selectedPageIdx = pageNum - 1;
        local.selectedItemId = item.id;
        ctx.store.setToolOption("edit", "subTool", "select");
        renderFloatingObjectBar(ctx);
        ctx.showToast("วางลงหน้าแล้ว — ลากย้ายหรือดึงมุมขวาล่างเพื่อปรับขนาดได้เลย", "success", 2400);
    }

    function applyAutoPageNumbers(ctx) {
        const state = ctx.store.get();
        if (!state.document.isLoaded) return;
        const opt = state.toolOptions.edit;
        const total = state.document.pageCount;

        ctx.store.mutatePages((pages) => {
            pages.forEach((pg, idx) => {
                const p = idx + 1;
                pg.annotations = (pg.annotations || []).filter((a) => !a.isAutoPageNum);
                let text = `หน้า ${p} / ${total}`;
                if (opt.pageNumFormat === "slash") text = `${p} / ${total}`;
                else if (opt.pageNumFormat === "dash") text = `- ${p} -`;
                else if (opt.pageNumFormat === "num") text = String(p);

                const eff = ctx.pdf.getEffectivePageSize(pg);
                let x = eff.width - 96, y = eff.height - 34;
                if (opt.pageNumPos === "bc") { x = eff.width / 2 - 36; y = eff.height - 34; }
                else if (opt.pageNumPos === "bl") { x = 28; y = eff.height - 34; }
                else if (opt.pageNumPos === "tr") { x = eff.width - 96; y = 18; }

                pg.annotations.push({
                    id: nextItemId(),
                    type: "text",
                    isAutoPageNum: true,
                    text, x, y,
                    fontFamily: opt.fontFamily || "Prompt",
                    fontSize: 12,
                    fontWeight: "600",
                    color: "#475569",
                    opacity: 90
                });
            });
            return pages;
        }, "ใส่เลขหน้าอัตโนมัติ", { overlayOnly: true });
        ctx.showToast(`ใส่เลขหน้าครบ ${total} หน้าแล้ว`, "success", 2000);
    }

    function clearAutoPageNumbers(ctx) {
        ctx.store.mutatePages((pages) => {
            pages.forEach((pg) => {
                pg.annotations = (pg.annotations || []).filter((a) => !a.isAutoPageNum);
            });
            return pages;
        }, "ล้างเลขหน้าอัตโนมัติ", { overlayOnly: true });
        ctx.showToast("ล้างเลขหน้าแล้ว", "info", 1800);
    }

    function parseAngle(val, fallback) {
        const n = Number(val);
        return Number.isFinite(n) ? n : fallback;
    }

    function computeWatermarkCoords(eff, pos) {
        if (pos === "tl") return { x: eff.width * 0.24, y: eff.height * 0.16 };
        if (pos === "tr") return { x: eff.width * 0.76, y: eff.height * 0.16 };
        if (pos === "bl") return { x: eff.width * 0.24, y: eff.height * 0.84 };
        if (pos === "br") return { x: eff.width * 0.76, y: eff.height * 0.84 };
        return { x: eff.width / 2, y: eff.height / 2 };
    }

    async function applyWatermark(ctx) {
        const state = ctx.store.get();
        if (!state.document.isLoaded) return;
        const opt = state.toolOptions.edit;
        const text = String(opt.watermarkText || "").trim();
        if (!text) {
            ctx.showToast("กรุณากรอกข้อความลายน้ำก่อนวาง", "warning", 2200);
            return;
        }
        const fontFamily = opt.watermarkFont || "Prompt";
        const er = getRenderer();
        if (er && typeof er.ensureFontLoaded === "function") {
            try { await er.ensureFontLoaded(fontFamily); } catch (_) {}
        }

        const activeIdx = (state.document.activePage || 1) - 1;
        const isTiled = opt.watermarkPos === "tiled";
        const angle = parseAngle(opt.watermarkAngle, -35);
        const fontSize = Math.max(10, Math.min(200, Number(opt.watermarkSize) || 48));
        const opacity = Math.max(5, Math.min(100, Number(opt.watermarkOpacity) || 25));

        ctx.store.mutatePages((pages) => {
            pages.forEach((pg, idx) => {
                if (opt.watermarkScope === "current" && idx !== activeIdx) return;
                pg.annotations = (pg.annotations || []).filter((a) => a.type !== "watermark");
                const eff = ctx.pdf.getEffectivePageSize(pg);
                const coords = computeWatermarkCoords(eff, opt.watermarkPos);

                pg.annotations.push({
                    id: nextItemId(),
                    type: "watermark",
                    text,
                    x: coords.x,
                    y: coords.y,
                    tiled: isTiled,
                    fontFamily,
                    fontSize,
                    fontWeight: "700",
                    color: opt.watermarkColor || "#64748B",
                    angle,
                    opacity
                });
            });
            return pages;
        }, "วางลายน้ำเอกสาร", { overlayOnly: true });
        ctx.showToast(opt.watermarkScope === "current" ? `วางลายน้ำหน้า ${activeIdx + 1} เรียบร้อย` : "วางลายน้ำครบทุกหน้าเรียบร้อย", "success", 2000);
    }

    function liveSyncExistingWatermarks(ctx, reposition) {
        const state = ctx.store.get();
        if (!state.document.isLoaded) return;
        const opt = state.toolOptions.edit;
        const text = String(opt.watermarkText || "").trim();
        const activeIdx = (state.document.activePage || 1) - 1;
        const angle = parseAngle(opt.watermarkAngle, -35);
        const fontSize = Math.max(10, Math.min(200, Number(opt.watermarkSize) || 48));
        const opacity = Math.max(5, Math.min(100, Number(opt.watermarkOpacity) || 25));
        const isTiled = opt.watermarkPos === "tiled";

        let touched = false;
        state.document.pages.forEach((pg, idx) => {
            if (opt.watermarkScope === "current" && idx !== activeIdx) return;
            const wm = (pg.annotations || []).find((a) => a.type === "watermark");
            if (!wm) return;
            touched = true;
            if (text) wm.text = text;
            wm.fontFamily = opt.watermarkFont || "Prompt";
            wm.fontSize = fontSize;
            wm.color = opt.watermarkColor || "#64748B";
            wm.angle = angle;
            wm.opacity = opacity;
            wm.tiled = isTiled;
            if (reposition) {
                const eff = ctx.pdf.getEffectivePageSize(pg);
                const coords = computeWatermarkCoords(eff, opt.watermarkPos);
                wm.x = coords.x;
                wm.y = coords.y;
            }
        });
        if (touched) {
            redrawAllOverlays(ctx);
            if (typeof ctx.refreshThumbnails === "function") {
                ctx.refreshThumbnails(null, 90);
            }
        }
    }

    function removeWatermarks(ctx) {
        const state = ctx.store.get();
        if (!state.document.isLoaded) return;
        const opt = state.toolOptions.edit;
        const activeIdx = (state.document.activePage || 1) - 1;
        let removedCount = 0;

        ctx.store.mutatePages((pages) => {
            pages.forEach((pg, idx) => {
                if (opt.watermarkScope === "current" && idx !== activeIdx) return;
                const before = (pg.annotations || []).length;
                pg.annotations = (pg.annotations || []).filter((a) => a.type !== "watermark");
                removedCount += before - pg.annotations.length;
            });
            return removedCount > 0 ? pages : null;
        }, opt.watermarkScope === "current" ? `ลบลายน้ำหน้า ${activeIdx + 1}` : "ลบลายน้ำทั้งหมด", { overlayOnly: true });

        if (removedCount > 0) {
            ctx.showToast(opt.watermarkScope === "current" ? `ลบลายน้ำหน้า ${activeIdx + 1} แล้ว` : "ลบลายน้ำทุกหน้าแล้ว", "info", 1800);
        } else {
            ctx.showToast("ไม่พบลายน้ำในขอบเขตที่เลือก", "info", 1800);
        }
    }

    function updateSelectedItemProp(prop, value, ctx) {
        const pair = getSelectedPair(ctx.store.get());
        if (!pair) return;
        ctx.store.mutatePages((pages) => {
            const it = pages[pair.pageIdx] && (pages[pair.pageIdx].annotations || []).find((a) => a.id === pair.item.id);
            if (!it) return null;
            it[prop] = value;
            return pages;
        }, "ปรับรูปแบบวัตถุ", { overlayOnly: true });
        renderFloatingObjectBar(ctx);
    }

    function deleteSelectedItem(ctx) {
        const pair = getSelectedPair(ctx.store.get());
        if (!pair) return;
        ctx.store.mutatePages((pages) => {
            const pg = pages[pair.pageIdx];
            if (!pg) return null;
            pg.annotations = (pg.annotations || []).filter((a) => a.id !== pair.item.id);
            return pages;
        }, "ลบวัตถุ", { overlayOnly: true });
        local.selectedItemId = null;
        local.selectedPageIdx = -1;
        renderFloatingObjectBar(ctx);
        ctx.refreshInspector();
    }

    function duplicateSelectedItem(ctx) {
        const pair = getSelectedPair(ctx.store.get());
        if (!pair) return;
        const clone = { ...pair.item, id: nextItemId(), x: (pair.item.x || 0) + 18, y: (pair.item.y || 0) + 18 };
        ctx.store.mutatePages((pages) => {
            const pg = pages[pair.pageIdx];
            if (!pg) return null;
            pg.annotations = pg.annotations || [];
            pg.annotations.push(clone);
            return pages;
        }, "ทำซ้ำวัตถุ", { overlayOnly: true });
        local.selectedItemId = clone.id;
        renderFloatingObjectBar(ctx);
        ctx.refreshInspector();
    }

    function reorderSelectedLayer(delta, ctx) {
        const pair = getSelectedPair(ctx.store.get());
        if (!pair) return;
        ctx.store.mutatePages((pages) => {
            const arr = pages[pair.pageIdx] && pages[pair.pageIdx].annotations;
            if (!arr) return null;
            const idx = arr.findIndex((a) => a.id === pair.item.id);
            const target = idx + delta;
            if (idx === -1 || target < 0 || target >= arr.length) return null;
            const [moved] = arr.splice(idx, 1);
            arr.splice(target, 0, moved);
            return pages;
        }, "ปรับลำดับชั้น", { overlayOnly: true });
    }

    function copySelectedItem(ctx) {
        const pair = getSelectedPair(ctx.store.get());
        if (!pair) return;
        local.clipboardItem = { ...pair.item };
        ctx.showToast("คัดลอกแล้ว (กด Ctrl+V เพื่อวาง)", "info", 1800);
    }

    function pasteClipboardItem(ctx) {
        if (!local.clipboardItem || !ctx.store.get().document.isLoaded) return;
        const pageIdx = (ctx.store.get().document.activePage || 1) - 1;
        const clone = { ...local.clipboardItem, id: nextItemId(), x: (local.clipboardItem.x || 40) + 16, y: (local.clipboardItem.y || 40) + 16 };
        ctx.store.mutatePages((pages) => {
            const pg = pages[pageIdx];
            if (!pg) return null;
            pg.annotations = pg.annotations || [];
            pg.annotations.push(clone);
            return pages;
        }, "วางวัตถุ", { overlayOnly: true });
        local.selectedPageIdx = pageIdx;
        local.selectedItemId = clone.id;
        renderFloatingObjectBar(ctx);
        ctx.refreshInspector();
    }

    function isPointNearStroke(pt, stroke, radiusPt) {
        const pts = stroke.points || [];
        if (!pts.length || stroke.kind === "eraser_partial") return false;
        const r = Math.max(radiusPt, (stroke.size || 4) * 1.4);

        if ((stroke.kind === "rect" || stroke.kind === "rectFill" || stroke.kind === "circle") && pts.length >= 2) {
            const a = pts[0], b = pts[pts.length - 1];
            return pt.x >= Math.min(a.x, b.x) - r && pt.x <= Math.max(a.x, b.x) + r &&
                   pt.y >= Math.min(a.y, b.y) - r && pt.y <= Math.max(a.y, b.y) + r;
        }
        for (let i = 0; i < pts.length; i++) {
            const dx = pts[i].x - pt.x, dy = pts[i].y - pt.y;
            if (dx * dx + dy * dy <= r * r) return true;
        }
        return false;
    }

    /* ----------------------------------------------------------------------
       OVERLAY POINTER INTERACTIONS (WITH LIVE CURSOR & GENEROUS TOUCH HITBOX)
       ---------------------------------------------------------------------- */
    function getPtCoords(e, canvas, pageItem, ctx) {
        const rect = canvas.getBoundingClientRect();
        const eff = ctx.pdf.getEffectivePageSize(pageItem);
        return {
            x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * eff.width,
            y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * eff.height
        };
    }

    function hitTestAnnotations(pt, pageItem, canvasCtx, allowWatermark) {
        const items = pageItem.annotations || [];
        const er = getRenderer();
        for (let i = items.length - 1; i >= 0; i--) {
            const it = items[i];
            if (it.type === "watermark" && (!allowWatermark || it.tiled)) continue;
            const b = er.getItemBoundsPt(it, canvasCtx);

            // Generous 20pt touch-friendly resize handle hitbox!
            if (it.id === local.selectedItemId && (it.type === "text" || it.type === "image")) {
                if (Math.abs(pt.x - (b.x + b.w)) <= 20 && Math.abs(pt.y - (b.y + b.h)) <= 20) {
                    return { item: it, mode: "resize", bounds: b };
                }
            }
            if (pt.x >= b.x - 6 && pt.x <= b.x + b.w + 6 && pt.y >= b.y - 6 && pt.y <= b.y + b.h + 6) {
                return { item: it, mode: "move", bounds: b };
            }
        }
        return null;
    }

    function cancelActiveTouchGesture(ctx) {
        if (!local.drag && !local.activeStroke) return;
        const d = local.drag;
        local.drag = null;
        local.activeStroke = null;
        if (d && (d.type === "move" || d.type === "resize")) {
            const pg = ctx.store.get().document.pages[d.pageNum - 1];
            const it = pg && (pg.annotations || []).find((a) => a.id === d.itemId);
            if (it) {
                it.x = d.origX;
                it.y = d.origY;
                if (it.type === "image") { it.w = d.origW; it.h = d.origH; }
                if (it.type === "text") { it.fontSize = d.origFontSize; }
            }
        }
        if (d && d.pageNum) redrawOverlayForPage(d.pageNum, ctx);
        renderFloatingObjectBar(ctx, false);
    }

    function bindOverlayInteractions(canvas, pageNum, ctx) {
        // Smart Mobile Touch: in Select mode, 1 finger on an item stops propagation so the item drags cleanly;
        // 1 finger on blank paper bubbles to stageViewport's 360° free touch pan + inertia; 2 fingers ALWAYS pan & zoom!
        canvas.addEventListener("touchstart", (e) => {
            if (e.touches.length >= 2) {
                cancelActiveTouchGesture(ctx);
                return;
            }
            if (e.touches.length !== 1) return;
            const state = ctx.store.get();
            const pg = state.document.pages[pageNum - 1];
            if (!pg) return;
            const sub = normalizeSubTool(state.toolOptions.edit.subTool);
            if (sub === "select") {
                const t = e.touches[0];
                const pt = getPtCoords(t, canvas, pg, ctx);
                const hit = hitTestAnnotations(pt, pg, canvas.getContext("2d"), state.toolOptions.edit.watermarkUnlocked);
                if (hit) {
                    // Claim touch exclusively for moving/resizing this item (don't trigger stageViewport touchPan!)
                    e.stopPropagation();
                    e.preventDefault();
                }
            }
        }, { passive: false });

        canvas.addEventListener("pointerenter", (e) => {
            if (e.pointerType !== "touch") updateLiveCursorVisual(e.clientX, e.clientY, ctx.store.get());
        });

        canvas.addEventListener("pointerleave", () => {
            hideLiveCursor();
        });

        canvas.addEventListener("pointerdown", (e) => {
            if (e.isPrimary === false) return;
            if (e.button !== 0 && e.pointerType === "mouse") return;
            const wasEditing = Boolean(local.editingItemId || document.querySelector(".edit-inline-editor"));
            if (wasEditing) {
                closeInlineEditor(true, ctx);
                // Clicking outside while typing simply finishes typing & returns to Select cleanly — never spawns another box!
                e.preventDefault();
                return;
            }

            const state = ctx.store.get();
            const pg = state.document.pages[pageNum - 1];
            if (!pg) return;

            ctx.store.setActivePage(pageNum);
            const opt = state.toolOptions.edit;
            const sub = normalizeSubTool(opt.subTool);
            const pt = getPtCoords(e, canvas, pg, ctx);

            if (sub === "text") {
                // If user clicks an existing text item while in Text mode, edit it immediately instead of stacking!
                const hit = hitTestAnnotations(pt, pg, canvas.getContext("2d"), false);
                if (hit && hit.item.type === "text") {
                    local.selectedPageIdx = pageNum - 1;
                    local.selectedItemId = hit.item.id;
                    openInlineEditor(pageNum, hit.item, ctx, false);
                } else {
                    startNewTextAt(pageNum, pt.x, pt.y, "", {}, ctx, true);
                }
                e.stopPropagation();
                e.preventDefault();
                return;
            }

            if (sub === "sign") {
                if (local.stagedImage) {
                    placeImageObjectAt(pageNum, pt.x, pt.y, local.stagedImage, ctx);
                } else {
                    openSignatureModal(ctx);
                }
                e.stopPropagation();
                e.preventDefault();
                return;
            }

            if (sub === "pen") {
                if (e.pointerType !== "touch") updateLiveCursorVisual(e.clientX, e.clientY, state);

                if (local.penTab === "eraser") {
                    if (opt.eraserMode === "whole") {
                        const rad = (opt.eraserSize || 24) / 2;
                        if ((pg.inkStrokes || []).some((st) => isPointNearStroke(pt, st, rad))) {
                            ctx.store.mutatePages((pages) => {
                                const tPg = pages[pageNum - 1];
                                if (!tPg) return null;
                                tPg.inkStrokes = (tPg.inkStrokes || []).filter((st) => !isPointNearStroke(pt, st, rad));
                                return pages;
                            }, "ลบเส้นหมึกทั้งเส้น", { overlayOnly: true });
                        }
                        local.drag = { type: "erase_whole", pageNum };
                    } else {
                        local.activeStroke = {
                            pageNum,
                            stroke: { id: nextItemId(), kind: "eraser_partial", size: Number(opt.eraserSize) || 24, points: [pt] }
                        };
                        local.drag = { type: "erase_partial", pageNum };
                        redrawOverlayForPage(pageNum, ctx);
                    }
                } else {
                    let kind = "solid";
                    if (local.penTab === "highlighter") kind = "highlighter";
                    else if (local.penTab === "shape") kind = SHAPE_STYLES.some((s) => s.id === opt.drawStyle) ? opt.drawStyle : "rect";
                    else kind = opt.drawStyle === "dashed" ? "dashed" : "solid";

                    local.activeStroke = {
                        pageNum,
                        stroke: {
                            id: nextItemId(),
                            kind,
                            color: opt.drawColor || (kind === "highlighter" ? "#FDE047" : "#E11D48"),
                            size: Number(opt.drawSize) || (kind === "highlighter" ? 8 : 3),
                            opacity: kind === "highlighter" ? 40 : (Number(opt.drawOpacity) || 100),
                            points: [pt]
                        }
                    };
                    local.drag = { type: "draw", pageNum };
                    redrawOverlayForPage(pageNum, ctx);
                }

                try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
                e.stopPropagation();
                e.preventDefault();
                return;
            }

            // Select mode (Context-Aware + supports unlocked watermark drag!)
            const hit = hitTestAnnotations(pt, pg, canvas.getContext("2d"), opt.watermarkUnlocked);
            if (!hit) {
                if (local.selectedItemId) {
                    local.selectedItemId = null;
                    local.selectedPageIdx = -1;
                    redrawAllOverlays(ctx);
                    ctx.refreshInspector();
                }
                return;
            }

            const now = Date.now();
            const isDbl = (local.lastClickId === hit.item.id && (now - local.lastClickTime) < 350);
            local.lastClickTime = now;
            local.lastClickId = hit.item.id;

            local.selectedPageIdx = pageNum - 1;
            local.selectedItemId = hit.item.id;

            if (isDbl && hit.item.type === "text") {
                openInlineEditor(pageNum, hit.item, ctx, false);
                e.preventDefault();
                return;
            }

            local.drag = {
                type: hit.mode,
                pageNum,
                itemId: hit.item.id,
                startPt: pt,
                origX: hit.item.x,
                origY: hit.item.y,
                origW: hit.item.w || hit.bounds.w,
                origH: hit.item.h || hit.bounds.h,
                origFontSize: hit.item.fontSize || 20,
                moved: false
            };

            try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
            redrawAllOverlays(ctx);
            ctx.refreshInspector();
            e.stopPropagation();
            e.preventDefault();
        });

        canvas.addEventListener("pointermove", (e) => {
            const state = ctx.store.get();
            if (e.pointerType !== "touch") {
                updateLiveCursorVisual(e.clientX, e.clientY, state);
            }

            if (!local.drag || local.drag.pageNum !== pageNum) return;
            const pg = state.document.pages[pageNum - 1];
            if (!pg) return;
            const pt = getPtCoords(e, canvas, pg, ctx);

            if (local.drag.type === "draw" || local.drag.type === "erase_partial") {
                if (!local.activeStroke) return;
                const st = local.activeStroke.stroke;
                const isShape = st.kind === "line" || st.kind === "rect" || st.kind === "rectFill" || st.kind === "circle";
                if (isShape) st.points = [st.points[0], pt];
                else st.points.push(pt);
                redrawOverlayForPage(pageNum, ctx);
                return;
            }

            if (local.drag.type === "erase_whole") {
                const rad = (state.toolOptions.edit.eraserSize || 24) / 2;
                if ((pg.inkStrokes || []).some((st) => isPointNearStroke(pt, st, rad))) {
                    ctx.store.mutatePages((pages) => {
                        const tPg = pages[pageNum - 1];
                        if (!tPg) return null;
                        tPg.inkStrokes = (tPg.inkStrokes || []).filter((st) => !isPointNearStroke(pt, st, rad));
                        return pages;
                    }, "ลบเส้นหมึกทั้งเส้น", { overlayOnly: true });
                }
                return;
            }

            const it = (pg.annotations || []).find((a) => a.id === local.drag.itemId);
            if (!it) return;
            const dx = pt.x - local.drag.startPt.x;
            const dy = pt.y - local.drag.startPt.y;
            if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) local.drag.moved = true;

            if (local.drag.type === "move") {
                it.x = local.drag.origX + dx;
                it.y = local.drag.origY + dy;
            } else if (local.drag.type === "resize") {
                if (it.type === "image") {
                    const aspect = (local.drag.origH || 1) / Math.max(1, local.drag.origW || 1);
                    const newW = Math.max(24, local.drag.origW + dx);
                    it.w = newW;
                    it.h = newW * aspect;
                } else if (it.type === "text") {
                    const factor = Math.max(0.35, (local.drag.origW + dx) / Math.max(20, local.drag.origW));
                    it.fontSize = Math.max(8, Math.min(200, Math.round(local.drag.origFontSize * factor)));
                }
            }
            redrawOverlayForPage(pageNum, ctx);
            renderFloatingObjectBar(ctx, true);
            if (typeof ctx.refreshThumbnails === "function") {
                ctx.refreshThumbnails(pageNum, 110);
            }
        });

        const endDrag = () => {
            if (!local.drag || local.drag.pageNum !== pageNum) return;
            const d = local.drag;
            local.drag = null;

            if ((d.type === "draw" || d.type === "erase_partial") && local.activeStroke) {
                const finished = local.activeStroke.stroke;
                local.activeStroke = null;
                ctx.store.mutatePages((pages) => {
                    const pg = pages[pageNum - 1];
                    if (!pg) return null;
                    pg.inkStrokes = pg.inkStrokes || [];
                    pg.inkStrokes.push(finished);
                    return pages;
                }, d.type === "erase_partial" ? "ลบหมึกบางส่วน" : "วาดเส้น/รูปทรง", { overlayOnly: true });
                return;
            }

            if ((d.type === "move" || d.type === "resize") && d.moved) {
                const pg = ctx.store.get().document.pages[pageNum - 1];
                const it = pg && (pg.annotations || []).find((a) => a.id === d.itemId);
                if (it) {
                    const finalX = it.x, finalY = it.y, finalW = it.w, finalH = it.h, finalFs = it.fontSize;
                    it.x = d.origX; it.y = d.origY;
                    if (it.type === "image") { it.w = d.origW; it.h = d.origH; }
                    if (it.type === "text") { it.fontSize = d.origFontSize; }

                    ctx.store.mutatePages((pages) => {
                        const target = pages[pageNum - 1] && (pages[pageNum - 1].annotations || []).find((a) => a.id === d.itemId);
                        if (!target) return null;
                        target.x = finalX; target.y = finalY;
                        if (target.type === "image") { target.w = finalW; target.h = finalH; }
                        if (target.type === "text") { target.fontSize = finalFs; }
                        return pages;
                    }, d.type === "move" ? "ย้ายตำแหน่งวัตถุ" : "ปรับขนาดวัตถุ", { overlayOnly: true });
                }
            }
            renderFloatingObjectBar(ctx, false);
        };

        canvas.addEventListener("pointerup", endDrag);
        canvas.addEventListener("pointercancel", endDrag);
    }

    /* ----------------------------------------------------------------------
       EXPORT: HYBRID VECTOR+PNG PDF & 4-FORMAT IMAGES
       ---------------------------------------------------------------------- */
    async function runEditPdfExport(ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) return;

        closeInlineEditor(true, ctx);
        const baseName = ctx.pdf.sanitizeFilename(doc.fileName.replace(/\.pdf$/i, ""), "document");
        const outName = `edited_${baseName}.pdf`;

        ctx.store.setLoading(true, `กำลังบันทึก Hybrid Vector+PNG PDF (${doc.pages.length} หน้า)...`);
        try {
            const bytes = await ctx.pdf.synthesizePdfFromPages(doc.pages, doc.sources, {
                normalizeA4: state.toolOptions.merge.normalizeA4,
                addPageNumbers: state.toolOptions.merge.addPageNumbers,
                pageNumberPos: state.toolOptions.merge.pageNumberPos
            });
            ctx.store.setLoading(false);

            await ctx.openResultModal({
                badge: "EDIT PDF · HYBRID VECTOR + PNG",
                title: "บันทึกไฟล์ PDF ที่แก้ไขเรียบร้อย",
                subtitle: `${outName} · ${doc.pages.length} หน้า · ${ctx.pdf.formatFileSize(bytes.byteLength)}`,
                primaryLabel: "ดาวน์โหลด PDF (.PDF)",
                files: [{ name: outName, bytes, pageCount: doc.pages.length, rangeLabel: `${doc.pages.length} หน้า` }],
                onDownloadAll: async (files) => {
                    ctx.pdf.downloadBytes(files[0].bytes, files[0].name, "application/pdf");
                    ctx.showToast(`ดาวน์โหลด ${files[0].name} เรียบร้อย`, "success");
                },
                onApplyToWorkspace: async (file) => {
                    await ctx.loadPdfFromBytes(file.bytes, file.name);
                    ctx.showToast("อัปเดตเอกสารกลางด้วยฉบับที่แก้ไขเรียบร้อย", "success");
                }
            });
        } catch (err) {
            ctx.store.setLoading(false);
            ctx.showToast("บันทึก PDF ไม่สำเร็จ: " + (err.message || err), "error", 4500);
        }
    }

    async function exportImagesFormat(fmt, allPages, ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) return;

        closeInlineEditor(true, ctx);
        const indices = allPages ? doc.pages.map((_, i) => i) : [Math.max(0, Math.min(doc.pages.length - 1, (doc.activePage || 1) - 1))];
        const baseName = ctx.pdf.sanitizeFilename(doc.fileName.replace(/\.pdf$/i, ""), "document");
        const mimeMap = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", bmp: "image/bmp" };
        const mime = mimeMap[fmt] || "image/png";

        ctx.store.setLoading(true, `กำลังส่งออกรูปภาพ ${fmt.toUpperCase()} (${indices.length} หน้า)...`);
        try {
            const off = document.createElement("canvas");
            const renderBytes = async (idx) => {
                await ctx.pdf.renderUnifiedPageToCanvas(doc.pages[idx], doc.sources, off, 2.4, 1);
                if (fmt === "bmp") return getRenderer().canvasToBmpBytes(off);
                const res = await fetch(off.toDataURL(mime, 0.94));
                return new Uint8Array(await res.arrayBuffer());
            };

            if (indices.length === 1) {
                const bytes = await renderBytes(indices[0]);
                ctx.pdf.downloadBytes(bytes, `${baseName}_p${indices[0] + 1}.${fmt}`, mime);
                ctx.showToast(`ดาวน์โหลดรูปหน้า ${indices[0] + 1} (.${fmt.toUpperCase()}) เรียบร้อย`, "success");
            } else {
                await ctx.cdn.ensureJSZip();
                const zip = new global.JSZip();
                for (let k = 0; k < indices.length; k++) {
                    ctx.store.setLoading(true, `กำลังสร้างรูปหน้า ${k + 1} / ${indices.length}...`);
                    const bytes = await renderBytes(indices[k]);
                    const pad = String(indices[k] + 1).padStart(String(doc.pageCount).length, "0");
                    zip.file(`${baseName}_p${pad}.${fmt}`, bytes);
                }
                const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 5 } });
                ctx.pdf.downloadBytes(zipBytes, `${baseName}_images_${fmt}.zip`, "application/zip");
                ctx.showToast(`ดาวน์โหลดรูป ${indices.length} หน้า (.ZIP) เรียบร้อย`, "success");
            }
        } catch (err) {
            ctx.showToast("ส่งออกรูปภาพไม่สำเร็จ: " + (err.message || err), "error");
        } finally {
            ctx.store.setLoading(false);
        }
    }

    /* ----------------------------------------------------------------------
       CLEAN, MINIMAL-LUXURY INSPECTOR PANELS (PROGRESSIVE DISCLOSURE)
       ---------------------------------------------------------------------- */
    function renderTextStyleControls(opt, esc, isContextEdit) {
        const fonts = getRenderer().STUDIO_FONTS;
        const q = (opt.fontSearch || "").trim().toLowerCase();
        const cat = opt.fontCategory || "all";
        const filtered = fonts.filter((f) => {
            if (cat !== "all" && f.cat !== cat) return false;
            if (q && !f.name.toLowerCase().includes(q) && !f.label.toLowerCase().includes(q)) return false;
            return true;
        });

        return `
            <div class="panel-section">
                <div class="panel-section-head">
                    <span class="panel-section-title"><i class="fa-solid fa-font"></i> ${isContextEdit ? "ปรับข้อความที่เลือก" : "รูปแบบข้อความ"}</span>
                    <span class="mono" style="font-size:11px;color:var(--tool-accent);font-weight:700">${opt.fontSize} px</span>
                </div>

                ${!isContextEdit ? `
                    <button type="button" class="btn btn-tool btn-sm btn-block" data-tool-action="placeText">
                        <i class="fa-solid fa-plus"></i> วางข้อความกลางหน้า (หรือแตะที่กระดาษ)
                    </button>
                ` : `
                    <button type="button" class="btn btn-tool btn-sm btn-block" data-tool-action="editSelText">
                        <i class="fa-solid fa-pen"></i> แก้ไขข้อความนี้
                    </button>
                `}

                <!-- 6 Popular Quick Fonts -->
                <div class="seg-grid seg-grid-3">
                    ${QUICK_FONTS.map((f) => `
                        <button type="button" class="choice-btn ${opt.fontFamily === f.name ? "is-active" : ""}"
                            style="font-family:'${f.name}',Prompt,sans-serif"
                            data-set-opt="fontFamily" data-val="${esc(f.name)}">
                            <span>${esc(f.label)}</span>
                        </button>
                    `).join("")}
                </div>

                <!-- Size & Quick Style -->
                <div style="display:flex;align-items:center;gap:6px">
                    <button type="button" class="btn btn-secondary btn-sm" data-tool-action="stepFont" data-payload="-2">A-</button>
                    <input class="field-range" type="range" min="8" max="120" value="${opt.fontSize}" data-opt="fontSize" data-type="number">
                    <button type="button" class="btn btn-secondary btn-sm" data-tool-action="stepFont" data-payload="2">A+</button>
                </div>

                <div class="swatch-row">
                    ${COLORS.map((c) => `
                        <button type="button" class="swatch-dot ${opt.textColor === c ? "is-active" : ""}" style="background:${c}" data-set-opt="textColor" data-val="${c}"></button>
                    `).join("")}
                    <input type="color" value="${opt.textColor}" data-opt="textColor" title="สีอิสระ" style="width:24px;height:24px;border:none;background:none;cursor:pointer">
                </div>

                <div class="seg-grid seg-grid-4">
                    <button type="button" class="choice-btn ${opt.fontWeight === "400" ? "is-active" : ""}" data-set-opt="fontWeight" data-val="400">ปกติ</button>
                    <button type="button" class="choice-btn ${opt.fontWeight === "700" ? "is-active" : ""}" data-set-opt="fontWeight" data-val="700"><strong>หนา</strong></button>
                    <button type="button" class="choice-btn ${opt.italic ? "is-active" : ""}" data-tool-action="toggleItalic"><em>เอียง</em></button>
                    <button type="button" class="choice-btn ${opt.hasBg ? "is-active" : ""}" data-tool-action="toggleBg">พื้นหลัง</button>
                </div>

                <!-- Collapsible Full 34 Fonts & Fine Spacing -->
                <details class="lux-accordion">
                    <summary><span>ฟอนต์ทั้งหมด (34 ฟอนต์) &amp; ปรับละเอียด</span><i class="fa-solid fa-chevron-down acc-chevron"></i></summary>
                    <div class="lux-accordion-body">
                        <input class="field-input" type="search" placeholder="ค้นหาฟอนต์..." value="${esc(opt.fontSearch)}" data-opt="fontSearch" data-live-input="1">
                        <div class="seg-grid seg-grid-4">
                            <button type="button" class="choice-btn ${cat === "all" ? "is-active" : ""}" data-set-opt="fontCategory" data-val="all">ทั้งหมด</button>
                            <button type="button" class="choice-btn ${cat === "thai" ? "is-active" : ""}" data-set-opt="fontCategory" data-val="thai">ไทย</button>
                            <button type="button" class="choice-btn ${cat === "handwriting" ? "is-active" : ""}" data-set-opt="fontCategory" data-val="handwriting">ลายมือ</button>
                            <button type="button" class="choice-btn ${cat === "en" ? "is-active" : ""}" data-set-opt="fontCategory" data-val="en">อังกฤษ</button>
                        </div>
                        <div class="font-picker-list">
                            ${filtered.map((f) => `
                                <button type="button" class="font-picker-item ${opt.fontFamily === f.name ? "is-active" : ""}"
                                    style="font-family:'${f.name}',Prompt,sans-serif"
                                    data-set-opt="fontFamily" data-val="${esc(f.name)}">
                                    <span class="truncate">${esc(f.label)}</span>
                                    <span class="font-cat-tag">${f.cat.toUpperCase()}</span>
                                </button>
                            `).join("")}
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>ระยะห่างตัวอักษร</span><span class="mono">${opt.letterSpacing} px</span></label>
                            <input class="field-range" type="range" min="0" max="10" step="0.5" value="${opt.letterSpacing}" data-opt="letterSpacing" data-type="number">
                        </div>
                    </div>
                </details>
            </div>
        `;
    }

    function renderActiveModePanel(state, pair) {
        const opt = state.toolOptions.edit;
        const sub = normalizeSubTool(opt.subTool);
        const esc = NS.libs.pdf.escapeHtml;

        if (sub === "text") {
            return renderTextStyleControls(opt, esc, false);
        }

        if (sub === "pen") {
            const swatchList = local.penTab === "highlighter" ? HIGHLIGHT_COLORS : COLORS;
            return `
                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-pen-nib"></i> ปากกา · ไฮไลต์ · ยางลบ</span>
                    </div>
                    <div class="seg-grid seg-grid-4">
                        ${PEN_TABS.map((t) => `
                            <button type="button" class="choice-btn ${local.penTab === t.id ? "is-active" : ""}" data-tool-action="setPenTab" data-payload="${t.id}">
                                <i class="${t.icon}"></i>
                                <span>${t.label}</span>
                            </button>
                        `).join("")}
                    </div>

                    ${local.penTab === "eraser" ? `
                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="choice-btn ${opt.eraserMode === "partial" ? "is-active" : ""}" data-set-opt="eraserMode" data-val="partial">ลบบางส่วน</button>
                            <button type="button" class="choice-btn ${opt.eraserMode === "whole" ? "is-active" : ""}" data-set-opt="eraserMode" data-val="whole">ลบทั้งเส้น</button>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>ขนาดหัวยางลบ</span><span class="mono">${opt.eraserSize} px</span></label>
                            <input class="field-range" type="range" min="8" max="90" value="${opt.eraserSize}" data-opt="eraserSize" data-type="number">
                        </div>
                        <button type="button" class="btn btn-ghost btn-sm btn-block" style="color:var(--color-danger)" data-tool-action="clearPageInk">
                            <i class="fa-solid fa-broom"></i> ล้างเส้นหมึกหน้านี้ทั้งหมด
                        </button>
                    ` : `
                        ${local.penTab === "draw" ? `
                            <div class="seg-grid seg-grid-2">
                                <button type="button" class="choice-btn ${opt.drawStyle !== "dashed" ? "is-active" : ""}" data-set-opt="drawStyle" data-val="solid">เส้นทึบ</button>
                                <button type="button" class="choice-btn ${opt.drawStyle === "dashed" ? "is-active" : ""}" data-set-opt="drawStyle" data-val="dashed">เส้นประ</button>
                            </div>
                        ` : ""}
                        ${local.penTab === "shape" ? `
                            <div class="seg-grid seg-grid-4">
                                ${SHAPE_STYLES.map((s) => `
                                    <button type="button" class="choice-btn ${opt.drawStyle === s.id ? "is-active" : ""}" data-set-opt="drawStyle" data-val="${s.id}">${s.label}</button>
                                `).join("")}
                            </div>
                        ` : ""}
                        <div class="swatch-row">
                            ${swatchList.map((c) => `
                                <button type="button" class="swatch-dot ${opt.drawColor === c ? "is-active" : ""}" style="background:${c}" data-set-opt="drawColor" data-val="${c}"></button>
                            `).join("")}
                            <input type="color" value="${opt.drawColor}" data-opt="drawColor" title="สีอิสระ" style="width:24px;height:24px;border:none;background:none;cursor:pointer">
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>ขนาดหัวปากกา</span><span class="mono">${opt.drawSize} px</span></label>
                            <input class="field-range" type="range" min="1" max="32" value="${opt.drawSize}" data-opt="drawSize" data-type="number">
                        </div>
                    `}
                </div>
            `;
        }

        if (sub === "sign") {
            return `
                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-signature"></i> เซ็นชื่อ &amp; แทรกรูปภาพ</span>
                    </div>
                    <button type="button" class="btn btn-tool btn-block" data-tool-action="openSigPad">
                        <i class="fa-solid fa-signature"></i> วาดลายเซ็นใหม่ (Signature Pad)
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm btn-block" data-tool-action="pickImage">
                        <i class="fa-regular fa-image"></i> อัปโหลดรูปลายเซ็น / รูปภาพ
                    </button>

                    ${local.savedSignatures.length > 0 ? `
                        <div class="field-label"><span>ลายเซ็นที่บันทึกไว้ (แตะเพื่อวางซ้ำ)</span></div>
                        <div class="seg-grid seg-grid-2">
                            ${local.savedSignatures.map((sig, sIdx) => `
                                <button type="button" class="choice-btn" style="padding:6px;background:#FFFFFF" data-tool-action="placeSavedSig" data-payload="${sIdx}">
                                    <img src="${sig.dataUrl}" alt="Signature" style="max-width:100%;max-height:36px;object-fit:contain">
                                </button>
                            `).join("")}
                        </div>
                    ` : ""}

                    ${local.stagedImage ? `
                        <div class="edit-staged-img-card">
                            <img src="${local.stagedImage.dataUrl}" alt="${esc(local.stagedImage.name)}">
                            <div style="min-width:0;flex:1">
                                <div class="truncate" style="font-size:12px;font-weight:700">${esc(local.stagedImage.name)}</div>
                                <div style="font-size:11px;color:var(--text-secondary)">แตะที่หน้าเอกสารเพื่อวาง</div>
                            </div>
                        </div>
                        <button type="button" class="btn btn-secondary btn-sm btn-block" data-tool-action="placeImageCenter">
                            <i class="fa-solid fa-crosshairs"></i> วางกลางหน้านี้ทันที
                        </button>
                    ` : ""}
                </div>
            `;
        }

        // Select Mode — Context-Aware!
        if (pair) {
            const it = pair.item;
            const opacity = it.opacity != null ? it.opacity : 100;
            return `
                ${it.type === "text" ? renderTextStyleControls({
                    ...opt,
                    fontFamily: it.fontFamily || opt.fontFamily,
                    fontSize: it.fontSize || opt.fontSize,
                    fontWeight: it.fontWeight || "400",
                    italic: Boolean(it.italic),
                    hasBg: Boolean(it.hasBg),
                    textColor: it.color || opt.textColor,
                    letterSpacing: it.letterSpacing || 0
                }, esc, true) : ""}
                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-sliders"></i> จัดการวัตถุที่เลือก</span>
                        <button type="button" class="card-mini-btn is-danger" data-tool-action="deleteSel" title="ลบ"><i class="fa-solid fa-trash"></i></button>
                    </div>
                    <div class="field-group">
                        <label class="field-label"><span>ความทึบ</span><span class="mono">${opacity}%</span></label>
                        <input class="field-range" type="range" min="10" max="100" value="${opacity}" data-opt="selOpacity" data-type="number">
                    </div>
                    <div class="seg-grid seg-grid-4">
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="layerUp">ขึ้น</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="layerDown">ลง</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="dupSel">ซ้ำ</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="copySel">คัดลอก</button>
                    </div>
                </div>
            `;
        }

        return `
            <div class="panel-section" style="text-align:center;padding:16px 14px">
                <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.55">
                    แตะที่ <strong>ข้อความ / ลายเซ็น / ตราประทับ</strong> บนหน้าเอกสารเพื่อย้าย ย่อขยาย หรือแก้ไขได้ทันที
                </div>
                ${local.clipboardItem ? `
                    <button type="button" class="btn btn-secondary btn-sm btn-block" data-tool-action="pasteClip">
                        <i class="fa-regular fa-clipboard"></i> วางวัตถุที่คัดลอก (Ctrl+V)
                    </button>
                ` : ""}
            </div>
        `;
    }

    /* ----------------------------------------------------------------------
       EXPORTED TOOL MODULE CONTRACT
       ---------------------------------------------------------------------- */
    NS.tools.edit = {
        id: "edit",
        title: "Edit PDF",
        shortLabel: "แก้ไข",
        tag: "ANNOTATE & SIGN",
        description: "พิมพ์ข้อความ วาด/ไฮไลต์/ยางลบ เซ็นชื่อ ประทับตรา — ใช้งานง่ายทั้งคอมและมือถือ",
        icon: "fa-solid fa-pen-to-square",
        accent: "#E11D48",
        accentRgb: "225, 29, 72",
        shortcut: "1",
        primaryActionLabel: "บันทึก PDF ที่แก้ไข",
        primaryActionIcon: "fa-solid fa-floppy-disk",

        closeSignatureModal,

        onStandardStageActive(docPagesStack, ctx) {
            mountEditOverlays(docPagesStack, ctx);
        },

        onOverlaysUpdated(ctx) {
            redrawAllOverlays(ctx);
        },

        onZoomChanged(_zoom, ctx) {
            closeInlineEditor(true, ctx);
            redrawAllOverlays(ctx);
        },

        onMultiTouchStart(ctx) {
            cancelActiveTouchGesture(ctx);
        },

        onKeyDown(e, ctx) {
            if (!ctx.store.get().document.isLoaded) return false;

            if (e.key === "Escape") {
                if (local.editingItemId) { closeInlineEditor(true, ctx); return true; }
                if (local.selectedItemId) {
                    local.selectedItemId = null;
                    local.selectedPageIdx = -1;
                    redrawAllOverlays(ctx);
                    ctx.refreshInspector();
                    return true;
                }
                return false;
            }

            // Quick 1-key tool shortcuts (V=Select, T=Text, P=Pen, E=Eraser) when not typing
            if (!e.ctrlKey && !e.metaKey && !e.altKey) {
                const k = e.key.toLowerCase();
                if (k === "v") {
                    ctx.store.setToolOption("edit", "subTool", "select");
                    updateOverlayCursors(document.getElementById("docPagesStack"), ctx.store.get());
                    return true;
                }
                if (k === "t") {
                    ctx.store.setToolOption("edit", "subTool", "text");
                    updateOverlayCursors(document.getElementById("docPagesStack"), ctx.store.get());
                    return true;
                }
                if (k === "p") {
                    local.penTab = "draw";
                    ctx.store.setToolOption("edit", "subTool", "pen");
                    updateOverlayCursors(document.getElementById("docPagesStack"), ctx.store.get());
                    return true;
                }
                if (k === "e") {
                    local.penTab = "eraser";
                    ctx.store.setToolOption("edit", "subTool", "pen");
                    updateOverlayCursors(document.getElementById("docPagesStack"), ctx.store.get());
                    return true;
                }
            }

            const pair = getSelectedPair(ctx.store.get());
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && pair) {
                e.preventDefault(); copySelectedItem(ctx); return true;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" && local.clipboardItem) {
                e.preventDefault(); pasteClipboardItem(ctx); return true;
            }
            if (!pair) return false;

            if (e.key === "Delete" || e.key === "Backspace") {
                e.preventDefault(); deleteSelectedItem(ctx); return true;
            }
            if ((e.key === "Enter" || e.key === "F2") && pair.item.type === "text") {
                e.preventDefault(); openInlineEditor(pair.pageIdx + 1, pair.item, ctx, false); return true;
            }
            if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
                e.preventDefault();
                const step = e.shiftKey ? 10 : 1;
                const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
                const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
                ctx.store.mutatePages((pages) => {
                    const it = pages[pair.pageIdx] && (pages[pair.pageIdx].annotations || []).find((a) => a.id === pair.item.id);
                    if (!it) return null;
                    it.x += dx; it.y += dy;
                    return pages;
                }, "ขยับตำแหน่งวัตถุ", { overlayOnly: true });
                return true;
            }
            return false;
        },

        onLiveInput(key, val, ctx) {
            if (key === "watermarkText" || key === "watermarkSize" || key === "watermarkAngle" || key === "watermarkOpacity" || key === "watermarkColor") {
                liveSyncExistingWatermarks(ctx, false);
                return;
            }
            if (key === "fontSearch") {
                const listEl = document.querySelector(".font-picker-list");
                if (!listEl) return;
                const q = String(val || "").trim().toLowerCase();
                const opt = ctx.store.get().toolOptions.edit;
                const cat = opt.fontCategory || "all";
                const esc = ctx.pdf.escapeHtml;
                const filtered = getRenderer().STUDIO_FONTS.filter((f) => {
                    if (cat !== "all" && f.cat !== cat) return false;
                    if (q && !f.name.toLowerCase().includes(q) && !f.label.toLowerCase().includes(q)) return false;
                    return true;
                });
                listEl.innerHTML = filtered.map((f) => `
                    <button type="button" class="font-picker-item ${opt.fontFamily === f.name ? "is-active" : ""}"
                        style="font-family:'${f.name}',Prompt,sans-serif"
                        data-set-opt="fontFamily" data-val="${esc(f.name)}">
                        <span class="truncate">${esc(f.label)}</span>
                        <span class="font-cat-tag">${f.cat.toUpperCase()}</span>
                    </button>
                `).join("");
            }
        },

        onOptionChanged(key, val, ctx) {
            if (key === "subTool") {
                closeInlineEditor(true, ctx);
                updateOverlayCursors(document.getElementById("docPagesStack"), ctx.store.get());
                return;
            }
            if (key === "watermarkFont") {
                const er = getRenderer();
                if (er && typeof er.ensureFontLoaded === "function") {
                    er.ensureFontLoaded(val).then(() => liveSyncExistingWatermarks(ctx, false)).catch(() => {});
                } else {
                    liveSyncExistingWatermarks(ctx, false);
                }
                return;
            }
            if (key === "watermarkPos") {
                liveSyncExistingWatermarks(ctx, true);
                return;
            }
            if (key === "watermarkText" || key === "watermarkSize" || key === "watermarkAngle" || key === "watermarkOpacity" || key === "watermarkColor") {
                liveSyncExistingWatermarks(ctx, false);
                return;
            }
            if (key === "selOpacity") {
                updateSelectedItemProp("opacity", Number(val), ctx);
                return;
            }
            const textSyncMap = {
                fontFamily: "fontFamily",
                fontSize: "fontSize",
                fontWeight: "fontWeight",
                letterSpacing: "letterSpacing",
                textColor: "color"
            };
            if (textSyncMap[key]) {
                const pair = getSelectedPair(ctx.store.get());
                if (pair && pair.item.type === "text") {
                    updateSelectedItemProp(textSyncMap[key], val, ctx);
                }
            }
        },

        onInspectorAction(action, payload, ctx) {
            ensureHiddenInputs(ctx);
            if (action === "setPenTab") {
                local.penTab = payload;
                if (payload === "highlighter") {
                    ctx.store.setToolOption("edit", "drawColor", "#FDE047", { silent: true });
                    ctx.store.setToolOption("edit", "drawSize", 8, { silent: true });
                } else if (payload === "draw") {
                    if (ctx.store.get().toolOptions.edit.drawColor === "#FDE047") {
                        ctx.store.setToolOption("edit", "drawColor", "#E11D48", { silent: true });
                    }
                    ctx.store.setToolOption("edit", "drawSize", 3, { silent: true });
                } else if (payload === "shape") {
                    ctx.store.setToolOption("edit", "drawStyle", "rect", { silent: true });
                }
                ctx.refreshInspector();
            } else if (action === "stepFont") {
                const pair = getSelectedPair(ctx.store.get());
                const base = (pair && pair.item.type === "text" ? pair.item.fontSize : ctx.store.get().toolOptions.edit.fontSize) || 20;
                const next = Math.max(8, Math.min(160, Number(base) + Number(payload)));
                ctx.store.setToolOption("edit", "fontSize", next);
                if (pair && pair.item.type === "text") updateSelectedItemProp("fontSize", next, ctx);
            } else if (action === "placeText") placeTextCenter("", {}, true, ctx);
            else if (action === "dateShort") placeThaiDate("short", ctx);
            else if (action === "dateFull") placeThaiDate("full", ctx);
            else if (action === "toggleItalic") {
                const pair = getSelectedPair(ctx.store.get());
                const next = !(pair && pair.item.type === "text" ? pair.item.italic : ctx.store.get().toolOptions.edit.italic);
                ctx.store.setToolOption("edit", "italic", next);
                if (pair && pair.item.type === "text") updateSelectedItemProp("italic", next, ctx);
            } else if (action === "toggleBg") {
                const pair = getSelectedPair(ctx.store.get());
                const next = !(pair && pair.item.type === "text" ? pair.item.hasBg : ctx.store.get().toolOptions.edit.hasBg);
                ctx.store.setToolOption("edit", "hasBg", next);
                if (pair && pair.item.type === "text") updateSelectedItemProp("hasBg", next, ctx);
            } else if (action === "openSigPad") openSignatureModal(ctx);
            else if (action === "placeSavedSig") {
                const sig = local.savedSignatures[Number(payload)];
                const st = ctx.store.get();
                if (sig && st.document.isLoaded) {
                    const pNum = st.document.activePage || 1;
                    const eff = ctx.pdf.getEffectivePageSize(st.document.pages[pNum - 1]);
                    placeImageObjectAt(pNum, eff.width / 2, eff.height * 0.65, sig, ctx);
                }
            } else if (action === "pickImage") local.imgFileInput.click();
            else if (action === "placeImageCenter") {
                const st = ctx.store.get();
                if (!st.document.isLoaded || !local.stagedImage) return;
                const pNum = st.document.activePage || 1;
                const eff = ctx.pdf.getEffectivePageSize(st.document.pages[pNum - 1]);
                placeImageObjectAt(pNum, eff.width / 2, eff.height / 2, local.stagedImage, ctx);
            } else if (action === "applyPageNums") applyAutoPageNumbers(ctx);
            else if (action === "clearPageNums") clearAutoPageNumbers(ctx);
            else if (action === "applyWm") applyWatermark(ctx);
            else if (action === "removeWm") removeWatermarks(ctx);
            else if (action === "wmPreset") {
                ctx.store.setToolOption("edit", "watermarkText", payload);
                liveSyncExistingWatermarks(ctx, false);
            }
            else if (action === "wmAnglePreset") {
                ctx.store.setToolOption("edit", "watermarkAngle", Number(payload));
                liveSyncExistingWatermarks(ctx, false);
            }
            else if (action === "stamp") placeQuickStatusStamp(payload, ctx);
            else if (action === "addBlankPage") {
                ctx.store.insertBlankPage(null, "แทรกหน้าเปล่า A4");
                ctx.showToast("แทรกหน้าเปล่า A4 ท้ายเอกสารแล้ว", "success", 1800);
            } else if (action === "insertFromFile") local.insertDocInput.click();
            else if (action === "editSelText") {
                const pair = getSelectedPair(ctx.store.get());
                if (pair && pair.item.type === "text") openInlineEditor(pair.pageIdx + 1, pair.item, ctx, false);
            } else if (action === "deleteSel") deleteSelectedItem(ctx);
            else if (action === "dupSel") duplicateSelectedItem(ctx);
            else if (action === "copySel") copySelectedItem(ctx);
            else if (action === "pasteClip") pasteClipboardItem(ctx);
            else if (action === "layerUp") reorderSelectedLayer(1, ctx);
            else if (action === "layerDown") reorderSelectedLayer(-1, ctx);
            else if (action === "clearPageInk") {
                const st = ctx.store.get();
                if (!st.document.isLoaded) return;
                const pIdx = (st.document.activePage || 1) - 1;
                const pg = st.document.pages[pIdx];
                if (!pg || !(pg.inkStrokes && pg.inkStrokes.length)) {
                    ctx.showToast("หน้านี้ยังไม่มีเส้นหมึกให้ล้าง", "info", 1800);
                    return;
                }
                ctx.store.mutatePages((pages) => {
                    if (pages[pIdx]) pages[pIdx].inkStrokes = [];
                    return pages;
                }, `ล้างเส้นหมึกหน้า ${pIdx + 1}`, { overlayOnly: true });
                ctx.showToast(`ล้างเส้นหมึกหน้า ${pIdx + 1} แล้ว (กด Ctrl+Z คืนได้)`, "info", 2200);
            }
            else if (action === "exportImgCurrent") exportImagesFormat(ctx.store.get().toolOptions.edit.exportImgFormat, false, ctx);
            else if (action === "exportImgAll") exportImagesFormat(ctx.store.get().toolOptions.edit.exportImgFormat, true, ctx);
        },

        async runPrimaryAction(ctx) {
            await runEditPdfExport(ctx);
        },

        renderInspector(state) {
            const opt = state.toolOptions.edit;
            const doc = state.document;
            const sub = normalizeSubTool(opt.subTool);
            const pair = getSelectedPair(state);
            const esc = NS.libs.pdf.escapeHtml;

            return `
                <!-- 4 Clean Primary Edit Modes -->
                <div class="panel-section">
                    <div class="seg-grid seg-grid-4">
                        ${PRIMARY_MODES.map((m) => `
                            <button type="button" class="choice-btn ${sub === m.id ? "is-active" : ""}" data-set-opt="subTool" data-val="${m.id}">
                                <i class="${m.icon}"></i>
                                <span>${m.label}</span>
                            </button>
                        `).join("")}
                    </div>
                </div>

                ${renderActiveModePanel(state, pair)}

                <!-- Neatly Tucked Secondary Power Tools (Progressive Disclosure with preserved open state) -->
                <details class="lux-accordion" data-acc-id="stamps">
                    <summary><span><i class="fa-solid fa-stamp" style="color:var(--tool-accent);margin-right:6px"></i> วันที่ พ.ศ. &amp; ตราประทับด่วน</span><i class="fa-solid fa-chevron-down acc-chevron"></i></summary>
                    <div class="lux-accordion-body">
                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="dateShort" ${!doc.isLoaded ? "disabled" : ""}>วันที่ย่อ พ.ศ.</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="dateFull" ${!doc.isLoaded ? "disabled" : ""}>วันที่เต็ม พ.ศ.</button>
                        </div>
                        <div class="seg-grid seg-grid-2">
                            ${STAMPS.map((s) => `
                                <button type="button" class="stamp-chip" style="color:${s.color}" data-tool-action="stamp" data-payload="${s.id}" ${!doc.isLoaded ? "disabled" : ""}>
                                    ${s.label}
                                </button>
                            `).join("")}
                        </div>
                    </div>
                </details>

                <details class="lux-accordion" data-acc-id="watermark">
                    <summary><span><i class="fa-solid fa-droplet" style="color:var(--tool-accent);margin-right:6px"></i> ลายน้ำ &amp; เลขหน้าอัตโนมัติ</span><i class="fa-solid fa-chevron-down acc-chevron"></i></summary>
                    <div class="lux-accordion-body">
                        <textarea class="field-input" rows="2" placeholder="พิมพ์ข้อความลายน้ำ (ขึ้นบรรทัดใหม่ได้)..." data-opt="watermarkText" data-live-input style="resize:vertical;min-height:54px;line-height:1.4">${esc(opt.watermarkText)}</textarea>
                        <div class="seg-grid seg-grid-2">
                            ${["CONFIDENTIAL", "สำเนาถูกต้อง", "DRAFT", "ห้ามเผยแพร่"].map((p) => `
                                <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:4px 6px" data-tool-action="wmPreset" data-payload="${p}">${p}</button>
                            `).join("")}
                        </div>
                        <select class="field-select" data-opt="watermarkFont">
                            ${(getRenderer() ? getRenderer().STUDIO_FONTS : [{ name: "Prompt" }]).map((f) => `
                                <option value="${f.name}" ${opt.watermarkFont === f.name ? "selected" : ""}>${f.name}</option>
                            `).join("")}
                        </select>
                        <div class="seg-grid seg-grid-2">
                            <select class="field-select" data-opt="watermarkScope">
                                <option value="all" ${opt.watermarkScope === "all" ? "selected" : ""}>ทุกหน้า</option>
                                <option value="current" ${opt.watermarkScope === "current" ? "selected" : ""}>เฉพาะหน้านี้</option>
                            </select>
                            <select class="field-select" data-opt="watermarkPos">
                                <option value="center" ${opt.watermarkPos === "center" ? "selected" : ""}>กลางหน้า</option>
                                <option value="tiled" ${opt.watermarkPos === "tiled" ? "selected" : ""}>ปูเต็มหน้า (Tiled)</option>
                                <option value="tl" ${opt.watermarkPos === "tl" ? "selected" : ""}>ซ้ายบน</option>
                                <option value="tr" ${opt.watermarkPos === "tr" ? "selected" : ""}>ขวาบน</option>
                                <option value="bl" ${opt.watermarkPos === "bl" ? "selected" : ""}>ซ้ายล่าง</option>
                                <option value="br" ${opt.watermarkPos === "br" ? "selected" : ""}>ขวาล่าง</option>
                            </select>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>ขนาดลายน้ำ</span><span class="mono">${opt.watermarkSize}px</span></label>
                            <input class="field-range" type="range" min="12" max="160" value="${opt.watermarkSize}" data-opt="watermarkSize" data-type="number" data-live-input>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>องศาเอียง</span><span class="mono">${parseAngle(opt.watermarkAngle, -35)}°</span></label>
                            <input class="field-range" type="range" min="-180" max="180" step="5" value="${parseAngle(opt.watermarkAngle, -35)}" data-opt="watermarkAngle" data-type="number" data-live-input>
                            <div class="seg-grid seg-grid-4" style="margin-top:4px">
                                ${[-45, 0, 45, -90].map((deg) => `
                                    <button type="button" class="choice-btn ${parseAngle(opt.watermarkAngle, -35) === deg ? "is-active" : ""}" style="min-height:28px;padding:3px" data-tool-action="wmAnglePreset" data-payload="${deg}">
                                        <span class="mono" style="font-size:10.5px">${deg}°</span>
                                    </button>
                                `).join("")}
                            </div>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>ความเข้ม (Opacity)</span><span class="mono">${opt.watermarkOpacity}%</span></label>
                            <input class="field-range" type="range" min="5" max="100" value="${opt.watermarkOpacity}" data-opt="watermarkOpacity" data-type="number" data-live-input>
                        </div>
                        <div class="swatch-row" style="justify-content:space-between">
                            <div class="swatch-row">
                                ${["#64748B", "#E11D48", "#1D4ED8", "#111827", "#059669", "#D97706"].map((c) => `
                                    <button type="button" class="swatch-dot ${opt.watermarkColor === c ? "is-active" : ""}" style="background:${c}" data-set-opt="watermarkColor" data-val="${c}" title="${c}"></button>
                                `).join("")}
                            </div>
                            <input type="color" value="${opt.watermarkColor || "#64748B"}" data-opt="watermarkColor" data-live-input style="width:28px;height:24px;border:none;background:none;cursor:pointer;padding:0" title="เลือกสีอิสระ">
                        </div>
                        <label class="toggle-row" style="font-size:11.5px">
                            <span>ปลดล็อกเพื่อลากย้ายลายน้ำบนหน้า</span>
                            <input type="checkbox" ${opt.watermarkUnlocked ? "checked" : ""} data-opt="watermarkUnlocked" data-type="bool">
                        </label>
                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="btn btn-tool btn-sm" data-tool-action="applyWm" ${!doc.isLoaded ? "disabled" : ""}><i class="fa-solid fa-droplet"></i> วางลายน้ำ</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="removeWm" ${!doc.isLoaded ? "disabled" : ""}><i class="fa-solid fa-trash-can"></i> ลบลายน้ำ</button>
                        </div>
                        <div style="border-top:1px solid var(--border-color);padding-top:10px;display:flex;flex-direction:column;gap:8px">
                            <div class="panel-section-title" style="font-size:11px"><i class="fa-solid fa-hashtag" style="color:var(--tool-accent)"></i> เลขหน้าอัตโนมัติ</div>
                            <div class="seg-grid seg-grid-2">
                                <select class="field-select" data-opt="pageNumFormat">
                                    <option value="th_slash" ${opt.pageNumFormat === "th_slash" ? "selected" : ""}>หน้า 1 / N</option>
                                    <option value="slash" ${opt.pageNumFormat === "slash" ? "selected" : ""}>1 / N</option>
                                    <option value="dash" ${opt.pageNumFormat === "dash" ? "selected" : ""}>- 1 -</option>
                                    <option value="num" ${opt.pageNumFormat === "num" ? "selected" : ""}>1</option>
                                </select>
                                <select class="field-select" data-opt="pageNumPos">
                                    <option value="br" ${opt.pageNumPos === "br" ? "selected" : ""}>ขวาล่าง</option>
                                    <option value="bc" ${opt.pageNumPos === "bc" ? "selected" : ""}>กลางล่าง</option>
                                    <option value="bl" ${opt.pageNumPos === "bl" ? "selected" : ""}>ซ้ายล่าง</option>
                                    <option value="tr" ${opt.pageNumPos === "tr" ? "selected" : ""}>ขวาบน</option>
                                </select>
                            </div>
                            <div class="seg-grid seg-grid-2">
                                <button type="button" class="btn btn-secondary btn-sm" data-tool-action="applyPageNums" ${!doc.isLoaded ? "disabled" : ""}>ใส่เลขหน้า</button>
                                <button type="button" class="btn btn-ghost btn-sm" data-tool-action="clearPageNums" ${!doc.isLoaded ? "disabled" : ""}>ล้างเลขหน้า</button>
                            </div>
                        </div>
                    </div>
                </details>

                <details class="lux-accordion" data-acc-id="export">
                    <summary><span><i class="fa-regular fa-images" style="color:var(--tool-accent);margin-right:6px"></i> แทรกหน้า &amp; ส่งออกเป็นรูปภาพ</span><i class="fa-solid fa-chevron-down acc-chevron"></i></summary>
                    <div class="lux-accordion-body">
                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="addBlankPage"><i class="fa-regular fa-file"></i> หน้าเปล่า A4</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="insertFromFile"><i class="fa-solid fa-file-circle-plus"></i> แทรกไฟล์</button>
                        </div>
                        <div class="seg-grid seg-grid-4">
                            ${["png", "jpg", "webp", "bmp"].map((fmt) => `
                                <button type="button" class="choice-btn ${opt.exportImgFormat === fmt ? "is-active" : ""}" data-set-opt="exportImgFormat" data-val="${fmt}">
                                    <span class="mono">${fmt.toUpperCase()}</span>
                                </button>
                            `).join("")}
                        </div>
                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="exportImgCurrent" ${!doc.isLoaded ? "disabled" : ""}>ส่งออกหน้านี้</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-tool-action="exportImgAll" ${!doc.isLoaded ? "disabled" : ""}>ทุกหน้า (ZIP)</button>
                        </div>
                    </div>
                </details>
            `;
        }
    };
})(window);
