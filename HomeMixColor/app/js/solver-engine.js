// =====================================================================
// PRECISION PRIMARY-SUBSTITUTION & STOCK-CONSTRAINED SOLVER ENGINE
// =====================================================================
function solveWeightsConstrained(paletteHexes, maxShares, targetHex, initialWeights = null) {
    const n = paletteHexes.length;
    if (n === 0 || !targetHex) return {weights: [], hex: null, matchPct: 0, deltaE: 100};

    const model = state.mixingModel || 'cmyk';
    const targetRgb = hexToRgb(targetHex);
    const targetLab = rgbToLab(targetRgb.r, targetRgb.g, targetRgb.b);

    const precomp = paletteHexes.map(h => {
        const norm = normalizeHex(h);
        const rgb = hexToRgb(norm);
        return {
            hex: norm,
            rgb,
            cmyk: rgbToCmykFloat(rgb.r, rgb.g, rgb.b),
            ryb: rgbToRyb(rgb.r, rgb.g, rgb.b),
            ks: {
                r: reflectanceToKS(srgbToLinear(rgb.r)),
                g: reflectanceToKS(srgbToLinear(rgb.g)),
                b: reflectanceToKS(srgbToLinear(rgb.b))
            }
        };
    });

    let shares = new Array(n).fill(0);
    if (initialWeights && initialWeights.length === n) {
        const sumInit = initialWeights.reduce((a, b) => a + b, 0) || 1;
        shares = initialWeights.map((w, i) => Math.min(maxShares[i], (w / sumInit) * 100));
    } else {
        const equalShare = 100 / n;
        shares = maxShares.map(cap => Math.min(cap, equalShare));
    }

    let rem = 100 - shares.reduce((a, b) => a + b, 0);
    for (let pass = 0; pass < 10 && rem > 1e-4; pass++) {
        const openIdx = [];
        for (let i = 0; i < n; i++) {
            if (shares[i] + 1e-6 < maxShares[i]) openIdx.push(i);
        }
        if (openIdx.length === 0) break;
        const addEach = rem / openIdx.length;
        openIdx.forEach(i => {
            const delta = Math.min(addEach, maxShares[i] - shares[i]);
            shares[i] += delta;
            rem -= delta;
        });
    }

    const mixFastRgb = sArr => {
        let totalS = 0, activeCount = 0, lastActiveIdx = -1;
        for (let i = 0; i < n; i++) {
            if (sArr[i] > 1e-6) {
                totalS += sArr[i];
                activeCount++;
                lastActiveIdx = i;
            }
        }
        if (totalS <= 1e-9) return null;
        if (activeCount === 1) return precomp[lastActiveIdx].rgb;

        if (model === 'cmyk') {
            let c = 0, m = 0, y = 0, k = 0;
            for (let i = 0; i < n; i++) {
                if (sArr[i] <= 1e-6) continue;
                const w = sArr[i] / totalS;
                c += precomp[i].cmyk.c * w;
                m += precomp[i].cmyk.m * w;
                y += precomp[i].cmyk.y * w;
                k += precomp[i].cmyk.k * w;
            }
            return cmykToRgb(c, m, y, k);
        }
        if (model === 'km') {
            let ksR = 0, ksG = 0, ksB = 0;
            for (let i = 0; i < n; i++) {
                if (sArr[i] <= 1e-6) continue;
                const w = sArr[i] / totalS;
                ksR += precomp[i].ks.r * w;
                ksG += precomp[i].ks.g * w;
                ksB += precomp[i].ks.b * w;
            }
            return {
                r: linearToSrgb(ksToReflectance(ksR)),
                g: linearToSrgb(ksToReflectance(ksG)),
                b: linearToSrgb(ksToReflectance(ksB))
            };
        }
        if (model === 'rgb') {
            let r = 0, g = 0, b = 0;
            for (let i = 0; i < n; i++) {
                if (sArr[i] <= 1e-6) continue;
                const w = sArr[i] / totalS;
                r += precomp[i].rgb.r * w;
                g += precomp[i].rgb.g * w;
                b += precomp[i].rgb.b * w;
            }
            return {r, g, b};
        }
        let r = 0, y = 0, b = 0;
        for (let i = 0; i < n; i++) {
            if (sArr[i] <= 1e-6) continue;
            const w = sArr[i] / totalS;
            r += precomp[i].ryb.r * w;
            y += precomp[i].ryb.y * w;
            b += precomp[i].ryb.b * w;
        }
        return rybToRgb(r, y, b);
    };

    const evalLoss = sArr => {
        const mixRgb = mixFastRgb(sArr);
        if (!mixRgb) return 1e9;
        const mixLab = rgbToLab(mixRgb.r, mixRgb.g, mixRgb.b);
        return deltaE2000(mixLab, targetLab);
    };

    let bestLoss = evalLoss(shares);

    const stepSizes = [15, 7, 3, 1.2, 0.4, 0.1, 0.02];
    for (const step of stepSizes) {
        for (let iter = 0; iter < 35; iter++) {
            let improved = false;
            for (let i = 0; i < n; i++) {
                for (let j = 0; j < n; j++) {
                    if (i === j) continue;
                    const transfer = Math.min(step, shares[j], maxShares[i] - shares[i]);
                    if (transfer <= 1e-6) continue;

                    shares[i] += transfer;
                    shares[j] -= transfer;
                    const loss = evalLoss(shares);
                    if (loss + 1e-6 < bestLoss) {
                        bestLoss = loss;
                        improved = true;
                    } else {
                        shares[i] -= transfer;
                        shares[j] += transfer;
                    }
                }
            }
            if (!improved) break;
        }
    }

    const solvedRgb = mixFastRgb(shares);
    if (!solvedRgb) return {weights: shares, hex: null, matchPct: 0, deltaE: 100};

    const solvedHex = rgbToHex(solvedRgb.r, solvedRgb.g, solvedRgb.b);
    const solvedLab = rgbToLab(solvedRgb.r, solvedRgb.g, solvedRgb.b);
    const deltaE = Number(deltaE2000(solvedLab, targetLab).toFixed(2));
    const matchPct = clamp(Number((100 - deltaE * 1.45).toFixed(1)), 0, 100);

    return {weights: shares, hex: solvedHex, matchPct, deltaE};
}

function allocateExactTotalVolumeWithCaps(shares, totalVolume, maxCaps) {
    const n = shares.length;
    const totalShare = shares.reduce((s, v) => s + v, 0) || 1;
    const amts = shares.map((sh, i) => {
        const raw = (sh / totalShare) * totalVolume;
        return Math.min(maxCaps[i], Math.max(0, Number(raw.toFixed(2))));
    });

    let diff = Number((totalVolume - amts.reduce((s, v) => s + v, 0)).toFixed(2));
    for (let guard = 0; guard < 200 && Math.abs(diff) >= 0.01; guard++) {
        if (diff > 0) {
            let bestIdx = -1, bestHeadroom = 0;
            for (let i = 0; i < n; i++) {
                const headroom = Number((maxCaps[i] - amts[i]).toFixed(2));
                if (headroom > bestHeadroom) {
                    bestHeadroom = headroom;
                    bestIdx = i;
                }
            }
            if (bestIdx === -1) break;
            const step = Math.min(diff, bestHeadroom);
            amts[bestIdx] = Number((amts[bestIdx] + step).toFixed(2));
            diff = Number((diff - step).toFixed(2));
        } else {
            let bestIdx = -1, maxVal = 0;
            for (let i = 0; i < n; i++) {
                if (amts[i] > maxVal) {
                    maxVal = amts[i];
                    bestIdx = i;
                }
            }
            if (bestIdx === -1 || maxVal <= 0) break;
            const step = Math.min(Math.abs(diff), maxVal);
            amts[bestIdx] = Number((amts[bestIdx] - step).toFixed(2));
            diff = Number((diff + step).toFixed(2));
        }
    }
    return amts;
}

function evaluateMixAgainstTargetLab(itemsWithAmounts, targetLab) {
    const active = itemsWithAmounts.filter(it => (Number(it.amount) || 0) > 0);
    const total = active.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
    if (total <= 1e-9) return {hex: null, matchPct: 0, deltaE: 100};

    const mixHex = mixWeightedHexes(active, state.mixingModel);
    const mixRgb = hexToRgb(mixHex);
    const mixLab = rgbToLab(mixRgb.r, mixRgb.g, mixRgb.b);
    const deltaE = Number(deltaE2000(mixLab, targetLab).toFixed(2));
    const matchPct = clamp(Number((100 - deltaE * 1.45).toFixed(1)), 0, 100);
    return {hex: mixHex, matchPct, deltaE};
}

function calculateSolverFormulas(notify = false) {
    const targetHex = normalizeHex(state.solver.targetHex);
    if (!targetHex) {
        if (notify) showToast('กรุณากำหนด "สีเป้าหมาย" ใน Step 1 ก่อนคำนวณสูตร');
        renderSolverResultsMount(false);
        return;
    }

    const totalVol = Math.max(0.1, Number(state.solver.totalVolume) || 100);
    const desiredCount = clamp(parseInt(state.solver.recipeCount, 10) || 10, 1, 100);
    const rangeSpec = parseMatchRangeSpec(state.solver.matchRangeRaw);
    state.solver.minMatchPct = rangeSpec.min;
    state.solver.maxMatchPct = rangeSpec.max;

    const enteredPrimaries = state.solver.primarySlots.filter(s => Boolean(s.hex));
    if (enteredPrimaries.length === 0) {
        state.solver.candidates = [];
        state.solver.selectedCandidateId = null;
        state.solver.maxAchievableMatchPct = null;
        state.solver.stockWarningMsg = '';
        state.solver.isDirty = false;
        renderSolverResultsMount(false);
        if (notify) showToast('กรุณานำเข้าแม่สีอย่างน้อย 1 สีใน Step 3 ก่อนคำนวณ');
        return;
    }

    const chosenEntries = enteredPrimaries.map(ep => {
        const parsedStock = ep.maxStock !== '' && ep.maxStock !== null && ep.maxStock !== undefined
            ? parseFloat(ep.maxStock)
            : NaN;
        const hasCap = Number.isFinite(parsedStock) && parsedStock >= 0;
        const maxCap = hasCap ? parsedStock : totalVol;
        return {
            hex: ep.hex,
            label: ep.label,
            rawInputText: ep.rawInputText,
            inputMode: ep.inputMode || 'percent',
            hasCap,
            maxCap
        };
    });

    const totalAvailableStock = chosenEntries.reduce((sum, e) => sum + e.maxCap, 0);
    if (totalAvailableStock + 1e-6 < totalVol) {
        state.solver.stockWarningMsg = `สต็อกรวมในมือของแม่สีที่เลือกมีเพียง ${Number(totalAvailableStock.toFixed(2))} ${state.mixingUnit} ซึ่งน้อยกว่าปริมาณรวมที่ต้องการ (${totalVol} ${state.mixingUnit})`;
    } else {
        state.solver.stockWarningMsg = '';
    }

    const maxCaps = chosenEntries.map(e => e.maxCap);
    const maxSharesPct = maxCaps.map(cap => clamp((cap / totalVol) * 100, 0, 100));
    const paletteHexes = chosenEntries.map(e => e.hex);
    const targetRgb = hexToRgb(targetHex);
    const targetLab = rgbToLab(targetRgb.r, targetRgb.g, targetRgb.b);

    const seedSolutions = [];
    const baseSolved = solveWeightsConstrained(paletteHexes, maxSharesPct, targetHex);
    if (!baseSolved.hex) {
        state.solver.candidates = [];
        state.solver.selectedCandidateId = null;
        state.solver.maxAchievableMatchPct = 0;
        state.solver.isDirty = false;
        renderSolverResultsMount(false);
        return;
    }
    seedSolutions.push({
        weights: baseSolved.weights,
        tag: 'สัดส่วนแม่นยำสูงสุดจากแม่สีที่เลือก'
    });

    if (chosenEntries.length > 1) {
        const reductionFactors = [0.75, 0.55, 0.35, 0.15, 0.0];
        for (let subIdx = 0; subIdx < chosenEntries.length; subIdx++) {
            for (const redFactor of reductionFactors) {
                const cappedShares = maxSharesPct.map((cap, idx) => {
                    if (idx !== subIdx) return cap;
                    return Math.min(cap, Number((baseSolved.weights[subIdx] * redFactor).toFixed(2)));
                });
                if (cappedShares.reduce((a, b) => a + b, 0) < 99.5) continue;
                const subSolved = solveWeightsConstrained(paletteHexes, cappedShares, targetHex);
                if (subSolved.hex) {
                    const shortName = chosenEntries[subIdx].label.split('(')[0].trim();
                    seedSolutions.push({
                        weights: subSolved.weights,
                        tag: redFactor === 0
                            ? `ไม่ใช้ ${shortName} (ทดแทนด้วยสีอื่น)`
                            : `ลด ${shortName} (${Math.round(redFactor * 100)}%) • ทดแทนด้วยสีอื่น`
                    });
                }
            }
        }
    }

    const maxAchievable = seedSolutions.reduce((best, seed) => {
        const amts = allocateExactTotalVolumeWithCaps(seed.weights, totalVol, maxCaps);
        const ev = evaluateMixAgainstTargetLab(
            chosenEntries.map((e, i) => ({hex: e.hex, amount: amts[i]})),
            targetLab
        );
        return Math.max(best, ev.matchPct);
    }, baseSolved.matchPct);

    const candidatePool = [];
    const seenRatioSigs = new Set();

    const tryAddCandidate = (weightsArr, tagLabel) => {
        const exactAmounts = allocateExactTotalVolumeWithCaps(weightsArr, totalVol, maxCaps);
        const sig = chosenEntries.map((e, i) => `${e.hex}:${exactAmounts[i]}`).sort().join('|');
        if (seenRatioSigs.has(sig)) return false;
        seenRatioSigs.add(sig);

        const reEval = evaluateMixAgainstTargetLab(
            chosenEntries.map((e, i) => ({hex: e.hex, amount: exactAmounts[i]})),
            targetLab
        );

        if (reEval.matchPct < rangeSpec.min || reEval.matchPct > rangeSpec.max) {
            return false;
        }

        const primaries = chosenEntries.map((e, i) => {
            const amt = exactAmounts[i];
            const sharePct = Number(((amt / totalVol) * 100).toFixed(1));
            return {
                hex: e.hex,
                label: e.label,
                rawInputText: e.rawInputText,
                inputMode: e.inputMode,
                hasCap: e.hasCap,
                maxCap: e.maxCap,
                amount: amt,
                sharePct
            };
        });

        primaries.sort((a, b) => b.amount - a.amount);

        candidatePool.push({
            id: candidatePool.length + 1,
            primaries,
            mixedHex: reEval.hex || baseSolved.hex,
            matchPct: reEval.matchPct,
            deltaE: reEval.deltaE,
            tag: tagLabel
        });
        return true;
    };

    for (const seed of seedSolutions) {
        if (candidatePool.length >= desiredCount) break;
        tryAddCandidate(seed.weights, seed.tag);
    }

    const maxAttempts = Math.max(2400, desiredCount * 45);
    for (let attempt = 1; attempt <= maxAttempts && candidatePool.length < desiredCount; attempt++) {
        const seed = seedSolutions[(attempt - 1) % seedSolutions.length];
        const variedWeights = chosenEntries.map((entry, idx) => {
            let w = seed.weights[idx] > 0.05 ? seed.weights[idx] : 0.25;
            if (chosenEntries.length > 1) {
                const phase = Math.sin((attempt + 1) * (idx + 2) * 1.618 + attempt * 0.37);
                const cosPhase = Math.cos((attempt + 3) * (idx + 1) * 1.13);
                const spread = Math.min(0.92, 0.02 + Math.floor(attempt / seedSolutions.length) * 0.015);
                const factor = clamp(1 + (phase * 0.65 + cosPhase * 0.35) * spread, 0.01, 4.0);
                w *= factor;
            }
            return w;
        });

        const tag = attempt <= seedSolutions.length * 3 ? seed.tag : 'สูตรเกลี่ยสัดส่วนทางเลือก';
        tryAddCandidate(variedWeights, tag);
    }

    candidatePool.sort((a, b) => b.matchPct - a.matchPct || a.deltaE - b.deltaE);
    candidatePool.forEach((c, idx) => {c.rank = idx + 1;});

    state.solver.maxAchievableMatchPct = maxAchievable;
    state.solver.showMissingColorAdvice = false;
    state.solver.isDirty = false;
    state.solver.candidates = candidatePool;
    state.solver.selectedCandidateId = candidatePool.length > 0 ? candidatePool[0].id : null;

    renderSolverResultsMount(false);
    if (notify) {
        showToast(`คำนวณสูตรสำเร็จ ${candidatePool.length} สูตร (สูงสุดจากแม่สีที่มี ${maxAchievable}%)`);
    }
}

function selectSolverCandidate(candId) {
    state.solver.selectedCandidateId = candId;
    renderSolverResultsMount(true);
}

function toggleSolverMissingColorAdvice() {
    state.solver.showMissingColorAdvice = !state.solver.showMissingColorAdvice;
    renderSolverResultsMount(true);
}

function buildMissingColorAdvisoryContent(targetHex, bestMixedHex, maxAchievable) {
    const tRgb = hexToRgb(targetHex);
    const mRgb = hexToRgb(bestMixedHex || '#808080');
    const tHsl = rgbToHsl(tRgb.r, tRgb.g, tRgb.b);
    const mHsl = rgbToHsl(mRgb.r, mRgb.g, mRgb.b);
    const tCmyk = rgbToCmyk(tRgb.r, tRgb.g, tRgb.b);
    const mCmyk = rgbToCmyk(mRgb.r, mRgb.g, mRgb.b);

    const suggestions = [];
    const fmt = state.activeFormat;
    const scaleMode = state.solver.inputMode || 'percent';

    const makeSuggestion = (hexVal, reasonText) => {
        const normHex = normalizeHex(hexVal) || '#000000';
        return {
            hex: normHex,
            code: formatHexInSelectedSystem(normHex, fmt, scaleMode),
            name: resolveColorNameByHex(normHex),
            reason: reasonText
        };
    };

    // 1. คำนวณสีส่วนต่างเชิงลึก (Residual Pigment Vector) เพื่อหาโค้ดสีที่ขาดจริงที่สุด
    const cGap = clamp(tCmyk.c - mCmyk.c, 0, 100);
    const mGap = clamp(tCmyk.m - mCmyk.m, 0, 100);
    const yGap = clamp(tCmyk.y - mCmyk.y, 0, 100);
    const kGap = clamp(tCmyk.k - mCmyk.k, 0, 100);
    const maxGap = Math.max(cGap, mGap, yGap, kGap);

    if (maxGap >= 15) {
        const scaleFactor = 100 / maxGap;
        const boostC = Math.round(cGap * scaleFactor);
        const boostM = Math.round(mGap * scaleFactor);
        const boostY = Math.round(yGap * scaleFactor);
        const boostK = tHsl.l < mHsl.l - 12 ? Math.min(80, Math.round(kGap * scaleFactor)) : 0;
        const residualRgb = cmykToRgb(boostC, boostM, boostY, boostK);
        const residualHex = rgbToHex(residualRgb.r, residualRgb.g, residualRgb.b);
        suggestions.push(
            makeSuggestion(
                residualHex,
                `โค้ดสีชดเชยส่วนต่างที่ขาดจริง เพื่อดึงเฉดเข้าใกล้เป้าหมาย (ทำได้สูงสุด ${maxAchievable}%)`
            )
        );
    }

    // 2. ตรวจสอบความสว่าง/ความเข้ม (Lightness / Darkness)
    const lightDiff = tHsl.l - mHsl.l;
    if (lightDiff >= 14) {
        suggestions.push(
            makeSuggestion(
                '#FFFFFF',
                `สีผสมยังเข้มกว่าเป้าหมายประมาณ ${Math.round(lightDiff)}% เติมสีขาวเพื่อยกระดับความสว่าง`
            )
        );
    } else if (lightDiff <= -14) {
        suggestions.push(
            makeSuggestion(
                '#18181B',
                `สีผสมยังสว่างกว่าเป้าหมายประมาณ ${Math.abs(Math.round(lightDiff))}% เติมสีดำเพื่อกดน้ำหนักสีให้ลึกขึ้น`
            )
        );
    }

    // 3. หากยังไม่ตรงจุด ให้แนะนำโค้ดสีเป้าหมายโดยตรงเป็นแม่สีอ้างอิง
    if (suggestions.length === 0 || suggestions[0].hex !== normalizeHex(targetHex)) {
        suggestions.push(
            makeSuggestion(
                targetHex,
                `นำเข้าแม่สีโทนเป้าหมายโดยตรงเพื่อดันความแม่นยำเข้าใกล้ 100%`
            )
        );
    }

    return suggestions.slice(0, 3);
}

function addAdvisoryColorToSolverStep3(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return;

    const existingIdx = state.solver.primarySlots.findIndex(s => s.hex === norm);
    if (existingIdx !== -1) {
        showToast(`โค้ดสีนี้อยู่ใน Step 3 (การ์ดที่ #${existingIdx + 1}) แล้ว`);
        return;
    }

    let targetIdx = state.solver.primarySlots.findIndex(s => !s.hex);
    if (targetIdx === -1) {
        if (state.solver.primarySlots.length >= MAX_SLOTS) {
            showToast(`เพิ่มแม่สีใน Step 3 ได้สูงสุด ${MAX_SLOTS} ช่อง`);
            return;
        }
        state.solver.primarySlots.push(createEmptySolverPrimarySlot(nextSolverPrimaryUid++));
        targetIdx = state.solver.primarySlots.length - 1;
    }

    const fmt = state.activeFormat;
    const scaleMode = state.solver.primarySlots[targetIdx].inputMode || state.solver.inputMode || 'percent';
    const slot = state.solver.primarySlots[targetIdx];

    slot.hex = norm;
    slot.label = resolveColorNameByHex(norm);
    slot.rawInputText = formatHexInSelectedSystem(norm, fmt, scaleMode);
    slot.rawInputFormat = fmt;
    slot.draftChannels = {};
    slot.errorMsg = '';

    renderSolverPrimaryCardsGrid();
    calculateSolverFormulas(true);
}

function scrollToSolverSelectedDetail() {
    const detailEl = document.getElementById('solverSelectedDetailCard');
    if (!detailEl) return;
    detailEl.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function updateSidebarSolverPreview(selectedCand = null) {
    const dirtyNotice = document.getElementById('sidebarDirtyNotice');
    if (dirtyNotice) {
        dirtyNotice.classList.toggle('hidden', !state.solver.isDirty);
    }

    const rightCalcBtn = document.getElementById('rightStageCalculateBtn');
    if (rightCalcBtn) {
        if (state.solver.isDirty) {
            rightCalcBtn.classList.add('ring-4', 'ring-amber-400/50');
        } else {
            rightCalcBtn.classList.remove('ring-4', 'ring-amber-400/50');
        }
    }

    let cand = selectedCand;
    if (!cand) {
        cand = (state.solver.candidates || []).find(c => c.id === state.solver.selectedCandidateId)
            || (state.solver.candidates || [])[0]
            || null;
    }

    const previewBtn = document.getElementById('sidebarPreviewResultBtn');
    if (!previewBtn) return;

    if (!cand || !state.solver.targetHex) {
        previewBtn.classList.add('hidden');
        return;
    }

    const fmt = state.activeFormat;
    const mixedSwatch = document.getElementById('sidebarPreviewMixedSwatch');
    const targetDot = document.getElementById('sidebarPreviewTargetDot');
    const rankBadge = document.getElementById('sidebarPreviewRankBadge');
    const matchBadge = document.getElementById('sidebarPreviewMatchBadge');
    const colorNameEl = document.getElementById('sidebarPreviewColorName');
    const colorCodeEl = document.getElementById('sidebarPreviewColorCode');

    const resultingName = resolveColorNameByHex(cand.mixedHex);
    const resultingCode = formatHexInSelectedSystem(cand.mixedHex, fmt, state.solver.inputMode);

    if (mixedSwatch) mixedSwatch.style.backgroundColor = cand.mixedHex;
    if (targetDot) targetDot.style.backgroundColor = state.solver.targetHex;
    if (rankBadge) rankBadge.textContent = `#${cand.rank}`;
    if (matchBadge) matchBadge.textContent = `${cand.matchPct}% MATCH`;
    if (colorNameEl) colorNameEl.textContent = `สีที่ได้: ${resultingName}`;
    if (colorCodeEl) colorCodeEl.textContent = resultingCode;
    previewBtn.classList.remove('hidden');
}

function renderSolverResultsMount(preserveScroll = false) {
    const mount = document.getElementById('solverResultsMount');
    const badge = document.getElementById('solverListCountBadge');
    if (!mount) return;

    const savedWindowX = window.scrollX;
    const savedWindowY = window.scrollY;
    const existingListEl = document.getElementById('solverCandidateListScrollBox');
    const savedListScrollTop = existingListEl ? existingListEl.scrollTop : 0;

    const fmt = state.activeFormat;
    const unitLabel = state.mixingUnit;
    const totalVol = Number(state.solver.totalVolume) || 100;
    const desiredCount = clamp(parseInt(state.solver.recipeCount, 10) || 10, 1, 100);
    const rangeSpec = parseMatchRangeSpec(state.solver.matchRangeRaw);
    const enteredPrimaries = state.solver.primarySlots.filter(s => Boolean(s.hex));
    const allList = state.solver.candidates || [];

    if (!state.solver.targetHex || enteredPrimaries.length === 0 || allList.length === 0) {
        if (badge) badge.textContent = 'พร้อมคำนวณ';
        mount.innerHTML = `
            <div class="rounded-2xl studio-subtle border border-dashed border-[var(--border-color)] p-8 text-center flex-grow flex flex-col items-center justify-center space-y-3.5">
                <div class="w-12 h-12 rounded-2xl studio-panel border text-[#E11D48] flex items-center justify-center text-lg shadow-2xs">
                    <i class="fa-solid fa-wand-magic-sparkles"></i>
                </div>
                <div class="text-sm font-extrabold">
                    ${state.solver.targetHex && enteredPrimaries.length > 0 && allList.length === 0 && state.solver.maxAchievableMatchPct !== null
                ? `ไม่พบสูตรที่อยู่ในช่วง ${escapeHtml(rangeSpec.label)}`
                : 'กำหนดสีเป้าหมาย (Step 1) และแม่สีที่มี (Step 3) แล้วกดคำนวณสูตร'}
                </div>
                <p class="text-xs studio-muted max-w-md leading-relaxed">
                    เวทีเปรียบเทียบผลลัพธ์ (Target vs. Mixed Result) พร้อมสัดส่วนตวงและค่าความตรงสี (% MATCH) จะแสดงผลที่นี่ทันที
                </p>
                <button type="button" onclick="calculateSolverFormulas(true)"
                    class="mt-1 px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-extrabold text-xs inline-flex items-center gap-2 shadow-sm transition cursor-pointer group">
                    <i class="fa-solid fa-wand-magic-sparkles group-hover:rotate-12 transition-transform"></i>
                    <span>คำนวณสูตรแนะนำ</span>
                </button>
            </div>
        `;
        updateSidebarSolverPreview();
        return;
    }

    syncSolverRightCalculateButton();

    if (badge) {
        badge.textContent = `${rangeSpec.label} • ${allList.length}/${desiredCount} สูตร`;
    }

    const maxAchievable = state.solver.maxAchievableMatchPct !== null
        ? state.solver.maxAchievableMatchPct
        : (allList[0] ? allList[0].matchPct : 0);

    const bestMixedHex = allList[0] ? allList[0].mixedHex : '#808080';
    const adviceItems = buildMissingColorAdvisoryContent(state.solver.targetHex, bestMixedHex, maxAchievable);

    const stockWarningHtml = state.solver.stockWarningMsg ? `
        <div class="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 px-3.5 py-2.5 text-rose-950 dark:text-rose-200 flex items-start gap-2.5 text-xs">
            <i class="fa-solid fa-triangle-exclamation text-[#E11D48] mt-0.5 shrink-0"></i>
            <div>
                <strong class="text-[#E11D48]">สต็อกรวมไม่พอ:</strong> ${escapeHtml(state.solver.stockWarningMsg)}
            </div>
        </div>
    ` : '';

    const maxCapabilityNoticeHtml = maxAchievable < 99.5 ? `
        <div class="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/70 p-3.5 space-y-2.5 text-amber-950 dark:text-amber-100">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2 text-xs">
                    <i class="fa-solid fa-circle-info text-amber-600 dark:text-amber-400 shrink-0"></i>
                    <span>
                        แม่สีที่มีทำได้สูงสุด <strong class="font-mono text-[#E11D48]">${maxAchievable}%</strong>
                    </span>
                </div>

                <button type="button" onclick="toggleSolverMissingColorAdvice()"
                    class="px-3 py-1 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-[#E11D48] text-white font-bold text-[11px] flex items-center gap-1.5 transition cursor-pointer shrink-0">
                    <i class="fa-solid fa-lightbulb text-amber-300"></i>
                    <span>${state.solver.showMissingColorAdvice ? 'ซ่อนคำแนะนำสีเพิ่ม' : 'แนะนำสีที่ควรใส่เพิ่ม'}</span>
                </button>
            </div>

            ${state.solver.showMissingColorAdvice ? `
                <div class="rounded-xl studio-panel border p-3 space-y-2 text-xs">
                    <div class="font-mono text-[10px] font-bold studio-muted uppercase">
                        โค้ดสีแนะนำให้เติมเพิ่ม (${escapeHtml(fmt)}):
                    </div>
                    <div class="space-y-2">
                        ${adviceItems.map(item => `
                            <div class="rounded-xl studio-subtle border p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <div class="flex items-start gap-2.5 min-w-0">
                                    <span class="w-8 h-8 rounded-lg border border-black/15 shrink-0 mt-0.5 shadow-2xs"
                                        style="background-color: ${item.hex};"
                                        title="${escapeHtml(item.name)}"></span>
                                    <div class="min-w-0">
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <span class="font-mono text-xs font-extrabold text-[#E11D48] break-all">${escapeHtml(item.code)}</span>
                                            <span class="text-[11px] font-bold studio-muted truncate">(${escapeHtml(item.name)})</span>
                                        </div>
                                        <p class="text-[11px] studio-muted leading-relaxed mt-0.5">${escapeHtml(item.reason)}</p>
                                    </div>
                                </div>

                                <div class="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                    <button type="button" onclick="copyToClipboardSafe('${escapeHtml(item.code)}')"
                                        class="px-2.5 py-1.5 rounded-lg studio-panel border hover:border-[#E11D48] hover:text-[#E11D48] font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                                        title="คัดลอกโค้ดสี">
                                        <i class="fa-regular fa-copy text-[#E11D48]"></i>
                                        <span>คัดลอกโค้ด</span>
                                    </button>
                                    <button type="button" onclick="addAdvisoryColorToSolverStep3('${item.hex}')"
                                        class="px-2.5 py-1.5 rounded-lg bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shadow-2xs"
                                        title="นำเข้าแม่สีนี้ลงใน Step 3 ทันที">
                                        <i class="fa-solid fa-plus"></i>
                                        <span>นำเข้า Step 3</span>
                                    </button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        </div>
    ` : '';

    const selectedCand = allList.find(c => c.id === state.solver.selectedCandidateId) || allList[0] || null;
    if (selectedCand) {
        state.solver.selectedCandidateId = selectedCand.id;
    }

    const targetCodeStr = state.solver.targetRawText || formatHexInSelectedSystem(state.solver.targetHex, fmt, state.solver.inputMode);

    const heroComparisonHtml = selectedCand ? `
        <div id="solverSelectedDetailCard" class="space-y-3.5 scroll-mt-20">
            <!-- Selected Rank + Action Toolbar -->
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-1 rounded-lg bg-[#E11D48] text-white font-mono text-xs font-extrabold">
                        สูตรแนะนำ #${selectedCand.rank}
                    </span>
                    <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-extrabold">
                        ${selectedCand.matchPct}% MATCH
                    </span>
                    <span class="font-mono text-[11px] studio-muted num-tabular">
                        ปริมาณรวม ${totalVol} ${escapeHtml(unitLabel)}
                    </span>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" onclick="openSaveRecipeModal('solver', ${selectedCand.id})"
                        class="px-2.5 py-1.5 rounded-xl studio-subtle border hover:border-[#E11D48] hover:text-[#E11D48] font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                        title="บันทึกสูตรนี้เก็บไว้">
                        <i class="fa-regular fa-bookmark text-[#E11D48]"></i>
                        <span>บันทึกสูตร</span>
                    </button>

                    <button type="button"
                        onclick="openComparisonExpandModal('${state.solver.targetHex}', '${escapeHtml(targetCodeStr)}', '${selectedCand.mixedHex}', ${selectedCand.matchPct}, ${selectedCand.rank})"
                        class="px-2.5 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-[#E11D48] text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                        title="ขยายเปรียบเทียบเต็มจอ">
                        <i class="fa-solid fa-up-right-and-down-left-from-center text-[10px]"></i>
                        <span>Expand</span>
                    </button>

                    <button type="button" onclick="sendSolverCandidateToTab1(${selectedCand.id})"
                        class="px-2.5 py-1.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                        title="โหลดสูตรนี้ไปปรับต่อใน Color Mixer">
                        <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                        <span>ไป Color Mixer</span>
                    </button>

                    <button type="button" onclick="downloadSolverRecipeTxt(${selectedCand.id})"
                        class="px-2.5 py-1.5 rounded-xl studio-subtle border hover:border-[#E11D48] hover:text-[#E11D48] font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                        title="Export .TXT">
                        <i class="fa-regular fa-file-lines text-[#E11D48]"></i>
                        <span>.TXT</span>
                    </button>

                    <button type="button" onclick="openSolverPrintPreviewModal(${selectedCand.id})"
                        class="px-2.5 py-1.5 rounded-xl studio-subtle border hover:border-[#E11D48] hover:text-[#E11D48] font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                        title="Print Preview">
                        <i class="fa-solid fa-print text-[#E11D48]"></i>
                        <span>Print</span>
                    </button>
                </div>
            </div>

            <!-- Side-by-Side Swatch Stage (Target vs. Mixed Result) -->
            <div onclick="openComparisonExpandModal('${state.solver.targetHex}', '${escapeHtml(targetCodeStr)}', '${selectedCand.mixedHex}', ${selectedCand.matchPct}, ${selectedCand.rank})"
                class="rounded-2xl border border-[var(--border-color)] overflow-hidden grid grid-cols-1 sm:grid-cols-2 cursor-pointer transition hover:shadow-md">
                <div class="p-3.5 sm:p-4 flex items-center gap-3.5 studio-subtle">
                    <div class="w-14 h-14 rounded-xl shrink-0 border border-black/10 shadow-2xs" style="background-color: ${state.solver.targetHex};"></div>
                    <div class="min-w-0">
                        <div class="font-mono text-[10px] font-bold studio-muted uppercase">TARGET COLOR</div>
                        <div class="font-extrabold text-xs mt-0.5 truncate">${escapeHtml(resolveColorNameByHex(state.solver.targetHex))}</div>
                        <div class="font-mono text-xs font-extrabold break-all mt-0.5">${escapeHtml(targetCodeStr)}</div>
                    </div>
                </div>

                <div class="p-3.5 sm:p-4 flex items-center gap-3.5 studio-subtle border-t sm:border-t-0 sm:border-l border-[var(--border-color)]">
                    <div class="w-14 h-14 rounded-xl shrink-0 border border-black/10 shadow-2xs" style="background-color: ${selectedCand.mixedHex};"></div>
                    <div class="min-w-0">
                        <div class="font-mono text-[10px] font-bold text-[#E11D48] uppercase">
                            MIXED RESULT (#${selectedCand.rank})
                        </div>
                        <div class="font-extrabold text-xs mt-0.5 truncate">${escapeHtml(resolveColorNameByHex(selectedCand.mixedHex))}</div>
                        <div class="font-mono text-xs font-extrabold text-[#E11D48] break-all mt-0.5">
                            ${escapeHtml(formatHexInSelectedSystem(selectedCand.mixedHex, fmt, state.solver.inputMode))}
                        </div>
                    </div>
                </div>
            </div>

            <!-- Segmented Pigment Ratio Bar + Ingredient Pills -->
            <div class="space-y-2.5">
                <div class="w-full h-3 rounded-full overflow-hidden flex border border-[var(--border-color)] studio-subtle shadow-inner">
                    ${selectedCand.primaries.map(p => `<div style="width: ${p.sharePct}%; background-color: ${p.hex};" class="h-full transition-all duration-300" title="${escapeHtml(p.label)} (${p.sharePct}%)"></div>`).join('')}
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    ${selectedCand.primaries.map((p, idx) => `
                        <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl studio-subtle border text-xs">
                            <span class="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0" style="background-color: ${p.hex};"></span>
                            <span class="font-bold truncate max-w-[130px]">#${idx + 1} ${escapeHtml(p.label.split('(')[0].trim())}</span>
                            <span class="font-mono font-extrabold text-[#E11D48] num-tabular">${p.amount} ${escapeHtml(unitLabel)}</span>
                            <span class="font-mono text-[10px] studio-muted num-tabular">(${p.sharePct}%)</span>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    ` : '';

    const rowsHtml = allList.map(cand => {
        const isSelected = selectedCand && cand.id === selectedCand.id;
        const ratioSummary = cand.primaries.map(p => `${p.amount}`).join(' + ');
        const ratioBarHtml = cand.primaries.map(p =>
            `<div style="width: ${p.sharePct}%; background-color: ${p.hex};" class="h-full" title="${escapeHtml(p.label)} (${p.sharePct}%)"></div>`
        ).join('');

        return `
            <div onclick="selectSolverCandidate(${cand.id})"
                class="px-3.5 py-2.5 rounded-2xl border transition cursor-pointer space-y-2 ${isSelected
                ? 'border-[#E11D48] bg-[#E11D48]/8 shadow-2xs'
                : 'border-[var(--border-color)] studio-subtle/60 hover:border-[#E11D48]/60'
            }">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="px-2 py-0.5 rounded-md font-mono text-[11px] font-extrabold shrink-0 ${isSelected ? 'bg-[#E11D48] text-white' : 'studio-panel border'
            }">
                            #${cand.rank}
                        </span>

                        <div class="flex items-center -space-x-1.5 shrink-0">
                            ${cand.primaries.map(p => `
                                <span class="w-5 h-5 rounded-full border border-[var(--bg-panel)] shadow-2xs inline-block"
                                    style="background-color: ${p.hex};"
                                    title="${escapeHtml(p.label)}"></span>
                            `).join('')}
                        </div>

                        <div class="min-w-0">
                            <div class="text-xs font-extrabold truncate">
                                ${cand.primaries.map(p => escapeHtml(p.label.split('(')[0].trim())).join(' • ')}
                            </div>
                            <div class="font-mono text-[10px] studio-muted truncate num-tabular">
                                ${escapeHtml(ratioSummary)} ${escapeHtml(unitLabel)} • ${escapeHtml(cand.tag)}
                            </div>
                        </div>
                    </div>

                    <span class="px-2.5 py-0.5 rounded-lg font-mono text-[11px] font-extrabold num-tabular shrink-0 ${cand.matchPct >= 99
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                : cand.matchPct >= 90
                    ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
            }">
                        ${cand.matchPct}% MATCH
                    </span>
                </div>

                <div class="w-full h-1.5 rounded-full overflow-hidden flex border border-[var(--border-color)] studio-panel">
                    ${ratioBarHtml}
                </div>
            </div>
        `;
    }).join('');

    mount.innerHTML = `
        ${stockWarningHtml}
        ${maxCapabilityNoticeHtml}
        ${heroComparisonHtml}

        <div class="pt-3 border-t border-[var(--border-color)] space-y-2">
            <div class="flex items-center justify-between font-mono text-[10px] font-bold studio-muted uppercase">
                <span>รายการสูตรแนะนำทั้งหมด (${allList.length} สูตร)</span>
                <span>คลิกเพื่อสลับดูผลลัพธ์</span>
            </div>
            <div id="solverCandidateListScrollBox" class="max-h-[190px] overflow-y-auto pr-1 space-y-2">
                ${rowsHtml}
            </div>
        </div>
    `;

    if (preserveScroll) {
        const newListEl = document.getElementById('solverCandidateListScrollBox');
        if (newListEl) newListEl.scrollTop = savedListScrollTop;
        window.scrollTo(savedWindowX, savedWindowY);
    }

    updateSidebarSolverPreview(selectedCand);
}

function sendSolverCandidateToTab1(candId) {
    const cand = (state.solver.candidates || []).find(c => c.id === candId);
    if (!cand) return;

    const fmt = state.activeFormat;

    state.slots = cand.primaries.slice(0, MAX_SLOTS).map(p => {
        const scaleMode = p.inputMode || 'percent';
        const rawStr = p.rawInputText || formatHexInSelectedSystem(p.hex, fmt, scaleMode);
        return {
            uid: nextSlotUid++,
            hex: p.hex,
            label: p.label,
            amount: p.amount,
            inputMode: scaleMode,
            rawInputText: rawStr,
            rawInputFormat: fmt,
            draftChannels: {},
            errorMsg: ''
        };
    });

    while (state.slots.length < 3) {
        state.slots.push(createEmptySlot(nextSlotUid++));
    }

    switchWorkspaceMode('mixer');
    syncAll();
    showToast(`โหลดสูตรที่ #${cand.rank} (${cand.primaries.length} แม่สี) ไปยัง Color Mixer แล้ว`);
}

function renderSolverPanel() {
    renderSolverTargetCard();
    renderSolverPrimaryCardsGrid();
    renderSolverResultsMount(false);
}

