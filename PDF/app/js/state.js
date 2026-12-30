/* ==========================================================================
   APP/JS/STATE.JS — Unified Live Document Model & Reactive Central Store
   ONE shared document (sources + ordered live pages + per-page transforms)
   powers ALL 6 tools seamlessly. Editing/merging/reordering/rotating/trimming
   in any tool immediately carries over when switching to any other tool!
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    const CoreTheme = global.CleverCore && global.CleverCore.theme ? global.CleverCore.theme : null;
    const THEME_STORAGE_KEY = CoreTheme ? CoreTheme.STORAGE_KEY : "clevertensai_theme";
    const MAX_HISTORY = 50;
    const A4_W = 595.28;
    const A4_H = 841.89;

    const SOURCE_PALETTE = [
        "#6366F1", "#E11D48", "#059669", "#D97706",
        "#0284C7", "#9333EA", "#0D9488", "#EA580C"
    ];

    let sourceSeq = 0;
    let pageSeq = 0;

    function nextSourceId() {
        sourceSeq += 1;
        return "src_" + sourceSeq;
    }

    function nextPageUid() {
        pageSeq += 1;
        return "pg_" + pageSeq;
    }

    function detectInitialTheme() {
        if (CoreTheme) return CoreTheme.get();
        try {
            const saved = localStorage.getItem(THEME_STORAGE_KEY);
            if (saved === "dark" || saved === "light") return saved;
        } catch (_) {}
        return document.documentElement.classList.contains("dark") ? "dark" : "light";
    }

    function createEmptyDocument() {
        return {
            isLoaded: false,
            fileName: "",
            fileSize: 0,
            pageCount: 0,
            sources: {},         // sourceId -> { id, kind: 'pdf'|'image', name, color, bytes, pdfjsDoc?, pageCount, pageSizes?, imgKind?, dataUrl?, width?, height?, isEncrypted? }
            pages: [],           // Ordered unified PageItems shared by ALL tools
            isEncrypted: false,
            modified: false,
            activePage: 1,
            zoom: 1.0,
            zoomMode: "fit",
            loadedAt: 0
        };
    }

    function createDefaultToolOptions() {
        return {
            edit: {
                subTool: "select",
                fontFamily: "Prompt",
                fontSearch: "",
                fontCategory: "all",
                fontSize: 20,
                fontWeight: "400",
                italic: false,
                letterSpacing: 0,
                align: "left",
                textColor: "#1E293B",
                hasBg: false,
                bgColor: "#FFFFFF",
                pageNumFormat: "th_slash", // th_slash | slash | dash | num
                pageNumPos: "br",          // br | bc | bl | tr
                drawStyle: "solid",
                drawColor: "#E11D48",
                drawSize: 3,
                drawOpacity: 100,
                eraserMode: "partial",
                eraserSize: 24,
                watermarkText: "CONFIDENTIAL",
                watermarkFont: "Prompt",
                watermarkSize: 48,
                watermarkColor: "#64748B",
                watermarkScope: "all",
                watermarkPos: "center",    // center | tl | tr | bl | br | tiled
                watermarkAngle: -35,
                watermarkOpacity: 25,
                watermarkUnlocked: false,
                exportImgFormat: "png"     // png | jpg | webp | bmp
            },
            merge: {
                viewMode: "grid",       // grid | list
                gridSize: "md",         // sm | md | lg
                outputName: "Merged_Document",
                addPageNumbers: false,
                pageNumberPos: "bottom-right",
                normalizeA4: false
            },
            split: {
                mode: "select",         // select | cutPoints | everyN | all
                gridSize: "md",         // sm | md | lg
                customRange: "",
                customOutput: "single", // single | zip
                everyN: 2,
                outputName: "Split_Document",
                selectedPages: [],
                cutPoints: []
            },
            crop: {
                mode: "crop",
                scope: "current",
                customRange: "",
                unit: "mm",
                aspectRatio: "free",
                margins: { top: 0, right: 0, bottom: 0, left: 0 },
                exportFormat: "pdf"
            },
            compress: {
                preset: "recommended",
                targetSize: "",
                targetUnit: "MB",
                dpi: 135,
                jpegQuality: 75,
                useCas: true,
                useSharpness: true,
                useGrayscale: false,
                useSizeGuard: true
            },
            convert: {
                preset: "general_a4",   // general_a4 | fit_image | id_card
                outputMode: "merge",    // merge | zip
                outputName: "Converted_Document",
                pageSize: "a4",         // a4 | letter | fit | id_card_pair
                orientation: "auto",    // auto | portrait | landscape
                margin: 28,             // 0 | 28 | 56
                dpi: 220,               // 150 | 220 | 300
                compression: "jpeg90",  // jpeg90 | jpeg75 | png
                imageFit: "contain",    // contain | cover
                addPageNumbers: false,
                showFileHeader: false,
                watermarkEnabled: false,
                watermarkLine1: "สำเนาถูกต้อง",
                watermarkPurpose: "",
                watermarkColor: "#1D4ED8",
                watermarkOpacity: 65,
                watermarkAngle: -18,
                watermarkCrossLines: true
            }
        };
    }

    const isNarrowViewport = () => global.innerWidth <= 960;

    const state = {
        activeTool: "edit",
        theme: detectInitialTheme(),
        ui: {
            pagesSidebarOpen: !isNarrowViewport(),
            inspectorOpen: !isNarrowViewport(),
            switcherModalOpen: false,
            resultModalOpen: false,
            expandModalOpen: false,
            scanModalOpen: false,
            sigModalOpen: false,
            isLoading: false,
            loadingMessage: ""
        },
        document: createEmptyDocument(),
        history: {
            undoStack: [],
            redoStack: []
        },
        toolOptions: createDefaultToolOptions()
    };

    const listeners = new Set();

    function notify(changed) {
        const keys = Array.isArray(changed) ? changed : [changed];
        listeners.forEach((fn) => {
            try {
                fn(state, keys);
            } catch (err) {
                console.error("[PDFStudio.state] Listener error:", err);
            }
        });
    }

    function subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
    }

    /* ----------------------------------------------------------------------
       UNIFIED SNAPSHOT & GLOBAL UNDO / REDO
       ---------------------------------------------------------------------- */
    function clonePageItem(pg) {
        return {
            ...pg,
            crop: pg.crop ? { ...pg.crop } : null,
            annotations: pg.annotations ? pg.annotations.map((a) => ({ ...a })) : [],
            inkStrokes: pg.inkStrokes
                ? pg.inkStrokes.map((s) => ({
                    ...s,
                    points: (s.points || []).map((pt) => ({ ...pt }))
                }))
                : []
        };
    }

    function createSnapshot(label) {
        return {
            label: label || "แก้ไขเอกสาร",
            pages: state.document.pages.map(clonePageItem),
            splitSelected: (state.toolOptions.split.selectedPages || []).slice(),
            splitCuts: (state.toolOptions.split.cutPoints || []).slice()
        };
    }

    function pushHistory(label) {
        state.history.undoStack.push(createSnapshot(label));
        if (state.history.undoStack.length > MAX_HISTORY) {
            state.history.undoStack.shift();
        }
        state.history.redoStack = [];
    }

    function recalcDocumentSummary() {
        const doc = state.document;
        doc.pageCount = doc.pages.length;
        doc.isLoaded = doc.pages.length > 0;

        // Calculate combined source size of currently referenced sources
        const usedIds = new Set(doc.pages.map((p) => p.sourceId).filter(Boolean));
        let totalBytes = 0;
        let anyEncrypted = false;
        usedIds.forEach((id) => {
            const src = doc.sources[id];
            if (src) {
                totalBytes += src.bytes ? src.bytes.byteLength : 0;
                if (src.isEncrypted) anyEncrypted = true;
            }
        });
        doc.fileSize = totalBytes;
        doc.isEncrypted = anyEncrypted;

        if (doc.pageCount === 0) {
            doc.activePage = 1;
        } else {
            doc.activePage = Math.max(1, Math.min(doc.pageCount, doc.activePage));
        }

        // Clamp split selections/cuts to valid page bounds
        const cleanSel = (state.toolOptions.split.selectedPages || []).filter((p) => p >= 1 && p <= doc.pageCount);
        const cleanCuts = (state.toolOptions.split.cutPoints || []).filter((c) => c >= 1 && c < doc.pageCount);
        state.toolOptions.split.selectedPages = cleanSel;
        state.toolOptions.split.cutPoints = cleanCuts;
        if (NS.libs && NS.libs.pdf) {
            state.toolOptions.split.customRange = NS.libs.pdf.formatPageRange(cleanSel);
        }
    }

    function applySnapshot(snap) {
        const prevSig = state.document.pages.map((p) => `${p.uid}:${p.rotation}:${p.crop ? p.crop.x + "," + p.crop.y + "," + p.crop.w + "," + p.crop.h : ""}`).join("|");
        state.document.pages = snap.pages.map(clonePageItem);
        const nextSig = state.document.pages.map((p) => `${p.uid}:${p.rotation}:${p.crop ? p.crop.x + "," + p.crop.y + "," + p.crop.w + "," + p.crop.h : ""}`).join("|");
        state.document.modified = true;
        state.toolOptions.split.selectedPages = (snap.splitSelected || []).slice();
        state.toolOptions.split.cutPoints = (snap.splitCuts || []).slice();
        recalcDocumentSummary();

        if (prevSig === nextSig && state.activeTool === "edit") {
            notify(["pageOverlays", "history"]);
        } else {
            notify(["document", "history", "toolOptions"]);
        }
    }

    function undo() {
        if (!state.history.undoStack.length) return null;
        const prev = state.history.undoStack.pop();
        state.history.redoStack.push(createSnapshot(prev.label));
        applySnapshot(prev);
        return prev.label;
    }

    function redo() {
        if (!state.history.redoStack.length) return null;
        const next = state.history.redoStack.pop();
        state.history.undoStack.push(createSnapshot(next.label));
        applySnapshot(next);
        return next.label;
    }

    /* ----------------------------------------------------------------------
       DOCUMENT LIFECYCLE & LIVE MUTATIONS (SHARED ACROSS ALL TOOLS)
       ---------------------------------------------------------------------- */
    function destroyAllDocumentSources() {
        const pdfLib = NS.libs && NS.libs.pdf;
        Object.values(state.document.sources || {}).forEach((src) => {
            if (src && src.pdfjsDoc && pdfLib) {
                pdfLib.destroyPdfDoc(src.pdfjsDoc);
            }
        });
    }

    function createSourceAndPages(entry) {
        const srcId = nextSourceId();
        const color = SOURCE_PALETTE[(sourceSeq - 1) % SOURCE_PALETTE.length];

        if (entry.kind === "image") {
            const source = {
                id: srcId,
                kind: "image",
                name: entry.name || "Image",
                color,
                bytes: entry.bytes,
                imgKind: entry.imgKind || "png",
                dataUrl: entry.dataUrl,
                width: entry.width || A4_W,
                height: entry.height || A4_H,
                pageCount: 1,
                isEncrypted: false
            };
            const pages = [{
                uid: nextPageUid(),
                kind: "image",
                sourceId: srcId,
                sourcePageIndex: 1,
                width: source.width,
                height: source.height,
                rotation: 0,
                crop: null,
                annotations: [],
                inkStrokes: []
            }];
            return { source, pages };
        }

        // PDF source
        const source = {
            id: srcId,
            kind: "pdf",
            name: entry.fileName || entry.name || "Document.pdf",
            color,
            bytes: entry.bytes,
            pdfjsDoc: entry.pdfjsDoc,
            pageCount: entry.pageCount || 0,
            pageSizes: (entry.pageSizes || []).map((s) => ({ ...s })),
            isEncrypted: Boolean(entry.isEncrypted)
        };
        const pages = [];
        for (let p = 1; p <= source.pageCount; p++) {
            const sz = source.pageSizes[p - 1] || { width: A4_W, height: A4_H };
            pages.push({
                uid: nextPageUid(),
                kind: "pdf",
                sourceId: srcId,
                sourcePageIndex: p,
                width: sz.width,
                height: sz.height,
                rotation: 0,
                crop: null,
                annotations: [],
                inkStrokes: []
            });
        }
        return { source, pages };
    }

    /**
     * Replaces the entire active document with one newly opened PDF (or image).
     */
    function setDocument(payload) {
        destroyAllDocumentSources();

        const { source, pages } = createSourceAndPages({
            kind: payload.kind || "pdf",
            ...payload
        });

        const fileName = source.name;
        const baseName = fileName.replace(/\.(pdf|png|jpe?g|webp)$/i, "");

        state.document = {
            isLoaded: pages.length > 0,
            fileName,
            fileSize: source.bytes ? source.bytes.byteLength : 0,
            pageCount: pages.length,
            sources: { [source.id]: source },
            pages,
            isEncrypted: Boolean(source.isEncrypted),
            modified: false,
            activePage: 1,
            zoom: 1.0,
            zoomMode: "fit",
            loadedAt: Date.now()
        };

        state.toolOptions.merge.outputName = baseName + "_Merged";
        state.toolOptions.split.outputName = baseName + "_Split";
        state.toolOptions.split.selectedPages = [];
        state.toolOptions.split.cutPoints = [];
        state.toolOptions.split.customRange = "";

        state.history.undoStack = [];
        state.history.redoStack = [];

        if (!isNarrowViewport() && state.document.pageCount > 1) {
            state.ui.pagesSidebarOpen = true;
        }

        notify(["document", "history", "ui", "toolOptions"]);
    }

    /**
     * Appends (or inserts at optional insertIndex) one or more opened PDF/image entries
     * directly into the live shared document. Immediately visible to ALL tools!
     */
    function appendSources(entries, label, insertIndex) {
        if (!entries || !entries.length) return 0;

        const wasEmpty = !state.document.isLoaded;
        if (!wasEmpty) {
            pushHistory(label || "เพิ่มไฟล์เข้าเอกสาร");
        }

        const newPages = [];
        entries.forEach((entry) => {
            const { source, pages } = createSourceAndPages(entry);
            state.document.sources[source.id] = source;
            newPages.push(...pages);
        });

        if (typeof insertIndex === "number" && insertIndex >= 0 && insertIndex <= state.document.pages.length) {
            state.document.pages.splice(insertIndex, 0, ...newPages);
        } else {
            state.document.pages.push(...newPages);
        }
        const addedPages = newPages.length;

        if (wasEmpty && entries.length > 0) {
            const firstName = entries[0].fileName || entries[0].name || "Document.pdf";
            const base = firstName.replace(/\.(pdf|png|jpe?g|webp)$/i, "");
            state.document.fileName = /\.pdf$/i.test(firstName) ? firstName : (base + ".pdf");
            state.document.loadedAt = Date.now();
            state.document.zoomMode = "fit";
            state.toolOptions.merge.outputName = base + "_Merged";
            state.toolOptions.split.outputName = base + "_Split";
            if (!isNarrowViewport() && state.document.pages.length > 1) {
                state.ui.pagesSidebarOpen = true;
            }
        } else {
            state.document.modified = true;
        }

        recalcDocumentSummary();
        notify(["document", "history", "ui", "toolOptions"]);
        return addedPages;
    }

    /**
     * Inserts a blank A4 page directly into the shared document at optional index.
     */
    function insertBlankPage(index, label) {
        const wasEmpty = !state.document.isLoaded;
        if (!wasEmpty) pushHistory(label || "แทรกหน้าเปล่า A4");

        const blank = {
            uid: nextPageUid(),
            kind: "blank",
            sourceId: null,
            sourcePageIndex: 0,
            width: A4_W,
            height: A4_H,
            rotation: 0,
            crop: null,
            annotations: [],
            inkStrokes: []
        };

        if (typeof index === "number" && index >= 0 && index <= state.document.pages.length) {
            state.document.pages.splice(index, 0, blank);
        } else {
            state.document.pages.push(blank);
        }

        if (wasEmpty) {
            state.document.fileName = "Blank_A4_Document.pdf";
            state.document.loadedAt = Date.now();
            state.document.zoomMode = "fit";
        }
        state.document.modified = true;
        recalcDocumentSummary();
        notify(["document", "history", "toolOptions"]);
    }

    /**
     * Mutates state.document.pages with automatic Undo snapshot.
     * Pass { overlayOnly: true } when changing only annotations/inkStrokes for zero-flash 60fps Edit updates!
     */
    function mutatePages(mutatorFn, label, options) {
        pushHistory(label || "แก้ไขหน้าเอกสาร");
        const nextPages = mutatorFn(state.document.pages.map(clonePageItem), state.document.sources);
        if (!Array.isArray(nextPages)) {
            state.history.undoStack.pop();
            return false;
        }
        state.document.pages = nextPages;
        state.document.modified = true;
        recalcDocumentSummary();
        if (options && options.overlayOnly) {
            notify(["pageOverlays", "history"]);
        } else {
            notify(["document", "history", "toolOptions"]);
        }
        return true;
    }

    /**
     * Mutates split selection/cut-points with unified Undo support (without rebuilding main doc canvases).
     */
    function mutateSplitMarks(mutatorFn, label) {
        pushHistory(label || "ปรับการเลือกหน้า");
        mutatorFn(state.toolOptions.split);
        recalcDocumentSummary();
        notify(["toolOptions", "toolStage", "history"]);
    }

    function clearDocument() {
        destroyAllDocumentSources();
        state.document = createEmptyDocument();
        state.history.undoStack = [];
        state.history.redoStack = [];
        state.toolOptions.split.selectedPages = [];
        state.toolOptions.split.cutPoints = [];
        state.toolOptions.split.customRange = "";
        notify(["document", "history", "toolOptions"]);
    }

    /* ----------------------------------------------------------------------
       THEME, TOOL, VIEWPORT & UI SETTERS
       ---------------------------------------------------------------------- */
    function setTheme(nextTheme) {
        const theme = nextTheme === "dark" ? "dark" : "light";
        state.theme = theme;
        if (CoreTheme) {
            if (CoreTheme.get() !== theme) CoreTheme.set(theme);
        } else {
            document.documentElement.classList.toggle("dark", theme === "dark");
            try { localStorage.setItem(THEME_STORAGE_KEY, theme); } catch (_) {}
        }
        notify("theme");
    }

    if (CoreTheme && CoreTheme.subscribe) {
        CoreTheme.subscribe(({ theme }) => {
            if (state.theme !== theme) {
                state.theme = theme;
                notify("theme");
            }
        });
    }

    function toggleTheme() {
        setTheme(state.theme === "dark" ? "light" : "dark");
    }

    function setActiveTool(toolId) {
        if (!state.toolOptions[toolId]) return;
        const changed = state.activeTool !== toolId;
        state.activeTool = toolId;
        if (isNarrowViewport() && changed) {
            state.ui.inspectorOpen = true;
            state.ui.pagesSidebarOpen = false;
        }
        notify(["activeTool", "ui"]);
    }

    function setToolOption(toolId, key, value, options) {
        if (!state.toolOptions[toolId]) return;
        state.toolOptions[toolId][key] = value;
        if (options && options.silent) return;
        notify(["toolOptions", "toolOptions:" + toolId]);
    }

    function setActivePage(pageNum) {
        if (!state.document.isLoaded) return;
        const clamped = Math.max(1, Math.min(state.document.pageCount, Math.floor(Number(pageNum) || 1)));
        if (clamped === state.document.activePage) return;
        state.document.activePage = clamped;
        notify("activePage");
    }

    function setZoom(zoom, mode) {
        const clamped = Math.max(0.25, Math.min(2.5, Math.round(zoom * 100) / 100));
        state.document.zoom = clamped;
        if (mode) state.document.zoomMode = mode;
        notify("zoom");
    }

    function setUi(partial) {
        Object.assign(state.ui, partial);
        notify("ui");
    }

    function togglePagesSidebar() {
        const next = !state.ui.pagesSidebarOpen;
        state.ui.pagesSidebarOpen = next;
        if (isNarrowViewport() && next) state.ui.inspectorOpen = false;
        notify("ui");
    }

    function toggleInspector() {
        const next = !state.ui.inspectorOpen;
        state.ui.inspectorOpen = next;
        if (isNarrowViewport() && next) state.ui.pagesSidebarOpen = false;
        notify("ui");
    }

    function setLoading(isLoading, message) {
        state.ui.isLoading = Boolean(isLoading);
        state.ui.loadingMessage = message || "";
        notify("loading");
    }

    function notifyToolStage() {
        notify("toolStage");
    }

    NS.store = {
        THEME_STORAGE_KEY,
        nextPageUid,
        get: () => state,
        subscribe,
        setTheme,
        toggleTheme,
        setActiveTool,
        setToolOption,
        setDocument,
        appendSources,
        insertBlankPage,
        mutatePages,
        mutateSplitMarks,
        clearDocument,
        undo,
        redo,
        setActivePage,
        setZoom,
        setUi,
        togglePagesSidebar,
        toggleInspector,
        setLoading,
        notifyToolStage
    };
})(window);
