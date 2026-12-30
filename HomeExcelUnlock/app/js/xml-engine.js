/* ==========================================================================
   HOMEEXCELUNLOCK v3.0 — NON-DESTRUCTIVE OPENXML & SPREADSHEET ENGINE
   100% Client-Side:
   - Non-destructive export (clones original ArrayBuffer on every build)
   - Repair-free OpenXML cleanup ([Content_Types].xml, calcChain.xml, protectedRanges)
   - VBA Macro project detection & binary password unlock (DPB= -> DPx=)
   - Quick Sheet Data Preview (lazy SheetJS table peek for locked/hidden sheets)
   - ZIP Structure & Bloat Audit + External Link target extraction
   - Multi-File Batch ZIP export + realistic Sample .XLSM generator
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.ExcelStudio = global.ExcelStudio || {});

    const SUPPORTED_EXTENSIONS = new Set([
        ".xlsx", ".xlsm", ".xlsb", ".xltx", ".xltm", ".xlam",
        ".xls", ".ods", ".csv", ".xml"
    ]);

    const DIRECT_XML_EXTENSIONS = new Set([
        ".xlsx", ".xlsm", ".xltx", ".xltm", ".xlam"
    ]);

    function getFileExtension(filename) {
        const name = String(filename || "").toLowerCase();
        const dotIdx = name.lastIndexOf(".");
        return dotIdx >= 0 ? name.slice(dotIdx) : "";
    }

    function getBaseName(filename) {
        const name = String(filename || "workbook");
        const dotIdx = name.lastIndexOf(".");
        return dotIdx > 0 ? name.slice(0, dotIdx) : name;
    }

    function parseXmlStrict(xmlStr, label) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(xmlStr, "application/xml");
        const parserError = doc.getElementsByTagName("parsererror");
        if (parserError && parserError.length > 0) {
            throw new Error("โครงสร้าง XML ของ " + label + " ไม่สมบูรณ์หรือไม่ถูกต้อง");
        }
        return doc;
    }

    function getTagLocalName(el) {
        if (!el) return "";
        if (el.localName) return el.localName;
        const raw = String(el.nodeName || el.tagName || "");
        const idx = raw.indexOf(":");
        return idx >= 0 ? raw.slice(idx + 1) : raw;
    }

    function normalizeZipPath(rawPath) {
        return String(rawPath || "")
            .replace(/\\/g, "/")
            .replace(/^\/+/, "")
            .replace(/^\.\//, "");
    }

    function findZipEntryCaseInsensitive(zip, targetPath) {
        if (!zip || !targetPath) return null;
        const normalizedTarget = normalizeZipPath(targetPath).toLowerCase();
        let matched = null;

        zip.forEach((relativePath, entryObj) => {
            if (!matched && !entryObj.dir && normalizeZipPath(relativePath).toLowerCase() === normalizedTarget) {
                matched = { path: relativePath, entry: entryObj };
            }
        });

        if (matched) return matched;

        const withXl = normalizedTarget.startsWith("xl/") ? normalizedTarget : "xl/" + normalizedTarget;
        zip.forEach((relativePath, entryObj) => {
            if (!matched && !entryObj.dir && normalizeZipPath(relativePath).toLowerCase() === withXl) {
                matched = { path: relativePath, entry: entryObj };
            }
        });

        return matched;
    }

    function normalizeRelsTarget(rawTarget) {
        const clean = normalizeZipPath(rawTarget);
        if (!clean) return "";
        if (/^xl\//i.test(clean)) return clean;
        return "xl/" + clean;
    }

    function resolveSheetXmlPath(zip, rId, rIdToTarget, fallbackIndex) {
        if (rId && rIdToTarget[rId]) return rIdToTarget[rId];
        const candidates = [
            "xl/worksheets/sheet" + fallbackIndex + ".xml",
            "xl/worksheets/sheet" + fallbackIndex + ".XML"
        ];
        for (let i = 0; i < candidates.length; i++) {
            if (zip && findZipEntryCaseInsensitive(zip, candidates[i])) return candidates[i];
        }
        return "xl/worksheets/sheet" + fallbackIndex + ".xml";
    }

    function removeElementsByLocalName(root, localName) {
        if (!root) return 0;
        const targetLower = String(localName || "").toLowerCase();
        const all = Array.from(root.getElementsByTagName("*"));
        let removed = 0;
        all.forEach((el) => {
            if (getTagLocalName(el).toLowerCase() === targetLower && el.parentNode) {
                el.parentNode.removeChild(el);
                removed++;
            }
        });
        return removed;
    }

    function countElementsByLocalName(root, localName) {
        if (!root) return 0;
        const targetLower = String(localName || "").toLowerCase();
        return Array.from(root.getElementsByTagName("*"))
            .filter((el) => getTagLocalName(el).toLowerCase() === targetLower).length;
    }

    function getFirstElementTextByLocalNames(root, candidateNames) {
        if (!root || !Array.isArray(candidateNames)) return "";
        const all = Array.from(root.getElementsByTagName("*"));
        for (let i = 0; i < candidateNames.length; i++) {
            const lowerTarget = String(candidateNames[i]).toLowerCase();
            const found = all.find((el) => {
                const local = getTagLocalName(el).toLowerCase();
                const node = String(el.nodeName || "").toLowerCase();
                return local === lowerTarget || node === lowerTarget || node.endsWith(":" + lowerTarget);
            });
            if (found && (found.textContent || "").trim() !== "") {
                return (found.textContent || "").trim();
            }
        }
        return "";
    }

    function clearElementsTextByLocalNames(root, candidateNames) {
        if (!root || !Array.isArray(candidateNames)) return 0;
        const lowerTargets = new Set(candidateNames.map((n) => String(n).toLowerCase()));
        const all = Array.from(root.getElementsByTagName("*"));
        let cleared = 0;
        all.forEach((el) => {
            const local = getTagLocalName(el).toLowerCase();
            const node = String(el.nodeName || "").toLowerCase();
            const matched = lowerTargets.has(local) || Array.from(lowerTargets).some((t) => node.endsWith(":" + t));
            if (matched && (el.textContent || "").length > 0) {
                el.textContent = "";
                cleared++;
            }
        });
        return cleared;
    }

    function formatModifiedDate(rawDateStr) {
        const clean = String(rawDateStr || "").trim();
        if (!clean) return "";
        const parsed = new Date(clean);
        if (!Number.isNaN(parsed.getTime())) {
            try {
                return parsed.toLocaleString("th-TH", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                });
            } catch (_) {}
        }
        return clean.replace("T", " ").replace("Z", "");
    }

    /* ----------------------------------------------------------------------
       VBA BINARY LOCK DETECTION & PATCH (DPB=" -> DPx=")
       ---------------------------------------------------------------------- */
    function findAsciiSequence(bytes, str) {
        const pat = [];
        for (let i = 0; i < str.length; i++) pat.push(str.charCodeAt(i));
        const limit = bytes.length - pat.length;
        for (let i = 0; i <= limit; i++) {
            let match = true;
            for (let j = 0; j < pat.length; j++) {
                if (bytes[i + j] !== pat[j]) { match = false; break; }
            }
            if (match) return i;
        }
        return -1;
    }

    function patchVbaPasswordBytes(bytes) {
        const copy = new Uint8Array(bytes);
        let patchedCount = 0;
        const pat = [0x44, 0x50, 0x42, 0x3D, 0x22]; // DPB="
        const limit = copy.length - pat.length;
        for (let i = 0; i <= limit; i++) {
            if (copy[i] === pat[0] && copy[i + 1] === pat[1] && copy[i + 2] === pat[2] && copy[i + 3] === pat[3] && copy[i + 4] === pat[4]) {
                copy[i + 2] = 0x78; // 'B' -> 'x' (DPx=")
                patchedCount++;
            }
        }
        return { bytes: copy, patchedCount };
    }

    function classifyZipEntry(path) {
        const p = path.toLowerCase();
        if (p.includes("xl/worksheets/")) return "Worksheets";
        if (p.includes("xl/media/")) return "Media & Images";
        if (p.includes("vbaproject")) return "VBA Macro";
        if (p.includes("externallinks")) return "External Links";
        if (p.includes("sharedstrings") || p.includes("styles.xml") || p.includes("theme/")) return "Styles & Strings";
        if (p.includes("docprops/")) return "Metadata";
        if (p.includes("pivot") || p.includes("charts/") || p.includes("drawings/")) return "Charts & Pivot";
        return "Core XML";
    }

    /* ----------------------------------------------------------------------
       REALISTIC SAMPLE WORKBOOK GENERATOR (.XLSM with Data, Locks, VBA, Links)
       ---------------------------------------------------------------------- */
    async function createSampleFile() {
        await global.CleverCore.cdn.ensureJSZip();
        const zip = new global.JSZip();

        zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/externalLinks/externalLink1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml"/>
  <Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`);

        zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`);

        zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLink" Target="externalLinks/externalLink1.xml"/>
  <Relationship Id="rId5" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/>
</Relationships>`);

        zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <workbookProtection lockStructure="1" lockWindows="1"/>
  <fileSharing readOnlyRecommended="1"/>
  <sheets>
    <sheet name="Summary_Report" sheetId="1" r:id="rId1"/>
    <sheet name="Hidden_Cost_Sheet" sheetId="2" state="hidden" r:id="rId2"/>
    <sheet name="VeryHidden_Config" sheetId="3" state="veryHidden" r:id="rId3"/>
  </sheets>
  <externalReferences>
    <externalReference r:id="rId4"/>
  </externalReferences>
</workbook>`);

        zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>Department</t></is></c>
      <c r="B1" t="inlineStr"><is><t>Q1 Budget (THB)</t></is></c>
      <c r="C1" t="inlineStr"><is><t>Actual (THB)</t></is></c>
      <c r="D1" t="inlineStr"><is><t>Status</t></is></c>
    </row>
    <row r="2">
      <c r="A2" t="inlineStr"><is><t>Design &amp; Creative</t></is></c>
      <c r="B2"><v>450000</v></c>
      <c r="C2"><v>418500</v></c>
      <c r="D2" t="inlineStr"><is><t>Approved</t></is></c>
    </row>
    <row r="3">
      <c r="A3" t="inlineStr"><is><t>Engineering Lab</t></is></c>
      <c r="B3"><v>820000</v></c>
      <c r="C3"><v>795200</v></c>
      <c r="D3" t="inlineStr"><is><t>Locked Review</t></is></c>
    </row>
    <row r="4">
      <c r="A4" t="inlineStr"><is><t>Operations</t></is></c>
      <c r="B4"><v>310000</v></c>
      <c r="C4"><v>302900</v></c>
      <c r="D4" t="inlineStr"><is><t>Approved</t></is></c>
    </row>
  </sheetData>
  <sheetProtection sheet="1" objects="1" scenarios="1"/>
  <protectedRanges>
    <protectedRange name="BudgetEditRange" sqref="B2:C4"/>
  </protectedRanges>
  <dataValidations count="2">
    <dataValidation type="list" allowBlank="1" sqref="D2:D20"/>
    <dataValidation type="whole" allowBlank="1" sqref="B2:C20"/>
  </dataValidations>
</worksheet>`);

        zip.file("xl/worksheets/sheet2.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>SKU Code</t></is></c>
      <c r="B1" t="inlineStr"><is><t>Unit Cost (Internal)</t></is></c>
      <c r="C1" t="inlineStr"><is><t>Margin %</t></is></c>
    </row>
    <row r="2">
      <c r="A2" t="inlineStr"><is><t>CT-PRO-01</t></is></c>
      <c r="B2"><v>1240</v></c>
      <c r="C2"><v>38.5</v></c>
    </row>
    <row r="3">
      <c r="A3" t="inlineStr"><is><t>CT-PRO-02</t></is></c>
      <c r="B3"><v>2890</v></c>
      <c r="C3"><v>42.0</v></c>
    </row>
  </sheetData>
  <sheetProtection sheet="1"/>
</worksheet>`);

        zip.file("xl/worksheets/sheet3.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>Config Key</t></is></c>
      <c r="B1" t="inlineStr"><is><t>Value</t></is></c>
      <c r="C1" t="inlineStr"><is><t>Note</t></is></c>
    </row>
    <row r="2">
      <c r="A2" t="inlineStr"><is><t>TAX_RATE</t></is></c>
      <c r="B2"><v>0.07</v></c>
      <c r="C2" t="inlineStr"><is><t>VeryHidden system parameter</t></is></c>
    </row>
    <row r="3">
      <c r="A3" t="inlineStr"><is><t>APPROVAL_LIMIT</t></is></c>
      <c r="B3"><v>500000</v></c>
      <c r="C3" t="inlineStr"><is><t>Requires Director Sign-off</t></is></c>
    </row>
  </sheetData>
</worksheet>`);

        zip.file("xl/externalLinks/externalLink1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<externalLink xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <externalBook r:id="rId1"/>
</externalLink>`);

        zip.file("xl/externalLinks/_rels/externalLink1.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLinkPath" Target="file:///C:/Finance/Q4_Master_Prices.xlsx" TargetMode="External"/>
</Relationships>`);

        zip.file("xl/calcChain.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><calcChain xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>`);

        // Demo VBA Project binary stub containing standard locked DPB= header
        zip.file("xl/vbaProject.bin", 'ID="{00000000-0000-0000-0000-000000000000}"\r\nName="VBAProject"\r\nCMG="12345678"\r\nDPB="9876543210ABCDEF"\r\nGC="AABBCCDD"\r\n');

        zip.file("docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/">
  <dc:creator>Somchai Studio</dc:creator>
  <cp:lastModifiedBy>Finance Reviewer</cp:lastModifiedBy>
  <dcterms:modified>2026-12-03T08:30:00Z</dcterms:modified>
  <cp:revision>4</cp:revision>
</cp:coreProperties>`);

        zip.file("docProps/app.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Microsoft Excel</Application>
  <Company>Clever Tensai Lab</Company>
</Properties>`);

        const blob = await zip.generateAsync({
            type: "blob",
            mimeType: "application/vnd.ms-excel.sheet.macroEnabled.12"
        });
        return new File([blob], "Sample_Locked_Budget.xlsm", {
            type: "application/vnd.ms-excel.sheet.macroEnabled.12"
        });
    }

    /* ----------------------------------------------------------------------
       INSPECT WORKBOOK (Non-Destructive: keeps raw arrayBuffer intact)
       ---------------------------------------------------------------------- */
    async function inspectFile(file) {
        const fileName = file.name;
        const ext = getFileExtension(fileName);

        if (!SUPPORTED_EXTENSIONS.has(ext)) {
            throw new Error("ไม่รองรับนามสกุลไฟล์นี้ กรุณาเลือกไฟล์ .xlsx, .xlsm, .xlsb, .xltx, .xltm, .xlam, .xls, .ods, .csv หรือ .xml");
        }

        const arrayBuffer = await file.arrayBuffer();
        const headerBytes = new Uint8Array(arrayBuffer.slice(0, 8));
        const isZipContainer = headerBytes[0] === 0x50 && headerBytes[1] === 0x4B;
        const isOle2Compound =
            headerBytes[0] === 0xD0 && headerBytes[1] === 0xCF &&
            headerBytes[2] === 0x11 && headerBytes[3] === 0xE0;

        if (!isZipContainer && ext !== ".xls" && ext !== ".csv" && ext !== ".xml") {
            throw new Error("ไฟล์ " + ext.toUpperCase() + " นี้ถูกเข้ารหัสป้องกันการเปิดไฟล์ (Password to Open / Encryption) หรือไม่เป็นโครงสร้างที่รองรับ จึงไม่สามารถอ่านโครงสร้างในเบราว์เซอร์ได้");
        }

        const baseName = getBaseName(fileName);

        // 1. Direct OpenXML path
        if (isZipContainer && DIRECT_XML_EXTENSIONS.has(ext)) {
            await global.CleverCore.cdn.ensureJSZip();
            const zip = await global.JSZip.loadAsync(arrayBuffer);
            const workbookFound = findZipEntryCaseInsensitive(zip, "xl/workbook.xml");
            if (!workbookFound) {
                throw new Error("ไม่พบไฟล์ xl/workbook.xml ภายในโครงสร้างไฟล์ Excel");
            }

            const workbookXmlStr = await workbookFound.entry.async("string");
            const workbookDoc = parseXmlStrict(workbookXmlStr, workbookFound.path);

            const hasWorkbookProtection = countElementsByLocalName(workbookDoc, "workbookProtection") > 0;
            const hasFileSharing = countElementsByLocalName(workbookDoc, "fileSharing") > 0;

            const relsFound = findZipEntryCaseInsensitive(zip, "xl/_rels/workbook.xml.rels");
            const rIdToTarget = {};
            if (relsFound) {
                const relsXmlStr = await relsFound.entry.async("string");
                const relsDoc = parseXmlStrict(relsXmlStr, relsFound.path);
                Array.from(relsDoc.getElementsByTagName("*"))
                    .filter((el) => getTagLocalName(el).toLowerCase() === "relationship")
                    .forEach((relEl) => {
                        const relId = relEl.getAttribute("Id");
                        const target = relEl.getAttribute("Target");
                        if (relId && target) rIdToTarget[relId] = normalizeRelsTarget(target);
                    });
            }

            const sheetElements = Array.from(workbookDoc.getElementsByTagName("*"))
                .filter((el) => getTagLocalName(el).toLowerCase() === "sheet");
            const sheets = [];

            for (let i = 0; i < sheetElements.length; i++) {
                const sheetEl = sheetElements[i];
                const name = sheetEl.getAttribute("name") || ("Sheet " + (i + 1));
                const rId = sheetEl.getAttribute("r:id") ||
                    sheetEl.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || "";
                const state = sheetEl.getAttribute("state") || "visible";
                const xmlPath = resolveSheetXmlPath(zip, rId, rIdToTarget, i + 1);

                let isLocked = false;
                let protectedRangesCount = 0;
                let validationCount = 0;
                const sheetFound = findZipEntryCaseInsensitive(zip, xmlPath);
                if (sheetFound) {
                    const sheetXml = await sheetFound.entry.async("string");
                    const sheetDoc = parseXmlStrict(sheetXml, sheetFound.path);
                    isLocked = countElementsByLocalName(sheetDoc, "sheetProtection") > 0;
                    protectedRangesCount = countElementsByLocalName(sheetDoc, "protectedRange");
                    validationCount = countElementsByLocalName(sheetDoc, "dataValidation");
                }

                sheets.push({
                    index: i + 1,
                    name,
                    xmlPath,
                    rId,
                    state,
                    isLocked,
                    protectedRangesCount,
                    validationCount,
                    unlockChecked: isLocked || protectedRangesCount > 0,
                    removeValidationChecked: false
                });
            }

            // External links + extract target URLs/filenames from .rels
            const externalLinkPaths = [];
            const externalLinkDetails = [];
            zip.forEach((relativePath, entryObj) => {
                if (!entryObj.dir && /^xl\/externalLinks\//i.test(relativePath)) {
                    externalLinkPaths.push(relativePath);
                }
            });

            for (let i = 0; i < externalLinkPaths.length; i++) {
                const p = externalLinkPaths[i];
                if (!p.toLowerCase().endsWith(".xml")) continue;
                const relPath = p.replace(/^(xl\/externalLinks\/)([^/]+)$/i, "$1_rels/$2.rels");
                const relFound = findZipEntryCaseInsensitive(zip, relPath);
                let targetUri = "";
                if (relFound) {
                    try {
                        const relDoc = parseXmlStrict(await relFound.entry.async("string"), relFound.path);
                        const relNodes = Array.from(relDoc.getElementsByTagName("*"))
                            .filter((el) => getTagLocalName(el).toLowerCase() === "relationship");
                        if (relNodes.length > 0) {
                            targetUri = decodeURIComponent(relNodes[0].getAttribute("Target") || "");
                        }
                    } catch (_) {}
                }
                externalLinkDetails.push({ path: p, target: targetUri || p });
            }

            // VBA Project detection & password lock scan
            let hasVbaProject = false;
            let isVbaLocked = false;
            let vbaPath = "";
            const vbaFound = findZipEntryCaseInsensitive(zip, "xl/vbaProject.bin");
            if (vbaFound) {
                hasVbaProject = true;
                vbaPath = vbaFound.path;
                const vbaBytes = await vbaFound.entry.async("uint8array");
                isVbaLocked = findAsciiSequence(vbaBytes, 'DPB="') >= 0;
            }

            // Structure & Bloat Audit
            const entries = [];
            const categoryTotals = {};
            let totalUncompressed = 0;
            let totalCompressed = 0;

            zip.forEach((relativePath, entryObj) => {
                if (entryObj.dir) return;
                const data = entryObj._data || {};
                const uncomp = Number(data.uncompressedSize) || 0;
                const comp = Number(data.compressedSize) || 0;
                const cat = classifyZipEntry(relativePath);
                totalUncompressed += uncomp;
                totalCompressed += comp;
                categoryTotals[cat] = (categoryTotals[cat] || 0) + uncomp;
                entries.push({ path: relativePath, category: cat, uncompressedSize: uncomp, compressedSize: comp });
            });

            entries.sort((a, b) => b.uncompressedSize - a.uncompressedSize);

            // Metadata
            let creator = "", lastModifiedBy = "", modifiedRaw = "", modifiedDisplay = "";
            let revision = "", company = "", application = "";
            let hasCoreXml = false, hasAppXml = false;

            const coreFound = findZipEntryCaseInsensitive(zip, "docProps/core.xml");
            if (coreFound) {
                hasCoreXml = true;
                const coreDoc = parseXmlStrict(await coreFound.entry.async("string"), coreFound.path);
                creator = getFirstElementTextByLocalNames(coreDoc, ["creator"]);
                lastModifiedBy = getFirstElementTextByLocalNames(coreDoc, ["lastModifiedBy"]);
                modifiedRaw = getFirstElementTextByLocalNames(coreDoc, ["modified"]);
                modifiedDisplay = formatModifiedDate(modifiedRaw);
                revision = getFirstElementTextByLocalNames(coreDoc, ["revision"]);
            }

            const appFound = findZipEntryCaseInsensitive(zip, "docProps/app.xml");
            if (appFound) {
                hasAppXml = true;
                const appDoc = parseXmlStrict(await appFound.entry.async("string"), appFound.path);
                company = getFirstElementTextByLocalNames(appDoc, ["Company", "company"]);
                application = getFirstElementTextByLocalNames(appDoc, ["Application", "application"]);
            }

            return {
                id: "xl_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
                engineMode: "openxml-xml",
                file,
                arrayBuffer,
                fileName,
                outputBaseName: baseName + "_unlocked",
                outputExt: ext || ".xlsx",
                fileSize: file.size,
                ext,
                sheets,
                hasWorkbookProtection,
                hasFileSharing,
                hasVbaProject,
                isVbaLocked,
                vbaPath,
                externalLinkPaths,
                externalLinkDetails,
                structureAudit: {
                    entryCount: entries.length,
                    totalUncompressed,
                    totalCompressed,
                    topEntries: entries.slice(0, 12),
                    categoryTotals
                },
                metadata: {
                    creator, lastModifiedBy, modifiedRaw, modifiedDisplay,
                    revision, company, application, hasCoreXml, hasAppXml
                },
                options: {
                    unlockWorkbook: true,
                    unhideSheets: true,
                    unlockVba: isVbaLocked,
                    breakLinks: externalLinkDetails.length > 0,
                    cleanMetadata: false
                },
                lastLogs: [],
                lastOutName: "",
                _cachedPreviewWb: null
            };
        }

        // 2. Fallback Spreadsheet path via SheetJS
        await global.CleverCore.cdn.ensureXlsx();
        const engineMode = ext === ".xlsb" ? "xlsb-binary" : "sheetjs-fallback";

        let wb;
        try {
            wb = global.XLSX.read(arrayBuffer, { type: "array" });
        } catch (_) {
            if (isOle2Compound || ext === ".xls") {
                throw new Error("ไฟล์ .XLS นี้ถูกเข้ารหัสป้องกันการเปิดไฟล์ (Password to Open / Encryption) หรือใช้รูปแบบไบนารีที่เบราว์เซอร์ถอดรหัสไม่ได้");
            }
            throw new Error("ไม่สามารถอ่านไฟล์ " + ext.toUpperCase() + " ได้ — ไฟล์อาจถูกเข้ารหัสป้องกันการเปิดไฟล์หรือเสียหาย");
        }

        const sheetNames = Array.isArray(wb.SheetNames) && wb.SheetNames.length > 0 ? wb.SheetNames : ["Sheet1"];
        const sheetMetaList = (wb.Workbook && Array.isArray(wb.Workbook.Sheets)) ? wb.Workbook.Sheets : [];
        const hasWorkbookProtection = Boolean(wb.Workbook && wb.Workbook.WBProps && wb.Workbook.WBProps.workbookProtection);

        const sheets = sheetNames.map((sName, idx) => {
            const sMeta = sheetMetaList[idx] || {};
            const stateStr = sMeta.Hidden === 2 ? "veryHidden" : (sMeta.Hidden === 1 ? "hidden" : "visible");
            const ws = wb.Sheets ? wb.Sheets[sName] : null;
            const isLocked = Boolean(ws && ws["!protect"]);

            return {
                index: idx + 1,
                name: sName,
                xmlPath: ext.replace(".", "").toUpperCase() + " Sheet #" + (idx + 1),
                rId: "",
                state: stateStr,
                isLocked,
                protectedRangesCount: 0,
                validationCount: 0,
                unlockChecked: isLocked,
                removeValidationChecked: false
            };
        });

        const props = wb.Props || {};
        return {
            id: "xl_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
            engineMode,
            file,
            arrayBuffer,
            fileName,
            outputBaseName: baseName + "_unlocked",
            outputExt: ".xlsx",
            fileSize: file.size,
            ext,
            sheets,
            hasWorkbookProtection,
            hasFileSharing: false,
            hasVbaProject: false,
            isVbaLocked: false,
            vbaPath: "",
            externalLinkPaths: [],
            externalLinkDetails: [],
            structureAudit: {
                entryCount: sheets.length,
                totalUncompressed: file.size,
                totalCompressed: file.size,
                topEntries: [],
                categoryTotals: { "Spreadsheet Binary/Text": file.size }
            },
            metadata: {
                creator: String(props.Author || "").trim(),
                lastModifiedBy: String(props.LastAuthor || "").trim(),
                modifiedRaw: props.ModifiedDate ? String(props.ModifiedDate) : "",
                modifiedDisplay: props.ModifiedDate ? formatModifiedDate(props.ModifiedDate) : "",
                revision: String(props.Revision || "").trim(),
                company: String(props.Company || "").trim(),
                application: ext === ".xlsb" ? "Excel Binary Workbook (.xlsb)" : ("Spreadsheet (" + ext.toUpperCase() + ")"),
                hasCoreXml: Boolean(props.Author || props.LastAuthor || props.ModifiedDate || props.Revision),
                hasAppXml: Boolean(props.Company)
            },
            options: {
                unlockWorkbook: true,
                unhideSheets: true,
                unlockVba: false,
                breakLinks: false,
                cleanMetadata: false
            },
            lastLogs: [],
            lastOutName: "",
            _cachedPreviewWb: wb
        };
    }

    /* ----------------------------------------------------------------------
       QUICK SHEET DATA PREVIEW (Lazy SheetJS read, non-destructive)
       ---------------------------------------------------------------------- */
    async function previewSheetData(session, sheetName, maxRows, maxCols) {
        await global.CleverCore.cdn.ensureXlsx();
        if (!session._cachedPreviewWb) {
            session._cachedPreviewWb = global.XLSX.read(session.arrayBuffer.slice(0), { type: "array" });
        }
        const wb = session._cachedPreviewWb;
        const ws = wb.Sheets && wb.Sheets[sheetName];
        if (!ws) {
            return { rows: [], totalRows: 0, totalCols: 0, truncatedRows: false, truncatedCols: false };
        }

        const aoa = global.XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false });
        const limitR = maxRows || 60;
        const limitC = maxCols || 20;

        const totalRows = aoa.length;
        let totalCols = 0;
        for (let r = 0; r < aoa.length; r++) {
            if (Array.isArray(aoa[r]) && aoa[r].length > totalCols) totalCols = aoa[r].length;
        }

        const displayCols = Math.min(Math.max(totalCols, 1), limitC);
        const sliced = aoa.slice(0, limitR).map((row) => {
            const arr = Array.isArray(row) ? row.slice(0, displayCols) : [];
            while (arr.length < displayCols) arr.push("");
            return arr;
        });

        return {
            rows: sliced,
            totalRows,
            totalCols,
            displayCols,
            truncatedRows: totalRows > limitR,
            truncatedCols: totalCols > limitC
        };
    }

    /* ----------------------------------------------------------------------
       NON-DESTRUCTIVE BUILD OUTPUT (Fresh ZIP clone on every export)
       ---------------------------------------------------------------------- */
    async function buildOutput(session) {
        const options = session.options;
        const serializer = new XMLSerializer();
        const logs = [];
        const safeBase = String(session.outputBaseName || (getBaseName(session.fileName) + "_unlocked"))
            .replace(/[\\/:*?"<>|]/g, "_")
            .trim() || "Excel_Unlocked";

        if (session.engineMode === "openxml-xml") {
            await global.CleverCore.cdn.ensureJSZip();
            // Always load fresh copy from original arrayBuffer (non-destructive!)
            const zip = await global.JSZip.loadAsync(session.arrayBuffer.slice(0));

            const workbookFound = findZipEntryCaseInsensitive(zip, "xl/workbook.xml");
            if (!workbookFound) {
                throw new Error("ไม่พบไฟล์ xl/workbook.xml สำหรับบันทึกการแก้ไข");
            }

            const workbookDoc = parseXmlStrict(await workbookFound.entry.async("string"), workbookFound.path);
            let workbookChanged = false;
            const removedPartsForContentTypes = new Set();

            if (options.unlockWorkbook) {
                if (removeElementsByLocalName(workbookDoc, "workbookProtection") > 0) {
                    workbookChanged = true;
                    logs.push("ปลดล็อกโครงสร้างสมุดงาน (<workbookProtection>) สำเร็จ");
                }
                if (removeElementsByLocalName(workbookDoc, "fileSharing") > 0) {
                    workbookChanged = true;
                    logs.push("ลบการตั้งค่า Read-Only (<fileSharing>) สำเร็จ");
                }
            }

            if (options.unhideSheets) {
                const sheetEls = Array.from(workbookDoc.getElementsByTagName("*"))
                    .filter((el) => getTagLocalName(el).toLowerCase() === "sheet");
                let unhiddenCount = 0;
                sheetEls.forEach((sheetEl) => {
                    const st = (sheetEl.getAttribute("state") || "").toLowerCase();
                    if (st === "hidden" || st === "veryhidden") {
                        sheetEl.removeAttribute("state");
                        unhiddenCount++;
                    }
                });
                if (unhiddenCount > 0) {
                    workbookChanged = true;
                    logs.push("แสดงชีตซ่อน (Hidden & VeryHidden) จำนวน " + unhiddenCount + " ชีตสำเร็จ");
                }
            }

            if (options.breakLinks && session.externalLinkPaths.length > 0) {
                if (removeElementsByLocalName(workbookDoc, "externalReferences") > 0) {
                    workbookChanged = true;
                }

                const removedTargets = new Set();
                session.externalLinkPaths.forEach((p) => {
                    removedTargets.add(p.toLowerCase());
                    removedPartsForContentTypes.add("/" + normalizeZipPath(p).toLowerCase());
                    zip.remove(p);
                    const relPath = p.replace(/^(xl\/externalLinks\/)([^/]+)$/i, "$1_rels/$2.rels");
                    const relFound = findZipEntryCaseInsensitive(zip, relPath);
                    if (relFound) zip.remove(relFound.path);
                });

                const relsFound = findZipEntryCaseInsensitive(zip, "xl/_rels/workbook.xml.rels");
                if (relsFound) {
                    const relsDoc = parseXmlStrict(await relsFound.entry.async("string"), relsFound.path);
                    let removedRels = 0;
                    Array.from(relsDoc.getElementsByTagName("*"))
                        .filter((el) => getTagLocalName(el).toLowerCase() === "relationship")
                        .forEach((relEl) => {
                            const typeAttr = (relEl.getAttribute("Type") || "").toLowerCase();
                            const targetNorm = normalizeRelsTarget(relEl.getAttribute("Target") || "").toLowerCase();
                            if (typeAttr.includes("externallink") || removedTargets.has(targetNorm)) {
                                if (relEl.parentNode) {
                                    relEl.parentNode.removeChild(relEl);
                                    removedRels++;
                                }
                            }
                        });
                    if (removedRels > 0) {
                        zip.file(relsFound.path, serializer.serializeToString(relsDoc));
                    }
                }

                // Also clean calcChain.xml so Excel recalculates cleanly without repair warning
                const calcChainFound = findZipEntryCaseInsensitive(zip, "xl/calcChain.xml");
                if (calcChainFound) {
                    zip.remove(calcChainFound.path);
                    removedPartsForContentTypes.add("/" + normalizeZipPath(calcChainFound.path).toLowerCase());
                }

                logs.push("ตัด External Links (" + session.externalLinkDetails.length + " ไฟล์) และเคลียร์ Content Types สำเร็จ");
            }

            // Clean [Content_Types].xml Overrides for any removed parts (prevents Excel Recover prompt!)
            if (removedPartsForContentTypes.size > 0) {
                const ctFound = findZipEntryCaseInsensitive(zip, "[Content_Types].xml");
                if (ctFound) {
                    const ctDoc = parseXmlStrict(await ctFound.entry.async("string"), ctFound.path);
                    let removedCt = 0;
                    Array.from(ctDoc.getElementsByTagName("*"))
                        .filter((el) => getTagLocalName(el).toLowerCase() === "override")
                        .forEach((ovEl) => {
                            const partName = (ovEl.getAttribute("PartName") || "").toLowerCase();
                            if (removedPartsForContentTypes.has(partName) || partName.includes("/xl/externallinks/")) {
                                if (ovEl.parentNode) {
                                    ovEl.parentNode.removeChild(ovEl);
                                    removedCt++;
                                }
                            }
                        });
                    if (removedCt > 0) {
                        zip.file(ctFound.path, serializer.serializeToString(ctDoc));
                    }
                }
            }

            if (workbookChanged) {
                zip.file(workbookFound.path, serializer.serializeToString(workbookDoc));
            }

            // VBA Project password unlock (DPB=" -> DPx=")
            if (options.unlockVba && session.hasVbaProject) {
                const vbaFound = findZipEntryCaseInsensitive(zip, session.vbaPath || "xl/vbaProject.bin");
                if (vbaFound) {
                    const rawBytes = await vbaFound.entry.async("uint8array");
                    const patched = patchVbaPasswordBytes(rawBytes);
                    if (patched.patchedCount > 0) {
                        zip.file(vbaFound.path, patched.bytes);
                        logs.push("ปลดล็อกรหัสผ่าน VBA Macro Project (DPB → DPx) สำเร็จ — กด Yes เมื่อเปิดใน Excel เพื่อตั้งรหัสใหม่/ล้างรหัส");
                    }
                }
            }

            // Per-worksheet unlocks (+ protectedRanges + dataValidations)
            let unlockedSheetCounter = 0;
            let removedRangesCounter = 0;
            let removedValidationCounter = 0;

            for (let i = 0; i < session.sheets.length; i++) {
                const sheet = session.sheets[i];
                const sheetFound = findZipEntryCaseInsensitive(zip, sheet.xmlPath);
                if (!sheetFound) continue;

                const sheetDoc = parseXmlStrict(await sheetFound.entry.async("string"), sheetFound.path);
                let sheetModified = false;

                if (sheet.unlockChecked) {
                    if (removeElementsByLocalName(sheetDoc, "sheetProtection") > 0) {
                        sheetModified = true;
                        unlockedSheetCounter++;
                    }
                    if (removeElementsByLocalName(sheetDoc, "protectedRanges") > 0) {
                        sheetModified = true;
                        removedRangesCounter++;
                    }
                }

                if (sheet.removeValidationChecked) {
                    if (removeElementsByLocalName(sheetDoc, "dataValidations") > 0) {
                        sheetModified = true;
                        removedValidationCounter++;
                    }
                }

                if (sheetModified) {
                    zip.file(sheetFound.path, serializer.serializeToString(sheetDoc));
                }
            }

            if (unlockedSheetCounter > 0) logs.push("ปลดล็อกการป้องกันชีตจำนวน " + unlockedSheetCounter + " ชีตสำเร็จ");
            if (removedRangesCounter > 0) logs.push("ล้างช่วงล็อกสิทธิ์แก้ไข (<protectedRanges>) ใน " + removedRangesCounter + " ชีตสำเร็จ");
            if (removedValidationCounter > 0) logs.push("ลบตัวล็อก Data Validation ใน " + removedValidationCounter + " ชีตสำเร็จ");

            if (options.cleanMetadata) {
                const coreFound = findZipEntryCaseInsensitive(zip, "docProps/core.xml");
                if (coreFound) {
                    const coreDoc = parseXmlStrict(await coreFound.entry.async("string"), coreFound.path);
                    clearElementsTextByLocalNames(coreDoc, ["creator", "lastModifiedBy"]);
                    zip.file(coreFound.path, serializer.serializeToString(coreDoc));
                }
                const appFound = findZipEntryCaseInsensitive(zip, "docProps/app.xml");
                if (appFound) {
                    const appDoc = parseXmlStrict(await appFound.entry.async("string"), appFound.path);
                    clearElementsTextByLocalNames(appDoc, ["Company", "Application"]);
                    zip.file(appFound.path, serializer.serializeToString(appDoc));
                }
                logs.push("ล้างข้อมูลส่วนตัวผู้สร้างไฟล์ (Metadata Privacy Clean) สำเร็จ");
            }

            if (logs.length === 0) {
                logs.push("ไม่มีรายการแก้ไขเพิ่มเติม — ส่งออกไฟล์โครงสร้างต้นฉบับเรียบร้อยแล้ว");
            }

            const mimeMap = {
                ".xlsm": "application/vnd.ms-excel.sheet.macroEnabled.12",
                ".xltx": "application/vnd.openxmlformats-officedocument.spreadsheetml.template",
                ".xltm": "application/vnd.ms-excel.template.macroEnabled.12",
                ".xlam": "application/vnd.ms-excel.addin.macroEnabled.12"
            };
            const mimeType = mimeMap[session.ext] || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

            const blob = await zip.generateAsync({
                type: "blob",
                mimeType,
                compression: "DEFLATE",
                compressionOptions: { level: 6 }
            });

            return { blob, outName: safeBase + (session.outputExt || ".xlsx"), logs };
        }

        // SheetJS fallback export
        await global.CleverCore.cdn.ensureXlsx();
        const wb = global.XLSX.read(session.arrayBuffer.slice(0), { type: "array" });

        if (wb.Workbook) {
            if (options.unlockWorkbook && wb.Workbook.WBProps) {
                delete wb.Workbook.WBProps.workbookProtection;
                logs.push("ล้างการป้องกันระดับสมุดงานเรียบร้อยแล้ว");
            }
            if (options.unhideSheets && Array.isArray(wb.Workbook.Sheets)) {
                let unhidden = 0;
                wb.Workbook.Sheets.forEach((sMeta) => {
                    if (sMeta && sMeta.Hidden) { sMeta.Hidden = 0; unhidden++; }
                });
                if (unhidden > 0) logs.push("แสดงชีตที่ซ่อนจำนวน " + unhidden + " ชีตสำเร็จ");
            }
        }

        let unlockedCount = 0;
        session.sheets.forEach((sheet) => {
            const ws = wb.Sheets && wb.Sheets[sheet.name];
            if (ws && sheet.unlockChecked && ws["!protect"]) {
                delete ws["!protect"];
                unlockedCount++;
            }
        });
        if (unlockedCount > 0) logs.push("ปลดล็อกการป้องกันชีตจำนวน " + unlockedCount + " ชีตสำเร็จ");

        if (options.cleanMetadata) {
            wb.Props = {};
            logs.push("ล้างข้อมูล Metadata ผู้สร้างไฟล์เรียบร้อยแล้ว");
        }

        const wbOutArray = global.XLSX.write(wb, { bookType: "xlsx", type: "array" });
        const blob = new Blob([wbOutArray], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        });
        const outName = safeBase + ".xlsx";
        logs.push("แปลงและส่งออกเป็น " + outName + " สำเร็จ");

        return { blob, outName, logs };
    }

    async function buildBatchZip(sessions) {
        await global.CleverCore.cdn.ensureJSZip();
        const bundle = new global.JSZip();
        const usedNames = new Set();
        const summary = [];

        for (let i = 0; i < sessions.length; i++) {
            const s = sessions[i];
            const res = await buildOutput(s);
            let finalName = res.outName;
            let counter = 2;
            while (usedNames.has(finalName.toLowerCase())) {
                const dot = res.outName.lastIndexOf(".");
                finalName = res.outName.slice(0, dot) + "_" + counter + res.outName.slice(dot);
                counter++;
            }
            usedNames.add(finalName.toLowerCase());
            bundle.file(finalName, res.blob);
            s.lastLogs = res.logs;
            s.lastOutName = finalName;
            summary.push(finalName);
        }

        const zipBlob = await bundle.generateAsync({
            type: "blob",
            mimeType: "application/zip",
            compression: "DEFLATE",
            compressionOptions: { level: 6 }
        });

        const dateStr = new Date().toISOString().slice(0, 10);
        return {
            blob: zipBlob,
            outName: "CLEVERTENSAI_Excel_Unlocked_" + dateStr + ".zip",
            count: summary.length
        };
    }

    NS.engine = {
        SUPPORTED_EXTENSIONS,
        DIRECT_XML_EXTENSIONS,
        createSampleFile,
        inspectFile,
        previewSheetData,
        buildOutput,
        buildBatchZip
    };
})(window);
