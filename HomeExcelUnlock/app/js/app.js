/* ==========================================================================
   HOMEEXCELUNLOCK v3.1 — UNIFIED STACKED LIST WORKSPACE CONTROLLER
   Zero top tab strip: all imported files appear together in a single
   continuous numbered list (1, 2, 3, 4...) with per-file group headers,
   global 1-click inspector controls, Quick Sheet Peek (200x50), Metadata &
   Bloat Audit cards, single-file export, and automatic Batch .ZIP export.
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = global.CleverCore;
    const engine = global.ExcelStudio.engine;
    const $ = (id) => document.getElementById(id);
    const escapeHtml = (s) => Core.utils.escapeHtml(s);

    const sessions = [];
    const globalOptions = {
        unlockWorkbook: true,
        unhideSheets: true,
        unlockVba: false,
        breakLinks: false,
        cleanMetadata: false
    };

    let activeTab = "worksheets";    // worksheets | metadata | audit
    let sheetFilter = "all";         // all | locked | hidden | validation
    let isExporting = false;
    let previewTarget = { sIdx: -1, sheetIdx: -1 };
    let lastExecSummary = null;      // { badgeText, logs }
    let dragDepth = 0;

    function showError(msg) {
        $("errorText").textContent = msg;
        $("errorBox").classList.remove("hidden");
    }

    function hideError() {
        $("errorBox").classList.add("hidden");
    }

    function openFilePicker() {
        const input = $("fileInput");
        if (!input) return;
        input.value = "";
        input.click();
    }

    function colIndexToLetter(idx) {
        let n = idx + 1;
        let out = "";
        while (n > 0) {
            const rem = (n - 1) % 26;
            out = String.fromCharCode(65 + rem) + out;
            n = Math.floor((n - 1) / 26);
        }
        return out;
    }

    function pad2(n) {
        return n < 10 ? "0" + n : String(n);
    }

    function syncGlobalOptionsToSessions() {
        sessions.forEach((s) => {
            s.options.unlockWorkbook = globalOptions.unlockWorkbook;
            s.options.unhideSheets = globalOptions.unhideSheets;
            s.options.unlockVba = globalOptions.unlockVba && s.isVbaLocked;
            s.options.breakLinks = globalOptions.breakLinks && s.externalLinkDetails.length > 0;
            s.options.cleanMetadata = globalOptions.cleanMetadata;
        });
    }

    function getAggregates() {
        let totalSize = 0;
        let totalSheets = 0;
        let lockedSheets = 0;
        let hiddenSheets = 0;
        let workbookLockedFiles = 0;
        let vbaFiles = 0;
        let vbaLockedFiles = 0;
        let totalLinks = 0;
        let metaFoundFiles = 0;
        let totalMetaFields = 0;

        sessions.forEach((s) => {
            totalSize += s.fileSize || 0;
            totalSheets += s.sheets.length;
            s.sheets.forEach((sh) => {
                if (sh.isLocked || sh.protectedRangesCount > 0) lockedSheets++;
                if (sh.state === "hidden" || sh.state === "veryHidden") hiddenSheets++;
            });
            if (s.hasWorkbookProtection || s.hasFileSharing) workbookLockedFiles++;
            if (s.hasVbaProject) vbaFiles++;
            if (s.isVbaLocked) vbaLockedFiles++;
            totalLinks += s.externalLinkDetails.length;

            const m = s.metadata;
            const mCount = [m.creator, m.lastModifiedBy, m.modifiedDisplay, m.company, m.application, m.revision].filter(Boolean).length;
            if (mCount > 0) metaFoundFiles++;
            totalMetaFields += mCount;
        });

        return {
            fileCount: sessions.length,
            totalSize,
            totalSheets,
            lockedSheets,
            hiddenSheets,
            workbookLockedFiles,
            vbaFiles,
            vbaLockedFiles,
            totalLinks,
            metaFoundFiles,
            totalMetaFields
        };
    }

    /* ----------------------------------------------------------------------
       FILE INGESTION (Single or Multi-File Queue)
       ---------------------------------------------------------------------- */
    async function ingestFiles(fileList) {
        const files = Array.from(fileList || []);
        if (files.length === 0) return;

        hideError();
        Core.utils.setLoading(true, "กำลังสแกนโครงสร้างไฟล์ Excel (" + files.length + " ไฟล์)...");

        let added = 0;
        const failed = [];
        let lastAddedName = "";

        try {
            for (let i = 0; i < files.length; i++) {
                try {
                    const s = await engine.inspectFile(files[i]);
                    if (s.isVbaLocked) globalOptions.unlockVba = true;
                    sessions.push(s);
                    lastAddedName = s.fileName;
                    added++;
                } catch (err) {
                    failed.push(files[i].name + ": " + (err.message || "อ่านไฟล์ไม่ได้"));
                }
            }
        } finally {
            Core.utils.setLoading(false);
        }

        if (failed.length > 0) {
            showError(failed.join(" • "));
        }

        if (added > 0) {
            syncGlobalOptionsToSessions();
            activeTab = "worksheets";
            sheetFilter = "all";
            renderAll();
            Core.utils.showToast(
                added === 1
                    ? ('เพิ่ม "' + lastAddedName + '" เข้าสู่รายการสำเร็จ (รวม ' + sessions.length + ' ไฟล์)')
                    : ("นำเข้าและสแกนสำเร็จ " + added + " ไฟล์ (รวมทั้งหมด " + sessions.length + " ไฟล์)"),
                "success"
            );
        }
    }

    async function loadSampleDemo() {
        hideError();
        Core.utils.setLoading(true, "กำลังสร้างไฟล์ตัวอย่าง (.XLSM ครบทุกเคส)...");
        try {
            const sample = await engine.createSampleFile();
            Core.utils.setLoading(false);
            await ingestFiles([sample]);
        } catch (err) {
            Core.utils.setLoading(false);
            showError("ไม่สามารถสร้างไฟล์ตัวอย่างได้: " + (err.message || "Unknown error"));
        }
    }

    function resetAll() {
        sessions.length = 0;
        globalOptions.unlockWorkbook = true;
        globalOptions.unhideSheets = true;
        globalOptions.unlockVba = false;
        globalOptions.breakLinks = false;
        globalOptions.cleanMetadata = false;
        activeTab = "worksheets";
        sheetFilter = "all";
        lastExecSummary = null;
        hideError();
        if ($("sheetSearchInput")) $("sheetSearchInput").value = "";
        renderAll();
        Core.utils.showToast("ล้างรายการไฟล์ทั้งหมดแล้ว", "info");
    }

    function removeSessionAt(sIdx) {
        if (sIdx < 0 || sIdx >= sessions.length) return;
        const removed = sessions.splice(sIdx, 1)[0];
        if (sessions.length === 0) {
            lastExecSummary = null;
        }
        renderAll();
        Core.utils.showToast('นำ "' + removed.fileName + '" ออกจากรายการแล้ว', "info");
    }

    /* ----------------------------------------------------------------------
       RENDERING: FULL UNIFIED WORKSPACE SYNC
       ---------------------------------------------------------------------- */
    function renderAll() {
        const hasFiles = sessions.length > 0;
        $("landingStage").classList.toggle("hidden", hasFiles);
        $("workspaceView").classList.toggle("hidden", !hasFiles);
        if (!hasFiles) return;

        syncGlobalOptionsToSessions();
        const agg = getAggregates();

        renderHeaderAndStats(agg);
        renderTabsState();
        renderWorksheetsTable();
        renderMetadataPane(agg);
        renderAuditPane();
        renderInspector(agg);
        renderExecutionLog();
    }

    function renderHeaderAndStats(agg) {
        if (sessions.length === 1) {
            const s = sessions[0];
            $("fileNameDisplay").textContent = s.fileName;
            $("fileNameDisplay").title = s.fileName;
            $("fileSizeDisplay").textContent =
                Core.utils.formatBytes(s.fileSize) + " • " + s.ext.toUpperCase() + " • " + s.sheets.length + " Worksheets";

            if (s.engineMode === "openxml-xml") {
                $("fileFormatBadge").textContent = "OPENXML (" + s.ext.toUpperCase() + ") • DIRECT XML";
                $("fileFormatBadge").className = "badge badge-success";
            } else {
                $("fileFormatBadge").textContent = s.ext.toUpperCase() + " • CONVERT TO .XLSX";
                $("fileFormatBadge").className = "badge badge-warn";
            }
        } else {
            $("fileNameDisplay").textContent = "รายการไฟล์ Excel ทั้งหมด " + agg.fileCount + " ไฟล์";
            $("fileNameDisplay").title = sessions.map((s) => s.fileName).join(", ");
            $("fileSizeDisplay").textContent =
                "ขนาดรวม " + Core.utils.formatBytes(agg.totalSize) +
                " • ทั้งหมด " + agg.totalSheets + " Worksheets • ตั้งค่าด้านขวาแล้วปลดล็อกพร้อมกันได้ทันที";
            $("fileFormatBadge").textContent = "MULTI-FILE QUEUE • " + agg.fileCount + " ไฟล์";
            $("fileFormatBadge").className = "badge badge-success";
        }

        $("vbaStatusChip").classList.toggle("hidden", agg.vbaFiles === 0);
        if (agg.vbaFiles > 0) {
            $("vbaStatusChip").className = "badge " + (agg.vbaLockedFiles > 0 ? "badge-warn" : "badge-neutral");
            $("vbaStatusChip").innerHTML = agg.vbaLockedFiles > 0
                ? '<i class="fa-solid fa-code"></i> VBA LOCKED (' + agg.vbaLockedFiles + ')'
                : '<i class="fa-solid fa-code"></i> VBA MACRO (' + agg.vbaFiles + ')';
        }

        $("linksStatusChip").classList.toggle("hidden", agg.totalLinks === 0);
        $("linksStatusChip").innerHTML = '<i class="fa-solid fa-link"></i> ' + agg.totalLinks + ' LINKS';

        $("statTotalSheets").textContent = agg.totalSheets + " ชีต";
        $("statLockedSheets").textContent = agg.lockedSheets + " ชีต";
        $("statHiddenSheets").textContent = agg.hiddenSheets + " ชีต";
        $("tabSheetsCount").textContent = String(agg.totalSheets);

        const issues = [];
        if (agg.workbookLockedFiles > 0) issues.push("สมุดงานล็อก (" + agg.workbookLockedFiles + ")");
        if (agg.vbaLockedFiles > 0) issues.push("VBA ล็อก (" + agg.vbaLockedFiles + ")");
        if (agg.totalLinks > 0) issues.push(agg.totalLinks + " ลิงก์");

        const secEl = $("statSecuritySummary");
        if (issues.length > 0) {
            secEl.textContent = issues.join(" • ");
            secEl.className = "stat-card-val is-warn";
            secEl.style.fontSize = "13.5px";
        } else {
            secEl.textContent = "ปกติ (สะอาด)";
            secEl.className = "stat-card-val is-ok";
            secEl.style.fontSize = "14.5px";
        }
    }

    function renderTabsState() {
        document.querySelectorAll(".seg-tab-btn").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-tab") === activeTab);
        });
        $("pane-worksheets").classList.toggle("hidden", activeTab !== "worksheets");
        $("pane-metadata").classList.toggle("hidden", activeTab !== "metadata");
        $("pane-audit").classList.toggle("hidden", activeTab !== "audit");
        $("wsQuickActions").classList.toggle("hidden", activeTab !== "worksheets");

        document.querySelectorAll(".filter-pill").forEach((pill) => {
            pill.classList.toggle("is-active", pill.getAttribute("data-filter") === sheetFilter);
        });
    }

    function renderWorksheetsTable() {
        const tbody = $("sheetTableBody");
        const q = String($("sheetSearchInput") ? $("sheetSearchInput").value : "").trim().toLowerCase();
        const isMulti = sessions.length > 1;

        let html = "";
        let continuousNum = 0;

        sessions.forEach((s, sIdx) => {
            const fileNameMatched = q && s.fileName.toLowerCase().includes(q);
            const matchedSheets = s.sheets
                .map((sheet, shIdx) => ({ sheet, shIdx }))
                .filter(({ sheet }) => {
                    if (sheetFilter === "locked" && !(sheet.isLocked || sheet.protectedRangesCount > 0)) return false;
                    if (sheetFilter === "hidden" && !(sheet.state === "hidden" || sheet.state === "veryHidden")) return false;
                    if (sheetFilter === "validation" && sheet.validationCount === 0) return false;
                    if (q && !fileNameMatched && !sheet.name.toLowerCase().includes(q) && !sheet.xmlPath.toLowerCase().includes(q)) {
                        return false;
                    }
                    return true;
                });

            if (matchedSheets.length === 0) return;

            if (isMulti) {
                const fileBadges = [];
                if (s.hasWorkbookProtection || s.hasFileSharing) {
                    fileBadges.push('<span class="badge badge-danger">WB LOCKED</span>');
                }
                if (s.isVbaLocked) {
                    fileBadges.push('<span class="badge badge-warn">VBA LOCKED</span>');
                }
                if (s.externalLinkDetails.length > 0) {
                    fileBadges.push('<span class="badge badge-info">' + s.externalLinkDetails.length + ' LINKS</span>');
                }

                html += `
                    <tr class="file-group-row">
                        <td colspan="6">
                            <div class="file-group-bar">
                                <div class="file-group-left">
                                    <span class="file-group-idx">FILE ${pad2(sIdx + 1)}</span>
                                    <i class="fa-solid fa-file-excel" style="color:var(--tool-accent);flex-shrink:0"></i>
                                    <span class="file-group-name" title="${escapeHtml(s.fileName)}">${escapeHtml(s.fileName)}</span>
                                    <span class="file-group-meta">${Core.utils.formatBytes(s.fileSize)} • ${s.sheets.length} ชีต</span>
                                    ${fileBadges.join("")}
                                </div>
                                <div class="file-group-actions">
                                    <button type="button" class="btn btn-secondary btn-sm" data-download-session="${sIdx}" title="ปลดล็อกและดาวน์โหลดเฉพาะไฟล์นี้">
                                        <i class="fa-solid fa-download" style="color:var(--tool-accent)"></i>
                                        <span>โหลดไฟล์นี้</span>
                                    </button>
                                    <button type="button" class="file-group-remove" data-remove-session="${sIdx}" title="นำไฟล์นี้ออกจากรายการ">
                                        <i class="fa-solid fa-xmark"></i>
                                    </button>
                                </div>
                            </div>
                        </td>
                    </tr>
                `;
            }

            matchedSheets.forEach(({ sheet, shIdx }) => {
                continuousNum++;
                const badges = [];
                if (sheet.isLocked) {
                    badges.push('<span class="badge badge-danger"><i class="fa-solid fa-lock"></i>LOCKED</span>');
                } else {
                    badges.push('<span class="badge badge-success"><i class="fa-solid fa-lock-open"></i>OPEN</span>');
                }
                if (sheet.protectedRangesCount > 0) {
                    badges.push('<span class="badge badge-danger">' + sheet.protectedRangesCount + ' RANGE</span>');
                }
                if (sheet.state === "veryHidden") {
                    badges.push('<span class="badge badge-purple"><i class="fa-solid fa-eye-slash"></i>VERY HIDDEN</span>');
                } else if (sheet.state === "hidden") {
                    badges.push('<span class="badge badge-warn"><i class="fa-solid fa-eye-slash"></i>HIDDEN</span>');
                }
                if (sheet.validationCount > 0) {
                    badges.push('<span class="badge badge-info"><i class="fa-solid fa-list-ul"></i>' + sheet.validationCount + ' VAL</span>');
                }

                html += `
                    <tr>
                        <td class="mono" style="color:var(--text-secondary);font-weight:700">${continuousNum}</td>
                        <td>
                            <div style="font-weight:700">${escapeHtml(sheet.name)}</div>
                            <div class="mono" style="font-size:10.5px;color:var(--text-muted)">${escapeHtml(sheet.xmlPath)}</div>
                        </td>
                        <td><div style="display:flex;flex-wrap:wrap;gap:4px">${badges.join("")}</div></td>
                        <td class="col-center">
                            <button type="button" class="btn btn-secondary btn-sm" data-peek-sidx="${sIdx}" data-peek-sheet="${shIdx}" title="ดูตัวอย่างข้อมูลในชีตนี้">
                                <i class="fa-regular fa-eye" style="color:var(--tool-accent)"></i>
                                <span>ดูข้อมูล</span>
                            </button>
                        </td>
                        <td class="col-center">
                            <label class="sheet-check">
                                <input type="checkbox" data-act="unlock" data-sidx="${sIdx}" data-idx="${shIdx}" ${sheet.unlockChecked ? "checked" : ""}>
                                <span style="color:${sheet.unlockChecked ? "var(--tool-accent)" : "var(--text-secondary)"};font-weight:${sheet.unlockChecked ? "700" : "500"}">
                                    ${sheet.unlockChecked ? "ปลดล็อก" : "ข้าม"}
                                </span>
                            </label>
                        </td>
                        <td class="col-center">
                            <label class="sheet-check">
                                <input type="checkbox" data-act="val" data-sidx="${sIdx}" data-idx="${shIdx}" ${sheet.removeValidationChecked ? "checked" : ""}>
                                <span style="color:${sheet.removeValidationChecked ? "var(--color-info)" : "var(--text-secondary)"};font-weight:${sheet.removeValidationChecked ? "700" : "500"}">
                                    ${sheet.removeValidationChecked ? "ลบ" : (sheet.validationCount > 0 ? ("มี " + sheet.validationCount) : "ไม่มี")}
                                </span>
                            </label>
                        </td>
                    </tr>
                `;
            });
        });

        if (continuousNum === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--text-secondary)">ไม่พบไฟล์หรือชีตตามเงื่อนไขที่กรอง</td></tr>`;
        } else {
            tbody.innerHTML = html;
        }

        syncSelectAllButtons();
    }

    function syncSelectAllButtons() {
        const allSheets = sessions.flatMap((s) => s.sheets);
        const allU = allSheets.length > 0 && allSheets.every((sh) => sh.unlockChecked);
        const allV = allSheets.length > 0 && allSheets.every((sh) => sh.removeValidationChecked);
        $("btnToggleAllUnlock").textContent = allU ? "ยกเลิกปลดล็อกทุกชีต" : "ปลดล็อกทุกชีต";
        $("btnToggleAllUnlock").className = "btn btn-sm " + (allU ? "btn-tool" : "btn-secondary");
        $("btnToggleAllValidation").textContent = allV ? "ยกเลิกลบ Validation" : "ลบ Validation ทุกชีต";
        $("btnToggleAllValidation").className = "btn btn-sm " + (allV ? "btn-tool" : "btn-secondary");
    }

    function renderMetadataPane(agg) {
        $("tabMetaCount").textContent = String(agg.totalMetaFields);
        const isSingle = sessions.length === 1;

        $("metadataCardsStack").innerHTML = sessions.map((s, sIdx) => {
            const m = s.metadata;
            const fields = [
                { label: "ผู้สร้างเริ่มต้น (Creator)", value: m.creator, src: "core.xml" },
                { label: "ผู้แก้ไขล่าสุด (Last Modified By)", value: m.lastModifiedBy, src: "core.xml" },
                { label: "วันที่แก้ไขล่าสุด (Modified)", value: m.modifiedDisplay, src: "core.xml", mono: true },
                { label: "บริษัท / หน่วยงาน (Company)", value: m.company, src: "app.xml" },
                { label: "โปรแกรมต้นทาง (Application)", value: m.application, src: "app.xml" },
                { label: "รอบการแก้ไข (Revision)", value: m.revision ? ("ครั้งที่ " + m.revision) : "", src: "core.xml", mono: true }
            ];
            const foundCount = fields.filter((f) => Boolean(f.value)).length;

            let summary = "ไม่พบประวัติผู้สร้างหรือผู้แก้ไขในไฟล์นี้";
            if (m.lastModifiedBy) summary = "แก้ไขล่าสุดโดย: " + m.lastModifiedBy;
            else if (m.creator) summary = "ผู้สร้างเริ่มต้น: " + m.creator;
            else if (foundCount > 0) summary = "พบข้อมูลคุณสมบัติไฟล์บางส่วน";

            let noticeHtml = "";
            if (!m.hasCoreXml && !m.hasAppXml) {
                noticeHtml = `<div class="phase-notice"><i class="fa-solid fa-triangle-exclamation"></i><span>ไฟล์นี้ไม่มี docProps/core.xml และ docProps/app.xml จึงไม่มีข้อมูลประวัติผู้สร้าง/ผู้แก้ไข</span></div>`;
            } else if (foundCount === 0) {
                noticeHtml = `<div class="phase-notice"><i class="fa-solid fa-triangle-exclamation"></i><span>ไม่พบข้อมูลผู้สร้างหรือบริษัทในไฟล์นี้ — อาจถูกล้างข้อมูลส่วนตัวไปแล้ว</span></div>`;
            }

            const tilesHtml = fields.map((f) => `
                <div class="meta-tile ${f.value ? "" : "is-empty"}">
                    <div style="min-width:0">
                        <div class="mono" style="font-size:10px;color:var(--text-secondary)">${escapeHtml(f.label)}</div>
                        <div class="truncate ${f.mono ? "mono" : ""}" style="font-size:13px;font-weight:700;margin-top:3px;color:${f.value ? "var(--text-primary)" : "var(--text-muted)"}">
                            ${f.value ? escapeHtml(f.value) : "ไม่พบข้อมูล"}
                        </div>
                    </div>
                    <span class="badge badge-neutral">${f.value ? escapeHtml(f.src) : "NONE"}</span>
                </div>
            `).join("");

            return `
                <div class="stacked-file-section ${isSingle ? "is-single" : ""}">
                    <div class="stacked-file-head">
                        <div style="min-width:0">
                            ${!isSingle ? `
                                <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
                                    <span class="file-group-idx">FILE ${pad2(sIdx + 1)}</span>
                                    <span class="truncate" style="font-size:13px;font-weight:800">${escapeHtml(s.fileName)}</span>
                                </div>
                            ` : ""}
                            <div style="font-size:14px;font-weight:800">${escapeHtml(summary)}</div>
                            <div class="mono" style="font-size:11px;color:var(--text-secondary);margin-top:2px">docProps/core.xml &amp; docProps/app.xml</div>
                        </div>
                        <span class="badge num-tabular ${foundCount > 0 ? "badge-success" : "badge-neutral"}">${foundCount}/${fields.length} พบข้อมูล</span>
                    </div>
                    ${noticeHtml}
                    <div class="meta-grid">${tilesHtml}</div>
                </div>
            `;
        }).join("");
    }

    function renderAuditPane() {
        const isSingle = sessions.length === 1;

        $("auditCardsStack").innerHTML = sessions.map((s, sIdx) => {
            const compatHtml = s.engineMode === "openxml-xml"
                ? `<strong>Direct OpenXML Edit (${escapeHtml(s.ext.toUpperCase())}):</strong> แก้ไข XML ระดับไฟล์ภายในโดยตรง พร้อมเคลียร์ <code class="mono">[Content_Types].xml</code>, <code class="mono">calcChain.xml</code> และ <code class="mono">&lt;protectedRanges&gt;</code> เพื่อลดการแจ้งเตือน Recover ใน Excel`
                : `<strong>Spreadsheet Convert (${escapeHtml(s.ext.toUpperCase())} → .XLSX):</strong> อ่านโครงสร้างชีตและส่งออกเป็นไฟล์ <strong class="mono">.xlsx</strong> ที่ปลดล็อกพร้อมแก้ไขต่อได้ทันที`;

            let vbaBadgeClass = "badge-neutral";
            let vbaBadgeText = "NO VBA";
            let vbaDesc = "ไฟล์นี้ไม่มี VBA Macro Project (xl/vbaProject.bin)";
            if (s.hasVbaProject && s.isVbaLocked) {
                vbaBadgeClass = "badge-warn";
                vbaBadgeText = "PASSWORD LOCKED";
                vbaDesc = "ตรวจพบรหัสล็อก VBA Project (DPB=\"...\") ใน " + s.vbaPath + " — เปิดสวิตช์ 'ปลดล็อกรหัส VBA Macro' ที่แผงขวาเพื่อ Patch เป็น DPx= แล้วกด Yes เมื่อเปิดไฟล์ใน Excel เพื่อรีเซ็ตรหัสผ่านได้ทันที";
            } else if (s.hasVbaProject) {
                vbaBadgeClass = "badge-success";
                vbaBadgeText = "UNLOCKED VBA";
                vbaDesc = "พบ VBA Macro Project ใน " + s.vbaPath + " (ไม่ได้ตั้งรหัสล็อกดูโค้ด)";
            }

            const links = s.externalLinkDetails;
            const linksHtml = links.length === 0
                ? `<div style="font-size:12px;color:var(--text-secondary)">ไม่พบการเชื่อมโยงไฟล์ภายนอก (External Links)</div>`
                : links.map((lk) => `
                    <div class="link-item">
                        <i class="fa-solid fa-arrow-up-right-from-square" style="color:var(--color-info);flex-shrink:0"></i>
                        <span>${escapeHtml(lk.target)}</span>
                    </div>
                `).join("");

            const audit = s.structureAudit;
            let bloatHtml = `<div style="font-size:12px;color:var(--text-secondary)">โหมดไฟล์นี้ไม่ใช่โครงสร้าง ZIP OpenXML จึงไม่มีรายการไฟล์ย่อยภายใน</div>`;
            if (audit.topEntries && audit.topEntries.length > 0) {
                const maxSize = Math.max(1, audit.topEntries[0].uncompressedSize);
                bloatHtml = audit.topEntries.slice(0, 8).map((entry) => {
                    const pct = Math.max(3, Math.round((entry.uncompressedSize / maxSize) * 100));
                    return `
                        <div class="bloat-row">
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px">
                                <span class="mono truncate" style="font-weight:600">${escapeHtml(entry.path)}</span>
                                <span class="mono" style="color:var(--text-secondary);flex-shrink:0">
                                    ${escapeHtml(entry.category)} • <strong>${Core.utils.formatBytes(entry.uncompressedSize)}</strong>
                                </span>
                            </div>
                            <div class="bloat-bar-track">
                                <div class="bloat-bar-fill" style="width:${pct}%"></div>
                            </div>
                        </div>
                    `;
                }).join("");
            }

            return `
                <div class="stacked-file-section ${isSingle ? "is-single" : ""}">
                    ${!isSingle ? `
                        <div class="stacked-file-head">
                            <div style="display:flex;align-items:center;gap:8px;min-width:0">
                                <span class="file-group-idx">FILE ${pad2(sIdx + 1)}</span>
                                <span class="truncate" style="font-size:13.5px;font-weight:800">${escapeHtml(s.fileName)}</span>
                            </div>
                            <span class="mono" style="font-size:11px;color:var(--text-secondary)">${Core.utils.formatBytes(s.fileSize)} • ${s.sheets.length} ชีต</span>
                        </div>
                    ` : ""}

                    <div class="phase-notice">
                        <i class="fa-solid fa-circle-info"></i>
                        <span>${compatHtml}</span>
                    </div>

                    <div class="audit-block">
                        <div class="audit-block-head">
                            <span><i class="fa-solid fa-code" style="color:var(--tool-accent);margin-right:6px"></i>VBA Macro Project (xl/vbaProject.bin)</span>
                            <span class="badge ${vbaBadgeClass}">${vbaBadgeText}</span>
                        </div>
                        <div style="font-size:12px;color:var(--text-secondary);line-height:1.55">${escapeHtml(vbaDesc)}</div>
                    </div>

                    <div class="audit-block">
                        <div class="audit-block-head">
                            <span><i class="fa-solid fa-link" style="color:var(--tool-accent);margin-right:6px"></i>External Links (ไฟล์ภายนอกที่อ้างอิง)</span>
                            <span class="badge num-tabular ${links.length > 0 ? "badge-info" : "badge-neutral"}">${links.length} LINKS</span>
                        </div>
                        <div style="display:flex;flex-direction:column;gap:7px">${linksHtml}</div>
                    </div>

                    <div class="audit-block">
                        <div class="audit-block-head">
                            <span><i class="fa-solid fa-chart-pie" style="color:var(--tool-accent);margin-right:6px"></i>Internal ZIP Size &amp; Bloat Audit</span>
                            <span class="mono" style="font-size:11px;color:var(--text-secondary)">${audit.entryCount} internal entries • Uncompressed ${Core.utils.formatBytes(audit.totalUncompressed)}</span>
                        </div>
                        <div style="display:flex;flex-direction:column;gap:10px">${bloatHtml}</div>
                    </div>
                </div>
            `;
        }).join("");
    }

    function renderInspector(agg) {
        const isMulti = sessions.length > 1;

        $("optWorkbookUnlock").checked = Boolean(globalOptions.unlockWorkbook);
        $("optUnhideSheets").checked = Boolean(globalOptions.unhideSheets);
        $("optUnlockVba").checked = Boolean(globalOptions.unlockVba && agg.vbaLockedFiles > 0);
        $("optUnlockVba").disabled = agg.vbaLockedFiles === 0;
        $("optBreakLinks").checked = Boolean(globalOptions.breakLinks && agg.totalLinks > 0);
        $("optBreakLinks").disabled = agg.totalLinks === 0;
        $("optCleanMetadata").checked = Boolean(globalOptions.cleanMetadata);

        $("rowOptVba").classList.toggle("is-highlight", agg.vbaLockedFiles > 0);

        $("badgeWorkbookOpt").textContent = agg.workbookLockedFiles > 0
            ? (isMulti ? (agg.workbookLockedFiles + " LOCKED") : "LOCKED")
            : "CLEAN";
        $("badgeWorkbookOpt").className = "badge " + (agg.workbookLockedFiles > 0 ? "badge-danger" : "badge-neutral");

        $("badgeHiddenOpt").textContent = String(agg.hiddenSheets);
        $("badgeHiddenOpt").className = "badge num-tabular " + (agg.hiddenSheets > 0 ? "badge-warn" : "badge-neutral");

        $("badgeVbaOpt").textContent = agg.vbaLockedFiles > 0
            ? (isMulti ? (agg.vbaLockedFiles + " LOCKED") : "LOCKED")
            : (agg.vbaFiles > 0 ? "OPEN" : "NONE");
        $("badgeVbaOpt").className = "badge " + (agg.vbaLockedFiles > 0 ? "badge-warn" : "badge-neutral");

        $("badgeExtLinksOpt").textContent = String(agg.totalLinks);
        $("badgeExtLinksOpt").className = "badge num-tabular " + (agg.totalLinks > 0 ? "badge-info" : "badge-neutral");

        $("badgeMetaOpt").textContent = agg.metaFoundFiles > 0
            ? (isMulti ? (agg.metaFoundFiles + " FILES") : "FOUND")
            : "EMPTY";
        $("badgeMetaOpt").className = "badge " + (agg.metaFoundFiles > 0 ? "badge-success" : "badge-neutral");

        // Output filename area vs Batch ZIP info
        $("singleOutputNameGroup").classList.toggle("hidden", isMulti);
        $("batchOutputInfoBox").classList.toggle("hidden", !isMulti);

        if (!isMulti && sessions[0]) {
            $("outputNameInput").value = sessions[0].outputBaseName;
            $("outputExtSuffix").textContent = sessions[0].outputExt || ".xlsx";
            $("processDownloadIcon").className = "fa-solid fa-download";
            $("processDownloadLabel").textContent = "ปลดล็อก & ดาวน์โหลดไฟล์นี้";
        } else {
            $("batchOutputCountBadge").textContent = sessions.length + " ไฟล์";
            $("processDownloadIcon").className = "fa-solid fa-file-zipper";
            $("processDownloadLabel").textContent = "ปลดล็อกทั้งหมด " + sessions.length + " ไฟล์ (.ZIP)";
        }

        syncLiveChips();
    }

    function syncLiveChips() {
        const agg = getAggregates();
        let unlockSheetsCount = 0;
        let valSheetsCount = 0;

        sessions.forEach((s) => {
            s.sheets.forEach((sh) => {
                if (sh.unlockChecked) unlockSheetsCount++;
                if (sh.removeValidationChecked) valSheetsCount++;
            });
        });

        const chips = [];
        let total = 0;

        if (globalOptions.unlockWorkbook && agg.workbookLockedFiles > 0) {
            total += agg.workbookLockedFiles;
            chips.push('<span class="badge badge-danger">ปลดล็อกสมุดงาน ' + agg.workbookLockedFiles + ' ไฟล์</span>');
        }
        if (unlockSheetsCount > 0) {
            total += unlockSheetsCount;
            chips.push('<span class="badge badge-success">ปลดล็อก ' + unlockSheetsCount + ' ชีต</span>');
        }
        if (globalOptions.unhideSheets && agg.hiddenSheets > 0) {
            total += agg.hiddenSheets;
            chips.push('<span class="badge badge-warn">แสดงชีตซ่อน ' + agg.hiddenSheets + '</span>');
        }
        if (globalOptions.unlockVba && agg.vbaLockedFiles > 0) {
            total += agg.vbaLockedFiles;
            chips.push('<span class="badge badge-warn">ปลดล็อก VBA ' + agg.vbaLockedFiles + '</span>');
        }
        if (valSheetsCount > 0) {
            total += valSheetsCount;
            chips.push('<span class="badge badge-info">ลบ Validation ' + valSheetsCount + ' ชีต</span>');
        }
        if (globalOptions.breakLinks && agg.totalLinks > 0) {
            total += agg.totalLinks;
            chips.push('<span class="badge badge-purple">ตัด ' + agg.totalLinks + ' ลิงก์</span>');
        }
        if (globalOptions.cleanMetadata) {
            total += sessions.length;
            chips.push('<span class="badge badge-success">ล้าง Metadata</span>');
        }

        $("previewTotalActionsBadge").textContent = total + " รายการ";
        $("liveChangePreviewChips").innerHTML = chips.length > 0
            ? chips.join("")
            : '<span style="font-size:11.5px;color:var(--text-secondary)">ยังไม่มีการแก้ไขเพิ่มเติม</span>';
    }

    function renderExecutionLog() {
        if (!lastExecSummary || !lastExecSummary.logs || lastExecSummary.logs.length === 0) {
            $("processLogBox").classList.add("hidden");
            return;
        }
        $("outputFileNameBadge").textContent = lastExecSummary.badgeText || "";
        $("processLogList").innerHTML = lastExecSummary.logs
            .map((line) => `<li><span style="color:#34D399;margin-right:8px">&gt;</span>${escapeHtml(line)}</li>`)
            .join("");
        $("processLogBox").classList.remove("hidden");
    }

    /* ----------------------------------------------------------------------
       QUICK SHEET DATA PREVIEW MODAL (Wide / Fullscreen, 200x50)
       ---------------------------------------------------------------------- */
    async function openSheetPreview(sIdx, sheetIdx) {
        const s = sessions[sIdx];
        if (!s || !s.sheets[sheetIdx]) return;

        previewTarget = { sIdx, sheetIdx };
        const sheet = s.sheets[sheetIdx];

        $("previewModalEyebrow").textContent = "QUICK SHEET PEEK (READ-ONLY) • " + s.fileName;
        $("previewModalTitle").textContent = sheet.name;
        const badges = [];
        if (sheet.isLocked) badges.push('<span class="badge badge-danger">LOCKED</span>');
        if (sheet.state === "veryHidden") badges.push('<span class="badge badge-purple">VERY HIDDEN</span>');
        else if (sheet.state === "hidden") badges.push('<span class="badge badge-warn">HIDDEN</span>');
        $("previewModalBadges").innerHTML = badges.join("");
        $("previewModalMeta").textContent = "กำลังโหลดข้อมูลตาราง...";
        $("previewModalGridWrap").innerHTML = `<div style="padding:48px;text-align:center;color:var(--text-secondary)"><div class="spinner" style="margin:0 auto 12px"></div><div>กำลังอ่านข้อมูลชีต "${escapeHtml(sheet.name)}"...</div></div>`;
        syncPreviewUnlockBtn(sheet);

        $("sheetPreviewModal").classList.remove("hidden");

        try {
            const data = await engine.previewSheetData(s, sheet.name, 200, 50);
            if (data.totalRows === 0) {
                $("previewModalMeta").textContent = "ชีตว่างเปล่า (0 แถว)";
                $("previewModalGridWrap").innerHTML = `<div style="padding:48px;text-align:center;color:var(--text-secondary)">ไม่พบข้อมูลเซลล์ในชีตนี้</div>`;
                return;
            }

            $("previewModalMeta").textContent =
                "ขนาดข้อมูลทั้งหมด " + data.totalRows + " แถว × " + data.totalCols + " คอลัมน์" +
                (data.truncatedRows || data.truncatedCols ? " (แสดงตัวอย่าง 200×50 แรก)" : " (แสดงครบทุกแถวและคอลัมน์)");

            let ths = `<th class="row-num-col">#</th>`;
            for (let c = 0; c < data.displayCols; c++) {
                ths += `<th>${colIndexToLetter(c)}</th>`;
            }

            const trs = data.rows.map((row, rIdx) => {
                const tds = row.map((cell) => `<td title="${escapeHtml(cell)}">${escapeHtml(cell)}</td>`).join("");
                return `<tr><td class="row-num-col">${rIdx + 1}</td>${tds}</tr>`;
            }).join("");

            $("previewModalGridWrap").innerHTML = `
                <table class="xl-grid-table">
                    <thead><tr>${ths}</tr></thead>
                    <tbody>${trs}</tbody>
                </table>
            `;
        } catch (err) {
            $("previewModalMeta").textContent = "ไม่สามารถอ่านพรีวิวได้";
            $("previewModalGridWrap").innerHTML = `<div style="padding:36px;text-align:center;color:var(--color-danger)">${escapeHtml(err.message || "เกิดข้อผิดพลาดในการอ่านชีต")}</div>`;
        }
    }

    function syncPreviewUnlockBtn(sheet) {
        const btn = $("btnPreviewToggleUnlock");
        if (!btn || !sheet) return;
        btn.textContent = sheet.unlockChecked ? "เลือกปลดล็อกชีตนี้แล้ว ✓" : "เลือกปลดล็อกชีตนี้";
        btn.className = "btn btn-sm " + (sheet.unlockChecked ? "btn-tool" : "btn-secondary");
    }

    function closeSheetPreview() {
        $("sheetPreviewModal").classList.add("hidden");
        previewTarget = { sIdx: -1, sheetIdx: -1 };
    }

    /* ----------------------------------------------------------------------
       PRESETS & EXPORT ACTIONS (Single File or Batch ZIP)
       ---------------------------------------------------------------------- */
    function applyPreset(mode) {
        if (sessions.length === 0) return;
        const agg = getAggregates();

        globalOptions.unlockWorkbook = true;
        globalOptions.unhideSheets = true;
        globalOptions.unlockVba = agg.vbaLockedFiles > 0;
        sessions.forEach((s) => {
            s.sheets.forEach((sh) => { sh.unlockChecked = true; });
        });

        if (mode === "privacy") {
            globalOptions.breakLinks = agg.totalLinks > 0;
            globalOptions.cleanMetadata = true;
            Core.utils.showToast("ใช้ Preset: ส่งต่อปลอดภัย กับทุกไฟล์ในรายการ", "success");
        } else {
            Core.utils.showToast("ใช้ Preset: ปลดล็อกครบทุกไฟล์ + สมุดงาน + VBA", "success");
        }
        renderAll();
    }

    async function exportSingleSession(sIdx) {
        const s = sessions[sIdx];
        if (!s || isExporting) return;

        syncGlobalOptionsToSessions();
        isExporting = true;
        $("processDownloadBtn").disabled = true;
        Core.utils.setLoading(true, 'กำลังปลดล็อก "' + s.fileName + '"...');

        try {
            const res = await engine.buildOutput(s);
            s.lastLogs = res.logs;
            s.lastOutName = res.outName;
            lastExecSummary = { badgeText: res.outName, logs: res.logs };
            Core.utils.downloadBlob(res.blob, res.outName);
            renderExecutionLog();
            Core.utils.showToast('ดาวน์โหลด "' + res.outName + '" สำเร็จแล้ว', "success");
        } catch (err) {
            console.error("Export Error:", err);
            showError("เกิดข้อผิดพลาดระหว่างสร้างไฟล์: " + (err.message || "Unknown error"));
        } finally {
            isExporting = false;
            $("processDownloadBtn").disabled = false;
            Core.utils.setLoading(false);
        }
    }

    async function exportBatchZip() {
        if (sessions.length === 0 || isExporting) return;

        syncGlobalOptionsToSessions();
        isExporting = true;
        $("processDownloadBtn").disabled = true;
        Core.utils.setLoading(true, "กำลังปลดล็อกและรวมไฟล์ทั้งหมด " + sessions.length + " ไฟล์เป็น .ZIP...");

        try {
            const res = await engine.buildBatchZip(sessions);
            const combinedLogs = [];
            sessions.forEach((s, idx) => {
                combinedLogs.push("[" + pad2(idx + 1) + "] " + (s.lastOutName || s.fileName) + " — " + (s.lastLogs ? s.lastLogs.join(" • ") : "สำเร็จ"));
            });
            lastExecSummary = { badgeText: res.outName, logs: combinedLogs };
            Core.utils.downloadBlob(res.blob, res.outName);
            renderExecutionLog();
            Core.utils.showToast("ดาวน์โหลดชุดไฟล์ปลดล็อก " + res.count + " ไฟล์ (.ZIP) สำเร็จแล้ว", "success");
        } catch (err) {
            console.error("Batch Export Error:", err);
            showError("เกิดข้อผิดพลาดระหว่างสร้างไฟล์ ZIP: " + (err.message || "Unknown error"));
        } finally {
            isExporting = false;
            $("processDownloadBtn").disabled = false;
            Core.utils.setLoading(false);
        }
    }

    async function handlePrimaryExport() {
        if (sessions.length === 0) return;
        if (sessions.length === 1) {
            await exportSingleSession(0);
        } else {
            await exportBatchZip();
        }
    }

    /* ----------------------------------------------------------------------
       EVENT BINDINGS
       ---------------------------------------------------------------------- */
    function bindEvents() {
        $("btnLandingOpen").addEventListener("click", (e) => { e.stopPropagation(); openFilePicker(); });
        $("btnLandingSample").addEventListener("click", (e) => { e.stopPropagation(); loadSampleDemo(); });
        $("btnAddFiles").addEventListener("click", openFilePicker);
        $("btnResetAll").addEventListener("click", resetAll);
        $("btnCloseError").addEventListener("click", hideError);
        $("btnCloseExecLog").addEventListener("click", () => {
            lastExecSummary = null;
            $("processLogBox").classList.add("hidden");
        });

        $("dropzone").addEventListener("click", openFilePicker);
        $("dropzone").addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openFilePicker(); }
        });

        $("fileInput").addEventListener("change", (e) => {
            if (e.target.files && e.target.files.length > 0) ingestFiles(e.target.files);
        });

        // Full-Window Drag-and-Drop
        global.addEventListener("dragenter", (e) => {
            if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) {
                dragDepth++;
                $("globalDropOverlay").classList.remove("hidden");
                $("dropzone").classList.add("is-dragover");
            }
        });
        global.addEventListener("dragover", (e) => e.preventDefault());
        global.addEventListener("dragleave", () => {
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0) {
                $("globalDropOverlay").classList.add("hidden");
                $("dropzone").classList.remove("is-dragover");
            }
        });
        global.addEventListener("drop", (e) => {
            e.preventDefault();
            dragDepth = 0;
            $("globalDropOverlay").classList.add("hidden");
            $("dropzone").classList.remove("is-dragover");
            if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                ingestFiles(e.dataTransfer.files);
            }
        });

        // Stat card quick jump
        document.querySelectorAll("[data-stat-jump]").forEach((card) => {
            card.addEventListener("click", () => {
                const target = card.getAttribute("data-stat-jump");
                if (target === "audit") {
                    activeTab = "audit";
                } else {
                    activeTab = "worksheets";
                    sheetFilter = target;
                }
                renderTabsState();
                if (activeTab === "worksheets") renderWorksheetsTable();
            });
        });

        // Main 3 Tabs
        document.querySelectorAll(".seg-tab-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                activeTab = btn.getAttribute("data-tab") || "worksheets";
                renderTabsState();
            });
        });

        // Worksheet filter pills & search
        document.querySelectorAll(".filter-pill").forEach((pill) => {
            pill.addEventListener("click", () => {
                sheetFilter = pill.getAttribute("data-filter") || "all";
                renderTabsState();
                renderWorksheetsTable();
            });
        });

        $("sheetSearchInput").addEventListener("input", () => {
            renderWorksheetsTable();
        });

        // Table actions: Quick Sheet Peek, Per-File Download, Remove File
        $("sheetTableBody").addEventListener("click", (e) => {
            const peekBtn = e.target.closest("[data-peek-sheet]");
            if (peekBtn) {
                const sIdx = Number(peekBtn.getAttribute("data-peek-sidx"));
                const shIdx = Number(peekBtn.getAttribute("data-peek-sheet"));
                openSheetPreview(sIdx, shIdx);
                return;
            }
            const dlBtn = e.target.closest("[data-download-session]");
            if (dlBtn) {
                exportSingleSession(Number(dlBtn.getAttribute("data-download-session")));
                return;
            }
            const remBtn = e.target.closest("[data-remove-session]");
            if (remBtn) {
                removeSessionAt(Number(remBtn.getAttribute("data-remove-session")));
            }
        });

        // Table checkboxes
        $("sheetTableBody").addEventListener("change", (e) => {
            const input = e.target.closest("input[data-act]");
            if (!input) return;
            const sIdx = Number(input.getAttribute("data-sidx"));
            const idx = Number(input.getAttribute("data-idx"));
            const act = input.getAttribute("data-act");
            const s = sessions[sIdx];
            if (!s || !s.sheets[idx]) return;
            if (act === "unlock") s.sheets[idx].unlockChecked = input.checked;
            if (act === "val") s.sheets[idx].removeValidationChecked = input.checked;
            renderWorksheetsTable();
            syncLiveChips();
        });

        // Toggle all sheets across ALL files
        $("btnToggleAllUnlock").addEventListener("click", () => {
            const allSheets = sessions.flatMap((s) => s.sheets);
            if (allSheets.length === 0) return;
            const target = !allSheets.every((sh) => sh.unlockChecked);
            allSheets.forEach((sh) => { sh.unlockChecked = target; });
            renderWorksheetsTable();
            syncLiveChips();
        });

        $("btnToggleAllValidation").addEventListener("click", () => {
            const allSheets = sessions.flatMap((s) => s.sheets);
            if (allSheets.length === 0) return;
            const target = !allSheets.every((sh) => sh.removeValidationChecked);
            allSheets.forEach((sh) => { sh.removeValidationChecked = target; });
            renderWorksheetsTable();
            syncLiveChips();
        });

        // Inspector Presets, Global Switches & Output Name
        $("btnPresetFull").addEventListener("click", () => applyPreset("full"));
        $("btnPresetPrivacy").addEventListener("click", () => applyPreset("privacy"));

        const switchMap = [
            ["optWorkbookUnlock", "unlockWorkbook"],
            ["optUnhideSheets", "unhideSheets"],
            ["optUnlockVba", "unlockVba"],
            ["optBreakLinks", "breakLinks"],
            ["optCleanMetadata", "cleanMetadata"]
        ];
        switchMap.forEach(([id, key]) => {
            $(id).addEventListener("change", (e) => {
                globalOptions[key] = e.target.checked;
                syncGlobalOptionsToSessions();
                syncLiveChips();
            });
        });

        $("outputNameInput").addEventListener("input", (e) => {
            if (sessions.length === 1 && sessions[0]) {
                sessions[0].outputBaseName = e.target.value;
            }
        });

        $("processDownloadBtn").addEventListener("click", handlePrimaryExport);

        // Quick Sheet Preview Modal
        $("btnTogglePreviewFullscreen").addEventListener("click", () => {
            const modal = $("sheetPreviewModal");
            const isFull = modal.classList.toggle("is-fullscreen");
            $("previewFullscreenIcon").className = isFull ? "fa-solid fa-compress" : "fa-solid fa-expand";
        });
        $("btnClosePreviewModal").addEventListener("click", closeSheetPreview);
        $("btnClosePreviewFooter").addEventListener("click", closeSheetPreview);
        $("sheetPreviewModal").addEventListener("click", (e) => {
            if (e.target === $("sheetPreviewModal")) closeSheetPreview();
        });
        $("btnPreviewToggleUnlock").addEventListener("click", () => {
            const s = sessions[previewTarget.sIdx];
            if (!s || !s.sheets[previewTarget.sheetIdx]) return;
            const sh = s.sheets[previewTarget.sheetIdx];
            sh.unlockChecked = !sh.unlockChecked;
            syncPreviewUnlockBtn(sh);
            renderWorksheetsTable();
            syncLiveChips();
        });

        global.addEventListener("keydown", (e) => {
            if (e.key === "Escape") closeSheetPreview();
        });
    }

    function init() {
        bindEvents();
        if (Core.cdn) Core.cdn.ensureJSZip().catch(() => {});
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(window);
