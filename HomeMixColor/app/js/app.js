// =====================================================================
// 3. APPLICATION STATE & INITIALIZATION
// =====================================================================
const MAX_SLOTS = 8;

function detectThemeMode() {
    const root = document.documentElement;
    if (root.classList.contains('dark')) {
        return root.classList.contains('dark-warm') ? 'dark-warm' : 'dark';
    }
    return 'light';
}

function updateThemeButtonUI() {
    const mode = detectThemeMode();
    const isDark = mode === 'dark' || mode === 'dark-warm';
    const icon = document.getElementById('themeToggleIcon');
    const label = document.getElementById('themeToggleLabel');
    const hint = document.getElementById('themeToggleHint');

    if (icon) {
        icon.className = isDark
            ? 'fa-solid fa-sun w-4 text-center text-amber-300 shrink-0'
            : 'fa-solid fa-moon w-4 text-center text-slate-600 shrink-0';
    }
    if (label) {
        label.textContent = mode === 'dark-warm'
            ? 'โหมดกลางคืน (เทาอมอุ่น)'
            : isDark
                ? 'โหมดกลางคืน'
                : 'โหมดสว่าง';
    }
    if (hint) {
        hint.textContent = isDark
            ? 'กดเพื่อเปลี่ยนเป็นโหมดกลางวัน'
            : 'กดเพื่อเปลี่ยนเป็นโหมดกลางคืน';
    }
}

function toggleTheme() {
    if (window.CleverCore && window.CleverCore.theme) {
        const next = window.CleverCore.theme.toggle();
        updateThemeButtonUI();
        if (state.activeWorkspaceTab === 'solver') updateSidebarSolverPreview();
        showToast(next === 'dark' ? 'Soft Charcoal Dark Mode' : 'Alabaster Light Mode');
        return;
    }
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', !isCurrentlyDark);
    if (isCurrentlyDark) document.documentElement.classList.remove('dark-warm');
    updateThemeButtonUI();
    if (state.activeWorkspaceTab === 'solver') updateSidebarSolverPreview();
}

// เรียกตอนโหลดหน้าเพื่อตั้งปุ่มให้ตรงกับโหมดปัจจุบันทันที
updateThemeButtonUI();

function setDarkToneVariant(variant) {
    const isWarm = variant === 'warm';
    if (window.CleverCore && window.CleverCore.theme) {
        window.CleverCore.theme.setDarkTone(isWarm ? 'warm' : 'charcoal');
    } else {
        document.documentElement.classList.toggle('dark-warm', isWarm);
    }
    showToast(isWarm ? 'Warm Graphite Dark Mode' : 'Soft Charcoal Dark Mode');
}

function createEmptySlot(uid) {
    return {
        uid,
        hex: null,
        rawCmyk: null,
        label: '',
        amount: 1,
        inputMode: 'percent',
        rawInputText: '',
        rawInputFormat: '',
        draftChannels: {},
        errorMsg: ''
    };
}

function createInitialThreeSlots() {
    return [1, 2, 3].map(uid => createEmptySlot(uid));
}

function createEmptySolverPrimarySlot(uid) {
    return {
        uid,
        hex: null,
        label: '',
        inputMode: 'percent',
        rawInputText: '',
        rawInputFormat: '',
        maxStock: '',
        draftChannels: {},
        errorMsg: ''
    };
}

function createInitialSolverPrimarySlots() {
    return [201, 202, 203].map(uid => createEmptySolverPrimarySlot(uid));
}

const MIXING_MODEL_META = {
    cmyk: {
        id: 'cmyk',
        shortLabel: 'CMYK Direct',
        fullLabel: 'CMYK Direct Average (เฉลี่ยหมึกพิมพ์ตรงตัว)',
        desc: 'เฉลี่ยค่าหมึก C, M, Y, K โดยตรงตามน้ำหนักส่วนผสม (Mass Balance) เหมาะกับโรงผลิตหมึกพิมพ์',
        notice: 'หมายเหตุ: คำนวณจากค่าเฉลี่ยหมึกโดยตรง (Mass Balance) สี Preview บนหน้าจอเป็นการจำลองด้วยแสง sRGB และยังไม่รวมปัจจัยการซึมหมึกของกระดาษ (Dot Gain) หรือสภาพแสงหน้างาน'
    },
    km: {
        id: 'km',
        shortLabel: 'Kubelka-Munk',
        fullLabel: 'Kubelka-Munk K/S (จำลองเม็ดสีจริง / Spectro)',
        desc: 'คำนวณการดูดกลืนและกระเจิงแสง (K/S) ของเม็ดสีจริง ใกล้เคียงค่าจากเครื่องวัดสี X-Rite / Spectro',
        notice: 'หมายเหตุ: จำลองการดูดกลืนและกระเจิงแสง (Optical K/S) ผลลัพธ์หน้างานจริงอาจคลาดเคลื่อนตามความทึบแสงของเนื้อสี พื้นผิววัสดุ และอุณหภูมิแสงสว่าง'
    },
    ryb: {
        id: 'ryb',
        shortLabel: 'RYB Pigment',
        fullLabel: 'RYB Pigment (แม่สีงานศิลปะ)',
        desc: 'จำลองวงล้อแม่สีศิลปะ แดง-เหลือง-น้ำเงิน (เช่น น้ำเงินผสมเหลืองได้เขียวสด)',
        notice: 'หมายเหตุ: จำลองตามทฤษฎีวงล้อแม่สีศิลปะ (Subtractive RYB) เฉดสีจริงขึ้นอยู่กับความเข้มข้นของเม็ดสี (Pigment Load) และตัวทำละลาย'
    },
    rgb: {
        id: 'rgb',
        shortLabel: 'RGB Light',
        fullLabel: 'RGB Light Average (เฉลี่ยค่าแสงดิจิทัล)',
        desc: 'เฉลี่ยค่าแสง R, G, B โดยตรง เหมาะกับงานออกแบบหน้าจอ เว็บไซต์ และ UI',
        notice: 'หมายเหตุ: คำนวณจากการผสมค่าแสงดิจิทัล (Additive RGB) สำหรับหน้าจอเท่านั้น ไม่สามารถใช้เป็นอัตราส่วนผสมหมึกพิมพ์ได้โดยตรง'
    }
};

let state = {
    activeWorkspaceTab: 'mixer',
    activeFormat: 'CMYK',
    mixingModel: 'cmyk',
    mixingUnit: 'ส่วน (Part)',
    slots: createInitialThreeSlots(),
    resultHex: null,
    resultRawCmyk: null,
    sampleCategory: 'ทั้งหมด',
    sampleSearch: '',
    sampleTargetContext: 'mixer',
    sampleTargetSlotIndex: -1,
    pendingDuplicate: null,
    activeSamplingSlotIndex: -1,
    samplingTargetMode: 'slot',
    imageSampledHex: '#E11D48',
    solver: {
        inputMode: 'percent',
        targetHex: null,
        targetRawText: '',
        isEditingTarget: false,
        draftChannels: {},
        errorMsg: '',
        totalVolume: 100,
        recipeCount: 10,
        matchRangeRaw: '0-100',
        minMatchPct: 0,
        maxMatchPct: 100,
        primarySlots: createInitialSolverPrimarySlots(),
        candidates: [],
        selectedCandidateId: null,
        maxAchievableMatchPct: null,
        stockWarningMsg: '',
        showMissingColorAdvice: false,
        isDirty: false
    }
};

let nextSlotUid = 4;
let nextSolverPrimaryUid = 204;
let toastTimer = null;

// =====================================================================
// 8. UNIVERSAL FULL-VIEWPORT EXPAND COLOR MODAL ENGINE
// =====================================================================
function openSingleColorExpandModal(options) {
    const {
        hex,
        sourceBadge = 'COLOR DETAIL',
        customTitle = '',
        rawEnteredCode = '',
        amountText = '',
        sharePctText = ''
    } = options;

    const norm = normalizeHex(hex);
    if (!norm) {
        showToast('ยังไม่มีสีในช่องนี้ให้ขยายดู');
        return;
    }

    const fmt = state.activeFormat;
    const colorName = customTitle || resolveColorNameByHex(norm);
    const displayCode = rawEnteredCode || formatHexInSelectedSystem(norm, fmt, 'percent');
    const rgb = hexToRgb(norm);
    const useDarkText = getRelativeLuminance(rgb) > 0.45;

    document.getElementById('expandModalHeaderTitle').textContent = `${colorName} • ${displayCode}`;
    document.getElementById('expandModalHeaderSub').textContent = `${sourceBadge} • ${fmt}`;

    const bodyEl = document.getElementById('expandModalBody');
    bodyEl.innerHTML = `
        <div class="w-full flex-grow min-h-[340px] rounded-2xl border border-[var(--border-color)] p-6 sm:p-8 flex flex-col justify-between transition-colors"
            style="background-color: ${norm};">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="px-3 py-1 rounded-xl bg-slate-950/80 text-white font-mono text-xs font-bold">
                    ${escapeHtml(sourceBadge)}
                </span>
                ${amountText ? `
                    <span class="px-3 py-1 rounded-xl bg-white/95 text-slate-950 font-mono text-xs font-extrabold">
                        ${escapeHtml(amountText)} ${sharePctText ? `(${escapeHtml(sharePctText)})` : ''}
                    </span>
                ` : ''}
            </div>

            <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-6">
                <div class="space-y-1">
                    <div class="text-xs font-bold uppercase tracking-wider ${useDarkText ? 'text-slate-950/75' : 'text-white/75'}">
                        ชื่อสี (Color Name)
                    </div>
                    <div class="text-2xl sm:text-4xl font-extrabold ${useDarkText ? 'text-slate-950' : 'text-white'}">
                        ${escapeHtml(colorName)}
                    </div>
                    <div class="text-xs font-bold uppercase tracking-wider pt-2 ${useDarkText ? 'text-slate-950/75' : 'text-white/75'}">
                        โค้ดสี (${escapeHtml(fmt)})
                    </div>
                    <div class="font-mono text-lg sm:text-2xl font-extrabold ${useDarkText ? 'text-slate-950' : 'text-white'}">
                        ${escapeHtml(displayCode)}
                    </div>
                </div>

                <button type="button" onclick="copyToClipboardSafe('${escapeHtml(displayCode)}')"
                    class="self-start sm:self-end px-4 py-2.5 rounded-xl bg-slate-950/85 hover:bg-[#E11D48] text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0">
                    <i class="fa-regular fa-copy"></i>
                    <span>คัดลอกโค้ดสี</span>
                </button>
            </div>
        </div>
    `;

    document.getElementById('expandColorModal').classList.remove('hidden');
}

function openComparisonExpandModal(targetHex, targetRawCode, mixedHex, matchPct, rankNum) {
    const tNorm = normalizeHex(targetHex);
    const mNorm = normalizeHex(mixedHex);
    if (!tNorm || !mNorm) {
        showToast('กรุณากำหนดสีเป้าหมายและเลือกสูตรก่อนขยายเปรียบเทียบ');
        return;
    }

    const fmt = state.activeFormat;
    const tName = resolveColorNameByHex(tNorm);
    const mName = resolveColorNameByHex(mNorm);
    const tCodeActive = targetRawCode || formatHexInSelectedSystem(tNorm, fmt, 'percent');
    const mCodeActive = formatHexInSelectedSystem(mNorm, fmt, 'percent');

    const tDark = getRelativeLuminance(hexToRgb(tNorm)) > 0.45;
    const mDark = getRelativeLuminance(hexToRgb(mNorm)) > 0.45;

    document.getElementById('expandModalHeaderTitle').textContent = `เปรียบเทียบสีเป้าหมาย vs สูตรที่ #${rankNum} • ${matchPct}% MATCH`;
    document.getElementById('expandModalHeaderSub').textContent = `TARGET VS FORMULA #${rankNum} • ${matchPct}% MATCH • ${fmt}`;

    const bodyEl = document.getElementById('expandModalBody');
    bodyEl.innerHTML = `
        <div class="w-full flex-grow min-h-[340px] rounded-2xl border border-[var(--border-color)] overflow-hidden grid grid-cols-1 md:grid-cols-2 relative">
            <div class="z-10 md:absolute md:top-5 md:left-1/2 md:-translate-x-1/2 bg-slate-950/85 text-white px-4 py-2 rounded-2xl font-mono text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-md">
                <span class="w-2 h-2 rounded-full bg-[#E11D48]"></span>
                <span>${matchPct}% MATCH</span>
            </div>

            <div class="p-6 sm:p-8 flex flex-col justify-between min-h-[200px]" style="background-color: ${tNorm};">
                <span class="self-start px-3 py-1 rounded-xl bg-slate-950/80 text-white font-mono text-xs font-bold">
                    สีเป้าหมาย (TARGET)
                </span>
                <div class="space-y-1 pt-8">
                    <div class="text-xs font-bold uppercase ${tDark ? 'text-slate-950/75' : 'text-white/75'}">ชื่อสี</div>
                    <div class="text-xl sm:text-3xl font-extrabold ${tDark ? 'text-slate-950' : 'text-white'}">${escapeHtml(tName)}</div>
                    <div class="text-xs font-bold uppercase pt-2 ${tDark ? 'text-slate-950/75' : 'text-white/75'}">โค้ดสี (${escapeHtml(fmt)})</div>
                    <div class="font-mono text-base sm:text-xl font-extrabold ${tDark ? 'text-slate-950' : 'text-white'}">${escapeHtml(tCodeActive)}</div>
                </div>
            </div>

            <div class="p-6 sm:p-8 flex flex-col justify-between min-h-[200px]" style="background-color: ${mNorm};">
                <span class="self-start md:self-end px-3 py-1 rounded-xl bg-slate-950/80 text-white font-mono text-xs font-bold">
                    สีจากสูตรที่ #${rankNum} (${matchPct}% MATCH)
                </span>
                <div class="space-y-1 pt-8 md:text-right">
                    <div class="text-xs font-bold uppercase ${mDark ? 'text-slate-950/75' : 'text-white/75'}">ชื่อสี</div>
                    <div class="text-xl sm:text-3xl font-extrabold ${mDark ? 'text-slate-950' : 'text-white'}">${escapeHtml(mName)}</div>
                    <div class="text-xs font-bold uppercase pt-2 ${mDark ? 'text-slate-950/75' : 'text-white/75'}">โค้ดสี (${escapeHtml(fmt)})</div>
                    <div class="font-mono text-base sm:text-xl font-extrabold ${mDark ? 'text-slate-950' : 'text-white'}">${escapeHtml(mCodeActive)}</div>
                </div>
            </div>
        </div>
    `;

    document.getElementById('expandColorModal').classList.remove('hidden');
}

function closeExpandColorModal() {
    const modal = document.getElementById('expandColorModal');
    if (modal) modal.classList.add('hidden');
}

function expandTab1SlotModal(slotIndex) {
    const slot = state.slots[slotIndex];
    if (!slot || !slot.hex) return;
    const filled = getFilledSlots();
    const totalAmt = filled.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const amt = Number(slot.amount) || 0;
    const pct = totalAmt > 0 ? `${((amt / totalAmt) * 100).toFixed(1)}%` : '0.0%';

    openSingleColorExpandModal({
        hex: slot.hex,
        sourceBadge: `PIGMENT #${slotIndex + 1}`,
        customTitle: slot.label,
        rawEnteredCode: slot.rawInputText || formatHexInSelectedSystem(slot.hex, state.activeFormat, slot.inputMode || 'percent'),
        amountText: `${amt} ${state.mixingUnit}`,
        sharePctText: pct
    });
}

function expandTab1MixedResultModal() {
    if (!state.resultHex) {
        showToast('กรุณากรอกสีอย่างน้อย 1 ช่องก่อนขยายดูผลลัพธ์');
        return;
    }
    const filled = getFilledSlots();
    const totalAmt = filled.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);

    openSingleColorExpandModal({
        hex: state.resultHex,
        sourceBadge: `MIXED SWATCH (${filled.length} ส่วนผสม)`,
        customTitle: resolveColorNameByHex(state.resultHex),
        rawEnteredCode: getMixedResultDisplayCode('percent'),
        amountText: `${Number(totalAmt.toFixed(2))} ${state.mixingUnit}`,
        sharePctText: '100%'
    });
}

function expandSolverTargetModal() {
    if (!state.solver.targetHex) {
        showToast('ยังไม่ได้กำหนดสีเป้าหมาย');
        return;
    }
    openSingleColorExpandModal({
        hex: state.solver.targetHex,
        sourceBadge: 'SOLVER • TARGET COLOR',
        customTitle: resolveColorNameByHex(state.solver.targetHex),
        rawEnteredCode: state.solver.targetRawText || formatHexInSelectedSystem(state.solver.targetHex, state.activeFormat, state.solver.inputMode)
    });
}

function expandSolverPrimarySlotModal(priIndex) {
    const slot = state.solver.primarySlots[priIndex];
    if (!slot || !slot.hex) return;
    openSingleColorExpandModal({
        hex: slot.hex,
        sourceBadge: `SOLVER • PIGMENT #${priIndex + 1}`,
        customTitle: slot.label,
        rawEnteredCode: slot.rawInputText || formatHexInSelectedSystem(slot.hex, state.activeFormat, slot.inputMode || 'percent')
    });
}

// =====================================================================
// 9. LEFT STUDIO RAIL MODE SWITCHER & 12-SYSTEM MODAL
// =====================================================================
function switchWorkspaceMode(tabName) {
    state.activeWorkspaceTab = tabName;
    const tabIds = ['mixer', 'solver'];

    tabIds.forEach(id => {
        const sec = document.getElementById(`workspaceTab-${id}`);
        const btn = document.getElementById(`modeTabBtn-${id}`);
        const isActive = id === tabName;
        if (sec) sec.classList.toggle('hidden', !isActive);
        if (btn) {
            btn.className = `px-4 py-3 rounded-2xl font-bold text-sm flex items-center gap-3 transition cursor-pointer ${isActive
                ? 'bg-[#E11D48] text-white shadow-sm'
                : 'studio-muted hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]'
                }`;
        }
    });

    const sidebarSolverBox = document.getElementById('sidebarSolverControlBox');
    if (sidebarSolverBox) {
        sidebarSolverBox.classList.toggle('hidden', tabName !== 'solver');
    }

    if (tabName === 'solver') {
        renderSolverPanel();
    }
}

function updateTopFormatExplanation() {
    const fmt = state.activeFormat;
    const meta = COLOR_FORMAT_META[fmt] || COLOR_FORMAT_META.CMYK;

    const badgeEl = document.getElementById('topFormatBadge');
    const titleEl = document.getElementById('topFormatTitle');
    const exEl = document.getElementById('topFormatExample');
    const btnLabelEl = document.getElementById('activeSystemBtnLabel');
    const mobilePill = document.getElementById('mobileActiveSystemPill');
    const printBadgeEl = document.getElementById('printPreviewFormatBadge');

    if (badgeEl) badgeEl.textContent = fmt;
    if (titleEl) titleEl.textContent = meta.title;
    if (exEl) exEl.textContent = formatHexInSelectedSystem('#E11D48', fmt, 'percent');
    if (btnLabelEl) btnLabelEl.textContent = fmt;
    if (mobilePill) mobilePill.textContent = fmt;
    if (printBadgeEl) printBadgeEl.textContent = fmt;
}

function renderColorSystemsModalGrid() {
    const grid = document.getElementById('colorSystemsModalGrid');
    if (!grid) return;

    grid.innerHTML = Object.keys(COLOR_FORMAT_META).map(fmt => {
        const meta = COLOR_FORMAT_META[fmt];
        const isActive = state.activeFormat === fmt;
        const channelSummary = meta.channels.map(c => c.labelPct).join(' | ');
        const exampleStr = formatHexInSelectedSystem('#E11D48', fmt, 'percent');

        return `
            <button type="button" onclick="selectColorSystemFromModal('${fmt}')"
                class="p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between cursor-pointer ${isActive
                ? 'border-[#E11D48] bg-[#E11D48]/8 shadow-sm'
                : 'border-[var(--border-color)] studio-panel hover:border-[#E11D48]/60'
            }">
                <div>
                    <div class="flex items-center justify-between gap-2 mb-1.5">
                        <span class="px-2.5 py-0.5 rounded-md font-mono text-xs font-extrabold ${isActive ? 'bg-[#E11D48] text-white' : 'bg-slate-900 dark:bg-slate-800 text-white'
            }">
                            ${fmt}
                        </span>
                        ${isActive
                ? '<span class="font-mono text-[10px] font-extrabold text-[#E11D48]"><i class="fa-solid fa-circle-check mr-1"></i>กำลังใช้งาน</span>'
                : `<span class="font-mono text-[10px] studio-muted">${meta.channels.length} ช่องกรอก</span>`}
                    </div>
                    <div class="text-xs font-extrabold mt-1">${escapeHtml(meta.title)}</div>
                    <p class="text-[11px] studio-muted mt-1 leading-relaxed">${escapeHtml(meta.desc)}</p>
                </div>
                <div class="mt-3 pt-2 border-t border-[var(--border-color)] space-y-1 font-mono text-[10px]">
                    <div class="studio-muted">ช่องกรอก: <strong class="text-[var(--text-primary)]">${escapeHtml(channelSummary)}</strong></div>
                    <div class="studio-muted">ตัวอย่าง: <strong class="text-[#E11D48]">${escapeHtml(exampleStr)}</strong></div>
                </div>
            </button>
        `;
    }).join('');
}

function openSystemSelectorModal() {
    renderColorSystemsModalGrid();
    const modal = document.getElementById('systemSelectorModal');
    if (modal) modal.classList.remove('hidden');
}

function closeSystemSelectorModal() {
    const modal = document.getElementById('systemSelectorModal');
    if (modal) modal.classList.add('hidden');
}

function selectColorSystemFromModal(newFormat) {
    const oldFormat = state.activeFormat;
    state.activeFormat = newFormat;
    state.slots.forEach(s => {
        const scaleMode = s.inputMode || 'percent';
        if (s.hex) {
            s.rawInputText = formatHexInSelectedSystem(s.hex, newFormat, scaleMode);
            s.rawInputFormat = newFormat;
        }
        s.draftChannels = translateDraftChannels(s.draftChannels, oldFormat, newFormat, scaleMode, scaleMode);
        s.errorMsg = '';
    });
    state.solver.draftChannels = state.solver.targetHex
        ? hexToDraftChannels(state.solver.targetHex, newFormat, state.solver.inputMode)
        : translateDraftChannels(state.solver.draftChannels, oldFormat, newFormat, state.solver.inputMode, state.solver.inputMode);
    state.solver.targetRawText = state.solver.targetHex
        ? formatHexInSelectedSystem(state.solver.targetHex, newFormat, state.solver.inputMode)
        : '';
    state.solver.errorMsg = '';
    state.solver.primarySlots.forEach(p => {
        const scaleMode = p.inputMode || 'percent';
        if (p.hex) {
            p.rawInputText = formatHexInSelectedSystem(p.hex, newFormat, scaleMode);
            p.rawInputFormat = newFormat;
        }
        p.draftChannels = translateDraftChannels(p.draftChannels, oldFormat, newFormat, scaleMode, scaleMode);
        p.errorMsg = '';
    });

    closeSystemSelectorModal();
    syncAll();
    showToast(`เปลี่ยนระบบโค้ดสีหลักเป็น ${newFormat} แล้ว`);
}

// =====================================================================
// 10. EXTERNAL COLOR SAMPLING (EYEDROPPER + IMAGE LOUPE PICKER)
// =====================================================================
async function runUniversalScreenSampler(mode, slotIdx = -1) {
    state.samplingTargetMode = mode;
    state.activeSamplingSlotIndex = slotIdx;

    if ('EyeDropper' in window) {
        try {
            const eyeDropper = new EyeDropper();
            const result = await eyeDropper.open();
            const pickedHex = normalizeHex(result.sRGBHex);
            if (pickedHex) routeSampledHex(pickedHex, 'ดูดสีหน้าจอ (EyeDropper)');
            return;
        } catch (_) {
            return;
        }
    }

    showToast('เบราว์เซอร์ไม่รองรับ EyeDropper API — เปิดตัวเลือกสีสำรองให้แล้ว');
    const colorInput = document.getElementById('hiddenNativeColorInput');
    if (!colorInput) return;
    colorInput.value = '#E11D48';
    colorInput.onchange = function () {
        const pickedHex = normalizeHex(colorInput.value);
        if (pickedHex) routeSampledHex(pickedHex, 'ตัวดูดสีสำรอง');
    };
    colorInput.click();
}

function runUniversalImageSampler(mode, slotIdx = -1) {
    state.samplingTargetMode = mode;
    state.activeSamplingSlotIndex = slotIdx;
    const fileInput = document.getElementById('hiddenImageFileInput');
    if (!fileInput) return;
    fileInput.value = '';
    fileInput.onchange = function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function (ev) {
            const img = new Image();
            img.onload = function () {
                openImageSamplerModalWithImage(img);
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    };
    fileInput.click();
}

function routeSampledHex(hex, sourceLabel) {
    const mode = state.samplingTargetMode;
    const idx = state.activeSamplingSlotIndex;
    if (mode === 'solver-target') {
        applyHexToSolverTarget(hex, sourceLabel);
    } else if (mode === 'solver-primary' && idx >= 0) {
        populateSolverPrimarySlotWithHex(idx, hex, sourceLabel);
    } else if (idx >= 0) {
        populateSlotWithSampledHex(idx, hex, sourceLabel);
    }
}

function openImageSamplerModalWithImage(img) {
    const modal = document.getElementById('imageSamplerModal');
    const canvas = document.getElementById('imageSamplerCanvas');
    const loupe = document.getElementById('imageMagnifierLoupe');
    const fmtEl = document.getElementById('imgSamplerActiveFmt');
    if (!modal || !canvas) return;

    let cardScale = 'percent';
    if (state.samplingTargetMode === 'solver-target') cardScale = state.solver.inputMode;
    else if (state.samplingTargetMode === 'solver-primary' && state.solver.primarySlots[state.activeSamplingSlotIndex]) {
        cardScale = state.solver.primarySlots[state.activeSamplingSlotIndex].inputMode;
    } else if (state.slots[state.activeSamplingSlotIndex]) {
        cardScale = state.slots[state.activeSamplingSlotIndex].inputMode;
    }

    if (fmtEl) fmtEl.textContent = `${state.activeFormat} (${cardScale === 'decimal' ? '0.00–1.00' : '0–100%'})`;

    const maxW = 760;
    const maxH = 420;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));

    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const centerData = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
    updateImageSamplerPreview(rgbToHex(centerData[0], centerData[1], centerData[2]));

    const getCanvasCoords = ev => {
        const rect = canvas.getBoundingClientRect();
        const x = Math.max(0, Math.min(canvas.width - 1, Math.floor(((ev.clientX - rect.left) / rect.width) * canvas.width)));
        const y = Math.max(0, Math.min(canvas.height - 1, Math.floor(((ev.clientY - rect.top) / rect.height) * canvas.height)));
        return {x, y};
    };

    canvas.onmousemove = function (ev) {
        if (!loupe) return;
        const {x, y} = getCanvasCoords(ev);
        loupe.classList.remove('hidden');
        const lCtx = loupe.getContext('2d');
        lCtx.imageSmoothingEnabled = false;
        lCtx.clearRect(0, 0, 96, 96);
        lCtx.drawImage(canvas, Math.max(0, x - 6), Math.max(0, y - 6), 12, 12, 0, 0, 96, 96);
        lCtx.strokeStyle = '#E11D48';
        lCtx.lineWidth = 2;
        lCtx.strokeRect(42, 42, 12, 12);
    };

    canvas.onmouseleave = function () {
        if (loupe) loupe.classList.add('hidden');
    };

    canvas.onclick = function (ev) {
        const {x, y} = getCanvasCoords(ev);
        const px = ctx.getImageData(x, y, 1, 1).data;
        updateImageSamplerPreview(rgbToHex(px[0], px[1], px[2]));
    };

    modal.classList.remove('hidden');
}

function updateImageSamplerPreview(hex) {
    state.imageSampledHex = hex;
    let cardScale = 'percent';
    if (state.samplingTargetMode === 'solver-target') cardScale = state.solver.inputMode;
    else if (state.samplingTargetMode === 'solver-primary' && state.solver.primarySlots[state.activeSamplingSlotIndex]) {
        cardScale = state.solver.primarySlots[state.activeSamplingSlotIndex].inputMode;
    } else if (state.slots[state.activeSamplingSlotIndex]) {
        cardScale = state.slots[state.activeSamplingSlotIndex].inputMode;
    }

    const swatch = document.getElementById('imgSamplerPickedSwatch');
    const codeEl = document.getElementById('imgSamplerPickedCode');
    const nameEl = document.getElementById('imgSamplerPickedName');
    if (swatch) swatch.style.backgroundColor = hex;
    if (codeEl) codeEl.textContent = formatHexInSelectedSystem(hex, state.activeFormat, cardScale);
    if (nameEl) nameEl.textContent = resolveColorNameByHex(hex);
}

function closeImageSamplerModal() {
    const modal = document.getElementById('imageSamplerModal');
    if (modal) modal.classList.add('hidden');
}

function confirmImageSampledColor() {
    const hex = state.imageSampledHex;
    closeImageSamplerModal();
    if (hex) routeSampledHex(hex, 'ดูดสีจากรูปภาพ');
}

function populateSlotWithSampledHex(slotIndex, hex, sourceLabel) {
    const slot = state.slots[slotIndex];
    if (!slot) return;
    const fmt = state.activeFormat;
    const scaleMode = slot.inputMode || 'percent';
    slot.draftChannels = hexToDraftChannels(hex, fmt, scaleMode);
    slot.errorMsg = '';
    renderColorSlotsGrid();
    showToast(`${sourceLabel}: แสดงพรีวิว ${formatHexInSelectedSystem(hex, fmt, scaleMode)} แล้ว (กด "นำเข้าแม่สี" เพื่อยืนยัน)`);
}

// =====================================================================
// 11. CONTEXT-AWARE SAMPLE COLOR LIBRARY MODAL (240 SWATCHES)
// =====================================================================
function openSampleColorsModalForActiveContext(slotIndex = -1) {
    if (state.activeWorkspaceTab === 'solver') {
        openSampleColorsModal('solver-primary', slotIndex);
    } else {
        openSampleColorsModal('mixer', slotIndex);
    }
}

function openSampleColorsModal(context = 'mixer', slotIndex = -1) {
    state.sampleTargetContext = context;
    state.sampleTargetSlotIndex = slotIndex;
    renderSampleColorsModal();
    const modal = document.getElementById('sampleColorsModal');
    if (modal) modal.classList.remove('hidden');
}

function setSampleModalContext(newContext) {
    if (!['mixer', 'solver-target', 'solver-primary'].includes(newContext)) return;
    state.sampleTargetContext = newContext;
    if (newContext !== 'solver-primary' && newContext !== 'mixer') {
        state.sampleTargetSlotIndex = -1;
    }
    renderSampleColorsModal();
}

function closeSampleColorsModal() {
    const modal = document.getElementById('sampleColorsModal');
    if (modal) modal.classList.add('hidden');
}

function setSampleCategory(category) {
    state.sampleCategory = category;
    renderSampleColorsModal();
}

function handleSampleSearchInput(val) {
    state.sampleSearch = val;
    renderSampleColorsModal();
}

function renderSampleDestinationBar() {
    const barEl = document.getElementById('sampleDestinationBar');
    const descEl = document.getElementById('sampleModalContextDesc');
    const hintEl = document.getElementById('sampleModalFooterHint');
    const fmt = state.activeFormat;
    const ctx = state.sampleTargetContext;

    if (descEl) {
        let ctxText = state.sampleTargetSlotIndex >= 0
            ? `ผสมสีปกติ (พรีวิวในการ์ด #${state.sampleTargetSlotIndex + 1})`
            : 'ผสมสีปกติ (พรีวิวในการ์ดแม่สี)';
        if (ctx === 'solver-target') ctxText = 'คำนวณสูตร (พรีวิวสีเป้าหมาย Step 1)';
        else if (ctx === 'solver-primary') {
            ctxText = state.sampleTargetSlotIndex >= 0
                ? `คำนวณสูตร (พรีวิวแม่สีที่ #${state.sampleTargetSlotIndex + 1})`
                : 'คำนวณสูตร (พรีวิวแม่สี Step 3)';
        }
        descEl.innerHTML = `ACTIVE SYSTEM: <span id="sampleModalActiveFormat" class="text-[#FB7185] font-bold">${escapeHtml(fmt)}</span> • ปลายทาง: <span class="text-white font-bold">${escapeHtml(ctxText)}</span>`;
    }

    if (barEl) {
        const isSolverMode = state.activeWorkspaceTab === 'solver' || ctx === 'solver-target' || ctx === 'solver-primary';
        if (isSolverMode) {
            const slotNote = ctx === 'solver-primary' && state.sampleTargetSlotIndex >= 0
                ? ` (การ์ด #${state.sampleTargetSlotIndex + 1})`
                : '';
            barEl.innerHTML = `
                <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-mono text-[10px] font-extrabold studio-muted uppercase mr-1">ปลายทางในคำนวณสูตร:</span>
                    <button type="button" onclick="setSampleModalContext('solver-target')"
                        class="px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${ctx === 'solver-target'
                    ? 'bg-[#E11D48] text-white shadow-2xs'
                    : 'studio-subtle border hover:border-[#E11D48]'
                }">
                        <i class="fa-solid fa-bullseye"></i>
                        <span>พรีวิวสีเป้าหมาย (Step 1)</span>
                    </button>
                    <button type="button" onclick="setSampleModalContext('solver-primary')"
                        class="px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${ctx === 'solver-primary'
                    ? 'bg-[#E11D48] text-white shadow-2xs'
                    : 'studio-subtle border hover:border-[#E11D48]'
                }">
                        <i class="fa-solid fa-swatchbook"></i>
                        <span>พรีวิวแม่สี (Step 3${escapeHtml(slotNote)})</span>
                    </button>
                </div>
                <button type="button" onclick="setSampleModalContext('mixer')"
                    class="px-2.5 py-1 rounded-lg studio-subtle border hover:border-[#E11D48] text-[11px] font-bold studio-muted hover:text-[var(--text-primary)] transition cursor-pointer">
                    สลับไปโหมด Color Mixer
                </button>
            `;
        } else {
            barEl.innerHTML = `
                <div class="flex flex-wrap items-center justify-between w-full gap-2">
                    <div class="flex items-center gap-2 text-xs">
                        <span class="px-2.5 py-1 rounded-lg bg-[#E11D48]/12 text-[#E11D48] font-mono text-[10px] font-extrabold">
                            PREVIEW-FIRST
                        </span>
                        <span class="studio-muted">เลือกสีจากคลังเพื่อส่งค่าไปแสดงพรีวิวบนการ์ดก่อนกดยืนยัน <strong>นำเข้าแม่สี</strong></span>
                    </div>
                    <button type="button" onclick="setSampleModalContext('solver-primary')"
                        class="px-2.5 py-1 rounded-lg studio-subtle border hover:border-[#E11D48] text-[11px] font-bold transition cursor-pointer">
                        ส่งไปคำนวณสูตร (Step 3)
                    </button>
                </div>
            `;
        }
    }

    if (hintEl) {
        hintEl.innerHTML = 'คลิก <strong class="text-[#E11D48]">เลือกพรีวิว</strong> เพื่อส่งค่าไปแสดงบนหัวการ์ดก่อนยืนยัน';
    }
}

function renderSampleColorsModal() {
    const fmt = state.activeFormat;
    renderSampleDestinationBar();

    const tabsEl = document.getElementById('sampleCategoryTabs');
    if (tabsEl) {
        tabsEl.innerHTML = SAMPLE_CATEGORIES.map((cat, cIdx) => {
            const active = state.sampleCategory === cat;
            return `
                <button type="button" onclick="setSampleCategoryByIndex(${cIdx})"
                    class="px-2.5 py-1.5 rounded-xl font-bold text-[11px] whitespace-nowrap shrink-0 transition cursor-pointer ${active
                    ? 'bg-[#E11D48] text-white shadow-2xs'
                    : 'studio-panel studio-muted hover:text-[var(--text-primary)] border border-[var(--border-color)]'
                }">
                    ${escapeHtml(cat)}
                </button>
            `;
        }).join('');
    }

    const gridEl = document.getElementById('sampleColorsGrid');
    if (!gridEl) return;

    const q = String(state.sampleSearch || '').trim().toLowerCase();
    const qNumsOnly = q.replace(/[^0-9.\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const filtered = NAMED_COLORS_REF.map((item, idx) => ({item, idx})).filter(({item}) => {
        const catMatch = state.sampleCategory === 'ทั้งหมด' || item.category === state.sampleCategory;
        if (!catMatch) return false;
        if (!q) return true;
        const formattedCode = formatHexInSelectedSystem(item.hex, fmt, 'percent').toLowerCase();
        const plainNumbers = formattedCode.replace(/[^0-9.\s]/g, ' ').replace(/\s+/g, ' ').trim();
        return item.name.toLowerCase().includes(q)
            || formattedCode.includes(q)
            || item.hex.toLowerCase().includes(q)
            || (qNumsOnly.length >= 2 && plainNumbers.includes(qNumsOnly));
    });

    if (filtered.length === 0) {
        gridEl.innerHTML = `
            <div class="col-span-full py-12 text-center text-xs studio-muted studio-subtle rounded-2xl border border-dashed border-[var(--border-color)]">
                ไม่พบสีตัวอย่างที่ตรงกับคำค้นหา "${escapeHtml(state.sampleSearch)}"
            </div>
        `;
        return;
    }

    const ctx = state.sampleTargetContext;
    const actionBtnLabel = ctx === 'solver-target' ? 'พรีวิวเป้าหมาย' : 'เลือกพรีวิว';

    gridEl.innerHTML = filtered.map(({item, idx}) => {
        const codeStr = formatHexInSelectedSystem(item.hex, fmt, 'percent');
        const rgb = hexToRgb(item.hex);
        const useDarkTxt = getRelativeLuminance(rgb) > 0.45;
        return `
            <div class="rounded-2xl border border-[var(--border-color)] hover:border-[#E11D48] studio-panel overflow-hidden flex flex-col justify-between shadow-2xs transition group">
                <div class="h-20 p-3 flex flex-col justify-between border-b border-black/10" style="background-color: ${item.hex};">
                    <span class="self-start px-2 py-0.5 rounded bg-slate-950/85 text-white font-mono text-[9px] font-bold">
                        ${escapeHtml(item.category)}
                    </span>
                    <span class="font-mono text-[11px] font-extrabold truncate ${useDarkTxt ? 'text-slate-950' : 'text-white'}">
                        ${escapeHtml(codeStr)}
                    </span>
                </div>
                <div class="p-3.5 space-y-2.5">
                    <div class="font-extrabold text-xs truncate" title="${escapeHtml(item.name)}">
                        ${escapeHtml(item.name)}
                    </div>
                    <div class="grid grid-cols-2 gap-1.5">
                        <button type="button" onclick="copySampleByIndex(${idx})"
                            class="py-2 px-2 rounded-xl studio-subtle border hover:border-[#E11D48] hover:text-[#E11D48] font-bold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer">
                            <i class="fa-regular fa-copy text-[#E11D48]"></i>
                            <span>คัดลอกโค้ด</span>
                        </button>
                        <button type="button" onclick="importSampleByIndex(${idx})"
                            class="py-2 px-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-[11px] flex items-center justify-center gap-1 transition cursor-pointer">
                            <i class="fa-solid fa-eye"></i>
                            <span>${actionBtnLabel}</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function setSampleCategoryByIndex(catIndex) {
    const cat = SAMPLE_CATEGORIES[catIndex];
    if (cat) setSampleCategory(cat);
}

function copySampleByIndex(swatchIndex) {
    const item = NAMED_COLORS_REF[swatchIndex];
    if (!item) return;
    copyToClipboardSafe(formatHexInSelectedSystem(item.hex, state.activeFormat, 'percent'));
}

function importSampleByIndex(swatchIndex) {
    const item = NAMED_COLORS_REF[swatchIndex];
    if (!item) return;
    const ctx = state.sampleTargetContext;
    const targetIdx = state.sampleTargetSlotIndex;

    if (ctx === 'solver-target') {
        closeSampleColorsModal();
        applyHexToSolverTarget(item.hex, item.name);
        return;
    }
    if (ctx === 'solver-primary') {
        closeSampleColorsModal();
        importHexColorToSolverPrimarySlot(item.hex, item.name, targetIdx);
        return;
    }
    importHexColorToSlot(item.hex, item.name, targetIdx);
}

function importHexColorToSlot(hex, customLabel = null, preferredIdx = -1) {
    const normHex = normalizeHex(hex);
    if (!normHex) return;
    const fmt = state.activeFormat;
    const label = customLabel || resolveColorNameByHex(normHex);

    let targetIdx = preferredIdx >= 0 && state.slots[preferredIdx] && !state.slots[preferredIdx].hex
        ? preferredIdx
        : state.slots.findIndex(s => !s.hex);

    if (targetIdx === -1) {
        if (state.slots.length >= MAX_SLOTS) {
            closeSampleColorsModal();
            showToast(`เพิ่มแม่สีได้สูงสุด ${MAX_SLOTS} ช่อง`);
            return;
        }
        state.slots.push(createEmptySlot(nextSlotUid++));
        targetIdx = state.slots.length - 1;
    }

    const scaleMode = state.slots[targetIdx].inputMode || 'percent';
    state.slots[targetIdx].draftChannels = hexToDraftChannels(normHex, fmt, scaleMode);
    state.slots[targetIdx].errorMsg = '';

    closeSampleColorsModal();
    renderColorSlotsGrid();
    showToast(`แสดงพรีวิว "${label}" ในการ์ดที่ #${targetIdx + 1} แล้ว (กด "นำเข้าแม่สี" เพื่อยืนยัน)`);
}

function openDuplicateColorModal(payload) {
    state.pendingDuplicate = payload;
    const {hex, label, targetSlotIndex, rawInputText} = payload;
    const fmt = state.activeFormat;
    const unitLabel = state.mixingUnit;
    const targetSlot = state.slots[targetSlotIndex];

    const swatchEl = document.getElementById('dupModalSwatch');
    const nameEl = document.getElementById('dupModalColorName');
    const codeEl = document.getElementById('dupModalColorCode');
    const infoEl = document.getElementById('dupModalSlotInfo');

    if (swatchEl) swatchEl.style.backgroundColor = hex;
    if (nameEl) nameEl.textContent = label;
    if (codeEl) codeEl.textContent = rawInputText || formatHexInSelectedSystem(hex, fmt, 'percent');
    if (infoEl && targetSlot) {
        infoEl.textContent = `อยู่ที่แม่สีที่ #${targetSlotIndex + 1} (ปัจจุบัน ${targetSlot.amount} ${unitLabel})`;
    }

    const modal = document.getElementById('duplicateColorModal');
    if (modal) modal.classList.remove('hidden');
}

function closeDuplicateColorModal() {
    if (state.pendingDuplicate && state.pendingDuplicate.sourceSlotIndex >= 0) {
        const srcSlot = state.slots[state.pendingDuplicate.sourceSlotIndex];
        if (srcSlot) {
            srcSlot.draftChannels = {};
            srcSlot.errorMsg = '';
        }
    }
    state.pendingDuplicate = null;
    const modal = document.getElementById('duplicateColorModal');
    if (modal) modal.classList.add('hidden');
    renderColorSlotsGrid();
}

function confirmDuplicateModalMerge() {
    if (!state.pendingDuplicate) return;
    const {targetSlotIndex, sourceSlotIndex, rawInputText, rawInputFormat} = state.pendingDuplicate;
    const existingSlot = state.slots[targetSlotIndex];
    const unitLabel = state.mixingUnit;

    if (existingSlot) {
        existingSlot.amount = Number(((Number(existingSlot.amount) || 0) + 1).toFixed(4));
        if (rawInputText) {
            existingSlot.rawInputText = rawInputText;
            existingSlot.rawInputFormat = rawInputFormat || state.activeFormat;
        }
        showToast(`บวกเพิ่ม +1 ${unitLabel} ในแม่สีที่ #${targetSlotIndex + 1} แล้ว`);
    }

    if (sourceSlotIndex >= 0 && state.slots[sourceSlotIndex]) {
        state.slots[sourceSlotIndex].draftChannels = {};
        state.slots[sourceSlotIndex].errorMsg = '';
    }

    state.pendingDuplicate = null;
    const modal = document.getElementById('duplicateColorModal');
    if (modal) modal.classList.add('hidden');
    syncAll();
}

// =====================================================================
// 12. TAB 1: PURE PANTONE SWATCH CARDS & LIVE RESULT STAGE
// =====================================================================
function findExistingSlotIndexByHex(hex, excludeSlotIndex = -1, rawCmyk = null) {
    const targetNorm = normalizeHex(hex);
    if (!targetNorm) return -1;

    return state.slots.findIndex((s, idx) => {
        if (idx === excludeSlotIndex || !s.hex) return false;
        if (s.hex === targetNorm) return true;

        if (state.activeFormat === 'CMYK') {
            const c1 = s.rawCmyk || rgbToCmyk(hexToRgb(s.hex).r, hexToRgb(s.hex).g, hexToRgb(s.hex).b);
            const c2 = rawCmyk || rgbToCmyk(hexToRgb(targetNorm).r, hexToRgb(targetNorm).g, hexToRgb(targetNorm).b);
            return Math.round(c1.c) === Math.round(c2.c)
                && Math.round(c1.m) === Math.round(c2.m)
                && Math.round(c1.y) === Math.round(c2.y)
                && Math.round(c1.k) === Math.round(c2.k);
        }
        return false;
    });
}

function setCardInputMode(slotIndex, mode) {
    const slot = state.slots[slotIndex];
    if (!slot || (mode !== 'percent' && mode !== 'decimal')) return;
    const prevMode = slot.inputMode || 'percent';
    slot.inputMode = mode;
    slot.draftChannels = translateDraftChannels(slot.draftChannels, state.activeFormat, state.activeFormat, prevMode, mode);
    slot.errorMsg = '';
    renderColorSlotsGrid();
}

function handleChannelBoxInput(slotIndex, chKey, val) {
    const slot = state.slots[slotIndex];
    if (!slot) return;
    slot.draftChannels[chKey] = val;
    updateDraftLiveSwatch('slotLivePreviewBox-' + slotIndex, 'slotLivePreviewCode-' + slotIndex, slot.draftChannels, slot.inputMode || 'percent');
    if (slot.errorMsg) {
        slot.errorMsg = '';
        const errEl = document.getElementById(`slotError-${slotIndex}`);
        if (errEl) errEl.classList.add('hidden');
    }
}

function updateDraftLiveSwatch(elId, codeElId, draftChannels, scaleMode) {
    const el = document.getElementById(elId);
    const codeEl = document.getElementById(codeElId);
    if (!el) return;
    const parsed = parseSplitChannelsToHex(state.activeFormat, draftChannels, scaleMode);
    if (parsed.hex) {
        const rgb = hexToRgb(parsed.hex);
        const useDark = getRelativeLuminance(rgb) > 0.45;
        el.style.backgroundColor = parsed.hex;
        el.title = `พรีวิวค่าที่กำลังกรอก: ${parsed.rawInputText}`;
        if (codeEl) {
            codeEl.textContent = parsed.rawInputText;
            codeEl.className = `font-mono text-xs font-extrabold truncate ${useDark ? 'text-slate-950' : 'text-white'}`;
        }
    } else {
        el.style.backgroundColor = 'var(--bg-panel-subtle)';
        el.title = 'พรีวิวสีตัวอย่าง (กรอกค่าด้านล่าง)';
        if (codeEl) {
            codeEl.textContent = 'พรีวิวสีตัวอย่าง';
            codeEl.className = 'font-mono text-[11px] font-bold studio-muted truncate';
        }
    }
}

function handleChannelBoxKeydown(event, slotIndex, chIndex, totalChannels) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (chIndex < totalChannels - 1) {
        const nextEl = document.getElementById(`slotCh-${slotIndex}-${chIndex + 1}`);
        if (nextEl) {
            nextEl.focus();
            if (typeof nextEl.select === 'function') nextEl.select();
            return;
        }
    }
    applySlotChannels(slotIndex);
}

function applySlotChannels(slotIndex) {
    const slot = state.slots[slotIndex];
    if (!slot) return;

    const fmt = state.activeFormat;
    const scaleMode = slot.inputMode || 'percent';
    const {hex: parsedHex, rawCmyk, error, rawInputText} = parseSplitChannelsToHex(
        fmt,
        slot.draftChannels,
        scaleMode
    );

    if (!parsedHex) {
        slot.errorMsg = error || 'ค่าที่กรอกไม่ถูกต้อง';
        renderColorSlotsGrid();
        return;
    }

    const label = resolveColorNameByHex(parsedHex);
    const scaleBadge = scaleMode === 'decimal' ? '0–1' : '%';

    const duplicateIdx = findExistingSlotIndexByHex(parsedHex, slotIndex, rawCmyk);
    if (duplicateIdx !== -1) {
        slot.errorMsg = '';
        openDuplicateColorModal({
            hex: parsedHex,
            label,
            targetSlotIndex: duplicateIdx,
            sourceSlotIndex: slotIndex,
            rawInputText,
            rawInputFormat: `${fmt} (${scaleBadge})`
        });
        return;
    }

    slot.hex = parsedHex;
    slot.rawCmyk = rawCmyk || null;
    slot.label = label;
    slot.amount = slot.amount > 0 ? slot.amount : 1;
    slot.rawInputText = rawInputText;
    slot.rawInputFormat = `${fmt} (${scaleBadge})`;
    slot.draftChannels = {};
    slot.errorMsg = '';

    syncAll();
    showToast(`นำเข้า "${label}" (${rawInputText}) เรียบร้อยแล้ว`);
}

function editActiveSlot(slotIndex) {
    const slot = state.slots[slotIndex];
    if (!slot || !slot.hex) return;
    const scaleMode = slot.inputMode || 'percent';
    slot.draftChannels = hexToDraftChannels(slot.hex, state.activeFormat, scaleMode);
    slot.hex = null;
    slot.errorMsg = '';
    syncAll();
}

function addNewEmptySlotCard() {
    if (state.slots.length >= MAX_SLOTS) {
        showToast(`เพิ่มแม่สีได้สูงสุด ${MAX_SLOTS} ช่อง`);
        return;
    }
    state.slots.push(createEmptySlot(nextSlotUid++));
    renderColorSlotsGrid();
    const newIdx = state.slots.length - 1;
    setTimeout(() => document.getElementById(`slotCh-${newIdx}-0`)?.focus(), 40);
}

function buildSplitChannelInputsHtml(slot, slotIndex, idPrefix = 'slotCh', onInputFn = 'handleChannelBoxInput', onKeydownFn = 'handleChannelBoxKeydown') {
    const fmt = state.activeFormat;
    const cardScale = slot.inputMode || 'percent';
    const isDec = cardScale === 'decimal';
    const meta = COLOR_FORMAT_META[fmt] || COLOR_FORMAT_META.CMYK;
    const channels = meta.channels;

    if (channels.length === 1) {
        const ch = channels[0];
        const curVal = slot.draftChannels[ch.key] ?? '';
        const prefixSymbol = fmt === 'HEX' ? '#' : fmt === 'RAL' ? 'RAL' : 'PMS';
        return `
            <div>
                <label for="${idPrefix}-${slotIndex}-0" class="block font-mono text-xs font-bold studio-muted uppercase mb-1">
                    ${escapeHtml(ch.labelPct)}
                </label>
                <div class="flex items-center h-11 rounded-xl studio-input border overflow-hidden">
                    <span class="px-3.5 h-full flex items-center studio-subtle border-r border-[var(--border-color)] font-mono text-sm font-extrabold select-none">${prefixSymbol}</span>
                    <input id="${idPrefix}-${slotIndex}-0" type="text" maxlength="${ch.maxLength || 16}"
                        value="${escapeHtml(curVal)}"
                        oninput="${onInputFn}(${slotIndex}, '${ch.key}', this.value)"
                        onkeydown="${onKeydownFn}(event, ${slotIndex}, 0, 1)"
                        placeholder="${escapeHtml(ch.phPct)}"
                        class="w-full h-full px-3 bg-transparent outline-none font-mono text-sm font-extrabold uppercase" />
                </div>
            </div>
        `;
    }

    const gridColsClass = channels.length === 4 ? 'grid-cols-4' : 'grid-cols-3';
    return `
        <div class="grid ${gridColsClass} gap-2">
            ${channels.map((ch, chIdx) => {
        const curVal = slot.draftChannels[ch.key] ?? '';
        const chLabel = isDec ? ch.labelDec : ch.labelPct;
        const chPlaceholder = isDec ? ch.phDec : ch.phPct;
        const maxVal = isDec ? ch.maxDec : ch.maxPct;
        return `
                    <div>
                        <label for="${idPrefix}-${slotIndex}-${chIdx}"
                            class="block font-mono text-[11px] font-bold studio-muted truncate mb-1"
                            title="${escapeHtml(chLabel)}">
                            ${escapeHtml(chLabel)}
                        </label>
                        <input id="${idPrefix}-${slotIndex}-${chIdx}"
                            type="${ch.type === 'number' ? 'number' : 'text'}"
                            ${ch.min !== undefined ? `min="${ch.min}"` : ''}
                            ${maxVal !== undefined ? `max="${maxVal}"` : ''}
                            step="any"
                            ${ch.maxLength !== undefined ? `maxlength="${ch.maxLength}"` : ''}
                            value="${escapeHtml(curVal)}"
                            oninput="${onInputFn}(${slotIndex}, '${ch.key}', this.value)"
                            onkeydown="${onKeydownFn}(event, ${slotIndex}, ${chIdx}, ${channels.length})"
                            placeholder="${escapeHtml(chPlaceholder)}"
                            class="w-full h-11 px-1.5 rounded-xl studio-input border outline-none font-mono text-sm font-extrabold text-center ${ch.type === 'text' ? 'uppercase' : ''}" />
                    </div>
                `;
    }).join('')}
        </div>
    `;
}

function renderColorSlotsGrid() {
    const grid = document.getElementById('colorSlotsGrid');
    const countBadge = document.getElementById('tab1SlotCountBadge');
    if (countBadge) {
        countBadge.textContent = `${state.slots.length} / ${MAX_SLOTS} ช่อง`;
    }
    if (!grid) return;

    const filled = getFilledSlots();
    const totalAmt = filled.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const unitLabel = state.mixingUnit;
    const fmt = state.activeFormat;
    const meta = COLOR_FORMAT_META[fmt] || COLOR_FORMAT_META.CMYK;

    const cardsHtml = state.slots.map((slot, idx) => {
        const slotNum = idx + 1;
        const canDeleteEmptySlot = state.slots.length > 3;
        const cardScale = slot.inputMode || 'percent';

        if (!slot.hex) {
            const draftParsed = parseSplitChannelsToHex(fmt, slot.draftChannels, cardScale);
            const draftBg = draftParsed.hex ? `background-color: ${draftParsed.hex};` : '';
            const draftUseDark = draftParsed.hex ? getRelativeLuminance(hexToRgb(draftParsed.hex)) > 0.45 : false;
            const draftCodeLabel = draftParsed.hex ? draftParsed.rawInputText : 'พรีวิวสีตัวอย่าง';
            const draftCodeClass = draftParsed.hex
                ? `font-mono text-xs font-extrabold truncate ${draftUseDark ? 'text-slate-950' : 'text-white'}`
                : 'font-mono text-[11px] font-bold studio-muted truncate';

            return `
                <div class="atelier-card rounded-3xl border border-[var(--border-color)] studio-surface overflow-hidden flex flex-col justify-between">
                    <!-- PURE TOP SWATCH HEADER -->
                    <div id="slotLivePreviewBox-${idx}" style="${draftBg}"
                        class="h-28 p-4 studio-subtle border-b border-[var(--border-color)] flex flex-col justify-between transition-colors">
                        <div class="flex items-center justify-between gap-2">
                            <span class="px-2.5 py-0.5 rounded-lg bg-slate-950/85 text-white font-mono text-[10px] font-extrabold tracking-wider shadow-2xs">
                                PIGMENT #${slotNum}
                            </span>

                            ${canDeleteEmptySlot ? `
                                <button type="button" onclick="removeSlotAt(${idx})"
                                    class="w-7 h-7 rounded-lg bg-slate-950/85 hover:bg-[#E11D48] text-white flex items-center justify-center transition cursor-pointer shadow-2xs"
                                    title="ลบช่องสีนี้">
                                    <i class="fa-solid fa-xmark text-xs"></i>
                                </button>
                            ` : ''}
                        </div>

                        <div id="slotLivePreviewCode-${idx}" class="${draftCodeClass}">
                            ${escapeHtml(draftCodeLabel)}
                        </div>
                    </div>

                    <!-- BOTTOM CONTROL BODY -->
                    <div class="p-4 sm:p-5 space-y-3.5 flex-grow flex flex-col justify-between">
                        <div class="space-y-3">
                            <div class="flex flex-wrap items-center justify-between gap-1.5 pb-2.5 border-b border-[var(--border-color)]">
                                ${meta.supportsScale ? `
                                    <div class="inline-flex items-center studio-subtle border rounded-lg p-0.5 font-mono text-[10px] font-extrabold">
                                        <button type="button" onclick="setCardInputMode(${idx}, 'percent')"
                                            class="px-2 py-0.5 rounded transition cursor-pointer ${cardScale === 'percent'
                        ? 'bg-[#E11D48] text-white'
                        : 'studio-muted'
                    }">
                                            %
                                        </button>
                                        <button type="button" onclick="setCardInputMode(${idx}, 'decimal')"
                                            class="px-2 py-0.5 rounded transition cursor-pointer ${cardScale === 'decimal'
                        ? 'bg-[#E11D48] text-white'
                        : 'studio-muted'
                    }">
                                            ทศนิยม
                                        </button>
                                    </div>
                                ` : `
                                    <span class="font-mono text-[10px] font-extrabold text-[#E11D48] studio-subtle px-2 py-0.5 rounded border">
                                        ${escapeHtml(fmt)}
                                    </span>
                                `}

                                <div class="flex items-center gap-1">
                                    <button type="button" onclick="runUniversalScreenSampler('slot', ${idx})"
                                        class="px-2 py-1 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border font-bold text-[10px] flex items-center gap-1 transition cursor-pointer"
                                        title="ดูดสีจากหน้าจอ">
                                        <i class="fa-solid fa-eye-dropper text-[#E11D48]"></i>
                                        <span>ดูดจอ</span>
                                    </button>
                                    <button type="button" onclick="runUniversalImageSampler('slot', ${idx})"
                                        class="px-2 py-1 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border font-bold text-[10px] flex items-center gap-1 transition cursor-pointer"
                                        title="ดูดสีจากรูปภาพ">
                                        <i class="fa-regular fa-image text-[#E11D48]"></i>
                                        <span>รูปภาพ</span>
                                    </button>
                                    <button type="button" onclick="openSampleColorsModal('mixer', ${idx})"
                                        class="px-2 py-1 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border font-bold text-[10px] flex items-center gap-1 transition cursor-pointer"
                                        title="เลือกจากคลังสี 240 เฉด">
                                        <i class="fa-solid fa-swatchbook text-[#E11D48]"></i>
                                        <span>คลังสี</span>
                                    </button>
                                </div>
                            </div>

                            ${buildSplitChannelInputsHtml(slot, idx, 'slotCh', 'handleChannelBoxInput', 'handleChannelBoxKeydown')}

                            <div id="slotError-${idx}" class="${slot.errorMsg ? '' : 'hidden'} rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300 font-bold flex items-start gap-1.5">
                                <i class="fa-solid fa-circle-exclamation text-[#E11D48] mt-0.5 shrink-0"></i>
                                <span>${escapeHtml(slot.errorMsg || '')}</span>
                            </div>
                        </div>

                        <button type="button" onclick="applySlotChannels(${idx})"
                            class="w-full py-2.5 px-4 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs">
                            <i class="fa-solid fa-check"></i>
                            <span>นำเข้าแม่สี</span>
                        </button>
                    </div>
                </div>
            `;
        }

        const amt = Number(slot.amount) || 0;
        const pct = totalAmt > 0 ? ((amt / totalAmt) * 100).toFixed(1) : '0.0';
        const rgb = hexToRgb(slot.hex);
        const useDarkText = getRelativeLuminance(rgb) > 0.45;
        const enteredCode = slot.rawInputText || formatHexInSelectedSystem(slot.hex, fmt, cardScale);

        return `
            <div class="atelier-card rounded-3xl border border-[var(--border-color)] studio-surface overflow-hidden flex flex-col justify-between">
                <!-- PURE TOP SWATCH HEADER -->
                <div class="h-28 p-4 flex flex-col justify-between border-b border-black/10"
                    style="background-color: ${slot.hex};">
                    <div class="flex items-center justify-between gap-1">
                        <span class="px-2.5 py-0.5 rounded-lg bg-slate-950/85 text-white font-mono text-[10px] font-bold">
                            PIGMENT #${slotNum}
                        </span>

                        <div class="flex items-center gap-1">
                            <span id="slotPctBadge-${idx}" class="px-2.5 py-0.5 rounded-lg bg-white/95 text-slate-950 font-mono text-[10px] font-extrabold num-tabular shadow-2xs">
                                ${pct}%
                            </span>
                            <button type="button" onclick="clearSlotAt(${idx})"
                                class="w-7 h-7 rounded-lg bg-slate-950/85 hover:bg-[#E11D48] text-white flex items-center justify-center transition cursor-pointer"
                                title="ลบ/ล้างช่อง">
                                <i class="fa-solid fa-xmark text-xs"></i>
                            </button>
                        </div>
                    </div>

                    <div class="font-mono text-xs font-extrabold truncate ${useDarkText ? 'text-slate-950' : 'text-white'}" title="${escapeHtml(enteredCode)}">
                        ${escapeHtml(enteredCode)}
                    </div>
                </div>

                <!-- BOTTOM CONTROL BODY -->
                <div class="p-4 sm:p-5 space-y-3.5 flex-grow flex flex-col justify-between">
                    <div class="space-y-1.5">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <div class="font-extrabold text-sm truncate" title="${escapeHtml(slot.label)}">
                                    ${escapeHtml(slot.label)}
                                </div>
                                <div class="font-mono text-xs font-bold text-[#E11D48] truncate">
                                    ${escapeHtml(enteredCode)}
                                </div>
                            </div>
                            <div class="flex items-center gap-1 shrink-0">
                                <button type="button" onclick="expandTab1SlotModal(${idx})"
                                    class="w-7 h-7 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border flex items-center justify-center transition cursor-pointer"
                                    title="Expand ดูสีขนาดใหญ่">
                                    <i class="fa-solid fa-up-right-and-down-left-from-center text-[10px]"></i>
                                </button>
                                <button type="button" onclick="editActiveSlot(${idx})"
                                    class="px-2 py-1 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border font-bold text-[10px] transition cursor-pointer"
                                    title="แก้ไขค่าสี">
                                    แก้ไขค่าสี
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="space-y-1.5 pt-2.5 border-t border-[var(--border-color)]">
                        <div class="font-mono text-[10px] font-bold studio-muted flex items-center justify-between">
                            <span>ปริมาณที่ใช้ผสม</span>
                            <span class="text-[#E11D48] font-extrabold">${escapeHtml(unitLabel)}</span>
                        </div>

                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="stepSlotQuantity(${idx}, -1)"
                                class="w-9 h-9 rounded-xl studio-subtle hover:bg-[#E11D48] hover:text-white border font-bold text-sm flex items-center justify-center transition cursor-pointer shrink-0">
                                -
                            </button>
                            <input id="slotQtyInput-${idx}" type="number" min="0" step="any" value="${slot.amount}"
                                oninput="updateSlotQuantityNonDestructive(${idx}, this.value)"
                                class="w-full h-9 px-2 rounded-xl studio-input border outline-none font-mono text-sm font-extrabold text-center num-tabular" />
                            <button type="button" onclick="stepSlotQuantity(${idx}, 1)"
                                class="w-9 h-9 rounded-xl studio-subtle hover:bg-[#E11D48] hover:text-white border font-bold text-sm flex items-center justify-center transition cursor-pointer shrink-0">
                                +
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    const addSlotCardHtml = state.slots.length < MAX_SLOTS ? `
        <button type="button" onclick="addNewEmptySlotCard()"
            class="atelier-card min-h-[260px] rounded-3xl border border-[var(--border-color)] studio-subtle/60 hover:border-[#E11D48] p-6 flex flex-col items-center justify-center text-center cursor-pointer group">
            <div class="w-12 h-12 rounded-2xl studio-panel group-hover:bg-[#E11D48] text-[#E11D48] group-hover:text-white border flex items-center justify-center text-lg transition-colors shadow-2xs">
                <i class="fa-solid fa-plus"></i>
            </div>
            <div class="text-sm font-extrabold group-hover:text-[#E11D48] mt-3 transition-colors">
                + เพิ่มแม่สี
            </div>
            <div class="text-xs studio-muted mt-1">
                เพิ่มช่องแม่สีได้สูงสุด ${MAX_SLOTS} ช่อง
            </div>
        </button>
    ` : '';

    grid.innerHTML = cardsHtml + addSlotCardHtml;
}

function updateSlotQuantityNonDestructive(index, rawVal) {
    if (!state.slots[index]) return;
    const num = parseFloat(rawVal);
    state.slots[index].amount = Number.isFinite(num) && num >= 0 ? num : 0;

    const filled = getFilledSlots();
    const totalAmt = filled.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    state.slots.forEach((s, idx) => {
        if (!s.hex) return;
        const badgeEl = document.getElementById(`slotPctBadge-${idx}`);
        if (badgeEl) {
            const pct = totalAmt > 0 ? (((Number(s.amount) || 0) / totalAmt) * 100).toFixed(1) : '0.0';
            badgeEl.textContent = `${pct}%`;
        }
    });

    renderResultPanel();
}

function stepSlotQuantity(index, delta) {
    if (!state.slots[index]) return;
    const cur = Number(state.slots[index].amount) || 0;
    const next = Math.max(0, Number((cur + delta).toFixed(2)));
    const inputEl = document.getElementById(`slotQtyInput-${index}`);
    if (inputEl) inputEl.value = String(next);
    updateSlotQuantityNonDestructive(index, next);
    renderColorSlotsGrid();
}

function clearSlotAt(index) {
    if (!state.slots[index]) return;
    state.slots[index] = createEmptySlot(state.slots[index].uid);

    while (
        state.slots.length > 3 &&
        !state.slots[state.slots.length - 1].hex
    ) {
        state.slots.pop();
    }
    syncAll();
}

function removeSlotAt(index) {
    if (state.slots.length <= 3 || !state.slots[index]) return;
    state.slots.splice(index, 1);
    syncAll();
}

function resetAllSlots() {
    state.slots = createInitialThreeSlots();
    nextSlotUid = 4;
    resetSolverOnly(false);
    syncAll();
    showToast('ล้างข้อมูลทั้งหมดเรียบร้อยแล้ว');
}

function changeMixingUnit(newUnit) {
    state.mixingUnit = newUnit;
    const unitEl1 = document.getElementById('mixingUnitSelect');
    const unitEl2 = document.getElementById('solverMixingUnitSelect');
    if (unitEl1) unitEl1.value = newUnit;
    if (unitEl2) unitEl2.value = newUnit;
    syncAll();
}

function useMixedResultToContinue() {
    if (!state.resultHex) {
        showToast('กรุณากรอกสีอย่างน้อย 1 ช่องก่อน');
        return;
    }
    const hex = state.resultHex;
    const savedRawCmyk = state.resultRawCmyk ? {...state.resultRawCmyk} : null;
    const fmt = state.activeFormat;
    const label = resolveColorNameByHex(hex);
    const rawInputText = getMixedResultDisplayCode('percent');

    state.slots = createInitialThreeSlots();
    nextSlotUid = 4;
    state.slots[0].hex = hex;
    state.slots[0].rawCmyk = savedRawCmyk;
    state.slots[0].label = label;
    state.slots[0].amount = 1;
    state.slots[0].inputMode = 'percent';
    state.slots[0].rawInputText = rawInputText;
    state.slots[0].rawInputFormat = fmt;

    syncAll();
    showToast(`นำสีผลลัพธ์ (${rawInputText}) ไปตั้งต้นผสมต่อ (+1) แล้ว`);
}

function getEmptySystemTemplateText(fmt = state.activeFormat) {
    const templates = {
        CMYK: 'cmyk( — , — , — , — )',
        RGB: 'rgb( — , — , — )',
        HEX: '#— — — — — —',
        HSL: 'hsl( — , — , — )',
        HSV: 'hsv( — , — , — )',
        LAB: 'lab( —  —  — )',
        LCH: 'lch( —  —  — )',
        OKLCH: 'oklch( —  —  — )',
        XYZ: 'xyz( — , — , — )',
        RYB: 'ryb( — , — , — )',
        RAL: 'RAL — — — —',
        PANTONE: 'PMS — — —'
    };
    return templates[fmt] || 'cmyk( — , — , — , — )';
}

function renderResultPanel() {
    const filled = getFilledSlots();
    const unitLabel = state.mixingUnit;
    const totalAmt = filled.reduce((s, item) => s + (Number(item.amount) || 0), 0);
    const formattedTotal = Number(totalAmt.toFixed(2));

    const ambientGlow = document.getElementById('resultAmbientGlow');
    const swatchBox = document.getElementById('mixerResultSwatch');
    const expandIconBtn = document.getElementById('resultSwatchExpandIconBtn');
    const emptyIcon = document.getElementById('resultEmptyIcon');
    const emptyHint = document.getElementById('resultEmptyHint');
    const statusBadge = document.getElementById('resultStatusBadge');
    const volBadge = document.getElementById('resultTotalVolumeBadge');
    const nameDisplay = document.getElementById('resultColorNameDisplay');
    const codeDisplay = document.getElementById('resultPrimaryCodeDisplay');
    const copyBtn = document.getElementById('tab1CopyResultBtn');
    const actionRow = document.getElementById('tab1ActionButtonsRow');
    const pctBarMount = document.getElementById('tab1PercentageBarMount');
    const breakdownMount = document.getElementById('tab1BreakdownMount');

    if (filled.length === 0) {
        state.resultHex = null;
        state.resultRawCmyk = null;
        if (ambientGlow) ambientGlow.style.opacity = '0';
        if (swatchBox) {
            swatchBox.style.backgroundColor = 'var(--bg-panel-subtle)';
            swatchBox.style.boxShadow = '';
        }
        if (expandIconBtn) expandIconBtn.classList.add('hidden');
        if (emptyIcon) emptyIcon.classList.remove('hidden');
        if (emptyHint) emptyHint.classList.remove('hidden');
        if (statusBadge) statusBadge.textContent = 'รอเลือกสีผสม';
        if (volBadge) volBadge.textContent = `ปริมาณรวม 0 ${unitLabel}`;
        if (copyBtn) copyBtn.classList.add('opacity-40', 'pointer-events-none');
        if (actionRow) actionRow.classList.add('opacity-40', 'pointer-events-none');
        if (nameDisplay) {
            nameDisplay.textContent = 'ยังไม่มีสีผลลัพธ์ (No Color Mixed)';
            nameDisplay.className = 'text-lg sm:text-xl font-extrabold tracking-tight studio-muted pt-1';
        }
        if (codeDisplay) {
            codeDisplay.className = 'rounded-2xl studio-subtle border border-dashed border-[var(--border-strong)] px-4 py-3 flex flex-wrap items-center justify-between gap-2';
            codeDisplay.innerHTML = `
                <span class="text-xs font-bold studio-muted flex items-center gap-1.5">
                    <i class="fa-solid fa-arrow-down text-[#E11D48]"></i>
                    <span>รอการนำเข้าแม่สีด้านล่างอย่างน้อย 1 ช่อง</span>
                </span>
                <span class="font-mono text-xs font-extrabold studio-muted">${escapeHtml(getEmptySystemTemplateText())}</span>
            `;
        }
        if (pctBarMount) pctBarMount.innerHTML = '';
        if (breakdownMount) breakdownMount.innerHTML = '';
        return;
    }

    const mixedHex = calculateMixedHex(filled);
    state.resultHex = mixedHex;
    state.resultRawCmyk = state.mixingModel === 'cmyk' ? calculateMixedRawCmyk(filled) : null;
    const selectedCode = getMixedResultDisplayCode('percent');
    const dominantName = resolveColorNameByHex(mixedHex);
    const denom = totalAmt > 0 ? totalAmt : 1;
    const {r, g, b} = hexToRgb(mixedHex);

    if (ambientGlow) {
        ambientGlow.style.background = `radial-gradient(circle, rgba(${r}, ${g}, ${b}, 0.28), transparent 70%)`;
        ambientGlow.style.opacity = '1';
    }
    if (swatchBox) {
        swatchBox.style.backgroundColor = mixedHex;
        swatchBox.style.boxShadow = `0 18px 36px -12px rgba(${r}, ${g}, ${b}, 0.45)`;
    }
    if (expandIconBtn) expandIconBtn.classList.remove('hidden');
    if (emptyIcon) emptyIcon.classList.add('hidden');
    if (emptyHint) emptyHint.classList.add('hidden');
    if (statusBadge) statusBadge.textContent = `ผสมแล้ว ${filled.length} สี`;
    if (volBadge) volBadge.textContent = `ปริมาณรวม ${formattedTotal} ${unitLabel}`;
    if (copyBtn) copyBtn.classList.remove('opacity-40', 'pointer-events-none');
    if (actionRow) actionRow.classList.remove('opacity-40', 'pointer-events-none');
    if (nameDisplay) {
        nameDisplay.textContent = dominantName;
        nameDisplay.className = 'text-xl sm:text-2xl font-extrabold tracking-tight pt-1';
    }
    if (codeDisplay) {
        codeDisplay.className = 'font-mono text-lg sm:text-2xl font-extrabold text-[#E11D48] break-all';
        codeDisplay.textContent = selectedCode;
    }

    if (pctBarMount) {
        const segmentsHtml = filled.map(item => {
            const amt = Number(item.amount) || 0;
            const pct = totalAmt > 0 ? (amt / denom) * 100 : (100 / filled.length);
            return `<div style="width: ${pct}%; background-color: ${item.hex};" class="h-full transition-all duration-300" title="${escapeHtml(item.label)} (${pct.toFixed(1)}%)"></div>`;
        }).join('');

        pctBarMount.innerHTML = `
            <div class="space-y-1.5">
                <div class="flex items-center justify-between font-mono text-[10px] font-bold studio-muted">
                    <span>PIGMENT RATIO</span>
                    <span>100%</span>
                </div>
                <div class="w-full h-3 rounded-full overflow-hidden flex border border-[var(--border-color)] studio-subtle shadow-inner">
                    ${segmentsHtml}
                </div>
            </div>
        `;
    }

    if (breakdownMount) {
        const pillsHtml = filled.map((item, idx) => {
            const amt = Number(item.amount) || 0;
            const pct = totalAmt > 0 ? ((amt / denom) * 100).toFixed(1) : '0.0';
            return `
                <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl studio-subtle border text-xs">
                    <span class="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0" style="background-color: ${item.hex};"></span>
                    <span class="font-bold truncate max-w-[130px]">#${idx + 1} ${escapeHtml(item.label.split('(')[0].trim())}</span>
                    <span class="font-mono font-extrabold text-[#E11D48] num-tabular">${pct}%</span>
                </div>
            `;
        }).join('');

        breakdownMount.innerHTML = `
            <div class="flex flex-wrap items-center gap-1.5">
                ${pillsHtml}
            </div>
        `;
    }
}

// =====================================================================
// 13. TAB 2: FORMULA SOLVER (ATELIER SUITE HERO COMPARISON STAGE)
// =====================================================================
function getEmptySystemFormatHint(fmt = state.activeFormat) {
    const hints = {
        CMYK: 'cmyk( — , — , — , — )',
        RGB: 'rgb( — , — , — )',
        HEX: '# — — — — — —',
        HSL: 'hsl( — , — , — )',
        HSV: 'hsv( — , — , — )',
        LAB: 'lab( — , — , — )',
        LCH: 'lch( — , — , — )',
        OKLCH: 'oklch( — , — , — )',
        XYZ: 'xyz( — , — , — )',
        RYB: 'ryb( — , — , — )',
        RAL: 'RAL — — — —',
        PANTONE: 'PMS — — —'
    };
    return hints[fmt] || 'cmyk( — , — , — , — )';
}

function markSolverDirty() {
    if (state.solver.candidates.length > 0) {
        state.solver.isDirty = true;
        updateSidebarSolverPreview();
        syncSolverRightCalculateButton();
    }
}

function syncSolverRightCalculateButton() {
    const headerBtn = document.getElementById('solverHeaderRecalcBtn');
    const headerLabel = document.getElementById('solverHeaderRecalcBtnLabel');
    if (!headerBtn) return;

    const hasResults = (state.solver.candidates || []).length > 0;
    if (!hasResults) {
        headerBtn.classList.add('hidden');
        headerBtn.classList.remove('inline-flex');
        return;
    }

    headerBtn.classList.remove('hidden');
    headerBtn.classList.add('inline-flex');
    if (headerLabel) {
        headerLabel.textContent = state.solver.isDirty ? 'คำนวณใหม่ (ค่าเปลี่ยน)' : 'คำนวณสูตรแนะนำ';
    }
    if (state.solver.isDirty) {
        headerBtn.classList.add('ring-2', 'ring-amber-400', 'ring-offset-1');
    } else {
        headerBtn.classList.remove('ring-2', 'ring-amber-400', 'ring-offset-1');
    }
}

function buildGenericTargetChannelsHtml(prefix, draftChannels, inputMode, onInputFn, onKeydownFn) {
    const fmt = state.activeFormat;
    const isDec = inputMode === 'decimal';
    const meta = COLOR_FORMAT_META[fmt] || COLOR_FORMAT_META.CMYK;

    if (meta.channels.length === 1) {
        const ch = meta.channels[0];
        const curVal = draftChannels[ch.key] ?? '';
        const prefixSymbol = fmt === 'HEX' ? '#' : fmt === 'RAL' ? 'RAL' : 'PMS';
        return `
            <div>
                <label for="${prefix}-0" class="block font-mono text-xs font-bold studio-muted uppercase mb-1">
                    ${escapeHtml(ch.labelPct)}
                </label>
                <div class="flex items-center h-11 rounded-xl studio-input border overflow-hidden">
                    <span class="px-3.5 h-full flex items-center studio-subtle border-r border-[var(--border-color)] font-mono text-sm font-extrabold select-none">${prefixSymbol}</span>
                    <input id="${prefix}-0" type="text" maxlength="${ch.maxLength || 16}"
                        value="${escapeHtml(curVal)}"
                        oninput="${onInputFn}('${ch.key}', this.value)"
                        onkeydown="${onKeydownFn}(event, 0, 1)"
                        placeholder="${escapeHtml(ch.phPct)}"
                        class="w-full h-full px-3 bg-transparent outline-none font-mono text-sm font-extrabold uppercase" />
                </div>
            </div>
        `;
    }

    const gridCols = meta.channels.length === 4 ? 'grid-cols-4' : 'grid-cols-3';
    return `
        <div class="grid ${gridCols} gap-2">
            ${meta.channels.map((ch, chIdx) => {
        const curVal = draftChannels[ch.key] ?? '';
        const chLabel = isDec ? ch.labelDec : ch.labelPct;
        const chPlaceholder = isDec ? ch.phDec : ch.phPct;
        const maxVal = isDec ? ch.maxDec : ch.maxPct;
        return `
                    <div>
                        <label for="${prefix}-${chIdx}"
                            class="block font-mono text-[11px] font-bold studio-muted truncate mb-1"
                            title="${escapeHtml(chLabel)}">
                            ${escapeHtml(chLabel)}
                        </label>
                        <input id="${prefix}-${chIdx}"
                            type="${ch.type === 'number' ? 'number' : 'text'}"
                            ${ch.min !== undefined ? `min="${ch.min}"` : ''}
                            ${maxVal !== undefined ? `max="${maxVal}"` : ''}
                            step="any"
                            ${ch.maxLength !== undefined ? `maxlength="${ch.maxLength}"` : ''}
                            value="${escapeHtml(curVal)}"
                            oninput="${onInputFn}('${ch.key}', this.value)"
                            onkeydown="${onKeydownFn}(event, ${chIdx}, ${meta.channels.length})"
                            placeholder="${escapeHtml(chPlaceholder)}"
                            class="w-full h-11 px-1.5 rounded-xl studio-input border outline-none font-mono text-sm font-extrabold text-center ${ch.type === 'text' ? 'uppercase' : ''}" />
                    </div>
                `;
    }).join('')}
        </div>
    `;
}

function setSolverTargetInputMode(mode) {
    if (mode !== 'percent' && mode !== 'decimal') return;
    const prevMode = state.solver.inputMode || 'percent';
    state.solver.inputMode = mode;
    if (state.solver.targetHex && !state.solver.isEditingTarget) {
        state.solver.draftChannels = hexToDraftChannels(state.solver.targetHex, state.activeFormat, mode);
        state.solver.targetRawText = formatHexInSelectedSystem(state.solver.targetHex, state.activeFormat, mode);
    } else {
        state.solver.draftChannels = translateDraftChannels(state.solver.draftChannels, state.activeFormat, state.activeFormat, prevMode, mode);
    }
    state.solver.errorMsg = '';
    renderSolverTargetCard();
}

function updateSolverTargetDraftPreview() {
    const swatchEl = document.getElementById('solverTargetDraftSwatch');
    const previewTxt = document.getElementById('solverTargetDraftPreviewText');
    const nameBadge = document.getElementById('solverTargetDraftName');
    if (!swatchEl || !previewTxt) return;

    const fmt = state.activeFormat;
    const scaleMode = state.solver.inputMode || 'percent';
    const parsed = parseSplitChannelsToHex(fmt, state.solver.draftChannels, scaleMode);

    if (parsed.hex) {
        const useDark = getRelativeLuminance(hexToRgb(parsed.hex)) > 0.45;
        swatchEl.style.backgroundColor = parsed.hex;
        previewTxt.textContent = parsed.rawInputText;
        previewTxt.className = `font-mono text-xs font-extrabold truncate ${useDark ? 'text-slate-950' : 'text-white'}`;
        if (nameBadge) {
            nameBadge.textContent = resolveColorNameByHex(parsed.hex);
            nameBadge.classList.remove('hidden');
        }
    } else {
        swatchEl.style.backgroundColor = '';
        previewTxt.textContent = 'กรอกค่าสี ดูดสี หรือเลือกจากคลังสีเพื่อดูพรีวิวก่อนตั้งค่า';
        previewTxt.className = 'font-mono text-xs font-extrabold studio-muted truncate';
        if (nameBadge) nameBadge.classList.add('hidden');
    }
}

function handleSolverChannelInput(chKey, val) {
    state.solver.draftChannels[chKey] = val;
    if (state.solver.errorMsg) {
        state.solver.errorMsg = '';
        const errEl = document.getElementById('solverTargetError');
        if (errEl) errEl.classList.add('hidden');
    }
    updateSolverTargetDraftPreview();
    markSolverDirty();
}

function handleSolverChannelKeydown(event, chIndex, totalChannels) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (chIndex < totalChannels - 1) {
        const nextEl = document.getElementById(`solverCh-${chIndex + 1}`);
        if (nextEl) {
            nextEl.focus();
            if (typeof nextEl.select === 'function') nextEl.select();
            return;
        }
    }
    applySolverTargetChannels();
}

function applyHexToSolverTarget(hex, sourceLabel = '') {
    const norm = normalizeHex(hex);
    if (!norm) return;
    const fmt = state.activeFormat;
    const scaleMode = state.solver.inputMode || 'percent';

    state.solver.isEditingTarget = true;
    state.solver.draftChannels = hexToDraftChannels(norm, fmt, scaleMode);
    state.solver.errorMsg = '';

    renderSolverTargetCard();
    if (sourceLabel) {
        showToast(`${sourceLabel}: แสดงพรีวิว ${formatHexInSelectedSystem(norm, fmt, scaleMode)} แล้ว (กด "ตั้งเป็นสีเป้าหมาย" เพื่อยืนยัน)`);
    }
}

function editSolverTarget() {
    state.solver.isEditingTarget = true;
    if (state.solver.targetHex) {
        state.solver.draftChannels = hexToDraftChannels(state.solver.targetHex, state.activeFormat, state.solver.inputMode || 'percent');
    }
    renderSolverTargetCard();
}

function cancelSolverTargetEdit() {
    if (!state.solver.targetHex) return;
    state.solver.isEditingTarget = false;
    state.solver.errorMsg = '';
    renderSolverTargetCard();
}

function applySolverTargetChannels() {
    const parsed = parseSplitChannelsToHex(
        state.activeFormat,
        state.solver.draftChannels,
        state.solver.inputMode
    );
    if (!parsed.hex) {
        state.solver.errorMsg = parsed.error || 'ค่าสีเป้าหมายไม่ถูกต้อง';
        renderSolverTargetCard();
        return;
    }
    state.solver.targetHex = parsed.hex;
    state.solver.targetRawText = parsed.rawInputText;
    state.solver.isEditingTarget = false;
    state.solver.errorMsg = '';
    markSolverDirty();
    renderSolverTargetCard();
    renderSolverResultsMount(false);
    updateSidebarSolverPreview();
    showToast(`ตั้งสีเป้าหมายเป็น ${parsed.rawInputText} แล้ว`);
}

function clearSolverTarget() {
    state.solver.targetHex = null;
    state.solver.targetRawText = '';
    state.solver.isEditingTarget = false;
    state.solver.draftChannels = {};
    state.solver.errorMsg = '';
    state.solver.candidates = [];
    state.solver.selectedCandidateId = null;
    state.solver.isDirty = false;
    renderSolverPanel();
}

function resetSolverOnly(notify = true) {
    state.solver.targetHex = null;
    state.solver.targetRawText = '';
    state.solver.isEditingTarget = false;
    state.solver.draftChannels = {};
    state.solver.errorMsg = '';
    state.solver.totalVolume = 100;
    state.solver.recipeCount = 10;
    state.solver.matchRangeRaw = '0-100';
    state.solver.minMatchPct = 0;
    state.solver.maxMatchPct = 100;
    state.solver.primarySlots = createInitialSolverPrimarySlots();
    state.solver.candidates = [];
    state.solver.selectedCandidateId = null;
    state.solver.maxAchievableMatchPct = null;
    state.solver.stockWarningMsg = '';
    state.solver.showMissingColorAdvice = false;
    state.solver.isDirty = false;
    nextSolverPrimaryUid = 204;

    const volIn = document.getElementById('solverTotalVolumeInput');
    const recIn = document.getElementById('solverRecipeCountInput');
    const rangeIn = document.getElementById('solverMatchRangeInput');
    if (volIn) volIn.value = '100';
    if (recIn) recIn.value = '10';
    if (rangeIn) rangeIn.value = '0-100';

    renderSolverPanel();
    if (notify) showToast('ล้างข้อมูล Solver เรียบร้อยแล้ว');
}

function updateSolverTotalVolume(rawVal) {
    const num = parseFloat(rawVal);
    state.solver.totalVolume = Number.isFinite(num) && num > 0 ? num : 100;
    markSolverDirty();
}

function updateSolverRecipeCount(rawVal) {
    const num = parseInt(rawVal, 10);
    if (!Number.isFinite(num)) return;
    state.solver.recipeCount = clamp(num, 1, 100);
    markSolverDirty();
}

function parseMatchRangeSpec(rawStr) {
    const cleaned = String(rawStr ?? '').trim().replace(/%/g, '');
    if (!cleaned) return {min: 0, max: 100, label: '0% – 100%'};

    const rangeMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*[-–~ถึง]\s*(\d+(?:\.\d+)?)$/);
    if (rangeMatch) {
        let a = clamp(Math.round(parseFloat(rangeMatch[1])), 0, 100);
        let b = clamp(Math.round(parseFloat(rangeMatch[2])), 0, 100);
        if (a > b) [a, b] = [b, a];
        return {min: a, max: b, label: `${a}% – ${b}%`};
    }

    const singleMatch = cleaned.match(/^(\d+(?:\.\d+)?)$/);
    if (singleMatch) {
        const v = clamp(Math.round(parseFloat(singleMatch[1])), 0, 100);
        return {min: v, max: 100, label: `≥ ${v}%`};
    }

    return {min: 0, max: 100, label: '0% – 100%'};
}

function updateSolverMatchRangeFilter(rawVal) {
    state.solver.matchRangeRaw = rawVal;
    const parsed = parseMatchRangeSpec(rawVal);
    state.solver.minMatchPct = parsed.min;
    state.solver.maxMatchPct = parsed.max;
    markSolverDirty();
}

function renderSolverTargetCard() {
    const fmt = state.activeFormat;
    const scaleMode = state.solver.inputMode || 'percent';
    const meta = COLOR_FORMAT_META[fmt] || COLOR_FORMAT_META.CMYK;

    const editView = document.getElementById('solverTargetEditView');
    const expandedView = document.getElementById('solverTargetExpandedView');
    const showExpanded = Boolean(state.solver.targetHex) && !state.solver.isEditingTarget;

    if (editView && expandedView) {
        editView.classList.toggle('hidden', showExpanded);
        expandedView.classList.toggle('hidden', !showExpanded);
        expandedView.classList.toggle('flex', showExpanded);
    }

    const cancelBtn = document.getElementById('solverCancelEditTargetBtn');
    if (cancelBtn) {
        cancelBtn.classList.toggle('hidden', !state.solver.targetHex);
    }

    const toggleWrap = document.getElementById('solverTargetScaleToggle');
    if (toggleWrap) toggleWrap.classList.toggle('hidden', !meta.supportsScale);

    const pctBtn = document.getElementById('solverScalePctBtn');
    const decBtn = document.getElementById('solverScaleDecBtn');
    if (pctBtn) {
        pctBtn.className = `px-2.5 py-1 rounded-md transition cursor-pointer ${scaleMode === 'percent' ? 'bg-[#E11D48] text-white' : 'studio-muted'}`;
    }
    if (decBtn) {
        decBtn.className = `px-2.5 py-1 rounded-md transition cursor-pointer ${scaleMode === 'decimal' ? 'bg-[#E11D48] text-white' : 'studio-muted'}`;
    }

    const solverUnitSelect = document.getElementById('solverMixingUnitSelect');
    if (solverUnitSelect) solverUnitSelect.value = state.mixingUnit;

    if (showExpanded) {
        const tHex = state.solver.targetHex;
        const tName = resolveColorNameByHex(tHex);
        const tCode = state.solver.targetRawText || formatHexInSelectedSystem(tHex, fmt, scaleMode);
        const useDark = getRelativeLuminance(hexToRgb(tHex)) > 0.45;
        const {r, g, b} = hexToRgb(tHex);

        const ambient = document.getElementById('solverTargetAmbientGlow');
        const heroSwatch = document.getElementById('solverTargetHeroSwatch');
        const nameEl = document.getElementById('solverTargetName');
        const codeEl = document.getElementById('solverTargetCodeDisplay');

        if (ambient) {
            ambient.style.background = `radial-gradient(circle, rgba(${r}, ${g}, ${b}, 0.28), transparent 70%)`;
        }
        if (heroSwatch) {
            heroSwatch.style.backgroundColor = tHex;
            heroSwatch.style.boxShadow = `0 18px 36px -12px rgba(${r}, ${g}, ${b}, 0.48)`;
        }
        if (nameEl) {
            nameEl.textContent = tName;
            nameEl.className = `text-lg sm:text-xl font-extrabold truncate ${useDark ? 'text-slate-950' : 'text-white'}`;
        }
        if (codeEl) {
            codeEl.textContent = tCode;
            codeEl.className = `font-mono text-xs sm:text-sm font-extrabold truncate mt-0.5 ${useDark ? 'text-slate-900/90' : 'text-white/90'}`;
        }
        return;
    }

    const channelsMount = document.getElementById('solverTargetChannelsMount');
    if (channelsMount) {
        channelsMount.innerHTML = buildGenericTargetChannelsHtml(
            'solverCh',
            state.solver.draftChannels,
            scaleMode,
            'handleSolverChannelInput',
            'handleSolverChannelKeydown'
        );
    }

    const errEl = document.getElementById('solverTargetError');
    if (errEl) {
        if (state.solver.errorMsg) {
            errEl.classList.remove('hidden');
            errEl.textContent = state.solver.errorMsg;
        } else {
            errEl.classList.add('hidden');
            errEl.textContent = '';
        }
    }

    updateSolverTargetDraftPreview();
}

function setSolverPrimaryCardInputMode(priIdx, mode) {
    const slot = state.solver.primarySlots[priIdx];
    if (!slot || (mode !== 'percent' && mode !== 'decimal')) return;
    const prevMode = slot.inputMode || 'percent';
    slot.inputMode = mode;
    slot.draftChannels = translateDraftChannels(slot.draftChannels, state.activeFormat, state.activeFormat, prevMode, mode);
    slot.errorMsg = '';
    renderSolverPrimaryCardsGrid();
}

function handleSolverPrimaryChannelInput(priIdx, chKey, val) {
    const slot = state.solver.primarySlots[priIdx];
    if (!slot) return;
    slot.draftChannels[chKey] = val;
    updateDraftLiveSwatch('solverPriLivePreview-' + priIdx, 'solverPriLiveCode-' + priIdx, slot.draftChannels, slot.inputMode || 'percent');
    if (slot.errorMsg) {
        slot.errorMsg = '';
        const errEl = document.getElementById(`solverPriError-${priIdx}`);
        if (errEl) errEl.classList.add('hidden');
    }
    markSolverDirty();
}

function handleSolverPrimaryChannelKeydown(event, priIdx, chIndex, totalChannels) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (chIndex < totalChannels - 1) {
        const nextEl = document.getElementById(`solverPriCh-${priIdx}-${chIndex + 1}`);
        if (nextEl) {
            nextEl.focus();
            if (typeof nextEl.select === 'function') nextEl.select();
            return;
        }
    }
    applySolverPrimaryChannels(priIdx);
}

function updateSolverPrimaryMaxStock(priIdx, rawVal) {
    const slot = state.solver.primarySlots[priIdx];
    if (!slot) return;
    slot.maxStock = String(rawVal ?? '').trim();
    markSolverDirty();
}

function applySolverPrimaryChannels(priIdx) {
    const slot = state.solver.primarySlots[priIdx];
    if (!slot) return;

    const fmt = state.activeFormat;
    const scaleMode = slot.inputMode || 'percent';
    const parsed = parseSplitChannelsToHex(fmt, slot.draftChannels, scaleMode);

    if (!parsed.hex) {
        slot.errorMsg = parsed.error || 'ค่าที่กรอกไม่ถูกต้อง';
        renderSolverPrimaryCardsGrid();
        return;
    }

    const existingIdx = state.solver.primarySlots.findIndex((s, i) => i !== priIdx && s.hex === parsed.hex);
    if (existingIdx !== -1) {
        slot.errorMsg = `แม่สีนี้ถูกนำเข้าแล้วในการ์ดที่ #${existingIdx + 1}`;
        renderSolverPrimaryCardsGrid();
        return;
    }

    const scaleBadge = scaleMode === 'decimal' ? '0–1' : '%';
    slot.hex = parsed.hex;
    slot.label = resolveColorNameByHex(parsed.hex);
    slot.rawInputText = parsed.rawInputText;
    slot.rawInputFormat = `${fmt} (${scaleBadge})`;
    slot.draftChannels = {};
    slot.errorMsg = '';

    markSolverDirty();
    renderSolverPrimaryCardsGrid();
    showToast(`นำเข้าแม่สี "${slot.label}" (${parsed.rawInputText}) แล้ว`);
}

function editActiveSolverPrimarySlot(priIdx) {
    const slot = state.solver.primarySlots[priIdx];
    if (!slot || !slot.hex) return;
    const scaleMode = slot.inputMode || 'percent';
    slot.draftChannels = hexToDraftChannels(slot.hex, state.activeFormat, scaleMode);
    slot.hex = null;
    slot.errorMsg = '';
    markSolverDirty();
    renderSolverPrimaryCardsGrid();
}

function populateSolverPrimarySlotWithHex(priIdx, hex, sourceLabel = '') {
    const slot = state.solver.primarySlots[priIdx];
    if (!slot) return;
    const fmt = state.activeFormat;
    const scaleMode = slot.inputMode || 'percent';
    slot.draftChannels = hexToDraftChannels(hex, fmt, scaleMode);
    slot.errorMsg = '';
    renderSolverPrimaryCardsGrid();
    if (sourceLabel) {
        showToast(`${sourceLabel}: แสดงพรีวิว ${formatHexInSelectedSystem(hex, fmt, scaleMode)} แล้ว (กด "นำเข้าแม่สี" เพื่อยืนยัน)`);
    }
}

function importHexColorToSolverPrimarySlot(hex, customLabel = null, preferredIdx = -1) {
    const normHex = normalizeHex(hex);
    if (!normHex) return;

    const existingIdx = state.solver.primarySlots.findIndex(s => s.hex === normHex);
    if (existingIdx !== -1) {
        showToast(`แม่สีนี้อยู่ในการ์ดที่ #${existingIdx + 1} แล้ว`);
        return;
    }

    let targetIdx = preferredIdx >= 0 && state.solver.primarySlots[preferredIdx] && !state.solver.primarySlots[preferredIdx].hex
        ? preferredIdx
        : state.solver.primarySlots.findIndex(s => !s.hex);

    if (targetIdx === -1) {
        if (state.solver.primarySlots.length >= MAX_SLOTS) {
            showToast(`เพิ่มแม่สีได้สูงสุด ${MAX_SLOTS} ช่อง`);
            return;
        }
        state.solver.primarySlots.push(createEmptySolverPrimarySlot(nextSolverPrimaryUid++));
        targetIdx = state.solver.primarySlots.length - 1;
    }

    const fmt = state.activeFormat;
    const label = customLabel || resolveColorNameByHex(normHex);
    const scaleMode = state.solver.primarySlots[targetIdx].inputMode || 'percent';

    state.solver.primarySlots[targetIdx].draftChannels = hexToDraftChannels(normHex, fmt, scaleMode);
    state.solver.primarySlots[targetIdx].errorMsg = '';

    renderSolverPrimaryCardsGrid();
    showToast(`แสดงพรีวิว "${label}" ในการ์ดที่ #${targetIdx + 1} แล้ว (กด "นำเข้าแม่สี" เพื่อยืนยัน)`);
}

function addNewEmptySolverPrimaryCard() {
    if (state.solver.primarySlots.length >= MAX_SLOTS) {
        showToast(`เพิ่มแม่สีได้สูงสุด ${MAX_SLOTS} ช่อง`);
        return;
    }
    state.solver.primarySlots.push(createEmptySolverPrimarySlot(nextSolverPrimaryUid++));
    renderSolverPrimaryCardsGrid();
    const newIdx = state.solver.primarySlots.length - 1;
    setTimeout(() => document.getElementById(`solverPriCh-${newIdx}-0`)?.focus(), 40);
}

function clearSolverPrimarySlotAt(priIdx) {
    const slot = state.solver.primarySlots[priIdx];
    if (!slot) return;
    state.solver.primarySlots[priIdx] = createEmptySolverPrimarySlot(slot.uid);
    while (
        state.solver.primarySlots.length > 3 &&
        !state.solver.primarySlots[state.solver.primarySlots.length - 1].hex
    ) {
        state.solver.primarySlots.pop();
    }
    markSolverDirty();
    renderSolverPrimaryCardsGrid();
}

function removeSolverPrimarySlotAt(priIdx) {
    if (state.solver.primarySlots.length <= 3 || !state.solver.primarySlots[priIdx]) return;
    state.solver.primarySlots.splice(priIdx, 1);
    markSolverDirty();
    renderSolverPrimaryCardsGrid();
}

function renderSolverPrimaryCardsGrid() {
    const grid = document.getElementById('solverPrimaryCardsGrid');
    const badge = document.getElementById('solverEnteredPrimariesBadge');
    const step2Status = document.getElementById('solverFilterPrimaryStatusText');
    const filledPrimaries = state.solver.primarySlots.filter(s => Boolean(s.hex));
    if (badge) {
        badge.textContent = `นำเข้าแล้ว ${filledPrimaries.length} / ${MAX_SLOTS} แม่สี`;
    }
    if (step2Status) {
        step2Status.textContent = `${filledPrimaries.length} แม่สี`;
    }
    if (!grid) return;

    const fmt = state.activeFormat;
    const unitLabel = state.mixingUnit;
    const meta = COLOR_FORMAT_META[fmt] || COLOR_FORMAT_META.CMYK;

    const cardsHtml = state.solver.primarySlots.map((slot, idx) => {
        const slotNum = idx + 1;
        const canDeleteEmpty = state.solver.primarySlots.length > 3;
        const cardScale = slot.inputMode || 'percent';

        if (!slot.hex) {
            const draftParsed = parseSplitChannelsToHex(fmt, slot.draftChannels, cardScale);
            const draftBg = draftParsed.hex ? `background-color: ${draftParsed.hex};` : '';
            const draftUseDark = draftParsed.hex ? getRelativeLuminance(hexToRgb(draftParsed.hex)) > 0.45 : false;
            const draftCodeLabel = draftParsed.hex ? draftParsed.rawInputText : 'พรีวิวสีตัวอย่าง';
            const draftCodeClass = draftParsed.hex
                ? `font-mono text-xs font-extrabold truncate ${draftUseDark ? 'text-slate-950' : 'text-white'}`
                : 'font-mono text-[11px] font-bold studio-muted truncate';

            return `
                <div class="atelier-card rounded-3xl border border-[var(--border-color)] studio-surface overflow-hidden flex flex-col justify-between">
                    <!-- PURE TOP SWATCH HEADER -->
                    <div id="solverPriLivePreview-${idx}" style="${draftBg}"
                        class="h-28 p-4 studio-subtle border-b border-[var(--border-color)] flex flex-col justify-between transition-colors">
                        <div class="flex items-center justify-between gap-2">
                            <span class="px-2.5 py-0.5 rounded-lg bg-slate-950/85 text-white font-mono text-[10px] font-extrabold tracking-wider shadow-2xs">
                                PIGMENT #${slotNum}
                            </span>

                            ${canDeleteEmpty ? `
                                <button type="button" onclick="removeSolverPrimarySlotAt(${idx})"
                                    class="w-7 h-7 rounded-lg bg-slate-950/85 hover:bg-[#E11D48] text-white flex items-center justify-center transition cursor-pointer shadow-2xs"
                                    title="ลบการ์ดแม่สีนี้">
                                    <i class="fa-solid fa-xmark text-xs"></i>
                                </button>
                            ` : ''}
                        </div>

                        <div id="solverPriLiveCode-${idx}" class="${draftCodeClass}">
                            ${escapeHtml(draftCodeLabel)}
                        </div>
                    </div>

                    <!-- BOTTOM CONTROL BODY -->
                    <div class="p-4 sm:p-5 space-y-3.5 flex-grow flex flex-col justify-between">
                        <div class="space-y-3">
                            <div class="flex flex-wrap items-center justify-between gap-1.5 pb-2.5 border-b border-[var(--border-color)]">
                                ${meta.supportsScale ? `
                                    <div class="inline-flex items-center studio-subtle border rounded-lg p-0.5 font-mono text-[10px] font-extrabold">
                                        <button type="button" onclick="setSolverPrimaryCardInputMode(${idx}, 'percent')"
                                            class="px-2 py-0.5 rounded transition cursor-pointer ${cardScale === 'percent'
                        ? 'bg-[#E11D48] text-white'
                        : 'studio-muted'
                    }">
                                            %
                                        </button>
                                        <button type="button" onclick="setSolverPrimaryCardInputMode(${idx}, 'decimal')"
                                            class="px-2 py-0.5 rounded transition cursor-pointer ${cardScale === 'decimal'
                        ? 'bg-[#E11D48] text-white'
                        : 'studio-muted'
                    }">
                                            ทศนิยม
                                        </button>
                                    </div>
                                ` : `
                                    <span class="font-mono text-[10px] font-extrabold text-[#E11D48] studio-subtle px-2 py-0.5 rounded border">
                                        ${escapeHtml(fmt)}
                                    </span>
                                `}

                                <div class="flex items-center gap-1">
                                    <button type="button" onclick="runUniversalScreenSampler('solver-primary', ${idx})"
                                        class="px-2 py-1 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border font-bold text-[10px] flex items-center gap-1 transition cursor-pointer"
                                        title="ดูดสีจากหน้าจอ">
                                        <i class="fa-solid fa-eye-dropper text-[#E11D48]"></i>
                                        <span>ดูดจอ</span>
                                    </button>
                                    <button type="button" onclick="runUniversalImageSampler('solver-primary', ${idx})"
                                        class="px-2 py-1 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border font-bold text-[10px] flex items-center gap-1 transition cursor-pointer"
                                        title="ดูดสีจากรูปภาพ">
                                        <i class="fa-regular fa-image text-[#E11D48]"></i>
                                        <span>รูปภาพ</span>
                                    </button>
                                    <button type="button" onclick="openSampleColorsModal('solver-primary', ${idx})"
                                        class="px-2 py-1 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border font-bold text-[10px] flex items-center gap-1 transition cursor-pointer"
                                        title="เลือกจากคลังสี 240 เฉด">
                                        <i class="fa-solid fa-swatchbook text-[#E11D48]"></i>
                                        <span>คลังสี</span>
                                    </button>
                                </div>
                            </div>

                            ${buildSplitChannelInputsHtml(slot, idx, 'solverPriCh', 'handleSolverPrimaryChannelInput', 'handleSolverPrimaryChannelKeydown')}

                            <div id="solverPriError-${idx}" class="${slot.errorMsg ? '' : 'hidden'} rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300 font-bold flex items-start gap-1.5">
                                <i class="fa-solid fa-circle-exclamation text-[#E11D48] mt-0.5 shrink-0"></i>
                                <span>${escapeHtml(slot.errorMsg || '')}</span>
                            </div>
                        </div>

                        <button type="button" onclick="applySolverPrimaryChannels(${idx})"
                            class="w-full py-2.5 px-4 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs">
                            <i class="fa-solid fa-check"></i>
                            <span>นำเข้าแม่สี</span>
                        </button>
                    </div>
                </div>
            `;
        }

        const rgb = hexToRgb(slot.hex);
        const useDarkText = getRelativeLuminance(rgb) > 0.45;
        const enteredCode = slot.rawInputText || formatHexInSelectedSystem(slot.hex, fmt, cardScale);

        return `
            <div class="atelier-card rounded-3xl border border-[var(--border-color)] studio-surface overflow-hidden flex flex-col justify-between">
                <!-- PURE TOP SWATCH HEADER -->
                <div class="h-28 p-4 flex flex-col justify-between border-b border-black/10"
                    style="background-color: ${slot.hex};">
                    <div class="flex items-center justify-between gap-1">
                        <span class="px-2.5 py-0.5 rounded-lg bg-slate-950/85 text-white font-mono text-[10px] font-bold">
                            PIGMENT #${slotNum}
                        </span>

                        <button type="button" onclick="clearSolverPrimarySlotAt(${idx})"
                            class="w-7 h-7 rounded-lg bg-slate-950/85 hover:bg-[#E11D48] text-white flex items-center justify-center transition cursor-pointer"
                            title="ลบ/ล้างการ์ดแม่สี">
                            <i class="fa-solid fa-xmark text-xs"></i>
                        </button>
                    </div>

                    <div class="font-mono text-xs font-extrabold truncate ${useDarkText ? 'text-slate-950' : 'text-white'}" title="${escapeHtml(enteredCode)}">
                        ${escapeHtml(enteredCode)}
                    </div>
                </div>

                <!-- BOTTOM CONTROL BODY -->
                <div class="p-4 sm:p-5 space-y-3.5 flex-grow flex flex-col justify-between">
                    <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <div class="font-extrabold text-sm truncate" title="${escapeHtml(slot.label)}">
                                ${escapeHtml(slot.label)}
                            </div>
                            <div class="font-mono text-xs font-bold text-[#E11D48] truncate">
                                ${escapeHtml(enteredCode)}
                            </div>
                        </div>

                        <div class="flex items-center gap-1 shrink-0">
                            <button type="button" onclick="expandSolverPrimarySlotModal(${idx})"
                                class="w-7 h-7 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border flex items-center justify-center transition cursor-pointer"
                                title="Expand ดูสีขนาดใหญ่">
                                <i class="fa-solid fa-up-right-and-down-left-from-center text-[10px]"></i>
                            </button>
                            <button type="button" onclick="editActiveSolverPrimarySlot(${idx})"
                                class="px-2 py-1 rounded-lg studio-subtle hover:border-[#E11D48] hover:text-[#E11D48] border font-bold text-[10px] transition cursor-pointer"
                                title="แก้ไขค่าสี">
                                แก้ไขค่าสี
                            </button>
                        </div>
                    </div>

                    <div class="space-y-1.5 pt-2.5 border-t border-[var(--border-color)]">
                        <label for="solverPriStock-${idx}" class="font-mono text-[10px] font-bold studio-muted flex items-center justify-between">
                            <span>สต็อกสูงสุด (ไม่บังคับ)</span>
                            <span class="text-[#E11D48] font-extrabold">${escapeHtml(unitLabel)}</span>
                        </label>
                        <input id="solverPriStock-${idx}" type="number" min="0" step="any"
                            value="${escapeHtml(slot.maxStock ?? '')}"
                            oninput="updateSolverPrimaryMaxStock(${idx}, this.value)"
                            placeholder="ไม่จำกัด (ปล่อยว่าง)"
                            class="w-full h-9 px-2.5 rounded-xl studio-input border outline-none font-mono text-xs font-extrabold text-center num-tabular" />
                    </div>
                </div>
            </div>
        `;
    }).join('');

    const addCardHtml = state.solver.primarySlots.length < MAX_SLOTS ? `
        <button type="button" onclick="addNewEmptySolverPrimaryCard()"
            class="atelier-card min-h-[260px] rounded-3xl border border-[var(--border-color)] studio-subtle/60 hover:border-[#E11D48] p-6 flex flex-col items-center justify-center text-center cursor-pointer group">
            <div class="w-12 h-12 rounded-2xl studio-panel group-hover:bg-[#E11D48] text-[#E11D48] group-hover:text-white border flex items-center justify-center text-lg transition-colors shadow-2xs">
                <i class="fa-solid fa-plus"></i>
            </div>
            <div class="text-sm font-extrabold group-hover:text-[#E11D48] mt-3 transition-colors">
                + เพิ่มแม่สี
            </div>
            <div class="text-xs studio-muted mt-1">
                เพิ่มแม่สีได้สูงสุด ${MAX_SLOTS} ช่อง
            </div>
        </button>
    ` : '';

    grid.innerHTML = cardsHtml + addCardHtml;
}

// =====================================================================
// 14. EXPORT (.TXT) & PRINT PREVIEW MODAL (TAB 1 & TAB 2)
// =====================================================================
function copySelectedFormatResult() {
    if (!state.resultHex) {
        showToast('กรุณากรอกสีอย่างน้อย 1 ช่องก่อน');
        return;
    }
    copyToClipboardSafe(getMixedResultDisplayCode('percent'));
}

function downloadRecipeTxt() {
    const filled = getFilledSlots();
    if (filled.length === 0 || !state.resultHex) {
        showToast('กรุณากรอกสีอย่างน้อย 1 ช่องก่อน Export');
        return;
    }

    const fmt = state.activeFormat;
    const unitLabel = state.mixingUnit;
    const totalAmt = filled.reduce((s, item) => s + (Number(item.amount) || 0), 0);
    const denom = totalAmt > 0 ? totalAmt : 1;

    const lines = [
        '============================================================',
        'CLEVERTENSAI — COLOR MIXER & FORMULA STUDIO',
        '============================================================',
        `วันที่          : ${new Date().toLocaleString('th-TH')}`,
        `ระบบโค้ดสี     : ${fmt}`,
        `โหมดผสมสี      : ${(MIXING_MODEL_META[state.mixingModel] || MIXING_MODEL_META.cmyk).fullLabel}`,
        `หน่วยตวง       : ${unitLabel}`,
        `ปริมาณรวม      : ${Number(totalAmt.toFixed(2))} ${unitLabel}`,
        `สีผลลัพธ์      : ${getMixedResultDisplayCode('percent')} (${resolveColorNameByHex(state.resultHex)})`,
        '------------------------------------------------------------',
        'รายการส่วนผสมตามลำดับ:'
    ];

    filled.forEach((item, idx) => {
        const amt = Number(item.amount) || 0;
        const pct = ((amt / denom) * 100).toFixed(1);
        const enteredStr = item.rawInputText || formatHexInSelectedSystem(item.hex, fmt, item.inputMode || 'percent');
        lines.push(`  ${idx + 1}. ${item.label} | ${enteredStr} | ${amt} ${unitLabel} (${pct}%)`);
    });

    const activeModelNotice = (MIXING_MODEL_META[state.mixingModel] || MIXING_MODEL_META.cmyk).notice || '';
    if (activeModelNotice) {
        lines.push('------------------------------------------------------------');
        lines.push(activeModelNotice);
    }

    lines.push('============================================================');

    const blob = new Blob([lines.join('\n')], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ColorFormula_${fmt}.txt`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 150);
    showToast(`ดาวน์โหลดไฟล์ ColorFormula_${fmt}.txt แล้ว`);
}

function downloadSolverRecipeTxt(candId) {
    const cand = (state.solver.candidates || []).find(c => c.id === candId);
    if (!cand) return;
    const fmt = state.activeFormat;
    const unitLabel = state.mixingUnit;
    const totalVol = Number(state.solver.totalVolume) || 100;

    const lines = [
        '============================================================',
        'CLEVERTENSAI — FORMULA SOLVER RECIPE SHEET',
        '============================================================',
        `วันที่          : ${new Date().toLocaleString('th-TH')}`,
        `สูตรแนะนำลำดับที่ : #${cand.rank} (${cand.matchPct}% MATCH)`,
        `ระบบโค้ดสี     : ${fmt}`,
        `โหมดผสมสี      : ${(MIXING_MODEL_META[state.mixingModel] || MIXING_MODEL_META.cmyk).fullLabel}`,
        `หน่วยตวง       : ${unitLabel}`,
        `ปริมาณรวม      : ${totalVol} ${unitLabel}`,
        `สีเป้าหมาย      : ${formatHexInSelectedSystem(state.solver.targetHex, fmt, 'percent')} (${resolveColorNameByHex(state.solver.targetHex)})`,
        `สีที่ได้จากสูตร   : ${formatHexInSelectedSystem(cand.mixedHex, fmt, 'percent')} (${resolveColorNameByHex(cand.mixedHex)})`,
        '------------------------------------------------------------',
        'รายการส่วนผสมตามลำดับ:'
    ];

    cand.primaries.forEach((p, idx) => {
        const enteredStr = p.rawInputText || formatHexInSelectedSystem(p.hex, fmt, p.inputMode || 'percent');
        lines.push(`  ${idx + 1}. ${p.label} | ${enteredStr} | ${p.amount} ${unitLabel} (${p.sharePct}%)`);
    });

    lines.push('============================================================');

    const blob = new Blob([lines.join('\n')], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SolverFormula_${cand.rank}_${fmt}.txt`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 150);
    showToast(`ดาวน์โหลดไฟล์ SolverFormula_${cand.rank}_${fmt}.txt แล้ว`);
}

function openPrintPreviewModal() {
    const filled = getFilledSlots();
    if (!state.resultHex || filled.length === 0) {
        showToast('กรุณากรอกสีอย่างน้อย 1 ช่องก่อนเปิด Print Preview');
        return;
    }

    const fmt = state.activeFormat;
    const unitLabel = state.mixingUnit;
    const totalAmt = filled.reduce((s, item) => s + (Number(item.amount) || 0), 0);
    const denom = totalAmt > 0 ? totalAmt : 1;
    const mixedCode = getMixedResultDisplayCode('percent');
    const mixedName = resolveColorNameByHex(state.resultHex);

    renderFormulaPrintSheet(state.resultHex, mixedName, mixedCode, totalAmt, unitLabel, fmt, filled.map(item => {
        const amt = Number(item.amount) || 0;
        const pct = totalAmt > 0 ? ((amt / denom) * 100).toFixed(1) : '0.0';
        return {
            hex: item.hex,
            label: item.label,
            code: item.rawInputText || formatHexInSelectedSystem(item.hex, fmt, item.inputMode || 'percent'),
            amount: amt,
            pct
        };
    }));
}

function openSolverPrintPreviewModal(candId) {
    const cand = (state.solver.candidates || []).find(c => c.id === candId);
    if (!cand) return;
    const fmt = state.activeFormat;
    const unitLabel = state.mixingUnit;
    const totalVol = Number(state.solver.totalVolume) || 100;
    const mixedCode = formatHexInSelectedSystem(cand.mixedHex, fmt, 'percent');
    const mixedName = `${resolveColorNameByHex(cand.mixedHex)} (สูตร #${cand.rank} • ${cand.matchPct}% MATCH)`;

    renderFormulaPrintSheet(cand.mixedHex, mixedName, mixedCode, totalVol, unitLabel, fmt, cand.primaries.map(p => ({
        hex: p.hex,
        label: p.label,
        code: p.rawInputText || formatHexInSelectedSystem(p.hex, fmt, p.inputMode || 'percent'),
        amount: p.amount,
        pct: p.sharePct
    })));
}

function renderFormulaPrintSheet(resHex, resName, resCode, totalQty, unitLabel, fmt, rows) {
    document.getElementById('printPreviewFormatBadge').textContent = fmt;
    document.getElementById('printSheetDate').textContent = new Date().toLocaleDateString('th-TH');
    document.getElementById('printSheetUnit').textContent = unitLabel;
    document.getElementById('printSheetFormat').textContent = fmt;
    const activeModelMeta = MIXING_MODEL_META[state.mixingModel] || MIXING_MODEL_META.cmyk;
    const printModelEl = document.getElementById('printSheetModel');
    if (printModelEl) printModelEl.textContent = activeModelMeta.shortLabel;
    const printNoticeEl = document.getElementById('printSheetNoticeText');
    if (printNoticeEl) printNoticeEl.textContent = activeModelMeta.notice || '';
    document.getElementById('printCodeFormatLabel').textContent = fmt;
    document.getElementById('printTableCodeHeader').textContent = `โค้ดสีที่กรอก (${fmt})`;

    document.getElementById('printResultSwatch').style.backgroundColor = resHex;
    document.getElementById('printResultToneText').textContent = resName;
    document.getElementById('printResultCodeText').textContent = resCode;

    document.getElementById('printSheetRows').innerHTML = rows.map((row, idx) => `
        <tr class="align-top">
            <td class="py-2 px-3 border border-slate-300 font-mono">${idx + 1}</td>
            <td class="py-2 px-3 border border-slate-300">
                <span class="inline-block w-6 h-4 rounded border border-slate-400 align-middle" style="background-color: ${row.hex};"></span>
            </td>
            <td class="py-2 px-3 border border-slate-300 font-bold text-slate-900">
                ${escapeHtml(row.label)}
            </td>
            <td class="py-2 px-3 border border-slate-300 font-mono font-bold text-slate-900">${escapeHtml(row.code)}</td>
            <td class="py-2 px-3 border border-slate-300 font-mono text-right font-bold text-slate-900">${row.amount} ${escapeHtml(unitLabel)}</td>
            <td class="py-2 px-3 border border-slate-300 font-mono text-right font-bold text-[#E11D48]">${row.pct}%</td>
        </tr>
    `).join('');

    document.getElementById('printSheetTotalQty').textContent = `${Number(totalQty.toFixed(2))} ${unitLabel}`;
    document.getElementById('printPreviewModal').classList.remove('hidden');
}

function closePrintPreviewModal() {
    const modal = document.getElementById('printPreviewModal');
    if (modal) modal.classList.add('hidden');
}

// =====================================================================
// 14.5 SAVED RECIPES STORAGE ENGINE (LOCALSTORAGE)
// =====================================================================
const SAVED_RECIPES_STORAGE_KEY = 'clevertensai_mixcolor_saved_recipes_v1';
let pendingSaveRecipePayload = null;

function loadSavedRecipesFromStorage() {
    try {
        const raw = localStorage.getItem(SAVED_RECIPES_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
        return [];
    }
}

function persistSavedRecipesToStorage(list) {
    try {
        localStorage.setItem(SAVED_RECIPES_STORAGE_KEY, JSON.stringify(list));
    } catch (_) { }
    updateSavedRecipesBadgeCount();
}

function updateSavedRecipesBadgeCount() {
    const list = loadSavedRecipesFromStorage();
    const badge = document.getElementById('sidebarSavedRecipesCountBadge');
    if (badge) badge.textContent = String(list.length);
}

function openSaveRecipeModal(source, candId = null) {
    const fmt = state.activeFormat;
    const unitLabel = state.mixingUnit;
    const modelMeta = MIXING_MODEL_META[state.mixingModel] || MIXING_MODEL_META.cmyk;

    if (source === 'solver') {
        const cand = (state.solver.candidates || []).find(c => c.id === candId);
        if (!cand) return;
        const totalVol = Number(state.solver.totalVolume) || 100;
        const resCode = formatHexInSelectedSystem(cand.mixedHex, fmt, state.solver.inputMode || 'percent');
        const resName = resolveColorNameByHex(cand.mixedHex);

        pendingSaveRecipePayload = {
            id: 'rec_' + Date.now(),
            source: 'Formula Solver',
            createdAt: new Date().toLocaleString('th-TH'),
            format: fmt,
            mixingModel: state.mixingModel,
            mixingModelLabel: modelMeta.shortLabel,
            unit: unitLabel,
            totalQty: totalVol,
            resultHex: cand.mixedHex,
            resultCode: resCode,
            resultName: resName,
            matchPct: cand.matchPct,
            ingredients: cand.primaries.map(p => ({
                hex: p.hex,
                label: p.label,
                code: p.rawInputText || formatHexInSelectedSystem(p.hex, fmt, p.inputMode || 'percent'),
                amount: p.amount,
                sharePct: p.sharePct,
                inputMode: p.inputMode || 'percent'
            }))
        };
    } else {
        const filled = getFilledSlots();
        if (!state.resultHex || filled.length === 0) {
            showToast('กรุณากรอกสีอย่างน้อย 1 ช่องก่อนบันทึกสูตร');
            return;
        }
        const totalAmt = filled.reduce((s, item) => s + (Number(item.amount) || 0), 0);
        const denom = totalAmt > 0 ? totalAmt : 1;
        const resCode = getMixedResultDisplayCode('percent');
        const resName = resolveColorNameByHex(state.resultHex);

        pendingSaveRecipePayload = {
            id: 'rec_' + Date.now(),
            source: 'Color Mixer',
            createdAt: new Date().toLocaleString('th-TH'),
            format: fmt,
            mixingModel: state.mixingModel,
            mixingModelLabel: modelMeta.shortLabel,
            unit: unitLabel,
            totalQty: Number(totalAmt.toFixed(2)),
            resultHex: state.resultHex,
            resultCode: resCode,
            resultName: resName,
            matchPct: null,
            ingredients: filled.map(item => {
                const amt = Number(item.amount) || 0;
                return {
                    hex: item.hex,
                    label: item.label,
                    code: item.rawInputText || formatHexInSelectedSystem(item.hex, fmt, item.inputMode || 'percent'),
                    amount: amt,
                    sharePct: totalAmt > 0 ? Number(((amt / denom) * 100).toFixed(1)) : 0,
                    inputMode: item.inputMode || 'percent'
                };
            })
        };
    }

    const swatchEl = document.getElementById('saveRecipePreviewSwatch');
    const codeEl = document.getElementById('saveRecipePreviewCode');
    const metaEl = document.getElementById('saveRecipePreviewMeta');
    const titleIn = document.getElementById('saveRecipeTitleInput');

    if (swatchEl) swatchEl.style.backgroundColor = pendingSaveRecipePayload.resultHex;
    if (codeEl) codeEl.textContent = pendingSaveRecipePayload.resultCode;
    if (metaEl) {
        metaEl.textContent = `${pendingSaveRecipePayload.ingredients.length} ส่วนผสม • รวม ${pendingSaveRecipePayload.totalQty} ${pendingSaveRecipePayload.unit} • ${pendingSaveRecipePayload.mixingModelLabel}`;
    }
    if (titleIn) {
        titleIn.value = pendingSaveRecipePayload.resultName;
    }

    const modal = document.getElementById('saveRecipeDialogModal');
    if (modal) modal.classList.remove('hidden');
    setTimeout(() => {
        if (titleIn) {
            titleIn.focus();
            titleIn.select();
        }
    }, 40);
}

function closeSaveRecipeModal() {
    pendingSaveRecipePayload = null;
    const modal = document.getElementById('saveRecipeDialogModal');
    if (modal) modal.classList.add('hidden');
}

function confirmSaveRecipe() {
    if (!pendingSaveRecipePayload) return;
    const titleIn = document.getElementById('saveRecipeTitleInput');
    const customTitle = String(titleIn?.value || '').trim() || pendingSaveRecipePayload.resultName;

    const record = {
        ...pendingSaveRecipePayload,
        title: customTitle
    };

    const existing = loadSavedRecipesFromStorage();
    existing.unshift(record);
    persistSavedRecipesToStorage(existing);

    closeSaveRecipeModal();
    showToast(`บันทึกสูตร "${customTitle}" เรียบร้อยแล้ว`);
}

function openSavedRecipesModal() {
    renderSavedRecipesModal();
    const modal = document.getElementById('savedRecipesListModal');
    if (modal) modal.classList.remove('hidden');
}

function closeSavedRecipesModal() {
    const modal = document.getElementById('savedRecipesListModal');
    if (modal) modal.classList.add('hidden');
}

function deleteSavedRecipeById(recId) {
    const nextList = loadSavedRecipesFromStorage().filter(r => r.id !== recId);
    persistSavedRecipesToStorage(nextList);
    renderSavedRecipesModal();
    showToast('ลบสูตรที่บันทึกไว้แล้ว');
}

function exportRecipesPayloadAsJson(records, filePrefix) {
    const bundle = {
        app: 'CLEVERTENSAI Color Mixer & Formula Studio',
        version: 1,
        exportedAt: new Date().toISOString(),
        count: records.length,
        recipes: records
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {type: 'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateSlug = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `${filePrefix}_${dateSlug}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 150);
}

function exportAllSavedRecipesJson() {
    const all = loadSavedRecipesFromStorage();
    if (all.length === 0) {
        showToast('ยังไม่มีสูตรที่บันทึกไว้ให้ Export');
        return;
    }
    exportRecipesPayloadAsJson(all, 'ColorRecipes_Backup');
    showToast(`Export สูตรทั้งหมด (${all.length} สูตร) เป็นไฟล์ .JSON แล้ว`);
}

function exportSingleSavedRecipeJson(recId) {
    const rec = loadSavedRecipesFromStorage().find(r => r.id === recId);
    if (!rec) return;
    const safeName = String(rec.title || 'Formula').replace(/[^a-zA-Z0-9ก-๙_-]+/g, '_').slice(0, 32);
    exportRecipesPayloadAsJson([rec], `Recipe_${safeName}`);
    showToast(`Export สูตร "${rec.title}" เป็นไฟล์ .JSON แล้ว`);
}

function triggerImportRecipesJson() {
    const input = document.getElementById('hiddenImportRecipesJsonInput');
    if (!input) return;
    input.value = '';
    input.click();
}

function handleImportRecipesJsonFile(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (ev) {
        try {
            const parsed = JSON.parse(String(ev.target.result || ''));
            const rawItems = Array.isArray(parsed)
                ? parsed
                : (parsed && Array.isArray(parsed.recipes) ? parsed.recipes : null);

            if (!rawItems || rawItems.length === 0) {
                showToast('ไม่พบข้อมูลสูตรในไฟล์ .JSON นี้');
                return;
            }

            const validItems = rawItems.filter(item =>
                item && typeof item === 'object' && normalizeHex(item.resultHex) && Array.isArray(item.ingredients)
            );

            if (validItems.length === 0) {
                showToast('รูปแบบข้อมูลสูตรในไฟล์ .JSON ไม่ถูกต้อง');
                return;
            }

            const existing = loadSavedRecipesFromStorage();
            const existingIds = new Set(existing.map(r => r.id));
            let importedCount = 0;

            validItems.forEach((item, idx) => {
                const recId = item.id && !existingIds.has(item.id)
                    ? item.id
                    : `rec_imp_${Date.now()}_${idx}`;
                existingIds.add(recId);

                existing.unshift({
                    ...item,
                    id: recId,
                    resultHex: normalizeHex(item.resultHex),
                    title: String(item.title || item.resultName || 'สูตรนำเข้า (.JSON)'),
                    format: COLOR_FORMAT_META[item.format] ? item.format : 'CMYK',
                    mixingModel: MIXING_MODEL_META[item.mixingModel] ? item.mixingModel : 'cmyk',
                    unit: item.unit || 'ส่วน (Part)',
                    totalQty: Number(item.totalQty) || 100,
                    createdAt: item.createdAt || new Date().toLocaleString('th-TH')
                });
                importedCount++;
            });

            persistSavedRecipesToStorage(existing);
            renderSavedRecipesModal();
            showToast(`Import สูตรสำเร็จ ${importedCount} สูตรเข้าสู่คลังแล้ว`);
        } catch (_) {
            showToast('อ่านไฟล์ .JSON ไม่สำเร็จ กรุณาตรวจสอบไฟล์อีกครั้ง');
        }
    };
    reader.readAsText(file, 'utf-8');
}

function loadSavedRecipeIntoMixer(recId) {
    const rec = loadSavedRecipesFromStorage().find(r => r.id === recId);
    if (!rec) return;

    if (rec.format && COLOR_FORMAT_META[rec.format]) {
        state.activeFormat = rec.format;
    }
    if (rec.mixingModel && MIXING_MODEL_META[rec.mixingModel]) {
        state.mixingModel = rec.mixingModel;
    }
    if (rec.unit) {
        state.mixingUnit = rec.unit;
        const u1 = document.getElementById('mixingUnitSelect');
        const u2 = document.getElementById('solverMixingUnitSelect');
        if (u1) u1.value = rec.unit;
        if (u2) u2.value = rec.unit;
    }

    state.slots = (rec.ingredients || []).slice(0, MAX_SLOTS).map(ing => ({
        uid: nextSlotUid++,
        hex: ing.hex,
        rawCmyk: null,
        label: ing.label || resolveColorNameByHex(ing.hex),
        amount: Number(ing.amount) || 1,
        inputMode: ing.inputMode || 'percent',
        rawInputText: ing.code || formatHexInSelectedSystem(ing.hex, state.activeFormat, ing.inputMode || 'percent'),
        rawInputFormat: state.activeFormat,
        draftChannels: {},
        errorMsg: ''
    }));

    while (state.slots.length < 3) {
        state.slots.push(createEmptySlot(nextSlotUid++));
    }

    closeSavedRecipesModal();
    switchWorkspaceMode('mixer');
    syncAll();
    showToast(`โหลดสูตร "${rec.title}" เข้าสู่ Color Mixer แล้ว`);
}

function renderSavedRecipesModal() {
    const mount = document.getElementById('savedRecipesGridMount');
    const countText = document.getElementById('savedRecipesModalCountText');
    const searchIn = document.getElementById('savedRecipesSearchInput');
    if (!mount) return;

    const all = loadSavedRecipesFromStorage();
    const q = String(searchIn?.value || '').trim().toLowerCase();
    const filtered = q
        ? all.filter(r =>
            String(r.title || '').toLowerCase().includes(q)
            || String(r.resultCode || '').toLowerCase().includes(q)
            || String(r.resultName || '').toLowerCase().includes(q)
        )
        : all;

    if (countText) {
        countText.textContent = `ทั้งหมด ${all.length} สูตร${q ? ` (พบ ${filtered.length} รายการ)` : ''}`;
    }

    if (filtered.length === 0) {
        mount.innerHTML = `
            <div class="rounded-2xl studio-subtle border border-dashed border-[var(--border-color)] p-10 text-center space-y-2.5">
                <div class="w-12 h-12 rounded-2xl studio-panel border text-[#E11D48] flex items-center justify-center text-lg mx-auto shadow-2xs">
                    <i class="fa-regular fa-bookmark"></i>
                </div>
                <div class="text-sm font-extrabold">
                    ${all.length === 0 ? 'ยังไม่มีสูตรผสมสีที่บันทึกไว้' : 'ไม่พบสูตรที่ตรงกับคำค้นหา'}
                </div>
                <p class="text-xs studio-muted max-w-md mx-auto leading-relaxed">
                    กดปุ่ม <strong>"บันทึกสูตร"</strong> ในหน้า Color Mixer หรือ Formula Solver เพื่อเก็บสูตรผสมสีที่ใช้บ่อยไว้ที่นี่
                </p>
            </div>
        `;
        return;
    }

    mount.innerHTML = filtered.map(rec => {
        const ratioBar = (rec.ingredients || []).map(ing =>
            `<div style="width: ${ing.sharePct || 0}%; background-color: ${ing.hex};" class="h-full" title="${escapeHtml(ing.label)} (${ing.sharePct}%)"></div>`
        ).join('');

        return `
            <div class="rounded-2xl studio-subtle border border-[var(--border-color)] hover:border-[#E11D48]/60 p-4 space-y-3 transition">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="flex items-center gap-3.5 min-w-0">
                        <div class="w-14 h-14 rounded-2xl border border-black/15 shrink-0 shadow-2xs"
                            style="background-color: ${rec.resultHex};"></div>
                        <div class="min-w-0 space-y-0.5">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="font-extrabold text-sm truncate">${escapeHtml(rec.title)}</span>
                                <span class="px-2 py-0.5 rounded bg-[#E11D48]/12 text-[#E11D48] font-mono text-[10px] font-extrabold">
                                    ${escapeHtml(rec.format)}
                                </span>
                                <span class="px-2 py-0.5 rounded studio-panel border font-mono text-[10px] font-bold studio-muted">
                                    ${escapeHtml(rec.mixingModelLabel)}
                                </span>
                                ${rec.matchPct ? `
                                    <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-extrabold">
                                        ${rec.matchPct}% MATCH
                                    </span>
                                ` : ''}
                            </div>
                            <div class="font-mono text-xs font-extrabold text-[#E11D48] truncate">
                                ${escapeHtml(rec.resultCode)}
                            </div>
                            <div class="text-[11px] studio-muted">
                                บันทึกเมื่อ ${escapeHtml(rec.createdAt)} • รวม ${rec.totalQty} ${escapeHtml(rec.unit)}
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button type="button" onclick="copyToClipboardSafe('${escapeHtml(rec.resultCode)}')"
                            class="px-2.5 py-2 rounded-xl studio-panel border hover:border-[#E11D48] hover:text-[#E11D48] font-bold text-xs flex items-center gap-1 transition cursor-pointer"
                            title="คัดลอกโค้ดสีผลลัพธ์">
                            <i class="fa-regular fa-copy text-[#E11D48]"></i>
                            <span>คัดลอก</span>
                        </button>
                        <button type="button" onclick="exportSingleSavedRecipeJson('${rec.id}')"
                            class="px-2.5 py-2 rounded-xl studio-panel border hover:border-[#E11D48] hover:text-[#E11D48] font-bold text-xs flex items-center gap-1 transition cursor-pointer"
                            title="Export สูตรนี้เป็นไฟล์ .JSON">
                            <i class="fa-solid fa-file-export text-[#E11D48]"></i>
                            <span>.JSON</span>
                        </button>
                        <button type="button" onclick="loadSavedRecipeIntoMixer('${rec.id}')"
                            class="px-3.5 py-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-2xs">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i>
                            <span>โหลดสูตร</span>
                        </button>
                        <button type="button" onclick="deleteSavedRecipeById('${rec.id}')"
                            class="w-9 h-9 rounded-xl studio-panel border hover:bg-rose-500/15 hover:border-[#E11D48] studio-muted hover:text-[#E11D48] flex items-center justify-center transition cursor-pointer"
                            title="ลบสูตรนี้">
                            <i class="fa-regular fa-trash-can text-xs"></i>
                        </button>
                    </div>
                </div>

                <div class="w-full h-2 rounded-full overflow-hidden flex border border-[var(--border-color)] studio-panel">
                    ${ratioBar}
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    ${(rec.ingredients || []).map((ing, i) => `
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg studio-panel border text-[11px]">
                            <span class="w-2.5 h-2.5 rounded-full border border-black/15" style="background-color: ${ing.hex};"></span>
                            <span class="font-bold">#${i + 1} ${escapeHtml(String(ing.label || '').split('(')[0].trim())}</span>
                            <span class="font-mono font-extrabold text-[#E11D48]">${ing.amount} ${escapeHtml(rec.unit)}</span>
                        </span>
                    `).join('')}
                </div>
            </div>
        `;
    }).join('');
}

function syncAll() {
    updateTopFormatExplanation();
    renderMixingModelSwitchers();
    renderColorSlotsGrid();
    renderResultPanel();
    updateSavedRecipesBadgeCount();
    if (state.activeWorkspaceTab === 'solver') {
        renderSolverPanel();
    }
}

// =====================================================================
// 15. INITIALIZATION & ESCAPE KEY HANDLER
// =====================================================================
window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        closeExpandColorModal();
        closePrintPreviewModal();
        closeSystemSelectorModal();
        closeSampleColorsModal();
        closeImageSamplerModal();
        closeDuplicateColorModal();
        closeSaveRecipeModal();
        closeSavedRecipesModal();
    }
});

function bootMixColorStudio() {
    if (window.CleverCore && window.CleverCore.theme && window.CleverCore.theme.subscribe) {
        window.CleverCore.theme.subscribe(() => {
            updateThemeButtonUI();
            if (state.activeWorkspaceTab === 'solver') updateSidebarSolverPreview();
        });
    }
    syncAll();
    renderSolverPanel();
}

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootMixColorStudio);
} else {
    bootMixColorStudio();
}