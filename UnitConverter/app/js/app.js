/* ==========================================================================
   UNITCONVERTER — STUDIO CONTROLLER
   Search-on-type near-match suggestions, compatible category locking,
   live comma input with caret preservation, animated swap, inline & modal
   same-category/all-category comparison matrix, and Unit Library modal.
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = global.CleverCore;
    const Data = global.UnitStudio.data;
    const $ = (id) => document.getElementById(id);

    const state = {
        categoryId: "length",
        fromUnit: null,
        toUnit: null,
        fromSearchText: "",
        toSearchText: "",
        sourceValue: null,
        precision: "auto",
        useComma: true,
        sameCategoryInlineOpen: false,
        libraryCategory: "ทั้งหมด",
        libraryTargetSide: "from",
        compareModalTab: "same"
    };

    const escapeHtml = (s) => Core.utils.escapeHtml(s);

    function toast(msg, type) {
        Core.utils.showToast(msg, type || "info");
    }

    function formatInputStringWithCommas(rawStr) {
        const cleaned = String(rawStr == null ? "" : rawStr).replace(/,/g, "").replace(/[^\d.-]/g, "");
        if (!cleaned) return "";

        let sign = "";
        let body = cleaned;
        if (body.startsWith("-")) {
            sign = "-";
            body = body.slice(1);
        }
        body = body.replace(/-/g, "");

        const dotIndex = body.indexOf(".");
        let intPart = dotIndex >= 0 ? body.slice(0, dotIndex) : body;
        const hasDot = dotIndex >= 0;
        const decPart = dotIndex >= 0 ? body.slice(dotIndex + 1).replace(/\./g, "") : "";

        intPart = intPart.replace(/^0+(?=\d)/, "");
        const intWithCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

        return sign + intWithCommas + (hasDot ? "." + decPart : "");
    }

    function parseNumericInput(rawStr) {
        const stripped = String(rawStr == null ? "" : rawStr).replace(/,/g, "").trim();
        if (!stripped || stripped === "-" || stripped === "." || stripped === "-.") return null;
        const num = Number(stripped);
        return Number.isFinite(num) ? num : null;
    }

    function formatNumber(num, useComma, precision) {
        const comma = typeof useComma === "boolean" ? useComma : state.useComma;
        const prec = precision !== undefined ? precision : state.precision;
        if (!Number.isFinite(num)) return "0";
        if (Object.is(num, -0) || Math.abs(num) === 0) return "0";

        let rawStr = "";
        if (prec === "auto") {
            const abs = Math.abs(num);
            if (abs >= 1e12 || (abs > 0 && abs < 1e-6)) {
                rawStr = num.toExponential(6);
            } else {
                const decimals = abs >= 1000 ? 4 : abs >= 1 ? 6 : 8;
                rawStr = String(Number(num.toFixed(decimals)));
            }
        } else {
            const fixedStr = num.toFixed(Number(prec));
            rawStr = Number(prec) > 0 ? String(Number(fixedStr)) : fixedStr;
        }

        if (comma && !rawStr.includes("e")) {
            const parts = rawStr.split(".");
            parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
            return parts.join(".");
        }
        return rawStr;
    }

    function getRequiredCategoryIdForSide(side) {
        const counterEntry = side === "to"
            ? Data.findUnitEntry(state.fromUnit, state.categoryId)
            : Data.findUnitEntry(state.toUnit, state.categoryId);
        return counterEntry ? counterEntry.category.id : null;
    }

    function showSilentMismatch(targetSide, message) {
        const alertBox = $("silentMismatchAlert");
        const alertText = $("silentMismatchAlertText");
        const noteEl = $(targetSide === "to" ? "toMismatchNote" : "fromMismatchNote");
        if (alertBox && alertText) {
            alertText.textContent = message;
            alertBox.classList.remove("hidden");
        }
        if (noteEl) {
            noteEl.textContent = "ล้างค่าออกเนื่องจากคนละหมวดกับอีกฝั่ง";
            noteEl.classList.remove("hidden");
        }
    }

    function clearMismatchNote(side) {
        const noteEl = $(side === "to" ? "toMismatchNote" : "fromMismatchNote");
        if (noteEl) {
            noteEl.textContent = "";
            noteEl.classList.add("hidden");
        }
    }

    function dismissSilentMismatchAlert() {
        const alertBox = $("silentMismatchAlert");
        if (alertBox) alertBox.classList.add("hidden");
        clearMismatchNote("from");
        clearMismatchNote("to");
    }

    function scoreUnitMatch(item, rawQuery) {
        const q = String(rawQuery || "").trim().toLowerCase();
        if (!q) return 0;
        const nameL = item.unitName.toLowerCase();
        const symL = item.symbol.toLowerCase();
        const grpL = item.group.toLowerCase();
        const catL = item.categoryName.toLowerCase();

        let score = 0;
        if (symL === q) score += 120;
        else if (symL.startsWith(q)) score += 95;
        else if (symL.includes(q)) score += 70;

        if (nameL === q) score += 115;
        else if (nameL.startsWith(q)) score += 90;
        else if (nameL.includes(q)) score += 65;

        if (grpL.includes(q)) score += 35;
        if (catL.includes(q)) score += 25;
        if (item.blob.includes(q)) score += 15;
        return score;
    }

    function renderSidebarQuickCategories() {
        const listEl = $("sidebarCategoryQuickList");
        const countEl = $("sidebarCategoryCountLabel");
        if (countEl) countEl.textContent = Data.CATEGORIES.length + " หมวด";
        if (!listEl) return;

        listEl.innerHTML = Data.CATEGORIES.map((cat) => {
            const isAct = state.categoryId === cat.id;
            return `
                <button type="button" class="cat-quick-btn ${isAct ? "is-active" : ""}" data-quick-cat="${cat.id}">
                    <span style="display:flex;align-items:center;gap:8px;min-width:0">
                        <i class="${cat.icon}"></i>
                        <span class="truncate">${escapeHtml(cat.name)}</span>
                    </span>
                    <span class="mono" style="font-size:10px;opacity:0.8">${cat.units.length}</span>
                </button>
            `;
        }).join("");
    }

    function renderUnitDropdown(side) {
        const dropdown = $(side === "from" ? "fromUnitDropdown" : "toUnitDropdown");
        const q = String(side === "from" ? state.fromSearchText : state.toSearchText || "").trim();
        if (!dropdown) return;

        if (!q) {
            dropdown.innerHTML = "";
            dropdown.classList.add("hidden");
            return;
        }

        const lockedCatId = getRequiredCategoryIdForSide(side);
        const lockedCat = lockedCatId ? Data.CATEGORIES.find((c) => c.id === lockedCatId) : null;
        const all = Data.getAllFlatUnits().filter((item) => !lockedCatId || item.categoryId === lockedCatId);
        const matches = all
            .map((item) => ({ item, score: scoreUnitMatch(item, q) }))
            .filter((x) => x.score > 0)
            .sort((a, b) => b.score - a.score || a.item.unitName.localeCompare(b.item.unitName, "th"))
            .slice(0, 8)
            .map((x) => x.item);

        if (matches.length === 0) {
            const scopeNote = lockedCat ? ('ในหมวด "' + escapeHtml(lockedCat.name) + '"') : "";
            dropdown.innerHTML = `<div style="padding:12px 14px;font-size:12px;color:var(--text-secondary)">ไม่พบหน่วย${scopeNote}ที่ตรงกับ "<strong>${escapeHtml(q)}</strong>" — ลองพิมพ์คำอื่นหรือเปิดคลังหน่วย</div>`;
            dropdown.classList.remove("hidden");
            return;
        }

        dropdown.innerHTML = matches.map((m) => `
            <button type="button" class="unit-drop-item" data-pick-side="${side}" data-pick-cat="${m.categoryId}" data-pick-unit="${m.unitId}">
                <div style="min-width:0">
                    <div class="truncate" style="font-size:12.5px;font-weight:700">${escapeHtml(m.unitName)}</div>
                    <div class="mono truncate" style="font-size:10px;color:var(--text-secondary)">${escapeHtml(m.categoryName)} • ${escapeHtml(m.group)}</div>
                </div>
                <span class="drop-sym">${escapeHtml(m.symbol)}</span>
            </button>
        `).join("");
        dropdown.classList.remove("hidden");
    }

    function closeAllDropdowns() {
        const f = $("fromUnitDropdown");
        const t = $("toUnitDropdown");
        if (f) f.classList.add("hidden");
        if (t) t.classList.add("hidden");
    }

    function chooseUnit(side, categoryId, unitId) {
        const entry = Data.findUnitEntry(unitId, categoryId);
        if (!entry) return;
        clearMismatchNote(side);

        if (side === "from") {
            state.fromUnit = entry.unit.id;
            state.fromSearchText = entry.unit.name + " (" + entry.unit.symbol + ")";
            state.categoryId = entry.category.id;
            const el = $("fromUnitSearchInput");
            if (el) el.value = state.fromSearchText;

            const currentTo = Data.findUnitEntry(state.toUnit, state.categoryId);
            if (currentTo && currentTo.category.id !== entry.category.id) {
                state.toUnit = null;
                state.toSearchText = "";
                const toEl = $("toUnitSearchInput");
                if (toEl) toEl.value = "";
                showSilentMismatch("to", 'ล้างหน่วยปลายทาง "' + currentTo.unit.name + '" เพราะคนละหมวดกับ "' + entry.category.name + '"');
            }
        } else {
            const currentFrom = Data.findUnitEntry(state.fromUnit, state.categoryId);
            if (currentFrom && currentFrom.category.id !== entry.category.id) {
                showSilentMismatch("to", 'เลือกได้เฉพาะหน่วยในหมวด "' + currentFrom.category.name + '" เท่านั้น');
                return;
            }
            state.toUnit = entry.unit.id;
            state.toSearchText = entry.unit.name + " (" + entry.unit.symbol + ")";
            state.categoryId = entry.category.id;
            const el = $("toUnitSearchInput");
            if (el) el.value = state.toSearchText;
        }

        closeAllDropdowns();
        renderSidebarQuickCategories();
        renderConversionOutput(true);
        toast("เลือก" + (side === "from" ? "ต้นทาง" : "ปลายทาง") + ": " + entry.unit.name + " (" + entry.unit.symbol + ")", "success");
    }

    function clearUnit(side) {
        clearMismatchNote(side);
        if (side === "from") {
            state.fromUnit = null;
            state.fromSearchText = "";
            const el = $("fromUnitSearchInput");
            if (el) { el.value = ""; el.focus(); }
        } else {
            state.toUnit = null;
            state.toSearchText = "";
            const el = $("toUnitSearchInput");
            if (el) { el.value = ""; el.focus(); }
        }
        renderConversionOutput(false);
        renderUnitDropdown(side);
    }

    function triggerSmoothSwap() {
        const leftCard = $("sourceCardSmooth");
        const rightCard = $("targetCardSmooth");
        const swapBtn = $("smoothSwapBtn");

        if (leftCard && rightCard && swapBtn) {
            leftCard.classList.add("is-swapping-from");
            rightCard.classList.add("is-swapping-to");
            swapBtn.classList.add("is-spinning");
            setTimeout(() => {
                leftCard.classList.remove("is-swapping-from");
                rightCard.classList.remove("is-swapping-to");
                swapBtn.classList.remove("is-spinning");
            }, 340);
        }

        const prevFrom = state.fromUnit;
        const prevTo = state.toUnit;
        const prevFromText = state.fromSearchText;
        const prevToText = state.toSearchText;

        const fromEntry = Data.findUnitEntry(prevFrom, state.categoryId);
        const toEntry = Data.findUnitEntry(prevTo, state.categoryId);

        state.fromUnit = prevTo;
        state.toUnit = prevFrom;
        state.fromSearchText = prevToText;
        state.toSearchText = prevFromText;

        if ($("fromUnitSearchInput")) $("fromUnitSearchInput").value = state.fromSearchText;
        if ($("toUnitSearchInput")) $("toUnitSearchInput").value = state.toSearchText;

        if (fromEntry && toEntry && fromEntry.category.id === toEntry.category.id && state.sourceValue !== null && Number.isFinite(state.sourceValue)) {
            const converted = Data.convertBetweenEntries(state.sourceValue, fromEntry, toEntry);
            const cleanNum = Number(Number(converted).toPrecision(12));
            state.sourceValue = Number.isFinite(cleanNum) ? cleanNum : 0;
            if ($("sourceValueInput")) $("sourceValueInput").value = formatInputStringWithCommas(String(state.sourceValue));
        }

        renderConversionOutput(true);
        toast("สลับต้นทาง ↔ ปลายทางแล้ว", "info");
    }

    function renderConversionOutput(animate) {
        const fromEntry = Data.findUnitEntry(state.fromUnit, state.categoryId);
        const toEntry = Data.findUnitEntry(state.toUnit, state.categoryId);
        const activeCat = fromEntry ? fromEntry.category : (toEntry ? toEntry.category : Data.CATEGORIES[0]);
        state.categoryId = activeCat.id;

        if ($("activeCategorySummaryBadge")) {
            $("activeCategorySummaryBadge").textContent = activeCat.name + " (" + activeCat.units.length + " หน่วย)";
        }
        if ($("fromSymbolBadge")) $("fromSymbolBadge").textContent = fromEntry ? fromEntry.unit.symbol : "UNIT";
        if ($("fromSelectedHint")) {
            $("fromSelectedHint").textContent = fromEntry
                ? (fromEntry.unit.name + " (" + fromEntry.category.name + ")")
                : "รอพิมพ์หรือเลือกหน่วยต้นทาง";
        }
        if ($("toSymbolBadge")) $("toSymbolBadge").textContent = toEntry ? toEntry.unit.symbol : "TO";
        if ($("toSelectedHint")) {
            $("toSelectedHint").textContent = toEntry
                ? (toEntry.unit.name + " (" + toEntry.category.name + ")")
                : "รอพิมพ์หรือเลือกหน่วยปลายทาง";
        }

        const lockedForTo = !fromEntry && toEntry ? toEntry.category : null;
        const lockedForFrom = fromEntry ? fromEntry.category : null;

        if ($("fromLockCategoryBadge")) {
            $("fromLockCategoryBadge").textContent = lockedForTo ? ("ล็อกหมวด: " + lockedForTo.name) : "";
            $("fromLockCategoryBadge").classList.toggle("hidden", !lockedForTo);
        }
        if ($("fromUnitSearchInput")) {
            $("fromUnitSearchInput").placeholder = lockedForTo
                ? ("พิมพ์ค้นหาเฉพาะในหมวด" + lockedForTo.name + "...")
                : "พิมพ์คำใกล้เคียง เช่น cm, เมตร, วา, ไร่, บาททอง...";
        }

        if ($("toLockCategoryBadge")) {
            $("toLockCategoryBadge").textContent = lockedForFrom ? ("ล็อกหมวด: " + lockedForFrom.name) : "";
            $("toLockCategoryBadge").classList.toggle("hidden", !lockedForFrom);
        }
        if ($("toUnitSearchInput")) {
            $("toUnitSearchInput").placeholder = lockedForFrom
                ? ("พิมพ์ค้นหาเฉพาะในหมวด" + lockedForFrom.name + "...")
                : "พิมพ์หน่วยปลายทางที่เทียบกันได้...";
        }

        const isCross = Boolean(fromEntry && toEntry && fromEntry.category.id !== toEntry.category.id);
        if (isCross) {
            state.toUnit = null;
            state.toSearchText = "";
            if ($("toUnitSearchInput")) $("toUnitSearchInput").value = "";
            showSilentMismatch("to", 'ล้างหน่วยปลายทางออกเนื่องจากคนละหมวดกับ "' + fromEntry.category.name + '"');
        }

        const bigVal = $("mainConvertedValue");
        const bigUnit = $("mainConvertedUnit");
        const caption = $("resultSummaryCaption");
        const formula = $("mainFormulaText");
        const ratio = $("unitRatioText");
        const card = $("resultHighlightCard");

        if (animate && card) {
            card.classList.remove("is-anim");
            void card.offsetWidth;
            card.classList.add("is-anim");
        }

        const hasNum = state.sourceValue !== null && Number.isFinite(state.sourceValue);
        const numericVal = hasNum ? state.sourceValue : 0;
        const formattedSource = formatNumber(numericVal);

        if (!fromEntry || !toEntry || isCross) {
            bigVal.classList.remove("is-active");
            bigVal.textContent = "0.00";
            bigUnit.textContent = toEntry ? (toEntry.unit.name + " (" + toEntry.unit.symbol + ")") : "";
            caption.textContent = "เลือกหน่วยต้นทาง หน่วยปลายทาง และใส่ตัวเลขเพื่อดูผลลัพธ์";
            formula.textContent = "รอเลือกหน่วยต้นทางและปลายทาง";
            ratio.textContent = "";
        } else if (!hasNum) {
            const r1 = formatNumber(Data.convertBetweenEntries(1, fromEntry, toEntry));
            bigVal.classList.remove("is-active");
            bigVal.textContent = "0.00";
            bigUnit.textContent = toEntry.unit.name + " (" + toEntry.unit.symbol + ")";
            caption.textContent = "ใส่ตัวเลขในช่องต้นทาง (" + fromEntry.unit.symbol + ") เพื่อแปลงเป็น " + toEntry.unit.symbol;
            formula.textContent = "0 " + fromEntry.unit.symbol + " = 0 " + toEntry.unit.symbol;
            ratio.textContent = "อัตราส่วน: 1 " + fromEntry.unit.symbol + " = " + r1 + " " + toEntry.unit.symbol;
        } else {
            const converted = Data.convertBetweenEntries(numericVal, fromEntry, toEntry);
            const fmtConv = formatNumber(converted);
            const r1 = formatNumber(Data.convertBetweenEntries(1, fromEntry, toEntry));
            const r2 = formatNumber(Data.convertBetweenEntries(1, toEntry, fromEntry));

            bigVal.classList.add("is-active");
            bigVal.textContent = fmtConv;
            bigUnit.textContent = toEntry.unit.name + " (" + toEntry.unit.symbol + ")";
            caption.textContent = formattedSource + " " + fromEntry.unit.name + " (" + fromEntry.unit.symbol + ") แปลงเป็น " + toEntry.unit.name + " (" + toEntry.unit.symbol + ") ได้เท่ากับ";
            formula.textContent = formattedSource + " " + fromEntry.unit.symbol + " = " + fmtConv + " " + toEntry.unit.symbol;
            ratio.textContent = "1 " + fromEntry.unit.symbol + " = " + r1 + " " + toEntry.unit.symbol + "  •  1 " + toEntry.unit.symbol + " = " + r2 + " " + fromEntry.unit.symbol;
        }

        const baseUnit = fromEntry ? fromEntry.unit : activeCat.units[0];
        if ($("sameCatBadge")) $("sameCatBadge").textContent = "หมวด" + activeCat.name;
        if ($("sameCatSummaryLabel")) {
            $("sameCatSummaryLabel").textContent = (fromEntry && hasNum)
                ? ("เทียบ " + formattedSource + " " + baseUnit.symbol + " กับทุกหน่วยในหมวดนี้")
                : ("เทียบทุกหน่วยในหมวด" + activeCat.name + " (" + activeCat.units.length + " หน่วย)");
        }
        if ($("sameCatSubCaption")) {
            $("sameCatSubCaption").textContent = "ฐานคำนวณ: " + formattedSource + " " + baseUnit.name + " (" + baseUnit.symbol + ")";
        }

        if (state.sameCategoryInlineOpen) renderSameCategoryGrid();
        if ($("compareAllModal") && !$("compareAllModal").classList.contains("hidden")) {
            renderCompareModalBody();
        }
    }

    function renderSameCategoryGrid() {
        const grid = $("sameCategoryInlineGrid");
        if (!grid) return;

        const fromEntry = Data.findUnitEntry(state.fromUnit, state.categoryId);
        const toEntry = Data.findUnitEntry(state.toUnit, state.categoryId);
        const activeCat = fromEntry ? fromEntry.category : (toEntry ? toEntry.category : Data.CATEGORIES[0]);
        const baseUnit = fromEntry ? fromEntry.unit : activeCat.units[0];
        const baseEntry = { category: activeCat, unit: baseUnit };
        const baseVal = state.sourceValue !== null && Number.isFinite(state.sourceValue) ? state.sourceValue : 0;

        const q = String($("sameCatFilterInput") ? $("sameCatFilterInput").value : "").trim().toLowerCase();
        const units = activeCat.units.filter((u) => !q ||
            u.name.toLowerCase().includes(q) ||
            u.symbol.toLowerCase().includes(q) ||
            (u.group && u.group.toLowerCase().includes(q)));

        if (units.length === 0) {
            grid.innerHTML = `<div style="grid-column:1/-1;padding:24px;text-align:center;color:var(--text-secondary);font-size:12px">ไม่พบหน่วยในหมวดนี้ที่ตรงกับคำค้นหา</div>`;
            return;
        }

        grid.innerHTML = units.map((u) => {
            const conv = fromEntry ? Data.convertBetweenEntries(baseVal, baseEntry, { category: activeCat, unit: u }) : 0;
            const disp = formatNumber(conv);
            const isFrom = fromEntry && fromEntry.unit.id === u.id;
            const isTo = toEntry && toEntry.unit.id === u.id;

            return `
                <div class="matrix-card ${isTo ? "is-to" : isFrom ? "is-from" : ""}" data-copy-val="${escapeHtml(disp)}" data-copy-label="${escapeHtml(u.name + " (" + u.symbol + ")")}">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                        <span class="sym-pill">${escapeHtml(u.symbol)}</span>
                        <div style="display:flex;gap:4px">
                            <button type="button" class="mini-side-btn" data-set-side="from" data-set-cat="${activeCat.id}" data-set-unit="${u.id}">FROM</button>
                            <button type="button" class="mini-side-btn" data-set-side="to" data-set-cat="${activeCat.id}" data-set-unit="${u.id}">TO</button>
                        </div>
                    </div>
                    <div class="matrix-val num-tabular">${escapeHtml(disp)}</div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:7px;border-top:1px solid var(--border-color);font-size:11px;color:var(--text-secondary)">
                        <span class="truncate">${escapeHtml(u.name)}</span>
                        <i class="fa-regular fa-copy"></i>
                    </div>
                </div>
            `;
        }).join("");
    }

    function openUnitLibraryModal(side) {
        state.libraryTargetSide = side === "to" ? "to" : "from";
        const locked = getRequiredCategoryIdForSide(state.libraryTargetSide);
        if (locked && state.libraryCategory !== "ทั้งหมด" && state.libraryCategory !== locked) {
            state.libraryCategory = "ทั้งหมด";
        }
        renderUnitLibraryModal();
        $("unitLibraryModal").classList.remove("hidden");
    }

    function closeUnitLibraryModal() {
        $("unitLibraryModal").classList.add("hidden");
    }

    function renderUnitLibraryModal() {
        const isTo = state.libraryTargetSide === "to";
        const lockedCatId = getRequiredCategoryIdForSide(isTo ? "to" : "from");
        const lockedCat = lockedCatId ? Data.CATEGORIES.find((c) => c.id === lockedCatId) : null;

        $("libraryModalSub").textContent = lockedCat
            ? ("นำเข้าลง: " + (isTo ? "ปลายทาง (TO)" : "ต้นทาง (FROM)") + " • แสดงเฉพาะหมวดที่เทียบได้: " + lockedCat.name)
            : ("นำเข้าลง: " + (isTo ? "ปลายทาง (TO)" : "ต้นทาง (FROM)") + " • เลือกหมวดหรือค้นหาหน่วย");

        $("libTargetFromBtn").className = "btn btn-sm " + (!isTo ? "btn-tool" : "btn-secondary");
        $("libTargetToBtn").className = "btn btn-sm " + (isTo ? "btn-tool" : "btn-secondary");

        const visibleCats = lockedCat ? Data.CATEGORIES.filter((c) => c.id === lockedCat.id) : Data.CATEGORIES;
        const tabs = [`<button type="button" class="cat-tab-pill ${state.libraryCategory === "ทั้งหมด" ? "is-active" : ""}" data-lib-cat="ทั้งหมด">ทั้งหมด</button>`];
        visibleCats.forEach((cat) => {
            tabs.push(`<button type="button" class="cat-tab-pill ${state.libraryCategory === cat.id ? "is-active" : ""}" data-lib-cat="${cat.id}">${escapeHtml(cat.name)}</button>`);
        });
        $("libraryCategoryTabs").innerHTML = tabs.join("");

        const q = String($("librarySearchInput") ? $("librarySearchInput").value : "").trim().toLowerCase();
        const filtered = Data.getAllFlatUnits().filter((u) => {
            if (lockedCatId && u.categoryId !== lockedCatId) return false;
            if (state.libraryCategory !== "ทั้งหมด" && u.categoryId !== state.libraryCategory) return false;
            return !q || u.blob.includes(q);
        });

        const grid = $("libraryUnitsGrid");
        if (filtered.length === 0) {
            grid.innerHTML = `<div style="grid-column:1/-1;padding:36px;text-align:center;color:var(--text-secondary)">ไม่พบหน่วยที่ตรงกับคำค้นหา</div>`;
            return;
        }

        grid.innerHTML = filtered.map((u) => `
            <div class="lib-card">
                <div style="display:flex;flex-direction:column;gap:4px;min-width:0">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                        <span class="drop-sym truncate" style="max-width:65%">${escapeHtml(u.categoryName)}</span>
                        <span class="mono" style="font-size:12px;font-weight:800;color:var(--tool-accent)">${escapeHtml(u.symbol)}</span>
                    </div>
                    <div class="truncate" style="font-size:13px;font-weight:800;margin-top:3px">${escapeHtml(u.unitName)}</div>
                    <div class="truncate" style="font-size:11px;color:var(--text-secondary)">${escapeHtml(u.group)}</div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
                    <button type="button" class="btn btn-secondary btn-sm" data-copy-val="${escapeHtml(u.symbol)}" data-copy-label="${escapeHtml(u.unitName)}">
                        <i class="fa-regular fa-copy"></i> คัดลอก
                    </button>
                    <button type="button" class="btn btn-tool btn-sm" data-import-cat="${u.categoryId}" data-import-unit="${u.unitId}">
                        <i class="fa-solid fa-check"></i> ${isTo ? "ใส่ TO" : "ใส่ FROM"}
                    </button>
                </div>
            </div>
        `).join("");
    }

    function openCompareModal(tabName) {
        state.compareModalTab = tabName === "all" ? "all" : "same";
        if ($("compareSearchInput")) $("compareSearchInput").value = "";
        syncCompareTabs();
        renderCompareModalBody();
        $("compareAllModal").classList.remove("hidden");
    }

    function closeCompareModal() {
        $("compareAllModal").classList.add("hidden");
    }

    function syncCompareTabs() {
        const isSame = state.compareModalTab === "same";
        $("compareTabSameBtn").className = "btn btn-sm " + (isSame ? "btn-tool" : "btn-secondary");
        $("compareTabAllBtn").className = "btn btn-sm " + (!isSame ? "btn-tool" : "btn-secondary");
        $("compareModalTitle").textContent = isSame ? "เทียบหน่วยในหมวดเดียวกัน" : "เทียบหมวดหมู่ทั้งหมด (12 หมวด)";
    }

    function renderCompareModalBody() {
        const bodyEl = $("compareAllBody");
        const hasNum = state.sourceValue !== null && Number.isFinite(state.sourceValue);
        const baseVal = hasNum ? state.sourceValue : 1;
        const fmtBase = formatNumber(baseVal);
        $("compareBaseBadge").textContent = "ฐาน: " + fmtBase + (hasNum ? "" : " (ตัวอย่างฐาน 1)");

        const q = String($("compareSearchInput") ? $("compareSearchInput").value : "").trim().toLowerCase();
        const fromEntry = Data.findUnitEntry(state.fromUnit, state.categoryId);
        const toEntry = Data.findUnitEntry(state.toUnit, state.categoryId);
        const activeCat = fromEntry ? fromEntry.category : (toEntry ? toEntry.category : Data.CATEGORIES[0]);
        const cats = state.compareModalTab === "same" ? [activeCat] : Data.CATEGORIES;

        const sections = cats.map((cat) => {
            const units = q
                ? cat.units.filter((u) =>
                    u.name.toLowerCase().includes(q) ||
                    u.symbol.toLowerCase().includes(q) ||
                    (u.group && u.group.toLowerCase().includes(q)) ||
                    cat.name.toLowerCase().includes(q))
                : cat.units;
            if (q && units.length === 0) return "";

            const anchor = (fromEntry && fromEntry.category.id === cat.id) ? fromEntry.unit : (units[0] || cat.units[0]);
            const anchorEntry = { category: cat, unit: anchor };

            const itemsHtml = units.map((u) => {
                const disp = formatNumber(Data.convertBetweenEntries(baseVal, anchorEntry, { category: cat, unit: u }));
                return `
                    <div class="compare-item" data-copy-val="${escapeHtml(disp)}" data-copy-label="${escapeHtml(u.name + " (" + u.symbol + ")")}">
                        <div style="min-width:0">
                            <div class="truncate" style="font-size:12px;font-weight:700">${escapeHtml(u.name)}</div>
                            <div class="mono truncate" style="font-size:10px;color:var(--text-secondary)">${escapeHtml(u.symbol)}</div>
                        </div>
                        <div class="mono num-tabular" style="font-size:13px;font-weight:800;color:var(--tool-accent);flex-shrink:0">${escapeHtml(disp)}</div>
                    </div>
                `;
            }).join("");

            return `
                <div class="compare-section">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-bottom:10px;border-bottom:1px solid var(--border-color)">
                        <div style="display:flex;align-items:center;gap:10px">
                            <span class="rail-brand-icon" style="width:34px;height:34px;font-size:14px"><i class="${cat.icon}"></i></span>
                            <div>
                                <div style="font-size:14px;font-weight:800">${escapeHtml(cat.name)}</div>
                                <div class="mono" style="font-size:10.5px;color:var(--text-secondary)">ฐาน ${fmtBase} ${escapeHtml(anchor.symbol)} • ${units.length} หน่วย</div>
                            </div>
                        </div>
                        <button type="button" class="btn btn-tool btn-sm" data-load-pair="${cat.id}">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i> ใช้คู่นี้
                        </button>
                    </div>
                    <div class="compare-items-grid">${itemsHtml}</div>
                </div>
            `;
        }).filter(Boolean);

        bodyEl.innerHTML = sections.length > 0
            ? sections.join("")
            : `<div style="padding:36px;text-align:center;color:var(--text-secondary)">ไม่พบหมวดหมู่หรือหน่วยที่ตรงกับคำค้นหา</div>`;
    }

    function loadCategoryDefaultPair(categoryId) {
        const cat = Data.CATEGORIES.find((c) => c.id === categoryId);
        if (!cat) return;
        const fromU = cat.units.find((u) => u.id === cat.defaultFrom) || cat.units[0];
        const toU = cat.units.find((u) => u.id === cat.defaultTo) || cat.units[1] || cat.units[0];

        dismissSilentMismatchAlert();
        state.categoryId = cat.id;
        state.fromUnit = fromU.id;
        state.toUnit = toU.id;
        state.fromSearchText = fromU.name + " (" + fromU.symbol + ")";
        state.toSearchText = toU.name + " (" + toU.symbol + ")";

        $("fromUnitSearchInput").value = state.fromSearchText;
        $("toUnitSearchInput").value = state.toSearchText;
        if (state.sourceValue === null || !Number.isFinite(state.sourceValue)) {
            state.sourceValue = 1;
            $("sourceValueInput").value = "1";
        }

        closeCompareModal();
        renderSidebarQuickCategories();
        renderConversionOutput(true);
        toast("เลือกหมวด" + cat.name + " (" + fromU.symbol + " → " + toU.symbol + ")", "success");
    }

    function resetWorkspace() {
        state.categoryId = "length";
        state.fromUnit = null;
        state.toUnit = null;
        state.fromSearchText = "";
        state.toSearchText = "";
        state.sourceValue = null;
        $("fromUnitSearchInput").value = "";
        $("toUnitSearchInput").value = "";
        $("sourceValueInput").value = "";
        dismissSilentMismatchAlert();
        closeAllDropdowns();
        renderSidebarQuickCategories();
        renderConversionOutput(false);
        toast("ล้างค่าทั้งหมดเรียบร้อยแล้ว", "info");
    }

    function bindEvents() {
        // Precision buttons
        document.querySelectorAll(".prec-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const raw = btn.getAttribute("data-prec");
                state.precision = raw === "auto" ? "auto" : Number(raw);
                document.querySelectorAll(".prec-btn").forEach((b) => {
                    b.classList.toggle("is-active", b.getAttribute("data-prec") === raw);
                });
                renderConversionOutput(true);
            });
        });

        $("commaToggleBtn").addEventListener("click", () => {
            state.useComma = !state.useComma;
            const btn = $("commaToggleBtn");
            btn.classList.toggle("is-on", state.useComma);
            btn.innerHTML = state.useComma
                ? '<span><i class="fa-solid fa-check-circle"></i> 1,000 Comma</span><span>ON</span>'
                : '<span><i class="fa-regular fa-circle"></i> No Comma</span><span>OFF</span>';
            renderConversionOutput(true);
        });

        $("sidebarCategoryQuickList").addEventListener("click", (e) => {
            const btn = e.target.closest("[data-quick-cat]");
            if (btn) loadCategoryDefaultPair(btn.getAttribute("data-quick-cat"));
        });

        $("btnResetWorkspace").addEventListener("click", resetWorkspace);
        $("btnHeroLibrary").addEventListener("click", () => openUnitLibraryModal("from"));
        $("btnHeroCompare").addEventListener("click", () => openCompareModal("all"));
        $("btnFromLibrary").addEventListener("click", () => openUnitLibraryModal("from"));
        $("btnToLibrary").addEventListener("click", () => openUnitLibraryModal("to"));
        $("btnDismissMismatch").addEventListener("click", dismissSilentMismatchAlert);
        $("btnClearFrom").addEventListener("click", () => clearUnit("from"));
        $("btnClearTo").addEventListener("click", () => clearUnit("to"));
        $("btnClearNum").addEventListener("click", () => {
            state.sourceValue = null;
            $("sourceValueInput").value = "";
            $("sourceValueInput").focus();
            renderConversionOutput(false);
        });
        $("smoothSwapBtn").addEventListener("click", triggerSmoothSwap);

        $("btnScrollFormula").addEventListener("click", () => {
            $("resultComparisonSection").scrollIntoView({ behavior: "smooth", block: "start" });
        });

        $("copyResultActionBtn").addEventListener("click", async () => {
            const fromEntry = Data.findUnitEntry(state.fromUnit, state.categoryId);
            const toEntry = Data.findUnitEntry(state.toUnit, state.categoryId);
            if (!fromEntry || !toEntry || fromEntry.category.id !== toEntry.category.id || state.sourceValue === null) {
                toast("ยังไม่มีผลลัพธ์ให้คัดลอก", "warning");
                return;
            }
            const formatted = formatNumber(Data.convertBetweenEntries(state.sourceValue, fromEntry, toEntry));
            await Core.utils.copyText(formatted);
            toast("คัดลอกผลลัพธ์ (" + formatted + " " + toEntry.unit.symbol + ") แล้ว", "success");
        });

        // Search inputs
        $("fromUnitSearchInput").addEventListener("input", (e) => {
            clearMismatchNote("from");
            state.fromSearchText = e.target.value;
            if (!e.target.value.trim()) state.fromUnit = null;
            renderConversionOutput(false);
            renderUnitDropdown("from");
        });

        $("toUnitSearchInput").addEventListener("input", (e) => {
            clearMismatchNote("to");
            state.toSearchText = e.target.value;
            if (!e.target.value.trim()) state.toUnit = null;
            renderConversionOutput(false);
            renderUnitDropdown("to");
        });

        // Dropdown pick delegation (mousedown prevents blur race)
        ["fromUnitDropdown", "toUnitDropdown"].forEach((id) => {
            $(id).addEventListener("mousedown", (e) => {
                const btn = e.target.closest("[data-pick-unit]");
                if (!btn) return;
                e.preventDefault();
                chooseUnit(btn.getAttribute("data-pick-side"), btn.getAttribute("data-pick-cat"), btn.getAttribute("data-pick-unit"));
            });
        });

        // Live comma numeric input with caret preservation
        $("sourceValueInput").addEventListener("input", (e) => {
            const inputEl = e.target;
            const origVal = inputEl.value;
            const caretPos = inputEl.selectionStart != null ? inputEl.selectionStart : origVal.length;
            const digitsBefore = origVal.slice(0, caretPos).replace(/,/g, "").length;
            const formatted = formatInputStringWithCommas(origVal);
            inputEl.value = formatted;

            let newCaret = formatted.length;
            if (digitsBefore === 0 && formatted.startsWith("-")) {
                newCaret = 1;
            } else {
                let count = 0;
                for (let i = 0; i < formatted.length; i++) {
                    if (formatted[i] !== ",") count++;
                    if (count >= digitsBefore) { newCaret = i + 1; break; }
                }
            }
            try { inputEl.setSelectionRange(newCaret, newCaret); } catch (_) {}

            state.sourceValue = parseNumericInput(formatted);
            renderConversionOutput(false);
        });

        // Same-category inline toggle & modal
        $("toggleSameCatBtn").addEventListener("click", () => {
            state.sameCategoryInlineOpen = !state.sameCategoryInlineOpen;
            $("sameCategoryInlineBody").classList.toggle("hidden", !state.sameCategoryInlineOpen);
            $("toggleSameCatIcon").className = state.sameCategoryInlineOpen ? "fa-solid fa-eye-slash" : "fa-solid fa-eye";
            $("toggleSameCatText").textContent = state.sameCategoryInlineOpen ? "ซ่อนเทียบในหมวด (Hide)" : "แสดงเทียบในหมวด (Unhide)";
            if (state.sameCategoryInlineOpen) renderSameCategoryGrid();
        });

        $("btnOpenSameCatModal").addEventListener("click", () => openCompareModal("same"));
        $("sameCatFilterInput").addEventListener("input", renderSameCategoryGrid);

        // Matrix inline grid delegation
        $("sameCategoryInlineGrid").addEventListener("click", async (e) => {
            const sideBtn = e.target.closest("[data-set-side]");
            if (sideBtn) {
                e.stopPropagation();
                chooseUnit(sideBtn.getAttribute("data-set-side"), sideBtn.getAttribute("data-set-cat"), sideBtn.getAttribute("data-set-unit"));
                return;
            }
            const card = e.target.closest("[data-copy-val]");
            if (card) {
                const val = card.getAttribute("data-copy-val");
                const lbl = card.getAttribute("data-copy-label");
                await Core.utils.copyText(val);
                toast("คัดลอก " + lbl + ": " + val, "success");
            }
        });

        // Library Modal events
        $("btnCloseLibModal").addEventListener("click", closeUnitLibraryModal);
        $("btnCloseLibFooter").addEventListener("click", closeUnitLibraryModal);
        $("unitLibraryModal").addEventListener("click", (e) => {
            if (e.target === $("unitLibraryModal")) closeUnitLibraryModal();
        });
        $("libTargetFromBtn").addEventListener("click", () => openUnitLibraryModal("from"));
        $("libTargetToBtn").addEventListener("click", () => openUnitLibraryModal("to"));
        $("librarySearchInput").addEventListener("input", renderUnitLibraryModal);
        $("libraryCategoryTabs").addEventListener("click", (e) => {
            const btn = e.target.closest("[data-lib-cat]");
            if (!btn) return;
            state.libraryCategory = btn.getAttribute("data-lib-cat");
            renderUnitLibraryModal();
        });
        $("libraryUnitsGrid").addEventListener("click", async (e) => {
            const imp = e.target.closest("[data-import-unit]");
            if (imp) {
                closeUnitLibraryModal();
                chooseUnit(state.libraryTargetSide, imp.getAttribute("data-import-cat"), imp.getAttribute("data-import-unit"));
                return;
            }
            const cp = e.target.closest("[data-copy-val]");
            if (cp) {
                const val = cp.getAttribute("data-copy-val");
                await Core.utils.copyText(val);
                toast("คัดลอกสัญลักษณ์ " + val + " แล้ว", "success");
            }
        });

        // Compare Modal events
        $("btnCloseCompareModal").addEventListener("click", closeCompareModal);
        $("btnCloseCompareFooter").addEventListener("click", closeCompareModal);
        $("compareAllModal").addEventListener("click", (e) => {
            if (e.target === $("compareAllModal")) closeCompareModal();
        });
        $("compareTabSameBtn").addEventListener("click", () => {
            state.compareModalTab = "same";
            syncCompareTabs();
            renderCompareModalBody();
        });
        $("compareTabAllBtn").addEventListener("click", () => {
            state.compareModalTab = "all";
            syncCompareTabs();
            renderCompareModalBody();
        });
        $("compareSearchInput").addEventListener("input", renderCompareModalBody);
        $("compareAllBody").addEventListener("click", async (e) => {
            const pairBtn = e.target.closest("[data-load-pair]");
            if (pairBtn) {
                loadCategoryDefaultPair(pairBtn.getAttribute("data-load-pair"));
                return;
            }
            const item = e.target.closest("[data-copy-val]");
            if (item) {
                const val = item.getAttribute("data-copy-val");
                const lbl = item.getAttribute("data-copy-label");
                await Core.utils.copyText(val);
                toast("คัดลอก " + lbl + ": " + val, "success");
            }
        });

        document.addEventListener("click", (e) => {
            const fromWrap = $("fromUnitSearchInput").closest(".search-field-wrap");
            const toWrap = $("toUnitSearchInput").closest(".search-field-wrap");
            if (!(fromWrap && fromWrap.contains(e.target)) && !(toWrap && toWrap.contains(e.target))) {
                closeAllDropdowns();
            }
        });

        global.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                closeAllDropdowns();
                closeUnitLibraryModal();
                closeCompareModal();
            }
        });
    }

    function init() {
        $("totalUnitsBadge").textContent = Data.getTotalUnitCount() + "+ UNITS";
        renderSidebarQuickCategories();
        renderConversionOutput(false);
        bindEvents();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(window);
