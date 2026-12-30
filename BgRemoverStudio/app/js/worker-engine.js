/* ==========================================================================
   BGREMOVERSTUDIO -- 2X SUPERSAMPLED ALPHA MATTING WEB WORKER ENGINE
   ========================================================================== */
(function (global) {
    'use strict';

    const workerCode = `
        function clamp(val, min, max) {
            return val < min ? min : (val > max ? max : val);
        }

        // เกลี่ยขอบเส้นเฉียงและเส้นโค้งอย่างนุ่มนวลโดยไม่กินเนื้อตัวอักษร
        function smoothEdgeAlpha(alphaArr, w, h) {
            const out = new Uint8ClampedArray(alphaArr);
            for (let y = 1; y < h - 1; y++) {
                const row = y * w;
                for (let x = 1; x < w - 1; x++) {
                    const p = row + x;
                    const c = alphaArr[p];
                    const n = alphaArr[p - w], s = alphaArr[p + w];
                    const we = alphaArr[p - 1], ea = alphaArr[p + 1];
                    // ข้ามจุดที่ทึบสนิทหรือโปร่งใสสนิททั้งหมดเพื่อความเร็วและความคม
                    if (c === 255 && n === 255 && s === 255 && we === 255 && ea === 255) continue;
                    if (c === 0 && n === 0 && s === 0 && we === 0 && ea === 0) continue;

                    const nw = alphaArr[p - w - 1], ne = alphaArr[p - w + 1];
                    const sw = alphaArr[p + w - 1], se = alphaArr[p + w + 1];
                    const avg = (4 * c + 2 * (n + s + we + ea) + (nw + ne + sw + se)) / 16;
                    out[p] = clamp(Math.round(avg), 0, 255);
                }
            }
            return out;
        }

        self.onmessage = function (e) {
            const msg = e.data;
            if (msg.type !== 'SUPERSAMPLE_EXTRACT') return;

            const {
                jobId, w, h, ssW, ssH, use2xSupersample,
                origData, ssOrigData, baseAlpha, boundaryMask,
                globalMode, unmixRange, bgRgb
            } = msg;

            const len = w * h;
            const ssLen = ssW * ssH;

            let ssBaseAlpha = baseAlpha;
            let ssBoundary = boundaryMask;

            if (use2xSupersample) {
                ssBaseAlpha = new Uint8ClampedArray(ssLen);
                ssBoundary = new Uint8Array(ssLen);
                for (let sy = 0; sy < ssH; sy++) {
                    const fy = (sy + 0.5) * 0.5 - 0.5;
                    const y0 = clamp(Math.floor(fy), 0, h - 1);
                    const y1 = clamp(y0 + 1, 0, h - 1);
                    const wy = clamp(fy - y0, 0, 1);
                    const row0 = y0 * w, row1 = y1 * w, sRow = sy * ssW;

                    for (let sx = 0; sx < ssW; sx++) {
                        const fx = (sx + 0.5) * 0.5 - 0.5;
                        const x0 = clamp(Math.floor(fx), 0, w - 1);
                        const x1 = clamp(x0 + 1, 0, w - 1);
                        const wx = clamp(fx - x0, 0, 1);

                        const interpA = (baseAlpha[row0 + x0] * (1 - wx) + baseAlpha[row0 + x1] * wx) * (1 - wy)
                                      + (baseAlpha[row1 + x0] * (1 - wx) + baseAlpha[row1 + x1] * wx) * wy;
                        ssBaseAlpha[sRow + sx] = Math.round(interpA);

                        if (boundaryMask && (boundaryMask[row0 + x0] || boundaryMask[row0 + x1] || boundaryMask[row1 + x0] || boundaryMask[row1 + x1])) {
                            ssBoundary[sRow + sx] = 1;
                        }
                    }
                }
            }

            const bgR = globalMode ? 255 : bgRgb[0];
            const bgG = globalMode ? 255 : bgRgb[1];
            const bgB = globalMode ? 255 : bgRgb[2];
            const denomR = Math.max(bgR, 255 - bgR, 1);
            const denomG = Math.max(bgG, 255 - bgG, 1);
            const denomB = Math.max(bgB, 255 - bgB, 1);

            // รักษาความทึบของสีสว่าง/พาสเทล 100% ไม่โปร่งแสงทะลุพื้นหลัง
            const cutThreshold = clamp(0.05 + (unmixRange / 100) * 0.18, 0.04, 0.25);
            const fullOpaqueThreshold = clamp(0.28 + (unmixRange / 100) * 0.24, 0.25, 0.55);

            let ssOutAlpha = new Uint8ClampedArray(ssLen);
            const ssRgb = new Uint8ClampedArray(ssLen * 3);
            const ssSolid = new Uint8Array(ssLen);

            // ขั้นที่ 1: คำนวณความโปร่งใส (Alpha) โดยเก็บสี RGB ต้นฉบับไว้ 100%
            for (let p = 0, i = 0, j = 0; p < ssLen; p++, i += 4, j += 3) {
                const srcA = ssBaseAlpha[p];
                const r = ssOrigData[i], g = ssOrigData[i + 1], b = ssOrigData[i + 2];
                ssRgb[j] = r;
                ssRgb[j + 1] = g;
                ssRgb[j + 2] = b;

                if (srcA === 0) {
                    ssOutAlpha[p] = 0;
                    continue;
                }

                const shouldProcess = globalMode || (ssBoundary && ssBoundary[p] === 1);
                if (!shouldProcess) {
                    ssOutAlpha[p] = srcA;
                    if (srcA === 255) ssSolid[p] = 1;
                    continue;
                }

                const diff = Math.max(
                    Math.abs(r - bgR) / denomR,
                    Math.abs(g - bgG) / denomG,
                    Math.abs(b - bgB) / denomB
                );

                if (diff <= cutThreshold) {
                    ssOutAlpha[p] = 0;
                } else if (diff >= fullOpaqueThreshold) {
                    ssOutAlpha[p] = srcA;
                    if (srcA === 255) ssSolid[p] = 1;
                } else {
                    const t = (diff - cutThreshold) / Math.max(0.05, fullOpaqueThreshold - cutThreshold);
                    const smoothT = t * t * (3 - 2 * t);
                    ssOutAlpha[p] = Math.round((srcA / 255) * smoothT * 255);
                }
            }

            // ขั้นที่ 2: เกลี่ยขอบ Anti-alias 2 รอบบนพื้นที่ 2x ให้เส้นเฉียงเรียบเนียน
            ssOutAlpha = smoothEdgeAlpha(ssOutAlpha, ssW, ssH);
            if (use2xSupersample) {
                ssOutAlpha = smoothEdgeAlpha(ssOutAlpha, ssW, ssH);
            }

            // หดขอบ ssSolid เข้ามา 1-2 ชั้น (เฉพาะพิกเซล 2x) เพื่อไม่ให้พิกเซลขอบนอกที่อมสีพื้นถูกนับเป็นสีแท้
            const erodeIter = use2xSupersample ? 2 : 1;
            let coreSolid = new Uint8Array(ssLen);
            for (let p = 0; p < ssLen; p++) {
                if (ssOutAlpha[p] === 255) coreSolid[p] = 1;
            }
            for (let step = 0; step < erodeIter; step++) {
                const nextCore = new Uint8Array(coreSolid);
                for (let y = 1; y < ssH - 1; y++) {
                    const row = y * ssW;
                    for (let x = 1; x < ssW - 1; x++) {
                        const p = row + x;
                        if (!coreSolid[p]) continue;
                        if (!coreSolid[p - 1] || !coreSolid[p + 1] || !coreSolid[p - ssW] || !coreSolid[p + ssW]) {
                            nextCore[p] = 0;
                        }
                    }
                }
                coreSolid = nextCore;
            }
            let anyCore = false;
            for (let p = 0; p < ssLen; p++) { if (coreSolid[p]) { anyCore = true; break; } }
            ssSolid.set(anyCore ? coreSolid : ssOutAlpha.map(a => a === 255 ? 1 : 0));

            // ขั้นที่ 3: Color Decontamination (ดึงสีจากแกนกลางที่ทึบ 255 มาป้ายทับเฉพาะขอบกึ่งโปร่งใส)
            const passes = use2xSupersample ? 8 : 4;
            for (let pass = 0; pass < passes; pass++) {
                const nextRgb = new Uint8ClampedArray(ssRgb);
                const nextSolid = new Uint8Array(ssSolid);

                for (let y = 1; y < ssH - 1; y++) {
                    const row = y * ssW;
                    for (let x = 1; x < ssW - 1; x++) {
                        const p = row + x;
                        if (ssSolid[p] || ssOutAlpha[p] === 0) continue;

                        let sumR = 0, sumG = 0, sumB = 0, wSum = 0;
                        for (let dy = -1; dy <= 1; dy++) {
                            const nRow = (y + dy) * ssW;
                            for (let dx = -1; dx <= 1; dx++) {
                                if (dx === 0 && dy === 0) continue;
                                const np = nRow + (x + dx);
                                if (ssSolid[np]) {
                                    const wgt = (dx === 0 || dy === 0) ? 2 : 1;
                                    const nj = np * 3;
                                    sumR += ssRgb[nj] * wgt;
                                    sumG += ssRgb[nj + 1] * wgt;
                                    sumB += ssRgb[nj + 2] * wgt;
                                    wSum += wgt;
                                }
                            }
                        }
                        if (wSum > 0) {
                            const j = p * 3;
                            nextRgb[j] = Math.round(sumR / wSum);
                            nextRgb[j + 1] = Math.round(sumG / wSum);
                            nextRgb[j + 2] = Math.round(sumB / wSum);
                            nextSolid[p] = 1;
                        }
                    }
                }
                ssRgb.set(nextRgb);
                ssSolid.set(nextSolid);
                self.postMessage({ type: 'PROGRESS', jobId: jobId, pct: 86 + pass * 1 });
            }

            // ขั้นที่ 4: ย่อกลับจาก 2x ลงเป็นขนาดจริงด้วยการถ่วงน้ำหนักกำลังสอง (a^2)
            const outAlpha = new Uint8ClampedArray(len);
            const pData = new Uint8ClampedArray(len * 4);

            if (use2xSupersample) {
                for (let y = 0; y < h; y++) {
                    const sRow0 = (y * 2) * ssW;
                    const sRow1 = (y * 2 + 1) * ssW;
                    const dRow = y * w;
                    for (let x = 0; x < w; x++) {
                        const sx0 = x * 2, sx1 = sx0 + 1;
                        const p00 = sRow0 + sx0, p10 = sRow0 + sx1;
                        const p01 = sRow1 + sx0, p11 = sRow1 + sx1;
                        const a00 = ssOutAlpha[p00], a10 = ssOutAlpha[p10];
                        const a01 = ssOutAlpha[p01], a11 = ssOutAlpha[p11];
                        const avgA = Math.round((a00 + a10 + a01 + a11) * 0.25);

                        const dp = dRow + x;
                        const di = dp * 4;
                        outAlpha[dp] = avgA < 8 ? 0 : avgA;

                        const w00 = a00 * a00, w10 = a10 * a10, w01 = a01 * a01, w11 = a11 * a11;
                        const sumW = w00 + w10 + w01 + w11;
                        if (sumW > 0) {
                            pData[di] = Math.round((ssRgb[p00 * 3] * w00 + ssRgb[p10 * 3] * w10 + ssRgb[p01 * 3] * w01 + ssRgb[p11 * 3] * w11) / sumW);
                            pData[di + 1] = Math.round((ssRgb[p00 * 3 + 1] * w00 + ssRgb[p10 * 3 + 1] * w10 + ssRgb[p01 * 3 + 1] * w01 + ssRgb[p11 * 3 + 1] * w11) / sumW);
                            pData[di + 2] = Math.round((ssRgb[p00 * 3 + 2] * w00 + ssRgb[p10 * 3 + 2] * w10 + ssRgb[p01 * 3 + 2] * w01 + ssRgb[p11 * 3 + 2] * w11) / sumW);
                        } else {
                            pData[di] = origData[di];
                            pData[di + 1] = origData[di + 1];
                            pData[di + 2] = origData[di + 2];
                        }
                        pData[di + 3] = 255;
                    }
                }
            } else {
                outAlpha.set(ssOutAlpha);
                for (let p = 0, i = 0, j = 0; p < len; p++, i += 4, j += 3) {
                    pData[i] = ssRgb[j];
                    pData[i + 1] = ssRgb[j + 1];
                    pData[i + 2] = ssRgb[j + 2];
                    pData[i + 3] = 255;
                }
            }

            self.postMessage(
                { type: 'DONE', jobId: jobId, outAlpha: outAlpha, pData: pData },
                [outAlpha.buffer, pData.buffer]
            );
        };
    `;

    let mattingWorker = null;
    let workerJobCounter = 0;
    const pendingWorkerJobs = new Map();

    try {
        if (global.CleverCore && global.CleverCore.utils && global.CleverCore.utils.createInlineWorker) {
            mattingWorker = global.CleverCore.utils.createInlineWorker(workerCode);
        } else {
            const wBlob = new Blob([workerCode], { type: 'application/javascript' });
            mattingWorker = new Worker(URL.createObjectURL(wBlob));
        }
        mattingWorker.onmessage = function (e) {
            const msg = e.data;
            const job = pendingWorkerJobs.get(msg.jobId);
            if (!job) return;
            if (msg.type === 'PROGRESS' && job.onProgress) job.onProgress(msg.pct);
            else if (msg.type === 'DONE') {
                pendingWorkerJobs.delete(msg.jobId);
                job.resolve(msg);
            }
        };
    } catch (err) {
        console.warn('Web Worker initialization fallback:', err);
    }

    global.BgRemoverWorker = {
        isAvailable: function () { return Boolean(mattingWorker); },
        runJob: function (payload, transfers, onProgress) {
            const jobId = ++workerJobCounter;
            payload.jobId = jobId;
            return new Promise(function (resolve) {
                pendingWorkerJobs.set(jobId, { resolve: resolve, onProgress: onProgress });
                mattingWorker.postMessage(payload, transfers);
            });
        }
    };
})(window);
