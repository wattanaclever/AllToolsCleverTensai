(function () {
    'use strict';

    // =================================================================
    // 2. FULL-RESOLUTION OFFSCREEN CANVASES & DUAL-MODE AI CACHE
    // =================================================================
    const originalCanvas = document.createElement('canvas');
    const originalCtx = originalCanvas.getContext('2d', {willReadFrequently: true});

    const processedColorCanvas = document.createElement('canvas');
    const processedColorCtx = processedColorCanvas.getContext('2d', {willReadFrequently: true});

    const maskCanvas = document.createElement('canvas');
    const maskCtx = maskCanvas.getContext('2d', {willReadFrequently: true});

    const selectionMaskCanvas = document.createElement('canvas');
    const selectionMaskCtx = selectionMaskCanvas.getContext('2d', {willReadFrequently: true});

    const workCanvas = document.createElement('canvas');
    const workCtx = workCanvas.getContext('2d');

    const outlineBufferCanvas = document.createElement('canvas');
    const outlineBufferCtx = outlineBufferCanvas.getContext('2d');

    const tempStrokeCanvas = document.createElement('canvas');
    const tempStrokeCtx = tempStrokeCanvas.getContext('2d');

    let cachedOriginalData = null;
    let edgeStrengthMap = null;
    let hasProcessedColorLayer = false;

    // Immutable RGB Snapshot Pool (Zero Base64 overhead)
    let currentRgbVersionId = 0;
    const rgbSnapshotStore = new Map();

    // Dual-Mode AI Base Data Cache (Auto vs Advance)
    let aiBaseAlphaAuto = null;
    let aiBoundaryMaskAuto = null;
    let aiBaseAlphaAdvance = null;
    let aiBoundaryMaskAdvance = null;
    let aiLayerMaskAlpha = null;
    let detectedBgRgb = [255, 255, 255];
    let aiDataWidth = 0;
    let aiDataHeight = 0;

    // Batch Multi-Image Queue Store
    const batchQueue = [];
    let activeBatchIndex = -1;
    let batchIdCounter = 1;

    const state = {
        fileName: 'cutout_image.png',
        width: 0,
        height: 0,
        zoom: 1.0,
        hasAlphaCutout: false,
        sourceTransparentRatio: 0,

        // เครื่องมือ: 'pan' | 'ai' | 'path' | 'selectmask' | 'brush' | 'eyedropper' | 'effects' | 'backdrop'
        tool: 'ai',
        aiMode: null, // null | 'auto' | 'advance'
        aiEnginePref: 'auto', // 'auto' | 'neural' | 'graphic'
        aiLastEngineUsed: null, // 'neural' | 'graphic' | 'fallback'
        aiSelectionBehavior: 'inside', // 'inside' | 'inside_crop' | 'protect'
        aiCombineWithMask: true,
        unmixRange: 40,
        edgeChoke: 0,
        aiEdgeFeather: 0,
        isHolePunchActive: false,

        // Sticker Outline & Drop Shadow Effects
        effects: {
            outlineWidth: 0,
            outlineColor: '#FFFFFF',
            shadowBlur: 0,
            shadowX: 0,
            shadowY: 12,
            shadowOpacity: 45,
            shadowColor: '#000000'
        },

        // Real Exportable Replace Background & Subject Color Polish
        replaceBg: {
            mode: 'transparent', // transparent | solid | gradient | image
            solidColor: '#FFFFFF',
            grad1: '#E0F2FE',
            grad2: '#FCE7F3',
            gradAngle: 135,
            image: null,
            imageName: ''
        },
        colorPolish: {
            brightness: 100,
            contrast: 100,
            saturation: 100
        },
        exportOpts: {
            ratio: 'orig',
            paddingPct: 8
        },

        previousToolBeforeQuickHand: null,
        pendingToolSwitch: null,
        isSubToolOpen: true,
        isMobileDrawerLockedHidden: false,
        backdrop: 'checker',
        customBackdropColor: '#3B82F6',
        holdCompareOriginal: false,

        path: {
            scope: 'single',
            mode: 'freehand',
            paths: [],
            activePathIndex: -1,
            draftPoints: [],
            isDrawingFreehand: false,
            nearStartSnap: false,
            hoverPoint: null,
            reshapeDrag: null
        },

        selectMask: {
            mode: 'smart',
            size: 48,
            tolerance: 45,
            feather: 0,
            hasAnyPaint: false,
            visible: true,
            isPainting: false,
            lastPoint: null
        },

        brush: {
            mode: 'erase',
            size: 36,
            hardness: 75
        },

        eyedropper: {
            rgb: [255, 255, 255],
            tolerance: 38,
            contiguous: true
        },

        isBrushing: false,
        lastBrushPoint: null,

        isModifierPanHeld: false,
        handPan: null,
        mouseFreePan: null,
        twoFinger: null,
        oneFingerPan: null,

        history: [],
        historyIndex: -1
    };

    let toastTimer = null;
    let gestureRaf = null;
    let pathIdCounter = 1;
    let liveMattingJobToken = 0;
    let unmixDebounceTimer = null;

    function $(id) {
        return document.getElementById(id);
    }

    function isMobile() {
        return window.innerWidth < 768;
    }

    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function showToast(msg, type) {
        const toast = $('toast');
        const icon = $('toastIcon');
        const text = $('toastText');
        if (!toast || !icon || !text) return;

        text.textContent = msg;
        if (type === 'error') {
            icon.className = 'fa-solid fa-triangle-exclamation';
            icon.style.color = '#FB7185';
        } else if (type === 'info') {
            icon.className = 'fa-solid fa-circle-info';
            icon.style.color = '#38BDF8';
        } else {
            icon.className = 'fa-solid fa-circle-check';
            icon.style.color = '#2DD4BF';
        }

        toast.classList.add('is-visible');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toast.classList.remove('is-visible');
        }, 3000);
    }

    function clearStoredAiCaches() {
        aiBaseAlphaAuto = null;
        aiBoundaryMaskAuto = null;
        aiBaseAlphaAdvance = null;
        aiBoundaryMaskAdvance = null;
        aiDataWidth = 0;
        aiDataHeight = 0;
    }

    function updateAiModeButtonsUI() {
        const btnAuto = $('btnRunAiAuto');
        const btnAdv = $('btnRunAiAdvance');
        const badge = $('aiActiveModeBadge');

        if (btnAuto && btnAdv) {
            if (state.aiMode === 'advance') {
                btnAuto.className = 'bg-btn-dual bg-btn-dark';
                btnAdv.className = 'bg-btn-dual bg-btn-primary is-ring';
            } else if (state.aiMode === 'auto') {
                btnAuto.className = 'bg-btn-dual bg-btn-primary is-ring';
                btnAdv.className = 'bg-btn-dual bg-btn-dark';
            } else {
                btnAuto.className = 'bg-btn-dual bg-btn-primary';
                btnAdv.className = 'bg-btn-dual bg-btn-dark';
            }
        }

        if (badge) {
            const engTag = state.aiLastEngineUsed === 'neural' ? ' • NEURAL AI'
                : (state.aiLastEngineUsed === 'graphic' ? ' • LOGO 2X'
                : (state.aiLastEngineUsed === 'fallback' ? ' • COLOR FALLBACK' : ''));
            if (state.aiMode === 'advance') {
                badge.textContent = 'ADVANCE' + engTag;
                badge.className = 'bg-status-badge is-teal';
            } else if (state.aiMode === 'auto') {
                badge.textContent = 'AUTO' + engTag;
                badge.className = 'bg-status-badge is-ok';
            } else {
                badge.textContent = 'READY';
                badge.className = 'bg-status-badge';
            }
        }
    }

    function setAiEnginePref(pref) {
        state.aiEnginePref = (pref === 'neural' || pref === 'graphic') ? pref : 'auto';
        ['auto', 'neural', 'graphic'].forEach(function (k) {
            const btn = $('aiEngine_' + k);
            if (btn) btn.classList.toggle('is-active', k === state.aiEnginePref);
        });
        clearStoredAiCaches();
        const labels = {
            auto: 'โหมดอัตโนมัติ: แยกภาพถ่าย (Neural AI) และโลโก้พื้นเรียบให้อัตโนมัติ',
            neural: 'โหมดภาพถ่าย AI: บังคับใช้ Neural AI Model แยกวัตถุแม่นยำ',
            graphic: 'โหมดโลโก้พื้นเรียบ: ใช้ 2x Supersampled Color Matting ความเร็วสูง'
        };
        showToast(labels[state.aiEnginePref], 'info');
    }

    function setAiSelectionBehavior(mode) {
        const valid = (mode === 'inside_crop' || mode === 'protect') ? mode : 'inside';
        state.aiSelectionBehavior = valid;
        ['inside', 'inside_crop', 'protect'].forEach(function (k) {
            const btn = $('aiSelMode_' + k);
            if (btn) btn.classList.toggle('is-active', k === valid);
        });
        const desc = $('aiSelectionBehaviorDesc');
        if (desc) {
            const descMap = {
                inside: 'AI จะโฟกัสลบพื้นหลังเฉพาะโซนที่ระบายเลือกไว้ โดยไม่แตะต้องส่วนนอกกรอบ',
                inside_crop: 'AI จะโฟกัสตัดวัตถุในกรอบเลือก พร้อมลบพื้นที่นอกกรอบทิ้งทั้งหมดในคลิกเดียว',
                protect: 'AI จะลบพื้นหลังทั้งภาพ แต่ล็อกปกป้องพื้นที่ที่ระบายเลือกไว้ 100% ไม่ให้ถูกลบ'
            };
            desc.textContent = descMap[valid];
        }
        clearStoredAiCaches();
    }

    function setAiCombineWithMask(checked) {
        state.aiCombineWithMask = Boolean(checked);
        clearStoredAiCaches();
        showToast(
            state.aiCombineWithMask
                ? 'เปิดรวมกับรอยลบเดิม: AI จะไม่ดึงส่วนที่คุณเคยลบไปแล้วกลับมา'
                : 'ปิดรวมกับรอยลบเดิม: AI จะคำนวณใหม่เต็มจากภาพต้นฉบับ',
            'info'
        );
    }

    function toggleSelectionVisibility() {
        state.selectMask.visible = !state.selectMask.visible;
        syncSelectionMaskOverlay();
    }

    // =================================================================
    // 3. THEME, MODALS & EXPORT DROPDOWN
    // =================================================================
    function toggleTheme() {
        if (window.CleverCore && window.CleverCore.theme) {
            const next = window.CleverCore.theme.toggle();
            showToast(next === 'dark' ? 'Soft Charcoal (Dark Mode)' : 'Alabaster Light Mode', 'info');
            return;
        }
        const isDark = document.documentElement.classList.toggle('dark');
        try { localStorage.setItem('clevertensai_theme', isDark ? 'dark' : 'light'); } catch (_) { }
        showToast(isDark ? 'Soft Charcoal (Dark Mode)' : 'Alabaster Light Mode', 'info');
    }

    function toggleExportMenu(e) {
        if (e) e.stopPropagation();
        const menu = $('exportDropdownMenu');
        if (menu) menu.classList.toggle('hidden');
    }

    function closeExportMenu() {
        const menu = $('exportDropdownMenu');
        if (menu) menu.classList.add('hidden');
    }

    function openShortcutsModal() {
        const m = $('shortcutsModal');
        if (m) m.classList.remove('hidden');
    }

    function closeShortcutsModal() {
        const m = $('shortcutsModal');
        if (m) m.classList.add('hidden');
    }

    // =================================================================
    // 4. MULTI-IMAGE BATCH QUEUE & IMAGE INPUT
    // =================================================================
    function triggerImageImport(e) {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        const inp = $('imageFileInput');
        if (!inp) return;
        inp.value = '';
        inp.click();
    }

    function handleFileInputChange(e) {
        const files = e.target && e.target.files ? Array.from(e.target.files) : [];
        if (files.length === 0) return;
        loadMultipleImageFiles(files);
    }

    async function loadMultipleImageFiles(files) {
        const validFiles = files.filter(function (f) {return f.type && f.type.startsWith('image/');});
        if (validFiles.length === 0) {
            showToast('กรุณาเลือกไฟล์รูปภาพ (PNG, JPG, WEBP)', 'error');
            return;
        }

        if (activeBatchIndex >= 0 && batchQueue[activeBatchIndex]) {
            saveCurrentSessionToBatchItem(batchQueue[activeBatchIndex]);
        }

        let firstNewIndex = -1;
        for (let i = 0; i < validFiles.length; i++) {
            const file = validFiles[i];
            try {
                const img = await loadImageFromBlob(file);
                const idx = addImageToBatchQueue(img, file.name);
                if (firstNewIndex === -1) firstNewIndex = idx;
            } catch (_) {
                showToast('ไม่สามารถอ่านไฟล์ ' + file.name, 'error');
            }
        }

        if (firstNewIndex !== -1) {
            switchToBatchIndex(firstNewIndex);
            if (validFiles.length > 1) {
                showToast('นำเข้ารูปภาพ ' + validFiles.length + ' ไฟล์เข้าคิวเรียบร้อย', 'success');
            }
        }
    }

    function loadImageFromBlob(blob) {
        return new Promise(function (resolve, reject) {
            const url = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = function () {
                URL.revokeObjectURL(url);
                resolve(img);
            };
            img.onerror = function () {
                URL.revokeObjectURL(url);
                reject(new Error('IMAGE_LOAD_FAILED'));
            };
            img.src = url;
        });
    }

    function createThumbnailDataUrl(img) {
        const tC = document.createElement('canvas');
        tC.width = 64;
        tC.height = 64;
        const tCtx = tC.getContext('2d');
        const scale = Math.max(64 / Math.max(1, img.width), 64 / Math.max(1, img.height));
        const dw = img.width * scale;
        const dh = img.height * scale;
        tCtx.drawImage(img, (64 - dw) / 2, (64 - dh) / 2, dw, dh);
        return tC.toDataURL('image/jpeg', 0.78);
    }

    function addImageToBatchQueue(img, filename) {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;

        const oC = document.createElement('canvas');
        oC.width = w;
        oC.height = h;
        const oCtx = oC.getContext('2d', {willReadFrequently: true});
        oCtx.drawImage(img, 0, 0, w, h);

        const pC = document.createElement('canvas');
        pC.width = w;
        pC.height = h;
        pC.getContext('2d').drawImage(oC, 0, 0);

        const mC = document.createElement('canvas');
        mC.width = w;
        mC.height = h;
        const mCtx = mC.getContext('2d', {willReadFrequently: true});

        const origData = oCtx.getImageData(0, 0, w, h).data;
        const mImg = mCtx.createImageData(w, h);
        let transparentPixels = 0;
        for (let p = 0, i = 0; p < w * h; p++, i += 4) {
            const a = origData[i + 3];
            mImg.data[i] = 255;
            mImg.data[i + 1] = 255;
            mImg.data[i + 2] = 255;
            mImg.data[i + 3] = a;
            if (a < 20) transparentPixels++;
        }
        mCtx.putImageData(mImg, 0, 0);

        const item = {
            id: batchIdCounter++,
            fileName: filename || 'image.png',
            thumbUrl: createThumbnailDataUrl(img),
            width: w,
            height: h,
            zoom: null,
            origCanvas: oC,
            procCanvas: pC,
            maskCanvas: mC,
            hasProcessedColorLayer: false,
            sourceTransparentRatio: transparentPixels / Math.max(1, w * h),
            hasAlphaCutout: (transparentPixels / Math.max(1, w * h)) > 0.05,
            aiMode: null,
            unmixRange: 40,
            edgeChoke: 0,
            aiEdgeFeather: 0,
            aiBaseAlphaAuto: null,
            aiBoundaryMaskAuto: null,
            aiBaseAlphaAdvance: null,
            aiBoundaryMaskAdvance: null,
            aiLayerMaskAlpha: null,
            detectedBgRgb: [255, 255, 255],
            effects: {
                outlineWidth: 0,
                outlineColor: '#FFFFFF',
                shadowBlur: 0,
                shadowX: 0,
                shadowY: 12,
                shadowOpacity: 45,
                shadowColor: '#000000'
            },
            replaceBg: {
                mode: 'transparent',
                solidColor: '#FFFFFF',
                grad1: '#E0F2FE',
                grad2: '#FCE7F3',
                gradAngle: 135,
                image: null,
                imageName: ''
            },
            colorPolish: {
                brightness: 100,
                contrast: 100,
                saturation: 100
            },
            history: [],
            historyIndex: -1
        };

        batchQueue.push(item);
        renderBatchQueueUI();
        return batchQueue.length - 1;
    }

    function saveCurrentSessionToBatchItem(item) {
        if (!item || state.width === 0) return;
        item.fileName = state.fileName;
        item.width = state.width;
        item.height = state.height;
        item.zoom = state.zoom;
        item.hasProcessedColorLayer = hasProcessedColorLayer;
        item.hasAlphaCutout = state.hasAlphaCutout;
        item.aiMode = state.aiMode;
        item.unmixRange = state.unmixRange;
        item.edgeChoke = state.edgeChoke;
        item.aiEdgeFeather = state.aiEdgeFeather;
        item.aiBaseAlphaAuto = aiBaseAlphaAuto;
        item.aiBoundaryMaskAuto = aiBoundaryMaskAuto;
        item.aiBaseAlphaAdvance = aiBaseAlphaAdvance;
        item.aiBoundaryMaskAdvance = aiBoundaryMaskAdvance;
        item.aiLayerMaskAlpha = aiLayerMaskAlpha;
        item.detectedBgRgb = detectedBgRgb;
        item.effects = Object.assign({}, state.effects);
        item.replaceBg = Object.assign({}, state.replaceBg);
        item.colorPolish = Object.assign({}, state.colorPolish);
        item.history = state.history;
        item.historyIndex = state.historyIndex;

        item.origCanvas.width = state.width;
        item.origCanvas.height = state.height;
        item.origCanvas.getContext('2d').drawImage(originalCanvas, 0, 0);

        item.procCanvas.width = state.width;
        item.procCanvas.height = state.height;
        item.procCanvas.getContext('2d').drawImage(processedColorCanvas, 0, 0);

        item.maskCanvas.width = state.width;
        item.maskCanvas.height = state.height;
        item.maskCanvas.getContext('2d').drawImage(maskCanvas, 0, 0);
    }

    function switchToBatchIndex(idx) {
        if (idx < 0 || idx >= batchQueue.length) return;
        if (activeBatchIndex >= 0 && activeBatchIndex !== idx && batchQueue[activeBatchIndex]) {
            saveCurrentSessionToBatchItem(batchQueue[activeBatchIndex]);
        }

        activeBatchIndex = idx;
        const item = batchQueue[idx];

        state.fileName = item.fileName;
        state.width = item.width;
        state.height = item.height;
        hasProcessedColorLayer = item.hasProcessedColorLayer;
        state.hasAlphaCutout = item.hasAlphaCutout;
        state.sourceTransparentRatio = item.sourceTransparentRatio;
        state.aiMode = item.aiMode || null;
        state.unmixRange = item.unmixRange;
        state.edgeChoke = item.edgeChoke || 0;
        state.aiEdgeFeather = item.aiEdgeFeather;
        aiBaseAlphaAuto = item.aiBaseAlphaAuto;
        aiBoundaryMaskAuto = item.aiBoundaryMaskAuto;
        aiBaseAlphaAdvance = item.aiBaseAlphaAdvance;
        aiBoundaryMaskAdvance = item.aiBoundaryMaskAdvance;
        aiLayerMaskAlpha = item.aiLayerMaskAlpha;
        detectedBgRgb = item.detectedBgRgb;
        aiDataWidth = (item.aiBaseAlphaAuto || item.aiBaseAlphaAdvance) ? item.width : 0;
        aiDataHeight = (item.aiBaseAlphaAuto || item.aiBaseAlphaAdvance) ? item.height : 0;
        state.effects = Object.assign({}, item.effects);
        state.replaceBg = Object.assign({ mode: 'transparent', solidColor: '#FFFFFF', grad1: '#E0F2FE', grad2: '#FCE7F3', gradAngle: 135, image: null, imageName: '' }, item.replaceBg || {});
        state.colorPolish = Object.assign({ brightness: 100, contrast: 100, saturation: 100 }, item.colorPolish || {});
        state.isHolePunchActive = false;
        updateHolePunchButtonUI();
        updateAiModeButtonsUI();

        originalCanvas.width = state.width;
        originalCanvas.height = state.height;
        originalCtx.drawImage(item.origCanvas, 0, 0);
        cachedOriginalData = originalCtx.getImageData(0, 0, state.width, state.height).data;
        buildSobelEdgeMap();

        processedColorCanvas.width = state.width;
        processedColorCanvas.height = state.height;
        processedColorCtx.drawImage(item.procCanvas, 0, 0);

        maskCanvas.width = state.width;
        maskCanvas.height = state.height;
        maskCtx.drawImage(item.maskCanvas, 0, 0);

        selectionMaskCanvas.width = state.width;
        selectionMaskCanvas.height = state.height;
        selectionMaskCtx.clearRect(0, 0, state.width, state.height);
        state.selectMask.hasAnyPaint = false;
        syncSelectionMaskOverlay();

        syncCanvasDimensionsToDOM();
        syncEffectsUiControls();
        syncReplaceBgAndPolishUI();

        $('uploadScreen').classList.add('hidden');
        $('studioWorkspace').classList.remove('hidden');
        $('floatingNavPill').classList.remove('hidden');
        $('filenameBadge').textContent = state.fileName;
        if ($('exportFileNameInput')) {
            $('exportFileNameInput').value = state.fileName.replace(/\.[^/.]+$/, '') || 'cutout';
        }

        $('unmixRangeSlider').value = state.unmixRange;
        $('unmixRangeLabel').textContent = String(state.unmixRange);
        if ($('edgeChokeSlider')) {
            $('edgeChokeSlider').value = state.edgeChoke;
            $('edgeChokeLabel').textContent = (state.edgeChoke > 0 ? '+' : '') + state.edgeChoke + 'px';
        }
        $('aiEdgeFeatherSlider').value = state.aiEdgeFeather;
        $('aiEdgeFeatherLabel').textContent = state.aiEdgeFeather + 'px';

        clearAllPaths(false);

        if (item.history.length > 0) {
            state.history = item.history;
            state.historyIndex = item.historyIndex;
            updateHistoryButtons();
        } else {
            state.history = [];
            state.historyIndex = -1;
            pushMaskSnapshot(true);
        }

        renderBatchQueueUI();
        if (item.zoom) {
            setZoomLevel(item.zoom);
        } else {
            fitImageToViewport();
        }
        renderCompositeDisplay();
    }

    function removeBatchItem(e, idx) {
        if (e) e.stopPropagation();
        if (batchQueue.length <= 1) {
            showToast('ต้องเหลือรูปภาพอย่างน้อย 1 รูปในพื้นที่ทำงาน', 'info');
            return;
        }
        batchQueue.splice(idx, 1);
        const nextIdx = clamp(idx >= batchQueue.length ? batchQueue.length - 1 : idx, 0, batchQueue.length - 1);
        activeBatchIndex = -1;
        switchToBatchIndex(nextIdx);
    }

    function renderBatchQueueUI() {
        const bar = $('batchQueueBar');
        const container = $('batchThumbnailsContainer');
        const batchExportSec = $('batchExportMenuSection');
        if (!bar || !container) return;

        const hasMultiple = batchQueue.length > 1;
        bar.classList.toggle('hidden', !hasMultiple);
        if (batchExportSec) batchExportSec.classList.toggle('hidden', !hasMultiple);

        if (!hasMultiple) return;

        $('batchQueueCounter').textContent = 'BATCH (' + batchQueue.length + ')';
        if ($('batchExportCountLabel')) {
            $('batchExportCountLabel').textContent = 'ส่งออกทั้งหมดเป็นไฟล์ .ZIP (' + batchQueue.length + ' ภาพ)';
        }

        container.innerHTML = '';
        batchQueue.forEach(function (item, idx) {
            const isActive = idx === activeBatchIndex;
            const wrap = document.createElement('div');
            wrap.className = 'bg-batch-item' + (isActive ? ' is-active' : '');
            wrap.onclick = function () { switchToBatchIndex(idx); };

            const img = document.createElement('img');
            img.src = item.thumbUrl;
            img.alt = 'thumb';
            img.className = 'bg-batch-thumb checkerboard-bg';

            const span = document.createElement('span');
            span.className = 'bg-batch-name';
            span.textContent = item.fileName;

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'bg-batch-del';
            delBtn.title = 'นำออกจากคิว';
            delBtn.textContent = '×';
            delBtn.onclick = function (e) { removeBatchItem(e, idx); };

            wrap.appendChild(img);
            wrap.appendChild(span);
            wrap.appendChild(delBtn);
            container.appendChild(wrap);
        });
    }

    function loadDemoSampleImage(preset) {
        const isLogoPreset = preset === 'logo';
        const svgMarkup = isLogoPreset ? [
            '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="620" viewBox="0 0 960 620">',
            '<rect width="960" height="620" fill="#FFFFFF"/>',
            '<g transform="translate(65, 65)">',
            '<rect x="0" y="20" width="54" height="16" rx="5" fill="#F97316"/>',
            '<rect x="38" y="20" width="16" height="72" rx="5" fill="#F97316"/>',
            '<rect x="68" y="20" width="16" height="72" rx="4" fill="#431407"/>',
            '<path d="M98 20 H134 C150 20 158 30 158 44 C158 58 150 68 134 68 H114 V92 H98 Z" fill="#431407"/>',
            '<rect x="114" y="34" width="26" height="20" rx="4" fill="#FFFFFF"/>',
            '<polygon points="186,20 214,92 198,92 186,58 174,92 158,92" fill="#431407"/>',
            '<rect x="224" y="20" width="16" height="72" fill="#431407"/>',
            '<polygon points="240,54 268,20 286,20 256,56 288,92 268,92" fill="#431407"/>',
            '<path d="M298 48 C286 24 300 6 314 22 C320 30 318 44 310 52 Z" fill="#F97316"/>',
            '<path d="M312 52 C326 42 344 46 334 60 C326 70 314 64 310 56 Z" fill="#431407"/>',
            '<text x="48" y="118" font-family="Arial, sans-serif" font-weight="800" font-size="18" fill="#F97316">Solutions Unfold</text>',
            '</g>',
            '<g transform="translate(520, 65)">',
            '<rect x="0" y="0" width="250" height="126" rx="18" fill="#FFFFFF" stroke="#DC2626" stroke-width="9"/>',
            '<text x="30" y="84" font-family="Arial Black, sans-serif" font-weight="900" font-size="64" fill="#DC2626">SPC</text>',
            '<text x="34" y="111" font-family="Arial, sans-serif" font-weight="700" font-size="16" fill="#DC2626">CORPORATION</text>',
            '</g>',
            '<g transform="translate(85, 265)">',
            '<polygon points="68,4 128,38 128,106 68,140 8,106 8,38" fill="#E11D48"/>',
            '<polygon points="68,18 115,45 115,99 68,126 21,99 21,45" fill="none" stroke="#FFFFFF" stroke-width="3.5"/>',
            '<circle cx="68" cy="72" r="27" fill="#FFFFFF"/>',
            '<text x="150" y="96" font-family="Arial, sans-serif" font-weight="800" font-size="70" fill="#E11D48">SCG</text>',
            '</g>',
            '<g transform="translate(465, 265)">',
            '<rect x="8" y="50" width="34" height="58" fill="#E11D48"/>',
            '<circle cx="25" cy="25" r="17" fill="#16A34A"/>',
            '<text x="52" y="106" font-family="Arial Black, sans-serif" font-weight="900" font-size="74" fill="#16A34A">NTER</text>',
            '<text x="10" y="132" font-family="Arial, sans-serif" font-weight="800" font-size="14" fill="#EF4444">INTER FIBRE CONTAINER CO., LTD.</text>',
            '</g>',
            '<g transform="translate(115, 455)">',
            '<circle cx="66" cy="66" r="64" fill="#1E3A8A" stroke="#FACC15" stroke-width="5"/>',
            '<polygon points="38,48 66,34 94,48 66,62" fill="#FACC15"/>',
            '<polygon points="38,48 66,62 66,85 38,71" fill="#EAB308"/>',
            '<polygon points="94,48 66,62 66,85 94,71" fill="#FEF08A"/>',
            '<text x="31" y="116" font-family="Georgia, serif" font-weight="900" font-size="34" fill="#FFFFFF">SCC</text>',
            '</g>',
            '<g transform="translate(415, 455)">',
            '<path d="M50 10 C86 10 108 40 108 68 C108 96 86 126 50 126 C18 126 4 100 4 68 C4 36 18 10 50 10 Z" fill="#06B6D4"/>',
            '<circle cx="48" cy="68" r="30" fill="#FFFFFF"/>',
            '<polygon points="34,51 69,68 34,85" fill="#0284C7"/>',
            '<text x="122" y="88" font-family="Arial, sans-serif" font-weight="900" font-size="62" fill="#0D9488">ASA</text>',
            '<text x="124" y="112" font-family="Arial, sans-serif" font-weight="700" font-size="11" letter-spacing="1.4" fill="#334155">YOUR PACKAGING SOLUTION</text>',
            '</g>',
            '</svg>'
        ].join('') : [
            '<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="800" viewBox="0 0 1100 800">',
            '<defs>',
            '<linearGradient id="studioBg" x1="0" y1="0" x2="1" y2="1">',
            '<stop offset="0%" stop-color="#E0F2FE"/>',
            '<stop offset="50%" stop-color="#EDE9FE"/>',
            '<stop offset="100%" stop-color="#FCE7F3"/>',
            '</linearGradient>',
            '<radialGradient id="lensGlass" cx="40%" cy="35%" r="60%">',
            '<stop offset="0%" stop-color="#38BDF8"/>',
            '<stop offset="55%" stop-color="#1D4ED8"/>',
            '<stop offset="100%" stop-color="#09090B"/>',
            '</radialGradient>',
            '<linearGradient id="cupGrad" x1="0" y1="0" x2="1" y2="1">',
            '<stop offset="0%" stop-color="#FB7185"/>',
            '<stop offset="100%" stop-color="#BE123C"/>',
            '</linearGradient>',
            '</defs>',
            '<rect width="1100" height="800" fill="url(#studioBg)"/>',
            '<circle cx="920" cy="150" r="130" fill="#E11D48" fill-opacity="0.09"/>',
            '<circle cx="160" cy="640" r="115" fill="#2563EB" fill-opacity="0.09"/>',
            '<ellipse cx="420" cy="600" rx="220" ry="26" fill="#0F172A" fill-opacity="0.16"/>',
            '<ellipse cx="810" cy="600" rx="115" ry="20" fill="#0F172A" fill-opacity="0.15"/>',
            '<g transform="translate(420, 420)">',
            '<rect x="-62" y="-155" width="124" height="32" rx="9" fill="#18181B"/>',
            '<rect x="112" y="-144" width="48" height="20" rx="6" fill="#E11D48"/>',
            '<rect x="-200" y="-122" width="400" height="265" rx="34" fill="#1E293B"/>',
            '<path d="M-200 -88 Q-200 -122 -166 -122 L166 -122 Q200 -122 200 -88 L200 -52 L-200 -52 Z" fill="#E2E8F0"/>',
            '<rect x="-178" y="-34" width="66" height="154" rx="14" fill="#0F172A"/>',
            '<circle cx="22" cy="22" r="110" fill="#09090B" stroke="#94A3B8" stroke-width="10"/>',
            '<circle cx="22" cy="22" r="88" fill="#18181B" stroke="#475569" stroke-width="4"/>',
            '<circle cx="22" cy="22" r="74" fill="url(#lensGlass)"/>',
            '<ellipse cx="-8" cy="-8" rx="25" ry="13" transform="rotate(-32 -8 -8)" fill="#FFFFFF" fill-opacity="0.52"/>',
            '<rect x="-160" y="-96" width="50" height="18" rx="5" fill="#E11D48"/>',
            '</g>',
            '<g transform="translate(810, 465)">',
            '<path d="M62 -55 C115 -55 115 45 62 45" fill="none" stroke="#9F1239" stroke-width="20" stroke-linecap="round"/>',
            '<rect x="-72" y="-95" width="144" height="195" rx="26" fill="url(#cupGrad)"/>',
            '<rect x="-72" y="-95" width="144" height="24" rx="12" fill="#FDA4AF" fill-opacity="0.45"/>',
            '<circle cx="0" cy="6" r="24" fill="#FFFFFF" fill-opacity="0.9"/>',
            '</g>',
            '</svg>'
        ].join('');

        const svgBlob = new Blob([svgMarkup], {type: 'image/svg+xml;charset=utf-8'});
        loadImageFromBlob(svgBlob).then(function (img) {
            const name = isLogoPreset ? 'CLEVERTENSAI_Logo_Sample.png' : 'CLEVERTENSAI_Object_Sample.png';
            const idx = addImageToBatchQueue(img, name);
            switchToBatchIndex(idx);
            showToast('โหลดภาพตัวอย่างสำเร็จ ลองกดปุ่ม Auto หรือ Advance ได้เลย!', 'info');
        }).catch(function () {
            showToast('ไม่สามารถสร้างภาพตัวอย่างได้', 'error');
        });
    }

    function syncCanvasDimensionsToDOM() {
        const mainCanvas = $('mainCompositeCanvas');
        const selOverlay = $('selectionMaskOverlayCanvas');
        const pathCanvas = $('pathOverlayCanvas');
        mainCanvas.width = state.width;
        mainCanvas.height = state.height;
        selOverlay.width = state.width;
        selOverlay.height = state.height;
        pathCanvas.width = state.width;
        pathCanvas.height = state.height;
        $('dimensionsBadge').textContent = state.width + ' × ' + state.height + ' PX';
    }

    // =================================================================
    // 5. SOBEL EDGE DETECTION MAP
    // =================================================================
    function buildSobelEdgeMap() {
        const w = state.width;
        const h = state.height;
        const imgData = cachedOriginalData;
        const gray = new Float32Array(w * h);

        for (let i = 0, p = 0; i < imgData.length; i += 4, p++) {
            gray[p] = 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
        }

        edgeStrengthMap = new Float32Array(w * h);
        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const idx = row + x;
                const gx =
                    -gray[idx - w - 1] + gray[idx - w + 1]
                    - 2 * gray[idx - 1] + 2 * gray[idx + 1]
                    - gray[idx + w - 1] + gray[idx + w + 1];
                const gy =
                    -gray[idx - w - 1] - 2 * gray[idx - w] - gray[idx - w + 1]
                    + gray[idx + w - 1] + 2 * gray[idx + w] + gray[idx + w + 1];
                edgeStrengthMap[idx] = Math.hypot(gx, gy);
            }
        }
    }

    function findMagneticSnapPoint(x, y, radius) {
        const rad = radius || 15;
        if (!edgeStrengthMap) return {x: x, y: y};
        const cx = Math.round(x);
        const cy = Math.round(y);
        const r = Math.max(4, Math.round(rad / Math.max(0.4, state.zoom)));

        let bestX = cx;
        let bestY = cy;
        let bestScore = 36;

        const minX = Math.max(1, cx - r);
        const maxX = Math.min(state.width - 2, cx + r);
        const minY = Math.max(1, cy - r);
        const maxY = Math.min(state.height - 2, cy + r);

        for (let py = minY; py <= maxY; py++) {
            const rowOffset = py * state.width;
            for (let px = minX; px <= maxX; px++) {
                const dist = Math.hypot(px - cx, py - cy);
                if (dist > r) continue;
                const edgeVal = edgeStrengthMap[rowOffset + px];
                const score = edgeVal * (1 - (dist / (r + 1)) * 0.45);
                if (score > bestScore) {
                    bestScore = score;
                    bestX = px;
                    bestY = py;
                }
            }
        }
        return {x: bestX, y: bestY};
    }

    // =================================================================
    // 6. STICKER OUTLINE & DROP SHADOW COMPOSITOR + EXPORT PIPELINE
    // =================================================================
    function getActiveRgbCanvas() {
        return hasProcessedColorLayer ? processedColorCanvas : originalCanvas;
    }

    function onEffectChange(prop, val) {
        if (prop === 'outlineWidth') {
            state.effects.outlineWidth = clamp(parseInt(val, 10) || 0, 0, 40);
            $('effectOutlineWidthLabel').textContent = state.effects.outlineWidth + 'px';
        } else if (prop === 'outlineColor') {
            state.effects.outlineColor = val;
            if ($('effectOutlineColorInput')) $('effectOutlineColorInput').value = val;
        } else if (prop === 'shadowBlur') {
            state.effects.shadowBlur = clamp(parseInt(val, 10) || 0, 0, 50);
            $('effectShadowBlurLabel').textContent = state.effects.shadowBlur + 'px';
        } else if (prop === 'shadowX') {
            state.effects.shadowX = clamp(parseInt(val, 10) || 0, -40, 40);
            $('effectShadowXLabel').textContent = String(state.effects.shadowX);
        } else if (prop === 'shadowY') {
            state.effects.shadowY = clamp(parseInt(val, 10) || 0, -40, 40);
            $('effectShadowYLabel').textContent = String(state.effects.shadowY);
        } else if (prop === 'shadowOpacity') {
            state.effects.shadowOpacity = clamp(parseInt(val, 10) || 0, 0, 100);
            $('effectShadowOpacityLabel').textContent = state.effects.shadowOpacity + '%';
        }
        renderCompositeDisplay();
    }

    function syncEffectsUiControls() {
        const fx = state.effects;
        $('effectOutlineWidthSlider').value = fx.outlineWidth;
        $('effectOutlineWidthLabel').textContent = fx.outlineWidth + 'px';
        if ($('effectOutlineColorInput')) $('effectOutlineColorInput').value = fx.outlineColor;

        $('effectShadowBlurSlider').value = fx.shadowBlur;
        $('effectShadowBlurLabel').textContent = fx.shadowBlur + 'px';
        $('effectShadowXSlider').value = fx.shadowX;
        $('effectShadowXLabel').textContent = String(fx.shadowX);
        $('effectShadowYSlider').value = fx.shadowY;
        $('effectShadowYLabel').textContent = String(fx.shadowY);
        $('effectShadowOpacitySlider').value = fx.shadowOpacity;
        $('effectShadowOpacityLabel').textContent = fx.shadowOpacity + '%';
    }

    function applyEffectPreset(preset) {
        if (preset === 'sticker') {
            state.effects.outlineWidth = 10;
            state.effects.outlineColor = '#FFFFFF';
            state.effects.shadowBlur = 14;
            state.effects.shadowX = 0;
            state.effects.shadowY = 6;
            state.effects.shadowOpacity = 35;
            showToast('ใช้รูปแบบ: สติกเกอร์ขอบขาวพร้อมเงา', 'success');
        } else if (preset === 'product') {
            state.effects.outlineWidth = 0;
            state.effects.shadowBlur = 24;
            state.effects.shadowX = 0;
            state.effects.shadowY = 14;
            state.effects.shadowOpacity = 42;
            showToast('ใช้รูปแบบ: เงาสินค้านุ่มนวล E-Commerce', 'success');
        }
        syncEffectsUiControls();
        renderCompositeDisplay();
        pushMaskSnapshot(false);
    }

    function resetStickerEffects() {
        state.effects = {
            outlineWidth: 0,
            outlineColor: '#FFFFFF',
            shadowBlur: 0,
            shadowX: 0,
            shadowY: 12,
            shadowOpacity: 45,
            shadowColor: '#000000'
        };
        syncEffectsUiControls();
        renderCompositeDisplay();
        pushMaskSnapshot(false);
        showToast('รีเซ็ตขอบสติกเกอร์และเงาเรียบร้อย', 'info');
    }

    function renderCutoutWithEffects(targetCtx, cutoutCanvas, w, h) {
        const fx = state.effects;
        const hasOutline = fx.outlineWidth > 0;
        const hasShadow = fx.shadowBlur > 0 && fx.shadowOpacity > 0;

        if (!hasOutline && !hasShadow) {
            targetCtx.drawImage(cutoutCanvas, 0, 0);
            return;
        }

        if (hasShadow) {
            targetCtx.save();
            const alphaHex = Math.round((fx.shadowOpacity / 100) * 255).toString(16).padStart(2, '0');
            targetCtx.shadowColor = '#000000' + alphaHex;
            targetCtx.shadowBlur = fx.shadowBlur;
            targetCtx.shadowOffsetX = fx.shadowX;
            targetCtx.shadowOffsetY = fx.shadowY;
            targetCtx.drawImage(cutoutCanvas, 0, 0);
            targetCtx.restore();
        }

        if (hasOutline) {
            outlineBufferCanvas.width = w;
            outlineBufferCanvas.height = h;
            outlineBufferCtx.clearRect(0, 0, w, h);

            const r = fx.outlineWidth;
            const steps = Math.max(16, Math.min(36, r * 2));
            for (let i = 0; i < steps; i++) {
                const angle = (i / steps) * Math.PI * 2;
                const dx = Math.cos(angle) * r;
                const dy = Math.sin(angle) * r;
                outlineBufferCtx.drawImage(cutoutCanvas, dx, dy);
            }

            outlineBufferCtx.globalCompositeOperation = 'source-in';
            outlineBufferCtx.fillStyle = fx.outlineColor;
            outlineBufferCtx.fillRect(0, 0, w, h);
            outlineBufferCtx.globalCompositeOperation = 'source-over';

            targetCtx.drawImage(outlineBufferCanvas, 0, 0);
        }

        targetCtx.drawImage(cutoutCanvas, 0, 0);
    }

    function applyMorphologicalChoke(alphaArr, w, h, chokePx) {
        const steps = Math.abs(chokePx);
        if (steps === 0) return alphaArr;
        const isErode = chokePx < 0;
        let cur = new Uint8ClampedArray(alphaArr);
        let nxt = new Uint8ClampedArray(w * h);

        for (let s = 0; s < steps; s++) {
            for (let y = 0; y < h; y++) {
                const row = y * w;
                const yUp = y > 0 ? row - w : row;
                const yDn = y < h - 1 ? row + w : row;
                for (let x = 0; x < w; x++) {
                    const c = cur[row + x];
                    const l = x > 0 ? cur[row + x - 1] : c;
                    const r = x < w - 1 ? cur[row + x + 1] : c;
                    const u = cur[yUp + x];
                    const d = cur[yDn + x];
                    if (isErode) {
                        nxt[row + x] = Math.min(c, l, r, u, d);
                    } else {
                        nxt[row + x] = Math.max(c, l, r, u, d);
                    }
                }
            }
            const tmp = cur;
            cur = nxt;
            nxt = tmp;
        }
        return cur;
    }

    function onEdgeChokeChange(val) {
        state.edgeChoke = clamp(parseInt(val, 10) || 0, -3, 3);
        if ($('edgeChokeLabel')) {
            $('edgeChokeLabel').textContent = (state.edgeChoke > 0 ? '+' : '') + state.edgeChoke + 'px';
        }
        renderCompositeDisplay();
    }

    function setEyedropperContiguous(checked) {
        state.eyedropper.contiguous = Boolean(checked);
    }

    function syncReplaceBgAndPolishUI() {
        const rb = state.replaceBg;
        ['transparent', 'solid', 'gradient', 'image'].forEach(function (m) {
            const btn = $('repBgMode_' + m);
            if (btn) btn.classList.toggle('is-active', rb.mode === m);
        });
        if ($('repBgSolidBox')) $('repBgSolidBox').classList.toggle('hidden', rb.mode !== 'solid');
        if ($('repBgGradientBox')) $('repBgGradientBox').classList.toggle('hidden', rb.mode !== 'gradient');
        if ($('repBgImageBox')) $('repBgImageBox').classList.toggle('hidden', rb.mode !== 'image');

        if ($('repBgSolidHex')) $('repBgSolidHex').textContent = (rb.solidColor || '#FFFFFF').toUpperCase();
        if ($('repBgSolidColorInput')) $('repBgSolidColorInput').value = rb.solidColor || '#FFFFFF';
        if ($('repBgGrad1Input')) $('repBgGrad1Input').value = rb.grad1 || '#E0F2FE';
        if ($('repBgGrad2Input')) $('repBgGrad2Input').value = rb.grad2 || '#FCE7F3';
        if ($('repBgImageName')) $('repBgImageName').textContent = rb.imageName || 'ยังไม่ได้เลือกรูปพื้นหลัง';

        const cp = state.colorPolish;
        if ($('polishBrightSlider')) $('polishBrightSlider').value = cp.brightness;
        if ($('polishBrightLabel')) $('polishBrightLabel').textContent = cp.brightness + '%';
        if ($('polishContrastSlider')) $('polishContrastSlider').value = cp.contrast;
        if ($('polishContrastLabel')) $('polishContrastLabel').textContent = cp.contrast + '%';
        if ($('polishSatSlider')) $('polishSatSlider').value = cp.saturation;
        if ($('polishSatLabel')) $('polishSatLabel').textContent = cp.saturation + '%';
    }

    function setReplaceBgMode(mode) {
        state.replaceBg.mode = mode || 'transparent';
        syncReplaceBgAndPolishUI();
        renderCompositeDisplay();
    }

    function setReplaceBgSolid(hex) {
        state.replaceBg.mode = 'solid';
        state.replaceBg.solidColor = hex || '#FFFFFF';
        syncReplaceBgAndPolishUI();
        renderCompositeDisplay();
    }

    function setReplaceBgGradient(c1, c2, angle) {
        state.replaceBg.mode = 'gradient';
        state.replaceBg.grad1 = c1 || '#E0F2FE';
        state.replaceBg.grad2 = c2 || '#FCE7F3';
        state.replaceBg.gradAngle = typeof angle === 'number' ? angle : 135;
        syncReplaceBgAndPolishUI();
        renderCompositeDisplay();
    }

    function onReplaceBgGradInput() {
        state.replaceBg.mode = 'gradient';
        state.replaceBg.grad1 = $('repBgGrad1Input').value;
        state.replaceBg.grad2 = $('repBgGrad2Input').value;
        renderCompositeDisplay();
    }

    async function handleBgReplaceImageUpload(e) {
        const file = e.target && e.target.files ? e.target.files[0] : null;
        if (!file) return;
        try {
            const img = await loadImageFromBlob(file);
            state.replaceBg.mode = 'image';
            state.replaceBg.image = img;
            state.replaceBg.imageName = file.name;
            syncReplaceBgAndPolishUI();
            renderCompositeDisplay();
            showToast('เปลี่ยนภาพพื้นหลังสำเร็จ: ' + file.name, 'success');
        } catch (_) {
            showToast('ไม่สามารถอ่านไฟล์ภาพพื้นหลังได้', 'error');
        } finally {
            e.target.value = '';
        }
    }

    function onColorPolishChange(prop, val) {
        const n = parseInt(val, 10);
        if (prop === 'brightness') state.colorPolish.brightness = clamp(isNaN(n) ? 100 : n, 60, 150);
        if (prop === 'contrast') state.colorPolish.contrast = clamp(isNaN(n) ? 100 : n, 60, 150);
        if (prop === 'saturation') state.colorPolish.saturation = clamp(isNaN(n) ? 100 : n, 0, 180);
        syncReplaceBgAndPolishUI();
        renderCompositeDisplay();
    }

    function resetReplaceBackgroundAndColor() {
        state.replaceBg = {
            mode: 'transparent',
            solidColor: '#FFFFFF',
            grad1: '#E0F2FE',
            grad2: '#FCE7F3',
            gradAngle: 135,
            image: null,
            imageName: ''
        };
        state.colorPolish = { brightness: 100, contrast: 100, saturation: 100 };
        syncReplaceBgAndPolishUI();
        renderCompositeDisplay();
        showToast('รีเซ็ตพื้นหลังและการปรับสีแล้ว', 'info');
    }

    function drawReplaceBackgroundOnCtx(ctx, w, h, forceSolidHex) {
        const rb = state.replaceBg;
        if (rb.mode === 'solid') {
            ctx.fillStyle = rb.solidColor || '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            return true;
        }
        if (rb.mode === 'gradient') {
            const rad = ((rb.gradAngle || 135) * Math.PI) / 180;
            const cx = w / 2, cy = h / 2;
            const r = Math.hypot(w, h) / 2;
            const grad = ctx.createLinearGradient(
                cx - Math.cos(rad) * r, cy - Math.sin(rad) * r,
                cx + Math.cos(rad) * r, cy + Math.sin(rad) * r
            );
            grad.addColorStop(0, rb.grad1 || '#E0F2FE');
            grad.addColorStop(1, rb.grad2 || '#FCE7F3');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
            return true;
        }
        if (rb.mode === 'image' && rb.image) {
            const img = rb.image;
            const iw = img.naturalWidth || img.width || 1;
            const ih = img.naturalHeight || img.height || 1;
            const scale = Math.max(w / iw, h / ih);
            const dw = iw * scale;
            const dh = ih * scale;
            ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
            return true;
        }
        if (forceSolidHex) {
            ctx.fillStyle = forceSolidHex;
            ctx.fillRect(0, 0, w, h);
            return true;
        }
        return false;
    }

    function composeCurrentMaskToWorkCanvas() {
        const w = state.width;
        const h = state.height;
        workCanvas.width = w;
        workCanvas.height = h;
        workCtx.globalCompositeOperation = 'source-over';
        workCtx.clearRect(0, 0, w, h);

        const needsAlphaPipeline = (state.aiEdgeFeather > 0 && aiLayerMaskAlpha && aiLayerMaskAlpha.length === w * h) || state.edgeChoke !== 0;

        if (needsAlphaPipeline) {
            let finalAlpha = extractAlphaChannelFromMask();
            if (state.aiEdgeFeather > 0 && aiLayerMaskAlpha && aiLayerMaskAlpha.length === w * h) {
                const blurredAi = blurAlphaChannel(aiLayerMaskAlpha, w, h, state.aiEdgeFeather);
                const merged = new Uint8ClampedArray(w * h);
                for (let p = 0; p < w * h; p++) {
                    merged[p] = (finalAlpha[p] === aiLayerMaskAlpha[p]) ? blurredAi[p] : finalAlpha[p];
                }
                finalAlpha = merged;
            }
            if (state.edgeChoke !== 0) {
                finalAlpha = applyMorphologicalChoke(finalAlpha, w, h, state.edgeChoke);
            }

            const mImg = workCtx.createImageData(w, h);
            for (let p = 0, i = 0; p < w * h; p++, i += 4) {
                mImg.data[i] = 255;
                mImg.data[i + 1] = 255;
                mImg.data[i + 2] = 255;
                mImg.data[i + 3] = finalAlpha[p];
            }
            workCtx.putImageData(mImg, 0, 0);
        } else {
            workCtx.drawImage(maskCanvas, 0, 0);
        }

        workCtx.globalCompositeOperation = 'source-in';
        const cp = state.colorPolish;
        const hasPolish = cp.brightness !== 100 || cp.contrast !== 100 || cp.saturation !== 100;
        if (hasPolish) {
            workCtx.save();
            workCtx.filter = 'brightness(' + cp.brightness + '%) contrast(' + cp.contrast + '%) saturate(' + cp.saturation + '%)';
            workCtx.drawImage(getActiveRgbCanvas(), 0, 0);
            workCtx.restore();
        } else {
            workCtx.drawImage(getActiveRgbCanvas(), 0, 0);
        }
        workCtx.globalCompositeOperation = 'source-over';

        if (state.effects.outlineWidth > 0 || (state.effects.shadowBlur > 0 && state.effects.shadowOpacity > 0)) {
            const rawCutout = document.createElement('canvas');
            rawCutout.width = w;
            rawCutout.height = h;
            rawCutout.getContext('2d').drawImage(workCanvas, 0, 0);

            workCtx.clearRect(0, 0, w, h);
            renderCutoutWithEffects(workCtx, rawCutout, w, h);
        }
    }

    function buildFinalCutoutCanvas(autoTrim) {
        composeCurrentMaskToWorkCanvas();

        const box = autoTrim
            ? computeOpaqueBoundingBox(workCtx, state.width, state.height)
            : {x: 0, y: 0, width: state.width, height: state.height};

        const outCanvas = document.createElement('canvas');
        outCanvas.width = box.width;
        outCanvas.height = box.height;
        const outCtx = outCanvas.getContext('2d');
        outCtx.drawImage(
            workCanvas,
            box.x, box.y, box.width, box.height,
            0, 0, box.width, box.height
        );
        return outCanvas;
    }

    function renderCompositeDisplay() {
        const mainCanvas = $('mainCompositeCanvas');
        if (!mainCanvas || state.width === 0) return;
        const ctx = mainCanvas.getContext('2d');

        ctx.clearRect(0, 0, state.width, state.height);

        if (state.holdCompareOriginal) {
            ctx.drawImage(originalCanvas, 0, 0);
            return;
        }

        drawReplaceBackgroundOnCtx(ctx, state.width, state.height, null);
        composeCurrentMaskToWorkCanvas();
        ctx.drawImage(workCanvas, 0, 0);
    }

    function setHoldCompare(active) {
        state.holdCompareOriginal = active;
        const btn = $('btnHoldCompare');
        if (btn) btn.classList.toggle('is-active', active);
        renderCompositeDisplay();
    }

    function setPreviewBackdrop(mode, customHex) {
        state.backdrop = mode;
        if (customHex) state.customBackdropColor = customHex;
        const frame = $('canvasFrame');
        if (!frame) return;

        frame.classList.remove('checkerboard-bg');
        frame.style.backgroundColor = '';

        if (mode === 'checker') {
            frame.classList.add('checkerboard-bg');
        } else if (mode === 'white') {
            frame.style.backgroundColor = '#FFFFFF';
        } else if (mode === 'black') {
            frame.style.backgroundColor = '#09090B';
        } else if (mode === 'green') {
            frame.style.backgroundColor = '#00B140';
        } else if (mode === 'custom') {
            frame.style.backgroundColor = state.customBackdropColor;
        }

        ['checker', 'white', 'black', 'green', 'custom'].forEach(function (m) {
            const el = $('bgMode_' + m);
            if (el) el.classList.toggle('is-active', m === mode);
        });
    }

    function resetMaskToFullOriginal() {
        if (state.width === 0) return;
        clearStoredAiCaches();
        aiLayerMaskAlpha = null;
        hasProcessedColorLayer = false;
        state.aiMode = null;
        state.isHolePunchActive = false;
        updateHolePunchButtonUI();
        updateAiModeButtonsUI();

        processedColorCanvas.width = state.width;
        processedColorCanvas.height = state.height;
        processedColorCtx.drawImage(originalCanvas, 0, 0);

        const len = state.width * state.height;
        const initMaskImg = maskCtx.createImageData(state.width, state.height);
        const mData = initMaskImg.data;
        let anyCutout = false;
        for (let p = 0, i = 0; p < len; p++, i += 4) {
            const srcA = cachedOriginalData[i + 3];
            mData[i] = 255;
            mData[i + 1] = 255;
            mData[i + 2] = 255;
            mData[i + 3] = srcA;
            if (srcA < 250) anyCutout = true;
        }
        state.hasAlphaCutout = anyCutout;
        maskCtx.putImageData(initMaskImg, 0, 0);

        clearAllPaths(true);
        clearSelectionMaskOverlay(false);
        pushMaskSnapshot(true);
        renderCompositeDisplay();
        showToast('รีเซ็ตกลับเป็นภาพต้นฉบับเต็มเรียบร้อย', 'info');
    }

    // =================================================================
    // 7. DUAL-MODE 2X SUPERSAMPLED AI EXTRACTION (AUTO VS ADVANCE + SELECTION-AWARE)
    // =================================================================
    function analyzeUniformBorderFromData(orig, w, h) {
        const borderColors = [];
        const step = Math.max(1, Math.floor(Math.min(w, h) / 48));
        let opaqueBorder = 0;
        let totalBorder = 0;

        const sample = function (x, y) {
            const p = y * w + x;
            totalBorder++;
            if (orig[p * 4 + 3] < 20) return;
            opaqueBorder++;
            const i = p * 4;
            borderColors.push([orig[i], orig[i + 1], orig[i + 2]]);
        };

        for (let x = 0; x < w; x += step) {
            sample(x, 0);
            sample(x, h - 1);
        }
        for (let y = 0; y < h; y += step) {
            sample(0, y);
            sample(w - 1, y);
        }

        if (opaqueBorder / Math.max(1, totalBorder) < 0.25) {
            return {isGraphic: true, borderNoise: 0, dominantRatio: 1, bgColors: [[255, 255, 255]], primaryBg: [255, 255, 255]};
        }

        const clusters = [];
        for (let i = 0; i < borderColors.length; i++) {
            const c = borderColors[i];
            let matched = false;
            for (let j = 0; j < clusters.length; j++) {
                const cl = clusters[j];
                if (Math.abs(c[0] - cl.r) + Math.abs(c[1] - cl.g) + Math.abs(c[2] - cl.b) < 28) {
                    cl.count++;
                    matched = true;
                    break;
                }
            }
            if (!matched) {
                clusters.push({r: c[0], g: c[1], b: c[2], count: 1});
            }
        }

        clusters.sort(function (a, b) {return b.count - a.count;});
        const dominantRatio = clusters.length > 0 ? clusters[0].count / Math.max(1, borderColors.length) : 0;
        const topBgColors = clusters.slice(0, 6).map(function (c) {return [c.r, c.g, c.b];});
        const primaryBg = topBgColors.length > 0 ? topBgColors[0] : [255, 255, 255];

        let noiseSum = 0;
        let noiseCount = 0;
        for (let x = 1; x < w - 1; x += step) {
            const i0 = x * 4, i1 = (x + 1) * 4;
            noiseSum += (Math.abs(orig[i0] - orig[i1]) + Math.abs(orig[i0 + 1] - orig[i1 + 1]) + Math.abs(orig[i0 + 2] - orig[i1 + 2])) / 3;
            noiseCount++;
            const b0 = ((h - 1) * w + x) * 4, b1 = ((h - 1) * w + x + 1) * 4;
            noiseSum += (Math.abs(orig[b0] - orig[b1]) + Math.abs(orig[b0 + 1] - orig[b1 + 1]) + Math.abs(orig[b0 + 2] - orig[b1 + 2])) / 3;
            noiseCount++;
        }
        const borderNoise = noiseCount > 0 ? (noiseSum / noiseCount) : 99;

        return {
            isGraphic: dominantRatio >= 0.84 && borderNoise <= 3.8,
            borderNoise: borderNoise,
            dominantRatio: dominantRatio,
            bgColors: topBgColors,
            primaryBg: primaryBg
        };
    }

    function detectUniformOuterBackground() {
        return analyzeUniformBorderFromData(cachedOriginalData, state.width, state.height);
    }

    function getFeatheredSelectionInfo() {
        const w = state.width;
        const h = state.height;
        const len = w * h;
        const selData = selectionMaskCtx.getImageData(0, 0, w, h).data;
        const rawAlpha = new Uint8ClampedArray(len);
        let minX = w, minY = h, maxX = -1, maxY = -1, count = 0;
        for (let y = 0; y < h; y++) {
            const row = y * w;
            for (let x = 0; x < w; x++) {
                const p = row + x;
                const a = selData[p * 4 + 3];
                rawAlpha[p] = a;
                if (a > 12) {
                    count++;
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
        const alpha = (count > 0 && state.selectMask.feather > 0)
            ? blurAlphaChannel(rawAlpha, w, h, state.selectMask.feather)
            : rawAlpha;
        return { alpha: alpha, minX: minX, minY: minY, maxX: maxX, maxY: maxY, count: count };
    }

    function computeFloodFillOnBuffer(orig, w, h, bgColors, toleranceDist, includeInteriorHoles) {
        const len = w * h;
        const isBg = new Uint8Array(len);
        const maxColorDist = toleranceDist || 56;
        const numColors = bgColors.length;

        const matchesBgColor = function (pIdx) {
            const i = pIdx * 4;
            if (orig[i + 3] < 20) return true;
            if (numColors === 0) return false;
            const r = orig[i];
            const g = orig[i + 1];
            const b = orig[i + 2];
            for (let c = 0; c < numColors; c++) {
                const bg = bgColors[c];
                if (Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) <= maxColorDist) {
                    return true;
                }
            }
            return false;
        };

        if (numColors > 0) {
            const queue = new Int32Array(len);
            let head = 0;
            let tail = 0;
            const pushSeed = function (x, y) {
                const p = y * w + x;
                if (!isBg[p] && matchesBgColor(p)) {
                    isBg[p] = 1;
                    queue[tail++] = p;
                }
            };
            for (let x = 0; x < w; x++) {
                pushSeed(x, 0);
                pushSeed(x, h - 1);
            }
            for (let y = 0; y < h; y++) {
                pushSeed(0, y);
                pushSeed(w - 1, y);
            }
            while (head < tail) {
                const curr = queue[head++];
                const cx = curr % w;
                const cy = (curr / w) | 0;
                if (cx > 0) pushSeed(cx - 1, cy);
                if (cx + 1 < w) pushSeed(cx + 1, cy);
                if (cy > 0) pushSeed(cx, cy - 1);
                if (cy + 1 < h) pushSeed(cx, cy + 1);
            }
        } else {
            for (let p = 0; p < len; p++) {
                if (orig[p * 4 + 3] < 20) isBg[p] = 1;
            }
        }

        if (includeInteriorHoles && numColors > 0) {
            const bg0 = bgColors[0];
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    if (isBg[p]) continue;
                    const i = p * 4;
                    const distToBg = Math.abs(orig[i] - bg0[0]) + Math.abs(orig[i + 1] - bg0[1]) + Math.abs(orig[i + 2] - bg0[2]);
                    if (distToBg <= maxColorDist) {
                        isBg[p] = 1;
                    }
                }
            }
        }

        let boundary = new Uint8Array(len);
        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const p = row + x;
                if (isBg[p]) continue;
                if (isBg[p - 1] || isBg[p + 1] || isBg[p - w] || isBg[p + w] ||
                    isBg[p - w - 1] || isBg[p - w + 1] || isBg[p + w - 1] || isBg[p + w + 1]) {
                    boundary[p] = 1;
                }
            }
        }
        for (let step = 0; step < 2; step++) {
            const nextB = new Uint8Array(boundary);
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    if (isBg[p] || boundary[p]) continue;
                    if (boundary[p - 1] || boundary[p + 1] || boundary[p - w] || boundary[p + w]) {
                        nextB[p] = 1;
                    }
                }
            }
            boundary = nextB;
        }

        const outAlpha = new Uint8ClampedArray(len);
        for (let p = 0; p < len; p++) {
            outAlpha[p] = isBg[p] ? 0 : orig[p * 4 + 3];
        }
        return { alpha: outAlpha, boundary: boundary };
    }

    function combineAiMaskWithInteriorHolesOnBuffer(orig, w, h, aiAlpha, bgColors, toleranceDist) {
        const len = w * h;
        const maxColorDist = toleranceDist || 56;
        const bg0 = (bgColors && bgColors.length > 0) ? bgColors[0] : [255, 255, 255];
        const outAlpha = new Uint8ClampedArray(aiAlpha);
        const isBg = new Uint8Array(len);
        for (let p = 0; p < len; p++) {
            if (outAlpha[p] < 20) isBg[p] = 1;
        }
        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const p = row + x;
                if (isBg[p]) continue;
                const i = p * 4;
                const distToBg = Math.abs(orig[i] - bg0[0]) + Math.abs(orig[i + 1] - bg0[1]) + Math.abs(orig[i + 2] - bg0[2]);
                if (distToBg <= maxColorDist) {
                    isBg[p] = 1;
                    outAlpha[p] = 0;
                }
            }
        }
        let boundary = new Uint8Array(len);
        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const p = row + x;
                if (isBg[p]) continue;
                if (isBg[p - 1] || isBg[p + 1] || isBg[p - w] || isBg[p + w]) {
                    boundary[p] = 1;
                }
            }
        }
        for (let step = 0; step < 2; step++) {
            const nextB = new Uint8Array(boundary);
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    if (isBg[p] || boundary[p]) continue;
                    if (boundary[p - 1] || boundary[p + 1] || boundary[p - w] || boundary[p + w]) {
                        nextB[p] = 1;
                    }
                }
            }
            boundary = nextB;
        }
        return { alpha: outAlpha, boundary: boundary };
    }

    // Remove tiny isolated foreground specks/dust left by color flood-fill (e.g. wood grain dots)
    function removeTinyMaskIslands(alphaArr, w, h, minIslandRatio) {
        const len = w * h;
        const minArea = Math.max(24, Math.round(len * (minIslandRatio || 0.0005)));
        const visited = new Uint8Array(len);
        const queue = new Int32Array(len);
        const comp = [];
        const out = new Uint8ClampedArray(alphaArr);

        for (let start = 0; start < len; start++) {
            if (visited[start] || out[start] < 24) continue;
            let head = 0, tail = 0;
            comp.length = 0;
            visited[start] = 1;
            queue[tail++] = start;

            while (head < tail) {
                const curr = queue[head++];
                comp.push(curr);
                const cx = curr % w;
                const cy = (curr / w) | 0;
                if (cx > 0 && !visited[curr - 1] && out[curr - 1] >= 24) { visited[curr - 1] = 1; queue[tail++] = curr - 1; }
                if (cx + 1 < w && !visited[curr + 1] && out[curr + 1] >= 24) { visited[curr + 1] = 1; queue[tail++] = curr + 1; }
                if (cy > 0 && !visited[curr - w] && out[curr - w] >= 24) { visited[curr - w] = 1; queue[tail++] = curr - w; }
                if (cy + 1 < h && !visited[curr + w] && out[curr + w] >= 24) { visited[curr + w] = 1; queue[tail++] = curr + w; }
            }

            if (comp.length < minArea) {
                for (let k = 0; k < comp.length; k++) {
                    out[comp[k]] = 0;
                }
            }
        }
        return out;
    }

    let cachedImglyRemoveBg = null;

    async function loadImglyRemoveBackground(onProgress) {
        if (typeof cachedImglyRemoveBg === 'function') return cachedImglyRemoveBg;
        const mirrors = [
            'https://esm.sh/@imgly/background-removal@1.4.5',
            'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.4.5/+esm',
            'https://unpkg.com/@imgly/background-removal@1.4.5/dist/browser.mjs'
        ];
        let lastErr = null;
        for (let i = 0; i < mirrors.length; i++) {
            try {
                if (onProgress) onProgress('กำลังเชื่อมต่อ AI Model (เซิร์ฟเวอร์ ' + (i + 1) + '/' + mirrors.length + ')...', 28 + i * 4);
                const mod = await Promise.race([
                    import(mirrors[i]),
                    new Promise(function (_, reject) {
                        setTimeout(function () { reject(new Error('AI_CDN_TIMEOUT')); }, 25000);
                    })
                ]);
                const fn = mod.removeBackground || (mod.default && mod.default.removeBackground);
                if (typeof fn === 'function') {
                    cachedImglyRemoveBg = fn;
                    return fn;
                }
            } catch (err) {
                lastErr = err;
            }
        }
        throw lastErr || new Error('AI_CDN_UNAVAILABLE');
    }

    // แยกการคำนวณระหว่าง Auto (includeInteriorHoles = false) และ Advance (includeInteriorHoles = true)
    function computeExteriorFloodFillWithBoundary(bgColors, toleranceDist, includeInteriorHoles) {
        const w = state.width;
        const h = state.height;
        const len = w * h;
        const orig = cachedOriginalData;
        const isBg = new Uint8Array(len);
        const maxColorDist = toleranceDist || 56;
        const numColors = bgColors.length;

        const matchesBgColor = function (pIdx) {
            const i = pIdx * 4;
            if (orig[i + 3] < 20) return true;
            if (numColors === 0) return false;
            const r = orig[i];
            const g = orig[i + 1];
            const b = orig[i + 2];
            for (let c = 0; c < numColors; c++) {
                const bg = bgColors[c];
                if (Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) <= maxColorDist) {
                    return true;
                }
            }
            return false;
        };

        // ขั้นที่ 1: ไล่เจาะจากขอบภาพ 4 ด้านเข้ามาชนขอบวัตถุ (Exterior Flood-Fill)
        if (numColors > 0) {
            const queue = new Int32Array(len);
            let head = 0;
            let tail = 0;

            const pushSeed = function (x, y) {
                const p = y * w + x;
                if (!isBg[p] && matchesBgColor(p)) {
                    isBg[p] = 1;
                    queue[tail++] = p;
                }
            };

            for (let x = 0; x < w; x++) {
                pushSeed(x, 0);
                pushSeed(x, h - 1);
            }
            for (let y = 0; y < h; y++) {
                pushSeed(0, y);
                pushSeed(w - 1, y);
            }

            while (head < tail) {
                const curr = queue[head++];
                const cx = curr % w;
                const cy = (curr / w) | 0;

                if (cx > 0) pushSeed(cx - 1, cy);
                if (cx + 1 < w) pushSeed(cx + 1, cy);
                if (cy > 0) pushSeed(cx, cy - 1);
                if (cy + 1 < h) pushSeed(cx, cy + 1);
            }
        } else {
            for (let p = 0; p < len; p++) {
                if (orig[p * 4 + 3] < 20) isBg[p] = 1;
            }
        }

        // ขั้นที่ 2 (เฉพาะโหมด Advance): สแกนเจาะช่องสีพื้นหลังที่ถูกปิดล้อมอยู่ด้านในตัวโลโก้/ตัวอักษร
        if (includeInteriorHoles && numColors > 0) {
            const bg0 = bgColors[0];
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    if (isBg[p]) continue;
                    const i = p * 4;
                    const distToBg = Math.abs(orig[i] - bg0[0]) + Math.abs(orig[i + 1] - bg0[1]) + Math.abs(orig[i + 2] - bg0[2]);
                    if (distToBg <= maxColorDist) {
                        isBg[p] = 1;
                    }
                }
            }
        }

        // ขั้นที่ 3: สร้างแนวขอบรอยต่อ (Boundary Mask) รอบพื้นที่โปร่งใสทั้งหมด (ทั้งรอบนอกและรูด้านในถ้าเป็น Advance)
        let boundary = new Uint8Array(len);
        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const p = row + x;
                if (isBg[p]) continue;
                if (isBg[p - 1] || isBg[p + 1] || isBg[p - w] || isBg[p + w] ||
                    isBg[p - w - 1] || isBg[p - w + 1] || isBg[p + w - 1] || isBg[p + w + 1]) {
                    boundary[p] = 1;
                }
            }
        }

        // ขยายขอบเขตถอดสีพื้นหลังเข้ามา 2 ชั้น เฉพาะบริเวณขอบ Anti-alias ไม่ลามเข้าเนื้อสีโลโก้
        for (let step = 0; step < 2; step++) {
            const nextB = new Uint8Array(boundary);
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    if (isBg[p] || boundary[p]) continue;
                    if (boundary[p - 1] || boundary[p + 1] || boundary[p - w] || boundary[p + w]) {
                        nextB[p] = 1;
                    }
                }
            }
            boundary = nextB;
        }

        const outAlpha = new Uint8ClampedArray(len);
        for (let p = 0; p < len; p++) {
            outAlpha[p] = isBg[p] ? 0 : orig[p * 4 + 3];
        }

        return {
            alpha: outAlpha,
            boundary: boundary
        };
    }

    // รวมผลลัพธ์จาก AI Model (สำหรับภาพถ่าย) เข้ากับการเจาะรูด้านในสำหรับโหมด Advance
    function combineAiMaskWithInteriorHoles(aiAlpha, bgColors, toleranceDist) {
        const w = state.width;
        const h = state.height;
        const len = w * h;
        const orig = cachedOriginalData;
        const maxColorDist = toleranceDist || 56;
        const bg0 = (bgColors && bgColors.length > 0) ? bgColors[0] : [255, 255, 255];

        const outAlpha = new Uint8ClampedArray(aiAlpha);
        const isBg = new Uint8Array(len);
        for (let p = 0; p < len; p++) {
            if (outAlpha[p] < 20) isBg[p] = 1;
        }

        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const p = row + x;
                if (isBg[p]) continue;
                const i = p * 4;
                const distToBg = Math.abs(orig[i] - bg0[0]) + Math.abs(orig[i + 1] - bg0[1]) + Math.abs(orig[i + 2] - bg0[2]);
                if (distToBg <= maxColorDist) {
                    isBg[p] = 1;
                    outAlpha[p] = 0;
                }
            }
        }

        let boundary = new Uint8Array(len);
        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const p = row + x;
                if (isBg[p]) continue;
                if (isBg[p - 1] || isBg[p + 1] || isBg[p - w] || isBg[p + w]) {
                    boundary[p] = 1;
                }
            }
        }
        for (let step = 0; step < 2; step++) {
            const nextB = new Uint8Array(boundary);
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    if (isBg[p] || boundary[p]) continue;
                    if (boundary[p - 1] || boundary[p + 1] || boundary[p - w] || boundary[p + w]) {
                        nextB[p] = 1;
                    }
                }
            }
            boundary = nextB;
        }

        return {alpha: outAlpha, boundary: boundary};
    }

    function applyGuidedEdgeAlphaSmoothing(alphaArr, w, h) {
        const out = new Uint8ClampedArray(alphaArr);
        for (let y = 1; y < h - 1; y++) {
            const row = y * w;
            for (let x = 1; x < w - 1; x++) {
                const p = row + x;
                const c = alphaArr[p];
                if (c === 0 || c === 255) continue;

                const n = alphaArr[p - w];
                const s = alphaArr[p + w];
                const we = alphaArr[p - 1];
                const ea = alphaArr[p + 1];
                const nw = alphaArr[p - w - 1];
                const ne = alphaArr[p - w + 1];
                const sw = alphaArr[p + w - 1];
                const se = alphaArr[p + w + 1];

                const diag1 = Math.abs(nw - se);
                const diag2 = Math.abs(ne - sw);
                const hv = Math.abs(n - s) + Math.abs(we - ea);

                let smoothed;
                if (diag1 < diag2 && diag1 < hv * 0.7) {
                    smoothed = (nw + 2 * c + se) * 0.25;
                } else if (diag2 < diag1 && diag2 < hv * 0.7) {
                    smoothed = (ne + 2 * c + sw) * 0.25;
                } else {
                    smoothed = (4 * c + 2 * (n + s + we + ea) + (nw + ne + sw + se)) / 16;
                }
                out[p] = clamp(Math.round(smoothed), 0, 255);
            }
        }
        return out;
    }

    async function runSupersampledWorkerExtraction(baseAlpha, boundaryMask, globalMode, unmixRange, bgRgb, onProgress) {
        const w = state.width;
        const h = state.height;
        const len = w * h;
        const use2xSupersample = (w * 2 <= 3200 && h * 2 <= 3200);
        const ssW = use2xSupersample ? w * 2 : w;
        const ssH = use2xSupersample ? h * 2 : h;

        let ssOrigData = cachedOriginalData;
        if (use2xSupersample) {
            const ssOrigC = document.createElement('canvas');
            ssOrigC.width = ssW;
            ssOrigC.height = ssH;
            const ssOrigCtx = ssOrigC.getContext('2d', {willReadFrequently: true});
            ssOrigCtx.imageSmoothingEnabled = true;
            ssOrigCtx.imageSmoothingQuality = 'high';
            ssOrigCtx.drawImage(originalCanvas, 0, 0, ssW, ssH);
            ssOrigData = ssOrigCtx.getImageData(0, 0, ssW, ssH).data;
        }

        if (window.BgRemoverWorker && window.BgRemoverWorker.isAvailable()) {
                    const origCopy = new Uint8ClampedArray(cachedOriginalData);
            const ssOrigCopy = use2xSupersample ? new Uint8ClampedArray(ssOrigData) : new Uint8ClampedArray(origCopy);
            const baseCopy = new Uint8ClampedArray(baseAlpha);
            const boundCopy = boundaryMask ? new Uint8Array(boundaryMask) : new Uint8Array(len);

                    const res = await window.BgRemoverWorker.runJob(
                    {
                        type: 'SUPERSAMPLE_EXTRACT',
                                                w: w,
                        h: h,
                        ssW: ssW,
                        ssH: ssH,
                        use2xSupersample: use2xSupersample,
                        origData: origCopy,
                        ssOrigData: ssOrigCopy,
                        baseAlpha: baseCopy,
                        boundaryMask: boundCopy,
                        globalMode: globalMode,
                        unmixRange: unmixRange,
                        bgRgb: bgRgb
                    },
                    [origCopy.buffer, ssOrigCopy.buffer, baseCopy.buffer, boundCopy.buffer]
                , onProgress);

            processedColorCanvas.width = w;
            processedColorCanvas.height = h;
            const pImg = processedColorCtx.createImageData(w, h);
            pImg.data.set(res.pData);
            processedColorCtx.putImageData(pImg, 0, 0);
            hasProcessedColorLayer = true;
            return res.outAlpha;
        }

        // Fallback บน Main Thread หากเบราว์เซอร์บล็อก Blob Worker
        const out = new Uint8ClampedArray(len);
        const pImg = processedColorCtx.createImageData(w, h);
        const pData = pImg.data;
        const bgR = globalMode ? 255 : bgRgb[0];
        const bgG = globalMode ? 255 : bgRgb[1];
        const bgB = globalMode ? 255 : bgRgb[2];
        const denomR = Math.max(bgR, 255 - bgR, 1);
        const denomG = Math.max(bgG, 255 - bgG, 1);
        const denomB = Math.max(bgB, 255 - bgB, 1);
        const cutThreshold = clamp(0.05 + (unmixRange / 100) * 0.18, 0.04, 0.25);
        const fullOpaqueThreshold = clamp(0.28 + (unmixRange / 100) * 0.24, 0.25, 0.55);

        for (let p = 0, i = 0; p < len; p++, i += 4) {
            const srcA = baseAlpha[p];
            const r = cachedOriginalData[i];
            const g = cachedOriginalData[i + 1];
            const b = cachedOriginalData[i + 2];
            pData[i] = r;
            pData[i + 1] = g;
            pData[i + 2] = b;
            pData[i + 3] = 255;

            if (srcA === 0) {
                out[p] = 0;
                continue;
            }
            const shouldProcess = globalMode || (boundaryMask && boundaryMask[p] === 1);
            if (!shouldProcess) {
                out[p] = srcA;
                continue;
            }
            const diff = Math.max(
                Math.abs(r - bgR) / denomR,
                Math.abs(g - bgG) / denomG,
                Math.abs(b - bgB) / denomB
            );
            if (diff <= cutThreshold) {
                out[p] = 0;
            } else if (diff >= fullOpaqueThreshold) {
                out[p] = srcA;
            } else {
                const t = (diff - cutThreshold) / Math.max(0.05, fullOpaqueThreshold - cutThreshold);
                const smoothT = t * t * (3 - 2 * t);
                out[p] = Math.round((srcA / 255) * smoothT * 255);
            }
        }

        processedColorCanvas.width = w;
        processedColorCanvas.height = h;
        processedColorCtx.putImageData(pImg, 0, 0);
        hasProcessedColorLayer = true;
        return applyGuidedEdgeAlphaSmoothing(out, w, h);
    }

    function getActiveAiBasePair() {
        if (state.aiMode === 'advance' && aiBaseAlphaAdvance) {
            return {base: aiBaseAlphaAdvance, bound: aiBoundaryMaskAdvance};
        }
        if (aiBaseAlphaAuto) {
            return {base: aiBaseAlphaAuto, bound: aiBoundaryMaskAuto};
        }
        return null;
    }

    async function rebuildAiCutoutFromStoredBase(recordHistory, onProgress) {
        if (aiDataWidth !== state.width || aiDataHeight !== state.height) return;
        const pair = getActiveAiBasePair();
        if (!pair || !pair.base) return;

        const token = ++liveMattingJobToken;
        const unmixedAlpha = await runSupersampledWorkerExtraction(
            pair.base,
            pair.bound,
            false,
            state.unmixRange,
            detectedBgRgb,
            onProgress
        );

        if (token !== liveMattingJobToken) return;

        aiLayerMaskAlpha = new Uint8ClampedArray(unmixedAlpha);
        restoreAlphaChannelToMask(unmixedAlpha);
        state.hasAlphaCutout = true;
        renderCompositeDisplay();

        if (recordHistory) {
            pushMaskSnapshot(true);
        }
    }

    async function runAiAutoCutout(requestedMode) {
        if (state.width === 0) return;
        const mode = requestedMode === 'advance' ? 'advance' : 'auto';

        state.aiMode = mode;
        updateAiModeButtonsUI();

        // หากวิเคราะห์ภาพนี้ไว้แล้ว สลับโหมด Auto <-> Advance ได้ทันทีในเสี้ยววินาที
        if (aiDataWidth === state.width && aiDataHeight === state.height && aiBaseAlphaAuto && aiBaseAlphaAdvance) {
            await rebuildAiCutoutFromStoredBase(true);
            showToast(
                mode === 'advance'
                    ? 'สลับเป็น Advance: ลบพื้นหลัง + เจาะรูในโลโก้ทั้งหมดแล้ว'
                    : 'สลับเป็น Auto: ลบเฉพาะพื้นหลังรอบนอก (เก็บสีขาวด้านใน)',
                'success'
            );
            return;
        }

        const btnAuto = $('btnRunAiAuto');
        const btnAdv = $('btnRunAiAdvance');
        const card = $('aiProgressCard');
        const pText = $('aiProgressText');
        const pPct = $('aiProgressPct');
        const pBar = $('aiProgressBar');

        if (btnAuto) btnAuto.disabled = true;
        if (btnAdv) btnAdv.disabled = true;
        if (card) card.classList.remove('hidden');

        const updateProgress = function (label, pct) {
            if (pText) pText.textContent = label;
            if (pPct) pPct.textContent = pct + '%';
            if (pBar) pBar.style.width = pct + '%';
        };

        try {
            updateProgress('กำลังวิเคราะห์พื้นหลังและโครงสร้างขอบ...', 18);
            await new Promise(function (r) {setTimeout(r, 20);});

            const w = state.width;
            const h = state.height;
            const len = w * h;
            const prevMaskAlpha = extractAlphaChannelFromMask();
            const shouldCombinePrev = Boolean(state.aiCombineWithMask && state.hasAlphaCutout);
            const selInfo = state.selectMask.hasAnyPaint ? getFeatheredSelectionInfo() : null;
            const hasSel = Boolean(selInfo && selInfo.count > 0);
            const selBehavior = hasSel ? state.aiSelectionBehavior : 'none';
            const isRoiMode = hasSel && (selBehavior === 'inside' || selBehavior === 'inside_crop');

            // เตรียมภาพต้นทาง (เต็มภาพ หรือครอปเฉพาะกรอบที่เลือกแบบมีระยะเผื่อขอบ ROI Focus)
            let workCanvasSrc = originalCanvas;
            let workOrigData = cachedOriginalData;
            let cropX = 0, cropY = 0, cropW = w, cropH = h;

            if (isRoiMode) {
                const roiW = selInfo.maxX - selInfo.minX + 1;
                const roiH = selInfo.maxY - selInfo.minY + 1;
                const pad = Math.round(clamp(Math.min(roiW, roiH) * 0.16, 20, 96));
                cropX = Math.max(0, selInfo.minX - pad);
                cropY = Math.max(0, selInfo.minY - pad);
                cropW = Math.min(w - cropX, (selInfo.maxX + pad) - cropX + 1);
                cropH = Math.min(h - cropY, (selInfo.maxY + pad) - cropY + 1);

                const roiC = document.createElement('canvas');
                roiC.width = cropW;
                roiC.height = cropH;
                const rCtx = roiC.getContext('2d', { willReadFrequently: true });
                rCtx.drawImage(originalCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
                workCanvasSrc = roiC;
                workOrigData = rCtx.getImageData(0, 0, cropW, cropH).data;
                updateProgress('โฟกัส AI เฉพาะพื้นที่เลือก (' + cropW + ' × ' + cropH + ' px)...', 22);
            }

            const workLen = cropW * cropH;
            const analysis = analyzeUniformBorderFromData(workOrigData, cropW, cropH);
            detectedBgRgb = analysis.primaryBg;

            const autoRes = computeFloodFillOnBuffer(workOrigData, cropW, cropH, analysis.bgColors, 56, false);
            const advRes = computeFloodFillOnBuffer(workOrigData, cropW, cropH, analysis.bgColors, 56, true);

            let roiAutoAlpha = autoRes.alpha;
            let roiAutoBound = autoRes.boundary;
            let roiAdvAlpha = advRes.alpha;
            let roiAdvBound = advRes.boundary;

            const shouldRunNeural =
                state.aiEnginePref === 'neural' ||
                (state.aiEnginePref === 'auto' && !analysis.isGraphic && state.sourceTransparentRatio < 0.25);

            let usedEngine = 'graphic';
            let neuralErrorMsg = '';

            if (shouldRunNeural) {
                try {
                    const removeBackground = await loadImglyRemoveBackground(updateProgress);
                    updateProgress(
                        isRoiMode
                            ? 'Neural AI กำลังวิเคราะห์เฉพาะในพื้นที่เลือก...'
                            : 'กำลังดาวน์โหลดและประมวลผล Neural AI (ครั้งแรกอาจใช้เวลา 10–30 วิ)...',
                        40
                    );
                    const imgBlob = await new Promise(function (resolve) {
                        workCanvasSrc.toBlob(resolve, 'image/png');
                    });
                    const resultBlob = await Promise.race([
                        removeBackground(imgBlob, {
                            progress: function (key, current, total) {
                                if (total > 0) {
                                    const pct = Math.min(82, Math.round(42 + (current / total) * 40));
                                    const phase = String(key || '').includes('fetch') ? 'กำลังดาวน์โหลด AI Model...' : 'AI กำลังแยกวัตถุและเส้นขอบ...';
                                    updateProgress(phase, pct);
                                }
                            }
                        }),
                        new Promise(function (_, reject) {
                            setTimeout(function () { reject(new Error('AI_INFER_TIMEOUT')); }, 90000);
                        })
                    ]);
                    const resImg = await loadImageFromBlob(resultBlob);
                    const tempC = document.createElement('canvas');
                    tempC.width = cropW;
                    tempC.height = cropH;
                    const tCtx = tempC.getContext('2d');
                    tCtx.drawImage(resImg, 0, 0, cropW, cropH);
                    const aiData = tCtx.getImageData(0, 0, cropW, cropH).data;
                    const aiAlpha = new Uint8ClampedArray(workLen);
                    for (let p = 0, i = 3; p < workLen; p++, i += 4) {
                        aiAlpha[p] = aiData[i];
                    }

                    roiAutoAlpha = aiAlpha;
                    roiAutoBound = new Uint8Array(workLen);

                    const combinedAdv = combineAiMaskWithInteriorHolesOnBuffer(workOrigData, cropW, cropH, aiAlpha, analysis.bgColors, 56);
                    roiAdvAlpha = combinedAdv.alpha;
                    roiAdvBound = combinedAdv.boundary;
                    usedEngine = 'neural';
                } catch (aiErr) {
                    console.warn('Neural AI fallback to Color Matting:', aiErr);
                    usedEngine = 'fallback';
                    neuralErrorMsg = (aiErr && aiErr.message) ? aiErr.message : 'CDN blocked/offline';
                    roiAutoAlpha = removeTinyMaskIslands(roiAutoAlpha, cropW, cropH, 0.0006);
                    roiAdvAlpha = removeTinyMaskIslands(roiAdvAlpha, cropW, cropH, 0.0006);
                }
            } else {
                roiAutoAlpha = removeTinyMaskIslands(roiAutoAlpha, cropW, cropH, 0.00015);
                roiAdvAlpha = removeTinyMaskIslands(roiAdvAlpha, cropW, cropH, 0.00015);
            }

            // ประกอบผลลัพธ์กลับเข้ากับภาพเต็ม + กฎเชื่อมพื้นที่เลือก (Global Selection & Combine Mask)
            let finalAutoAlpha = new Uint8ClampedArray(len);
            let finalAutoBound = new Uint8Array(len);
            let finalAdvAlpha = new Uint8ClampedArray(len);
            let finalAdvBound = new Uint8Array(len);

            if (isRoiMode) {
                const fullRoiAuto = new Uint8ClampedArray(len);
                const fullRoiAutoBound = new Uint8Array(len);
                const fullRoiAdv = new Uint8ClampedArray(len);
                const fullRoiAdvBound = new Uint8Array(len);

                for (let ry = 0; ry < cropH; ry++) {
                    const dstRow = (cropY + ry) * w + cropX;
                    const srcRow = ry * cropW;
                    for (let rx = 0; rx < cropW; rx++) {
                        const dp = dstRow + rx;
                        const sp = srcRow + rx;
                        fullRoiAuto[dp] = roiAutoAlpha[sp];
                        fullRoiAutoBound[dp] = roiAutoBound[sp];
                        fullRoiAdv[dp] = roiAdvAlpha[sp];
                        fullRoiAdvBound[dp] = roiAdvBound[sp];
                    }
                }

                const selAlpha = selInfo.alpha;
                for (let p = 0; p < len; p++) {
                    const s = selAlpha[p] / 255;
                    if (s <= 0) {
                        if (selBehavior === 'inside_crop') {
                            finalAutoAlpha[p] = 0;
                            finalAdvAlpha[p] = 0;
                        } else {
                            finalAutoAlpha[p] = prevMaskAlpha[p];
                            finalAdvAlpha[p] = prevMaskAlpha[p];
                        }
                        finalAutoBound[p] = 0;
                        finalAdvBound[p] = 0;
                    } else {
                        const tAuto = shouldCombinePrev ? Math.min(prevMaskAlpha[p], fullRoiAuto[p]) : fullRoiAuto[p];
                        const tAdv = shouldCombinePrev ? Math.min(prevMaskAlpha[p], fullRoiAdv[p]) : fullRoiAdv[p];
                        if (selBehavior === 'inside_crop') {
                            finalAutoAlpha[p] = Math.round(tAuto * s);
                            finalAdvAlpha[p] = Math.round(tAdv * s);
                        } else {
                            finalAutoAlpha[p] = Math.round(prevMaskAlpha[p] * (1 - s) + tAuto * s);
                            finalAdvAlpha[p] = Math.round(prevMaskAlpha[p] * (1 - s) + tAdv * s);
                        }
                        finalAutoBound[p] = fullRoiAutoBound[p];
                        finalAdvBound[p] = fullRoiAdvBound[p];
                    }
                }
            } else {
                finalAutoAlpha.set(roiAutoAlpha);
                finalAutoBound.set(roiAutoBound);
                finalAdvAlpha.set(roiAdvAlpha);
                finalAdvBound.set(roiAdvBound);

                if (shouldCombinePrev) {
                    for (let p = 0; p < len; p++) {
                        if (prevMaskAlpha[p] < finalAutoAlpha[p]) {
                            finalAutoAlpha[p] = prevMaskAlpha[p];
                            if (prevMaskAlpha[p] === 0) finalAutoBound[p] = 0;
                        }
                        if (prevMaskAlpha[p] < finalAdvAlpha[p]) {
                            finalAdvAlpha[p] = prevMaskAlpha[p];
                            if (prevMaskAlpha[p] === 0) finalAdvBound[p] = 0;
                        }
                    }
                }

                if (hasSel && selBehavior === 'protect') {
                    const selAlpha = selInfo.alpha;
                    for (let p = 0; p < len; p++) {
                        if (selAlpha[p] > 0) {
                            finalAutoAlpha[p] = Math.max(finalAutoAlpha[p], selAlpha[p]);
                            finalAdvAlpha[p] = Math.max(finalAdvAlpha[p], selAlpha[p]);
                            finalAutoBound[p] = 0;
                            finalAdvBound[p] = 0;
                        }
                    }
                }
            }

            state.aiLastEngineUsed = usedEngine;
            updateAiModeButtonsUI();

            updateProgress('Web Worker กำลังสกัดขอบ 2x Supersampling...', 85);
            aiBaseAlphaAuto = finalAutoAlpha;
            aiBoundaryMaskAuto = finalAutoBound;
            aiBaseAlphaAdvance = finalAdvAlpha;
            aiBoundaryMaskAdvance = finalAdvBound;
            aiDataWidth = w;
            aiDataHeight = h;

            await rebuildAiCutoutFromStoredBase(true, function (pct) {
                updateProgress('Web Worker กำลังเก็บรายละเอียดขอบ...', pct);
            });

            updateProgress('เสร็จสมบูรณ์!', 100);
            const scopeNote = hasSel
                ? (selBehavior === 'inside' ? ' (เฉพาะในกรอบเลือก)'
                    : (selBehavior === 'inside_crop' ? ' (ในกรอบเลือก + ตัดนอกกรอบ)' : ' (ล็อกเก็บพื้นที่เลือกไว้)'))
                : '';

            if (usedEngine === 'fallback') {
                showToast('โหลด Neural AI ไม่ได้ (' + neuralErrorMsg + ') — ใช้ Color Matting' + scopeNote, 'error');
            } else if (usedEngine === 'neural') {
                showToast(
                    (mode === 'advance' ? 'Neural AI (Advance)' : 'Neural AI (Auto)') + scopeNote + ' เรียบร้อย',
                    'success'
                );
            } else {
                showToast(
                    (mode === 'advance' ? 'Logo 2x (Advance)' : 'Logo 2x (Auto)') + scopeNote + ' เรียบร้อย',
                    'success'
                );
            }
        } catch (err) {
            console.error('AI Cutout Error:', err);
            showToast('เกิดข้อผิดพลาดในการลบพื้นหลัง', 'error');
        } finally {
            if (btnAuto) btnAuto.disabled = false;
            if (btnAdv) btnAdv.disabled = false;
            setTimeout(function () {
                if (card) card.classList.add('hidden');
            }, 900);
        }
    }

    function onUnmixRangeChange(val) {
        state.unmixRange = clamp(parseInt(val, 10) || 0, 0, 100);
        $('unmixRangeLabel').textContent = String(state.unmixRange);

        if (aiDataWidth === state.width && aiDataHeight === state.height && getActiveAiBasePair()) {
            if (unmixDebounceTimer) clearTimeout(unmixDebounceTimer);
            unmixDebounceTimer = setTimeout(function () {
                rebuildAiCutoutFromStoredBase(false);
            }, 90);
        }
    }

    function onUnmixRangeCommit() {
        if (aiDataWidth === state.width && aiDataHeight === state.height && getActiveAiBasePair()) {
            pushMaskSnapshot(true);
        }
    }

    function onAiEdgeFeatherChange(val) {
        state.aiEdgeFeather = clamp(parseInt(val, 10) || 0, 0, 8);
        $('aiEdgeFeatherLabel').textContent = state.aiEdgeFeather + 'px';
        renderCompositeDisplay();
    }

    function updateHolePunchButtonUI() {
        const btn = $('btnHolePunchToggle');
        const txt = $('btnHolePunchText');
        if (!btn || !txt) return;
        btn.classList.toggle('bg-btn-outline-active', state.isHolePunchActive);
        txt.textContent = state.isHolePunchActive
            ? 'กำลังเปิดเจาะรู (คลิกในช่องว่างบนภาพ)'
            : 'เจาะรูเฉพาะจุด (1-Click Hole Punch)';
    }

    function toggleHolePunchMode() {
        state.isHolePunchActive = !state.isHolePunchActive;
        updateHolePunchButtonUI();
        const canvas = $('mainCompositeCanvas');
        if (canvas && state.tool === 'ai') {
            canvas.style.cursor = state.isHolePunchActive ? 'crosshair' : 'default';
        }
        if (state.isHolePunchActive) {
            showToast('คลิก 1 ทีในช่องว่างที่ถูกปิดล้อม (เช่น รูตัว P หรือกรอบ APEX) เพื่อเจาะรูเฉพาะจุด', 'info');
        }
    }

    function punchHoleAtPoint(pt) {
        const w = state.width;
        const h = state.height;
        const len = w * h;
        const sx = clamp(Math.round(pt.x), 0, w - 1);
        const sy = clamp(Math.round(pt.y), 0, h - 1);
        const startIdx = sy * w + sx;

        const orig = cachedOriginalData;
        const alphaArr = extractAlphaChannelFromMask();
        if (alphaArr[startIdx] < 30) {
            showToast('บริเวณนี้โปร่งใสอยู่แล้ว กรุณาคลิกตรงพื้นที่สีขาวที่ต้องการเจาะ', 'info');
            return;
        }

        const selData = state.selectMask.hasAnyPaint ? selectionMaskCtx.getImageData(0, 0, w, h).data : null;
        if (selData && selData[startIdx * 4 + 3] < 20) {
            showToast('กรุณาคลิกเจาะรูภายในกรอบพื้นที่เลือก (หรือกด Ctrl+D เพื่อยกเลิกกรอบ)', 'info');
            return;
        }

        const sr = orig[startIdx * 4];
        const sg = orig[startIdx * 4 + 1];
        const sb = orig[startIdx * 4 + 2];

        const regionMask = new Uint8Array(len);
        const queue = new Int32Array(len);
        let head = 0;
        let tail = 0;

        regionMask[startIdx] = 1;
        queue[tail++] = startIdx;

        while (head < tail) {
            const curr = queue[head++];
            const cx = curr % w;
            const cy = (curr / w) | 0;

            const checkNeighbor = function (nIdx) {
                if (regionMask[nIdx] || alphaArr[nIdx] < 30) return;
                if (selData && selData[nIdx * 4 + 3] < 20) return;
                const ni = nIdx * 4;
                const dist = Math.abs(orig[ni] - sr) + Math.abs(orig[ni + 1] - sg) + Math.abs(orig[ni + 2] - sb);
                if (dist <= 115) {
                    regionMask[nIdx] = 1;
                    queue[tail++] = nIdx;
                }
            };

            if (cx > 0) checkNeighbor(curr - 1);
            if (cx + 1 < w) checkNeighbor(curr + 1);
            if (cy > 0) checkNeighbor(curr - w);
            if (cy + 1 < h) checkNeighbor(curr + w);
        }

        let expandedMask = new Uint8Array(regionMask);
        for (let step = 0; step < 3; step++) {
            const nextExp = new Uint8Array(expandedMask);
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    if (expandedMask[p]) continue;
                    if (expandedMask[p - 1] || expandedMask[p + 1] || expandedMask[p - w] || expandedMask[p + w]) {
                        nextExp[p] = 1;
                    }
                }
            }
            expandedMask = nextExp;
        }

        const denomR = Math.max(sr, 255 - sr, 1);
        const denomG = Math.max(sg, 255 - sg, 1);
        const denomB = Math.max(sb, 255 - sb, 1);
        const rangeScale = 1.0 + (state.unmixRange / 36) * 0.95;
        const whiteCutThreshold = clamp(0.08 + (state.unmixRange / 100) * 0.25, 0.05, 0.36);

        const pImg = processedColorCtx.getImageData(0, 0, w, h);
        const pData = pImg.data;

        for (let p = 0, i = 0; p < len; p++, i += 4) {
            if (!expandedMask[p]) continue;
            const r = orig[i];
            const g = orig[i + 1];
            const b = orig[i + 2];
            const rawAlphaNorm = Math.max(
                Math.abs(r - sr) / denomR,
                Math.abs(g - sg) / denomG,
                Math.abs(b - sb) / denomB
            );

            if (rawAlphaNorm <= whiteCutThreshold) {
                alphaArr[p] = 0;
            } else {
                const scaledAlpha = clamp((rawAlphaNorm - whiteCutThreshold) * rangeScale / Math.max(0.15, 1 - whiteCutThreshold), 0, 1);
                alphaArr[p] = Math.round((alphaArr[p] / 255) * scaledAlpha * 255);
                if (scaledAlpha >= 0.28) {
                    pData[i] = clamp(Math.round((r - (1 - scaledAlpha) * sr) / scaledAlpha), 0, 255);
                    pData[i + 1] = clamp(Math.round((g - (1 - scaledAlpha) * sg) / scaledAlpha), 0, 255);
                    pData[i + 2] = clamp(Math.round((b - (1 - scaledAlpha) * sb) / scaledAlpha), 0, 255);
                }
            }
        }

        processedColorCtx.putImageData(pImg, 0, 0);
        hasProcessedColorLayer = true;

        if (aiLayerMaskAlpha && aiLayerMaskAlpha.length === len) {
            aiLayerMaskAlpha = new Uint8ClampedArray(alphaArr);
        }
        restoreAlphaChannelToMask(alphaArr);
        pushMaskSnapshot(true);
        renderCompositeDisplay();
        showToast('เจาะรูเฉพาะจุดด้วย Inverse Alpha Matting เรียบร้อย', 'success');
    }

    // =================================================================
    // 8. 2X CRISP LOGO UPSCALER
    // =================================================================
    async function upscaleLogo2x() {
        if (state.width === 0) return;
        if (state.width * 2 > 4096 || state.height * 2 > 4096) {
            showToast('ภาพมีความละเอียดสูงมากแล้ว (จำกัดสูงสุด 4096px)', 'info');
            return;
        }

        const btn = $('btnUpscaleLogo2x');
        if (btn) btn.disabled = true;
        showToast('กำลังขยายภาพ 2x และเกลี่ยเส้นขอบคมระดับเวกเตอร์...', 'info');
        await new Promise(function (r) {setTimeout(r, 25);});

        try {
            const oldW = state.width;
            const oldH = state.height;
            const newW = oldW * 2;
            const newH = oldH * 2;

            const scaleCanvasHighQuality = function (srcCanvas) {
                const dst = document.createElement('canvas');
                dst.width = newW;
                dst.height = newH;
                const ctx = dst.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(srcCanvas, 0, 0, newW, newH);
                return dst;
            };

            const upOrig = scaleCanvasHighQuality(originalCanvas);
            const upProc = scaleCanvasHighQuality(getActiveRgbCanvas());
            const upMask = scaleCanvasHighQuality(maskCanvas);

            const pCtx = upProc.getContext('2d', {willReadFrequently: true});
            const pImg = pCtx.getImageData(0, 0, newW, newH);
            const pData = pImg.data;
            const copyRgb = new Uint8ClampedArray(pData);
            const sharpAmount = 0.45;

            for (let y = 1; y < newH - 1; y++) {
                const row = y * newW;
                for (let x = 1; x < newW - 1; x++) {
                    const idx = (row + x) * 4;
                    const upIdx = ((y - 1) * newW + x) * 4;
                    const dnIdx = ((y + 1) * newW + x) * 4;
                    const ltIdx = (row + x - 1) * 4;
                    const rtIdx = (row + x + 1) * 4;

                    for (let c = 0; c < 3; c++) {
                        const center = copyRgb[idx + c];
                        const avg = (copyRgb[upIdx + c] + copyRgb[dnIdx + c] + copyRgb[ltIdx + c] + copyRgb[rtIdx + c]) * 0.25;
                        const sharpened = center + (center - avg) * sharpAmount;
                        pData[idx + c] = clamp(Math.round(sharpened), 0, 255);
                    }
                }
            }
            pCtx.putImageData(pImg, 0, 0);

            const mCtx = upMask.getContext('2d', {willReadFrequently: true});
            const mImg = mCtx.getImageData(0, 0, newW, newH);
            const mData = mImg.data;
            const rawUpAlpha = new Uint8ClampedArray(newW * newH);
            for (let i = 0, p = 0; i < mData.length; i += 4, p++) {
                rawUpAlpha[p] = mData[i + 3];
            }

            const guidedAlpha = applyGuidedEdgeAlphaSmoothing(
                blurAlphaChannel(rawUpAlpha, newW, newH, 1),
                newW,
                newH
            );
            const finalUpAlpha = new Uint8ClampedArray(newW * newH);

            for (let i = 0, p = 0; i < mData.length; i += 4, p++) {
                const a = guidedAlpha[p] / 255;
                let crispA;
                if (a <= 0.12) {
                    crispA = 0;
                } else if (a >= 0.88) {
                    crispA = 1;
                } else {
                    const t = (a - 0.12) / 0.76;
                    crispA = t * t * (3 - 2 * t);
                }
                const finalA = Math.round(crispA * 255);
                mData[i] = 255;
                mData[i + 1] = 255;
                mData[i + 2] = 255;
                mData[i + 3] = finalA;
                finalUpAlpha[p] = finalA;
            }
            mCtx.putImageData(mImg, 0, 0);

            state.width = newW;
            state.height = newH;
            clearStoredAiCaches();
            aiLayerMaskAlpha = finalUpAlpha;

            originalCanvas.width = newW;
            originalCanvas.height = newH;
            originalCtx.drawImage(upOrig, 0, 0);
            cachedOriginalData = originalCtx.getImageData(0, 0, newW, newH).data;
            buildSobelEdgeMap();

            processedColorCanvas.width = newW;
            processedColorCanvas.height = newH;
            processedColorCtx.drawImage(upProc, 0, 0);
            hasProcessedColorLayer = true;

            maskCanvas.width = newW;
            maskCanvas.height = newH;
            maskCtx.drawImage(upMask, 0, 0);

            selectionMaskCanvas.width = newW;
            selectionMaskCanvas.height = newH;
            selectionMaskCtx.clearRect(0, 0, newW, newH);
            state.selectMask.hasAnyPaint = false;
            syncSelectionMaskOverlay();

            clearAllPaths(false);
            syncCanvasDimensionsToDOM();
            setZoomLevel(state.zoom * 0.5);
            pushMaskSnapshot(true);
            renderCompositeDisplay();

            showToast('ขยายความคมชัดโลโก้ 2x สำเร็จ (' + newW + ' × ' + newH + ' px)', 'success');
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    // =================================================================
    // 9. HYBRID PATH CUTOUT (CLOSED-LOOP RDP + AUTO-BEZIER)
    // =================================================================
    function setPathScopeMode(scope) {
        state.path.scope = scope === 'multi' ? 'multi' : 'single';
        const btnS = $('pathScope_single');
        const btnM = $('pathScope_multi');
        const badge = $('pathScopeBadge');

        if (btnS && btnM) {
            btnS.classList.toggle('is-active', state.path.scope === 'single');
            btnM.classList.toggle('is-active', state.path.scope === 'multi');
            if (badge) badge.textContent = state.path.scope === 'single' ? '1 วงต่อรอบ' : 'รวมหลายวงได้';
        }

        if (state.path.scope === 'single' && state.path.paths.length > 1) {
            const keepIdx = clamp(state.path.activePathIndex, 0, state.path.paths.length - 1);
            state.path.paths = [state.path.paths[keepIdx]];
            state.path.activePathIndex = 0;
        }

        drawPathOverlay();
        syncPathUiState();
    }

    function setPathMode(mode) {
        state.path.mode = mode;
        ['freehand', 'magnetic', 'polygonal'].forEach(function (m) {
            const btn = $('pathMode_' + m);
            if (btn) btn.classList.toggle('is-active', m === mode);
        });

        if (state.path.draftPoints.length > 0) {
            state.path.draftPoints = [];
            state.path.isDrawingFreehand = false;
            state.path.hoverPoint = null;
            drawPathOverlay();
            syncPathUiState();
        }

        const hintBox = $('pathModeHintBox');
        if (hintBox) {
            if (mode === 'freehand') {
                hintBox.innerHTML = '<p style="margin:0"><strong>เส้นอิสระ:</strong> ลากเส้นลื่น ๆ รอบวัตถุ ระบบจะจัดจุดดัดโค้งสมมาตรให้อัตโนมัติ</p>';
            } else if (mode === 'magnetic') {
                hintBox.innerHTML = '<p style="margin:0"><strong>แม่เหล็ก:</strong> คลิกวางจุดแรกแล้วลากเลาะตามขอบวัตถุ เส้นจะดูดติดขอบคมอัตโนมัติ (กด <strong>Backspace</strong> ถอยจุดได้)</p>';
            } else {
                hintBox.innerHTML = '<p style="margin:0"><strong>เส้นตรง:</strong> คลิกวางจุดทีละมุมตามขอบวัตถุ คลิกจุดเริ่มต้นหรือกดปุ่ม <strong>ปิดเส้น</strong> เพื่อยืนยัน</p>';
            }
        }
    }

    function getSegmentIntersection(a1, a2, b1, b2) {
        const dax = a2.x - a1.x;
        const day = a2.y - a1.y;
        const dbx = b2.x - b1.x;
        const dby = b2.y - b1.y;
        const denom = dax * dby - day * dbx;
        if (Math.abs(denom) < 1e-6) return null;

        const s = ((b1.x - a1.x) * dby - (b1.y - a1.y) * dbx) / denom;
        const t = ((b1.x - a1.x) * day - (b1.y - a1.y) * dax) / denom;

        if (s >= 0 && s <= 1 && t >= 0 && t <= 1) {
            return {x: a1.x + s * dax, y: a1.y + s * day};
        }
        return null;
    }

    function checkAndTrimSelfIntersection(pts, newPt) {
        const n = pts.length;
        if (n < 14) return null;
        const lastPt = pts[n - 1];

        for (let i = 0; i < n - 8; i++) {
            const hit = getSegmentIntersection(pts[i], pts[i + 1], lastPt, newPt);
            if (hit) {
                const trimmedLoop = [{x: hit.x, y: hit.y, cx: null, cy: null}]
                    .concat(pts.slice(i + 1));
                const loopArea = computePolygonArea(trimmedLoop);
                if (trimmedLoop.length >= 10 && loopArea > 280) {
                    return trimmedLoop;
                }
            }
        }
        return null;
    }

    function perpendicularDistance(pt, lineStart, lineEnd) {
        let dx = lineEnd.x - lineStart.x;
        let dy = lineEnd.y - lineStart.y;
        const mag = Math.hypot(dx, dy);
        if (mag > 0) {
            dx /= mag;
            dy /= mag;
        }
        const pvx = pt.x - lineStart.x;
        const pvy = pt.y - lineStart.y;
        const pvdot = dx * pvx + dy * pvy;
        const ax = pvx - pvdot * dx;
        const ay = pvy - pvdot * dy;
        return Math.hypot(ax, ay);
    }

    function rdpRecursive(pts, epsilon) {
        if (pts.length < 3) return pts;
        let dmax = 0;
        let index = 0;
        const end = pts.length - 1;

        for (let i = 1; i < end; i++) {
            const d = perpendicularDistance(pts[i], pts[0], pts[end]);
            if (d > dmax) {
                index = i;
                dmax = d;
            }
        }

        if (dmax > epsilon) {
            const rec1 = rdpRecursive(pts.slice(0, index + 1), epsilon);
            const rec2 = rdpRecursive(pts.slice(index), epsilon);
            return rec1.slice(0, rec1.length - 1).concat(rec2);
        }
        return [pts[0], pts[end]];
    }

    function computePolygonArea(pts) {
        let area = 0;
        const n = pts.length;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            area += pts[i].x * pts[j].y;
            area -= pts[j].x * pts[i].y;
        }
        return Math.abs(area) * 0.5;
    }

    function closedLoopRdp(rawPts, epsilon) {
        const n = rawPts.length;
        if (n <= 6) return rawPts.slice();

        let bestIdxA = 0;
        let bestIdxB = Math.floor(n / 2);
        let maxDist = -1;

        const stride = Math.max(1, Math.floor(n / 60));
        for (let i = 0; i < n; i += stride) {
            for (let j = i + 1; j < n; j += stride) {
                const d = Math.hypot(rawPts[j].x - rawPts[i].x, rawPts[j].y - rawPts[i].y);
                if (d > maxDist) {
                    maxDist = d;
                    bestIdxA = i;
                    bestIdxB = j;
                }
            }
        }

        if (bestIdxA > bestIdxB) {
            const tmp = bestIdxA;
            bestIdxA = bestIdxB;
            bestIdxB = tmp;
        }

        const half1 = rawPts.slice(bestIdxA, bestIdxB + 1);
        const half2 = rawPts.slice(bestIdxB).concat(rawPts.slice(0, bestIdxA + 1));

        const simp1 = rdpRecursive(half1, epsilon);
        const simp2 = rdpRecursive(half2, epsilon);

        return simp1.slice(0, simp1.length - 1).concat(simp2.slice(0, simp2.length - 1));
    }

    function fitSmoothQuadraticCurves(nodes) {
        const n = nodes.length;
        if (n < 4) {
            return nodes.map(function (p) {
                return {x: p.x, y: p.y, cx: null, cy: null};
            });
        }

        return nodes.map(function (curr, i) {
            const prev = nodes[(i - 1 + n) % n];
            const next = nodes[(i + 1) % n];
            const next2 = nodes[(i + 2) % n];

            const t1x = (next.x - prev.x) * 0.22;
            const t1y = (next.y - prev.y) * 0.22;
            const t2x = (next2.x - curr.x) * 0.22;
            const t2y = (next2.y - curr.y) * 0.22;

            const ctrlX = (curr.x + t1x + next.x - t2x) * 0.5;
            const ctrlY = (curr.y + t1y + next.y - t2y) * 0.5;

            return {x: curr.x, y: curr.y, cx: ctrlX, cy: ctrlY};
        });
    }

    function simplifyPathPoints(rawPts, mode) {
        if (rawPts.length <= 4) {
            return rawPts.map(function (p) {
                return {x: p.x, y: p.y, cx: null, cy: null};
            });
        }

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        let perimeter = 0;
        for (let i = 0; i < rawPts.length; i++) {
            const p = rawPts[i];
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
            if (i > 0) perimeter += Math.hypot(p.x - rawPts[i - 1].x, p.y - rawPts[i - 1].y);
        }

        const polyArea = computePolygonArea(rawPts);
        const imgArea = Math.max(1, state.width * state.height);
        const areaRatio = Math.sqrt(clamp(polyArea / imgArea, 0.0004, 1.0));
        const bboxDiag = Math.hypot(maxX - minX, maxY - minY);

        if (mode === 'magnetic') {
            const magEps = Math.max(1.8, bboxDiag * 0.008);
            const magSimp = closedLoopRdp(rawPts, magEps);
            return magSimp.map(function (p) {
                return {x: p.x, y: p.y, cx: null, cy: null};
            });
        }

        let targetMinNodes, targetMaxNodes;
        if (areaRatio < 0.16) {
            targetMinNodes = 6;
            targetMaxNodes = 8;
        } else if (areaRatio < 0.36) {
            targetMinNodes = 8;
            targetMaxNodes = 14;
        } else {
            targetMinNodes = 12;
            targetMaxNodes = 24;
        }

        let epsilon = Math.max(2.0, bboxDiag * 0.016);
        let simplified = closedLoopRdp(rawPts, epsilon);

        let guard = 0;
        while (simplified.length > targetMaxNodes && guard < 24) {
            epsilon *= 1.3;
            simplified = closedLoopRdp(rawPts, epsilon);
            guard++;
        }
        while (simplified.length < targetMinNodes && epsilon > 0.8 && guard < 40) {
            epsilon *= 0.72;
            simplified = closedLoopRdp(rawPts, epsilon);
            guard++;
        }

        if (simplified.length < targetMinNodes && rawPts.length >= targetMinNodes) {
            const evenNodes = [];
            const stepIdx = rawPts.length / targetMinNodes;
            for (let k = 0; k < targetMinNodes; k++) {
                evenNodes.push(rawPts[Math.floor(k * stepIdx)]);
            }
            simplified = evenNodes;
        }

        const minNodeDist = Math.max(10, perimeter / (targetMaxNodes * 1.6));
        const spaced = [simplified[0]];
        for (let i = 1; i < simplified.length; i++) {
            const prev = spaced[spaced.length - 1];
            if (Math.hypot(simplified[i].x - prev.x, simplified[i].y - prev.y) >= minNodeDist) {
                spaced.push(simplified[i]);
            }
        }

        const finalNodes = spaced.length >= 6 ? spaced : simplified;
        return fitSmoothQuadraticCurves(finalNodes);
    }

    function getSegmentDisplayMidpoint(p1, p2) {
        if (p1.cx !== null && p1.cy !== null) {
            return {
                x: 0.25 * p1.x + 0.5 * p1.cx + 0.25 * p2.x,
                y: 0.25 * p1.y + 0.5 * p1.cy + 0.25 * p2.y
            };
        }
        return {x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2};
    }

    function tracePathOnContext(ctx, pts, isClosed, hoverPt) {
        if (pts.length === 0) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);

        for (let i = 0; i < pts.length - 1; i++) {
            const cur = pts[i];
            const next = pts[i + 1];
            if (cur.cx !== null && cur.cy !== null) {
                ctx.quadraticCurveTo(cur.cx, cur.cy, next.x, next.y);
            } else {
                ctx.lineTo(next.x, next.y);
            }
        }

        if (isClosed && pts.length >= 3) {
            const last = pts[pts.length - 1];
            const first = pts[0];
            if (last.cx !== null && last.cy !== null) {
                ctx.quadraticCurveTo(last.cx, last.cy, first.x, first.y);
            } else {
                ctx.lineTo(first.x, first.y);
            }
            ctx.closePath();
        } else if (hoverPt) {
            ctx.lineTo(hoverPt.x, hoverPt.y);
        }
    }

    function drawPathOverlay() {
        const pCanvas = $('pathOverlayCanvas');
        if (!pCanvas || state.width === 0) return;
        const ctx = pCanvas.getContext('2d');
        ctx.clearRect(0, 0, state.width, state.height);

        const invZoom = 1 / Math.max(0.25, state.zoom);
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        state.path.paths.forEach(function (pathObj, idx) {
            const pts = pathObj.points;
            if (pts.length < 3) return;
            const isSelected = idx === state.path.activePathIndex;

            tracePathOnContext(ctx, pts, true, null);
            ctx.fillStyle = isSelected ? 'rgba(225, 29, 72, 0.16)' : 'rgba(225, 29, 72, 0.08)';
            ctx.fill();

            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = (isSelected ? 3.2 : 2.2) * invZoom;
            ctx.stroke();

            ctx.strokeStyle = isSelected ? '#E11D48' : '#FB7185';
            ctx.lineWidth = (isSelected ? 2.2 : 1.5) * invZoom;
            ctx.setLineDash([7 * invZoom, 5 * invZoom]);
            ctx.stroke();
            ctx.setLineDash([]);

            if (isSelected) {
                for (let i = 0; i < pts.length; i++) {
                    const p1 = pts[i];
                    const p2 = pts[(i + 1) % pts.length];
                    const mid = getSegmentDisplayMidpoint(p1, p2);

                    ctx.beginPath();
                    ctx.arc(mid.x, mid.y, 4.2 * invZoom, 0, Math.PI * 2);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fill();
                    ctx.strokeStyle = '#0284C7';
                    ctx.lineWidth = 1.8 * invZoom;
                    ctx.stroke();
                }

                for (let i = 0; i < pts.length; i++) {
                    ctx.beginPath();
                    ctx.arc(pts[i].x, pts[i].y, 5.5 * invZoom, 0, Math.PI * 2);
                    ctx.fillStyle = '#E11D48';
                    ctx.fill();
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = 2 * invZoom;
                    ctx.stroke();
                }
            }
        });

        const draft = state.path.draftPoints;
        if (draft.length > 0) {
            const hoverPt = !state.path.isDrawingFreehand ? state.path.hoverPoint : null;
            tracePathOnContext(ctx, draft, false, hoverPt);

            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 3 * invZoom;
            ctx.stroke();

            ctx.strokeStyle = '#E11D48';
            ctx.lineWidth = 2 * invZoom;
            if (state.path.mode !== 'freehand') {
                ctx.setLineDash([7 * invZoom, 5 * invZoom]);
            }
            ctx.stroke();
            ctx.setLineDash([]);

            if (state.path.nearStartSnap && draft.length >= 3) {
                ctx.beginPath();
                ctx.arc(draft[0].x, draft[0].y, 11 * invZoom, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
                ctx.fill();
                ctx.strokeStyle = '#10B981';
                ctx.lineWidth = 2.4 * invZoom;
                ctx.stroke();
            }

            if (state.path.mode !== 'freehand') {
                const stepDraw = draft.length > 60 ? Math.ceil(draft.length / 40) : 1;
                for (let i = 0; i < draft.length; i += stepDraw) {
                    const isStart = i === 0;
                    ctx.beginPath();
                    ctx.arc(draft[i].x, draft[i].y, (isStart ? 6.5 : 3.5) * invZoom, 0, Math.PI * 2);
                    ctx.fillStyle = isStart ? '#10B981' : '#FFFFFF';
                    ctx.fill();
                    ctx.strokeStyle = isStart ? '#FFFFFF' : '#E11D48';
                    ctx.lineWidth = 2 * invZoom;
                    ctx.stroke();
                }
            }
        }

        ctx.restore();
    }

    function syncPathUiState() {
        const draftLen = state.path.draftPoints.length;
        const hasDraft = draftLen > 0;
        const closedCount = state.path.paths.length;

        const actBtns = $('pathActiveActions');
        const btnCloseDraft = $('btnCloseDraftPath');
        const closedPanel = $('pathClosedPanel');
        const floatingMenu = $('floatingPathMenu');
        const multiPill = $('multiPathPill');

        if (actBtns) actBtns.classList.toggle('hidden', !hasDraft);
        if (btnCloseDraft) btnCloseDraft.classList.toggle('hidden', draftLen < 3);
        if (closedPanel) closedPanel.classList.toggle('hidden', closedCount === 0);

        if (multiPill) {
            const showMultiPill = state.tool === 'path' && state.path.scope === 'multi' && closedCount > 0;
            multiPill.classList.toggle('hidden', !showMultiPill);
            if (showMultiPill) {
                $('multiPathSummaryLabel').textContent = closedCount + ' เส้นเลือก:';
                const container = $('multiPathTagsContainer');
                container.innerHTML = state.path.paths.map(function (p, idx) {
                    const activeCls = idx === state.path.activePathIndex ? ' is-active' : '';
                    return '<div class="multi-path-tag' + activeCls + '">'
                        + '<button type="button" onclick="selectMultiPathItem(' + idx + ')" style="cursor:pointer">#' + (idx + 1) + '</button>'
                        + '<button type="button" onclick="removeMultiPathItem(' + idx + ')" style="opacity:0.75;cursor:pointer;padding-left:4px" title="ลบเส้นนี้">×</button>'
                        + '</div>';
                }).join('');
            }
        }

        if (floatingMenu) {
            if (closedCount === 0 || state.tool !== 'path') {
                floatingMenu.classList.add('hidden');
            } else {
                const targetIdx = clamp(state.path.activePathIndex, 0, closedCount - 1);
                const pts = state.path.paths[targetIdx].points;
                const canvas = $('mainCompositeCanvas');
                const rect = canvas.getBoundingClientRect();
                const scaleX = rect.width / Math.max(1, state.width);
                const scaleY = rect.height / Math.max(1, state.height);

                let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
                for (let k = 0; k < pts.length; k++) {
                    const p = pts[k];
                    if (p.x < minX) minX = p.x;
                    if (p.x > maxX) maxX = p.x;
                    if (p.y > maxY) maxY = p.y;
                }

                const centerX = rect.left + ((minX + maxX) / 2) * scaleX;
                const bottomY = rect.top + maxY * scaleY + 14;

                floatingMenu.classList.remove('hidden');
                const menuW = floatingMenu.offsetWidth || 380;
                const menuH = floatingMenu.offsetHeight || 46;

                const safeLeft = clamp(centerX - menuW / 2, 12, window.innerWidth - menuW - 12);
                const safeTop = clamp(bottomY, 64, window.innerHeight - menuH - 74);

                floatingMenu.style.left = Math.round(safeLeft) + 'px';
                floatingMenu.style.top = Math.round(safeTop) + 'px';
            }
        }
    }

    function selectMultiPathItem(idx) {
        if (idx >= 0 && idx < state.path.paths.length) {
            state.path.activePathIndex = idx;
            drawPathOverlay();
            syncPathUiState();
        }
    }

    function removeMultiPathItem(idx) {
        if (idx >= 0 && idx < state.path.paths.length) {
            state.path.paths.splice(idx, 1);
            state.path.activePathIndex = state.path.paths.length - 1;
            drawPathOverlay();
            syncPathUiState();
        }
    }

    function commitDraftPath(simplify) {
        if (state.path.draftPoints.length < 3) {
            showToast('ต้องมีอย่างน้อย 3 จุดเพื่อปิดเส้นตัด', 'info');
            return;
        }

        const finalPts = (simplify && state.path.mode !== 'polygonal')
            ? simplifyPathPoints(state.path.draftPoints, state.path.mode)
            : state.path.draftPoints.map(function (p) {
                return {x: p.x, y: p.y, cx: null, cy: null};
            });

        const newPathObj = {
            id: pathIdCounter++,
            toolType: state.path.mode,
            points: finalPts
        };

        if (state.path.scope === 'single') {
            state.path.paths = [newPathObj];
            state.path.activePathIndex = 0;
        } else {
            state.path.paths.push(newPathObj);
            state.path.activePathIndex = state.path.paths.length - 1;
        }

        state.path.draftPoints = [];
        state.path.isDrawingFreehand = false;
        state.path.nearStartSnap = false;
        state.path.hoverPoint = null;

        drawPathOverlay();
        syncPathUiState();
        showToast('สร้างจุดดัดเส้น ' + finalPts.length + ' จุดแล้ว ดัดเส้นหรือกดสั่งตัดได้เลย', 'info');
    }

    function undoLastPathPoint() {
        if (state.path.draftPoints.length > 0) {
            state.path.draftPoints.pop();
            drawPathOverlay();
            syncPathUiState();
        } else if (state.path.paths.length > 0) {
            state.path.paths.pop();
            state.path.activePathIndex = state.path.paths.length - 1;
            drawPathOverlay();
            syncPathUiState();
        }
    }

    function cancelActiveDraftPath(redraw) {
        state.path.draftPoints = [];
        state.path.isDrawingFreehand = false;
        state.path.nearStartSnap = false;
        state.path.hoverPoint = null;
        if (redraw) {
            drawPathOverlay();
            syncPathUiState();
        }
    }

    function clearAllPaths(redraw) {
        state.path.paths = [];
        state.path.activePathIndex = -1;
        cancelActiveDraftPath(redraw);
    }

    function hitTestReshapeHandle(pt) {
        if (state.path.paths.length === 0) return null;
        const hitRadius = Math.max(12, 16 / Math.max(0.3, state.zoom));

        const activeIdx = clamp(state.path.activePathIndex, 0, state.path.paths.length - 1);
        const pts = state.path.paths[activeIdx].points;

        for (let i = 0; i < pts.length; i++) {
            if (Math.hypot(pt.x - pts[i].x, pt.y - pts[i].y) <= hitRadius) {
                return {pathIdx: activeIdx, type: 'node', index: i};
            }
        }

        for (let i = 0; i < pts.length; i++) {
            const p1 = pts[i];
            const p2 = pts[(i + 1) % pts.length];
            const mid = getSegmentDisplayMidpoint(p1, p2);
            if (Math.hypot(pt.x - mid.x, pt.y - mid.y) <= hitRadius) {
                return {pathIdx: activeIdx, type: 'mid', index: i};
            }
        }

        if (state.path.scope === 'multi') {
            for (let pIdx = 0; pIdx < state.path.paths.length; pIdx++) {
                if (pIdx === activeIdx) continue;
                const otherPts = state.path.paths[pIdx].points;
                for (let i = 0; i < otherPts.length; i++) {
                    if (Math.hypot(pt.x - otherPts[i].x, pt.y - otherPts[i].y) <= hitRadius) {
                        state.path.activePathIndex = pIdx;
                        drawPathOverlay();
                        syncPathUiState();
                        return {pathIdx: pIdx, type: 'node', index: i};
                    }
                }
            }
        }

        return null;
    }

    function applyClosedPathAction(action) {
        if (state.path.paths.length === 0) return;

        if (state.historyIndex >= 0 && state.history[state.historyIndex]) {
            state.history[state.historyIndex].savedPaths = JSON.parse(JSON.stringify(state.path.paths));
        }

        tempStrokeCanvas.width = state.width;
        tempStrokeCanvas.height = state.height;
        tempStrokeCtx.clearRect(0, 0, state.width, state.height);
        tempStrokeCtx.fillStyle = '#FFFFFF';

        for (let k = 0; k < state.path.paths.length; k++) {
            const pathObj = state.path.paths[k];
            if (pathObj.points.length < 3) continue;
            tracePathOnContext(tempStrokeCtx, pathObj.points, true, null);
            tempStrokeCtx.fill();
        }

        maskCtx.save();
        if (action === 'keep_inside') {
            maskCtx.globalCompositeOperation = 'destination-in';
            maskCtx.drawImage(tempStrokeCanvas, 0, 0);
            state.hasAlphaCutout = true;
        } else if (action === 'erase_inside') {
            maskCtx.globalCompositeOperation = 'destination-out';
            maskCtx.drawImage(tempStrokeCanvas, 0, 0);
            state.hasAlphaCutout = true;
        } else if (action === 'restore_inside') {
            maskCtx.globalCompositeOperation = 'source-over';
            maskCtx.drawImage(tempStrokeCanvas, 0, 0);
        }
        maskCtx.restore();

        clearStoredAiCaches();
        state.aiMode = null;
        updateAiModeButtonsUI();
        clearAllPaths(true);
        pushMaskSnapshot(false);
        renderCompositeDisplay();

        const msgMap = {
            keep_inside: 'ลบพื้นหลังนอกเส้นออกทั้งหมดเรียบร้อย',
            erase_inside: 'ตัดพื้นที่ในเส้นออกเรียบร้อย',
            restore_inside: 'กู้คืนภาพต้นฉบับในเส้นเรียบร้อย'
        };
        showToast(msgMap[action] || 'ดำเนินการสำเร็จ', 'success');
    }

    function convertPathsToSelection(mode) {
        if (state.path.paths.length === 0) {
            showToast('กรุณาปิดเส้นตัดก่อนแปลงเป็นพื้นที่เลือก', 'info');
            return;
        }
        if (mode !== 'add') {
            selectionMaskCtx.clearRect(0, 0, state.width, state.height);
        }
        selectionMaskCtx.save();
        selectionMaskCtx.globalCompositeOperation = 'source-over';
        selectionMaskCtx.fillStyle = '#E11D48';
        for (let k = 0; k < state.path.paths.length; k++) {
            const pathObj = state.path.paths[k];
            if (pathObj.points.length < 3) continue;
            tracePathOnContext(selectionMaskCtx, pathObj.points, true, null);
            selectionMaskCtx.fill();
        }
        selectionMaskCtx.restore();

        state.selectMask.hasAnyPaint = true;
        state.selectMask.visible = true;
        clearAllPaths(true);
        clearStoredAiCaches();
        syncSelectionMaskOverlay();
        showToast('แปลงเส้นตัดเป็นพื้นที่เลือกแล้ว — สลับไปใช้ AI ลบต่อ / ยางลบ / ดูดสี ในกรอบนี้ได้เลย', 'success');
    }

    function loadCurrentMaskAsSelection() {
        if (state.width === 0) return;
        const w = state.width;
        const h = state.height;
        const mData = maskCtx.getImageData(0, 0, w, h).data;
        const selImg = selectionMaskCtx.createImageData(w, h);
        const sData = selImg.data;
        let any = false;
        for (let i = 0; i < mData.length; i += 4) {
            const a = mData[i + 3];
            if (a > 20) {
                sData[i] = 225;
                sData[i + 1] = 29;
                sData[i + 2] = 72;
                sData[i + 3] = a;
                any = true;
            }
        }
        selectionMaskCtx.putImageData(selImg, 0, 0);
        state.selectMask.hasAnyPaint = any;
        state.selectMask.visible = true;
        clearStoredAiCaches();
        syncSelectionMaskOverlay();
        showToast(any ? 'ดึงขอบวัตถุปัจจุบันเป็นพื้นที่เลือกเรียบร้อย' : 'ไม่พบพื้นที่วัตถุที่ทึบในภาพ', any ? 'success' : 'info');
    }

    // =================================================================
    // 10. QUICK MASK SELECTION BRUSH & SMART OBJECT TAP
    // =================================================================
    function setSelectionBrushMode(mode) {
        state.selectMask.mode = mode;
        const modes = ['smart', 'add', 'sub'];
        modes.forEach(function (m) {
            const btn = $('selBrushMode_' + m);
            if (btn) btn.classList.toggle('is-active', m === mode);
        });

        $('selSmartToleranceBox').classList.toggle('hidden', mode !== 'smart');
        $('selBrushSizeBox').classList.toggle('hidden', mode === 'smart');

        const canvas = $('mainCompositeCanvas');
        if (canvas && state.tool === 'selectmask') {
            canvas.style.cursor = mode === 'smart' ? 'pointer' : 'none';
        }
    }

    function onSelectionToleranceChange(val) {
        const num = parseInt(val, 10) || 45;
        state.selectMask.tolerance = num;
        $('selToleranceLabel').textContent = String(num);
    }

    function onSelectionBrushSizeChange(val) {
        const num = clamp(parseInt(val, 10) || 16, 8, 150);
        state.selectMask.size = num;
        $('selBrushSizeSlider').value = num;
        $('selBrushSizeLabel').textContent = num + 'px';
    }

    function onSelectionFeatherChange(val) {
        const num = parseInt(val, 10) || 0;
        state.selectMask.feather = num;
        $('selFeatherLabel').textContent = num + 'px';
    }

    function runSmartObjectTapAt(pt) {
        const w = state.width;
        const h = state.height;
        const sx = clamp(Math.round(pt.x), 0, w - 1);
        const sy = clamp(Math.round(pt.y), 0, h - 1);
        const startIdx = sy * w + sx;

        const maskData = maskCtx.getImageData(0, 0, w, h).data;
        const origData = cachedOriginalData;

        if (state.hasAlphaCutout && maskData[startIdx * 4 + 3] <= 60) {
            showToast('บริเวณนี้เป็นพื้นหลังโปร่งใสแล้ว กรุณาจิ้มลงบนตัววัตถุ', 'info');
            return;
        }

        const selImg = selectionMaskCtx.getImageData(0, 0, w, h);
        const sData = selImg.data;

        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        if (state.hasAlphaCutout && maskData[startIdx * 4 + 3] > 60) {
            visited[startIdx] = 1;
            queue[tail++] = startIdx;

            while (head < tail) {
                const curr = queue[head++];
                const cx = curr % w;
                const cy = (curr / w) | 0;

                const pOut = curr * 4;
                sData[pOut] = 225;
                sData[pOut + 1] = 29;
                sData[pOut + 2] = 72;
                sData[pOut + 3] = 255;

                if (cx > 0 && !visited[curr - 1] && maskData[(curr - 1) * 4 + 3] > 60) {
                    visited[curr - 1] = 1;
                    queue[tail++] = curr - 1;
                }
                if (cx + 1 < w && !visited[curr + 1] && maskData[(curr + 1) * 4 + 3] > 60) {
                    visited[curr + 1] = 1;
                    queue[tail++] = curr + 1;
                }
                if (cy > 0 && !visited[curr - w] && maskData[(curr - w) * 4 + 3] > 60) {
                    visited[curr - w] = 1;
                    queue[tail++] = curr - w;
                }
                if (cy + 1 < h && !visited[curr + w] && maskData[(curr + w) * 4 + 3] > 60) {
                    visited[curr + w] = 1;
                    queue[tail++] = curr + w;
                }
            }
        } else {
            const seedR = origData[startIdx * 4];
            const seedG = origData[startIdx * 4 + 1];
            const seedB = origData[startIdx * 4 + 2];
            const maxColorDist = state.selectMask.tolerance * 2.4;

            visited[startIdx] = 1;
            queue[tail++] = startIdx;

            while (head < tail) {
                const curr = queue[head++];
                const cx = curr % w;
                const cy = (curr / w) | 0;

                const pOut = curr * 4;
                sData[pOut] = 225;
                sData[pOut + 1] = 29;
                sData[pOut + 2] = 72;
                sData[pOut + 3] = 255;

                const checkNeighbor = function (nIdx) {
                    if (visited[nIdx]) return;
                    visited[nIdx] = 1;
                    const ni = nIdx * 4;
                    const dist = Math.abs(origData[ni] - seedR)
                        + Math.abs(origData[ni + 1] - seedG)
                        + Math.abs(origData[ni + 2] - seedB);
                    const edgeVal = edgeStrengthMap ? edgeStrengthMap[nIdx] : 0;

                    if (dist <= maxColorDist && edgeVal < 195) {
                        queue[tail++] = nIdx;
                    }
                };

                if (cx > 0) checkNeighbor(curr - 1);
                if (cx + 1 < w) checkNeighbor(curr + 1);
                if (cy > 0) checkNeighbor(curr - w);
                if (cy + 1 < h) checkNeighbor(curr + w);
            }
        }

        selectionMaskCtx.putImageData(selImg, 0, 0);
        state.selectMask.hasAnyPaint = true;
        state.selectMask.visible = true;
        clearStoredAiCaches();
        syncSelectionMaskOverlay();
        showToast('เลือกวัตถุเรียบร้อย — กดสั่งตัดทันที หรือสลับไปใช้ AI ลบต่อ / ยางลบ / ดูดสี ได้เลย', 'info');
    }

    function stampSelectionMaskSegment(p1, p2) {
        const radius = Math.max(2, state.selectMask.size / 2);
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const step = Math.max(1, radius * 0.22);
        const steps = Math.max(1, Math.ceil(dist / step));

        selectionMaskCtx.save();
        selectionMaskCtx.globalCompositeOperation = state.selectMask.mode === 'sub' ? 'destination-out' : 'source-over';
        selectionMaskCtx.fillStyle = '#E11D48';

        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const x = p1.x + (p2.x - p1.x) * t;
            const y = p1.y + (p2.y - p1.y) * t;
            selectionMaskCtx.beginPath();
            selectionMaskCtx.arc(x, y, radius, 0, Math.PI * 2);
            selectionMaskCtx.fill();
        }
        selectionMaskCtx.restore();

        state.selectMask.hasAnyPaint = true;
        state.selectMask.visible = true;
        clearStoredAiCaches();
        syncSelectionMaskOverlay();
    }

    function invertSelectionMask() {
        if (state.width === 0) return;
        const imgData = selectionMaskCtx.getImageData(0, 0, state.width, state.height);
        const data = imgData.data;
        let anyAlpha = false;

        for (let i = 0; i < data.length; i += 4) {
            const invA = 255 - data[i + 3];
            data[i] = 225;
            data[i + 1] = 29;
            data[i + 2] = 72;
            data[i + 3] = invA;
            if (invA > 0) anyAlpha = true;
        }

        selectionMaskCtx.putImageData(imgData, 0, 0);
        state.selectMask.hasAnyPaint = anyAlpha;
        clearStoredAiCaches();
        syncSelectionMaskOverlay();
        showToast('กลับด้านพื้นที่เลือกเรียบร้อย (Inverted)', 'info');
    }

    function syncSelectionMaskOverlay() {
        const overlay = $('selectionMaskOverlayCanvas');
        const floatMenu = $('floatingSelectionMenu');
        const globalBar = $('globalSelectionBar');
        const globalHint = $('globalSelectionHint');
        const btnSendAi = $('btnSelSendToAi');
        const aiSelBox = $('aiSelectionContextBox');
        const brushLock = $('brushSelectionLockNotice');
        const eyLock = $('eyedropperSelectionLockNotice');
        const visIcon = $('selVisIcon');
        const visLabel = $('selVisLabel');

        const hasSel = Boolean(state.selectMask.hasAnyPaint && state.width > 0);

        if (overlay && state.width > 0) {
            const ctx = overlay.getContext('2d');
            ctx.clearRect(0, 0, state.width, state.height);
            if (hasSel && state.selectMask.visible) {
                ctx.save();
                ctx.globalAlpha = state.tool === 'selectmask' ? 0.44 : 0.28;
                ctx.drawImage(selectionMaskCanvas, 0, 0);
                ctx.restore();
            }
        }

        if (floatMenu) {
            floatMenu.classList.toggle('hidden', !(hasSel && state.tool === 'selectmask'));
        }
        if (globalBar) {
            globalBar.classList.toggle('hidden', !hasSel);
        }
        if (btnSendAi) {
            btnSendAi.classList.toggle('hidden', state.tool === 'ai');
        }
        if (aiSelBox) {
            aiSelBox.classList.toggle('hidden', !hasSel);
        }
        if (brushLock) {
            brushLock.classList.toggle('hidden', !hasSel);
        }
        if (eyLock) {
            eyLock.classList.toggle('hidden', !hasSel);
        }
        if (visIcon && visLabel) {
            visIcon.className = state.selectMask.visible ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
            visLabel.textContent = state.selectMask.visible ? 'ซ่อนสีแดง' : 'แสดงสีแดง';
        }
        if (globalHint && hasSel) {
            const hintMap = {
                ai: 'AI พร้อมทำงานเชื่อมกับกรอบนี้ (เลือกโหมดเฉพาะในกรอบ / ตัดนอก / กันเก็บไว้ ที่แผงขวา)',
                brush: 'ยางลบ / พู่กันกู้คืน จะระบายได้เฉพาะภายในกรอบนี้เท่านั้น',
                eyedropper: 'ดูดสีจะลบเฉพาะสีภายในกรอบนี้ ไม่กระทบส่วนอื่นของภาพ',
                selectmask: 'ระบายเพิ่ม/ลดได้ หรือสลับไปใช้ AI ลบต่อ / ยางลบ / ดูดสี ได้เลยไม่หาย',
                path: 'ลากเส้นตัดเพิ่มแล้วกด "รวมเข้าพื้นที่เลือก" เพื่อต่อกรอบได้'
            };
            globalHint.textContent = hintMap[state.tool] || 'AI / ยางลบ / ดูดสี จะทำงานร่วมกับกรอบนี้';
        }
    }

    function clearSelectionMaskOverlay(showNotify) {
        if (state.width === 0) return;
        selectionMaskCtx.clearRect(0, 0, state.width, state.height);
        state.selectMask.hasAnyPaint = false;
        state.selectMask.visible = true;
        clearStoredAiCaches();
        syncSelectionMaskOverlay();
        if (showNotify) showToast('ยกเลิกกรอบพื้นที่เลือกแล้ว', 'info');
    }

    function blurAlphaChannel(srcAlpha, w, h, radius) {
        if (radius <= 0) return new Uint8ClampedArray(srcAlpha);
        const temp = new Uint8ClampedArray(w * h);
        const dst = new Uint8ClampedArray(w * h);
        const div = radius * 2 + 1;

        for (let y = 0; y < h; y++) {
            const row = y * w;
            let sum = 0;
            for (let k = -radius; k <= radius; k++) {
                sum += srcAlpha[row + clamp(k, 0, w - 1)];
            }
            for (let x = 0; x < w; x++) {
                temp[row + x] = (sum / div) | 0;
                const removeIdx = clamp(x - radius, 0, w - 1);
                const addIdx = clamp(x + radius + 1, 0, w - 1);
                sum += srcAlpha[row + addIdx] - srcAlpha[row + removeIdx];
            }
        }

        for (let x = 0; x < w; x++) {
            let sum = 0;
            for (let k = -radius; k <= radius; k++) {
                sum += temp[clamp(k, 0, h - 1) * w + x];
            }
            for (let y = 0; y < h; y++) {
                dst[y * w + x] = (sum / div) | 0;
                const removeIdx = clamp(y - radius, 0, h - 1);
                const addIdx = clamp(y + radius + 1, 0, h - 1);
                sum += temp[addIdx * w + x] - temp[removeIdx * w + x];
            }
        }

        return dst;
    }

    function applySelectionMaskAction(action) {
        if (!state.selectMask.hasAnyPaint) {
            showToast('กรุณาจิ้มเลือกหรือระบายคลุมพื้นที่ที่ต้องการก่อนกดสั่งตัด', 'info');
            return;
        }

        const selData = selectionMaskCtx.getImageData(0, 0, state.width, state.height);
        const alphaArr = new Uint8ClampedArray(state.width * state.height);
        for (let i = 0, p = 0; i < selData.data.length; i += 4, p++) {
            alphaArr[p] = selData.data[i + 3];
        }
        const featheredAlpha = state.selectMask.feather > 0
            ? blurAlphaChannel(alphaArr, state.width, state.height, state.selectMask.feather)
            : alphaArr;

        tempStrokeCanvas.width = state.width;
        tempStrokeCanvas.height = state.height;
        const tImg = tempStrokeCtx.createImageData(state.width, state.height);
        for (let i = 0, p = 0; i < tImg.data.length; i += 4, p++) {
            tImg.data[i] = 255;
            tImg.data[i + 1] = 255;
            tImg.data[i + 2] = 255;
            tImg.data[i + 3] = featheredAlpha[p];
        }
        tempStrokeCtx.putImageData(tImg, 0, 0);

        maskCtx.save();
        if (action === 'keep_inside') {
            maskCtx.globalCompositeOperation = 'destination-in';
            maskCtx.drawImage(tempStrokeCanvas, 0, 0);
            state.hasAlphaCutout = true;
        } else if (action === 'erase_inside') {
            maskCtx.globalCompositeOperation = 'destination-out';
            maskCtx.drawImage(tempStrokeCanvas, 0, 0);
            state.hasAlphaCutout = true;
        } else if (action === 'restore_inside') {
            maskCtx.globalCompositeOperation = 'source-over';
            maskCtx.drawImage(tempStrokeCanvas, 0, 0);
        }
        maskCtx.restore();

        clearStoredAiCaches();
        state.aiMode = null;
        updateAiModeButtonsUI();
        clearSelectionMaskOverlay(false);
        pushMaskSnapshot(false);
        renderCompositeDisplay();

        const msgMap = {
            keep_inside: 'ลบพื้นหลังนอกที่เลือกออกทั้งหมดเรียบร้อย',
            erase_inside: 'ตัดพื้นที่ในที่เลือกออกเรียบร้อย',
            restore_inside: 'กู้คืนภาพต้นฉบับในที่เลือกเรียบร้อย'
        };
        showToast(msgMap[action] || 'ดำเนินการสำเร็จ', 'success');
    }

    // =================================================================
    // 11. DIRECT ERASE & RESTORE BRUSH + EYEDROPPER COLOR-KEY ERASE
    // =================================================================
    function setBrushMode(mode) {
        state.brush.mode = mode === 'restore' ? 'restore' : 'erase';
        const btnErase = $('brushMode_erase');
        const btnRestore = $('brushMode_restore');
        const hint = $('brushHintText');

        if (btnErase && btnRestore) {
            btnErase.classList.toggle('is-active', state.brush.mode === 'erase');
            btnRestore.classList.toggle('is-active-emerald', state.brush.mode === 'restore');
        }

        if (hint) {
            hint.innerHTML = state.brush.mode === 'erase'
                ? 'ระบายลบส่วนเกินหรือเศษพื้นหลังให้โปร่งใส ปรับ <strong>Hardness ต่ำ</strong> เพื่อให้ขอบฟุ้งเนียนกลืนกับเส้นผม'
                : 'ระบายทับจุดที่ตัดแหว่งหรือเผลอลบเกิน เพื่อให้รายละเอียดจากภาพต้นฉบับกลับคืนมา';
        }
    }

    function onBrushSettingChange(param, val) {
        const num = parseInt(val, 10) || 1;
        if (param === 'size') {
            const clamped = clamp(num, 4, 120);
            state.brush.size = clamped;
            $('brushSizeSlider').value = clamped;
            $('brushSizeLabel').textContent = clamped + 'px';
        } else {
            const clamped = clamp(num, 0, 100);
            state.brush.hardness = clamped;
            $('brushHardnessSlider').value = clamped;
            $('brushHardnessLabel').textContent = clamped + '%';
        }
    }

    function onEyedropperTolChange(val) {
        const num = clamp(parseInt(val, 10) || 38, 5, 110);
        state.eyedropper.tolerance = num;
        $('eyedropperTolLabel').textContent = String(num);
    }

    function applyEyedropperColorEraseAt(pt) {
        const w = state.width;
        const h = state.height;
        const len = w * h;
        const sx = clamp(Math.round(pt.x), 0, w - 1);
        const sy = clamp(Math.round(pt.y), 0, h - 1);
        const startIdx = sy * w + sx;

        const orig = cachedOriginalData;
        const sr = orig[startIdx * 4];
        const sg = orig[startIdx * 4 + 1];
        const sb = orig[startIdx * 4 + 2];

        state.eyedropper.rgb = [sr, sg, sb];
        const hex = '#' + [sr, sg, sb].map(function (v) {
            return v.toString(16).padStart(2, '0').toUpperCase();
        }).join('');
        if ($('eyedropperColorSwatch')) $('eyedropperColorSwatch').style.backgroundColor = hex;
        if ($('eyedropperHexLabel')) $('eyedropperHexLabel').textContent = hex;

        const alphaArr = extractAlphaChannelFromMask();
        const selData = state.selectMask.hasAnyPaint ? selectionMaskCtx.getImageData(0, 0, w, h).data : null;
        if (selData && selData[startIdx * 4 + 3] < 20) {
            showToast('กรุณาคลิกดูดสีภายในกรอบพื้นที่เลือก (หรือกด Ctrl+D เพื่อยกเลิกกรอบ)', 'info');
            return;
        }

        const maxColorDist = state.eyedropper.tolerance * 2.5;
        const targetMask = new Uint8Array(len);

        if (state.eyedropper.contiguous) {
            const queue = new Int32Array(len);
            let head = 0;
            let tail = 0;
            targetMask[startIdx] = 1;
            queue[tail++] = startIdx;

            while (head < tail) {
                const curr = queue[head++];
                const cx = curr % w;
                const cy = (curr / w) | 0;

                const checkNeighbor = function (nIdx) {
                    if (targetMask[nIdx] || alphaArr[nIdx] < 10) return;
                    if (selData && selData[nIdx * 4 + 3] < 20) return;
                    const ni = nIdx * 4;
                    const dist = Math.abs(orig[ni] - sr) + Math.abs(orig[ni + 1] - sg) + Math.abs(orig[ni + 2] - sb);
                    if (dist <= maxColorDist) {
                        targetMask[nIdx] = 1;
                        queue[tail++] = nIdx;
                    }
                };

                if (cx > 0) checkNeighbor(curr - 1);
                if (cx + 1 < w) checkNeighbor(curr + 1);
                if (cy > 0) checkNeighbor(curr - w);
                if (cy + 1 < h) checkNeighbor(curr + w);
            }
        } else {
            for (let p = 0, i = 0; p < len; p++, i += 4) {
                if (alphaArr[p] < 10) continue;
                if (selData && selData[i + 3] < 20) continue;
                const dist = Math.abs(orig[i] - sr) + Math.abs(orig[i + 1] - sg) + Math.abs(orig[i + 2] - sb);
                if (dist <= maxColorDist) {
                    targetMask[p] = 1;
                }
            }
        }

        let expandedMask = new Uint8Array(targetMask);
        for (let step = 0; step < 2; step++) {
            const nextExp = new Uint8Array(expandedMask);
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    if (expandedMask[p]) continue;
                    if (selData && selData[p * 4 + 3] < 20) continue;
                    if (expandedMask[p - 1] || expandedMask[p + 1] || expandedMask[p - w] || expandedMask[p + w]) {
                        nextExp[p] = 1;
                    }
                }
            }
            expandedMask = nextExp;
        }

        const denomR = Math.max(sr, 255 - sr, 1);
        const denomG = Math.max(sg, 255 - sg, 1);
        const denomB = Math.max(sb, 255 - sb, 1);
        const cutThreshold = clamp(state.eyedropper.tolerance / 255, 0.04, 0.35);

        const pImg = processedColorCtx.getImageData(0, 0, w, h);
        const pData = pImg.data;

        for (let p = 0, i = 0; p < len; p++, i += 4) {
            if (!expandedMask[p]) continue;
            const r = orig[i];
            const g = orig[i + 1];
            const b = orig[i + 2];
            const rawAlphaNorm = Math.max(
                Math.abs(r - sr) / denomR,
                Math.abs(g - sg) / denomG,
                Math.abs(b - sb) / denomB
            );

            if (rawAlphaNorm <= cutThreshold) {
                alphaArr[p] = 0;
            } else {
                const scaledAlpha = clamp((rawAlphaNorm - cutThreshold) / Math.max(0.15, 1 - cutThreshold), 0, 1);
                alphaArr[p] = Math.round((alphaArr[p] / 255) * scaledAlpha * 255);
                if (scaledAlpha >= 0.25) {
                    pData[i] = clamp(Math.round((r - (1 - scaledAlpha) * sr) / scaledAlpha), 0, 255);
                    pData[i + 1] = clamp(Math.round((g - (1 - scaledAlpha) * sg) / scaledAlpha), 0, 255);
                    pData[i + 2] = clamp(Math.round((b - (1 - scaledAlpha) * sb) / scaledAlpha), 0, 255);
                }
            }
        }

        processedColorCtx.putImageData(pImg, 0, 0);
        hasProcessedColorLayer = true;
        clearStoredAiCaches();
        state.aiMode = null;
        updateAiModeButtonsUI();
        restoreAlphaChannelToMask(alphaArr);
        pushMaskSnapshot(true);
        renderCompositeDisplay();
        showToast('ลบสี ' + hex + (selData ? ' เฉพาะในพื้นที่เลือก' : '') + ' เรียบร้อย', 'success');
    }

    function stampBrushSegment(p1, p2) {
        const radius = Math.max(1, state.brush.size / 2);
        const hardness = state.brush.hardness / 100;

        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const step = Math.max(1, radius * 0.22);
        const steps = Math.max(1, Math.ceil(dist / step));

        const drawDots = function (targetCtx) {
            for (let s = 0; s <= steps; s++) {
                const t = s / steps;
                const x = p1.x + (p2.x - p1.x) * t;
                const y = p1.y + (p2.y - p1.y) * t;

                if (hardness >= 0.96) {
                    targetCtx.fillStyle = '#FFFFFF';
                    targetCtx.beginPath();
                    targetCtx.arc(x, y, radius, 0, Math.PI * 2);
                    targetCtx.fill();
                } else {
                    const grad = targetCtx.createRadialGradient(x, y, radius * hardness * 0.85, x, y, radius);
                    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
                    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
                    targetCtx.fillStyle = grad;
                    targetCtx.beginPath();
                    targetCtx.arc(x, y, radius, 0, Math.PI * 2);
                    targetCtx.fill();
                }
            }
        };

        if (state.brush.mode === 'erase') state.hasAlphaCutout = true;

        if (state.selectMask.hasAnyPaint) {
            // Fast dirty-rect clipped brushing (60 FPS even on 4K images!)
            const bx = clamp(Math.floor(Math.min(p1.x, p2.x) - radius - 4), 0, state.width);
            const by = clamp(Math.floor(Math.min(p1.y, p2.y) - radius - 4), 0, state.height);
            const bx2 = clamp(Math.ceil(Math.max(p1.x, p2.x) + radius + 4), 0, state.width);
            const by2 = clamp(Math.ceil(Math.max(p1.y, p2.y) + radius + 4), 0, state.height);
            const bw = bx2 - bx;
            const bh = by2 - by;
            if (bw > 0 && bh > 0) {
                if (tempStrokeCanvas.width !== state.width || tempStrokeCanvas.height !== state.height) {
                    tempStrokeCanvas.width = state.width;
                    tempStrokeCanvas.height = state.height;
                }
                tempStrokeCtx.save();
                tempStrokeCtx.clearRect(bx, by, bw, bh);
                tempStrokeCtx.globalCompositeOperation = 'source-over';
                drawDots(tempStrokeCtx);
                tempStrokeCtx.globalCompositeOperation = 'destination-in';
                tempStrokeCtx.drawImage(selectionMaskCanvas, bx, by, bw, bh, bx, by, bw, bh);
                tempStrokeCtx.restore();

                maskCtx.save();
                maskCtx.globalCompositeOperation = state.brush.mode === 'erase' ? 'destination-out' : 'source-over';
                maskCtx.drawImage(tempStrokeCanvas, bx, by, bw, bh, bx, by, bw, bh);
                maskCtx.restore();
            }
        } else {
            maskCtx.save();
            maskCtx.globalCompositeOperation = state.brush.mode === 'erase' ? 'destination-out' : 'source-over';
            drawDots(maskCtx);
            maskCtx.restore();
        }

        clearStoredAiCaches();
        state.aiMode = null;
        updateAiModeButtonsUI();
    }

    function updateBrushCursorRing(clientX, clientY) {
        const ring = $('brushCursorRing');
        if (!ring) return;
        const isBrushTool = state.tool === 'brush' || (state.tool === 'selectmask' && state.selectMask.mode !== 'smart');
        if (!isBrushTool || state.isModifierPanHeld || state.handPan) {
            ring.style.display = 'none';
            return;
        }
        const rawSize = state.tool === 'selectmask' ? state.selectMask.size : state.brush.size;
        const dia = Math.max(6, rawSize * state.zoom);
        ring.style.display = 'block';
        ring.style.width = dia + 'px';
        ring.style.height = dia + 'px';
        ring.style.left = clientX + 'px';
        ring.style.top = clientY + 'px';

        if (state.tool === 'selectmask') {
            ring.style.backgroundColor = state.selectMask.mode === 'add'
                ? 'rgba(225, 29, 72, 0.25)'
                : 'rgba(15, 23, 42, 0.25)';
        } else {
            ring.style.backgroundColor = state.brush.mode === 'erase'
                ? 'rgba(225, 29, 72, 0.16)'
                : 'rgba(16, 185, 129, 0.18)';
        }
    }

    // =================================================================
    // 12. PHOTOSHOP NAVIGATION + PRO KEYBOARD SHORTCUTS
    // =================================================================
    function getImageCoordsFromClient(clientX, clientY) {
        const canvas = $('mainCompositeCanvas');
        const rect = canvas.getBoundingClientRect();
        const scaleX = state.width / Math.max(1, rect.width);
        const scaleY = state.height / Math.max(1, rect.height);
        return {
            x: clamp((clientX - rect.left) * scaleX, 0, state.width),
            y: clamp((clientY - rect.top) * scaleY, 0, state.height)
        };
    }

    function setupWorkspaceAndCanvasEvents() {
        const vp = $('imageWorkspace');
        const canvas = $('mainCompositeCanvas');

        window.addEventListener('keydown', function (e) {
            const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
            const isInput = tag === 'input' || tag === 'textarea';

            if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') {
                e.preventDefault();
                if (!e.repeat && !isInput) {
                    state.isModifierPanHeld = true;
                    vp.classList.add('hand-pan-ready');
                    const ring = $('brushCursorRing');
                    if (ring) ring.style.display = 'none';
                }
                return;
            }

            if (e.code === 'Space' && !e.repeat && !isInput) {
                e.preventDefault();
                state.isModifierPanHeld = true;
                vp.classList.add('hand-pan-ready');
                const ring = $('brushCursorRing');
                if (ring) ring.style.display = 'none';
                return;
            }

            if (isInput) return;

            if (e.key === '?') {
                openShortcutsModal();
            } else if (e.key === '[') {
                if (state.tool === 'brush') {
                    onBrushSettingChange('size', state.brush.size - 6);
                    showToast('ขนาดแปรง: ' + state.brush.size + 'px', 'info');
                } else if (state.tool === 'selectmask' && state.selectMask.mode !== 'smart') {
                    onSelectionBrushSizeChange(state.selectMask.size - 8);
                    showToast('ขนาดแปรงเลือก: ' + state.selectMask.size + 'px', 'info');
                }
            } else if (e.key === ']') {
                if (state.tool === 'brush') {
                    onBrushSettingChange('size', state.brush.size + 6);
                    showToast('ขนาดแปรง: ' + state.brush.size + 'px', 'info');
                } else if (state.tool === 'selectmask' && state.selectMask.mode !== 'smart') {
                    onSelectionBrushSizeChange(state.selectMask.size + 8);
                    showToast('ขนาดแปรงเลือก: ' + state.selectMask.size + 'px', 'info');
                }
            } else if (e.key.toLowerCase() === 'x' && state.tool === 'brush') {
                const nextMode = state.brush.mode === 'erase' ? 'restore' : 'erase';
                setBrushMode(nextMode);
                showToast(nextMode === 'erase' ? 'โหมด: ลบออก (Erase)' : 'โหมด: กู้คืน (Restore)', 'info');
            } else if (e.key === '\\') {
                setHoldCompare(true);
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
                if (state.width > 0 && window.getSelection().toString() === '') {
                    e.preventDefault();
                    copyCutoutToClipboard();
                }
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
                if (state.selectMask.hasAnyPaint) {
                    e.preventDefault();
                    clearSelectionMaskOverlay(true);
                }
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) performRedo();
                else performUndo();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                performRedo();
            } else if (e.key === 'Backspace' && state.tool === 'path' && (state.path.draftPoints.length > 0 || state.path.paths.length > 0)) {
                e.preventDefault();
                undoLastPathPoint();
            } else if (e.key === 'Enter' && state.tool === 'path' && state.path.draftPoints.length >= 3) {
                e.preventDefault();
                commitDraftPath(true);
            } else if (e.key === 'Escape') {
                closeCompareModal();
                closeShortcutsModal();
                closeExportMenu();
                if (state.isHolePunchActive) {
                    state.isHolePunchActive = false;
                    updateHolePunchButtonUI();
                }
                if (state.path.draftPoints.length > 0) cancelActiveDraftPath(true);
                else if (state.path.paths.length > 0) clearAllPaths(true);
                if (state.selectMask.hasAnyPaint) clearSelectionMaskOverlay(true);
            }
        });

        window.addEventListener('keyup', function (e) {
            if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight' || e.code === 'Space') {
                e.preventDefault();
                state.isModifierPanHeld = false;
                state.handPan = null;
                vp.classList.remove('hand-pan-ready', 'hand-pan-active');
            } else if (e.key === '\\') {
                setHoldCompare(false);
            }
        });

        window.addEventListener('blur', function () {
            state.isModifierPanHeld = false;
            state.handPan = null;
            vp.classList.remove('hand-pan-ready', 'hand-pan-active');
        });

        vp.addEventListener('mousedown', function (e) {
            if (state.width === 0) return;

            if (state.isModifierPanHeld || e.altKey || e.button === 1) {
                e.preventDefault();
                state.handPan = {
                    startX: e.clientX,
                    startY: e.clientY,
                    scrollLeft: vp.scrollLeft,
                    scrollTop: vp.scrollTop
                };
                vp.classList.add('hand-pan-active');
                return;
            }

            if (e.button === 0 && (state.tool === 'pan' || e.target !== canvas)) {
                if (e.target && e.target.closest('button, input, label, #floatingPathMenu, #floatingSelectionMenu, #multiPathPill')) return;
                e.preventDefault();
                state.mouseFreePan = {
                    startX: e.clientX,
                    startY: e.clientY,
                    scrollLeft: vp.scrollLeft,
                    scrollTop: vp.scrollTop
                };
                vp.classList.add('hand-pan-active');
            }
        });

        window.addEventListener('mousemove', function (e) {
            if (state.handPan) {
                e.preventDefault();
                vp.scrollLeft = state.handPan.scrollLeft - (e.clientX - state.handPan.startX);
                vp.scrollTop = state.handPan.scrollTop - (e.clientY - state.handPan.startY);
                return;
            }
            if (state.mouseFreePan) {
                e.preventDefault();
                vp.scrollLeft = state.mouseFreePan.scrollLeft - (e.clientX - state.mouseFreePan.startX);
                vp.scrollTop = state.mouseFreePan.scrollTop - (e.clientY - state.mouseFreePan.startY);
                if (state.path.paths.length > 0) syncPathUiState();
            }
        });

        window.addEventListener('mouseup', function () {
            if (state.handPan) {
                state.handPan = null;
                vp.classList.remove('hand-pan-active');
            }
            if (state.mouseFreePan) {
                state.mouseFreePan = null;
                vp.classList.remove('hand-pan-active');
            }
        });

        vp.addEventListener('wheel', function (e) {
            if (e.altKey || e.ctrlKey || e.metaKey) {
                e.preventDefault();
                if (state.width === 0) return;

                const prevZoom = state.zoom;
                const isTrackpadPinch = e.ctrlKey && e.deltaMode === 0;
                const rawZoom = isTrackpadPinch
                    ? prevZoom * Math.exp(-e.deltaY * 0.012)
                    : prevZoom + (e.deltaY < 0 ? 0.15 : -0.15);
                const nextZoom = clamp(+rawZoom.toFixed(2), 0.10, 8.0);
                if (Math.abs(nextZoom - prevZoom) < 0.01) return;

                const vpRect = vp.getBoundingClientRect();
                const cursorX = e.clientX - vpRect.left;
                const cursorY = e.clientY - vpRect.top;
                const focalX = vp.scrollLeft + cursorX;
                const focalY = vp.scrollTop + cursorY;
                const ratio = nextZoom / prevZoom;

                setZoomLevel(nextZoom);
                vp.scrollLeft = Math.max(0, focalX * ratio - cursorX);
                vp.scrollTop = Math.max(0, focalY * ratio - cursorY);
            } else if (e.shiftKey && Math.abs(e.deltaY) > 0 && Math.abs(e.deltaX) === 0) {
                e.preventDefault();
                vp.scrollLeft += e.deltaY;
            }
        }, {passive: false});

        vp.addEventListener('scroll', function () {
            if (state.path.paths.length > 0) syncPathUiState();
        });

        vp.addEventListener('touchstart', function (e) {
            if (!isMobile() || state.width === 0) return;

            if (e.touches.length >= 2) {
                e.preventDefault();
                state.oneFingerPan = null;
                state.isBrushing = false;
                state.selectMask.isPainting = false;
                state.path.isDrawingFreehand = false;
                state.path.reshapeDrag = null;

                const t1 = e.touches[0];
                const t2 = e.touches[1];
                const vpRect = vp.getBoundingClientRect();
                const startMidX = (t1.clientX + t2.clientX) / 2;
                const startMidY = (t1.clientY + t2.clientY) / 2;

                const wrapper = $('canvasStageWrapper');
                if (wrapper) wrapper.style.willChange = 'transform';

                state.twoFinger = {
                    startMidX: startMidX,
                    startMidY: startMidY,
                    currMidX: startMidX,
                    currMidY: startMidY,
                    initDist: Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)),
                    initZoom: state.zoom,
                    currRatio: 1.0,
                    focalContentX: vp.scrollLeft + (startMidX - vpRect.left),
                    focalContentY: vp.scrollTop + (startMidY - vpRect.top)
                };
                return;
            }

            if (e.touches.length === 1 && state.tool === 'pan') {
                const t = e.touches[0];
                state.oneFingerPan = {
                    startX: t.clientX,
                    startY: t.clientY,
                    scrollLeft: vp.scrollLeft,
                    scrollTop: vp.scrollTop
                };
            }
        }, {passive: false});

        vp.addEventListener('touchmove', function (e) {
            if (!isMobile()) return;

            if (e.touches.length >= 2 && state.twoFinger) {
                e.preventDefault();
                const t1 = e.touches[0];
                const t2 = e.touches[1];
                const midX = (t1.clientX + t2.clientX) / 2;
                const midY = (t1.clientY + t2.clientY) / 2;
                const dist = Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));

                const minRatio = 0.10 / state.twoFinger.initZoom;
                const maxRatio = 8.0 / state.twoFinger.initZoom;
                state.twoFinger.currMidX = midX;
                state.twoFinger.currMidY = midY;
                state.twoFinger.currRatio = clamp(dist / state.twoFinger.initDist, minRatio, maxRatio);

                if (!gestureRaf) {
                    gestureRaf = requestAnimationFrame(function () {
                        gestureRaf = null;
                        if (!state.twoFinger) return;
                        const wrapper = $('canvasStageWrapper');
                        if (!wrapper) return;

                        const ratio = state.twoFinger.currRatio;
                        const panX = state.twoFinger.currMidX - state.twoFinger.startMidX;
                        const panY = state.twoFinger.currMidY - state.twoFinger.startMidY;
                        const tx = panX + state.twoFinger.focalContentX * (1 - ratio);
                        const ty = panY + state.twoFinger.focalContentY * (1 - ratio);

                        wrapper.style.transform = 'translate3d(' + tx + 'px, ' + ty + 'px, 0) scale(' + ratio + ')';
                        $('zoomLabel').textContent = Math.round(state.twoFinger.initZoom * ratio * 100) + '%';
                    });
                }
            } else if (e.touches.length === 1 && state.oneFingerPan && state.tool === 'pan') {
                e.preventDefault();
                const t = e.touches[0];
                vp.scrollLeft = state.oneFingerPan.scrollLeft - (t.clientX - state.oneFingerPan.startX);
                vp.scrollTop = state.oneFingerPan.scrollTop - (t.clientY - state.oneFingerPan.startY);
            }
        }, {passive: false});

        const finishTwoFinger = function (e) {
            state.oneFingerPan = null;
            if (!state.twoFinger || (e.touches && e.touches.length >= 2)) return;

            if (gestureRaf) {
                cancelAnimationFrame(gestureRaf);
                gestureRaf = null;
            }

            const tf = state.twoFinger;
            state.twoFinger = null;

            const wrapper = $('canvasStageWrapper');
            if (wrapper) {
                wrapper.style.transform = '';
                wrapper.style.willChange = '';
            }

            const nextZoom = clamp(+(tf.initZoom * tf.currRatio).toFixed(2), 0.10, 8.0);
            const appliedRatio = nextZoom / tf.initZoom;
            const vpRect = vp.getBoundingClientRect();

            setZoomLevel(nextZoom);
            vp.scrollLeft = Math.max(0, tf.focalContentX * appliedRatio - (tf.currMidX - vpRect.left));
            vp.scrollTop = Math.max(0, tf.focalContentY * appliedRatio - (tf.currMidY - vpRect.top));
        };

        vp.addEventListener('touchend', finishTwoFinger, {passive: true});
        vp.addEventListener('touchcancel', finishTwoFinger, {passive: true});

        canvas.addEventListener('contextmenu', function (e) {
            if (state.tool === 'path' && state.path.draftPoints.length > 0) {
                e.preventDefault();
                undoLastPathPoint();
            }
        });

        canvas.addEventListener('dblclick', function (e) {
            if (state.tool !== 'path') return;
            const pt = getImageCoordsFromClient(e.clientX, e.clientY);

            if (state.path.draftPoints.length >= 3) {
                e.preventDefault();
                commitDraftPath(true);
                return;
            }

            if (state.path.paths.length > 0) {
                const hit = hitTestReshapeHandle(pt);
                if (hit) {
                    const targetPts = state.path.paths[hit.pathIdx].points;
                    if (hit.type === 'node' && targetPts.length > 3) {
                        e.preventDefault();
                        targetPts.splice(hit.index, 1);
                        drawPathOverlay();
                        syncPathUiState();
                        showToast('ลบจุดหมุดเรียบร้อย', 'info');
                    } else if (hit.type === 'mid') {
                        e.preventDefault();
                        const segNode = targetPts[hit.index];
                        if (segNode.cx !== null || segNode.cy !== null) {
                            segNode.cx = null;
                            segNode.cy = null;
                            showToast('คืนค่าเส้นโค้งกลับเป็นเส้นตรงแล้ว', 'info');
                        } else {
                            const nextNode = targetPts[(hit.index + 1) % targetPts.length];
                            const newNode = {
                                x: (segNode.x + nextNode.x) / 2,
                                y: (segNode.y + nextNode.y) / 2,
                                cx: null,
                                cy: null
                            };
                            targetPts.splice(hit.index + 1, 0, newNode);
                            showToast('เพิ่มจุดหมุดใหม่เรียบร้อย', 'info');
                        }
                        drawPathOverlay();
                        syncPathUiState();
                    }
                }
            }
        });

        canvas.addEventListener('pointerdown', function (e) {
            if (state.twoFinger || state.isModifierPanHeld || e.altKey || state.handPan) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (state.tool === 'pan' || state.tool === 'effects') return;

            const pt = getImageCoordsFromClient(e.clientX, e.clientY);

            if (state.tool === 'ai' && state.isHolePunchActive) {
                punchHoleAtPoint(pt);
                return;
            }

            if (state.tool === 'eyedropper') {
                applyEyedropperColorEraseAt(pt);
                return;
            }

            if (state.tool === 'brush') {
                state.isBrushing = true;
                state.lastBrushPoint = pt;
                stampBrushSegment(pt, pt);
                renderCompositeDisplay();
                try {canvas.setPointerCapture(e.pointerId);} catch (_) { }
                return;
            }

            if (state.tool === 'selectmask') {
                if (state.selectMask.mode === 'smart') {
                    runSmartObjectTapAt(pt);
                    return;
                }
                state.selectMask.isPainting = true;
                state.selectMask.lastPoint = pt;
                stampSelectionMaskSegment(pt, pt);
                try {canvas.setPointerCapture(e.pointerId);} catch (_) { }
                return;
            }

            if (state.tool === 'path') {
                if (state.path.draftPoints.length === 0 && state.path.paths.length > 0) {
                    const hit = hitTestReshapeHandle(pt);
                    if (hit) {
                        state.path.reshapeDrag = hit;
                        try {canvas.setPointerCapture(e.pointerId);} catch (_) { }
                        return;
                    }
                }

                if (state.path.mode === 'freehand') {
                    state.path.draftPoints = [{x: pt.x, y: pt.y, cx: null, cy: null}];
                    state.path.isDrawingFreehand = true;
                    state.path.nearStartSnap = false;
                    drawPathOverlay();
                    syncPathUiState();
                    try {canvas.setPointerCapture(e.pointerId);} catch (_) { }
                    return;
                }

                const targetPt = state.path.mode === 'magnetic' ? findMagneticSnapPoint(pt.x, pt.y) : pt;

                if (state.path.draftPoints.length >= 3) {
                    const first = state.path.draftPoints[0];
                    const hitDist = Math.hypot(targetPt.x - first.x, targetPt.y - first.y);
                    if (hitDist <= Math.max(14, 18 / state.zoom)) {
                        commitDraftPath(state.path.mode === 'magnetic');
                        return;
                    }
                }

                state.path.draftPoints.push({x: targetPt.x, y: targetPt.y, cx: null, cy: null});
                drawPathOverlay();
                syncPathUiState();
            }
        });

        canvas.addEventListener('pointermove', function (e) {
            if (e.pointerType === 'mouse') {
                updateBrushCursorRing(e.clientX, e.clientY);
            }

            if (state.twoFinger || state.isModifierPanHeld || state.handPan || state.mouseFreePan) return;
            const pt = getImageCoordsFromClient(e.clientX, e.clientY);

            if (state.tool === 'brush' && state.isBrushing) {
                stampBrushSegment(state.lastBrushPoint, pt);
                state.lastBrushPoint = pt;
                renderCompositeDisplay();
                return;
            }

            if (state.tool === 'selectmask' && state.selectMask.isPainting) {
                stampSelectionMaskSegment(state.selectMask.lastPoint, pt);
                state.selectMask.lastPoint = pt;
                return;
            }

            if (state.tool === 'path') {
                if (state.path.reshapeDrag) {
                    const pathIdx = state.path.reshapeDrag.pathIdx;
                    const type = state.path.reshapeDrag.type;
                    const index = state.path.reshapeDrag.index;
                    const pts = state.path.paths[pathIdx].points;
                    if (type === 'node') {
                        pts[index].x = pt.x;
                        pts[index].y = pt.y;
                    } else if (type === 'mid') {
                        const p1 = pts[index];
                        const p2 = pts[(index + 1) % pts.length];
                        p1.cx = 2 * pt.x - 0.5 * (p1.x + p2.x);
                        p1.cy = 2 * pt.y - 0.5 * (p1.y + p2.y);
                    }
                    drawPathOverlay();
                    syncPathUiState();
                    return;
                }

                if (state.path.mode === 'freehand' && state.path.isDrawingFreehand) {
                    const draft = state.path.draftPoints;
                    const last = draft[draft.length - 1];
                    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 3) {
                        const trimmedLoop = checkAndTrimSelfIntersection(draft, pt);
                        if (trimmedLoop) {
                            state.path.draftPoints = trimmedLoop;
                            commitDraftPath(true);
                            return;
                        }

                        draft.push({x: pt.x, y: pt.y, cx: null, cy: null});

                        if (draft.length >= 8) {
                            const snapThresh = Math.max(15, 20 / Math.max(0.35, state.zoom));
                            state.path.nearStartSnap = Math.hypot(pt.x - draft[0].x, pt.y - draft[0].y) <= snapThresh;
                        }
                        drawPathOverlay();
                    }
                    return;
                }

                if (state.path.mode === 'magnetic') {
                    const snapped = findMagneticSnapPoint(pt.x, pt.y);
                    state.path.hoverPoint = snapped;

                    if (state.path.draftPoints.length > 0) {
                        const last = state.path.draftPoints[state.path.draftPoints.length - 1];
                        const stepThresh = Math.max(12, 20 / Math.max(0.5, state.zoom));
                        if (Math.hypot(snapped.x - last.x, snapped.y - last.y) >= stepThresh) {
                            state.path.draftPoints.push({x: snapped.x, y: snapped.y, cx: null, cy: null});
                            syncPathUiState();
                        }
                    }
                    drawPathOverlay();
                    return;
                }

                if (state.path.mode === 'polygonal') {
                    state.path.hoverPoint = pt;
                    drawPathOverlay();
                }

                if (e.pointerType === 'mouse' && state.path.draftPoints.length === 0 && state.path.paths.length > 0) {
                    const hit = hitTestReshapeHandle(pt);
                    canvas.style.cursor = hit ? 'move' : 'crosshair';
                }
            }
        });

        const finishCanvasPointer = function () {
            if (state.isBrushing) {
                state.isBrushing = false;
                pushMaskSnapshot(false);
                renderCompositeDisplay();
            }

            if (state.selectMask.isPainting) {
                state.selectMask.isPainting = false;
                syncSelectionMaskOverlay();
            }

            if (state.tool === 'path') {
                if (state.path.reshapeDrag) {
                    state.path.reshapeDrag = null;
                }
                if (state.path.mode === 'freehand' && state.path.isDrawingFreehand) {
                    state.path.isDrawingFreehand = false;
                    if (state.path.draftPoints.length >= 6) {
                        commitDraftPath(true);
                    } else {
                        cancelActiveDraftPath(true);
                    }
                }
            }
        };

        canvas.addEventListener('pointerup', finishCanvasPointer);
        canvas.addEventListener('pointercancel', finishCanvasPointer);
        canvas.addEventListener('pointerleave', function () {
            const ring = $('brushCursorRing');
            if (ring) ring.style.display = 'none';
        });

        window.addEventListener('paste', function (e) {
            const items = e.clipboardData && e.clipboardData.items;
            if (!items) return;
            const pastedFiles = [];
            for (let i = 0; i < items.length; i++) {
                if (items[i].type.startsWith('image/')) {
                    const blob = items[i].getAsFile();
                    if (blob) pastedFiles.push(blob);
                }
            }
            if (pastedFiles.length > 0) {
                loadMultipleImageFiles(pastedFiles);
                showToast('วางรูปภาพจาก Clipboard สำเร็จ', 'success');
            }
        });
    }

    // =================================================================
    // 13. ACTIVE WORK GUARD & TOOL SWITCHING
    // =================================================================
    const TOOL_TITLES = {
        pan: 'เลื่อนดูและซูมภาพ',
        ai: 'AI ลบพื้นหลังอัตโนมัติ',
        path: 'ตัดเส้นเวกเตอร์และดัดโค้ง',
        selectmask: 'จิ้มเลือกวัตถุและระบายพื้นที่',
        brush: 'ยางลบและพู่กันกู้คืน',
        eyedropper: 'ดูดสีลบเฉพาะสี',
        effects: 'ขอบสติกเกอร์และเงาตกกระทบ',
        backdrop: 'เปลี่ยนพื้นหลังและปรับสีวัตถุ'
    };

    function hasPendingWorkInCurrentTool() {
        if (state.tool === 'path' && (state.path.draftPoints.length > 0 || state.path.paths.length > 0)) {
            return 'คุณมีเส้นตัดที่สร้างค้างไว้ในเครื่องมือ "ตัดเส้น" หากเปลี่ยนหมวดเครื่องมือตอนนี้เส้นที่เลือกไว้จะถูกล้างออก';
        }
        if (state.tool === 'selectmask' && state.selectMask.hasAnyPaint) {
            return 'คุณมีพื้นที่สีแดงที่เลือกค้างไว้ใน "จิ้ม/ระบายเลือก" หากเปลี่ยนหมวดเครื่องมือตอนนี้พื้นที่ที่เลือกไว้จะถูกล้างออก';
        }
        return null;
    }

    function requestToolSwitch(targetTool) {
        if (state.tool === targetTool) {
            toggleSubToolPanel();
            return;
        }

        // Seamless Interoperability: NEVER discard Global Selection or closed paths!
        // Only clear an incomplete unclosed draft stroke if leaving Path mid-draw.
        if (state.tool === 'path' && state.path.draftPoints.length > 0) {
            cancelActiveDraftPath(true);
        }

        applyToolSwitch(targetTool, true);
    }

    function resolveWorkGuard(discardAndProceed) {
        $('workGuardModal').classList.add('hidden');
        const nextTool = state.pendingToolSwitch;
        state.pendingToolSwitch = null;

        if (!discardAndProceed || !nextTool) return;

        if (state.path.draftPoints.length > 0 || state.path.paths.length > 0) clearAllPaths(true);
        if (state.selectMask.hasAnyPaint) clearSelectionMaskOverlay(false);

        applyToolSwitch(nextTool, true);
    }

    function applyToolSwitch(tool, openDrawer) {
        state.tool = tool;
        $('subToolTitle').textContent = TOOL_TITLES[tool] || 'STUDIO';

        if (tool !== 'ai' && state.isHolePunchActive) {
            state.isHolePunchActive = false;
            updateHolePunchButtonUI();
        }

        ['pan', 'ai', 'path', 'selectmask', 'brush', 'eyedropper', 'effects', 'backdrop'].forEach(function (t) {
            const btn = $('rail_' + t);
            if (btn) btn.classList.toggle('active', t === tool);
            const pnl = $('panel_' + t);
            if (pnl) pnl.classList.toggle('hidden', t !== tool);
        });

        const pillHand = $('pillHandBtn');
        if (pillHand) {
            pillHand.classList.toggle('is-active', tool === 'pan');
        }

        syncPathUiState();
        syncSelectionMaskOverlay();

        const vp = $('imageWorkspace');
        const canvas = $('mainCompositeCanvas');
        if (vp) vp.classList.toggle('pan-tool-stage', tool === 'pan');
        if (canvas) {
            if (tool === 'pan') canvas.style.cursor = 'grab';
            else if (tool === 'path' || tool === 'eyedropper') canvas.style.cursor = 'crosshair';
            else if (tool === 'selectmask') canvas.style.cursor = state.selectMask.mode === 'smart' ? 'pointer' : 'none';
            else if (tool === 'brush') canvas.style.cursor = 'none';
            else canvas.style.cursor = state.isHolePunchActive ? 'crosshair' : 'default';
        }

        if (openDrawer && !(isMobile() && state.isMobileDrawerLockedHidden)) {
            openSubToolPanel();
        }
    }

    function toggleQuickHandPan() {
        if (state.tool === 'pan') {
            const back = state.previousToolBeforeQuickHand || 'ai';
            state.previousToolBeforeQuickHand = null;
            requestToolSwitch(back);
        } else {
            state.previousToolBeforeQuickHand = state.tool;
            requestToolSwitch('pan');
        }
    }

    function toggleSubToolPanel() {
        if (state.isSubToolOpen) {
            hideSubToolPanel();
        } else {
            state.isMobileDrawerLockedHidden = false;
            openSubToolPanel();
        }
    }

    function openSubToolPanel() {
        const pop = $('subToolPopover');
        if (!pop) return;
        pop.classList.remove('hidden');
        state.isSubToolOpen = true;
        if ($('drawerToggleLabel')) $('drawerToggleLabel').textContent = 'ซ่อนแผงตั้งค่า';
        updateMobileUnhidePill();
    }

    function hideSubToolPanel() {
        if (isMobile()) state.isMobileDrawerLockedHidden = true;
        const pop = $('subToolPopover');
        if (!pop) return;
        pop.classList.add('hidden');
        state.isSubToolOpen = false;
        if ($('drawerToggleLabel')) $('drawerToggleLabel').textContent = 'แสดงแผงตั้งค่า';
        updateMobileUnhidePill();
    }

    function unhideMobileSubToolPanel() {
        state.isMobileDrawerLockedHidden = false;
        openSubToolPanel();
    }

    function updateMobileUnhidePill() {
        const pill = $('mobileUnhideDrawerPill');
        const inStudio = !$('studioWorkspace').classList.contains('hidden');
        if (!pill) return;
        pill.classList.toggle('hidden', !(inStudio && isMobile() && !state.isSubToolOpen));
    }

    // =================================================================
    // 14. ZOOM & FIT VIEWPORT
    // =================================================================
    function setZoomLevel(nextZoom) {
        if (state.width === 0) return;
        state.zoom = clamp(+(nextZoom).toFixed(2), 0.10, 8.0);
        $('zoomLabel').textContent = Math.round(state.zoom * 100) + '%';

        const mainCanvas = $('mainCompositeCanvas');
        if (mainCanvas) {
            mainCanvas.style.width = Math.round(state.width * state.zoom) + 'px';
            mainCanvas.style.height = Math.round(state.height * state.zoom) + 'px';
        }
        if (state.path.paths.length > 0 || state.path.draftPoints.length > 0) {
            drawPathOverlay();
            syncPathUiState();
        }
    }

    function adjustZoom(delta) {
        setZoomLevel(state.zoom + delta);
    }

    function fitImageToViewport() {
        const vp = $('imageWorkspace');
        if (!vp || state.width === 0) return;
        const padW = isMobile() ? 24 : 44;
        const padH = isMobile() ? 165 : 74;
        const availW = Math.max(200, vp.clientWidth - padW);
        const availH = Math.max(200, vp.clientHeight - padH);
        const fitRatio = Math.min(availW / state.width, availH / state.height) * 0.94;
        setZoomLevel(clamp(fitRatio, 0.10, 3.0));
    }

    // =================================================================
    // 15. IMMUTABLE RGB CANVAS POOL + ALPHA-ONLY UNDO / REDO HISTORY
    // =================================================================
    function extractAlphaChannelFromMask() {
        const imgData = maskCtx.getImageData(0, 0, state.width, state.height).data;
        const len = state.width * state.height;
        const alpha = new Uint8ClampedArray(len);
        for (let i = 3, p = 0; p < len; i += 4, p++) {
            alpha[p] = imgData[i];
        }
        return alpha;
    }

    function restoreAlphaChannelToMask(alphaArr) {
        const len = state.width * state.height;
        const imgData = maskCtx.createImageData(state.width, state.height);
        const data = imgData.data;
        let anyCutout = false;
        for (let i = 0, p = 0; p < len; i += 4, p++) {
            const a = alphaArr[p];
            data[i] = 255;
            data[i + 1] = 255;
            data[i + 2] = 255;
            data[i + 3] = a;
            if (a < 250) anyCutout = true;
        }
        state.hasAlphaCutout = anyCutout;
        maskCtx.putImageData(imgData, 0, 0);
    }

    function captureRgbCanvasSnapshot() {
        currentRgbVersionId++;
        const oC = document.createElement('canvas');
        oC.width = state.width;
        oC.height = state.height;
        oC.getContext('2d').drawImage(originalCanvas, 0, 0);

        let pC = null;
        if (hasProcessedColorLayer) {
            pC = document.createElement('canvas');
            pC.width = state.width;
            pC.height = state.height;
            pC.getContext('2d').drawImage(processedColorCanvas, 0, 0);
        }

        rgbSnapshotStore.set(currentRgbVersionId, {
            origCanvas: oC,
            procCanvas: pC,
            width: state.width,
            height: state.height
        });

        const activeIds = new Set();
        for (let q = 0; q < batchQueue.length; q++) {
            const hArr = batchQueue[q].history || [];
            for (let k = 0; k < hArr.length; k++) {
                if (hArr[k].rgbId) activeIds.add(hArr[k].rgbId);
            }
        }
        for (let k = 0; k < state.history.length; k++) {
            if (state.history[k].rgbId) activeIds.add(state.history[k].rgbId);
        }
        for (const key of rgbSnapshotStore.keys()) {
            if (!activeIds.has(key) && key !== currentRgbVersionId) {
                rgbSnapshotStore.delete(key);
            }
        }

        return currentRgbVersionId;
    }

    function pushMaskSnapshot(includeRgb) {
        if (state.width === 0) return;

        let rgbId = (state.historyIndex >= 0 && state.history[state.historyIndex])
            ? state.history[state.historyIndex].rgbId
            : 0;

        if (includeRgb || !rgbId || !rgbSnapshotStore.has(rgbId)) {
            rgbId = captureRgbCanvasSnapshot();
        }

        const entry = {
            width: state.width,
            height: state.height,
            alpha: extractAlphaChannelFromMask(),
            rgbId: rgbId,
            savedPaths: null,
            effects: Object.assign({}, state.effects),
            colorPolish: Object.assign({}, state.colorPolish),
            edgeChoke: state.edgeChoke,
            aiEdgeFeather: state.aiEdgeFeather,
            aiMode: state.aiMode
        };

        if (state.historyIndex < state.history.length - 1) {
            state.history = state.history.slice(0, state.historyIndex + 1);
        }
        state.history.push(entry);
        if (state.history.length > 30) state.history.shift();
        state.historyIndex = state.history.length - 1;
        updateHistoryButtons();
    }

    function applyHistorySnapshot(entry) {
        if (!entry) return;
        const dimChanged = (entry.width !== state.width || entry.height !== state.height);
        clearStoredAiCaches();

        state.aiMode = entry.aiMode || null;
        updateAiModeButtonsUI();

        if (entry.effects) {
            state.effects = Object.assign({}, entry.effects);
            syncEffectsUiControls();
        }
        if (entry.colorPolish) {
            state.colorPolish = Object.assign({}, entry.colorPolish);
            syncReplaceBgAndPolishUI();
        }
        if (typeof entry.edgeChoke === 'number') {
            state.edgeChoke = entry.edgeChoke;
            if ($('edgeChokeSlider')) $('edgeChokeSlider').value = state.edgeChoke;
            if ($('edgeChokeLabel')) $('edgeChokeLabel').textContent = (state.edgeChoke > 0 ? '+' : '') + state.edgeChoke + 'px';
        }
        if (typeof entry.aiEdgeFeather === 'number') {
            state.aiEdgeFeather = entry.aiEdgeFeather;
            $('aiEdgeFeatherSlider').value = state.aiEdgeFeather;
            $('aiEdgeFeatherLabel').textContent = state.aiEdgeFeather + 'px';
        }

        if (dimChanged) {
            state.width = entry.width;
            state.height = entry.height;
            maskCanvas.width = state.width;
            maskCanvas.height = state.height;
            selectionMaskCanvas.width = state.width;
            selectionMaskCanvas.height = state.height;
            syncCanvasDimensionsToDOM();
        }

        const rgbSnap = entry.rgbId ? rgbSnapshotStore.get(entry.rgbId) : null;
        if (rgbSnap) {
            originalCanvas.width = state.width;
            originalCanvas.height = state.height;
            originalCtx.drawImage(rgbSnap.origCanvas, 0, 0);
            cachedOriginalData = originalCtx.getImageData(0, 0, state.width, state.height).data;
            buildSobelEdgeMap();

            if (rgbSnap.procCanvas) {
                processedColorCanvas.width = state.width;
                processedColorCanvas.height = state.height;
                processedColorCtx.drawImage(rgbSnap.procCanvas, 0, 0);
                hasProcessedColorLayer = true;
            } else {
                hasProcessedColorLayer = false;
            }
        }

        restoreAlphaChannelToMask(entry.alpha);

        if (entry.savedPaths && entry.savedPaths.length > 0 && state.tool === 'path') {
            state.path.paths = JSON.parse(JSON.stringify(entry.savedPaths));
            state.path.activePathIndex = state.path.paths.length - 1;
            drawPathOverlay();
            syncPathUiState();
        }

        if (dimChanged) fitImageToViewport();
        renderCompositeDisplay();
        updateHistoryButtons();
    }

    function performUndo() {
        if (state.historyIndex <= 0) return;
        state.historyIndex--;
        applyHistorySnapshot(state.history[state.historyIndex]);
        showToast('ย้อนกลับ (Undo)', 'info');
    }

    function performRedo() {
        if (state.historyIndex >= state.history.length - 1) return;
        state.historyIndex++;
        applyHistorySnapshot(state.history[state.historyIndex]);
        showToast('ทำซ้ำ (Redo)', 'info');
    }

    function updateHistoryButtons() {
        $('btnUndo').disabled = state.historyIndex <= 0;
        $('btnRedo').disabled = state.historyIndex >= state.history.length - 1;
    }

    // =================================================================
    // 16. BEFORE/AFTER MODAL, CLIPBOARD COPY & BATCH/SINGLE EXPORT
    // =================================================================
    let compareViewMode = 'split';
    let compareZoomMode = 'fit';

    function applyCompareDisplayDimensions() {
        if (state.width === 0) return;
        const stage = $('compareStageScroll');
        const availW = Math.max(260, (stage ? stage.clientWidth : window.innerWidth * 0.9) - 24);
        const availH = Math.max(220, (stage ? stage.clientHeight : window.innerHeight * 0.78) - 24);

        let scale = 1.0;
        if (compareZoomMode === '100') {
            scale = 1.0;
        } else if (compareZoomMode === '200') {
            scale = 2.0;
        } else {
            const maxW = compareViewMode === 'side' && window.innerWidth >= 768 ? (availW - 16) * 0.5 : availW;
            scale = Math.min(maxW / state.width, availH / state.height);
        }

        const dispW = Math.round(state.width * scale);
        const dispH = Math.round(state.height * scale);

        ['compareAfterCanvas', 'compareBeforeCanvas', 'compareSideBeforeCanvas', 'compareSideAfterCanvas'].forEach(function (id) {
            const c = $(id);
            if (!c) return;
            c.style.width = dispW + 'px';
            c.style.height = dispH + 'px';
        });
    }

    function setCompareViewMode(mode) {
        compareViewMode = mode === 'side' ? 'side' : 'split';
        $('compareContainer').classList.toggle('hidden', compareViewMode !== 'split');
        $('compareSideBySideWrap').classList.toggle('hidden', compareViewMode !== 'side');

        const btnSplit = $('cmpMode_split');
        const btnSide = $('cmpMode_side');
        if (btnSplit && btnSide) {
            btnSplit.classList.toggle('is-active', compareViewMode === 'split');
            btnSide.classList.toggle('is-active', compareViewMode === 'side');
        }
        applyCompareDisplayDimensions();
    }

    function setCompareZoomMode(zMode) {
        compareZoomMode = zMode;
        ['fit', '100', '200'].forEach(function (m) {
            const btn = $('cmpZoom_' + m);
            if (btn) btn.classList.toggle('is-active', m === zMode);
        });
        applyCompareDisplayDimensions();
    }

    function setCompareBackdrop(bg) {
        const targets = [$('compareContainer'), $('compareSideAfterFrame')];
        targets.forEach(function (el) {
            if (!el) return;
            el.classList.remove('checkerboard-bg');
            el.style.backgroundColor = '';
            if (bg === 'checker') el.classList.add('checkerboard-bg');
            else if (bg === 'black') el.style.backgroundColor = '#09090B';
            else if (bg === 'white') el.style.backgroundColor = '#FFFFFF';
            else if (bg === 'green') el.style.backgroundColor = '#00B140';
        });

        ['checker', 'black', 'white', 'green'].forEach(function (m) {
            const sw = $('cmpBg_' + m);
            if (sw) sw.classList.toggle('is-active', m === bg);
        });
    }

    function openCompareModal() {
        if (state.width === 0) return;
        const modal = $('compareModal');
        const afterCanvas = $('compareAfterCanvas');
        const beforeCanvas = $('compareBeforeCanvas');
        const sideBefore = $('compareSideBeforeCanvas');
        const sideAfter = $('compareSideAfterCanvas');

        const cleanCutout = buildFinalCutoutCanvas(false);

        [afterCanvas, beforeCanvas, sideBefore, sideAfter].forEach(function (c) {
            if (!c) return;
            c.width = state.width;
            c.height = state.height;
        });

        beforeCanvas.getContext('2d').drawImage(originalCanvas, 0, 0);
        if (sideBefore) sideBefore.getContext('2d').drawImage(originalCanvas, 0, 0);

        const aCtx = afterCanvas.getContext('2d');
        aCtx.clearRect(0, 0, state.width, state.height);
        drawReplaceBackgroundOnCtx(aCtx, state.width, state.height, null);
        aCtx.drawImage(cleanCutout, 0, 0);

        if (sideAfter) {
            const saCtx = sideAfter.getContext('2d');
            saCtx.clearRect(0, 0, state.width, state.height);
            drawReplaceBackgroundOnCtx(saCtx, state.width, state.height, null);
            saCtx.drawImage(cleanCutout, 0, 0);
        }

        $('compareSplitRange').value = 50;
        updateCompareSplit(50);
        modal.classList.remove('hidden');
        setCompareViewMode(compareViewMode);
        setCompareZoomMode('fit');
    }

    function closeCompareModal() {
        $('compareModal').classList.add('hidden');
    }

    function updateCompareSplit(pct) {
        $('compareBeforeClip').style.width = pct + '%';
        $('compareDividerLine').style.left = pct + '%';
    }

    function computeOpaqueBoundingBox(ctx, w, h) {
        const data = ctx.getImageData(0, 0, w, h).data;
        let minX = w, minY = h, maxX = -1, maxY = -1;

        for (let y = 0; y < h; y++) {
            const row = y * w;
            for (let x = 0; x < w; x++) {
                if (data[(row + x) * 4 + 3] > 2) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }

        if (maxX < minX || maxY < minY) {
            return {x: 0, y: 0, width: w, height: h};
        }

        return {
            x: minX,
            y: minY,
            width: maxX - minX + 1,
            height: maxY - minY + 1
        };
    }

    function onExportCanvasSettingChange() {
        const ratioEl = $('exportRatioSelect');
        const padEl = $('exportPaddingSlider');
        if (ratioEl) state.exportOpts.ratio = ratioEl.value || 'orig';
        if (padEl) {
            state.exportOpts.paddingPct = clamp(parseInt(padEl.value, 10) || 0, 0, 25);
            if ($('exportPaddingLabel')) $('exportPaddingLabel').textContent = state.exportOpts.paddingPct + '%';
        }
    }

    function buildFinalExportCanvas(format, bgFillMode) {
        const ratio = ($('exportRatioSelect') && $('exportRatioSelect').value) || 'orig';
        const padPct = ($('exportPaddingSlider') ? (parseInt($('exportPaddingSlider').value, 10) || 0) : 0) / 100;
        const autoTrim = ($('autoTrimExportCheckbox') && $('autoTrimExportCheckbox').checked) || ratio !== 'orig';

        const subjectCanvas = buildFinalCutoutCanvas(autoTrim);
        const forceSolid = (format === 'jpg' || bgFillMode === 'solid') ? '#FFFFFF' : null;

        let outW = subjectCanvas.width;
        let outH = subjectCanvas.height;
        if (ratio === '1:1') { outW = 1080; outH = 1080; }
        else if (ratio === '4:5') { outW = 1080; outH = 1350; }
        else if (ratio === '16:9') { outW = 1920; outH = 1080; }

        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        const outCtx = outCanvas.getContext('2d');

        drawReplaceBackgroundOnCtx(outCtx, outW, outH, forceSolid);

        if (ratio === 'orig') {
            outCtx.drawImage(subjectCanvas, 0, 0);
        } else {
            const availW = Math.max(16, outW * (1 - padPct * 2));
            const availH = Math.max(16, outH * (1 - padPct * 2));
            const scale = Math.min(availW / Math.max(1, subjectCanvas.width), availH / Math.max(1, subjectCanvas.height));
            const dw = subjectCanvas.width * scale;
            const dh = subjectCanvas.height * scale;
            outCtx.imageSmoothingEnabled = true;
            outCtx.imageSmoothingQuality = 'high';
            outCtx.drawImage(subjectCanvas, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
        }
        return outCanvas;
    }

    async function copyCutoutToClipboard() {
        if (state.width === 0) return;
        try {
            const outCanvas = buildFinalExportCanvas('png', 'auto');
            const blob = await new Promise(function (resolve) {
                outCanvas.toBlob(resolve, 'image/png');
            });
            if (!blob) throw new Error('BLOB_FAILED');

            if (navigator.clipboard && window.ClipboardItem) {
                await navigator.clipboard.write([
                    new ClipboardItem({'image/png': blob})
                ]);
                showToast('คัดลอกภาพลง Clipboard แล้ว (กด Ctrl+V วางได้เลย)', 'success');
            } else {
                throw new Error('CLIPBOARD_UNSUPPORTED');
            }
        } catch (_) {
            showToast('เบราว์เซอร์จำกัดสิทธิ์ Clipboard กรุณากดดาวน์โหลดไฟล์ PNG แทน', 'info');
        }
    }

    function exportCutoutImage(format, bgFillMode) {
        if (state.width === 0) return;

        const fmt = format || 'png';
        const outCanvas = buildFinalExportCanvas(fmt, bgFillMode);
        const mimeMap = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
        const mime = mimeMap[fmt] || 'image/png';
        const qVal = $('exportQualitySlider') ? clamp((parseInt($('exportQualitySlider').value, 10) || 95) / 100, 0.5, 1) : 0.95;
        const quality = fmt === 'png' ? undefined : qVal;

        outCanvas.toBlob(function (blob) {
            if (!blob) return;
            const customRaw = $('exportFileNameInput') ? $('exportFileNameInput').value.trim() : '';
            const fallbackBase = state.fileName.replace(/\.[^/.]+$/, '') || 'image';
            const cleanBase = (customRaw || (fallbackBase + '_cutout')).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
            const outName = cleanBase + '.' + fmt;
            if (window.CleverCore && window.CleverCore.utils && window.CleverCore.utils.downloadBlob) {
                window.CleverCore.utils.downloadBlob(blob, outName);
            } else {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = outName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
            }
            showToast('ดาวน์โหลด ' + outName + ' สำเร็จ (' + outCanvas.width + '×' + outCanvas.height + 'px)', 'success');
        }, mime, quality);
    }

    async function runBatchAiAll(mode) {
        if (batchQueue.length === 0) return;
        const origIdx = activeBatchIndex;
        const btnA = $('btnBatchRunAuto');
        const btnB = $('btnBatchRunAdvance');
        if (btnA) btnA.disabled = true;
        if (btnB) btnB.disabled = true;

        try {
            for (let i = 0; i < batchQueue.length; i++) {
                switchToBatchIndex(i);
                showToast('AI กำลังประมวลผลภาพ ' + (i + 1) + ' / ' + batchQueue.length + '...', 'info');
                await runAiAutoCutout(mode === 'advance' ? 'advance' : 'auto');
                saveCurrentSessionToBatchItem(batchQueue[i]);
            }
            if (origIdx >= 0 && origIdx < batchQueue.length) {
                switchToBatchIndex(origIdx);
            }
            showToast('ลบพื้นหลังครบทั้ง ' + batchQueue.length + ' ภาพเรียบร้อยแล้ว!', 'success');
        } finally {
            if (btnA) btnA.disabled = false;
            if (btnB) btnB.disabled = false;
        }
    }

    async function exportAllBatchZip(format) {
        if (batchQueue.length === 0) return;
        const fmt = format || 'png';
        const mimeMap = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
        const mime = mimeMap[fmt] || 'image/png';
        const qVal = $('exportQualitySlider') ? clamp((parseInt($('exportQualitySlider').value, 10) || 95) / 100, 0.5, 1) : 0.95;
        const quality = fmt === 'png' ? undefined : qVal;
        const origIdx = activeBatchIndex;

        if (window.CleverCore && window.CleverCore.utils) {
            window.CleverCore.utils.setLoading(true, 'กำลังรวมไฟล์ภาพทั้งหมด ' + batchQueue.length + ' ภาพเป็น .ZIP...');
        }

        try {
            if (window.CleverCore && window.CleverCore.cdn) {
                await window.CleverCore.cdn.ensureJSZip();
            }
            const zip = new window.JSZip();
            const usedNames = new Set();

            for (let i = 0; i < batchQueue.length; i++) {
                switchToBatchIndex(i);
                const outCanvas = buildFinalExportCanvas(fmt, fmt === 'jpg' ? 'solid' : 'auto');
                const blob = await new Promise(function (resolve) {
                    outCanvas.toBlob(resolve, mime, quality);
                });
                if (!blob) continue;

                const base = (batchQueue[i].fileName.replace(/\.[^/.]+$/, '') || ('image_' + (i + 1))).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_') + '_cutout';
                let fname = base + '.' + fmt;
                let suffix = 2;
                while (usedNames.has(fname.toLowerCase())) {
                    fname = base + '_' + suffix + '.' + fmt;
                    suffix++;
                }
                usedNames.add(fname.toLowerCase());
                zip.file(fname, blob);
            }

            if (origIdx >= 0 && origIdx < batchQueue.length) {
                switchToBatchIndex(origIdx);
            }

            const zipBlob = await zip.generateAsync({
                type: 'blob',
                mimeType: 'application/zip',
                compression: 'DEFLATE',
                compressionOptions: { level: 6 }
            });
            const dateStr = new Date().toISOString().slice(0, 10);
            const zipName = 'CLEVERTENSAI_Cutout_Batch_' + batchQueue.length + '_' + dateStr + '.zip';
            if (window.CleverCore && window.CleverCore.utils && window.CleverCore.utils.downloadBlob) {
                window.CleverCore.utils.downloadBlob(zipBlob, zipName);
            }
            showToast('ดาวน์โหลด ' + zipName + ' (' + batchQueue.length + ' ภาพ) สำเร็จแล้ว', 'success');
        } catch (err) {
            console.error('Batch ZIP Error:', err);
            showToast('ไม่สามารถสร้างไฟล์ .ZIP ได้: ' + (err.message || 'Unknown error'), 'error');
        } finally {
            if (window.CleverCore && window.CleverCore.utils) {
                window.CleverCore.utils.setLoading(false);
            }
        }
    }

    // =================================================================
    // 17. INITIALIZATION (With Global Drag-and-Drop Overlay)
    // =================================================================
    function init() {
        const dropZone = $('dropZone');
        const globalOverlay = $('globalDropOverlay');
        let dragDepth = 0;

        if (dropZone) {
            dropZone.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerImageImport(); }
            });
        }

        window.addEventListener('dragenter', function (e) {
            if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
                dragDepth++;
                if (dropZone) dropZone.classList.add('is-dragover');
                if (globalOverlay && !$('studioWorkspace').classList.contains('hidden')) {
                    globalOverlay.classList.remove('hidden');
                }
            }
        });
        window.addEventListener('dragover', function (e) {
            e.preventDefault();
        });
        window.addEventListener('dragleave', function () {
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0) {
                if (dropZone) dropZone.classList.remove('is-dragover');
                if (globalOverlay) globalOverlay.classList.add('hidden');
            }
        });
        window.addEventListener('drop', function (e) {
            e.preventDefault();
            dragDepth = 0;
            if (dropZone) dropZone.classList.remove('is-dragover');
            if (globalOverlay) globalOverlay.classList.add('hidden');
            const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
            if (files.length > 0) loadMultipleImageFiles(files);
        });

        window.addEventListener('click', function (e) {
            const expWrap = $('exportDropdownWrap');
            if (expWrap && !expWrap.contains(e.target)) {
                closeExportMenu();
            }
        });

        window.addEventListener('resize', function () {
            updateMobileUnhidePill();
            if (state.path.paths.length > 0) syncPathUiState();
        });

        setupWorkspaceAndCanvasEvents();
    }

    Object.assign(window, {
        $: $,
        toggleTheme: toggleTheme,
        toggleExportMenu: toggleExportMenu,
        closeExportMenu: closeExportMenu,
        openShortcutsModal: openShortcutsModal,
        closeShortcutsModal: closeShortcutsModal,
        triggerImageImport: triggerImageImport,
        handleFileInputChange: handleFileInputChange,
        loadDemoSampleImage: loadDemoSampleImage,
        switchToBatchIndex: switchToBatchIndex,
        removeBatchItem: removeBatchItem,
        resetMaskToFullOriginal: resetMaskToFullOriginal,
        runAiAutoCutout: runAiAutoCutout,
        setAiEnginePref: setAiEnginePref,
        setAiSelectionBehavior: setAiSelectionBehavior,
        setAiCombineWithMask: setAiCombineWithMask,
        toggleSelectionVisibility: toggleSelectionVisibility,
        convertPathsToSelection: convertPathsToSelection,
        loadCurrentMaskAsSelection: loadCurrentMaskAsSelection,
        runBatchAiAll: runBatchAiAll,
        onUnmixRangeChange: onUnmixRangeChange,
        onUnmixRangeCommit: onUnmixRangeCommit,
        onEdgeChokeChange: onEdgeChokeChange,
        onAiEdgeFeatherChange: onAiEdgeFeatherChange,
        toggleHolePunchMode: toggleHolePunchMode,
        upscaleLogo2x: upscaleLogo2x,
        setPathScopeMode: setPathScopeMode,
        setPathMode: setPathMode,
        selectMultiPathItem: selectMultiPathItem,
        removeMultiPathItem: removeMultiPathItem,
        undoLastPathPoint: undoLastPathPoint,
        cancelActiveDraftPath: cancelActiveDraftPath,
        clearAllPaths: clearAllPaths,
        commitDraftPath: commitDraftPath,
        applyClosedPathAction: applyClosedPathAction,
        setSelectionBrushMode: setSelectionBrushMode,
        onSelectionToleranceChange: onSelectionToleranceChange,
        onSelectionBrushSizeChange: onSelectionBrushSizeChange,
        onSelectionFeatherChange: onSelectionFeatherChange,
        invertSelectionMask: invertSelectionMask,
        clearSelectionMaskOverlay: clearSelectionMaskOverlay,
        applySelectionMaskAction: applySelectionMaskAction,
        setBrushMode: setBrushMode,
        onBrushSettingChange: onBrushSettingChange,
        onEyedropperTolChange: onEyedropperTolChange,
        setEyedropperContiguous: setEyedropperContiguous,
        onEffectChange: onEffectChange,
        applyEffectPreset: applyEffectPreset,
        resetStickerEffects: resetStickerEffects,
        setReplaceBgMode: setReplaceBgMode,
        setReplaceBgSolid: setReplaceBgSolid,
        setReplaceBgGradient: setReplaceBgGradient,
        onReplaceBgGradInput: onReplaceBgGradInput,
        handleBgReplaceImageUpload: handleBgReplaceImageUpload,
        onColorPolishChange: onColorPolishChange,
        resetReplaceBackgroundAndColor: resetReplaceBackgroundAndColor,
        onExportCanvasSettingChange: onExportCanvasSettingChange,
        setPreviewBackdrop: setPreviewBackdrop,
        setHoldCompare: setHoldCompare,
        requestToolSwitch: requestToolSwitch,
        resolveWorkGuard: resolveWorkGuard,
        toggleQuickHandPan: toggleQuickHandPan,
        toggleSubToolPanel: toggleSubToolPanel,
        hideSubToolPanel: hideSubToolPanel,
        unhideMobileSubToolPanel: unhideMobileSubToolPanel,
        setZoomLevel: setZoomLevel,
        adjustZoom: adjustZoom,
        fitImageToViewport: fitImageToViewport,
        performUndo: performUndo,
        performRedo: performRedo,
        pushMaskSnapshot: pushMaskSnapshot,
        openCompareModal: openCompareModal,
        closeCompareModal: closeCompareModal,
        updateCompareSplit: updateCompareSplit,
        setCompareViewMode: setCompareViewMode,
        setCompareZoomMode: setCompareZoomMode,
        setCompareBackdrop: setCompareBackdrop,
        copyCutoutToClipboard: copyCutoutToClipboard,
        exportCutoutImage: exportCutoutImage,
        exportAllBatchZip: exportAllBatchZip,
        exportAllBatchImages: exportAllBatchZip
    });

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();