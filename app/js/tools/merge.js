/* ==========================================================================
   APP/JS/TOOLS/MERGE.JS — Unified Live Merge & Page Organizer Module
   Operates DIRECTLY on state.document.pages & state.document.sources!
   Every file added, page reordered, rotated, duplicated, deleted, or blank
   page inserted immediately carries over into Split, Crop, Edit & Compress!
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.tools = NS.tools || {};

    const local = {
        observer: null,
        hiddenInput: null,
        dragFromIdx: -1,
        dragGroupKey: null
    };

    function ensureHiddenFileInput(ctx) {
        if (local.hiddenInput) return local.hiddenInput;
        const input = document.createElement("input");
        input.type = "file";
        input.multiple = true;
        input.accept = "application/pdf,.pdf,image/png,image/jpeg,image/webp";
        input.className = "sr-only";
        input.addEventListener("change", async (e) => {
            const files = Array.from(e.target.files || []);
            input.value = "";
            if (files.length) {
                await ctx.appendFilesToDocument(files, "เพิ่มไฟล์เข้าเอกสาร");
            }
        });
        document.body.appendChild(input);
        local.hiddenInput = input;
        return input;
    }

    /* ----------------------------------------------------------------------
       LIVE PAGE MUTATIONS (DIRECTLY ON SHARED state.document.pages)
       ---------------------------------------------------------------------- */
    function movePage(idx, delta, ctx) {
        ctx.store.mutatePages((pages) => {
            const target = idx + delta;
            if (idx < 0 || idx >= pages.length || target < 0 || target >= pages.length) return null;
            const [item] = pages.splice(idx, 1);
            pages.splice(target, 0, item);
            return pages;
        }, "สลับตำแหน่งหน้า");
    }

    function reorderPage(fromIdx, toIdx, ctx) {
        if (fromIdx === toIdx) return;
        ctx.store.mutatePages((pages) => {
            if (fromIdx < 0 || toIdx < 0 || fromIdx >= pages.length || toIdx >= pages.length) return null;
            const [item] = pages.splice(fromIdx, 1);
            pages.splice(toIdx, 0, item);
            return pages;
        }, "ลากจัดลำดับหน้า");
    }

    function rotatePage(idx, deltaDeg, ctx) {
        ctx.store.mutatePages((pages) => {
            const pg = pages[idx];
            if (!pg) return null;
            pg.rotation = ctx.pdf.normalizeAngle((pg.rotation || 0) + deltaDeg);
            return pages;
        }, `หมุนหน้า ${idx + 1}`);
    }

    function duplicatePage(idx, ctx) {
        ctx.store.mutatePages((pages) => {
            const pg = pages[idx];
            if (!pg) return null;
            pages.splice(idx + 1, 0, {
                ...pg,
                uid: ctx.store.nextPageUid()
            });
            return pages;
        }, `ทำซ้ำหน้า ${idx + 1}`);
    }

    function deletePage(idx, ctx) {
        ctx.store.mutatePages((pages) => {
            if (idx < 0 || idx >= pages.length) return null;
            pages.splice(idx, 1);
            return pages;
        }, `ลบหน้า ${idx + 1}`);
    }

    function sortPagesByFilename(dir, ctx) {
        ctx.store.mutatePages((pages, sources) => {
            if (pages.length < 2) return null;
            pages.sort((a, b) => {
                const nameA = a.sourceId && sources[a.sourceId] ? sources[a.sourceId].name : "zzz_blank";
                const nameB = b.sourceId && sources[b.sourceId] ? sources[b.sourceId].name : "zzz_blank";
                const cmp = nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: "base" });
                if (cmp !== 0) return dir === "asc" ? cmp : -cmp;
                return (a.sourcePageIndex || 0) - (b.sourcePageIndex || 0);
            });
            return pages;
        }, dir === "asc" ? "เรียงชื่อไฟล์ A→Z" : "เรียงชื่อไฟล์ Z→A");
        ctx.showToast(dir === "asc" ? "เรียงตามชื่อไฟล์ A → Z แล้ว" : "เรียงตามชื่อไฟล์ Z → A แล้ว", "info", 1800);
    }

    function reverseAllPages(ctx) {
        ctx.store.mutatePages((pages) => {
            if (pages.length < 2) return null;
            return pages.reverse();
        }, "กลับลำดับหน้าทั้งหมด");
        ctx.showToast("กลับลำดับหน้าทั้งหมดแล้ว", "info", 1800);
    }

    /* ----------------------------------------------------------------------
       FILE LIST MODE HELPERS
       ---------------------------------------------------------------------- */
    function buildFileGroups(pages, sources) {
        const groups = [];
        let blankSeq = 0;

        pages.forEach((pg, idx) => {
            if (pg.kind === "blank") {
                blankSeq++;
                groups.push({
                    key: "blank_" + blankSeq + "_" + pg.uid,
                    kind: "blank",
                    sourceId: null,
                    name: "หน้าเปล่า A4 (Blank Page)",
                    color: "#94A3B8",
                    indices: [idx],
                    pages: [pg]
                });
                return;
            }

            const last = groups[groups.length - 1];
            if (last && last.sourceId === pg.sourceId) {
                last.indices.push(idx);
                last.pages.push(pg);
            } else {
                const src = sources[pg.sourceId];
                groups.push({
                    key: pg.sourceId + "_" + idx,
                    kind: pg.kind,
                    sourceId: pg.sourceId,
                    name: src ? src.name : "Unknown",
                    color: src ? src.color : "#6366F1",
                    indices: [idx],
                    pages: [pg]
                });
            }
        });
        return groups;
    }

    function moveFileGroup(groupIdx, delta, ctx) {
        ctx.store.mutatePages((pages, sources) => {
            const groups = buildFileGroups(pages, sources);
            const target = groupIdx + delta;
            if (groupIdx < 0 || groupIdx >= groups.length || target < 0 || target >= groups.length) return null;
            const [moved] = groups.splice(groupIdx, 1);
            groups.splice(target, 0, moved);
            return groups.flatMap((g) => g.pages);
        }, "ย้ายลำดับกลุ่มไฟล์");
    }

    function reorderFileGroup(fromKey, toKey, ctx) {
        if (!fromKey || !toKey || fromKey === toKey) return;
        ctx.store.mutatePages((pages, sources) => {
            const groups = buildFileGroups(pages, sources);
            const fromIdx = groups.findIndex((g) => g.key === fromKey);
            const toIdx = groups.findIndex((g) => g.key === toKey);
            if (fromIdx === -1 || toIdx === -1) return null;
            const [moved] = groups.splice(fromIdx, 1);
            groups.splice(toIdx, 0, moved);
            return groups.flatMap((g) => g.pages);
        }, "ลากสลับกลุ่มไฟล์");
    }

    function rotateFileGroup(groupIdx, ctx) {
        ctx.store.mutatePages((pages, sources) => {
            const groups = buildFileGroups(pages, sources);
            const g = groups[groupIdx];
            if (!g) return null;
            g.pages.forEach((pg) => {
                pg.rotation = ctx.pdf.normalizeAngle((pg.rotation || 0) + 90);
            });
            return groups.flatMap((grp) => grp.pages);
        }, "หมุนทั้งไฟล์ +90°");
    }

    function removeFileGroup(groupIdx, ctx) {
        ctx.store.mutatePages((pages, sources) => {
            const groups = buildFileGroups(pages, sources);
            const g = groups[groupIdx];
            if (!g) return null;
            const uidSet = new Set(g.pages.map((p) => p.uid));
            return pages.filter((p) => !uidSet.has(p.uid));
        }, "ลบไฟล์ออกจากเอกสาร");
    }

    function applyFileGroupRange(groupIdx, rangeStr, ctx) {
        const doc = ctx.store.get().document;
        const groups = buildFileGroups(doc.pages, doc.sources);
        const g = groups[groupIdx];
        if (!g || g.kind !== "pdf" || !g.sourceId) return;
        const src = doc.sources[g.sourceId];
        if (!src) return;

        const wanted = ctx.pdf.parsePageRange(rangeStr, src.pageCount);
        if (!wanted.length) {
            ctx.showToast(`ช่วงหน้าไม่ถูกต้อง (รองรับ 1-${src.pageCount} เช่น 1-3, 5)`, "warning");
            ctx.store.notifyToolStage();
            return;
        }

        ctx.store.mutatePages((pages, sources) => {
            const curGroups = buildFileGroups(pages, sources);
            const curG = curGroups[groupIdx];
            if (!curG) return null;

            const rotByPage = {};
            curG.pages.forEach((p) => { rotByPage[p.sourcePageIndex] = p.rotation || 0; });

            curGroups[groupIdx].pages = wanted.map((pNum) => {
                const sz = (src.pageSizes && src.pageSizes[pNum - 1]) || { width: ctx.pdf.A4_W, height: ctx.pdf.A4_H };
                return {
                    uid: ctx.store.nextPageUid(),
                    kind: "pdf",
                    sourceId: src.id,
                    sourcePageIndex: pNum,
                    width: sz.width,
                    height: sz.height,
                    rotation: rotByPage[pNum] || 0,
                    crop: null,
                    annotations: [],
                    inkStrokes: []
                };
            });

            return curGroups.flatMap((grp) => grp.pages);
        }, `กรองช่วงหน้า ${src.name}`);

        ctx.showToast(`กรองหน้า ${src.name} เหลือ ${wanted.length} หน้าแล้ว`, "success", 2000);
    }

    /* ----------------------------------------------------------------------
       MERGE PREVIEW & EXPORT (USES SHARED SYNTHESIZER)
       ---------------------------------------------------------------------- */
    async function runMergeExport(ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) {
            ctx.showToast("กรุณาเพิ่มไฟล์ PDF หรือหน้าเปล่าอย่างน้อย 1 หน้าก่อน", "warning");
            return;
        }

        const opt = state.toolOptions.merge;
        const outName = ctx.pdf.sanitizeFilename(opt.outputName, "Merged_Document").replace(/\.pdf$/i, "") + ".pdf";

        ctx.store.setLoading(true, `กำลังประกอบไฟล์เอกสาร ${doc.pages.length} หน้า...`);
        try {
            const bytes = await ctx.pdf.synthesizePdfFromPages(doc.pages, doc.sources, {
                normalizeA4: opt.normalizeA4,
                addPageNumbers: opt.addPageNumbers,
                pageNumberPos: opt.pageNumberPos
            });
            ctx.store.setLoading(false);

            await ctx.openResultModal({
                badge: "MERGE PDF RESULT",
                title: "รวมไฟล์ PDF สำเร็จ — ตรวจสอบก่อนดาวน์โหลด",
                subtitle: `${outName} · ${doc.pages.length} หน้า · ${ctx.pdf.formatFileSize(bytes.byteLength)}`,
                primaryLabel: "ดาวน์โหลดไฟล์รวม (.PDF)",
                files: [{
                    name: outName,
                    bytes,
                    pageCount: doc.pages.length,
                    rangeLabel: `รวม ${doc.pages.length} หน้า`
                }],
                onDownloadAll: async (files) => {
                    const f = files[0];
                    if (!f) return;
                    ctx.pdf.downloadBytes(f.bytes, f.name, "application/pdf");
                    ctx.showToast(`ดาวน์โหลด ${f.name} เรียบร้อย`, "success");
                },
                onApplyToWorkspace: async (file) => {
                    await ctx.loadPdfFromBytes(file.bytes, file.name);
                    ctx.showToast("อัปเดตเอกสารกลางเป็นไฟล์ที่รวมเสร็จสมบูรณ์แล้ว", "success");
                }
            });
        } catch (err) {
            ctx.store.setLoading(false);
            console.error("[Merge] Export failed:", err);
            ctx.showToast("รวมไฟล์ไม่สำเร็จ: " + (err.message || err), "error", 4500);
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

    function renderGridStage(state, ctx) {
        const doc = state.document;
        const opt = state.toolOptions.merge;
        const esc = ctx.pdf.escapeHtml;
        const total = doc.pages.length;

        const gridHtml = doc.pages.map((pg, idx) => {
            const src = pg.sourceId ? doc.sources[pg.sourceId] : null;
            const label = pg.kind === "blank" ? "Blank A4" : (src ? src.name : "File");
            const dotColor = pg.kind === "blank" ? "#94A3B8" : (src ? src.color : "#6366F1");
            const rot = pg.rotation || 0;
            const pageNumHtml = opt.addPageNumbers
                ? `<span class="live-pagenum-badge pos-${opt.pageNumberPos}">${idx + 1} / ${total}</span>`
                : "";

            return `
                <article class="studio-page-card" draggable="true" data-merge-idx="${idx}" data-scroll-page="${idx + 1}">
                    <div class="card-head">
                        <span class="card-source-pill truncate" title="${esc(label)}">
                            <span class="source-dot" style="background:${dotColor}"></span>
                            <span class="truncate">${esc(label)}</span>
                        </span>
                        <span class="mono" style="font-weight:700;flex-shrink:0">#${idx + 1}</span>
                    </div>

                    <div class="card-preview-box">
                        ${rot ? `<span class="rot-badge">${rot}°</span>` : ""}
                        ${pageNumHtml}
                        <div class="card-canvas-wrap">
                            ${pg.kind === "blank"
                                ? `<div class="card-blank-placeholder"><i class="fa-regular fa-file" style="font-size:22px"></i><span>A4 BLANK</span></div>`
                                : `<canvas data-merge-canvas="${idx}"></canvas>`
                            }
                        </div>
                    </div>

                    <div class="card-foot">
                        <div class="card-foot-meta">
                            <span class="mono" style="font-size:10.5px;color:var(--text-secondary)">
                                ${pg.kind === "pdf" ? `ต้นฉบับหน้า ${pg.sourcePageIndex}` : pg.kind === "image" ? "รูปภาพ (IMG)" : "หน้าเปล่า A4"}
                            </span>
                            <span class="mono" style="font-size:10px;color:var(--text-muted)">${ctx.pdf.ptToMm(ctx.pdf.getEffectivePageSize(pg).width)}×${ctx.pdf.ptToMm(ctx.pdf.getEffectivePageSize(pg).height)}</span>
                        </div>
                        <div class="card-actions-bar">
                            <button type="button" class="card-mini-btn" data-expand-page="${idx + 1}" title="ขยายดูเต็มจอ"><i class="fa-solid fa-expand"></i></button>
                            <button type="button" class="card-mini-btn" data-m-act="left" data-idx="${idx}" title="ย้ายไปซ้าย" ${idx === 0 ? "disabled" : ""}><i class="fa-solid fa-chevron-left"></i></button>
                            <button type="button" class="card-mini-btn" data-m-act="right" data-idx="${idx}" title="ย้ายไปขวา" ${idx === total - 1 ? "disabled" : ""}><i class="fa-solid fa-chevron-right"></i></button>
                            <button type="button" class="card-mini-btn" data-m-act="rotR" data-idx="${idx}" title="หมุนขวา +90°"><i class="fa-solid fa-rotate-right"></i></button>
                            <button type="button" class="card-mini-btn" data-m-act="dup" data-idx="${idx}" title="ทำซ้ำหน้านี้"><i class="fa-regular fa-copy"></i></button>
                            <button type="button" class="card-mini-btn is-danger" data-m-act="del" data-idx="${idx}" title="ลบหน้านี้"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </div>
                </article>
            `;
        }).join("");

        return `
            <div class="studio-card-grid size-${opt.gridSize || "md"}">
                ${gridHtml}
                <div class="add-more-card">
                    <i class="fa-solid fa-file-circle-plus" style="font-size:26px;color:var(--tool-accent)"></i>
                    <div style="font-weight:700;font-size:13px;color:var(--text-primary)">เพิ่มไฟล์ต่อท้ายเอกสารนี้</div>
                    <div style="font-size:11.5px">รองรับ PDF, PNG, JPG, WebP — ใช้งานต่อในทุกโหมดทันที</div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:4px">
                        <button type="button" class="btn btn-tool btn-sm" data-stage-act="addFiles"><i class="fa-solid fa-plus"></i> เพิ่มไฟล์</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-stage-act="addBlank"><i class="fa-regular fa-file"></i> หน้าเปล่า A4</button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderFileListStage(state, ctx) {
        const doc = state.document;
        const groups = buildFileGroups(doc.pages, doc.sources);
        const esc = ctx.pdf.escapeHtml;

        return `
            <div class="file-group-list">
                ${groups.map((g, gIdx) => {
                    const src = g.sourceId ? doc.sources[g.sourceId] : null;
                    const rangeVal = g.kind === "pdf" ? ctx.pdf.formatPageRange(g.pages.map((p) => p.sourcePageIndex)) : "";
                    const firstPgIdx = g.indices[0];

                    return `
                        <div class="file-group-row" draggable="true" data-group-key="${esc(g.key)}" data-group-idx="${gIdx}">
                            <div class="file-group-left">
                                <span class="file-group-handle" title="ลากเพื่อสลับลำดับไฟล์"><i class="fa-solid fa-grip-vertical"></i></span>
                                <div class="file-group-thumb">
                                    ${g.kind === "blank"
                                        ? `<i class="fa-regular fa-file" style="color:#94A3B8"></i>`
                                        : `<canvas data-merge-canvas="${firstPgIdx}"></canvas>`
                                    }
                                </div>
                                <div style="min-width:0;flex:1">
                                    <div style="display:flex;align-items:center;gap:7px">
                                        <span class="source-dot" style="background:${g.color}"></span>
                                        <span class="truncate" style="font-weight:700;font-size:13.5px" title="${esc(g.name)}">${esc(g.name)}</span>
                                    </div>
                                    <div class="mono" style="font-size:11px;color:var(--text-secondary);margin-top:3px">
                                        ${g.pages.length} หน้า${src && g.kind === "pdf" ? ` (ต้นฉบับ ${src.pageCount} หน้า)` : ""}
                                    </div>
                                </div>
                            </div>

                            <div class="file-group-controls">
                                ${g.kind === "pdf" ? `
                                    <input type="text" class="file-range-input" data-group-range="${gIdx}" value="${esc(rangeVal)}" title="กรองช่วงหน้า เช่น 1-3, 5 แล้วกด Enter" placeholder="1-${src ? src.pageCount : 1}">
                                ` : ""}
                                <button type="button" class="icon-btn" data-g-act="up" data-gidx="${gIdx}" title="เลื่อนขึ้น" ${gIdx === 0 ? "disabled" : ""}><i class="fa-solid fa-arrow-up"></i></button>
                                <button type="button" class="icon-btn" data-g-act="down" data-gidx="${gIdx}" title="เลื่อนลง" ${gIdx === groups.length - 1 ? "disabled" : ""}><i class="fa-solid fa-arrow-down"></i></button>
                                <button type="button" class="icon-btn" data-g-act="rot" data-gidx="${gIdx}" title="หมุนทั้งไฟล์ +90°"><i class="fa-solid fa-rotate-right"></i></button>
                                <button type="button" class="icon-btn" data-g-act="del" data-gidx="${gIdx}" title="ลบชุดนี้" style="color:var(--color-danger)"><i class="fa-solid fa-trash"></i></button>
                            </div>
                        </div>
                    `;
                }).join("")}
            </div>
        `;
    }

    function bindStageEvents(container, ctx) {
        container.onclick = (e) => {
            const stageAct = e.target.closest("[data-stage-act]");
            if (stageAct) {
                const act = stageAct.getAttribute("data-stage-act");
                if (act === "addFiles") ensureHiddenFileInput(ctx).click();
                else if (act === "addBlank") {
                    ctx.store.insertBlankPage(null, "แทรกหน้าเปล่า A4");
                    ctx.showToast("แทรกหน้าเปล่า A4 เข้าเอกสารกลางแล้ว", "info", 1800);
                }
                return;
            }

            const sizeBtn = e.target.closest("[data-grid-size]");
            if (sizeBtn) {
                ctx.store.setToolOption("merge", "gridSize", sizeBtn.getAttribute("data-grid-size"));
                ctx.store.notifyToolStage();
                return;
            }

            const mAct = e.target.closest("[data-m-act]");
            if (mAct) {
                const act = mAct.getAttribute("data-m-act");
                const idx = Number(mAct.getAttribute("data-idx"));
                if (act === "left") movePage(idx, -1, ctx);
                else if (act === "right") movePage(idx, 1, ctx);
                else if (act === "rotR") rotatePage(idx, 90, ctx);
                else if (act === "dup") duplicatePage(idx, ctx);
                else if (act === "del") deletePage(idx, ctx);
                return;
            }

            const gAct = e.target.closest("[data-g-act]");
            if (gAct) {
                const act = gAct.getAttribute("data-g-act");
                const gIdx = Number(gAct.getAttribute("data-gidx"));
                if (act === "up") moveFileGroup(gIdx, -1, ctx);
                else if (act === "down") moveFileGroup(gIdx, 1, ctx);
                else if (act === "rot") rotateFileGroup(gIdx, ctx);
                else if (act === "del") removeFileGroup(gIdx, ctx);
            }
        };

        container.onchange = (e) => {
            const rangeInput = e.target.closest("[data-group-range]");
            if (rangeInput) {
                applyFileGroupRange(Number(rangeInput.getAttribute("data-group-range")), rangeInput.value, ctx);
            }
        };

        container.ondragstart = (e) => {
            const card = e.target.closest("[data-merge-idx]");
            if (card) {
                local.dragFromIdx = Number(card.getAttribute("data-merge-idx"));
                card.classList.add("is-dragging");
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", "merge-page");
                return;
            }
            const row = e.target.closest("[data-group-key]");
            if (row) {
                local.dragGroupKey = row.getAttribute("data-group-key");
                row.classList.add("is-dragging");
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", "merge-group");
            }
        };

        container.ondragover = (e) => {
            const card = e.target.closest("[data-merge-idx]");
            if (card && local.dragFromIdx >= 0) {
                e.preventDefault();
                card.classList.add("is-drag-target");
                return;
            }
            const row = e.target.closest("[data-group-key]");
            if (row && local.dragGroupKey) {
                e.preventDefault();
                row.classList.add("is-drag-target");
            }
        };

        container.ondragleave = (e) => {
            const card = e.target.closest("[data-merge-idx]");
            if (card) card.classList.remove("is-drag-target");
            const row = e.target.closest("[data-group-key]");
            if (row) row.classList.remove("is-drag-target");
        };

        container.ondrop = (e) => {
            const card = e.target.closest("[data-merge-idx]");
            if (card && local.dragFromIdx >= 0) {
                e.preventDefault();
                e.stopPropagation();
                const toIdx = Number(card.getAttribute("data-merge-idx"));
                const fromIdx = local.dragFromIdx;
                local.dragFromIdx = -1;
                reorderPage(fromIdx, toIdx, ctx);
                return;
            }
            const row = e.target.closest("[data-group-key]");
            if (row && local.dragGroupKey) {
                e.preventDefault();
                e.stopPropagation();
                const toKey = row.getAttribute("data-group-key");
                const fromKey = local.dragGroupKey;
                local.dragGroupKey = null;
                reorderFileGroup(fromKey, toKey, ctx);
            }
        };

        container.ondragend = () => {
            local.dragFromIdx = -1;
            local.dragGroupKey = null;
            container.querySelectorAll(".is-dragging, .is-drag-target").forEach((el) => {
                el.classList.remove("is-dragging", "is-drag-target");
            });
        };
    }

    function observeMergeCanvases(container, ctx) {
        disconnectObserver();
        const rootViewport = document.getElementById("stageViewport");

        local.observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const canvas = entry.target;
                if (canvas.dataset.done === "1") return;
                canvas.dataset.done = "1";

                const idx = Number(canvas.getAttribute("data-merge-canvas"));
                const doc = ctx.store.get().document;
                const pg = doc.pages[idx];
                if (!pg || pg.kind === "blank") return;

                const eff = ctx.pdf.getEffectivePageSize(pg);
                const scale = Math.min(0.65, 280 / Math.max(120, eff.width));
                ctx.pdf.renderUnifiedPageToCanvas(pg, doc.sources, canvas, scale, 1.5).catch(() => {});
            });
        }, {
            root: rootViewport,
            rootMargin: "320px 0px"
        });

        container.querySelectorAll("[data-merge-canvas]").forEach((cv) => local.observer.observe(cv));
    }

    /* ----------------------------------------------------------------------
       EXPORTED TOOL MODULE CONTRACT
       ---------------------------------------------------------------------- */
    NS.tools.merge = {
        id: "merge",
        title: "Merge PDF",
        shortLabel: "รวมไฟล์",
        tag: "COMBINE & REORDER",
        description: "เพิ่ม PDF/รูป จัดเรียงหน้า หมุน ทำซ้ำ แทรกหน้าเปล่า — อัปเดตเอกสารกลางทันทีเพื่อใช้ต่อในทุกโหมด",
        icon: "fa-solid fa-object-ungroup",
        accent: "#6366F1",
        accentRgb: "99, 102, 241",
        shortcut: "2",
        primaryActionLabel: "ตรวจสอบและส่งออก PDF",
        primaryActionIcon: "fa-solid fa-layer-group",

        usesCustomStage(state) {
            return state.document.isLoaded;
        },

        canRunPrimaryAction(state) {
            return state.document.isLoaded;
        },

        getPrimaryActionLabel(state) {
            return state.document.isLoaded
                ? `ตรวจสอบและดาวน์โหลด (${state.document.pageCount} หน้า)`
                : "ตรวจสอบและส่งออก PDF";
        },

        onOptionChanged(key, _val, ctx) {
            if (key === "viewMode" || key === "addPageNumbers" || key === "pageNumberPos" || key === "gridSize") {
                ctx.store.notifyToolStage();
            }
        },

        onInspectorAction(action, _payload, ctx) {
            if (action === "addFiles") ensureHiddenFileInput(ctx).click();
            else if (action === "addBlank") {
                ctx.store.insertBlankPage(null, "แทรกหน้าเปล่า A4");
                ctx.showToast("แทรกหน้าเปล่า A4 เข้าเอกสารกลางแล้ว", "info", 1800);
            }
            else if (action === "sortAZ") sortPagesByFilename("asc", ctx);
            else if (action === "sortZA") sortPagesByFilename("desc", ctx);
            else if (action === "reverse") reverseAllPages(ctx);
        },

        async runPrimaryAction(ctx) {
            await runMergeExport(ctx);
        },

        renderStage(container, ctx) {
            const state = ctx.store.get();
            const doc = state.document;
            if (!doc.isLoaded) return;

            const opt = state.toolOptions.merge;
            const sourceCount = new Set(doc.pages.map((p) => p.sourceId).filter(Boolean)).size;

            container.innerHTML = `
                <div class="tool-stage-bar">
                    <div class="tool-stage-bar-group">
                        <span class="mono" style="font-weight:700;font-size:12.5px">
                            เอกสารกลาง (Live): <span style="color:var(--tool-accent)">${doc.pages.length}</span> หน้า
                            ${sourceCount ? `(${sourceCount} ไฟล์ต้นฉบับ)` : ""}
                        </span>
                    </div>
                    <div class="tool-stage-bar-group">
                        ${opt.viewMode === "grid" ? `
                            <div class="grid-size-pill" title="ขนาดการ์ดหน้า">
                                <button type="button" class="${opt.gridSize === "sm" ? "is-active" : ""}" data-grid-size="sm">S</button>
                                <button type="button" class="${(opt.gridSize || "md") === "md" ? "is-active" : ""}" data-grid-size="md">M</button>
                                <button type="button" class="${opt.gridSize === "lg" ? "is-active" : ""}" data-grid-size="lg">L</button>
                            </div>
                        ` : ""}
                        <button type="button" class="btn btn-tool btn-sm" data-stage-act="addFiles">
                            <i class="fa-solid fa-plus"></i> เพิ่ม PDF / รูป
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-stage-act="addBlank">
                            <i class="fa-regular fa-file"></i> หน้าเปล่า A4
                        </button>
                    </div>
                </div>
                ${opt.viewMode === "list" ? renderFileListStage(state, ctx) : renderGridStage(state, ctx)}
            `;

            bindStageEvents(container, ctx);
            observeMergeCanvases(container, ctx);
        },

        renderInspector(state) {
            const doc = state.document;
            const opt = state.toolOptions.merge;
            const total = doc.pageCount || 0;
            const sourceCount = new Set((doc.pages || []).map((p) => p.sourceId).filter(Boolean)).size;

            return `
                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-folder-plus"></i> จัดการหน้าเอกสารกลาง</span>
                        <span class="mono" style="font-size:11px;color:var(--tool-accent);font-weight:700">${total} หน้า · ${sourceCount} ไฟล์</span>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <button type="button" class="choice-btn ${opt.viewMode === "grid" ? "is-active" : ""}" data-set-opt="viewMode" data-val="grid">
                            <i class="fa-solid fa-grip"></i><span>มุมมองหน้า</span>
                        </button>
                        <button type="button" class="choice-btn ${opt.viewMode === "list" ? "is-active" : ""}" data-set-opt="viewMode" data-val="list">
                            <i class="fa-solid fa-list"></i><span>มุมมองไฟล์</span>
                        </button>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <button type="button" class="btn btn-tool btn-sm" data-tool-action="addFiles">
                            <i class="fa-solid fa-plus"></i> เพิ่ม PDF / รูป
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="addBlank">
                            <i class="fa-regular fa-file"></i> หน้าเปล่า A4
                        </button>
                    </div>
                    <div class="seg-grid seg-grid-3">
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="sortAZ" ${total < 2 ? "disabled" : ""}>A→Z</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="sortZA" ${total < 2 ? "disabled" : ""}>Z→A</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="reverse" ${total < 2 ? "disabled" : ""}>กลับลำดับ</button>
                    </div>
                </div>

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-sliders"></i> ตั้งค่าส่งออก</span>
                    </div>
                    <div class="field-group">
                        <label class="field-label"><span>ชื่อไฟล์ผลลัพธ์</span><span class="mono">.pdf</span></label>
                        <input class="field-input" type="text" value="${NS.libs.pdf.escapeHtml(opt.outputName)}" data-opt="outputName">
                    </div>
                    <label class="toggle-row">
                        <span>ใส่เลขหน้าอัตโนมัติ (พรีวิวสด)</span>
                        <input type="checkbox" ${opt.addPageNumbers ? "checked" : ""} data-opt="addPageNumbers" data-type="bool">
                    </label>
                    ${opt.addPageNumbers ? `
                        <div class="seg-grid seg-grid-2">
                            <button type="button" class="choice-btn ${opt.pageNumberPos === "bottom-right" ? "is-active" : ""}" data-set-opt="pageNumberPos" data-val="bottom-right">ขวาล่าง</button>
                            <button type="button" class="choice-btn ${opt.pageNumberPos === "bottom-center" ? "is-active" : ""}" data-set-opt="pageNumberPos" data-val="bottom-center">กลางล่าง</button>
                        </div>
                    ` : ""}
                    <label class="toggle-row">
                        <span>ปรับทุกหน้าเป็นขนาด A4</span>
                        <input type="checkbox" ${opt.normalizeA4 ? "checked" : ""} data-opt="normalizeA4" data-type="bool">
                    </label>
                </div>

                <div class="phase-notice">
                    <i class="fa-solid fa-link"></i>
                    <span>เชื่อมต่อเอกสารกลางสด: ทุกการเพิ่มไฟล์/สลับหน้า/หมุนหน้า จะแสดงผลต่อใน <strong>Split, Crop, Edit และ Compress</strong> ทันทีโดยไม่ต้องส่งออกก่อน</span>
                </div>
            `;
        }
    };
})(window);
