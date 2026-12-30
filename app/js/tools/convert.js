/* ==========================================================================
   APP/JS/TOOLS/CONVERT.JS — Full Convert to PDF & Scan Studio Module
   Features: Multi-format import (Images + Camera, DOCX via Mammoth, Excel/CSV
   via SheetJS, Text/Code/MD/HTML, PDF, Binary SHA-256 Cover Sheet), 3-file
   Thai Demo Generator, Cropper.js Scan Modal with LIVE CSS Filter Preview,
   ID Card 2-in-1 A4 layout, Certified Copy Watermark ("สำเนาถูกต้อง"),
   single PDF / multi-file ZIP export, and direct seamless handoff into the
   Unified Live Document Workspace (Edit / Crop / Compress / Split / Merge)!
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.tools = NS.tools || {};

    const A4_W = 595.28;
    const A4_H = 841.89;
    const LETTER_W = 612;
    const LETTER_H = 792;
    const ID_CARD_RATIO = 85.6 / 53.98;

    const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "svg", "ico", "gif", "bmp", "avif"]);
    const EXCEL_EXTS = new Set(["xlsx", "xls", "csv", "ods"]);
    const TEXT_EXTS = new Set([
        "txt", "md", "markdown", "html", "htm", "json", "xml", "log",
        "js", "ts", "jsx", "tsx", "py", "css", "scss", "java", "c", "cpp",
        "cs", "php", "rb", "go", "rs", "sql", "yaml", "yml", "ini", "env", "sh", "bat"
    ]);
    const CODE_EXTS = new Set([
        "json", "xml", "html", "htm", "js", "ts", "jsx", "tsx", "py",
        "css", "scss", "java", "c", "cpp", "cs", "php", "rb", "go", "rs", "sql", "yaml", "yml", "sh", "bat"
    ]);

    const CATEGORY_META = {
        image:  { label: "IMAGE", color: "#0284C7", icon: "fa-regular fa-image" },
        docx:   { label: "DOCX",  color: "#2563EB", icon: "fa-regular fa-file-word" },
        excel:  { label: "EXCEL", color: "#059669", icon: "fa-regular fa-file-excel" },
        text:   { label: "TEXT",  color: "#7C3AED", icon: "fa-regular fa-file-lines" },
        pdf:    { label: "PDF",   color: "#E11D48", icon: "fa-regular fa-file-pdf" },
        binary: { label: "FILE",  color: "#64748B", icon: "fa-regular fa-file-code" }
    };

    const PRESETS = [
        { id: "general_a4", label: "A4 ทั่วไป", desc: "ขอบ 10mm" },
        { id: "fit_image", label: "พอดีรูป", desc: "ไร้ขอบ 0mm" },
        { id: "id_card", label: "บัตร ปชช. 2-in-1", desc: "วางคู่ + ลายน้ำ" }
    ];

    const QUICK_PURPOSES = [
        "ใช้สำหรับสมัครงานเท่านั้น",
        "ใช้สำหรับเปิดบัญชีธนาคารเท่านั้น",
        "ใช้สำหรับติดต่อราชการเท่านั้น"
    ];

    const local = {
        queue: [], // Array<{ id, name, ext, category, size, file?, bytes?, originalDataUrl?, workingDataUrl?, width?, height?, rotation, filterState }>
        seq: 0,
        fileInput: null,
        cameraInput: null,
        dragFromIdx: -1,

        // Scan / Crop modal state
        scanBound: false,
        scanItemId: null,
        cropper: null,
        scanFilterMode: "original",
        scanBrightness: 100,
        scanContrast: 100,

        // Live Page-by-Page Preview state
        previewSeq: 0,
        previewTimer: null,
        previewObserver: null,
        livePreviewBytes: null,
        livePreviewPdfDoc: null,
        livePreviewPageCount: 0,
        isBuildingPreview: false
    };

    function nextId() {
        local.seq += 1;
        return "cv_" + local.seq;
    }

    function getExt(name) {
        const m = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/);
        return m ? m[1] : "";
    }

    function classifyFile(file) {
        const ext = getExt(file.name);
        const mime = (file.type || "").toLowerCase();
        if (IMAGE_EXTS.has(ext) || mime.startsWith("image/")) return "image";
        if (ext === "pdf" || mime === "application/pdf") return "pdf";
        if (ext === "docx") return "docx";
        if (EXCEL_EXTS.has(ext)) return "excel";
        if (TEXT_EXTS.has(ext) || mime.startsWith("text/")) return "text";
        return "binary";
    }

    function getThaiDateLine() {
        const d = new Date();
        const dd = String(d.getDate()).padStart(2, "0");
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const yyyy = d.getFullYear() + 543;
        return `วันที่ ${dd}/${mm}/${yyyy}`;
    }

    function readAsDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onerror = () => reject(new Error("อ่านไฟล์ไม่สำเร็จ"));
            r.onload = () => resolve(r.result);
            r.readAsDataURL(blob);
        });
    }

    function loadImageElement(src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error("โหลดภาพไม่สำเร็จ"));
            img.src = src;
        });
    }

    function dataUrlToBytes(dataUrl) {
        const b64 = (dataUrl.split(",")[1] || "");
        const bin = atob(b64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }

    function ensureInputs(ctx) {
        if (!local.fileInput) {
            const inp = document.createElement("input");
            inp.type = "file";
            inp.multiple = true;
            inp.accept = "*/*";
            inp.className = "sr-only";
            inp.addEventListener("change", async (e) => {
                const files = Array.from(e.target.files || []);
                inp.value = "";
                if (files.length) await addFilesToQueue(files, ctx);
            });
            document.body.appendChild(inp);
            local.fileInput = inp;
        }
        if (!local.cameraInput) {
            const cam = document.createElement("input");
            cam.type = "file";
            cam.accept = "image/*";
            cam.setAttribute("capture", "environment");
            cam.className = "sr-only";
            cam.addEventListener("change", async (e) => {
                const files = Array.from(e.target.files || []);
                cam.value = "";
                if (files.length) await addFilesToQueue(files, ctx);
            });
            document.body.appendChild(cam);
            local.cameraInput = cam;
        }
    }

    async function addFilesToQueue(files, ctx) {
        if (!files || !files.length) return;
        ctx.store.setLoading(true, `กำลังนำเข้า ${files.length} ไฟล์เข้าคิวแปลง...`);
        let added = 0;

        try {
            for (const file of files) {
                const category = classifyFile(file);
                const ext = getExt(file.name);
                const item = {
                    id: nextId(),
                    name: file.name,
                    ext,
                    category,
                    size: file.size || 0,
                    file,
                    bytes: null,
                    originalDataUrl: null,
                    workingDataUrl: null,
                    width: 0,
                    height: 0,
                    rotation: 0,
                    cropped: false
                };

                if (category === "image") {
                    const dataUrl = await readAsDataUrl(file);
                    const img = await loadImageElement(dataUrl);
                    item.originalDataUrl = dataUrl;
                    item.workingDataUrl = dataUrl;
                    item.width = img.naturalWidth || 800;
                    item.height = img.naturalHeight || 600;
                } else {
                    const buf = await file.arrayBuffer();
                    item.bytes = new Uint8Array(buf);
                }

                local.queue.push(item);
                added++;
            }
            if (added > 0) {
                ctx.showToast(`เพิ่ม ${added} ไฟล์เข้าคิว Convert แล้ว`, "success", 2400);
            }
        } catch (err) {
            ctx.showToast("นำเข้าไฟล์ไม่สำเร็จ: " + (err.message || err), "error");
        } finally {
            ctx.store.setLoading(false);
            ctx.store.notifyToolStage();
        }
    }

    async function importActiveWorkspaceDocToQueue(ctx) {
        const state = ctx.store.get();
        const doc = state.document;
        if (!doc.isLoaded || !doc.pages.length) {
            ctx.showToast("ยังไม่มีเอกสารเปิดอยู่ใน Workspace", "warning");
            return;
        }
        ctx.store.setLoading(true, "กำลังดึงเอกสารกลางเข้าคิว Convert...");
        try {
            const bytes = await ctx.pdf.synthesizePdfFromPages(doc.pages, doc.sources, {});
            local.queue.push({
                id: nextId(),
                name: doc.fileName || "Workspace_Document.pdf",
                ext: "pdf",
                category: "pdf",
                size: bytes.byteLength,
                file: null,
                bytes,
                rotation: 0
            });
            ctx.showToast(`ดึง ${doc.fileName} เข้าคิว Convert แล้ว`, "success");
        } catch (err) {
            ctx.showToast("ดึงเอกสารไม่สำเร็จ: " + (err.message || err), "error");
        } finally {
            ctx.store.setLoading(false);
            ctx.store.notifyToolStage();
        }
    }

    async function loadDemoSampleFiles(ctx) {
        ctx.store.setLoading(true, "กำลังสร้างชุดไฟล์ตัวอย่าง 3 ไฟล์ (บัตร ปชช. + รายงานไทย + CSV)...");
        try {
            // 1. Sample Thai ID Card Image
            const cv = document.createElement("canvas");
            cv.width = 856;
            cv.height = 540;
            const c = cv.getContext("2d");
            const grad = c.createLinearGradient(0, 0, 856, 540);
            grad.addColorStop(0, "#E0F2FE");
            grad.addColorStop(1, "#F8FAFC");
            c.fillStyle = grad;
            c.fillRect(0, 0, 856, 540);
            c.fillStyle = "#0369A1";
            c.fillRect(0, 0, 856, 86);
            c.fillStyle = "#FFFFFF";
            c.font = "bold 28px Sarabun, Prompt, sans-serif";
            c.fillText("บัตรประจำตัวประชาชน (ตัวอย่างทดสอบระบบ)", 34, 54);
            c.fillStyle = "#1E293B";
            c.font = "bold 24px Sarabun, Prompt, sans-serif";
            c.fillText("เลขประจำตัว: 1-1000-00000-00-0", 36, 148);
            c.font = "22px Sarabun, Prompt, sans-serif";
            c.fillText("ชื่อ-นามสกุล: นาย ทดสอบ ระบบคลีเวอร์เทนไซ", 36, 200);
            c.fillText("Name: Mr. Clever Tensai Demo", 36, 240);
            c.fillText("เกิดวันที่: 1 มกราคม 2538", 36, 290);
            c.fillStyle = "#64748B";
            c.font = "18px Sarabun, Prompt, sans-serif";
            c.fillText("ที่อยู่: 99/9 ถนนตัวอย่าง เขตทดสอบ กรุงเทพฯ 10110", 36, 346);
            c.fillStyle = "#CBD5E1";
            c.fillRect(640, 130, 174, 220);
            c.fillStyle = "#475569";
            c.font = "bold 18px sans-serif";
            c.fillText("PHOTO", 694, 248);
            c.strokeStyle = "#94A3B8";
            c.lineWidth = 4;
            c.strokeRect(10, 10, 836, 520);

            const idBlob = await new Promise((res) => cv.toBlob(res, "image/jpeg", 0.92));
            const idFile = new File([idBlob], "ตัวอย่างบัตรประชาชน_Demo.jpg", { type: "image/jpeg" });

            // 2. Thai UTF-8 Text Report
            const txtContent = [
                "รายงานสรุปการแปลงเอกสารภาษาไทย (CLEVERTENSAI PDF Studio)",
                "==========================================================",
                "",
                "ระบบ Convert to PDF รองรับการแปลงไฟล์หลากหลายประเภทได้ 100% ภายในเบราว์เซอร์:",
                "1. รูปภาพทุกสกุล (JPG, PNG, WebP, BMP) พร้อม Scan & Crop Studio แบบพรีวิวฟิลเตอร์สด",
                "2. เอกสาร Microsoft Word (.docx) ตัดคำภาษาไทยอัตโนมัติด้วย Intl.Segmenter",
                "3. ตารางข้อมูล Excel & CSV (.xlsx, .xls, .csv) จัดรูปแบบตารางอัตโนมัติ",
                "4. ส่งผลลัพธ์เข้า Workspace กลางเพื่อแก้ไข ตัดขอบ หรือบีบอัดต่อได้ทันทีโดยไม่ต้องโหลดใหม่",
                "",
                "สร้างเมื่อ: " + getThaiDateLine()
            ].join("\n");
            const txtFile = new File([txtContent], "รายงานสรุปภาษาไทย_2026.txt", { type: "text/plain;charset=utf-8" });

            // 3. Thai Inventory CSV
            const csvContent = [
                "รหัสสินค้า,ชื่อรายการ,หมวดหมู่,จำนวนคงเหลือ,ราคาต่อหน่วย (บาท),สถานะ",
                "SKU-001,เครื่องสแกนเอกสารความเร็วสูง,อุปกรณ์สำนักงาน,14,8900,พร้อมส่ง",
                "SKU-002,กระดาษถ่ายเอกสาร A4 80 แกรม,วัสดุสิ้นเปลือง,240,125,พร้อมส่ง",
                "SKU-003,แท่นประทับตราหมึกกันน้ำ,เครื่องเขียน,52,290,พร้อมส่ง",
                "SKU-004,แฟ้มสันกว้างหุ้มพลาสติก,อุปกรณ์จัดเก็บ,85,110,ใกล้หมด"
            ].join("\n");
            const csvFile = new File([csvContent], "รายการสต็อกสินค้า.csv", { type: "text/csv;charset=utf-8" });

            await addFilesToQueue([idFile, txtFile, csvFile], ctx);
        } finally {
            ctx.store.setLoading(false);
        }
    }

    /* ----------------------------------------------------------------------
       CROPPER.JS & SCAN ENHANCEMENT MODAL (WITH LIVE CSS FILTER PREVIEW!)
       ---------------------------------------------------------------------- */
    function buildCssFilterString(mode, brightness, contrast) {
        let b = Number(brightness) || 100;
        let c = Number(contrast) || 100;
        if (mode === "scan_color") {
            return `saturate(115%) brightness(${b}%) contrast(${Math.round(c * 1.08)}%)`;
        }
        if (mode === "scan_bw") {
            return `grayscale(100%) brightness(${Math.round(b * 1.06)}%) contrast(${Math.round(c * 1.24)}%)`;
        }
        return `brightness(${b}%) contrast(${c}%)`;
    }

    function applyLiveFilterToCropperDOM() {
        const filterStr = buildCssFilterString(local.scanFilterMode, local.scanBrightness, local.scanContrast);
        const modal = document.getElementById("scanCropModal");
        if (!modal) return;

        // Live preview on BOTH cropper background canvas and cropped view-box (fixes OLD blind filter bug!)
        modal.querySelectorAll(".cropper-canvas img, .cropper-view-box img, #scanCropTargetImg").forEach((img) => {
            img.style.filter = filterStr;
        });

        const bLbl = document.getElementById("scanBrightLabel");
        const cLbl = document.getElementById("scanContrastLabel");
        if (bLbl) bLbl.textContent = local.scanBrightness + "%";
        if (cLbl) cLbl.textContent = local.scanContrast + "%";

        modal.querySelectorAll("[data-scan-filter]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-scan-filter") === local.scanFilterMode);
        });
    }

    function destroyCropper() {
        if (local.cropper) {
            try { local.cropper.destroy(); } catch (_) {}
            local.cropper = null;
        }
    }

    function closeScanModal() {
        destroyCropper();
        local.scanItemId = null;
        const modal = document.getElementById("scanCropModal");
        if (modal) modal.classList.add("hidden");
        NS.store.setUi({ scanModalOpen: false });
    }

    function bindScanModalOnce(ctx) {
        if (local.scanBound) return;
        local.scanBound = true;

        const modal = document.getElementById("scanCropModal");
        if (!modal) return;

        const btnClose = document.getElementById("btnCloseScanModal");
        const btnCancel = document.getElementById("btnScanCancel");
        const btnRotL = document.getElementById("btnScanRotL");
        const btnRotR = document.getElementById("btnScanRotR");
        const btnReset = document.getElementById("btnScanReset");
        const btnApply = document.getElementById("btnScanApply");
        const bRange = document.getElementById("scanBrightRange");
        const cRange = document.getElementById("scanContrastRange");

        if (btnClose) btnClose.addEventListener("click", closeScanModal);
        if (btnCancel) btnCancel.addEventListener("click", closeScanModal);
        modal.addEventListener("click", (e) => {
            if (e.target === modal) closeScanModal();
        });

        modal.querySelectorAll("[data-scan-ratio]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const r = btn.getAttribute("data-scan-ratio");
                modal.querySelectorAll("[data-scan-ratio]").forEach((b) => b.classList.toggle("is-active", b === btn));
                if (!local.cropper) return;
                if (r === "idcard") local.cropper.setAspectRatio(ID_CARD_RATIO);
                else if (r === "a4") local.cropper.setAspectRatio(210 / 297);
                else local.cropper.setAspectRatio(NaN);
            });
        });

        modal.querySelectorAll("[data-scan-filter]").forEach((btn) => {
            btn.addEventListener("click", () => {
                local.scanFilterMode = btn.getAttribute("data-scan-filter");
                applyLiveFilterToCropperDOM();
            });
        });

        if (bRange) {
            bRange.addEventListener("input", () => {
                local.scanBrightness = Number(bRange.value);
                applyLiveFilterToCropperDOM();
            });
        }
        if (cRange) {
            cRange.addEventListener("input", () => {
                local.scanContrast = Number(cRange.value);
                applyLiveFilterToCropperDOM();
            });
        }

        if (btnRotL) btnRotL.addEventListener("click", () => { if (local.cropper) local.cropper.rotate(-90); });
        if (btnRotR) btnRotR.addEventListener("click", () => { if (local.cropper) local.cropper.rotate(90); });

        if (btnReset) {
            btnReset.addEventListener("click", () => {
                const item = local.queue.find((q) => q.id === local.scanItemId);
                if (!item) return;
                local.scanFilterMode = "original";
                local.scanBrightness = 100;
                local.scanContrast = 100;
                if (bRange) bRange.value = "100";
                if (cRange) cRange.value = "100";
                item.workingDataUrl = item.originalDataUrl;
                item.cropped = false;
                if (local.cropper) local.cropper.replace(item.originalDataUrl);
                setTimeout(applyLiveFilterToCropperDOM, 60);
            });
        }

        if (btnApply) {
            btnApply.addEventListener("click", async () => {
                const item = local.queue.find((q) => q.id === local.scanItemId);
                if (!item || !local.cropper) return;

                try {
                    const baseCanvas = local.cropper.getCroppedCanvas({
                        maxWidth: 2400,
                        maxHeight: 2400,
                        fillColor: "#FFFFFF",
                        imageSmoothingEnabled: true,
                        imageSmoothingQuality: "high"
                    });
                    if (!baseCanvas) return;

                    const outCanvas = document.createElement("canvas");
                    outCanvas.width = baseCanvas.width;
                    outCanvas.height = baseCanvas.height;
                    const octx = outCanvas.getContext("2d");
                    octx.fillStyle = "#FFFFFF";
                    octx.fillRect(0, 0, outCanvas.width, outCanvas.height);
                    octx.filter = buildCssFilterString(local.scanFilterMode, local.scanBrightness, local.scanContrast);
                    octx.drawImage(baseCanvas, 0, 0);

                    item.workingDataUrl = outCanvas.toDataURL("image/jpeg", 0.94);
                    item.width = outCanvas.width;
                    item.height = outCanvas.height;
                    item.rotation = 0;
                    item.cropped = true;

                    closeScanModal();
                    ctx.store.notifyToolStage();
                    ctx.showToast(`บันทึกภาพที่ครอป/สแกน (${item.name}) แล้ว`, "success", 2400);
                } catch (err) {
                    ctx.showToast("บันทึกภาพไม่สำเร็จ: " + (err.message || err), "error");
                }
            });
        }
    }

    async function openScanModalForItem(itemId, ctx) {
        const item = local.queue.find((q) => q.id === itemId && q.category === "image");
        if (!item) {
            ctx.showToast("กรุณาเลือกไฟล์รูปภาพสำหรับครอป/สแกน", "warning");
            return;
        }

        ctx.store.setLoading(true, "กำลังโหลด Crop & Scan Studio (Cropper.js)...");
        try {
            await ctx.cdn.ensureCropper();
        } catch (err) {
            ctx.store.setLoading(false);
            ctx.showToast(err.message || "โหลด Cropper.js ไม่สำเร็จ", "error");
            return;
        }
        ctx.store.setLoading(false);

        bindScanModalOnce(ctx);
        destroyCropper();

        local.scanItemId = item.id;
        local.scanFilterMode = "original";
        local.scanBrightness = 100;
        local.scanContrast = 100;

        const modal = document.getElementById("scanCropModal");
        const titleEl = document.getElementById("scanModalTitle");
        const imgEl = document.getElementById("scanCropTargetImg");
        const bRange = document.getElementById("scanBrightRange");
        const cRange = document.getElementById("scanContrastRange");

        if (titleEl) titleEl.textContent = "ครอป & สแกน: " + item.name;
        if (bRange) bRange.value = "100";
        if (cRange) cRange.value = "100";
        if (modal) modal.classList.remove("hidden");
        ctx.store.setUi({ scanModalOpen: true });

        const isIdCardPreset = ctx.store.get().toolOptions.convert.pageSize === "id_card_pair";
        const initRatio = isIdCardPreset ? ID_CARD_RATIO : NaN;

        if (modal) {
            modal.querySelectorAll("[data-scan-ratio]").forEach((b) => {
                const r = b.getAttribute("data-scan-ratio");
                b.classList.toggle("is-active", isIdCardPreset ? r === "idcard" : r === "free");
            });
        }

        imgEl.onload = () => {
            destroyCropper();
            local.cropper = new global.Cropper(imgEl, {
                viewMode: 1,
                dragMode: "move",
                autoCropArea: 0.92,
                responsive: true,
                restore: false,
                guides: true,
                center: true,
                highlight: false,
                aspectRatio: initRatio,
                ready() {
                    applyLiveFilterToCropperDOM();
                }
            });
        };
        imgEl.src = item.workingDataUrl || item.originalDataUrl;
    }

    /* ----------------------------------------------------------------------
       DOCUMENT CONVERSION PIPELINE (Image, ID Card 2-in-1, DOCX, Excel, Text, PDF, Binary)
       ---------------------------------------------------------------------- */
    function resolvePageDims(opt, contentW, contentH, forceLandscape) {
        if (opt.pageSize === "fit" && contentW > 0 && contentH > 0) {
            const maxDim = Math.max(contentW, contentH);
            const scale = maxDim > 1000 ? (A4_H / maxDim) : 0.75;
            return { w: Math.max(140, contentW * scale), h: Math.max(140, contentH * scale) };
        }
        const baseW = opt.pageSize === "letter" ? LETTER_W : A4_W;
        const baseH = opt.pageSize === "letter" ? LETTER_H : A4_H;

        let landscape = false;
        if (opt.orientation === "landscape") landscape = true;
        else if (opt.orientation === "portrait") landscape = false;
        else if (forceLandscape) landscape = true;
        else if (contentW > 0 && contentH > 0 && contentW > contentH * 1.1) landscape = true;

        return landscape ? { w: baseH, h: baseW } : { w: baseW, h: baseH };
    }

    async function embedCanvasPage(pdfDoc, canvas, pageW, pageH, opt) {
        const isPng = opt.compression === "png";
        const quality = opt.compression === "jpeg75" ? 0.75 : 0.90;
        const dataUrl = isPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", quality);
        const bytes = dataUrlToBytes(dataUrl);
        const img = isPng ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
        const page = pdfDoc.addPage([pageW, pageH]);
        page.drawImage(img, { x: 0, y: 0, width: pageW, height: pageH });
        return page;
    }

    function drawFileHeaderOnCanvas(ctx2d, name, canvasW, scale) {
        const barH = Math.round(22 * scale);
        ctx2d.fillStyle = "#F1F5F9";
        ctx2d.fillRect(0, 0, canvasW, barH);
        ctx2d.fillStyle = "#334155";
        ctx2d.font = `600 ${Math.round(9.5 * scale)}px Sarabun, Prompt, sans-serif`;
        ctx2d.fillText(name, Math.round(14 * scale), Math.round(14.5 * scale));
        return barH;
    }

    async function appendImageItemToPdf(pdfDoc, item, opt) {
        const img = await loadImageElement(item.workingDataUrl || item.originalDataUrl);
        const rot = NS.libs.pdf.normalizeAngle(item.rotation || 0);
        const swapped = rot === 90 || rot === 270;
        const imgW = swapped ? img.naturalHeight : img.naturalWidth;
        const imgH = swapped ? img.naturalWidth : img.naturalHeight;

        const { w: pageW, h: pageH } = resolvePageDims(opt, imgW, imgH, false);
        const dpiScale = (Number(opt.dpi) || 220) / 72;
        const cw = Math.max(1, Math.round(pageW * dpiScale));
        const ch = Math.max(1, Math.round(pageH * dpiScale));

        const cv = document.createElement("canvas");
        cv.width = cw;
        cv.height = ch;
        const c = cv.getContext("2d", { alpha: false });
        c.fillStyle = "#FFFFFF";
        c.fillRect(0, 0, cw, ch);

        const headerPx = opt.showFileHeader ? drawFileHeaderOnCanvas(c, item.name, cw, dpiScale) : 0;
        const marginPx = Math.round((Number(opt.margin) || 0) * dpiScale);
        const availW = Math.max(10, cw - marginPx * 2);
        const availH = Math.max(10, ch - marginPx * 2 - headerPx);

        const fit = opt.imageFit === "cover"
            ? Math.max(availW / imgW, availH / imgH)
            : Math.min(availW / imgW, availH / imgH);

        const drawW = img.naturalWidth * fit;
        const drawH = img.naturalHeight * fit;
        const cx = marginPx + availW / 2;
        const cy = headerPx + marginPx + availH / 2;

        c.save();
        c.beginPath();
        c.rect(marginPx, headerPx + marginPx, availW, availH);
        c.clip();
        c.translate(cx, cy);
        c.rotate((rot * Math.PI) / 180);
        c.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        c.restore();

        await embedCanvasPage(pdfDoc, cv, pageW, pageH, opt);
    }

    async function appendIdCardPairToPdf(pdfDoc, pairItems, opt) {
        const dpiScale = (Number(opt.dpi) || 220) / 72;
        const cw = Math.round(A4_W * dpiScale);
        const ch = Math.round(A4_H * dpiScale);

        const cv = document.createElement("canvas");
        cv.width = cw;
        cv.height = ch;
        const c = cv.getContext("2d", { alpha: false });
        c.fillStyle = "#FFFFFF";
        c.fillRect(0, 0, cw, ch);

        const cardW = cw * 0.52;
        const cardH = cardW / ID_CARD_RATIO;
        const slotY = [ch * 0.16, ch * 0.53];

        for (let idx = 0; idx < pairItems.length && idx < 2; idx++) {
            const item = pairItems[idx];
            const img = await loadImageElement(item.workingDataUrl || item.originalDataUrl);
            const rot = NS.libs.pdf.normalizeAngle(item.rotation || 0);
            const swapped = rot === 90 || rot === 270;
            const imgW = swapped ? img.naturalHeight : img.naturalWidth;
            const imgH = swapped ? img.naturalWidth : img.naturalHeight;

            const boxX = (cw - cardW) / 2;
            const boxY = slotY[idx];
            const fit = Math.min(cardW / imgW, cardH / imgH);
            const drawW = img.naturalWidth * fit;
            const drawH = img.naturalHeight * fit;

            c.save();
            c.translate(boxX + cardW / 2, boxY + cardH / 2);
            c.rotate((rot * Math.PI) / 180);
            c.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
            c.restore();

            // Subtle light border around card slot
            c.strokeStyle = "rgba(148, 163, 184, 0.35)";
            c.lineWidth = Math.max(1, dpiScale * 0.6);
            c.strokeRect(boxX, boxY, cardW, cardH);
        }

        await embedCanvasPage(pdfDoc, cv, A4_W, A4_H, opt);
    }

    function wrapTextLinesThai(ctx2d, text, maxWidth) {
        const lines = [];
        const segmenter = (typeof Intl !== "undefined" && Intl.Segmenter)
            ? new Intl.Segmenter("th", { granularity: "word" })
            : null;

        const paragraphs = String(text || "").replace(/\r\n/g, "\n").split("\n");
        for (const para of paragraphs) {
            if (!para) { lines.push(""); continue; }
            const tokens = segmenter
                ? Array.from(segmenter.segment(para), (s) => s.segment)
                : para.split(/(\s+)/);

            let current = "";
            for (const tok of tokens) {
                const candidate = current + tok;
                if (ctx2d.measureText(candidate).width <= maxWidth) {
                    current = candidate;
                } else {
                    if (current) lines.push(current);
                    if (ctx2d.measureText(tok).width > maxWidth) {
                        let chunk = "";
                        for (const ch of Array.from(tok)) {
                            if (ctx2d.measureText(chunk + ch).width > maxWidth && chunk) {
                                lines.push(chunk);
                                chunk = ch;
                            } else {
                                chunk += ch;
                            }
                        }
                        current = chunk;
                    } else {
                        current = tok.replace(/^\s+/, "");
                    }
                }
            }
            if (current) lines.push(current);
        }
        return lines;
    }

    async function appendTextDocumentToPdf(pdfDoc, title, text, isCode, opt) {
        const { w: pageW, h: pageH } = resolvePageDims(opt, A4_W, A4_H, false);
        const dpiScale = Math.min(2.5, (Number(opt.dpi) || 220) / 72);
        const cw = Math.round(pageW * dpiScale);
        const ch = Math.round(pageH * dpiScale);
        const marginPx = Math.max(Math.round(32 * dpiScale), Math.round((Number(opt.margin) || 28) * dpiScale));

        const fontPx = Math.round((isCode ? 9.5 : 12.5) * dpiScale);
        const lineH = Math.round(fontPx * 1.52);
        const fontFamily = isCode ? `"JetBrains Mono", monospace` : `"Sarabun", "Prompt", sans-serif`;

        const measureCv = document.createElement("canvas");
        const mctx = measureCv.getContext("2d");
        mctx.font = `${fontPx}px ${fontFamily}`;
        const maxTextW = Math.max(120, cw - marginPx * 2 - (isCode ? 20 * dpiScale : 0));
        const allLines = wrapTextLinesThai(mctx, text, maxTextW);

        const headerPx = opt.showFileHeader ? Math.round(28 * dpiScale) : 0;
        const linesPerPage = Math.max(1, Math.floor((ch - marginPx * 2 - headerPx) / lineH));

        for (let start = 0; start < Math.max(1, allLines.length); start += linesPerPage) {
            const slice = allLines.slice(start, start + linesPerPage);
            const cv = document.createElement("canvas");
            cv.width = cw;
            cv.height = ch;
            const c = cv.getContext("2d", { alpha: false });
            c.fillStyle = "#FFFFFF";
            c.fillRect(0, 0, cw, ch);

            const topOffset = opt.showFileHeader ? drawFileHeaderOnCanvas(c, title, cw, dpiScale) : 0;

            if (isCode) {
                c.fillStyle = "#F8FAFC";
                c.strokeStyle = "#E2E8F0";
                c.lineWidth = dpiScale;
                c.fillRect(marginPx - 8 * dpiScale, topOffset + marginPx - 8 * dpiScale, cw - marginPx * 2 + 16 * dpiScale, ch - marginPx * 2 - topOffset + 16 * dpiScale);
                c.strokeRect(marginPx - 8 * dpiScale, topOffset + marginPx - 8 * dpiScale, cw - marginPx * 2 + 16 * dpiScale, ch - marginPx * 2 - topOffset + 16 * dpiScale);
            }

            c.fillStyle = "#0F172A";
            c.font = `${fontPx}px ${fontFamily}`;
            slice.forEach((line, idx) => {
                c.fillText(line, marginPx + (isCode ? 4 * dpiScale : 0), topOffset + marginPx + fontPx + idx * lineH);
            });

            await embedCanvasPage(pdfDoc, cv, pageW, pageH, opt);
        }
    }

    async function appendDocxToPdf(pdfDoc, item, opt, ctx) {
        await ctx.cdn.ensureMammoth();
        const arrayBuffer = item.bytes.buffer.slice(item.bytes.byteOffset, item.bytes.byteOffset + item.bytes.byteLength);
        const result = await global.mammoth.extractRawText({ arrayBuffer });
        const text = (result && result.value) ? result.value : "(เอกสารว่าง)";
        await appendTextDocumentToPdf(pdfDoc, item.name, text, false, opt);
    }

    async function appendExcelToPdf(pdfDoc, item, opt, ctx) {
        await ctx.cdn.ensureXlsx();
        const workbook = global.XLSX.read(item.bytes, { type: "array" });
        const sheetNames = workbook.SheetNames || [];
        if (!sheetNames.length) {
            await appendTextDocumentToPdf(pdfDoc, item.name, "(ไม่พบชีตข้อมูล)", false, opt);
            return;
        }

        const { w: pageW, h: pageH } = resolvePageDims(opt, A4_H, A4_W, true); // Auto-landscape for tables
        const dpiScale = Math.min(2.4, (Number(opt.dpi) || 220) / 72);
        const cw = Math.round(pageW * dpiScale);
        const ch = Math.round(pageH * dpiScale);
        const marginPx = Math.round(28 * dpiScale);

        for (const sheetName of sheetNames) {
            const sheet = workbook.Sheets[sheetName];
            const rows = global.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
            if (!rows.length) continue;

            const maxCols = Math.min(16, Math.max(1, ...rows.map((r) => (r ? r.length : 0))));
            const tableW = cw - marginPx * 2;
            const colW = tableW / maxCols;
            const rowH = Math.round(22 * dpiScale);
            const titleH = Math.round(28 * dpiScale);
            const rowsPerPage = Math.max(1, Math.floor((ch - marginPx * 2 - titleH) / rowH));

            for (let rStart = 0; rStart < rows.length; rStart += rowsPerPage) {
                const slice = rows.slice(rStart, rStart + rowsPerPage);
                const cv = document.createElement("canvas");
                cv.width = cw;
                cv.height = ch;
                const c = cv.getContext("2d", { alpha: false });
                c.fillStyle = "#FFFFFF";
                c.fillRect(0, 0, cw, ch);

                // Sheet heading
                c.fillStyle = "#0F172A";
                c.font = `700 ${Math.round(12 * dpiScale)}px Sarabun, Prompt, sans-serif`;
                c.fillText(`${item.name} — Sheet: ${sheetName}`, marginPx, marginPx + Math.round(14 * dpiScale));

                const yBase = marginPx + titleH;
                const fontSize = Math.round(9.5 * dpiScale);

                slice.forEach((row, rIdx) => {
                    const y = yBase + rIdx * rowH;
                    const isHeader = (rStart === 0 && rIdx === 0);
                    c.fillStyle = isHeader ? "#1E293B" : (rIdx % 2 === 1 ? "#F8FAFC" : "#FFFFFF");
                    c.fillRect(marginPx, y, tableW, rowH);

                    c.strokeStyle = "#CBD5E1";
                    c.lineWidth = Math.max(1, dpiScale * 0.5);
                    c.strokeRect(marginPx, y, tableW, rowH);

                    c.fillStyle = isHeader ? "#FFFFFF" : "#1E293B";
                    c.font = `${isHeader ? "700" : "400"} ${fontSize}px Sarabun, Prompt, sans-serif`;

                    for (let col = 0; col < maxCols; col++) {
                        const x = marginPx + col * colW;
                        c.beginPath();
                        c.moveTo(x, y);
                        c.lineTo(x, y + rowH);
                        c.stroke();

                        const cellVal = row && row[col] != null ? String(row[col]) : "";
                        if (!cellVal) continue;
                        c.save();
                        c.beginPath();
                        c.rect(x + 4 * dpiScale, y, colW - 8 * dpiScale, rowH);
                        c.clip();
                        c.fillText(cellVal, x + 5 * dpiScale, y + rowH * 0.68);
                        c.restore();
                    }
                });

                await embedCanvasPage(pdfDoc, cv, pageW, pageH, opt);
            }
        }
    }

    async function appendPdfItemToPdf(pdfDoc, item, opt) {
        const PDFLib = global.PDFLib;
        const srcDoc = await PDFLib.PDFDocument.load(item.bytes.slice(0), { ignoreEncryption: true });
        const rot = NS.libs.pdf.normalizeAngle(item.rotation || 0);
        const pageCount = srcDoc.getPageCount();

        if (opt.pageSize === "fit" && opt.orientation === "auto" && !opt.showFileHeader) {
            const copied = await pdfDoc.copyPages(srcDoc, Array.from({ length: pageCount }, (_, i) => i));
            copied.forEach((p) => {
                if (rot !== 0) {
                    const ex = p.getRotation().angle || 0;
                    p.setRotation(PDFLib.degrees(NS.libs.pdf.normalizeAngle(ex + rot)));
                }
                pdfDoc.addPage(p);
            });
            return;
        }

        // Respects marginPt (fixes OLD/ConvertToPDF bug where margin was ignored on PDF inputs!)
        const marginPt = Number(opt.margin) || 0;
        const embeddedPages = await pdfDoc.embedPdf(srcDoc, Array.from({ length: pageCount }, (_, i) => i));
        for (const emb of embeddedPages) {
            const { w: pageW, h: pageH } = resolvePageDims(opt, emb.width, emb.height, false);
            const newPage = pdfDoc.addPage([pageW, pageH]);
            const availW = Math.max(20, pageW - marginPt * 2);
            const availH = Math.max(20, pageH - marginPt * 2);
            const fit = Math.min(availW / emb.width, availH / emb.height);
            const drawW = emb.width * fit;
            const drawH = emb.height * fit;
            newPage.drawPage(emb, {
                x: (pageW - drawW) / 2,
                y: (pageH - drawH) / 2,
                width: drawW,
                height: drawH
            });
            if (rot !== 0) newPage.setRotation(PDFLib.degrees(rot));
        }
    }

    async function appendBinaryCoverToPdf(pdfDoc, item, opt) {
        // Inspect first 8KB: if clean UTF-8 text without nulls, render as code text
        const probe = item.bytes.slice(0, 8192);
        let nullOrCtrl = 0;
        for (let i = 0; i < probe.length; i++) {
            const b = probe[i];
            if (b === 0 || (b < 32 && b !== 9 && b !== 10 && b !== 13)) nullOrCtrl++;
        }
        if (probe.length > 0 && (nullOrCtrl / probe.length) < 0.05) {
            const decoded = new TextDecoder("utf-8", { fatal: false }).decode(item.bytes);
            await appendTextDocumentToPdf(pdfDoc, item.name, decoded, true, opt);
            return;
        }

        // Binary SHA-256 Cover Sheet
        let shaHex = "N/A";
        try {
            if (global.crypto && global.crypto.subtle) {
                const hashBuf = await global.crypto.subtle.digest("SHA-256", item.bytes);
                shaHex = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
            }
        } catch (_) {}

        const coverText = [
            "BINARY FILE ARCHIVE COVER SHEET",
            "================================",
            "",
            "ชื่อไฟล์ (Filename):   " + item.name,
            "ขนาดไฟล์ (Size):       " + NS.libs.pdf.formatFileSize(item.size),
            "ประเภท (Type):         " + (item.file && item.file.type ? item.file.type : "application/octet-stream"),
            "วันที่สร้าง (Created):  " + getThaiDateLine(),
            "",
            "SHA-256 Checksum:",
            shaHex
        ].join("\n");

        await appendTextDocumentToPdf(pdfDoc, item.name, coverText, true, opt);
    }

    /* ----------------------------------------------------------------------
       CERTIFIED COPY WATERMARK ("สำเนาถูกต้อง") & AUTO PAGE NUMBERS
       ---------------------------------------------------------------------- */
    async function applyCertifiedWatermark(pdfDoc, opt) {
        if (!opt.watermarkEnabled) return;
        const pages = pdfDoc.getPages();
        const cacheByDim = new Map();

        const line1 = opt.watermarkLine1 || "สำเนาถูกต้อง";
        const line2 = opt.watermarkPurpose || "";
        const line3 = getThaiDateLine();
        const color = opt.watermarkColor || "#1D4ED8";
        const opacity = Math.max(0.15, Math.min(1, (Number(opt.watermarkOpacity) || 65) / 100));
        const rawAngle = Number(opt.watermarkAngle);
        const angleRad = ((Number.isFinite(rawAngle) ? rawAngle : -18) * Math.PI) / 180;

        for (const page of pages) {
            const { width, height } = page.getSize();
            const key = `${Math.round(width)}x${Math.round(height)}`;
            let embeddedPng = cacheByDim.get(key);

            if (!embeddedPng) {
                const scale = 2;
                const cv = document.createElement("canvas");
                cv.width = Math.round(width * scale);
                cv.height = Math.round(height * scale);
                const c = cv.getContext("2d");
                c.save();
                c.globalAlpha = opacity;
                c.translate(cv.width / 2, cv.height / 2);
                c.rotate(angleRad);
                c.strokeStyle = color;
                c.fillStyle = color;
                c.textAlign = "center";
                c.textBaseline = "middle";

                const lineLen = Math.min(cv.width, cv.height) * 0.85;
                if (opt.watermarkCrossLines) {
                    c.lineWidth = 3.2;
                    c.beginPath();
                    c.moveTo(-lineLen / 2, -56);
                    c.lineTo(lineLen / 2, -56);
                    c.moveTo(-lineLen / 2, 62);
                    c.lineTo(lineLen / 2, 62);
                    c.stroke();
                }

                c.font = "700 42px Sarabun, Prompt, sans-serif";
                c.fillText(line1, 0, line2 ? -18 : -6);

                if (line2) {
                    c.font = "600 26px Sarabun, Prompt, sans-serif";
                    c.fillText(line2, 0, 18);
                }

                c.font = "500 22px Sarabun, Prompt, sans-serif";
                c.fillText(line3, 0, line2 ? 46 : 28);
                c.restore();

                const bytes = dataUrlToBytes(cv.toDataURL("image/png"));
                embeddedPng = await pdfDoc.embedPng(bytes);
                cacheByDim.set(key, embeddedPng);
            }

            page.drawImage(embeddedPng, { x: 0, y: 0, width, height });
        }
    }

    async function applyPageNumbers(pdfDoc, opt) {
        if (!opt.addPageNumbers) return;
        const PDFLib = global.PDFLib;
        const font = await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);
        const pages = pdfDoc.getPages();
        const total = pages.length;
        pages.forEach((p, idx) => {
            const { width } = p.getSize();
            const txt = `Page ${idx + 1} / ${total}`;
            const tw = font.widthOfTextAtSize(txt, 10);
            p.drawText(txt, {
                x: width - tw - 24,
                y: 18,
                size: 10,
                font,
                color: PDFLib.rgb(0.35, 0.38, 0.45)
            });
        });
    }

    async function appendItemsSequenceToPdf(pdfDoc, items, opt, ctx) {
        if (opt.pageSize === "id_card_pair") {
            let imgBuf = [];
            const flushImages = async () => {
                for (let i = 0; i < imgBuf.length; i += 2) {
                    await appendIdCardPairToPdf(pdfDoc, imgBuf.slice(i, i + 2), opt);
                }
                imgBuf = [];
            };
            for (const item of items) {
                if (item.category === "image") {
                    imgBuf.push(item);
                } else {
                    await flushImages();
                    await appendSingleNonImageItem(pdfDoc, item, opt, ctx);
                }
            }
            await flushImages();
            return;
        }

        for (const item of items) {
            if (item.category === "image") {
                await appendImageItemToPdf(pdfDoc, item, opt);
            } else {
                await appendSingleNonImageItem(pdfDoc, item, opt, ctx);
            }
        }
    }

    async function appendSingleNonImageItem(pdfDoc, item, opt, ctx) {
        if (item.category === "docx") {
            await appendDocxToPdf(pdfDoc, item, opt, ctx);
        } else if (item.category === "excel") {
            await appendExcelToPdf(pdfDoc, item, opt, ctx);
        } else if (item.category === "text") {
            const decoded = new TextDecoder("utf-8", { fatal: false }).decode(item.bytes);
            await appendTextDocumentToPdf(pdfDoc, item.name, decoded, CODE_EXTS.has(item.ext), opt);
        } else if (item.category === "pdf") {
            await appendPdfItemToPdf(pdfDoc, item, opt);
        } else {
            await appendBinaryCoverToPdf(pdfDoc, item, opt);
        }
    }

    async function buildConvertedOutputs(ctx) {
        await ctx.pdf.ensureCoreReady();
        const PDFLib = global.PDFLib;
        const opt = ctx.store.get().toolOptions.convert;
        const baseName = ctx.pdf.sanitizeFilename(opt.outputName, "Converted_Document").replace(/\.(pdf|zip)$/i, "");

        const separateMode = opt.outputMode === "zip" && local.queue.length > 1;
        const builtFiles = [];

        if (!separateMode) {
            const doc = await PDFLib.PDFDocument.create();
            await appendItemsSequenceToPdf(doc, local.queue, opt, ctx);
            await applyCertifiedWatermark(doc, opt);
            await applyPageNumbers(doc, opt);
            const bytes = await doc.save({ useObjectStreams: true });
            builtFiles.push({
                name: baseName + ".pdf",
                bytes,
                pageCount: doc.getPageCount(),
                rangeLabel: `${doc.getPageCount()} หน้า`
            });
            return builtFiles;
        }

        // Separate PDFs per queue item -> ZIP
        const usedNames = new Set();
        for (let i = 0; i < local.queue.length; i++) {
            const item = local.queue[i];
            ctx.store.setLoading(true, `กำลังแปลงไฟล์ ${i + 1} / ${local.queue.length}: ${item.name}...`);
            const doc = await PDFLib.PDFDocument.create();
            await appendItemsSequenceToPdf(doc, [item], opt, ctx);
            await applyCertifiedWatermark(doc, opt);
            await applyPageNumbers(doc, opt);
            const bytes = await doc.save({ useObjectStreams: true });

            const stem = ctx.pdf.sanitizeFilename(item.name.replace(/\.[^.]+$/, ""), `file_${i + 1}`);
            let pdfName = stem + ".pdf";
            let dup = 2;
            while (usedNames.has(pdfName.toLowerCase())) {
                pdfName = `${stem}_${dup++}.pdf`;
            }
            usedNames.add(pdfName.toLowerCase());

            builtFiles.push({
                name: pdfName,
                bytes,
                pageCount: doc.getPageCount(),
                rangeLabel: `${doc.getPageCount()} หน้า`
            });
        }
        return builtFiles;
    }

    async function runConvertBuild(ctx, directSendMode) {
        if (!local.queue.length) {
            ctx.showToast("กรุณาเพิ่มไฟล์อย่างน้อย 1 ไฟล์เข้าคิวแปลงก่อน", "warning");
            return;
        }

        const opt = ctx.store.get().toolOptions.convert;
        const baseName = ctx.pdf.sanitizeFilename(opt.outputName, "Converted_Document").replace(/\.(pdf|zip)$/i, "");

        ctx.store.setLoading(true, `กำลังแปลงไฟล์ ${local.queue.length} รายการเป็น PDF...`);
        try {
            const builtFiles = await buildConvertedOutputs(ctx);
            ctx.store.setLoading(false);

            if (directSendMode === "replace" || directSendMode === "append") {
                const first = builtFiles[0];
                if (!first) return;
                if (directSendMode === "append" && ctx.store.get().document.isLoaded) {
                    const opened = await ctx.pdf.openPdfBytes(first.bytes, first.name);
                    ctx.store.appendSources([{ kind: "pdf", ...opened }], `แปลงและเพิ่ม ${first.name}`);
                    ctx.store.setActiveTool("edit");
                    ctx.showToast(`เพิ่มไฟล์ที่แปลงแล้ว (+${opened.pageCount} หน้า) ต่อท้ายเอกสารกลางเรียบร้อย`, "success", 3400);
                } else {
                    await ctx.loadPdfFromBytes(first.bytes, first.name);
                    ctx.store.setActiveTool("edit");
                    ctx.showToast(`นำ ${first.name} เข้าเอกสารกลางพร้อมใช้งานต่อทุกโหมดแล้ว`, "success", 3400);
                }
                return;
            }

            const isZip = builtFiles.length > 1;
            const primaryLabel = isZip
                ? `ดาวน์โหลดทั้งหมดเป็น .ZIP (${builtFiles.length} ไฟล์)`
                : "ดาวน์โหลดไฟล์ PDF (.PDF)";

            await ctx.openResultModal({
                badge: "CONVERT TO PDF RESULT",
                title: isZip ? `แปลงไฟล์เป็น ${builtFiles.length} ไฟล์ PDF เรียบร้อย` : "แปลงเอกสารเป็น PDF เรียบร้อย",
                subtitle: isZip ? `${baseName}.zip` : `${builtFiles[0].name} · ${builtFiles[0].pageCount} หน้า`,
                primaryLabel,
                files: builtFiles,
                onDownloadAll: async (files) => {
                    if (files.length === 1) {
                        ctx.pdf.downloadBytes(files[0].bytes, files[0].name, "application/pdf");
                        ctx.showToast(`ดาวน์โหลด ${files[0].name} เรียบร้อย`, "success");
                        return;
                    }
                    ctx.store.setLoading(true, "กำลังบีบอัดไฟล์ PDF ทั้งหมดเป็น .ZIP...");
                    try {
                        await ctx.cdn.ensureJSZip();
                        const zip = new global.JSZip();
                        files.forEach((f) => zip.file(f.name, f.bytes));
                        const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
                        ctx.pdf.downloadBytes(zipBytes, `${baseName}.zip`, "application/zip");
                        ctx.showToast(`ดาวน์โหลด ${baseName}.zip (${files.length} ไฟล์) เรียบร้อย`, "success");
                    } catch (err) {
                        ctx.showToast("สร้างไฟล์ ZIP ไม่สำเร็จ: " + (err.message || err), "error");
                    } finally {
                        ctx.store.setLoading(false);
                    }
                },
                onApplyToWorkspace: async (file) => {
                    await ctx.loadPdfFromBytes(file.bytes, file.name);
                    ctx.store.setActiveTool("edit");
                    ctx.showToast(`ส่ง ${file.name} เข้าเอกสารกลางพร้อม Edit / Crop / Compress ต่อทันที`, "success");
                }
            });
        } catch (err) {
            ctx.store.setLoading(false);
            console.error("[Convert] Build error:", err);
            ctx.showToast("แปลงไฟล์ไม่สำเร็จ: " + (err.message || err), "error", 4800);
        }
    }

    /* ----------------------------------------------------------------------
       LIVE PAGE-BY-PAGE PDF PREVIEW & PER-FILE FULLSCREEN EXPAND
       ---------------------------------------------------------------------- */
    function cleanupLivePreview() {
        if (local.previewObserver) {
            local.previewObserver.disconnect();
            local.previewObserver = null;
        }
        if (local.livePreviewPdfDoc) {
            NS.libs.pdf.destroyPdfDoc(local.livePreviewPdfDoc);
            local.livePreviewPdfDoc = null;
        }
        local.livePreviewBytes = null;
        local.livePreviewPageCount = 0;
    }

    function scheduleLivePreviewRebuild(ctx, delayMs) {
        clearTimeout(local.previewTimer);
        if (!local.queue.length) {
            cleanupLivePreview();
            return;
        }
        local.previewTimer = setTimeout(() => rebuildLivePreviewNow(ctx), delayMs != null ? delayMs : 220);
    }

    async function rebuildLivePreviewNow(ctx) {
        if (!local.queue.length || ctx.store.get().activeTool !== "convert") return;
        const seq = ++local.previewSeq;
        local.isBuildingPreview = true;
        renderLivePreviewBoxDOM(ctx);

        try {
            await ctx.pdf.ensureCoreReady();
            const PDFLib = global.PDFLib;
            const opt = ctx.store.get().toolOptions.convert;
            const doc = await PDFLib.PDFDocument.create();
            await appendItemsSequenceToPdf(doc, local.queue, opt, ctx);
            await applyCertifiedWatermark(doc, opt);
            await applyPageNumbers(doc, opt);
            const bytes = await doc.save({ useObjectStreams: true });
            if (seq !== local.previewSeq) return;

            const pdfjsDoc = await ctx.pdf.getPdfJsDocument(bytes);
            if (seq !== local.previewSeq) {
                ctx.pdf.destroyPdfDoc(pdfjsDoc);
                return;
            }

            cleanupLivePreview();
            local.livePreviewBytes = bytes;
            local.livePreviewPdfDoc = pdfjsDoc;
            local.livePreviewPageCount = pdfjsDoc.numPages;
            local.isBuildingPreview = false;
            renderLivePreviewBoxDOM(ctx);
        } catch (err) {
            if (seq !== local.previewSeq) return;
            local.isBuildingPreview = false;
            const box = document.getElementById("convertLivePagesGrid");
            if (box) {
                box.innerHTML = `<div style="padding:18px;color:var(--color-danger);font-size:12.5px">ไม่สามารถสร้างพรีวิวได้: ${ctx.pdf.escapeHtml(err.message || err)}</div>`;
            }
        }
    }

    function renderLivePreviewBoxDOM(ctx) {
        const metaEl = document.getElementById("convertLiveMeta");
        const gridEl = document.getElementById("convertLivePagesGrid");
        const expAllBtn = document.getElementById("btnConvertExpandAll");
        if (!gridEl) return;

        if (local.previewObserver) {
            local.previewObserver.disconnect();
            local.previewObserver = null;
        }

        if (local.isBuildingPreview) {
            if (metaEl) metaEl.textContent = "กำลังสร้างพรีวิวหน้า PDF สด...";
            if (expAllBtn) expAllBtn.disabled = true;
            if (!local.livePreviewPdfDoc) {
                gridEl.innerHTML = `<div class="mono" style="padding:28px;color:var(--text-secondary);grid-column:1/-1;text-align:center"><i class="fa-solid fa-spinner fa-spin"></i> กำลังเรนเดอร์พรีวิวรายหน้า...</div>`;
            }
            return;
        }

        if (!local.livePreviewPdfDoc || !local.livePreviewPageCount) {
            if (metaEl) metaEl.textContent = "ยังไม่มีหน้าพรีวิว";
            if (expAllBtn) expAllBtn.disabled = true;
            gridEl.innerHTML = "";
            return;
        }

        if (metaEl) {
            metaEl.textContent = `${local.livePreviewPageCount} หน้า · ${ctx.pdf.formatFileSize(local.livePreviewBytes.byteLength)}`;
        }
        if (expAllBtn) expAllBtn.disabled = false;

        const cards = [];
        for (let p = 1; p <= local.livePreviewPageCount; p++) {
            cards.push(`
                <div class="convert-live-page-card" data-cv-preview-page="${p}">
                    <div class="convert-live-page-canvas-box" data-cv-expand-page="${p}" title="คลิกเพื่อขยายดูหน้า ${p} เต็มจอ">
                        <canvas data-cv-live-canvas="${p}"></canvas>
                    </div>
                    <div class="convert-live-page-foot">
                        <span class="mono" style="font-weight:700">หน้า ${p} / ${local.livePreviewPageCount}</span>
                        <button type="button" class="card-mini-btn" data-cv-expand-page="${p}" title="ขยายดูหน้า ${p} เต็มจอ">
                            <i class="fa-solid fa-expand"></i>
                        </button>
                    </div>
                </div>
            `);
        }
        gridEl.innerHTML = cards.join("");

        const targetDoc = local.livePreviewPdfDoc;
        const rootVp = document.getElementById("stageViewport");
        local.previewObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const cv = entry.target;
                if (cv.dataset.done === "1") return;
                cv.dataset.done = "1";
                const p = Number(cv.getAttribute("data-cv-live-canvas"));
                targetDoc.getPage(p).then((pg) => {
                    const vp = pg.getViewport({ scale: 1 });
                    const scale = Math.min(0.65, 290 / Math.max(120, vp.width));
                    return ctx.pdf.renderPageToCanvas(targetDoc, p, cv, scale, 1.6);
                }).catch(() => {});
            });
        }, {
            root: rootVp,
            rootMargin: "320px 0px"
        });

        gridEl.querySelectorAll("[data-cv-live-canvas]").forEach((cv) => local.previewObserver.observe(cv));
    }

    async function expandSingleQueueItem(idx, ctx) {
        const item = local.queue[idx];
        if (!item) return;

        ctx.store.setLoading(true, `กำลังเตรียมพรีวิวเต็มจอ: ${item.name}...`);
        try {
            await ctx.pdf.ensureCoreReady();
            const PDFLib = global.PDFLib;
            const opt = ctx.store.get().toolOptions.convert;
            const doc = await PDFLib.PDFDocument.create();
            await appendItemsSequenceToPdf(doc, [item], opt, ctx);
            await applyCertifiedWatermark(doc, opt);
            await applyPageNumbers(doc, opt);
            const bytes = await doc.save({ useObjectStreams: true });
            ctx.store.setLoading(false);
            await ctx.openExpandPdfBytes(bytes, item.name, 1);
        } catch (err) {
            ctx.store.setLoading(false);
            ctx.showToast("ไม่สามารถเปิดพรีวิวไฟล์นี้ได้: " + (err.message || err), "error");
        }
    }

    /* ----------------------------------------------------------------------
       PRESETS & QUEUE OPERATIONS
       ---------------------------------------------------------------------- */
    function applyQuickPreset(presetId, ctx) {
        const store = ctx.store;
        store.setToolOption("convert", "preset", presetId, { silent: true });

        if (presetId === "general_a4") {
            store.setToolOption("convert", "pageSize", "a4", { silent: true });
            store.setToolOption("convert", "margin", 28, { silent: true });
            store.setToolOption("convert", "watermarkEnabled", false, { silent: true });
        } else if (presetId === "fit_image") {
            store.setToolOption("convert", "pageSize", "fit", { silent: true });
            store.setToolOption("convert", "margin", 0, { silent: true });
            store.setToolOption("convert", "watermarkEnabled", false, { silent: true });
        } else if (presetId === "id_card") {
            store.setToolOption("convert", "pageSize", "id_card_pair", { silent: true });
            store.setToolOption("convert", "orientation", "portrait", { silent: true });
            store.setToolOption("convert", "margin", 0, { silent: true });
            store.setToolOption("convert", "watermarkEnabled", true, { silent: true });
            store.setToolOption("convert", "outputName", "ID_Card_Copy", { silent: true });
        }
        ctx.refreshInspector();
        ctx.showToast(`ใช้พรีเซต "${PRESETS.find((p) => p.id === presetId)?.label || presetId}" แล้ว`, "info", 2000);
    }

    /* ----------------------------------------------------------------------
       INTERACTIVE CONVERT QUEUE STAGE
       ---------------------------------------------------------------------- */
    function bindStageEvents(container, ctx) {
        container.onclick = (e) => {
            const expLivePage = e.target.closest("[data-cv-expand-page]");
            if (expLivePage) {
                const p = Number(expLivePage.getAttribute("data-cv-expand-page")) || 1;
                if (local.livePreviewBytes) {
                    const outName = ctx.store.get().toolOptions.convert.outputName || "Converted_Preview.pdf";
                    ctx.openExpandPdfBytes(local.livePreviewBytes, outName, p);
                }
                return;
            }

            const actBtn = e.target.closest("[data-cv-act]");
            if (actBtn) {
                const act = actBtn.getAttribute("data-cv-act");
                const idx = Number(actBtn.getAttribute("data-idx"));
                const id = actBtn.getAttribute("data-id");

                if (act === "pickFiles") { ensureInputs(ctx); local.fileInput.click(); }
                else if (act === "camera") { ensureInputs(ctx); local.cameraInput.click(); }
                else if (act === "demo") loadDemoSampleFiles(ctx);
                else if (act === "importDoc") importActiveWorkspaceDocToQueue(ctx);
                else if (act === "expandItem") expandSingleQueueItem(idx, ctx);
                else if (act === "expandAll") {
                    if (local.livePreviewBytes) {
                        const outName = ctx.store.get().toolOptions.convert.outputName || "Converted_Preview.pdf";
                        ctx.openExpandPdfBytes(local.livePreviewBytes, outName, 1);
                    }
                } else if (act === "refreshPreview") {
                    rebuildLivePreviewNow(ctx);
                } else if (act === "sortAZ") {
                    local.queue.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
                    ctx.store.notifyToolStage();
                } else if (act === "reverse") {
                    local.queue.reverse();
                    ctx.store.notifyToolStage();
                } else if (act === "clear") {
                    local.queue = [];
                    cleanupLivePreview();
                    ctx.store.notifyToolStage();
                } else if (act === "left" && idx > 0) {
                    const [it] = local.queue.splice(idx, 1);
                    local.queue.splice(idx - 1, 0, it);
                    ctx.store.notifyToolStage();
                } else if (act === "right" && idx < local.queue.length - 1) {
                    const [it] = local.queue.splice(idx, 1);
                    local.queue.splice(idx + 1, 0, it);
                    ctx.store.notifyToolStage();
                } else if (act === "rot") {
                    const it = local.queue[idx];
                    if (it) {
                        it.rotation = ctx.pdf.normalizeAngle((it.rotation || 0) + 90);
                        ctx.store.notifyToolStage();
                    }
                } else if (act === "scan") {
                    openScanModalForItem(id, ctx);
                } else if (act === "del") {
                    local.queue.splice(idx, 1);
                    if (!local.queue.length) cleanupLivePreview();
                    ctx.store.notifyToolStage();
                }
            }
        };

        container.ondragstart = (e) => {
            const card = e.target.closest("[data-cv-idx]");
            if (!card) return;
            local.dragFromIdx = Number(card.getAttribute("data-cv-idx"));
            card.classList.add("is-dragging");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", "convert-item");
        };

        container.ondragover = (e) => {
            const card = e.target.closest("[data-cv-idx]");
            if (card && local.dragFromIdx >= 0) {
                e.preventDefault();
                card.classList.add("is-drag-target");
            }
        };

        container.ondragleave = (e) => {
            const card = e.target.closest("[data-cv-idx]");
            if (card) card.classList.remove("is-drag-target");
        };

        container.ondrop = (e) => {
            const card = e.target.closest("[data-cv-idx]");
            if (!card || local.dragFromIdx < 0) return;
            e.preventDefault();
            e.stopPropagation();
            const toIdx = Number(card.getAttribute("data-cv-idx"));
            const fromIdx = local.dragFromIdx;
            local.dragFromIdx = -1;
            if (fromIdx !== toIdx) {
                const [it] = local.queue.splice(fromIdx, 1);
                local.queue.splice(toIdx, 0, it);
                ctx.store.notifyToolStage();
            }
        };

        container.ondragend = () => {
            local.dragFromIdx = -1;
            container.querySelectorAll(".is-dragging, .is-drag-target").forEach((el) => el.classList.remove("is-dragging", "is-drag-target"));
        };
    }

    /* ----------------------------------------------------------------------
       EXPORTED TOOL MODULE CONTRACT
       ---------------------------------------------------------------------- */
    NS.tools.convert = {
        id: "convert",
        title: "Convert to PDF",
        shortLabel: "แปลงไฟล์",
        tag: "SCAN & IMPORT",
        description: "แปลงรูปภาพ กล้องสแกน DOCX, Excel/CSV, ข้อความ, PDF — ส่งเข้าเอกสารกลางเพื่อทำต่อได้ทันที",
        icon: "fa-solid fa-file-import",
        accent: "#0284C7",
        accentRgb: "2, 132, 199",
        shortcut: "6",
        primaryActionLabel: "แปลงและตรวจสอบ PDF",
        primaryActionIcon: "fa-solid fa-file-pdf",

        closeScanModal,

        usesCustomStage() {
            // Convert always shows its dedicated queue / multi-format drop stage
            return true;
        },

        canRunPrimaryAction() {
            return local.queue.length > 0;
        },

        getPrimaryActionLabel() {
            if (!local.queue.length) return "เพิ่มไฟล์เพื่อแปลงเป็น PDF";
            return `แปลงและตรวจสอบ (${local.queue.length} ไฟล์)`;
        },

        async onDropFiles(files, ctx) {
            await addFilesToQueue(files, ctx);
            return true;
        },

        onOptionChanged(key, val, ctx) {
            if (key === "preset") {
                applyQuickPreset(val, ctx);
            }
            if (local.queue.length > 0 && key !== "outputName" && key !== "outputMode") {
                scheduleLivePreviewRebuild(ctx, 200);
            }
        },

        onInspectorAction(action, payload, ctx) {
            ensureInputs(ctx);
            if (action === "pickFiles") local.fileInput.click();
            else if (action === "camera") local.cameraInput.click();
            else if (action === "demo") loadDemoSampleFiles(ctx);
            else if (action === "importDoc") importActiveWorkspaceDocToQueue(ctx);
            else if (action === "openFirstScan") {
                const firstImg = local.queue.find((q) => q.category === "image");
                if (firstImg) openScanModalForItem(firstImg.id, ctx);
                else ctx.showToast("ยังไม่มีไฟล์รูปภาพในคิวสำหรับครอป/สแกน", "warning");
            } else if (action === "setPurpose") {
                ctx.store.setToolOption("convert", "watermarkPurpose", payload);
                scheduleLivePreviewRebuild(ctx, 180);
            } else if (action === "sendReplace") {
                runConvertBuild(ctx, "replace");
            } else if (action === "sendAppend") {
                runConvertBuild(ctx, "append");
            }
        },

        async runPrimaryAction(ctx) {
            await runConvertBuild(ctx, null);
        },

        renderStage(container, ctx) {
            const state = ctx.store.get();
            const esc = ctx.pdf.escapeHtml;

            if (!local.queue.length) {
                container.innerHTML = `
                    <div class="convert-empty-stage">
                        <div class="dropzone-emblem" style="margin-bottom:4px">
                            <i class="fa-solid fa-file-import"></i>
                        </div>
                        <h2 style="margin:0;font-size:20px;font-weight:700">แปลงทุกไฟล์เป็น PDF + สแกนเอกสาร</h2>
                        <p style="margin:0;max-width:460px;font-size:13px;color:var(--text-secondary);line-height:1.6">
                            ลากไฟล์มาวางที่นี่ได้เลย รองรับ <strong>JPG / PNG / WebP / DOCX / Excel / CSV / TXT / Code / PDF</strong>
                            แปลงเสร็จส่งเข้าเอกสารกลางเพื่อไป <strong>Edit · Crop · Compress · Split · Merge</strong> ต่อได้ทันที
                        </p>
                        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:8px">
                            <button type="button" class="btn btn-tool btn-lg" data-cv-act="pickFiles">
                                <i class="fa-solid fa-folder-open"></i> เลือกไฟล์ที่ต้องการแปลง
                            </button>
                            <button type="button" class="btn btn-secondary btn-lg" data-cv-act="camera">
                                <i class="fa-solid fa-camera"></i> ถ่ายสแกนเอกสาร
                            </button>
                            <button type="button" class="btn btn-secondary btn-lg" data-cv-act="demo">
                                <i class="fa-solid fa-wand-magic-sparkles"></i> โหลดชุดตัวอย่าง (3 ไฟล์)
                            </button>
                            ${state.document.isLoaded ? `
                                <button type="button" class="btn btn-ghost btn-lg" data-cv-act="importDoc">
                                    <i class="fa-solid fa-file-arrow-down"></i> ดึงเอกสารปัจจุบันเข้าคิว
                                </button>
                            ` : ""}
                        </div>
                    </div>
                `;
                bindStageEvents(container, ctx);
                return;
            }

            const total = local.queue.length;
            const cardsHtml = local.queue.map((item, idx) => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.binary;
                const canRot = item.category === "image" || item.category === "pdf";
                const isImg = item.category === "image";

                return `
                    <article class="studio-page-card" draggable="true" data-cv-idx="${idx}">
                        <div class="card-head">
                            <span class="convert-badge-type" style="background:${meta.color}">
                                <i class="${meta.icon}"></i> ${meta.label}
                            </span>
                            <span class="mono" style="font-weight:700">#${idx + 1}</span>
                        </div>

                        <div class="card-preview-box">
                            ${item.rotation ? `<span class="rot-badge">${item.rotation}°</span>` : ""}
                            ${item.cropped ? `<span class="select-check-badge" style="background:#059669" title="ครอป/สแกนแล้ว"><i class="fa-solid fa-wand-magic-sparkles"></i></span>` : ""}
                            ${isImg
                                ? `<img src="${item.workingDataUrl}" alt="${esc(item.name)}" style="max-width:100%;max-height:100%;object-fit:contain;transform:rotate(${item.rotation || 0}deg);transition:transform 0.2s ease">`
                                : `<div class="card-blank-placeholder" style="color:${meta.color}">
                                        <i class="${meta.icon}" style="font-size:34px"></i>
                                        <span style="color:var(--text-primary);font-weight:700;max-width:90%" class="truncate">${esc(item.name)}</span>
                                        <span style="font-size:10px;color:var(--text-secondary)">${ctx.pdf.formatFileSize(item.size)}</span>
                                   </div>`
                            }
                        </div>

                        <div class="card-foot">
                            <div class="card-foot-meta">
                                <span class="truncate" style="font-size:11.5px;font-weight:600;min-width:0" title="${esc(item.name)}">${esc(item.name)}</span>
                                <span class="mono" style="font-size:10px;color:var(--text-secondary);flex-shrink:0;white-space:nowrap">${ctx.pdf.formatFileSize(item.size)}</span>
                            </div>
                            <div class="card-actions-bar">
                                <button type="button" class="card-mini-btn" data-cv-act="expandItem" data-idx="${idx}" title="ขยายดูพรีวิวไฟล์นี้เต็มจอ"><i class="fa-solid fa-expand"></i></button>
                                ${isImg ? `<button type="button" class="card-mini-btn" data-cv-act="scan" data-id="${item.id}" title="ครอปและสแกนภาพ (Cropper.js)" style="color:var(--color-convert)"><i class="fa-solid fa-crop"></i></button>` : ""}
                                ${canRot ? `<button type="button" class="card-mini-btn" data-cv-act="rot" data-idx="${idx}" title="หมุน +90°"><i class="fa-solid fa-rotate-right"></i></button>` : ""}
                                <button type="button" class="card-mini-btn" data-cv-act="left" data-idx="${idx}" title="ย้ายซ้าย" ${idx === 0 ? "disabled" : ""}><i class="fa-solid fa-chevron-left"></i></button>
                                <button type="button" class="card-mini-btn" data-cv-act="right" data-idx="${idx}" title="ย้ายขวา" ${idx === total - 1 ? "disabled" : ""}><i class="fa-solid fa-chevron-right"></i></button>
                                <button type="button" class="card-mini-btn is-danger" data-cv-act="del" data-idx="${idx}" title="ลบออกจากคิว"><i class="fa-solid fa-trash"></i></button>
                            </div>
                        </div>
                    </article>
                `;
            }).join("");

            container.innerHTML = `
                <div class="tool-stage-bar">
                    <div class="tool-stage-bar-group">
                        <span class="mono" style="font-weight:700;font-size:12.5px">
                            คิวแปลงเป็น PDF: <span style="color:var(--tool-accent)">${total}</span> ไฟล์
                        </span>
                    </div>
                    <div class="tool-stage-bar-group">
                        <button type="button" class="btn btn-tool btn-sm" data-cv-act="pickFiles"><i class="fa-solid fa-plus"></i> เพิ่มไฟล์</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-cv-act="camera"><i class="fa-solid fa-camera"></i> สแกน</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-cv-act="sortAZ" ${total < 2 ? "disabled" : ""}>A→Z</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-cv-act="reverse" ${total < 2 ? "disabled" : ""}>กลับลำดับ</button>
                        <button type="button" class="btn btn-ghost btn-sm" data-cv-act="clear"><i class="fa-solid fa-trash-can"></i> ล้างคิว</button>
                    </div>
                </div>

                <div class="studio-card-grid size-sm">
                    ${cardsHtml}
                    <div class="add-more-card" style="min-height:190px">
                        <i class="fa-solid fa-file-circle-plus" style="font-size:22px;color:var(--tool-accent)"></i>
                        <div style="font-weight:700;font-size:12.5px;color:var(--text-primary)">เพิ่มไฟล์ต่อท้ายคิว</div>
                        <button type="button" class="btn btn-tool btn-sm" data-cv-act="pickFiles"><i class="fa-solid fa-plus"></i> เลือกไฟล์</button>
                    </div>
                </div>

                <!-- Live Page-by-Page PDF Preview Section -->
                <section class="convert-live-section" aria-label="พรีวิวหน้า PDF แบบสด">
                    <div class="convert-live-head">
                        <div style="display:flex;align-items:center;gap:10px;min-width:0">
                            <span class="active-tool-pill"><i class="fa-regular fa-eye"></i> พรีวิวหน้า PDF สด</span>
                            <span id="convertLiveMeta" class="mono" style="font-size:11.5px;color:var(--text-secondary)">กำลังเตรียมพรีวิว...</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px">
                            <button type="button" class="btn btn-secondary btn-sm" data-cv-act="refreshPreview" title="อัปเดตพรีวิวใหม่">
                                <i class="fa-solid fa-arrows-rotate"></i> รีเฟรช
                            </button>
                            <button id="btnConvertExpandAll" type="button" class="btn btn-tool btn-sm" data-cv-act="expandAll" disabled>
                                <i class="fa-solid fa-expand"></i> ขยายดูเต็มจอ
                            </button>
                        </div>
                    </div>
                    <div id="convertLivePagesGrid" class="convert-live-pages"></div>
                </section>
            `;

            bindStageEvents(container, ctx);
            renderLivePreviewBoxDOM(ctx);
            scheduleLivePreviewRebuild(ctx, 120);
        },

        renderInspector(state) {
            const opt = state.toolOptions.convert;
            const doc = state.document;
            const hasImages = local.queue.some((q) => q.category === "image");
            const actualExt = (opt.outputMode === "zip" && local.queue.length > 1) ? ".zip" : ".pdf";

            return `
                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-file-import"></i> นำเข้าต้นฉบับ</span>
                        <span class="mono" style="font-size:11px;color:var(--tool-accent);font-weight:700">${local.queue.length} ไฟล์</span>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <button type="button" class="btn btn-tool btn-sm" data-tool-action="pickFiles">
                            <i class="fa-solid fa-folder-open"></i> เพิ่มไฟล์
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="camera">
                            <i class="fa-solid fa-camera"></i> ถ่ายสแกน
                        </button>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="openFirstScan" ${!hasImages ? "disabled" : ""}>
                            <i class="fa-solid fa-crop"></i> ครอป/สแกนภาพ
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm" data-tool-action="demo">
                            <i class="fa-solid fa-wand-magic-sparkles"></i> ไฟล์ตัวอย่าง
                        </button>
                    </div>
                    ${doc.isLoaded ? `
                        <button type="button" class="btn btn-ghost btn-sm btn-block" data-tool-action="importDoc">
                            <i class="fa-solid fa-file-arrow-down"></i> ดึงเอกสารปัจจุบันเข้าคิว
                        </button>
                    ` : ""}
                </div>

                ${local.queue.length > 0 ? `
                    <div class="panel-section">
                        <div class="panel-section-head">
                            <span class="panel-section-title"><i class="fa-solid fa-paper-plane"></i> ส่งเข้าเอกสารกลางทันที</span>
                        </div>
                        <button type="button" class="btn btn-secondary btn-sm btn-block" data-tool-action="sendReplace">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i> แปลงและเปิดใน Workspace (ทำต่อได้ทุกโหมด)
                        </button>
                        ${doc.isLoaded ? `
                            <button type="button" class="btn btn-ghost btn-sm btn-block" data-tool-action="sendAppend">
                                <i class="fa-solid fa-plus"></i> แปลงแล้วต่อท้ายเอกสารกลางปัจจุบัน
                            </button>
                        ` : ""}
                    </div>
                ` : ""}

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-bolt"></i> พรีเซตด่วน</span>
                    </div>
                    <div class="seg-grid seg-grid-3">
                        ${PRESETS.map((p) => `
                            <button type="button" class="choice-btn ${opt.preset === p.id ? "is-active" : ""}" data-set-opt="preset" data-val="${p.id}">
                                <span>${p.label}</span>
                                <small>${p.desc}</small>
                            </button>
                        `).join("")}
                    </div>
                </div>

                <div class="panel-section">
                    <div class="panel-section-head">
                        <span class="panel-section-title"><i class="fa-solid fa-file-lines"></i> จัดหน้า &amp; คุณภาพ</span>
                    </div>
                    <div class="field-group">
                        <label class="field-label"><span>ชื่อไฟล์ผลลัพธ์</span><span class="mono">${actualExt}</span></label>
                        <input class="field-input" type="text" value="${NS.libs.pdf.escapeHtml(opt.outputName)}" data-opt="outputName">
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <div class="field-group">
                            <label class="field-label"><span>ขนาดหน้า</span></label>
                            <select class="field-select" data-opt="pageSize">
                                <option value="a4" ${opt.pageSize === "a4" ? "selected" : ""}>A4</option>
                                <option value="letter" ${opt.pageSize === "letter" ? "selected" : ""}>Letter</option>
                                <option value="fit" ${opt.pageSize === "fit" ? "selected" : ""}>พอดีรูป</option>
                                <option value="id_card_pair" ${opt.pageSize === "id_card_pair" ? "selected" : ""}>บัตร 2-in-1</option>
                            </select>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>แนวหน้า</span></label>
                            <select class="field-select" data-opt="orientation">
                                <option value="auto" ${opt.orientation === "auto" ? "selected" : ""}>อัตโนมัติ</option>
                                <option value="portrait" ${opt.orientation === "portrait" ? "selected" : ""}>แนวตั้ง</option>
                                <option value="landscape" ${opt.orientation === "landscape" ? "selected" : ""}>แนวนอน</option>
                            </select>
                        </div>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <div class="field-group">
                            <label class="field-label"><span>ขอบกระดาษ</span></label>
                            <select class="field-select" data-opt="margin" data-type="number">
                                <option value="0" ${opt.margin === 0 ? "selected" : ""}>ไร้ขอบ (0mm)</option>
                                <option value="28" ${opt.margin === 28 ? "selected" : ""}>มาตรฐาน (10mm)</option>
                                <option value="56" ${opt.margin === 56 ? "selected" : ""}>กว้าง (20mm)</option>
                            </select>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>ความละเอียด</span></label>
                            <select class="field-select mono" data-opt="dpi" data-type="number">
                                <option value="150" ${opt.dpi === 150 ? "selected" : ""}>150 DPI</option>
                                <option value="220" ${opt.dpi === 220 ? "selected" : ""}>220 DPI</option>
                                <option value="300" ${opt.dpi === 300 ? "selected" : ""}>300 DPI</option>
                            </select>
                        </div>
                    </div>
                    <div class="seg-grid seg-grid-2">
                        <div class="field-group">
                            <label class="field-label"><span>โหมดส่งออก</span></label>
                            <select class="field-select" data-opt="outputMode">
                                <option value="merge" ${opt.outputMode === "merge" ? "selected" : ""}>รวม 1 PDF</option>
                                <option value="zip" ${opt.outputMode === "zip" ? "selected" : ""}>แยกไฟล์ ZIP</option>
                            </select>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>การบีบอัดภาพ</span></label>
                            <select class="field-select" data-opt="compression">
                                <option value="jpeg90" ${opt.compression === "jpeg90" ? "selected" : ""}>JPEG 90%</option>
                                <option value="jpeg75" ${opt.compression === "jpeg75" ? "selected" : ""}>JPEG 75%</option>
                                <option value="png" ${opt.compression === "png" ? "selected" : ""}>PNG คมชัด</option>
                            </select>
                        </div>
                    </div>
                    <label class="toggle-row">
                        <span>ใส่เลขหน้าอัตโนมัติ</span>
                        <input type="checkbox" ${opt.addPageNumbers ? "checked" : ""} data-opt="addPageNumbers" data-type="bool">
                    </label>
                    <label class="toggle-row">
                        <span>แสดงชื่อไฟล์บนหัวกระดาษ</span>
                        <input type="checkbox" ${opt.showFileHeader ? "checked" : ""} data-opt="showFileHeader" data-type="bool">
                    </label>
                </div>

                <div class="panel-section">
                    <label class="toggle-row">
                        <span>ลายน้ำรับรอง "สำเนาถูกต้อง"</span>
                        <input type="checkbox" ${opt.watermarkEnabled ? "checked" : ""} data-opt="watermarkEnabled" data-type="bool">
                    </label>
                    ${opt.watermarkEnabled ? `
                        <div class="field-group">
                            <input class="field-input" type="text" placeholder="บรรทัดที่ 1" value="${NS.libs.pdf.escapeHtml(opt.watermarkLine1)}" data-opt="watermarkLine1">
                            <input class="field-input" type="text" placeholder="ใช้สำหรับ... (บรรทัดที่ 2)" value="${NS.libs.pdf.escapeHtml(opt.watermarkPurpose)}" data-opt="watermarkPurpose">
                        </div>
                        <div style="display:flex;flex-direction:column;gap:4px">
                            ${QUICK_PURPOSES.map((p) => `
                                <button type="button" class="btn btn-ghost btn-sm" style="justify-content:flex-start;font-size:11px" data-tool-action="setPurpose" data-payload="${NS.libs.pdf.escapeHtml(p)}">
                                    + ${NS.libs.pdf.escapeHtml(p)}
                                </button>
                            `).join("")}
                        </div>
                        <div class="swatch-row">
                            <button type="button" class="swatch-dot ${opt.watermarkColor === "#1D4ED8" ? "is-active" : ""}" style="background:#1D4ED8" data-set-opt="watermarkColor" data-val="#1D4ED8" title="หมึกน้ำเงิน"></button>
                            <button type="button" class="swatch-dot ${opt.watermarkColor === "#111827" ? "is-active" : ""}" style="background:#111827" data-set-opt="watermarkColor" data-val="#111827" title="หมึกดำ"></button>
                            <button type="button" class="swatch-dot ${opt.watermarkColor === "#E11D48" ? "is-active" : ""}" style="background:#E11D48" data-set-opt="watermarkColor" data-val="#E11D48" title="หมึกแดง"></button>
                        </div>
                        <div class="field-group">
                            <label class="field-label"><span>ความเข้มลายน้ำ</span><span class="mono">${opt.watermarkOpacity}%</span></label>
                            <input class="field-range" type="range" min="20" max="100" value="${opt.watermarkOpacity}" data-opt="watermarkOpacity" data-type="number">
                        </div>
                        <label class="toggle-row">
                            <span>เส้นขีดคร่อม 2 เส้น</span>
                            <input type="checkbox" ${opt.watermarkCrossLines ? "checked" : ""} data-opt="watermarkCrossLines" data-type="bool">
                        </label>
                    ` : ""}
                </div>
            `;
        }
    };
})(window);
