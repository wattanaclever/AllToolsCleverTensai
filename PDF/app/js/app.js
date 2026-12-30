/* ==========================================================================
   APP/JS/APP.JS — Unified Single-Screen Acrobat Workspace Controller
   All tools operate on ONE shared live document (state.document.pages +
   state.document.sources). Switching tools carries over every change live!
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    const store = NS.store;
    const pdfLib = NS.libs.pdf;
    const registry = NS.toolRegistry;

    const $ = (id) => document.getElementById(id);

    const els = {};
    let mainPageObserver = null;
    let thumbObserver = null;
    let zoomRenderTimer = null;
    let thumbRefreshTimer = null;
    let scrollTrackRaf = 0;
    let dragDepth = 0;
    let isSpaceHeld = false;
    let panState = null;
    let sidebarInsertInput = null;
    let pendingSidebarInsertIdx = null;
    let stageResizeTimer = null;
    let lastWinWidth = global.innerWidth;

    // Result Preview Modal transient state (cleaned up on close)
    const resultModalState = {
        files: [],
        activeIndex: 0,
        zoom: 1.0,
        isFullscreen: false,
        onDownloadAll: null,
        onApplyToWorkspace: null,
        observer: null
    };

    // Fullscreen Expand Inspect Modal state (supports main shared doc OR temporary external PDF bytes)
    const expandState = {
        mode: "single",      // 'single' | 'scroll'
        pageNum: 1,
        zoom: 1.0,
        observer: null,
        pan: null,
        wheelTimer: null,
        customDoc: null,     // { title, pdfjsDoc, pageCount, pageSizes } when inspecting Convert/external PDF
        customMode: false
    };

    function cacheElements() {
        const ids = [
            "pdfFileInput",
            "docStatusChip", "docStatusName", "docStatusMeta",
            "topToolTabs", "toolRailList", "switcherGrid",
            "btnTogglePages", "btnToggleInspector", "btnThemeToggle", "themeIcon",
            "btnOpenFile", "btnUndo", "btnRedo", "btnExpandStage", "btnPrintDoc", "btnExportDoc",
            "pagesSidebar", "pagesCountBadge", "pagesThumbList", "btnClosePagesSidebar",
            "stageSubbarToolPill", "stageSubbarDesc", "btnCloseDocSubbar",
            "stageViewport", "blankStageWrap", "blankDropzone",
            "btnDropzoneOpen", "btnDropzoneDemo", "btnDropzoneBlank",
            "docPagesStack", "toolStageContainer",
            "stageCapsule", "btnPrevPage", "btnNextPage", "capsulePageInput", "capsulePageTotal",
            "btnZoomOut", "btnZoomIn", "btnZoomReset", "btnZoomFit", "zoomPercentLabel", "btnCapsuleExpand",
            "inspectorPanel", "inspectorSheetGrab", "inspectorToolIcon", "inspectorToolName", "inspectorToolTag",
            "inspectorBody", "inspectorPrimaryBtn", "btnCloseInspector",
            "mobileInspectorPill", "mobileInspectorPillLabel",
            "btnMobileMore", "mobileMoreMenu",
            "mobileBackdrop", "globalDropOverlay",
            "switcherModal", "btnCloseSwitcher", "btnOpenSwitcher",
            "resultPreviewModal", "resultModalBadge", "resultModalTitle", "resultModalSubtitle",
            "btnToggleResultFullscreen", "resultFullscreenIcon",
            "btnCloseResultModal", "resultFilesPane", "resultFilesCount", "resultFilesList",
            "resultActiveFileName", "resultActiveFileMeta",
            "btnResZoomOut", "resZoomLabel", "btnResZoomIn", "btnResZoomFit",
            "resultViewerScroll", "resultFootSummary",
            "btnResultApplyWorkspace", "btnResultDownloadAll", "resultDownloadLabel",
            "expandInspectModal", "expandDocTitle", "expandDocMeta",
            "btnExpandModeSingle", "btnExpandModeScroll",
            "btnExpandRotLeft", "btnExpandRotRight", "btnExpandNativeFs", "expandNativeFsIcon",
            "btnCloseExpandModal", "expandViewport",
            "btnExpandPrev", "btnExpandNext", "expandPageInput", "expandPageTotal",
            "btnExpandZoomOut", "btnExpandZoomReset", "expandZoomLabel", "btnExpandZoomIn", "btnExpandZoomFit",
            "toastContainer", "loaderOverlay", "loaderMessage",
            "printSection"
        ];
        ids.forEach((id) => { els[id] = $(id); });
    }

    function getAppContext() {
        return {
            store,
            pdf: pdfLib,
            cdn: NS.libs.cdn,
            showToast,
            loadPdfFromBytes,
            appendFilesToDocument,
            openResultModal,
            closeResultModal,
            openExpandModal,
            openExpandPdfBytes,
            closeExpandModal,
            refreshToolStage: renderActiveStage,
            refreshInspector: () => syncActiveToolUI(store.get()),
            refreshHistory: () => syncHistoryButtons(store.get()),
            refreshThumbnails: (pageNum, debounceMs) => scheduleThumbnailRefresh(pageNum, debounceMs)
        };
    }

    /* ----------------------------------------------------------------------
       TOAST NOTIFICATIONS
       ---------------------------------------------------------------------- */
    function showToast(message, type, durationMs) {
        if (!els.toastContainer) return;
        const kind = type || "info";
        const iconMap = {
            success: "fa-solid fa-circle-check",
            error: "fa-solid fa-circle-exclamation",
            warning: "fa-solid fa-triangle-exclamation",
            info: "fa-solid fa-circle-info"
        };

        const item = document.createElement("div");
        item.className = "toast-item is-" + kind;
        item.innerHTML = `<i class="${iconMap[kind] || iconMap.info}"></i><span>${pdfLib.escapeHtml(message)}</span>`;
        els.toastContainer.appendChild(item);

        setTimeout(() => {
            item.style.opacity = "0";
            item.style.transform = "translateY(8px)";
            item.style.transition = "opacity 0.18s ease, transform 0.18s ease";
            setTimeout(() => item.remove(), 200);
        }, durationMs || 3200);
    }

    /* ----------------------------------------------------------------------
       TOOL NAVIGATION & INSPECTOR SYNC
       ---------------------------------------------------------------------- */
    function renderStaticToolNavigation() {
        const tools = registry.list();

        if (els.topToolTabs) {
            els.topToolTabs.innerHTML = tools.map((t) => `
                <button type="button"
                    class="tool-tab-btn"
                    data-tool-id="${t.id}"
                    style="--btn-color:${t.accent};--btn-rgb:${t.accentRgb}"
                    title="${pdfLib.escapeHtml(t.title)} (Alt+${t.shortcut})">
                    <i class="${t.icon}"></i>
                    <span>${pdfLib.escapeHtml(t.shortLabel)}</span>
                </button>
            `).join("");
        }

        if (els.toolRailList) {
            els.toolRailList.innerHTML = tools.map((t) => `
                <button type="button"
                    class="rail-btn"
                    data-tool-id="${t.id}"
                    style="--btn-color:${t.accent};--btn-rgb:${t.accentRgb}"
                    title="${pdfLib.escapeHtml(t.title)} (Alt+${t.shortcut})">
                    <i class="${t.icon}"></i>
                    <span class="rail-btn-label">${pdfLib.escapeHtml(t.shortLabel)}</span>
                </button>
            `).join("");
        }

        if (els.switcherGrid) {
            els.switcherGrid.innerHTML = tools.map((t) => `
                <button type="button"
                    class="switcher-card"
                    data-tool-id="${t.id}"
                    style="--btn-color:${t.accent};--btn-rgb:${t.accentRgb}">
                    <div class="switcher-card-icon"><i class="${t.icon}"></i></div>
                    <div style="min-width:0">
                        <div class="switcher-card-title">${pdfLib.escapeHtml(t.title)}</div>
                        <div class="switcher-card-desc">${pdfLib.escapeHtml(t.description)}</div>
                    </div>
                </button>
            `).join("");
        }
    }

    function applyActiveToolTheme(tool) {
        const root = document.documentElement;
        root.style.setProperty("--tool-accent", tool.accent);
        root.style.setProperty("--tool-accent-rgb", tool.accentRgb);
    }

    function syncActiveToolUI(state) {
        const tool = registry.get(state.activeTool);
        applyActiveToolTheme(tool);

        const shell = document.querySelector(".app-shell");
        if (shell) shell.setAttribute("data-active-tool", tool.id);

        document.querySelectorAll("[data-tool-id]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-tool-id") === tool.id);
        });

        if (els.stageSubbarToolPill) {
            els.stageSubbarToolPill.innerHTML = `<i class="${tool.icon}"></i><span>${pdfLib.escapeHtml(tool.title)}</span>`;
        }
        if (els.stageSubbarDesc) {
            els.stageSubbarDesc.textContent = tool.description;
        }
        if (els.inspectorToolIcon) {
            els.inspectorToolIcon.innerHTML = `<i class="${tool.icon}"></i>`;
        }
        if (els.inspectorToolName) {
            els.inspectorToolName.textContent = tool.title;
        }
        if (els.inspectorToolTag) {
            els.inspectorToolTag.textContent = tool.tag;
        }
        if (els.inspectorPrimaryBtn) {
            const label = typeof tool.getPrimaryActionLabel === "function"
                ? tool.getPrimaryActionLabel(state)
                : tool.primaryActionLabel;
            const canRun = typeof tool.canRunPrimaryAction === "function"
                ? tool.canRunPrimaryAction(state)
                : (state.document.isLoaded || tool.id === "convert");

            els.inspectorPrimaryBtn.innerHTML = `<i class="${tool.primaryActionIcon}"></i><span>${pdfLib.escapeHtml(label)}</span>`;
            els.inspectorPrimaryBtn.disabled = !canRun;
        }

        if (els.inspectorBody) {
            const scrollTop = els.inspectorBody.scrollTop;
            const openAccIds = new Set();
            els.inspectorBody.querySelectorAll("details.lux-accordion[data-acc-id]").forEach((d) => {
                if (d.open) openAccIds.add(d.getAttribute("data-acc-id"));
            });
            els.inspectorBody.innerHTML = tool.renderInspector(state);
            if (openAccIds.size) {
                els.inspectorBody.querySelectorAll("details.lux-accordion[data-acc-id]").forEach((d) => {
                    if (openAccIds.has(d.getAttribute("data-acc-id"))) d.open = true;
                });
            }
            els.inspectorBody.scrollTop = scrollTop;
        }

        syncMobileInspectorPill(state);
        syncHistoryButtons(state);
    }

    function syncMobileInspectorPill(state) {
        if (!els.mobileInspectorPillLabel) return;
        const tool = registry.get(state.activeTool);
        let label = "ตั้งค่า · " + (tool.shortLabel || tool.title);
        if (tool.id === "edit" && state.toolOptions && state.toolOptions.edit) {
            const eOpt = state.toolOptions.edit;
            const sub = eOpt.subTool || "select";
            let modeLabel = "เลือก";
            if (sub === "text") modeLabel = "ข้อความ";
            else if (sub === "sign" || sub === "image") modeLabel = "เซ็น/รูป";
            else if (sub === "pen" || sub === "draw" || sub === "highlighter" || sub === "shape" || sub === "eraser") {
                const pk = eOpt.penKind || (sub === "eraser" ? "eraser" : sub === "highlighter" ? "highlighter" : sub === "shape" ? "shape" : "draw");
                modeLabel = pk === "eraser" ? "ยางลบ" : pk === "highlighter" ? "ไฮไลท์" : pk === "shape" ? "รูปทรง" : "ปากกา";
            }
            label = "เครื่องมือ · " + modeLabel;
        }
        els.mobileInspectorPillLabel.textContent = label;
    }

    function syncHistoryButtons(state) {
        if (els.btnUndo) els.btnUndo.disabled = state.history.undoStack.length === 0;
        if (els.btnRedo) els.btnRedo.disabled = state.history.redoStack.length === 0;
    }

    function bindInspectorDelegation() {
        if (!els.inspectorBody) return;

        els.inspectorBody.addEventListener("click", (e) => {
            const setBtn = e.target.closest("[data-set-opt]");
            if (setBtn) {
                const toolId = store.get().activeTool;
                const tool = registry.get(toolId);
                const key = setBtn.getAttribute("data-set-opt");
                const val = setBtn.getAttribute("data-val");
                store.setToolOption(toolId, key, val);
                if (tool && typeof tool.onOptionChanged === "function") {
                    tool.onOptionChanged(key, val, getAppContext());
                }
                return;
            }

            const toolActionBtn = e.target.closest("[data-tool-action]");
            if (toolActionBtn) {
                const tool = registry.get(store.get().activeTool);
                const action = toolActionBtn.getAttribute("data-tool-action");
                const payload = toolActionBtn.getAttribute("data-payload");
                const autoCollapseActions = new Set([
                    "openSigModal", "uploadSig", "uploadImg",
                    "dateShort", "dateFull", "stamp",
                    "applyWm", "applyPageNums", "autoTrim", "clearPageInk"
                ]);
                if (global.innerWidth <= 960 && autoCollapseActions.has(action)) {
                    store.setUi({ inspectorOpen: false });
                }
                if (tool && typeof tool.onInspectorAction === "function") {
                    tool.onInspectorAction(action, payload, getAppContext());
                }
                return;
            }

            const actionBtn = e.target.closest("[data-phase-action]");
            if (actionBtn) {
                const label = actionBtn.getAttribute("data-phase-action");
                showToast(`"${label}" พร้อมเชื่อมต่อลอจิกจริงในรอบถัดไป`, "info");
            }
        });

        const handleInputChange = (e) => {
            const el = e.target.closest("[data-opt]");
            if (!el) return;
            const toolId = store.get().activeTool;
            const tool = registry.get(toolId);
            const key = el.getAttribute("data-opt");
            const type = el.getAttribute("data-type");

            let value;
            if (type === "bool" || el.type === "checkbox") {
                value = Boolean(el.checked);
            } else if (type === "number") {
                value = Number(el.value);
            } else {
                value = el.value;
            }

            const isSilentLive = el.hasAttribute("data-live-input")
                && (el.tagName === "TEXTAREA" || el.type === "text" || el.type === "range" || el.type === "color");

            store.setToolOption(toolId, key, value, isSilentLive ? { silent: true } : undefined);
            if (tool && typeof tool.onOptionChanged === "function") {
                tool.onOptionChanged(key, value, getAppContext());
            }
        };

        els.inspectorBody.addEventListener("change", handleInputChange);
        els.inspectorBody.addEventListener("input", (e) => {
            const el = e.target && e.target.closest("[data-opt]");
            if (!el) return;

            if (el.type === "range") {
                const toolId = store.get().activeTool;
                const tool = registry.get(toolId);
                const key = el.getAttribute("data-opt");
                const numVal = Number(el.value);
                store.setToolOption(toolId, key, numVal, { silent: true });

                const group = el.closest(".field-group");
                const badge = group && group.querySelector(".field-label .mono");
                if (badge) {
                    const suffixMatch = badge.textContent.match(/(\s*(?:px|%|°|DPI))$/i);
                    const suffix = suffixMatch ? suffixMatch[1] : "";
                    badge.textContent = numVal + suffix;
                }
                if (el.hasAttribute("data-live-input") && tool && typeof tool.onLiveInput === "function") {
                    tool.onLiveInput(key, numVal, getAppContext());
                }
                return;
            }

            if (el.hasAttribute("data-live-input")) {
                const toolId = store.get().activeTool;
                const tool = registry.get(toolId);
                const key = el.getAttribute("data-opt");
                const val = el.getAttribute("data-type") === "number" ? Number(el.value) : el.value;
                store.setToolOption(toolId, key, val, { silent: true });
                if (tool && typeof tool.onLiveInput === "function") {
                    tool.onLiveInput(key, val, getAppContext());
                }
            }
        });
    }

    /* ----------------------------------------------------------------------
       DOCUMENT LOADING & APPENDING (SHARED LIVE DOCUMENT)
       ---------------------------------------------------------------------- */
    async function loadPdfFromBytes(bytes, fileName) {
        store.setLoading(true, "กำลังเปิดเอกสาร PDF...");
        try {
            const docData = await pdfLib.openPdfBytes(bytes, fileName);
            store.setDocument(docData);
            if (docData.isEncrypted) {
                showToast("เปิดไฟล์สำเร็จ (ไฟล์มีการจำกัดสิทธิ์บางส่วน)", "warning", 4200);
            } else {
                showToast(`เปิดไฟล์ ${docData.fileName} (${docData.pageCount} หน้า) แล้ว — ใช้ได้กับทุกเครื่องมือทันที`, "success");
            }
        } catch (err) {
            console.error("[PDFStudio] Open PDF error:", err);
            showToast(err && err.message ? err.message : "ไม่สามารถเปิดไฟล์ PDF ได้", "error", 4500);
        } finally {
            store.setLoading(false);
        }
    }

    async function appendFilesToDocument(files, label, insertIndex) {
        if (!files || !files.length) return 0;
        store.setLoading(true, `กำลังนำเข้า ${files.length} ไฟล์เข้าสู่เอกสารกลาง...`);

        const prepared = [];
        try {
            for (const file of files) {
                const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
                const isImg = /^image\//i.test(file.type) || /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name);
                if (!isPdf && !isImg) {
                    showToast(`ข้ามไฟล์ไม่รองรับ: ${file.name}`, "warning");
                    continue;
                }
                try {
                    if (isPdf) {
                        const buf = await file.arrayBuffer();
                        const opened = await pdfLib.openPdfBytes(new Uint8Array(buf), file.name);
                        prepared.push({ kind: "pdf", ...opened });
                    } else {
                        const imgData = await pdfLib.loadImageFileForPdf(file);
                        prepared.push({
                            kind: "image",
                            name: file.name,
                            bytes: imgData.bytes,
                            imgKind: imgData.kind,
                            dataUrl: imgData.dataUrl,
                            width: imgData.width,
                            height: imgData.height
                        });
                    }
                } catch (fileErr) {
                    showToast(`${file.name}: ${fileErr.message || "นำเข้าไม่สำเร็จ"}`, "error", 4200);
                }
            }

            if (prepared.length > 0) {
                const addedPages = store.appendSources(prepared, label || "เพิ่มไฟล์เข้าเอกสาร", insertIndex);
                showToast(`แทรก ${prepared.length} ไฟล์ (+${addedPages} หน้า) เข้าเอกสารกลางแล้ว`, "success");
                return addedPages;
            }
            return 0;
        } finally {
            store.setLoading(false);
        }
    }

    async function handleSelectedFiles(fileList, forceReplace) {
        if (!fileList || !fileList.length) return;
        const files = Array.from(fileList);
        const state = store.get();

        // Allow active tool (e.g. Convert) to intercept dropped files of any format (DOCX/XLSX/TXT/IMG/PDF)
        const activeTool = registry.get(state.activeTool);
        if (!forceReplace && activeTool && typeof activeTool.onDropFiles === "function") {
            const handled = await activeTool.onDropFiles(files, getAppContext());
            if (handled) return;
        }

        // If user is in Merge mode OR dropped multiple files at once -> append directly into shared doc!
        if (!forceReplace && (state.activeTool === "merge" || files.length > 1)) {
            await appendFilesToDocument(files, "เพิ่มไฟล์เข้าเอกสาร");
            return;
        }

        const pdfFile = files.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
        if (!pdfFile) {
            const imgFile = files.find((f) => /^image\//i.test(f.type) || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name));
            if (imgFile) {
                await appendFilesToDocument([imgFile], "เพิ่มรูปภาพเข้าเอกสาร");
                return;
            }
            showToast("กรุณาเลือกไฟล์ .pdf หรือรูปภาพ (PNG/JPG/WebP)", "warning", 4000);
            return;
        }

        const buffer = await pdfFile.arrayBuffer();
        await loadPdfFromBytes(new Uint8Array(buffer), pdfFile.name);
    }

    async function openDemoDocument() {
        store.setLoading(true, "กำลังสร้างเอกสารตัวอย่าง 3 หน้า...");
        try {
            const bytes = await pdfLib.createDemoPdfBytes();
            await loadPdfFromBytes(bytes, "CLEVERTENSAI_Demo_3Pages.pdf");
        } catch (err) {
            store.setLoading(false);
            showToast("ไม่สามารถสร้างเอกสารตัวอย่างได้: " + (err.message || err), "error");
        }
    }

    async function openBlankA4Document() {
        store.setLoading(true, "กำลังสร้างหน้ากระดาษเปล่า A4...");
        try {
            const bytes = await pdfLib.createBlankA4PdfBytes();
            await loadPdfFromBytes(bytes, "Blank_A4_Document.pdf");
        } catch (err) {
            store.setLoading(false);
            showToast("ไม่สามารถสร้างหน้าเปล่า A4 ได้: " + (err.message || err), "error");
        }
    }

    /* ----------------------------------------------------------------------
       UNIFIED STAGE & THUMBNAIL RENDERER (Renders state.document.pages)
       ---------------------------------------------------------------------- */
    function disconnectObservers() {
        if (mainPageObserver) {
            mainPageObserver.disconnect();
            mainPageObserver = null;
        }
        if (thumbObserver) {
            thumbObserver.disconnect();
            thumbObserver = null;
        }
    }

    function getStableStageWidth() {
        if (global.innerWidth <= 960) {
            // On mobile/tablet, sidebars are fixed overlays — innerWidth (minus rail on 681–960) is 100% immune to layout feedback!
            return global.innerWidth <= 680 ? global.innerWidth : Math.max(240, global.innerWidth - 72);
        }
        const box = (els.stageViewport && els.stageViewport.parentElement) || els.stageViewport;
        return box ? box.clientWidth : global.innerWidth;
    }

    function computeFitWidthZoom() {
        const doc = store.get().document;
        if (!doc.isLoaded || !doc.pages.length || !els.stageViewport) return 1.0;
        const firstPg = doc.pages[0];
        const eff = pdfLib.getEffectivePageSize(firstPg);
        const padX = global.innerWidth <= 680 ? 28 : 80;
        const availableWidth = Math.max(180, getStableStageWidth() - padX);
        const fitScale = availableWidth / eff.width;
        return Math.max(0.25, Math.min(2.2, Math.round(fitScale * 100) / 100));
    }

    function scheduleResponsiveFitZoom(forceCheck, delayMs) {
        const w = global.innerWidth;
        if (!forceCheck && Math.abs(w - lastWinWidth) < 8) return;
        lastWinWidth = w;
        clearTimeout(stageResizeTimer);
        stageResizeTimer = setTimeout(() => {
            const st = store.get();
            if (!st.document.isLoaded || st.document.zoomMode !== "fit") return;
            const target = computeFitWidthZoom();
            if (Math.abs(target - st.document.zoom) >= 0.025) {
                store.setZoom(target, "fit");
            }
        }, delayMs != null ? delayMs : 180);
    }

    function renderActiveStage() {
        const state = store.get();
        const tool = registry.get(state.activeTool);
        const wantsCustom = tool && typeof tool.usesCustomStage === "function" && tool.usesCustomStage(state);

        if (wantsCustom && els.toolStageContainer) {
            if (els.blankStageWrap) els.blankStageWrap.classList.add("hidden");
            if (els.docPagesStack) els.docPagesStack.classList.add("hidden");
            if (els.stageCapsule) els.stageCapsule.classList.add("hidden");
            els.toolStageContainer.classList.remove("hidden");
            tool.renderStage(els.toolStageContainer, getAppContext());
            return;
        }

        if (els.toolStageContainer) {
            els.toolStageContainer.classList.add("hidden");
            els.toolStageContainer.innerHTML = "";
        }

        if (!state.document.isLoaded) {
            if (els.blankStageWrap) els.blankStageWrap.classList.remove("hidden");
            if (els.docPagesStack) els.docPagesStack.classList.add("hidden");
            if (els.stageCapsule) els.stageCapsule.classList.add("hidden");
        } else {
            if (els.blankStageWrap) els.blankStageWrap.classList.add("hidden");
            if (els.docPagesStack) els.docPagesStack.classList.remove("hidden");
            if (els.stageCapsule) els.stageCapsule.classList.remove("hidden");
        }

        // Clean previous tool overlays on standard page sheets, then let active tool mount its overlay
        if (els.docPagesStack) {
            els.docPagesStack.querySelectorAll(".crop-overlay-layer, .compress-preview-overlay, .edit-overlay-canvas, .edit-inline-editor, .edit-floating-bar").forEach((n) => n.remove());
            const liveCur = document.getElementById("studioLiveCursor");
            if (liveCur) liveCur.classList.add("hidden");
            // Refresh base canvases when switching between edit (base-only) and non-edit (baked edits)
            const skipEdit = state.activeTool === "edit";
            els.docPagesStack.querySelectorAll("[data-page-canvas]").forEach((cv) => {
                if (cv.dataset.skipEdit !== String(skipEdit)) {
                    const pNum = Number(cv.getAttribute("data-page-canvas"));
                    const pg = state.document.pages[pNum - 1];
                    if (pg && NS.libs.editRenderer && NS.libs.editRenderer.hasEditLayers(pg)) {
                        cv.dataset.skipEdit = String(skipEdit);
                        pdfLib.renderUnifiedPageToCanvas(pg, state.document.sources, cv, state.document.zoom, 2.0, { skipEditLayers: skipEdit }).catch(() => {});
                    }
                }
            });
        }
        if (tool && typeof tool.onStandardStageActive === "function") {
            tool.onStandardStageActive(els.docPagesStack, getAppContext());
        }
    }

    function rebuildDocumentStage() {
        disconnectObservers();
        const state = store.get();
        const doc = state.document;

        if (!doc.isLoaded || !doc.pages.length) {
            if (els.docPagesStack) els.docPagesStack.innerHTML = "";
            if (els.pagesThumbList) {
                els.pagesThumbList.innerHTML = `
                    <div class="pages-empty-hint">
                        <i class="fa-regular fa-file-pdf"></i>
                        <div>ยังไม่ได้เปิดเอกสาร<br>ลากไฟล์ PDF มาวางที่หน้าจอเพื่อดูภาพย่อทุกหน้า</div>
                    </div>
                `;
            }
            renderActiveStage();
            return;
        }

        if (doc.zoomMode === "fit") {
            doc.zoom = computeFitWidthZoom();
        }

        const pagesFrag = document.createDocumentFragment();
        const thumbsFrag = document.createDocumentFragment();
        const total = doc.pages.length;

        const makeInsertDivider = (insertAt) => {
            const div = document.createElement("div");
            div.className = "pages-insert-divider";
            div.dataset.insertAt = String(insertAt);
            div.innerHTML = `
                <span class="pages-insert-line"></span>
                <button type="button" class="pages-insert-btn" data-insert-trigger="${insertAt}" title="แทรกหน้าใหม่ ณ ตำแหน่งนี้">
                    <i class="fa-solid fa-plus"></i>
                </button>
            `;
            return div;
        };

        // Insert divider before page 1
        thumbsFrag.appendChild(makeInsertDivider(0));

        doc.pages.forEach((pg, idx) => {
            const p = idx + 1;
            const eff = pdfLib.getEffectivePageSize(pg);
            const cssW = Math.max(120, Math.floor(eff.width * doc.zoom));
            const cssH = Math.max(120, Math.floor(eff.height * doc.zoom));
            const dimLabel = `${pdfLib.ptToMm(eff.width)} × ${pdfLib.ptToMm(eff.height)} mm`;
            const src = pg.sourceId && doc.sources[pg.sourceId];
            const srcTag = pg.kind === "blank" ? "A4 Blank" : (src ? src.name : "");

            const unit = document.createElement("div");
            unit.className = "page-unit" + (p === doc.activePage ? " is-active" : "");
            unit.dataset.page = String(p);
            unit.dataset.uid = pg.uid;
            unit.innerHTML = `
                <div class="page-unit-bar">
                    <span class="page-unit-badge">
                        <i class="fa-regular fa-file-lines"></i>
                        <span>หน้า ${p} / ${total}</span>
                        ${eff.isCropped ? `<span style="color:var(--color-crop)">· CROP</span>` : ""}
                        ${eff.rotation ? `<span style="color:var(--color-warning)">· ${eff.rotation}°</span>` : ""}
                    </span>
                    <span style="display:inline-flex;align-items:center;gap:8px;min-width:0">
                        <span class="mono truncate" title="${pdfLib.escapeHtml(srcTag)}">${dimLabel}</span>
                        <button type="button" class="card-mini-btn" data-expand-page="${p}" title="ขยายดูหน้า ${p} เต็มจอ">
                            <i class="fa-solid fa-expand"></i>
                        </button>
                    </span>
                </div>
                <div class="page-sheet" style="width:${cssW}px;height:${cssH}px">
                    <canvas data-page-canvas="${p}"></canvas>
                    <div class="page-sheet-loading" data-page-loading="${p}">Loading p.${p}...</div>
                </div>
            `;
            pagesFrag.appendChild(unit);

            const thumb = document.createElement("div");
            thumb.className = "thumb-item" + (p === doc.activePage ? " is-active" : "");
            thumb.dataset.thumbPage = String(p);
            thumb.innerHTML = `
                <div class="thumb-frame" style="aspect-ratio:${eff.width} / ${eff.height}">
                    <canvas data-thumb-canvas="${p}"></canvas>
                    <div class="thumb-quick-actions">
                        <button type="button" class="thumb-qbtn" data-thumb-act="rot" data-idx="${idx}" title="หมุน +90°"><i class="fa-solid fa-rotate-right"></i></button>
                        <button type="button" class="thumb-qbtn" data-thumb-act="dup" data-idx="${idx}" title="ทำซ้ำหน้านี้"><i class="fa-regular fa-copy"></i></button>
                        <button type="button" class="thumb-qbtn is-del" data-thumb-act="del" data-idx="${idx}" title="ลบหน้านี้"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="thumb-meta">
                    <span>หน้า ${p}${eff.rotation ? ` (${eff.rotation}°)` : ""}</span>
                    <span>${dimLabel}</span>
                </div>
            `;
            thumbsFrag.appendChild(thumb);
            // Insert divider after every page
            thumbsFrag.appendChild(makeInsertDivider(p));
        });

        els.docPagesStack.innerHTML = "";
        els.docPagesStack.appendChild(pagesFrag);

        els.pagesThumbList.innerHTML = "";
        els.pagesThumbList.appendChild(thumbsFrag);

        setupLazyObservers();
        syncZoomAndPageCapsule(state);
        renderActiveStage();
    }

    function setupLazyObservers() {
        const doc = store.get().document;
        if (!doc.isLoaded || !doc.pages.length) return;

        mainPageObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const unit = entry.target;
                const pageNum = Number(unit.dataset.page);
                const curDoc = store.get().document;
                const pg = curDoc.pages[pageNum - 1];
                const canvas = unit.querySelector("[data-page-canvas]");
                const loader = unit.querySelector("[data-page-loading]");
                if (!pg || !canvas || canvas.dataset.renderedZoom === String(curDoc.zoom)) return;

                const skipEdit = store.get().activeTool === "edit";
                canvas.dataset.renderedZoom = String(curDoc.zoom);
                canvas.dataset.skipEdit = String(skipEdit);
                pdfLib.renderUnifiedPageToCanvas(pg, curDoc.sources, canvas, curDoc.zoom, 2.0, { skipEditLayers: skipEdit })
                    .then(() => { if (loader) loader.classList.add("hidden"); })
                    .catch((err) => { console.error("[PDFStudio] Render page error:", err); });
            });
        }, {
            root: els.stageViewport,
            rootMargin: "420px 0px"
        });

        els.docPagesStack.querySelectorAll(".page-unit").forEach((unit) => mainPageObserver.observe(unit));

        thumbObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const item = entry.target;
                const pageNum = Number(item.dataset.thumbPage);
                const curDoc = store.get().document;
                const pg = curDoc.pages[pageNum - 1];
                const canvas = item.querySelector("[data-thumb-canvas]");
                if (!pg || !canvas || canvas.dataset.thumbRendered === "1") return;
                canvas.dataset.thumbRendered = "1";

                const eff = pdfLib.getEffectivePageSize(pg);
                const thumbScale = Math.min(0.45, 160 / Math.max(100, eff.width));
                pdfLib.renderUnifiedPageToCanvas(pg, curDoc.sources, canvas, thumbScale, 1.5).catch(() => {});
            });
        }, {
            root: els.pagesThumbList,
            rootMargin: "220px 0px"
        });

        els.pagesThumbList.querySelectorAll(".thumb-item").forEach((item) => thumbObserver.observe(item));
    }

    function refreshVisibleThumbnails(specificPageNum) {
        const state = store.get();
        const doc = state.document;
        if (!doc.isLoaded || !els.pagesThumbList) return;

        const sidebarOpen = els.pagesSidebar && !els.pagesSidebar.classList.contains("is-collapsed");
        const listRect = sidebarOpen ? els.pagesThumbList.getBoundingClientRect() : null;

        els.pagesThumbList.querySelectorAll(".thumb-item").forEach((item) => {
            const pNum = Number(item.dataset.thumbPage);
            if (specificPageNum && pNum !== specificPageNum) return;
            const thumbCv = item.querySelector("[data-thumb-canvas]");
            const pg = doc.pages[pNum - 1];
            if (!thumbCv || !pg) return;

            const r = sidebarOpen ? item.getBoundingClientRect() : null;
            const isVisible = sidebarOpen && listRect && r && (r.bottom >= listRect.top - 260 && r.top <= listRect.bottom + 260);

            if (isVisible) {
                thumbCv.dataset.thumbRendered = "1";
                const eff = pdfLib.getEffectivePageSize(pg);
                const thumbScale = Math.min(0.45, 160 / Math.max(100, eff.width));
                pdfLib.renderUnifiedPageToCanvas(pg, doc.sources, thumbCv, thumbScale, 1.5).catch(() => {});
            } else {
                // Mark stale so IntersectionObserver or sidebar reopen renders fresh content automatically
                delete thumbCv.dataset.thumbRendered;
            }
        });
    }

    function scheduleThumbnailRefresh(specificPageNum, debounceMs) {
        if (!debounceMs) {
            clearTimeout(thumbRefreshTimer);
            refreshVisibleThumbnails(specificPageNum);
            return;
        }
        clearTimeout(thumbRefreshTimer);
        thumbRefreshTimer = setTimeout(() => {
            refreshVisibleThumbnails(specificPageNum);
        }, debounceMs);
    }

    function applyZoomToStageSheets(zoom) {
        const doc = store.get().document;
        if (!doc.isLoaded || !els.docPagesStack) return;

        // Preserve viewport center ratio when zooming so user stays focused on the same area
        const vp = els.stageViewport;
        const prevScrollW = vp ? vp.scrollWidth : 0;
        const prevScrollH = vp ? vp.scrollHeight : 0;
        const centerXRatio = vp && prevScrollW > 0 ? (vp.scrollLeft + vp.clientWidth / 2) / prevScrollW : 0.5;
        const centerYRatio = vp && prevScrollH > 0 ? (vp.scrollTop + vp.clientHeight / 2) / prevScrollH : 0;

        els.docPagesStack.querySelectorAll(".page-unit").forEach((unit) => {
            const p = Number(unit.dataset.page);
            const pg = doc.pages[p - 1];
            const eff = pdfLib.getEffectivePageSize(pg);
            const sheet = unit.querySelector(".page-sheet");
            const canvas = unit.querySelector("[data-page-canvas]");
            if (sheet) {
                sheet.style.width = Math.max(120, Math.floor(eff.width * zoom)) + "px";
                sheet.style.height = Math.max(120, Math.floor(eff.height * zoom)) + "px";
            }
            if (canvas) {
                canvas.style.width = "100%";
                canvas.style.height = "100%";
            }
        });

        if (vp && prevScrollW > 0) {
            vp.scrollLeft = Math.max(0, centerXRatio * vp.scrollWidth - vp.clientWidth / 2);
            vp.scrollTop = Math.max(0, centerYRatio * vp.scrollHeight - vp.clientHeight / 2);
        }

        clearTimeout(zoomRenderTimer);
        zoomRenderTimer = setTimeout(() => {
            const curDoc = store.get().document;
            if (!curDoc.isLoaded) return;
            const vpRect = els.stageViewport.getBoundingClientRect();

            els.docPagesStack.querySelectorAll(".page-unit").forEach((unit) => {
                const rect = unit.getBoundingClientRect();
                const inView = rect.bottom >= vpRect.top - 420 && rect.top <= vpRect.bottom + 420;
                const canvas = unit.querySelector("[data-page-canvas]");
                if (!canvas) return;
                if (inView) {
                    const p = Number(unit.dataset.page);
                    const pg = curDoc.pages[p - 1];
                    if (!pg) return;
                    const skipEdit = store.get().activeTool === "edit";
                    canvas.dataset.renderedZoom = String(curDoc.zoom);
                    canvas.dataset.skipEdit = String(skipEdit);
                    pdfLib.renderUnifiedPageToCanvas(pg, curDoc.sources, canvas, curDoc.zoom, 2.0, { skipEditLayers: skipEdit }).catch(() => {});
                } else {
                    delete canvas.dataset.renderedZoom;
                }
            });
            const activeT = registry.get(store.get().activeTool);
            if (activeT && typeof activeT.onZoomChanged === "function") {
                activeT.onZoomChanged(curDoc.zoom, getAppContext());
            }
        }, 110);
    }

    function scrollToPage(pageNum) {
        const state = store.get();
        const tool = registry.get(state.activeTool);

        if (tool && typeof tool.usesCustomStage === "function" && tool.usesCustomStage(state) && els.toolStageContainer) {
            const card = els.toolStageContainer.querySelector(`[data-scroll-page="${pageNum}"]`);
            if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
            store.setActivePage(pageNum);
            return;
        }

        if (!els.docPagesStack) return;
        const unit = els.docPagesStack.querySelector(`.page-unit[data-page="${pageNum}"]`);
        if (unit) unit.scrollIntoView({ behavior: "smooth", block: "start" });
        store.setActivePage(pageNum);
    }

    function detectActivePageOnScroll() {
        scrollTrackRaf = 0;
        const doc = store.get().document;
        if (!doc.isLoaded || !els.stageViewport || !els.docPagesStack || els.docPagesStack.classList.contains("hidden")) return;

        const vpRect = els.stageViewport.getBoundingClientRect();
        const centerLine = vpRect.top + vpRect.height * 0.36;
        let bestPage = doc.activePage;
        let bestDist = Infinity;

        els.docPagesStack.querySelectorAll(".page-unit").forEach((unit) => {
            const r = unit.getBoundingClientRect();
            const mid = (r.top + r.bottom) / 2;
            const dist = Math.abs(mid - centerLine);
            if (dist < bestDist) {
                bestDist = dist;
                bestPage = Number(unit.dataset.page);
            }
        });

        if (bestPage !== doc.activePage) {
            store.setActivePage(bestPage);
        }
    }

    /* ----------------------------------------------------------------------
       REUSABLE RESULT PREVIEW MODAL (Merge & Split & Future Tools)
       ---------------------------------------------------------------------- */
    function cleanupResultModalDocs() {
        if (resultModalState.observer) {
            resultModalState.observer.disconnect();
            resultModalState.observer = null;
        }
        resultModalState.files.forEach((f) => {
            if (f.pdfjsDoc) {
                pdfLib.destroyPdfDoc(f.pdfjsDoc);
                f.pdfjsDoc = null;
            }
        });
        resultModalState.files = [];
        resultModalState.activeIndex = 0;
        resultModalState.onDownloadAll = null;
        resultModalState.onApplyToWorkspace = null;
    }

    function closeResultModal() {
        cleanupResultModalDocs();
        store.setUi({ resultModalOpen: false });
    }

    async function renderResultViewerForIndex(index, customZoom) {
        const file = resultModalState.files[index];
        if (!file || !els.resultViewerScroll) return;

        resultModalState.activeIndex = index;
        if (resultModalState.observer) {
            resultModalState.observer.disconnect();
            resultModalState.observer = null;
        }

        if (els.resultFilesList) {
            els.resultFilesList.querySelectorAll(".result-file-item").forEach((item, idx) => {
                item.classList.toggle("is-active", idx === index);
            });
        }

        if (els.resultActiveFileName) els.resultActiveFileName.textContent = file.name;
        if (els.resultActiveFileMeta) {
            els.resultActiveFileMeta.textContent = `${file.pageCount} หน้า · ${pdfLib.formatFileSize(file.bytes.byteLength)}`;
        }

        if (els.btnResultApplyWorkspace) {
            els.btnResultApplyWorkspace.classList.toggle("hidden", !resultModalState.onApplyToWorkspace);
        }

        els.resultViewerScroll.innerHTML = `<div class="mono" style="padding:40px;color:var(--text-secondary)">กำลังโหลดพรีวิว ${pdfLib.escapeHtml(file.name)}...</div>`;

        try {
            if (!file.pdfjsDoc) {
                file.pdfjsDoc = await pdfLib.getPdfJsDocument(file.bytes);
            }
            const firstPage = await file.pdfjsDoc.getPage(1);
            const firstVp = firstPage.getViewport({ scale: 1 });

            if (typeof customZoom === "number") {
                resultModalState.zoom = Math.max(0.4, Math.min(2.4, Math.round(customZoom * 100) / 100));
            } else {
                const availW = Math.max(240, els.resultViewerScroll.clientWidth - 48);
                resultModalState.zoom = Math.max(0.45, Math.min(1.35, Math.round((availW / firstVp.width) * 100) / 100));
            }

            if (els.resZoomLabel) {
                els.resZoomLabel.textContent = Math.round(resultModalState.zoom * 100) + "%";
            }

            const frag = document.createDocumentFragment();
            const numPages = file.pdfjsDoc.numPages;

            for (let p = 1; p <= numPages; p++) {
                const pg = await file.pdfjsDoc.getPage(p);
                const vp = pg.getViewport({ scale: resultModalState.zoom });
                const unit = document.createElement("div");
                unit.className = "page-unit";
                unit.dataset.resPage = String(p);
                unit.innerHTML = `
                    <div class="page-unit-bar">
                        <span class="page-unit-badge">หน้า ${p} / ${numPages}</span>
                    </div>
                    <div class="page-sheet" style="width:${Math.floor(vp.width)}px;height:${Math.floor(vp.height)}px">
                        <canvas data-res-canvas="${p}"></canvas>
                    </div>
                `;
                frag.appendChild(unit);
            }

            els.resultViewerScroll.innerHTML = "";
            els.resultViewerScroll.appendChild(frag);
            els.resultViewerScroll.scrollTop = 0;

            const activeDoc = file.pdfjsDoc;
            const activeZoom = resultModalState.zoom;

            resultModalState.observer = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    const u = entry.target;
                    const pNum = Number(u.dataset.resPage);
                    const cv = u.querySelector("[data-res-canvas]");
                    if (!cv || cv.dataset.done === "1") return;
                    cv.dataset.done = "1";
                    pdfLib.renderPageToCanvas(activeDoc, pNum, cv, activeZoom, 2.0).catch(() => {});
                });
            }, {
                root: els.resultViewerScroll,
                rootMargin: "350px 0px"
            });

            els.resultViewerScroll.querySelectorAll(".page-unit").forEach((u) => resultModalState.observer.observe(u));
        } catch (err) {
            els.resultViewerScroll.innerHTML = `<div style="padding:32px;color:var(--color-danger)">ไม่สามารถแสดงพรีวิวได้: ${pdfLib.escapeHtml(err.message || err)}</div>`;
        }
    }

    async function openResultModal(config) {
        cleanupResultModalDocs();

        resultModalState.files = (config.files || []).map((f) => ({
            name: f.name,
            bytes: f.bytes,
            pageCount: f.pageCount || 1,
            rangeLabel: f.rangeLabel || "",
            pdfjsDoc: null
        }));
        resultModalState.activeIndex = 0;
        resultModalState.onDownloadAll = config.onDownloadAll || null;
        resultModalState.onApplyToWorkspace = config.onApplyToWorkspace || null;

        if (els.resultModalBadge) els.resultModalBadge.textContent = config.badge || "RESULT PREVIEW";
        if (els.resultModalTitle) els.resultModalTitle.textContent = config.title || "ตรวจสอบผลลัพธ์ก่อนดาวน์โหลด";
        if (els.resultModalSubtitle) els.resultModalSubtitle.textContent = config.subtitle || "";
        if (els.resultDownloadLabel) els.resultDownloadLabel.textContent = config.primaryLabel || "ดาวน์โหลด";

        const totalBytes = resultModalState.files.reduce((sum, f) => sum + f.bytes.byteLength, 0);
        const totalPages = resultModalState.files.reduce((sum, f) => sum + f.pageCount, 0);
        if (els.resultFootSummary) {
            els.resultFootSummary.textContent = `${resultModalState.files.length} ไฟล์ · ${totalPages} หน้า · รวม ${pdfLib.formatFileSize(totalBytes)}`;
        }

        const multi = resultModalState.files.length > 1;
        if (els.resultFilesPane) els.resultFilesPane.classList.toggle("hidden", !multi);
        if (els.resultFilesCount) els.resultFilesCount.textContent = String(resultModalState.files.length);

        if (multi && els.resultFilesList) {
            els.resultFilesList.innerHTML = resultModalState.files.map((f, idx) => `
                <div class="result-file-item ${idx === 0 ? "is-active" : ""}" data-res-file-idx="${idx}">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                        <span class="truncate" style="font-weight:700;font-size:12.5px" title="${pdfLib.escapeHtml(f.name)}">${pdfLib.escapeHtml(f.name)}</span>
                        <button type="button" class="icon-btn" data-res-dl-idx="${idx}" title="ดาวน์โหลดไฟล์นี้เดี่ยว (.pdf)">
                            <i class="fa-solid fa-download"></i>
                        </button>
                    </div>
                    <div class="mono" style="font-size:11px;color:var(--text-secondary);display:flex;justify-content:space-between">
                        <span>${pdfLib.escapeHtml(f.rangeLabel || (f.pageCount + " หน้า"))}</span>
                        <span>${pdfLib.formatFileSize(f.bytes.byteLength)}</span>
                    </div>
                </div>
            `).join("");
        }

        store.setUi({ resultModalOpen: true });
        await renderResultViewerForIndex(0);
    }

    function bindResultModalEvents() {
        if (els.btnToggleResultFullscreen) {
            els.btnToggleResultFullscreen.addEventListener("click", () => {
                resultModalState.isFullscreen = !resultModalState.isFullscreen;
                const card = els.resultPreviewModal && els.resultPreviewModal.querySelector(".result-modal-card");
                if (card) card.classList.toggle("is-fullscreen", resultModalState.isFullscreen);
                if (els.resultFullscreenIcon) {
                    els.resultFullscreenIcon.className = resultModalState.isFullscreen
                        ? "fa-solid fa-compress"
                        : "fa-solid fa-expand";
                }
                if (resultModalState.files.length) {
                    renderResultViewerForIndex(resultModalState.activeIndex);
                }
            });
        }
        if (els.btnCloseResultModal) els.btnCloseResultModal.addEventListener("click", closeResultModal);
        if (els.resultPreviewModal) {
            els.resultPreviewModal.addEventListener("click", (e) => {
                if (e.target === els.resultPreviewModal) closeResultModal();
            });
        }
        if (els.resultFilesList) {
            els.resultFilesList.addEventListener("click", (e) => {
                const dlBtn = e.target.closest("[data-res-dl-idx]");
                if (dlBtn) {
                    e.stopPropagation();
                    const idx = Number(dlBtn.getAttribute("data-res-dl-idx"));
                    const file = resultModalState.files[idx];
                    if (file) {
                        pdfLib.downloadBytes(file.bytes, file.name, "application/pdf");
                        showToast("ดาวน์โหลด " + file.name + " แล้ว", "success");
                    }
                    return;
                }
                const item = e.target.closest("[data-res-file-idx]");
                if (item) renderResultViewerForIndex(Number(item.getAttribute("data-res-file-idx")));
            });
        }
        if (els.btnResZoomOut) {
            els.btnResZoomOut.addEventListener("click", () => renderResultViewerForIndex(resultModalState.activeIndex, resultModalState.zoom - 0.15));
        }
        if (els.btnResZoomIn) {
            els.btnResZoomIn.addEventListener("click", () => renderResultViewerForIndex(resultModalState.activeIndex, resultModalState.zoom + 0.15));
        }
        if (els.btnResZoomFit) {
            els.btnResZoomFit.addEventListener("click", () => renderResultViewerForIndex(resultModalState.activeIndex));
        }
        if (els.btnResultDownloadAll) {
            els.btnResultDownloadAll.addEventListener("click", async () => {
                if (typeof resultModalState.onDownloadAll === "function") {
                    await resultModalState.onDownloadAll(resultModalState.files);
                }
            });
        }
        if (els.btnResultApplyWorkspace) {
            els.btnResultApplyWorkspace.addEventListener("click", async () => {
                const file = resultModalState.files[resultModalState.activeIndex];
                if (!file || typeof resultModalState.onApplyToWorkspace !== "function") return;
                const copyBytes = file.bytes.slice(0);
                const fileName = file.name;
                const cb = resultModalState.onApplyToWorkspace;
                closeResultModal();
                await cb({ bytes: copyBytes, name: fileName });
            });
        }
    }

    /* ----------------------------------------------------------------------
       FULLSCREEN EXPAND INSPECT VIEWER (Single / Scroll / Pan / Zoom / Rotate)
       ---------------------------------------------------------------------- */
    function cleanupExpandObserver() {
        if (expandState.observer) {
            expandState.observer.disconnect();
            expandState.observer = null;
        }
    }

    function getExpandSourceInfo() {
        if (expandState.customMode && expandState.customDoc) {
            return {
                isCustom: true,
                title: expandState.customDoc.title,
                pageCount: expandState.customDoc.pageCount,
                getPageSize: (p) => expandState.customDoc.pageSizes[p - 1] || { width: pdfLib.A4_W, height: pdfLib.A4_H, rotation: 0, isCropped: false },
                renderToCanvas: (p, cv, scale, dpr) => pdfLib.renderPageToCanvas(expandState.customDoc.pdfjsDoc, p, cv, scale, dpr)
            };
        }
        const doc = store.get().document;
        if (!doc.isLoaded || !doc.pages.length) return null;
        return {
            isCustom: false,
            title: doc.fileName,
            pageCount: doc.pageCount,
            getPageSize: (p) => pdfLib.getEffectivePageSize(doc.pages[p - 1]),
            renderToCanvas: (p, cv, scale, dpr) => {
                const curDoc = store.get().document;
                const pg = curDoc.pages[p - 1];
                if (!pg) return Promise.resolve();
                return pdfLib.renderUnifiedPageToCanvas(pg, curDoc.sources, cv, scale, dpr);
            }
        };
    }

    function computeExpandFitZoom(eff) {
        if (!eff || !els.expandViewport) return 1.0;
        const availW = Math.max(280, els.expandViewport.clientWidth - 64);
        const availH = Math.max(280, els.expandViewport.clientHeight - 130);
        if (expandState.mode === "single") {
            const fit = Math.min(availW / eff.width, availH / eff.height);
            return Math.max(0.4, Math.min(2.4, Math.round(fit * 100) / 100));
        }
        const fitW = availW / eff.width;
        return Math.max(0.4, Math.min(1.9, Math.round(fitW * 100) / 100));
    }

    function syncExpandDockUI() {
        const src = getExpandSourceInfo();
        if (!src) return;
        const p = Math.max(1, Math.min(src.pageCount, expandState.pageNum));
        expandState.pageNum = p;
        const eff = src.getPageSize(p);

        if (els.expandDocTitle) els.expandDocTitle.textContent = src.title;
        if (els.expandDocMeta) {
            els.expandDocMeta.textContent = `หน้า ${p} / ${src.pageCount} · ${pdfLib.ptToMm(eff.width)} × ${pdfLib.ptToMm(eff.height)} mm`
                + (eff.isCropped ? " · CROPPED" : "")
                + (eff.rotation ? ` · ${eff.rotation}°` : "");
        }
        if (els.btnExpandRotLeft) els.btnExpandRotLeft.classList.toggle("hidden", src.isCustom);
        if (els.btnExpandRotRight) els.btnExpandRotRight.classList.toggle("hidden", src.isCustom);
        if (els.btnExpandModeSingle) els.btnExpandModeSingle.classList.toggle("is-active", expandState.mode === "single");
        if (els.btnExpandModeScroll) els.btnExpandModeScroll.classList.toggle("is-active", expandState.mode === "scroll");
        if (els.expandPageInput && document.activeElement !== els.expandPageInput) {
            els.expandPageInput.value = String(p);
        }
        if (els.expandPageTotal) els.expandPageTotal.textContent = "/ " + src.pageCount;
        if (els.btnExpandPrev) els.btnExpandPrev.disabled = p <= 1;
        if (els.btnExpandNext) els.btnExpandNext.disabled = p >= src.pageCount;
        if (els.expandZoomLabel) els.expandZoomLabel.textContent = Math.round(expandState.zoom * 100) + "%";
    }

    async function renderExpandView(recomputeFit) {
        const src = getExpandSourceInfo();
        if (!src || !els.expandViewport) return;

        cleanupExpandObserver();
        expandState.pageNum = Math.max(1, Math.min(src.pageCount, expandState.pageNum));
        const activeEff = src.getPageSize(expandState.pageNum);
        if (recomputeFit) {
            expandState.zoom = computeExpandFitZoom(activeEff);
        }
        expandState.zoom = Math.max(0.4, Math.min(3.0, Math.round(expandState.zoom * 100) / 100));
        syncExpandDockUI();

        if (expandState.mode === "single") {
            const cssW = Math.max(120, Math.floor(activeEff.width * expandState.zoom));
            const cssH = Math.max(120, Math.floor(activeEff.height * expandState.zoom));

            els.expandViewport.innerHTML = `
                <div class="expand-single-inner">
                    <div class="page-sheet" style="width:${cssW}px;height:${cssH}px">
                        <canvas id="expandSingleCanvas"></canvas>
                    </div>
                </div>
            `;
            const canvas = document.getElementById("expandSingleCanvas");
            if (canvas) {
                await src.renderToCanvas(expandState.pageNum, canvas, expandState.zoom, 2.2).catch(() => {});
            }
            return;
        }

        const wrap = document.createElement("div");
        wrap.className = "expand-scroll-inner";

        for (let p = 1; p <= src.pageCount; p++) {
            const eff = src.getPageSize(p);
            const cssW = Math.max(120, Math.floor(eff.width * expandState.zoom));
            const cssH = Math.max(120, Math.floor(eff.height * expandState.zoom));
            const unit = document.createElement("div");
            unit.className = "page-unit" + (p === expandState.pageNum ? " is-active" : "");
            unit.dataset.expPage = String(p);
            unit.innerHTML = `
                <div class="page-unit-bar">
                    <span class="page-unit-badge">หน้า ${p} / ${src.pageCount}</span>
                    <span class="mono">${pdfLib.ptToMm(eff.width)} × ${pdfLib.ptToMm(eff.height)} mm</span>
                </div>
                <div class="page-sheet" style="width:${cssW}px;height:${cssH}px">
                    <canvas data-exp-canvas="${p}"></canvas>
                </div>
            `;
            wrap.appendChild(unit);
        }

        els.expandViewport.innerHTML = "";
        els.expandViewport.appendChild(wrap);

        const targetZoom = expandState.zoom;
        expandState.observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const unit = entry.target;
                const p = Number(unit.dataset.expPage);
                const cv = unit.querySelector("[data-exp-canvas]");
                if (!cv || cv.dataset.done === "1") return;
                cv.dataset.done = "1";
                const curSrc = getExpandSourceInfo();
                if (curSrc) curSrc.renderToCanvas(p, cv, targetZoom, 2.0).catch(() => {});
            });
        }, {
            root: els.expandViewport,
            rootMargin: "380px 0px"
        });

        wrap.querySelectorAll(".page-unit").forEach((u) => expandState.observer.observe(u));

        const targetUnit = wrap.querySelector(`.page-unit[data-exp-page="${expandState.pageNum}"]`);
        if (targetUnit) {
            targetUnit.scrollIntoView({ behavior: "auto", block: "start" });
        }
    }

    function cleanupCustomExpandDoc() {
        if (expandState.customDoc && expandState.customDoc.pdfjsDoc) {
            pdfLib.destroyPdfDoc(expandState.customDoc.pdfjsDoc);
        }
        expandState.customDoc = null;
        expandState.customMode = false;
    }

    function openExpandModal(pageNum) {
        const doc = store.get().document;
        if (!doc.isLoaded || !doc.pages.length) return;
        cleanupCustomExpandDoc();
        expandState.pageNum = Math.max(1, Math.min(doc.pageCount, Number(pageNum) || doc.activePage || 1));
        store.setUi({ expandModalOpen: true });
        renderExpandView(true);
    }

    async function openExpandPdfBytes(bytes, title, initialPage) {
        if (!bytes) return;
        cleanupCustomExpandDoc();
        store.setLoading(true, "กำลังเปิดพรีวิวเต็มจอ...");
        try {
            const pdfjsDoc = await pdfLib.getPdfJsDocument(bytes);
            const pageCount = pdfjsDoc.numPages;
            const pageSizes = [];
            for (let p = 1; p <= pageCount; p++) {
                const pg = await pdfjsDoc.getPage(p);
                const vp = pg.getViewport({ scale: 1 });
                pageSizes.push({ width: vp.width, height: vp.height, rotation: 0, isCropped: false });
            }
            expandState.customDoc = { title: title || "Preview.pdf", pdfjsDoc, pageCount, pageSizes };
            expandState.customMode = true;
            expandState.pageNum = Math.max(1, Math.min(pageCount, Number(initialPage) || 1));
            store.setLoading(false);
            store.setUi({ expandModalOpen: true });
            await renderExpandView(true);
        } catch (err) {
            store.setLoading(false);
            showToast("เปิดพรีวิวเต็มจอไม่สำเร็จ: " + (err.message || err), "error");
        }
    }

    function closeExpandModal() {
        cleanupExpandObserver();
        cleanupCustomExpandDoc();
        if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
            document.exitFullscreen().catch(() => {});
        }
        store.setUi({ expandModalOpen: false });
    }

    function stepExpandPage(delta) {
        const src = getExpandSourceInfo();
        if (!src) return;
        const next = Math.max(1, Math.min(src.pageCount, expandState.pageNum + delta));
        if (next === expandState.pageNum && expandState.mode === "single") return;
        expandState.pageNum = next;
        if (!src.isCustom) store.setActivePage(next);

        if (expandState.mode === "scroll" && els.expandViewport) {
            const unit = els.expandViewport.querySelector(`.page-unit[data-exp-page="${next}"]`);
            if (unit) unit.scrollIntoView({ behavior: "smooth", block: "start" });
            syncExpandDockUI();
        } else {
            renderExpandView(false);
        }
    }

    function bindExpandModalEvents() {
        if (els.btnExpandStage) els.btnExpandStage.addEventListener("click", () => openExpandModal());
        if (els.btnCapsuleExpand) els.btnCapsuleExpand.addEventListener("click", () => openExpandModal());
        if (els.btnCloseExpandModal) els.btnCloseExpandModal.addEventListener("click", closeExpandModal);

        if (els.btnExpandModeSingle) {
            els.btnExpandModeSingle.addEventListener("click", () => {
                if (expandState.mode === "single") return;
                expandState.mode = "single";
                renderExpandView(true);
            });
        }
        if (els.btnExpandModeScroll) {
            els.btnExpandModeScroll.addEventListener("click", () => {
                if (expandState.mode === "scroll") return;
                expandState.mode = "scroll";
                renderExpandView(true);
            });
        }

        if (els.btnExpandPrev) els.btnExpandPrev.addEventListener("click", () => stepExpandPage(-1));
        if (els.btnExpandNext) els.btnExpandNext.addEventListener("click", () => stepExpandPage(1));
        if (els.expandPageInput) {
            els.expandPageInput.addEventListener("change", (e) => {
                const target = Number(e.target.value) || 1;
                stepExpandPage(target - expandState.pageNum);
            });
        }

        if (els.btnExpandZoomOut) {
            els.btnExpandZoomOut.addEventListener("click", () => {
                expandState.zoom = Math.max(0.4, expandState.zoom - 0.2);
                renderExpandView(false);
            });
        }
        if (els.btnExpandZoomIn) {
            els.btnExpandZoomIn.addEventListener("click", () => {
                expandState.zoom = Math.min(3.0, expandState.zoom + 0.2);
                renderExpandView(false);
            });
        }
        if (els.btnExpandZoomReset) {
            els.btnExpandZoomReset.addEventListener("click", () => {
                expandState.zoom = 1.0;
                renderExpandView(false);
            });
        }
        if (els.btnExpandZoomFit) {
            els.btnExpandZoomFit.addEventListener("click", () => renderExpandView(true));
        }

        // Quick rotate directly inside Fullscreen Viewer (updates live shared document!)
        const rotateExpandPage = (deltaDeg) => {
            const pIdx = expandState.pageNum - 1;
            store.mutatePages((pages) => {
                const pg = pages[pIdx];
                if (!pg) return null;
                pg.rotation = pdfLib.normalizeAngle((pg.rotation || 0) + deltaDeg);
                if (pg.crop) pg.crop = pdfLib.transformNormalizedRect(pg.crop, deltaDeg);
                return pages;
            }, `หมุนหน้า ${expandState.pageNum} (${deltaDeg > 0 ? "+" : ""}${deltaDeg}°)`);
            renderExpandView(false);
        };
        if (els.btnExpandRotLeft) els.btnExpandRotLeft.addEventListener("click", () => rotateExpandPage(-90));
        if (els.btnExpandRotRight) els.btnExpandRotRight.addEventListener("click", () => rotateExpandPage(90));

        // Optional Browser Native Fullscreen toggle
        if (els.btnExpandNativeFs) {
            els.btnExpandNativeFs.addEventListener("click", () => {
                if (!document.fullscreenElement) {
                    if (els.expandInspectModal && typeof els.expandInspectModal.requestFullscreen === "function") {
                        els.expandInspectModal.requestFullscreen().catch(() => {});
                    }
                } else if (typeof document.exitFullscreen === "function") {
                    document.exitFullscreen().catch(() => {});
                }
            });
        }

        document.addEventListener("fullscreenchange", () => {
            if (els.expandNativeFsIcon) {
                els.expandNativeFsIcon.className = document.fullscreenElement
                    ? "fa-solid fa-down-left-and-up-right-to-center"
                    : "fa-solid fa-up-right-and-down-left-from-center";
            }
            if (store.get().ui.expandModalOpen) {
                setTimeout(() => renderExpandView(true), 80);
            }
        });

        // Interactive Pan (Mouse + Free 360° 1-Finger Touch + 2-Finger Pinch) & Double-Click Zoom on Expand Viewport
        if (els.expandViewport) {
            els.expandViewport.addEventListener("pointerdown", (e) => {
                if (e.pointerType === "touch") return;
                if (e.button !== 0 && e.button !== 1) return;
                expandState.pan = {
                    x: e.clientX,
                    y: e.clientY,
                    left: els.expandViewport.scrollLeft,
                    top: els.expandViewport.scrollTop,
                    pid: e.pointerId
                };
                els.expandViewport.classList.add("is-panning");
                try { els.expandViewport.setPointerCapture(e.pointerId); } catch (_) {}
            });

            let expPinch = null;
            let expTouchPan = null;
            const expDist = (a, b) => Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
            const expMid = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });

            els.expandViewport.addEventListener("touchstart", (e) => {
                if (e.target.closest("button, input, select")) return;
                if (e.touches.length === 1) {
                    expPinch = null;
                    expTouchPan = { lastX: e.touches[0].clientX, lastY: e.touches[0].clientY };
                } else if (e.touches.length === 2) {
                    expTouchPan = null;
                    expPinch = {
                        startDist: Math.max(10, expDist(e.touches[0], e.touches[1])),
                        startZoom: expandState.zoom,
                        lastMid: expMid(e.touches[0], e.touches[1]),
                        zoomUnlocked: false
                    };
                }
            }, { passive: true });

            els.expandViewport.addEventListener("touchmove", (e) => {
                if (e.touches.length === 1 && expTouchPan) {
                    e.preventDefault();
                    const t = e.touches[0];
                    els.expandViewport.scrollLeft -= (t.clientX - expTouchPan.lastX);
                    els.expandViewport.scrollTop -= (t.clientY - expTouchPan.lastY);
                    expTouchPan.lastX = t.clientX;
                    expTouchPan.lastY = t.clientY;
                    return;
                }
                if (e.touches.length === 2 && expPinch) {
                    e.preventDefault();
                    const curDist = expDist(e.touches[0], e.touches[1]);
                    const curMid = expMid(e.touches[0], e.touches[1]);
                    els.expandViewport.scrollLeft -= (curMid.x - expPinch.lastMid.x);
                    els.expandViewport.scrollTop -= (curMid.y - expPinch.lastMid.y);
                    expPinch.lastMid = curMid;
                    if (!expPinch.zoomUnlocked && Math.abs(curDist - expPinch.startDist) > 12) {
                        expPinch.zoomUnlocked = true;
                        expPinch.startDist = curDist;
                        expPinch.startZoom = expandState.zoom;
                    }
                    if (expPinch.zoomUnlocked) {
                        const ratio = curDist / Math.max(10, expPinch.startDist);
                        expandState.zoom = Math.max(0.4, Math.min(3.0, Math.round(expPinch.startZoom * ratio * 100) / 100));
                        syncExpandDockUI();
                        clearTimeout(expandState.wheelTimer);
                        expandState.wheelTimer = setTimeout(() => renderExpandView(false), 120);
                    }
                }
            }, { passive: false });

            const clearExpTouch = (e) => {
                if (!e.touches || e.touches.length < 2) expPinch = null;
                if (!e.touches || e.touches.length === 0) expTouchPan = null;
            };
            els.expandViewport.addEventListener("touchend", clearExpTouch, { passive: true });
            els.expandViewport.addEventListener("touchcancel", clearExpTouch, { passive: true });

            els.expandViewport.addEventListener("pointermove", (e) => {
                if (!expandState.pan) return;
                els.expandViewport.scrollLeft = expandState.pan.left - (e.clientX - expandState.pan.x);
                els.expandViewport.scrollTop = expandState.pan.top - (e.clientY - expandState.pan.y);
            });

            const endExpandPan = () => {
                if (!expandState.pan) return;
                expandState.pan = null;
                els.expandViewport.classList.remove("is-panning");
            };
            els.expandViewport.addEventListener("pointerup", endExpandPan);
            els.expandViewport.addEventListener("pointercancel", endExpandPan);

            els.expandViewport.addEventListener("dblclick", () => {
                if (expandState.mode !== "single") return;
                expandState.zoom = Math.abs(expandState.zoom - 1.65) < 0.15 ? 1.0 : 1.65;
                renderExpandView(false);
            });

            els.expandViewport.addEventListener("wheel", (e) => {
                // Only zoom on Ctrl/Cmd+Wheel so normal scrolling works naturally in Scroll mode!
                if (!(e.ctrlKey || e.metaKey)) return;
                e.preventDefault();
                const factor = e.deltaY < 0 ? 1.12 : 0.89;
                expandState.zoom = Math.max(0.4, Math.min(3.0, Math.round(expandState.zoom * factor * 100) / 100));
                syncExpandDockUI();
                clearTimeout(expandState.wheelTimer);
                expandState.wheelTimer = setTimeout(() => renderExpandView(false), 90);
            }, { passive: false });

            els.expandViewport.addEventListener("scroll", () => {
                if (expandState.mode !== "scroll") return;
                const vpRect = els.expandViewport.getBoundingClientRect();
                const midY = vpRect.top + vpRect.height * 0.35;
                let bestP = expandState.pageNum;
                let bestD = Infinity;
                els.expandViewport.querySelectorAll(".page-unit[data-exp-page]").forEach((u) => {
                    const r = u.getBoundingClientRect();
                    const d = Math.abs((r.top + r.bottom) / 2 - midY);
                    if (d < bestD) { bestD = d; bestP = Number(u.dataset.expPage); }
                });
                if (bestP !== expandState.pageNum) {
                    expandState.pageNum = bestP;
                    syncExpandDockUI();
                }
            }, { passive: true });
        }
    }

    /* ----------------------------------------------------------------------
       HEADER, SIDEBARS, THEME & CAPSULE SYNC
       ---------------------------------------------------------------------- */
    function syncHeaderAndDocStatus(state) {
        const doc = state.document;
        const sourceCount = new Set((doc.pages || []).map((p) => p.sourceId).filter(Boolean)).size;

        if (els.docStatusChip) els.docStatusChip.classList.toggle("is-loaded", doc.isLoaded);
        if (els.docStatusName) {
            els.docStatusName.textContent = doc.isLoaded
                ? (doc.fileName + (doc.modified ? " *" : ""))
                : "ยังไม่ได้เปิดไฟล์ PDF";
        }
        if (els.docStatusMeta) {
            els.docStatusMeta.textContent = doc.isLoaded
                ? `${doc.pageCount} หน้า${sourceCount > 1 ? ` · ${sourceCount} ไฟล์` : ""} · ${pdfLib.formatFileSize(doc.fileSize)}`
                : "Empty Workspace";
        }
        if (els.pagesCountBadge) els.pagesCountBadge.textContent = doc.isLoaded ? String(doc.pageCount) : "0";
        if (els.btnCloseDocSubbar) els.btnCloseDocSubbar.classList.toggle("hidden", !doc.isLoaded);
        if (els.btnExpandStage) els.btnExpandStage.disabled = !doc.isLoaded;
        if (els.btnPrintDoc) els.btnPrintDoc.disabled = !doc.isLoaded;
        if (els.btnExportDoc) els.btnExportDoc.disabled = !doc.isLoaded;
        syncHistoryButtons(state);
    }

    function syncZoomAndPageCapsule(state) {
        const doc = state.document;
        if (!doc.isLoaded) return;

        if (els.capsulePageInput && document.activeElement !== els.capsulePageInput) {
            els.capsulePageInput.value = String(doc.activePage);
        }
        if (els.capsulePageTotal) els.capsulePageTotal.textContent = "/ " + doc.pageCount;
        if (els.btnPrevPage) els.btnPrevPage.disabled = doc.activePage <= 1;
        if (els.btnNextPage) els.btnNextPage.disabled = doc.activePage >= doc.pageCount;
        if (els.zoomPercentLabel) els.zoomPercentLabel.textContent = Math.round(doc.zoom * 100) + "%";

        if (els.docPagesStack) {
            els.docPagesStack.querySelectorAll(".page-unit").forEach((u) => {
                u.classList.toggle("is-active", Number(u.dataset.page) === doc.activePage);
            });
        }
        if (els.pagesThumbList) {
            const sidebarVisible = els.pagesSidebar && !els.pagesSidebar.classList.contains("is-collapsed");
            els.pagesThumbList.querySelectorAll(".thumb-item").forEach((t) => {
                const isAct = Number(t.dataset.thumbPage) === doc.activePage;
                t.classList.toggle("is-active", isAct);
                if (isAct && sidebarVisible) t.scrollIntoView({ block: "nearest", behavior: "smooth" });
            });
        }
    }

    function syncUiPanels(state) {
        const isNarrow = global.innerWidth <= 960;

        const wasPagesOpen = els.pagesSidebar && !els.pagesSidebar.classList.contains("is-collapsed");
        const wasInspOpen = els.inspectorPanel && !els.inspectorPanel.classList.contains("is-collapsed");
        if (els.pagesSidebar) els.pagesSidebar.classList.toggle("is-collapsed", !state.ui.pagesSidebarOpen);
        if (!wasPagesOpen && state.ui.pagesSidebarOpen) {
            setTimeout(() => refreshVisibleThumbnails(), 120);
        }
        if (els.inspectorPanel) els.inspectorPanel.classList.toggle("is-collapsed", !state.ui.inspectorOpen);
        // On Desktop (> 960px), re-fit preview smoothly once after sidebar width transition completes
        if (!isNarrow && (wasPagesOpen !== state.ui.pagesSidebarOpen || wasInspOpen !== state.ui.inspectorOpen)) {
            scheduleResponsiveFitZoom(true, 340);
        }
        if (els.btnTogglePages) els.btnTogglePages.classList.toggle("is-active", state.ui.pagesSidebarOpen);
        if (els.btnToggleInspector) els.btnToggleInspector.classList.toggle("is-active", state.ui.inspectorOpen);
        if (els.mobileBackdrop) {
            const showBackdrop = isNarrow && (state.ui.pagesSidebarOpen || state.ui.inspectorOpen);
            els.mobileBackdrop.classList.toggle("is-open", showBackdrop);
        }
        const shell = document.querySelector(".app-shell");
        if (shell) {
            shell.classList.toggle("is-mobile-sheet-open", isNarrow && state.ui.inspectorOpen);
        }
        if (els.switcherModal) els.switcherModal.classList.toggle("hidden", !state.ui.switcherModalOpen);
        if (els.resultPreviewModal) els.resultPreviewModal.classList.toggle("hidden", !state.ui.resultModalOpen);
        if (els.expandInspectModal) els.expandInspectModal.classList.toggle("hidden", !state.ui.expandModalOpen);
    }

    function syncThemeUI(state) {
        document.documentElement.classList.toggle("dark", state.theme === "dark");
        if (els.themeIcon) {
            els.themeIcon.className = state.theme === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon";
        }
    }

    function syncLoadingUI(state) {
        if (!els.loaderOverlay) return;
        els.loaderOverlay.classList.toggle("hidden", !state.ui.isLoading);
        if (els.loaderMessage) {
            els.loaderMessage.textContent = state.ui.loadingMessage || "กำลังประมวลผล...";
        }
    }

    /* ----------------------------------------------------------------------
       DIRECT WYSIWYG PRINT & LIVE DOCUMENT DOWNLOAD
       ---------------------------------------------------------------------- */
    async function triggerDirectPrint() {
        const doc = store.get().document;
        if (!doc.isLoaded || !doc.pages.length || !els.printSection) return;

        store.setLoading(true, `กำลังเตรียมเอกสาร ${doc.pages.length} หน้าสำหรับสั่งพิมพ์...`);
        try {
            els.printSection.innerHTML = "";
            const offCanvas = document.createElement("canvas");
            const imgPromises = [];

            for (let i = 0; i < doc.pages.length; i++) {
                await pdfLib.renderUnifiedPageToCanvas(doc.pages[i], doc.sources, offCanvas, 2.0, 1);
                const dataUrl = offCanvas.toDataURL("image/png");
                const pageWrap = document.createElement("div");
                pageWrap.className = "print-page";
                const img = document.createElement("img");
                img.src = dataUrl;
                pageWrap.appendChild(img);
                els.printSection.appendChild(pageWrap);
                if (typeof img.decode === "function") imgPromises.push(img.decode().catch(() => {}));
            }

            await Promise.all(imgPromises);
            store.setLoading(false);
            global.print();
        } catch (err) {
            store.setLoading(false);
            showToast("ไม่สามารถเตรียมหน้าพิมพ์ได้: " + (err.message || err), "error");
        }
    }

    async function downloadUnifiedDocument() {
        const state = store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) return;

        const mergeOpt = state.toolOptions.merge;
        const outName = pdfLib.sanitizeFilename(doc.fileName, "document").replace(/\.pdf$/i, "") + ".pdf";

        store.setLoading(true, `กำลังสร้างไฟล์ ${outName} (${doc.pages.length} หน้า)...`);
        try {
            const bytes = await pdfLib.synthesizePdfFromPages(doc.pages, doc.sources, {
                normalizeA4: mergeOpt.normalizeA4,
                addPageNumbers: mergeOpt.addPageNumbers,
                pageNumberPos: mergeOpt.pageNumberPos
            });
            pdfLib.downloadBytes(bytes, outName, "application/pdf");
            showToast(`ดาวน์โหลด ${outName} (${pdfLib.formatFileSize(bytes.byteLength)}) เรียบร้อย`, "success");
        } catch (err) {
            showToast("สร้างไฟล์ PDF ไม่สำเร็จ: " + (err.message || err), "error", 4500);
        } finally {
            store.setLoading(false);
        }
    }

    /* ----------------------------------------------------------------------
       STAGE PAN & ZOOM INTERACTIONS
       ---------------------------------------------------------------------- */
    function bindStageInteractions() {
        if (!els.stageViewport) return;

        els.stageViewport.addEventListener("scroll", () => {
            if (!scrollTrackRaf) scrollTrackRaf = requestAnimationFrame(detectActivePageOnScroll);
        }, { passive: true });

        els.stageViewport.addEventListener("wheel", (e) => {
            if (!(e.ctrlKey || e.metaKey)) return;
            const doc = store.get().document;
            if (!doc.isLoaded || els.docPagesStack.classList.contains("hidden")) return;
            e.preventDefault();

            const factor = e.deltaY < 0 ? 1.12 : 0.89;
            store.setZoom(doc.zoom * factor, "manual");
        }, { passive: false });

        els.stageViewport.addEventListener("pointerdown", (e) => {
            if (e.pointerType === "touch") return; // Let native touch scroll & 2-finger pan handle touch cleanly!
            if (e.button !== 0 && e.button !== 1) return;
            const st = store.get();
            const doc = st.document;
            if (!doc.isLoaded || els.docPagesStack.classList.contains("hidden")) return;
            const clickedOnSheet = Boolean(e.target.closest(".page-sheet"));
            // Allow drag-to-pan freely on empty sheet space (Edit Select / Compress / etc.) when zoomed in!
            const toolBlocksSheetPan = (st.activeTool === "crop")
                || (st.activeTool === "edit" && st.toolOptions.edit.subTool !== "select");
            if (clickedOnSheet && toolBlocksSheetPan && !isSpaceHeld && e.button !== 1) return;

            panState = {
                startX: e.clientX,
                startY: e.clientY,
                scrollLeft: els.stageViewport.scrollLeft,
                scrollTop: els.stageViewport.scrollTop,
                pointerId: e.pointerId
            };
            els.stageViewport.classList.add("is-panning");
            try { els.stageViewport.setPointerCapture(e.pointerId); } catch (_) {}
        });

        els.stageViewport.addEventListener("pointermove", (e) => {
            if (!panState) return;
            els.stageViewport.scrollLeft = panState.scrollLeft - (e.clientX - panState.startX);
            els.stageViewport.scrollTop = panState.scrollTop - (e.clientY - panState.startY);
        });

        const stopPan = () => {
            if (!panState) return;
            panState = null;
            els.stageViewport.classList.remove("is-panning");
        };
        els.stageViewport.addEventListener("pointerup", stopPan);
        els.stageViewport.addEventListener("pointercancel", stopPan);

        // Mobile Free 360° 1-Finger Pan (on blank paper/select) + 2-Finger Pan & Pinch-to-Zoom (with ±12px deadzone)
        let pinch = null;
        let touchPan = null;
        let inertiaRaf = 0;
        const stopTouchInertia = () => {
            if (inertiaRaf) {
                cancelAnimationFrame(inertiaRaf);
                inertiaRaf = 0;
            }
        };
        const getTouchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const getTouchMid = (t1, t2) => ({ x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 });

        els.stageViewport.addEventListener("touchstart", (e) => {
            stopTouchInertia();
            const st = store.get();
            if (!st.document.isLoaded || els.docPagesStack.classList.contains("hidden")) return;

            if (e.touches.length === 1) {
                if (e.target.closest("button, input, textarea, select, a, .edit-floating-bar, .edit-inline-editor")) return;
                // Only enable 1-finger free pan when NOT drawing/cropping/placing (edit.js calls stopPropagation when hitting an item!)
                const blocksSinglePan = (st.activeTool === "crop")
                    || (st.activeTool === "edit" && st.toolOptions.edit.subTool !== "select");
                if (blocksSinglePan) return;

                const t = e.touches[0];
                touchPan = {
                    startX: t.clientX,
                    startY: t.clientY,
                    lastX: t.clientX,
                    lastY: t.clientY,
                    vx: 0,
                    vy: 0,
                    lastTime: performance.now(),
                    dragging: false
                };
                return;
            }

            if (e.touches.length >= 2) {
                touchPan = null;
                // Cancel any accidental 1-finger stroke/drag started milliseconds before 2nd finger landed
                const activeT = registry.get(st.activeTool);
                if (activeT && typeof activeT.onMultiTouchStart === "function") {
                    activeT.onMultiTouchStart(getAppContext());
                }
                if (e.touches.length === 2) {
                    pinch = {
                        startDist: Math.max(10, getTouchDist(e.touches[0], e.touches[1])),
                        startZoom: st.document.zoom,
                        lastMid: getTouchMid(e.touches[0], e.touches[1]),
                        zoomUnlocked: false
                    };
                }
            }
        }, { passive: true });

        els.stageViewport.addEventListener("touchmove", (e) => {
            if (e.touches.length === 1 && touchPan) {
                const t = e.touches[0];
                const dx = t.clientX - touchPan.lastX;
                const dy = t.clientY - touchPan.lastY;
                if (!touchPan.dragging && Math.hypot(t.clientX - touchPan.startX, t.clientY - touchPan.startY) > 4) {
                    touchPan.dragging = true;
                }
                if (touchPan.dragging) {
                    e.preventDefault();
                    els.stageViewport.scrollLeft -= dx;
                    els.stageViewport.scrollTop -= dy;
                    const now = performance.now();
                    const dt = Math.max(8, now - touchPan.lastTime);
                    touchPan.vx = (dx / dt) * 16;
                    touchPan.vy = (dy / dt) * 16;
                    touchPan.lastTime = now;
                }
                touchPan.lastX = t.clientX;
                touchPan.lastY = t.clientY;
                return;
            }

            if (!pinch || e.touches.length !== 2) return;
            e.preventDefault();
            const curDist = getTouchDist(e.touches[0], e.touches[1]);
            const curMid = getTouchMid(e.touches[0], e.touches[1]);

            // Always pan smoothly in 360° with 2 fingers!
            els.stageViewport.scrollLeft -= (curMid.x - pinch.lastMid.x);
            els.stageViewport.scrollTop -= (curMid.y - pinch.lastMid.y);
            pinch.lastMid = curMid;

            // Only zoom once fingers spread/pinch past 12px deadzone — prevents zoom jitter while 2-finger scrolling!
            if (!pinch.zoomUnlocked && Math.abs(curDist - pinch.startDist) > 12) {
                pinch.zoomUnlocked = true;
                pinch.startDist = curDist;
                pinch.startZoom = store.get().document.zoom;
            }
            if (pinch.zoomUnlocked) {
                const scaleRatio = curDist / Math.max(10, pinch.startDist);
                store.setZoom(pinch.startZoom * scaleRatio, "manual");
            }
        }, { passive: false });

        const clearStageTouch = (e) => {
            if (touchPan && (!e.touches || e.touches.length === 0)) {
                let vx = touchPan.dragging ? touchPan.vx : 0;
                let vy = touchPan.dragging ? touchPan.vy : 0;
                touchPan = null;
                if (Math.hypot(vx, vy) > 1.2) {
                    const glide = () => {
                        vx *= 0.91;
                        vy *= 0.91;
                        if (Math.hypot(vx, vy) < 0.35) {
                            inertiaRaf = 0;
                            return;
                        }
                        els.stageViewport.scrollLeft -= vx;
                        els.stageViewport.scrollTop -= vy;
                        inertiaRaf = requestAnimationFrame(glide);
                    };
                    inertiaRaf = requestAnimationFrame(glide);
                }
            }
            if (!e.touches || e.touches.length < 2) pinch = null;
        };
        els.stageViewport.addEventListener("touchend", clearStageTouch, { passive: true });
        els.stageViewport.addEventListener("touchcancel", clearStageTouch, { passive: true });
    }

    /* ----------------------------------------------------------------------
       DRAG & DROP (FULL WINDOW + BLANK DROPZONE)
       ---------------------------------------------------------------------- */
    function bindDragAndDrop() {
        const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");

        global.addEventListener("dragenter", (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            dragDepth++;
            if (els.globalDropOverlay) els.globalDropOverlay.classList.remove("hidden");
            if (els.blankDropzone) els.blankDropzone.classList.add("is-dragover");
        });

        global.addEventListener("dragover", (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
        });

        global.addEventListener("dragleave", (e) => {
            if (!hasFiles(e)) return;
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0) {
                if (els.globalDropOverlay) els.globalDropOverlay.classList.add("hidden");
                if (els.blankDropzone) els.blankDropzone.classList.remove("is-dragover");
            }
        });

        global.addEventListener("drop", (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            dragDepth = 0;
            if (els.globalDropOverlay) els.globalDropOverlay.classList.add("hidden");
            if (els.blankDropzone) els.blankDropzone.classList.remove("is-dragover");
            handleSelectedFiles(e.dataTransfer.files, false);
        });
    }

    /* ----------------------------------------------------------------------
       GLOBAL EVENTS & UNIFIED UNDO / REDO / KEYBOARD SHORTCUTS
       ---------------------------------------------------------------------- */
    function runUndo() {
        const label = store.undo();
        if (label) showToast("ย้อนกลับ: " + label, "info", 1800);
    }

    function runRedo() {
        const label = store.redo();
        if (label) showToast("ทำซ้ำ: " + label, "info", 1800);
    }

    function bindGlobalEvents() {
        // Pages Sidebar "+" Insert Divider Popover & Thumbnail Quick Actions (Rotate / Duplicate / Delete)
        const closeAllInsertPopovers = () => {
            document.querySelectorAll(".pages-insert-popover").forEach((p) => p.remove());
            document.querySelectorAll(".pages-insert-divider.is-open").forEach((d) => d.classList.remove("is-open"));
        };

        const ensureSidebarInsertInput = () => {
            if (sidebarInsertInput) return sidebarInsertInput;
            const inp = document.createElement("input");
            inp.type = "file";
            inp.multiple = true;
            inp.accept = "application/pdf,.pdf,image/png,image/jpeg,image/webp";
            inp.className = "sr-only";
            inp.addEventListener("change", async (e) => {
                const files = Array.from(e.target.files || []);
                inp.value = "";
                const idx = pendingSidebarInsertIdx;
                pendingSidebarInsertIdx = null;
                if (files.length) {
                    await appendFilesToDocument(files, "แทรกหน้าระหว่างเอกสาร", idx);
                }
            });
            document.body.appendChild(inp);
            sidebarInsertInput = inp;
            return inp;
        };

        document.addEventListener("click", (e) => {
            const insertChoice = e.target.closest("[data-insert-kind]");
            if (insertChoice) {
                e.stopPropagation();
                const kind = insertChoice.getAttribute("data-insert-kind");
                const atIdx = Number(insertChoice.getAttribute("data-insert-at"));
                closeAllInsertPopovers();
                if (kind === "blank") {
                    store.insertBlankPage(atIdx, `แทรกหน้าเปล่า A4 ตำแหน่งที่ ${atIdx + 1}`);
                    showToast(`แทรกหน้าเปล่า A4 ที่ตำแหน่งหน้า ${atIdx + 1} แล้ว`, "success", 2000);
                } else if (kind === "file") {
                    pendingSidebarInsertIdx = atIdx;
                    ensureSidebarInsertInput().click();
                }
                return;
            }

            const insertBtn = e.target.closest("[data-insert-trigger]");
            if (insertBtn) {
                e.stopPropagation();
                const divider = insertBtn.closest(".pages-insert-divider");
                const alreadyOpen = divider && divider.classList.contains("is-open");
                closeAllInsertPopovers();
                if (!alreadyOpen && divider) {
                    const atIdx = Number(insertBtn.getAttribute("data-insert-trigger"));
                    divider.classList.add("is-open");
                    const pop = document.createElement("div");
                    pop.className = "pages-insert-popover";
                    pop.innerHTML = `
                        <button type="button" data-insert-kind="blank" data-insert-at="${atIdx}">
                            <i class="fa-regular fa-file"></i><span>แทรกหน้าเปล่า A4</span>
                        </button>
                        <button type="button" data-insert-kind="file" data-insert-at="${atIdx}">
                            <i class="fa-solid fa-file-circle-plus"></i><span>แทรก PDF / รูปภาพ</span>
                        </button>
                    `;
                    divider.appendChild(pop);
                }
                return;
            }

            if (!e.target.closest(".pages-insert-popover")) {
                closeAllInsertPopovers();
            }

            const thumbAct = e.target.closest("[data-thumb-act]");
            if (thumbAct) {
                e.stopPropagation();
                const act = thumbAct.getAttribute("data-thumb-act");
                const idx = Number(thumbAct.getAttribute("data-idx"));
                if (act === "rot") {
                    store.mutatePages((pages) => {
                        const pg = pages[idx];
                        if (!pg) return null;
                        pg.rotation = pdfLib.normalizeAngle((pg.rotation || 0) + 90);
                        if (pg.crop) pg.crop = pdfLib.transformNormalizedRect(pg.crop, 90);
                        return pages;
                    }, `หมุนหน้า ${idx + 1} (+90°)`);
                } else if (act === "dup") {
                    store.mutatePages((pages) => {
                        const pg = pages[idx];
                        if (!pg) return null;
                        pages.splice(idx + 1, 0, { ...pg, uid: store.nextPageUid() });
                        return pages;
                    }, `ทำซ้ำหน้า ${idx + 1}`);
                } else if (act === "del") {
                    if (store.get().document.pageCount <= 1) {
                        showToast("ต้องเหลืออย่างน้อย 1 หน้าในเอกสาร", "warning");
                        return;
                    }
                    store.mutatePages((pages) => {
                        pages.splice(idx, 1);
                        return pages;
                    }, `ลบหน้า ${idx + 1}`);
                }
                return;
            }

            const toolBtn = e.target.closest("[data-tool-id]");
            if (toolBtn) {
                const id = toolBtn.getAttribute("data-tool-id");
                const cur = store.get();
                const isNarrow = global.innerWidth <= 960;
                const fromBottomDock = Boolean(toolBtn.closest(".tool-rail"));

                if (isNarrow && fromBottomDock) {
                    if (cur.activeTool === id) {
                        const nextOpen = !cur.ui.inspectorOpen;
                        store.setUi({ inspectorOpen: nextOpen, pagesSidebarOpen: false });
                    } else {
                        store.setActiveTool(id);
                        store.setUi({ inspectorOpen: true, pagesSidebarOpen: false });
                    }
                } else {
                    store.setActiveTool(id);
                    if (isNarrow) {
                        store.setUi({ inspectorOpen: true, pagesSidebarOpen: false });
                    }
                }
                if (store.get().ui.switcherModalOpen) store.setUi({ switcherModalOpen: false });
                return;
            }

            const thumbItem = e.target.closest("[data-thumb-page]");
            if (thumbItem) {
                scrollToPage(Number(thumbItem.dataset.thumbPage));
                return;
            }

            const expBtn = e.target.closest("[data-expand-page]");
            if (expBtn) {
                e.stopPropagation();
                openExpandModal(Number(expBtn.getAttribute("data-expand-page")));
            }
        });

        const openPicker = () => {
            if (!els.pdfFileInput) return;
            els.pdfFileInput.value = "";
            els.pdfFileInput.click();
        };

        if (els.pdfFileInput) els.pdfFileInput.addEventListener("change", (e) => handleSelectedFiles(e.target.files, true));
        if (els.btnOpenFile) els.btnOpenFile.addEventListener("click", openPicker);
        if (els.docStatusChip) els.docStatusChip.addEventListener("click", openPicker);
        if (els.btnDropzoneOpen) els.btnDropzoneOpen.addEventListener("click", openPicker);
        if (els.btnDropzoneDemo) els.btnDropzoneDemo.addEventListener("click", openDemoDocument);
        if (els.btnDropzoneBlank) els.btnDropzoneBlank.addEventListener("click", openBlankA4Document);

        if (els.btnCloseDocSubbar) {
            els.btnCloseDocSubbar.addEventListener("click", () => {
                const doc = store.get().document;
                if (doc.modified && !global.confirm("เอกสารมีการแก้ไขที่ยังไม่ได้ดาวน์โหลด ต้องการปิดเอกสารนี้หรือไม่?")) {
                    return;
                }
                store.clearDocument();
                showToast("ปิดเอกสารและกลับสู่หน้า Workspace เปล่าแล้ว", "info");
            });
        }

        if (els.btnUndo) els.btnUndo.addEventListener("click", runUndo);
        if (els.btnRedo) els.btnRedo.addEventListener("click", runRedo);

        if (els.btnTogglePages) {
            els.btnTogglePages.addEventListener("click", () => {
                if (global.innerWidth <= 960) {
                    const nextOpen = !store.get().ui.pagesSidebarOpen;
                    store.setUi({ pagesSidebarOpen: nextOpen, inspectorOpen: false });
                } else {
                    store.togglePagesSidebar();
                }
            });
        }
        if (els.btnClosePagesSidebar) els.btnClosePagesSidebar.addEventListener("click", () => store.setUi({ pagesSidebarOpen: false }));
        if (els.btnToggleInspector) els.btnToggleInspector.addEventListener("click", () => store.toggleInspector());
        if (els.btnCloseInspector) els.btnCloseInspector.addEventListener("click", () => store.setUi({ inspectorOpen: false }));
        if (els.mobileInspectorPill) {
            els.mobileInspectorPill.addEventListener("click", () => {
                store.setUi({ inspectorOpen: true, pagesSidebarOpen: false });
            });
        }
        if (els.inspectorSheetGrab) {
            els.inspectorSheetGrab.addEventListener("click", () => {
                store.setUi({ inspectorOpen: false });
            });
        }
        if (els.btnMobileMore && els.mobileMoreMenu) {
            els.btnMobileMore.addEventListener("click", (e) => {
                e.stopPropagation();
                els.mobileMoreMenu.classList.toggle("hidden");
            });
            els.mobileMoreMenu.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-mob-act]");
                if (!btn) return;
                els.mobileMoreMenu.classList.add("hidden");
                const act = btn.getAttribute("data-mob-act");
                if (act === "open") openPicker();
                else if (act === "redo") runRedo();
                else if (act === "expand") openExpandModal();
                else if (act === "print") triggerDirectPrint();
                else if (act === "theme") store.toggleTheme();
                else if (act === "switcher") store.setUi({ switcherModalOpen: true });
            });
            document.addEventListener("click", (e) => {
                if (!els.mobileMoreMenu.classList.contains("hidden") && !e.target.closest(".mobile-more-wrap")) {
                    els.mobileMoreMenu.classList.add("hidden");
                }
            });
        }
        if (els.mobileBackdrop) {
            els.mobileBackdrop.addEventListener("click", () => store.setUi({ pagesSidebarOpen: false, inspectorOpen: false }));
        }

        if (els.btnThemeToggle) els.btnThemeToggle.addEventListener("click", () => store.toggleTheme());

        if (els.btnOpenSwitcher) {
            els.btnOpenSwitcher.addEventListener("click", () => store.setUi({ switcherModalOpen: !store.get().ui.switcherModalOpen }));
        }
        if (els.btnCloseSwitcher) els.btnCloseSwitcher.addEventListener("click", () => store.setUi({ switcherModalOpen: false }));
        if (els.switcherModal) {
            els.switcherModal.addEventListener("click", (e) => {
                if (e.target === els.switcherModal) store.setUi({ switcherModalOpen: false });
            });
        }

        if (els.btnPrintDoc) els.btnPrintDoc.addEventListener("click", triggerDirectPrint);
        if (els.btnExportDoc) els.btnExportDoc.addEventListener("click", downloadUnifiedDocument);

        if (els.inspectorPrimaryBtn) {
            els.inspectorPrimaryBtn.addEventListener("click", async () => {
                if (global.innerWidth <= 960) {
                    store.setUi({ inspectorOpen: false });
                }
                const tool = registry.get(store.get().activeTool);
                if (tool && typeof tool.runPrimaryAction === "function") {
                    await tool.runPrimaryAction(getAppContext());
                } else {
                    showToast(`${tool.title}: พร้อมรันลอจิกประมวลผลในรอบถัดไป`, "info", 3200);
                }
            });
        }

        if (els.btnPrevPage) els.btnPrevPage.addEventListener("click", () => scrollToPage(store.get().document.activePage - 1));
        if (els.btnNextPage) els.btnNextPage.addEventListener("click", () => scrollToPage(store.get().document.activePage + 1));
        if (els.capsulePageInput) els.capsulePageInput.addEventListener("change", (e) => scrollToPage(Number(e.target.value)));
        if (els.btnZoomOut) els.btnZoomOut.addEventListener("click", () => store.setZoom(store.get().document.zoom - 0.15, "manual"));
        if (els.btnZoomIn) els.btnZoomIn.addEventListener("click", () => store.setZoom(store.get().document.zoom + 0.15, "manual"));
        if (els.btnZoomReset) els.btnZoomReset.addEventListener("click", () => store.setZoom(1.0, "manual"));
        if (els.btnZoomFit) els.btnZoomFit.addEventListener("click", () => store.setZoom(computeFitWidthZoom(), "fit"));

        global.addEventListener("resize", () => {
            syncUiPanels(store.get());
            scheduleResponsiveFitZoom(false, 180);
        });

        global.addEventListener("keydown", (e) => {
            const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
            const isTyping = tag === "input" || tag === "textarea" || tag === "select";

            if (e.key === "Escape") {
                const ui = store.get().ui;
                if (ui.sigModalOpen) {
                    const ed = registry.get("edit");
                    if (ed && typeof ed.closeSignatureModal === "function") ed.closeSignatureModal();
                    return;
                }
                if (ui.scanModalOpen) {
                    const conv = registry.get("convert");
                    if (conv && typeof conv.closeScanModal === "function") conv.closeScanModal();
                    return;
                }
                if (ui.expandModalOpen) {
                    closeExpandModal();
                    return;
                }
                if (ui.resultModalOpen) {
                    closeResultModal();
                    return;
                }
                if (ui.switcherModalOpen) {
                    store.setUi({ switcherModalOpen: false });
                    return;
                }
                const activeTool = registry.get(store.get().activeTool);
                if (activeTool && typeof activeTool.onKeyDown === "function") {
                    if (activeTool.onKeyDown(e, getAppContext())) return;
                }
                if (global.innerWidth <= 960 && (ui.pagesSidebarOpen || ui.inspectorOpen)) {
                    store.setUi({ pagesSidebarOpen: false, inspectorOpen: false });
                }
                return;
            }

            if (!isTyping && store.get().ui.expandModalOpen) {
                if (e.key === "ArrowLeft") { e.preventDefault(); stepExpandPage(-1); return; }
                if (e.key === "ArrowRight") { e.preventDefault(); stepExpandPage(1); return; }
                if (e.key === "+" || e.key === "=") {
                    e.preventDefault();
                    expandState.zoom = Math.min(3.0, expandState.zoom + 0.2);
                    renderExpandView(false);
                    return;
                }
                if (e.key === "-") {
                    e.preventDefault();
                    expandState.zoom = Math.max(0.4, expandState.zoom - 0.2);
                    renderExpandView(false);
                    return;
                }
                return;
            }

            if (!isTyping && e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey && !e.altKey && store.get().document.isLoaded) {
                e.preventDefault();
                openExpandModal();
                return;
            }

            if (!isTyping) {
                const activeTool = registry.get(store.get().activeTool);
                if (activeTool && typeof activeTool.onKeyDown === "function") {
                    if (activeTool.onKeyDown(e, getAppContext())) return;
                }
            }

            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "k") {
                e.preventDefault();
                store.setUi({ switcherModalOpen: !store.get().ui.switcherModalOpen });
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") {
                e.preventDefault();
                openPicker();
                return;
            }

            if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-6]$/.test(e.key)) {
                e.preventDefault();
                const toolId = registry.ORDER[Number(e.key) - 1];
                if (toolId) store.setActiveTool(toolId);
                return;
            }

            if (isTyping) return;

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
                e.preventDefault();
                if (e.shiftKey) runRedo();
                else runUndo();
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
                e.preventDefault();
                runRedo();
                return;
            }

            if (e.code === "Space" && store.get().document.isLoaded) {
                isSpaceHeld = true;
                if (els.stageViewport) els.stageViewport.classList.add("is-pan-ready");
            } else if (e.key === "ArrowLeft" && store.get().document.isLoaded) {
                scrollToPage(store.get().document.activePage - 1);
            } else if (e.key === "ArrowRight" && store.get().document.isLoaded) {
                scrollToPage(store.get().document.activePage + 1);
            }
        });

        global.addEventListener("keyup", (e) => {
            if (e.code === "Space") {
                isSpaceHeld = false;
                if (els.stageViewport) els.stageViewport.classList.remove("is-pan-ready");
            }
        });
    }

    /* ----------------------------------------------------------------------
       STATE SUBSCRIPTION & BOOTSTRAP
       ---------------------------------------------------------------------- */
    function init() {
        cacheElements();
        renderStaticToolNavigation();
        bindInspectorDelegation();
        bindResultModalEvents();
        bindExpandModalEvents();
        bindStageInteractions();
        bindDragAndDrop();
        bindGlobalEvents();

        store.subscribe((state, changed) => {
            if (changed.includes("theme")) syncThemeUI(state);
            if (changed.includes("ui")) syncUiPanels(state);
            if (changed.includes("loading")) syncLoadingUI(state);
            if (changed.includes("document")) {
                syncHeaderAndDocStatus(state);
                rebuildDocumentStage();
                syncActiveToolUI(state);
            }
            if (changed.includes("pageOverlays")) {
                syncHeaderAndDocStatus(state);
                const t = registry.get(state.activeTool);
                if (t && typeof t.onOverlaysUpdated === "function") {
                    t.onOverlaysUpdated(getAppContext());
                }
                // Refresh ALL visible sidebar thumbnails in realtime (supports all-pages watermark/pageNums/undo!)
                scheduleThumbnailRefresh(null, 0);
            }
            if (changed.includes("activeTool")) {
                syncActiveToolUI(state);
                renderActiveStage();
            } else if (changed.includes("toolOptions")) {
                syncActiveToolUI(state);
            }
            if (changed.includes("toolStage")) {
                renderActiveStage();
                syncActiveToolUI(state);
            }
            if (changed.includes("activePage")) {
                syncZoomAndPageCapsule(state);
                const t = registry.get(state.activeTool);
                if (t && typeof t.onActivePageChanged === "function") {
                    t.onActivePageChanged(state.document.activePage, getAppContext());
                }
            }
            if (changed.includes("zoom")) {
                syncZoomAndPageCapsule(state);
                applyZoomToStageSheets(state.document.zoom);
            }
            if (changed.includes("history")) {
                syncHistoryButtons(state);
            }
        });

        // Support deep-link query param: HomePDF.html?tool=merge|split|crop|compress|convert|edit
        try {
            const urlTool = new URLSearchParams(global.location.search).get("tool");
            if (urlTool && registry.ORDER.includes(urlTool)) {
                store.setActiveTool(urlTool);
            }
        } catch (_) {}

        const initial = store.get();
        syncThemeUI(initial);
        syncUiPanels(initial);
        syncLoadingUI(initial);
        syncHeaderAndDocStatus(initial);
        syncActiveToolUI(initial);
        rebuildDocumentStage();

        pdfLib.ensureCoreReady().catch(() => {});
    }

    NS.app = {
        init,
        showToast,
        openDemoDocument,
        openBlankA4Document
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(window);
