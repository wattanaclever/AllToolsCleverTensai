/* ==========================================================================
   CLEVERTENSAI CORE — APPS REGISTRY (Single Source of Truth)
   Shared by Portal (index.html), Global Navbar, PDF Studio, and all apps.
   Update app URLs/versions in this ONE file as each phase completes.
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = (global.CleverCore = global.CleverCore || {});
    if (Core.appsRegistry) return;

    function detectBasePath() {
        const meta = document.querySelector('meta[name="ct-base-path"]');
        if (meta && meta.getAttribute("content") !== null) {
            return meta.getAttribute("content");
        }

        const script = document.currentScript;
        if (script) {
            const rawAttr = (script.getAttribute("src") || "").replace(/\\/g, "/");
            const idx = rawAttr.indexOf("core/js/apps-registry.js");
            if (idx >= 0) {
                return rawAttr.slice(0, idx);
            }
        }

        // Fallback for subfolder detection (matches all app folders)
        const path = (global.location.pathname || "").replace(/\\/g, "/");
        if (/\/(PDF|HomeExcelUnlock|ExcelUnlock|HomeQRcode|QRCode|UnitConverter|BgRemoverStudio|BgRemover|HomeMixColor|MixColor)\//i.test(path)) {
            return "../";
        }
        return "";
    }

    const basePath = detectBasePath();

    const WEB_APPS = [
        {
            id: "webapp-pdf",
            title: "PDF Studio Suite",
            subtitle: "PDF STUDIO SUITE",
            category: "DOCUMENT",
            version: "v2.0",
            description: "สตูดิโอจัดการเอกสาร PDF ครบวงจรในหน้าจอเดียว แก้ไข-เซ็นชื่อ รวมไฟล์ แยกหน้า ครอป บีบอัด และแปลงเอกสารแบบ 100% Client-Side",
            url: "PDF/HomePDF.html",
            previewType: "pdf",
            icon: "fa-solid fa-file-pdf",
            accentHex: "#FB7185",
            accentRgb: "251, 113, 133",
            tags: [
                { label: "Edit", query: "?tool=edit" },
                { label: "Merge", query: "?tool=merge" },
                { label: "Split", query: "?tool=split" },
                { label: "Crop", query: "?tool=crop" },
                { label: "Compress", query: "?tool=compress" },
                { label: "Convert", query: "?tool=convert" }
            ]
        },
        {
            id: "webapp-excel",
            title: "Excel Unlock Pro",
            subtitle: "EXCEL UNLOCK STUDIO",
            category: "SECURITY",
            version: "v3.0",
            description: "สตูดิโอปลดล็อกและตรวจสอบโครงสร้างไฟล์ Excel (.xlsx, .xlsm) ระดับ OpenXML ปลดล็อกแผ่นงาน สมุดงาน และ VBA Macro ดูตัวอย่างชีต ตรวจไฟล์บวม และปลดล็อกหลายไฟล์พร้อมกันเป็น ZIP",
            url: "HomeExcelUnlock/HomeExcelUnlock.html",
            previewType: "excel",
            icon: "fa-solid fa-file-excel",
            accentHex: "#34D399",
            accentRgb: "52, 211, 153",
            tags: ["Sheet & VBA Unlock", "Quick Sheet Peek", "Batch ZIP & Audit"]
        },
        {
            id: "webapp-qr",
            title: "QR Code Studio Pro",
            subtitle: "QR CODE STUDIO",
            category: "UTILITY",
            version: "v3.0",
            description: "สตูดิโอสร้าง QR Code มาตรฐาน ISO/IEC 18004 รองรับข้อความ ลิงก์ URL พร้อมเพย์ EMVCo Wi-Fi โทร/อีเมล ตกแต่งลายจุด/ตากรอบ/Gradient/กรอบป้าย ส่งออก PNG 4K, Vector SVG และสร้างชุดแบบการ์ด .ZIP/A4",
            url: "HomeQRcode/HomeQRcode.html",
            previewType: "qr",
            icon: "fa-solid fa-qrcode",
            accentHex: "#38BDF8",
            accentRgb: "56, 189, 248",
            tags: ["PromptPay EMVCo", "Style & Frame 4K", "Batch Cards & A4"]
        },
        {
            id: "webapp-unit",
            title: "Unit Converter Suite",
            subtitle: "UNIT CONVERTER STUDIO",
            category: "UTILITY",
            version: "v2.0",
            description: "ระบบแปลงมาตราวัดอเนกประสงค์ 12 หมวดหมู่ ครอบคลุมทั้งหน่วยสากลและมาตราไทย (ซม.-นิ้ว, ไร่-งาน-วา, บาททองคำ, อุณหภูมิ, พื้นที่) พร้อมตารางเทียบค่าแบบเรียลไทม์",
            url: "UnitConverter/UnitConverter.html",
            previewType: "unit",
            icon: "fa-solid fa-ruler-combined",
            accentHex: "#FBBF24",
            accentRgb: "251, 191, 36",
            tags: ["12 หมวดมาตราวัด", "หน่วยสากล & ไทย", "Real-Time Matrix"]
        },
        {
            id: "webapp-color",
            title: "Color Mixer & Formula Studio",
            subtitle: "COLOR MIXER STUDIO",
            category: "DESIGN & LAB",
            version: "v2.0",
            description: "สตูดิโอผสมสีและคำนวณสูตรแม่สีทดแทน รองรับ 12 ระบบสี (CMYK, HEX, RGB, LAB, OKLCH) คลังสี 240 เฉด พร้อมระบบคำนวณสูตรจากสีเป้าหมายและใบพิมพ์สูตร",
            url: "HomeMixColor/HomeMixColor.html",
            previewType: "color",
            icon: "fa-solid fa-droplet",
            accentHex: "#A78BFA",
            accentRgb: "167, 139, 250",
            tags: ["12 ระบบสี", "คลังสี 240 เฉด", "Formula Solver"]
        },
        {
            id: "webapp-bgremover",
            title: "Background Studio Pro",
            subtitle: "BACKGROUND STUDIO",
            category: "DESIGN & LAB",
            version: "v3.0",
            description: "สตูดิโอลบพื้นหลังและไดคัทภาพด้วย 2x Supersampled Worker AI พร้อม Edge Choke เปลี่ยนพื้นหลังจริง (สี/Gradient/รูป) ปรับสีวัตถุ กรอบสัดส่วน 1:1/4:5 และ Batch AI ส่งออก .ZIP แบบ Pure CSS 100%",
            url: "BgRemoverStudio/BgRemoverStudio.html",
            previewType: "image",
            icon: "fa-solid fa-wand-magic-sparkles",
            accentHex: "#2DD4BF",
            accentRgb: "45, 212, 191",
            tags: ["2x AI & Edge Choke", "Replace BG & Polish", "Batch AI & ZIP"]
        }
    ];

    function getCurrentFile() {
        const path = (global.location.pathname || "").replace(/\\/g, "/");
        return path.split("/").pop() || "index.html";
    }

    function isIndexPage() {
        const file = getCurrentFile().toLowerCase();
        return file === "index.html" || file === "" || file === "index_2.html" || file === "index_3.html";
    }

    function getCurrentApp() {
        if (isIndexPage()) return null;
        const file = getCurrentFile().toLowerCase();
        return WEB_APPS.find((app) => {
            const clean = (app.url || "").replace(/^\.\//, "");
            return clean.split("/").pop().toLowerCase() === file;
        }) || null;
    }

    function resolveUrl(relativeUrl, customBase) {
        const base = typeof customBase === "string" ? customBase : basePath;
        const clean = String(relativeUrl || "").replace(/^\.\//, "");
        return base + clean;
    }

    Core.basePath = basePath;
    Core.apps = WEB_APPS;
    Core.appsRegistry = {
        basePath,
        list: () => WEB_APPS,
        getById: (id) => WEB_APPS.find((a) => a.id === id) || null,
        getCurrentFile,
        isIndexPage,
        getCurrentApp,
        resolveUrl
    };
})(window);
