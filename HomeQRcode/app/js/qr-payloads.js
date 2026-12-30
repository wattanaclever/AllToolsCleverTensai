/* ==========================================================================
   HOMEQRCODE v3.1 — PAYLOAD GENERATORS, THAI BANK THEMES & MAP ROUTE BUILDER
   Supports: Text, URL, PromptPay EMVCo (CRC-16), Bank Account Info, 7 Thai
   Banks (Brand + Pastel themes + Minimal Vector Emblems), Wi-Fi, vCard 3.0,
   Interactive Map (Link / Pin / A->B Directions), Phone/Email, and Batch.
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.QRStudio = global.QRStudio || {});

    /* ----------------------------------------------------------------------
       THAI BANK CATALOG (Brand Tone + Soft Pastel Tone + Vector SVG Emblem)
       All pastel tones keep QR dots deep & high-contrast so scanning stays 100%
       reliable while the card background & accents feel soft pastel luxury.
       ---------------------------------------------------------------------- */
    const THAI_BANKS = [
        {
            id: "promptpay",
            code: "PP",
            nameTh: "พร้อมเพย์มาตรฐาน",
            nameEn: "THAI QR PROMPTPAY",
            swatch: "#113F82",
            pastelSwatch: "#DBEAFE",
            brand:  { fg: "#0F2F64", fg2: "#1D4ED8", bg: "#FFFFFF", accent: "#113F82", eye: "#0F2F64", emblemBg: "#113F82", emblemFg: "#FFFFFF" },
            pastel: { fg: "#1E3A8A", fg2: "#2563EB", bg: "#EFF6FF", accent: "#60A5FA", eye: "#1E3A8A", emblemBg: "#DBEAFE", emblemFg: "#1E3A8A" }
        },
        {
            id: "kbank",
            code: "K+",
            nameTh: "กสิกรไทย",
            nameEn: "KASIKORNBANK",
            swatch: "#138F2D",
            pastelSwatch: "#DCFCE7",
            brand:  { fg: "#0E6B22", fg2: "#16A34A", bg: "#FFFFFF", accent: "#138F2D", eye: "#0E6B22", emblemBg: "#138F2D", emblemFg: "#FFFFFF" },
            pastel: { fg: "#14532D", fg2: "#15803D", bg: "#F0FDF4", accent: "#4ADE80", eye: "#14532D", emblemBg: "#DCFCE7", emblemFg: "#14532D" }
        },
        {
            id: "scb",
            code: "SCB",
            nameTh: "ไทยพาณิชย์",
            nameEn: "SCB EASY",
            swatch: "#4E2A84",
            pastelSwatch: "#F3E8FF",
            brand:  { fg: "#3B1D66", fg2: "#7C3AED", bg: "#FFFFFF", accent: "#4E2A84", eye: "#4E2A84", emblemBg: "#4E2A84", emblemFg: "#FFFFFF" },
            pastel: { fg: "#4C1D95", fg2: "#6D28D9", bg: "#FAF5FF", accent: "#C084FC", eye: "#4C1D95", emblemBg: "#F3E8FF", emblemFg: "#4C1D95" }
        },
        {
            id: "ktb",
            code: "KTB",
            nameTh: "กรุงไทย",
            nameEn: "KRUNGTHAI NEXT",
            swatch: "#1BA5E0",
            pastelSwatch: "#E0F2FE",
            brand:  { fg: "#075985", fg2: "#0284C7", bg: "#FFFFFF", accent: "#1BA5E0", eye: "#0369A1", emblemBg: "#1BA5E0", emblemFg: "#FFFFFF" },
            pastel: { fg: "#0C4A6E", fg2: "#0284C7", bg: "#F0F9FF", accent: "#38BDF8", eye: "#0C4A6E", emblemBg: "#E0F2FE", emblemFg: "#0C4A6E" }
        },
        {
            id: "bbl",
            code: "BBL",
            nameTh: "กรุงเทพ",
            nameEn: "BANGKOK BANK",
            swatch: "#1E4598",
            pastelSwatch: "#E0E7FF",
            brand:  { fg: "#172554", fg2: "#1E4598", bg: "#FFFFFF", accent: "#1E4598", eye: "#1E4598", emblemBg: "#1E4598", emblemFg: "#FFFFFF" },
            pastel: { fg: "#1E3A8A", fg2: "#3730A3", bg: "#EEF2FF", accent: "#818CF8", eye: "#1E3A8A", emblemBg: "#E0E7FF", emblemFg: "#1E3A8A" }
        },
        {
            id: "bay",
            code: "BAY",
            nameTh: "กรุงศรี",
            nameEn: "KRUNGSRI",
            swatch: "#EAB308",
            pastelSwatch: "#FEF9C3",
            brand:  { fg: "#523508", fg2: "#92400E", bg: "#FFFFFF", accent: "#D97706", eye: "#78350F", emblemBg: "#FACC15", emblemFg: "#422006" },
            pastel: { fg: "#713F12", fg2: "#A16207", bg: "#FEFCE8", accent: "#FBBF24", eye: "#713F12", emblemBg: "#FEF08A", emblemFg: "#713F12" }
        },
        {
            id: "ttb",
            code: "ttb",
            nameTh: "ทีทีบี",
            nameEn: "TTB TOUCH",
            swatch: "#0050F0",
            pastelSwatch: "#DBEAFE",
            brand:  { fg: "#0037A8", fg2: "#0050F0", bg: "#FFFFFF", accent: "#FF6B00", eye: "#0050F0", emblemBg: "#0050F0", emblemFg: "#FFFFFF" },
            pastel: { fg: "#1E3A8A", fg2: "#2563EB", bg: "#EFF6FF", accent: "#FB923C", eye: "#1D4ED8", emblemBg: "#FFEDD5", emblemFg: "#C2410C" }
        },
        {
            id: "gsb",
            code: "GSB",
            nameTh: "ออมสิน",
            nameEn: "GSB MYMO",
            swatch: "#EB198D",
            pastelSwatch: "#FCE7F3",
            brand:  { fg: "#9D174D", fg2: "#DB2777", bg: "#FFFFFF", accent: "#EB198D", eye: "#BE185D", emblemBg: "#EB198D", emblemFg: "#FFFFFF" },
            pastel: { fg: "#831843", fg2: "#BE185D", bg: "#FDF2F8", accent: "#F472B6", eye: "#831843", emblemBg: "#FCE7F3", emblemFg: "#831843" }
        }
    ];

    function getBankById(id) {
        return THAI_BANKS.find((b) => b.id === id) || THAI_BANKS[0];
    }

    function createBankEmblemDataUrl(bankId, tone) {
        const bank = getBankById(bankId);
        const pal = tone === "pastel" ? bank.pastel : bank.brand;
        const fontSize = bank.code.length >= 3 ? 34 : 42;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">` +
            `<rect width="120" height="120" rx="28" fill="${pal.emblemBg}"/>` +
            `<circle cx="96" cy="24" r="9" fill="${pal.accent}" opacity="0.55"/>` +
            `<text x="60" y="65" text-anchor="middle" dominant-baseline="central" fill="${pal.emblemFg}" ` +
            `font-family="'Space Grotesk','Prompt',sans-serif" font-weight="800" font-size="${fontSize}" letter-spacing="-0.5">${bank.code}</text>` +
            `</svg>`;
        return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    }

    /* ----------------------------------------------------------------------
       1. URL NORMALIZER
       ---------------------------------------------------------------------- */
    function normalizeUrl(rawInput, defaultProto) {
        const trimmed = String(rawInput || "").trim();
        if (!trimmed) return "";
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed) || /^(mailto:|tel:|sms:)/i.test(trimmed)) {
            return trimmed;
        }
        if (!/\s/.test(trimmed) && (trimmed.toLowerCase().startsWith("www.") || /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/?#].*)?$/.test(trimmed))) {
            return (defaultProto === "http://" ? "http://" : "https://") + trimmed;
        }
        return trimmed;
    }

    /* ----------------------------------------------------------------------
       2. WI-FI PAYLOAD (Supports WPA/WPA2, WEP, Open, and Hidden SSID)
       ---------------------------------------------------------------------- */
    function buildWifiPayload(cfg) {
        const ssid = String(cfg.ssid || "").trim();
        if (!ssid) return "";
        const pass = String(cfg.password || "");
        const type = cfg.encryption || "WPA";
        const hidden = Boolean(cfg.hidden);
        const esc = (s) => s.replace(/([\\;,:"])/g, "\\$1");
        let out = "WIFI:T:" + type + ";S:" + esc(ssid) + ";P:" + (type === "nopass" ? "" : esc(pass)) + ";";
        if (hidden) out += "H:true;";
        out += ";";
        return out;
    }

    /* ----------------------------------------------------------------------
       3. PROMPTPAY EMVCo STANDARD (CRC-16/CCITT-FALSE, poly 0x1021, init 0xFFFF)
       ---------------------------------------------------------------------- */
    function crc16CcittFalse(str) {
        let crc = 0xFFFF;
        for (let i = 0; i < str.length; i++) {
            crc ^= (str.charCodeAt(i) & 0xFF) << 8;
            for (let b = 0; b < 8; b++) {
                if (crc & 0x8000) {
                    crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
                } else {
                    crc = (crc << 1) & 0xFFFF;
                }
            }
        }
        return crc.toString(16).toUpperCase().padStart(4, "0");
    }

    function tlv(tag, value) {
        const v = String(value);
        const len = String(v.length).padStart(2, "0");
        return tag + len + v;
    }

    function sanitizePromptPayTarget(raw) {
        const digits = String(raw || "").replace(/[^0-9]/g, "");
        if (!digits) return { valid: false, type: "empty", digits: "", formatted: "", reason: "กรุณากรอกเบอร์มือถือหรือเลขบัตรประชาชน/นิติบุคคลที่ผูกพร้อมเพย์" };

        if (digits.length === 10 && digits.startsWith("0")) {
            return {
                valid: true,
                type: "mobile",
                subtag: "01",
                value: "0066" + digits.slice(1),
                label: "เบอร์มือถือพร้อมเพย์",
                formatted: digits.slice(0, 3) + "-" + digits.slice(3, 6) + "-" + digits.slice(6)
            };
        }
        if (digits.length === 11 && digits.startsWith("66")) {
            return {
                valid: true,
                type: "mobile",
                subtag: "01",
                value: "00" + digits,
                label: "เบอร์มือถือพร้อมเพย์",
                formatted: "0" + digits.slice(2, 4) + "-" + digits.slice(4, 7) + "-" + digits.slice(7)
            };
        }
        if (digits.length === 13) {
            return {
                valid: true,
                type: "taxid",
                subtag: "02",
                value: digits,
                label: "เลขบัตรประชาชน / ผู้เสียภาษี",
                formatted: digits.slice(0, 1) + "-" + digits.slice(1, 5) + "-" + digits.slice(5, 10) + "-" + digits.slice(10, 12) + "-" + digits.slice(12)
            };
        }
        if (digits.length === 15) {
            return {
                valid: true,
                type: "ewallet",
                subtag: "03",
                value: digits,
                label: "E-Wallet ID (15 หลัก)",
                formatted: digits
            };
        }

        return {
            valid: false,
            type: "invalid",
            digits,
            formatted: digits,
            reason: "ต้องเป็นเบอร์มือถือ 10 หลัก (ขึ้นต้นด้วย 0), เลขบัตรประชาชน/ผู้เสียภาษี 13 หลัก หรือ E-Wallet 15 หลัก (ปัจจุบัน " + digits.length + " หลัก)"
        };
    }

    function buildPromptPayPayload(cfg) {
        const targetInfo = sanitizePromptPayTarget(cfg.target);
        if (!targetInfo.valid) {
            return { payload: "", targetInfo, amountVal: null, error: targetInfo.reason };
        }

        const rawAmt = String(cfg.amount || "").trim().replace(/,/g, "");
        let amountStr = "";
        let amountVal = null;
        if (rawAmt !== "") {
            const num = Number(rawAmt);
            if (!Number.isFinite(num) || num <= 0 || num > 99999999.99) {
                return { payload: "", targetInfo, amountVal: null, error: "จำนวนเงินต้องมากกว่า 0 และไม่เกิน 99,999,999.99 บาท" };
            }
            amountVal = num;
            amountStr = num.toFixed(2);
        }

        const merchantAccount =
            tlv("00", "A000000677010111") +
            tlv(targetInfo.subtag, targetInfo.value);

        const parts = [
            tlv("00", "01"),
            tlv("01", amountStr ? "12" : "11"),
            tlv("29", merchantAccount),
            tlv("58", "TH"),
            tlv("53", "764")
        ];
        if (amountStr) parts.push(tlv("54", amountStr));

        const body = parts.join("") + "6304";
        return {
            payload: body + crc16CcittFalse(body),
            targetInfo,
            amountVal,
            error: ""
        };
    }

    function formatBankAccountNumber(raw) {
        const d = String(raw || "").replace(/[^0-9]/g, "");
        if (d.length === 10) return d.slice(0, 3) + "-" + d.slice(3, 4) + "-" + d.slice(4, 9) + "-" + d.slice(9);
        if (d.length === 12) return d.slice(0, 4) + "-" + d.slice(4, 8) + "-" + d.slice(8);
        return String(raw || "").trim();
    }

    function buildBankAccountPayload(cfg) {
        const bank = getBankById(cfg.bankId);
        const accNo = String(cfg.accountNumber || "").trim();
        const accName = String(cfg.accountName || "").trim();
        const note = String(cfg.note || "").trim();
        if (!accNo) return { payload: "", formattedAcc: "", bank };

        const formattedAcc = formatBankAccountNumber(accNo);
        const lines = [
            "ธนาคาร: " + bank.nameTh + " (" + bank.code + ")",
            "เลขที่บัญชี: " + formattedAcc
        ];
        if (accName) lines.push("ชื่อบัญชี: " + accName);
        if (note) lines.push("หมายเหตุ: " + note);
        return { payload: lines.join("\n"), formattedAcc, bank };
    }

    /* ----------------------------------------------------------------------
       4. VCARD 3.0 (Digital Business Card)
       ---------------------------------------------------------------------- */
    function buildVCardPayload(cfg) {
        const first = String(cfg.firstName || "").trim();
        const last = String(cfg.lastName || "").trim();
        const org = String(cfg.org || "").trim();
        const title = String(cfg.title || "").trim();
        const phone = String(cfg.phone || "").trim();
        const email = String(cfg.email || "").trim();
        const website = String(cfg.website || "").trim();
        const address = String(cfg.address || "").trim();

        const fullName = [first, last].filter(Boolean).join(" ") || org;
        if (!fullName && !phone && !email) return "";

        const esc = (s) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
        const lines = [
            "BEGIN:VCARD",
            "VERSION:3.0",
            "N:" + esc(last) + ";" + esc(first) + ";;;",
            "FN:" + esc(fullName || "Contact")
        ];
        if (org) lines.push("ORG:" + esc(org));
        if (title) lines.push("TITLE:" + esc(title));
        if (phone) lines.push("TEL;TYPE=CELL,VOICE:" + phone.replace(/\s+/g, ""));
        if (email) lines.push("EMAIL;TYPE=INTERNET:" + email);
        if (website) lines.push("URL:" + normalizeUrl(website, "https://"));
        if (address) lines.push("ADR;TYPE=WORK:;;" + esc(address) + ";;;;");
        lines.push("END:VCARD");
        return lines.join("\n");
    }

    /* ----------------------------------------------------------------------
       5. INTERACTIVE MAP & ROUTE BUILDER (Link / Single Pin / A -> B Route)
       ---------------------------------------------------------------------- */
    function extractCoordsFromMapUrl(rawUrl) {
        const s = String(rawUrl || "").trim();
        if (!s) return null;
        // Match @lat,lng or q=lat,lng or ll=lat,lng or !3dlat!4dlng
        let m = s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
        if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };
        m = s.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
        if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };
        m = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
        if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };
        return null;
    }

    function buildMapPayload(cfg) {
        const sub = cfg.subType || "link";
        if (sub === "link") {
            const raw = String(cfg.mapUrl || "").trim();
            if (!raw) return "";
            return normalizeUrl(raw, "https://");
        }
        if (sub === "pin") {
            const lat = String(cfg.pinLat || "").trim();
            const lng = String(cfg.pinLng || "").trim();
            const q = String(cfg.pinLabel || "").trim();
            if (lat && lng) {
                return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(lat + "," + lng);
            }
            if (q) {
                return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
            }
            return "";
        }
        if (sub === "route") {
            const destLat = String(cfg.destLat || "").trim();
            const destLng = String(cfg.destLng || "").trim();
            const destName = String(cfg.destLabel || "").trim();
            const destParam = (destLat && destLng) ? (destLat + "," + destLng) : destName;
            if (!destParam) return "";

            const params = ["api=1"];
            if (!cfg.originCurrentGps) {
                const origLat = String(cfg.originLat || "").trim();
                const origLng = String(cfg.originLng || "").trim();
                const origName = String(cfg.originLabel || "").trim();
                const origParam = (origLat && origLng) ? (origLat + "," + origLng) : origName;
                if (origParam) params.push("origin=" + encodeURIComponent(origParam));
            }
            params.push("destination=" + encodeURIComponent(destParam));
            if (cfg.travelMode) params.push("travelmode=" + encodeURIComponent(cfg.travelMode));
            return "https://www.google.com/maps/dir/?" + params.join("&");
        }
        return "";
    }

    /* ----------------------------------------------------------------------
       6. QUICK CONTACT (Phone, Email)
       ---------------------------------------------------------------------- */
    function buildContactPayload(cfg) {
        const sub = cfg.subType || "tel";
        if (sub === "tel") {
            const p = String(cfg.phone || "").trim().replace(/\s+/g, "");
            return p ? ("tel:" + p) : "";
        }
        if (sub === "email") {
            const to = String(cfg.emailTo || "").trim();
            if (!to) return "";
            const subj = String(cfg.emailSubject || "").trim();
            const body = String(cfg.emailBody || "").trim();
            const params = [];
            if (subj) params.push("subject=" + encodeURIComponent(subj));
            if (body) params.push("body=" + encodeURIComponent(body));
            return "mailto:" + to + (params.length ? "?" + params.join("&") : "");
        }
        return "";
    }

    /* ----------------------------------------------------------------------
       7. BATCH LINE PARSER
       ---------------------------------------------------------------------- */
    function sanitizeFilenamePart(str) {
        return String(str || "")
            .trim()
            .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
            .replace(/\s+/g, "_")
            .slice(0, 60) || "qr_item";
    }

    function parseBatchLines(rawText) {
        const lines = String(rawText || "").split(/\r?\n/);
        const items = [];
        lines.forEach((raw) => {
            const line = raw.trim();
            if (!line) return;

            let label = "";
            let payload = "";

            if (line.includes("\t")) {
                const parts = line.split("\t");
                label = (parts[0] || "").trim();
                payload = parts.slice(1).join("\t").trim();
                if (!payload) { payload = label; label = ""; }
            } else if (line.includes("|")) {
                const idx = line.indexOf("|");
                label = line.slice(0, idx).trim();
                payload = line.slice(idx + 1).trim();
                if (!payload) { payload = label; label = ""; }
            } else {
                payload = line;
            }

            if (!payload) return;
            const index = items.length + 1;
            const displayLabel = label || (payload.length > 34 ? payload.slice(0, 34) + "…" : payload);
            const fileBase = sanitizeFilenamePart(label || ("QR_" + String(index).padStart(3, "0") + "_" + payload.slice(0, 20)));
            items.push({ index, label: displayLabel, customLabel: label, payload, fileBase });
        });
        return items;
    }

    NS.payloads = {
        THAI_BANKS,
        getBankById,
        createBankEmblemDataUrl,
        normalizeUrl,
        buildWifiPayload,
        crc16CcittFalse,
        sanitizePromptPayTarget,
        buildPromptPayPayload,
        formatBankAccountNumber,
        buildBankAccountPayload,
        buildVCardPayload,
        extractCoordsFromMapUrl,
        buildMapPayload,
        buildContactPayload,
        parseBatchLines,
        sanitizeFilenamePart
    };
})(window);
