/* ==========================================================================
   HOMEQRCODE v3.2 — ATELIER STUDIO CONTROLLER
   - 5 Strictly Isolated Content Modes (Text, URL, PromptPay/Bank, Wi-Fi,
     Phone Confirm/Email): switching modes clears values & resets bank theme.
   - 100% Real-Time generation across every input, slider, switch, and card.
   - Visual "+" Starter Card Batch Builder (starts with 3 "+" cards -> choose
     QR type -> live mini QR per card -> Live Studio Stage Row Preview ->
     Batch .ZIP & A4 Print Sheet).
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = global.CleverCore;
    const Payloads = global.QRStudio.payloads;
    const Renderer = global.QRStudio.renderer;
    const $ = (id) => document.getElementById(id);
    const escapeHtml = (s) => Core.utils.escapeHtml(s);

    const HISTORY_KEY = "clevertensai_qr_history_v3";
    const MAX_HISTORY = 12;

    const SHAPE_NAMES = {
        circle: "วงกลม",
        rounded: "มุมมน",
        square: "สี่เหลี่ยม",
        hexagon: "หกเหลี่ยม",
        diamond: "เพชร",
        shield: "ทรงโล่"
    };

    const BATCH_TYPES = [
        { id: "text",      label: "ข้อความ",    icon: "fa-solid fa-align-left" },
        { id: "url",       label: "ลิงก์ URL",   icon: "fa-solid fa-globe" },
        { id: "promptpay", label: "พร้อมเพย์",   icon: "fa-solid fa-baht-sign" },
        { id: "wifi",      label: "Wi-Fi",      icon: "fa-solid fa-wifi" },
        { id: "contact",   label: "โทร / อีเมล", icon: "fa-solid fa-phone" }
    ];

    let batchIdSeq = 1;

    function createEmptyBatchCard() {
        return {
            id: batchIdSeq++,
            status: "slot",          // slot | picking | active
            type: null,              // text | url | promptpay | wifi | contact
            label: "",
            text: "",
            url: "",
            ppTarget: "",
            ppAmount: "",
            wifiSsid: "",
            wifiPass: "",
            wifiType: "WPA",
            contactSub: "tel",       // tel | email
            ctPhone: "",
            ctEmail: ""
        };
    }

    const state = {
        studioTab: "content",        // content | style | logo | frame | batch
        contentMode: "text",         // text | url | promptpay | wifi | contact
        contactSub: "tel",           // tel | email
        urlDefaultProto: "https://",
        dotStyle: "square",          // square | rounded | dots | diamond | classy
        eyeStyle: "square",          // square | rounded | circle | leaf
        gradientAngle: 135,
        logoShape: "circle",
        logoImage: null,
        logoDataUrl: null,
        frameStyle: "none",          // none | minimal-bottom | badge-pill | luxury-card | obsidian-dark
        exportSize: 1024,
        stageBg: "light",            // light | dark | checker
        lastQr: null,
        lastPayload: "",
        batchCards: [createEmptyBatchCard(), createEmptyBatchCard(), createEmptyBatchCard()]
    };

    function toast(msg, type) {
        if (Core && Core.utils) Core.utils.showToast(msg, type || "info");
    }

    /* ----------------------------------------------------------------------
       COLLECT CURRENT RENDER OPTIONS
       ---------------------------------------------------------------------- */
    function getRenderOptions(overrides) {
        const opts = {
            exportSize: state.exportSize,
            dotStyle: state.dotStyle,
            eyeStyle: state.eyeStyle,
            fgColor: $("qr-fg-color").value,
            fgColor2: $("qr-fg2-color").value,
            useGradient: $("opt-use-gradient").checked,
            gradientAngle: state.gradientAngle,
            bgColor: $("qr-bg-color").value,
            transparentBg: $("opt-transparent-bg").checked,
            customEyeColor: $("opt-custom-eye-color").checked,
            eyeColor: $("qr-eye-color").value,
            logoImage: state.logoImage,
            logoDataUrl: state.logoDataUrl,
            logoShape: state.logoShape,
            logoPct: parseInt($("logo-size-slider").value, 10) || 16,
            logoPadding: $("logo-padding-toggle").checked,
            logoBorder: $("logo-border-toggle").checked,
            logoBorderColor: $("logo-border-color").value,
            frameStyle: state.frameStyle,
            frameTopText: $("frame-top-text").value,
            frameBottomText: $("frame-bottom-text").value,
            frameSubText: $("frame-sub-text") ? $("frame-sub-text").value : "",
            frameColor: $("frame-accent-color").value
        };
        return overrides ? Object.assign(opts, overrides) : opts;
    }

    function clearAllContentInputs() {
        [
            "qr-text", "qr-url",
            "pp-target", "pp-amount",
            "wifi-ssid", "wifi-pass",
            "ct-phone", "ct-email-to", "ct-email-subj", "ct-email-body"
        ].forEach((id) => {
            const el = $(id);
            if (el) el.value = "";
        });
        if ($("wifi-type")) $("wifi-type").value = "WPA";
        if ($("wifi-hidden")) $("wifi-hidden").checked = false;
    }

    /* ----------------------------------------------------------------------
       SINGLE MODE PAYLOAD RESOLUTION (Strictly Per-Mode)
       ---------------------------------------------------------------------- */
    function resolvePayload() {
        const mode = state.contentMode;
        if (mode === "text") {
            return { payload: $("qr-text").value, modeLabel: "ข้อความ (UTF-8)" };
        }
        if (mode === "url") {
            const p = Payloads.normalizeUrl($("qr-url").value, state.urlDefaultProto);
            return { payload: p, modeLabel: "ลิงก์ URL" };
        }
        if (mode === "promptpay") {
            const res = Payloads.buildPromptPayPayload({
                target: $("pp-target").value,
                amount: $("pp-amount").value
            });
            updatePromptPayBanner(res);
            return {
                payload: res.payload,
                modeLabel: res.amountVal ? ("PromptPay ฿" + res.amountVal.toFixed(2)) : "PromptPay EMVCo"
            };
        }
        if (mode === "wifi") {
            const p = Payloads.buildWifiPayload({
                ssid: $("wifi-ssid").value,
                password: $("wifi-pass").value,
                encryption: $("wifi-type").value,
                hidden: $("wifi-hidden").checked
            });
            return { payload: p, modeLabel: "Wi-Fi Network" };
        }
        if (mode === "contact") {
            const p = Payloads.buildContactPayload({
                subType: state.contactSub,
                phone: $("ct-phone").value,
                emailTo: $("ct-email-to").value,
                emailSubject: $("ct-email-subj").value,
                emailBody: $("ct-email-body").value
            });
            return { payload: p, modeLabel: state.contactSub === "email" ? "ส่งอีเมล" : "โทรศัพท์ (ยืนยันก่อนโทร)" };
        }
        return { payload: "", modeLabel: "UTF-8" };
    }

    function updatePromptPayBanner(res) {
        const box = $("pp-status-banner");
        const txt = $("pp-status-text");
        if (!box || !txt) return;

        if (!$("pp-target").value.trim()) {
            box.className = "pp-banner";
            txt.textContent = "มาตรฐาน EMVCo PromptPay คำนวณ CRC-16 ในเบราว์เซอร์ 100% สแกนโอนได้ทุกแอปธนาคารไทย";
            return;
        }
        if (res.error) {
            box.className = "pp-banner is-invalid";
            txt.textContent = res.error;
            return;
        }
        box.className = "pp-banner is-valid";
        txt.innerHTML =
            "<strong>" + escapeHtml(res.targetInfo.label) + ":</strong> " +
            "<span class=\"mono\">" + escapeHtml(res.targetInfo.formatted) + "</span>" +
            (res.amountVal ? (" • ยอดโอน <strong>฿" + res.amountVal.toLocaleString("th-TH", { minimumFractionDigits: 2 }) + "</strong>") : " • ไม่ระบุยอดเงิน") +
            " — พร้อมสแกนโอนทุกธนาคาร";
    }

    /* ----------------------------------------------------------------------
       STUDIO TABS & STRICT MODE SWITCHING
       ---------------------------------------------------------------------- */
    function isShowingBatchStage() {
        if (state.studioTab === "batch") return true;
        if (state.studioTab === "content") return false;
        // On Style/Logo/Frame tabs: if single mode has no payload but batch has ready cards, show Batch Stage live!
        const hasSingle = Boolean(state.lastPayload && state.lastPayload.trim());
        const hasBatch = getReadyBatchEntries().length > 0;
        return !hasSingle && hasBatch;
    }

    function syncStageMode() {
        const showBatch = isShowingBatchStage();
        $("singleStageBody").classList.toggle("hidden", showBatch);
        $("batchStageBody").classList.toggle("hidden", !showBatch);
        $("btnExpandQr").classList.toggle("hidden", showBatch);
        $("liveStageHeaderTitle").textContent = showBatch
            ? "LIVE STUDIO STAGE • BATCH ROW"
            : "LIVE STUDIO STAGE";
        if (showBatch) renderBatchStageGallery();
    }

    function setStudioTab(tab) {
        state.studioTab = tab;
        document.querySelectorAll("[data-studio-tab]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-studio-tab") === tab);
        });
        ["content", "style", "logo", "frame", "batch"].forEach((name) => {
            const pane = $("pane-" + name);
            if (pane) pane.classList.toggle("hidden", name !== tab);
        });
        syncStageMode();
    }

    function setContentMode(mode, preserveValues) {
        const changed = mode !== state.contentMode;
        state.contentMode = mode;

        document.querySelectorAll("[data-mode]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-mode") === mode);
        });

        $("box-text").classList.toggle("hidden", mode !== "text");
        $("box-url").classList.toggle("hidden", mode !== "url");
        $("box-promptpay").classList.toggle("hidden", mode !== "promptpay");
        $("box-wifi").classList.toggle("hidden", mode !== "wifi");
        $("box-contact").classList.toggle("hidden", mode !== "contact");

        if (changed && !preserveValues) {
            // Strictly clear all values so every mode starts completely fresh & isolated
            clearAllContentInputs();
        }

        generateQRCode();
        syncStageMode();
    }

    function setContactSub(sub, clearFields) {
        state.contactSub = sub;
        document.querySelectorAll("[data-contact-sub]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-contact-sub") === sub);
        });
        $("contact-sub-tel").classList.toggle("hidden", sub !== "tel");
        $("contact-sub-email").classList.toggle("hidden", sub !== "email");
        if (clearFields) {
            ["ct-phone", "ct-email-to", "ct-email-subj", "ct-email-body"].forEach((id) => {
                if ($(id)) $(id).value = "";
            });
        }
        generateQRCode();
    }

    function setStageBg(mode) {
        state.stageBg = mode;
        ["qrStageBox", "batchStageGallery"].forEach((id) => {
            const box = $(id);
            if (!box) return;
            box.classList.remove("bg-light", "bg-dark", "bg-checker");
            box.classList.add("bg-" + mode);
        });
        document.querySelectorAll("[data-stage-bg]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-stage-bg") === mode);
        });
    }

    /* ----------------------------------------------------------------------
       AUTO ECC & MAIN QR RENDER CYCLE (SINGLE + BATCH REAL-TIME SYNC)
       ---------------------------------------------------------------------- */
    function syncEccForLogo(logoPct) {
        if (!state.logoImage) {
            $("logo-ecc-notice").classList.add("hidden");
            return;
        }
        const level = $("qr-level").value;
        if (logoPct >= 20 && level !== "H") {
            $("qr-level").value = "H";
            $("logo-ecc-notice").classList.remove("hidden");
            $("logo-ecc-notice-text").innerHTML = "โลโก้ขนาด <strong>" + logoPct + "%</strong> — ปรับ ECC เป็น <strong>สูงสุด (H - 30%)</strong> อัตโนมัติเพื่อความแม่นยำในการสแกน";
            return;
        }
        if ((level === "L" || level === "M") && logoPct < 20) {
            $("qr-level").value = "Q";
            $("logo-ecc-notice").classList.remove("hidden");
            $("logo-ecc-notice-text").innerHTML = "มีโลโก้ตรงกลาง — ปรับ ECC เป็น <strong>สูง (Q - 25%)</strong> อัตโนมัติ (แนะนำ Q หรือ H)";
            return;
        }
        $("logo-ecc-notice").classList.remove("hidden");
        $("logo-ecc-notice-text").innerHTML = "กำลังใช้ ECC ระดับ <strong>" + $("qr-level").value + "</strong> กับโลโก้ <strong>" + logoPct + "%</strong> — พร้อมสแกนได้อย่างเสถียร";
    }

    function generateQRCode() {
        const opts = getRenderOptions();

        $("fg-hex-label").textContent = opts.fgColor.toUpperCase();
        $("fg2-hex-label").textContent = opts.fgColor2.toUpperCase();
        $("bg-hex-label").textContent = opts.bgColor.toUpperCase();
        $("eye-hex-label").textContent = opts.eyeColor.toUpperCase();
        $("logo-size-label").textContent = opts.logoPct + "%";
        $("logo-border-hex-label").textContent = opts.logoBorderColor.toUpperCase();
        $("frame-color-hex").textContent = opts.frameColor.toUpperCase();
        $("dot-style-label").textContent = opts.dotStyle.toUpperCase();
        $("frame-style-label").textContent = opts.frameStyle.toUpperCase();
        $("logo-shape-label").textContent = SHAPE_NAMES[opts.logoShape] || opts.logoShape;

        $("gradient-controls-row").classList.toggle("hidden", !opts.useGradient);
        $("custom-eye-color-row").classList.toggle("hidden", !opts.customEyeColor);
        $("bg-color-tile").style.opacity = opts.transparentBg ? "0.45" : "1";
        $("bg-color-tile").style.pointerEvents = opts.transparentBg ? "none" : "auto";
        $("logo-border-card").style.opacity = opts.logoBorder ? "1" : "0.45";
        $("logo-border-card").style.pointerEvents = opts.logoBorder ? "auto" : "none";

        $("tabLogoIndicator").classList.toggle("hidden", !state.logoImage);
        $("tabFrameIndicator").classList.toggle("hidden", state.frameStyle === "none");

        Renderer.renderLogoThumbnail($("logo-thumb-canvas"), opts);

        const contrast = Renderer.computeContrastRatio(opts.fgColor, opts.bgColor);
        const topContrast = $("topContrastBadge");
        if (opts.transparentBg && opts.frameStyle === "none") {
            topContrast.className = "qr-pill-metric is-accent num-tabular";
            topContrast.innerHTML = '<i class="fa-solid fa-chess-board"></i><span>TRANSPARENT</span>';
            $("contrast-warning").classList.add("hidden");
        } else {
            const ratioTxt = contrast.ratio.toFixed(1) + ":1";
            topContrast.className = "qr-pill-metric num-tabular " + (contrast.isLow ? "is-warn" : "is-ok");
            topContrast.innerHTML = '<i class="fa-solid fa-circle-half-stroke"></i><span>' + ratioTxt + '</span>';
            $("contrast-warning").classList.toggle("hidden", !contrast.isLow);
            if (contrast.isLow) {
                $("contrast-warning-text").textContent = contrast.isInverted
                    ? "สีจุด QR สว่างกว่าสีพื้นหลัง (Contrast " + ratioTxt + ") อาจสแกนไม่ติดในมือถือบางรุ่น แนะนำสีเข้มบนพื้นสว่าง"
                    : "คอนทราสต์ต่ำ (" + ratioTxt + ") แนะนำให้เลือกคู่สีที่มีคอนทราสต์อย่างน้อย 3.0:1 ขึ้นไป";
            }
        }

        syncEccForLogo(opts.logoPct);
        const level = $("qr-level").value;
        $("topEccBadge").textContent = "ECC " + level;

        const layoutPrev = Renderer.computeLayout(opts);
        $("exportResLabel").textContent = layoutPrev.width + " × " + layoutPrev.height + " px";

        const resolved = resolvePayload();
        const payload = resolved.payload || "";
        state.lastPayload = payload;
        $("encoded-badge").textContent = resolved.modeLabel;

        if (!payload.trim()) {
            state.lastQr = null;
            $("qr-canvas").classList.add("hidden");
            $("empty-state").classList.remove("hidden");
            $("verify-pill").classList.add("hidden");
            $("download-btn").disabled = true;
            $("download-svg-btn").disabled = true;
            $("copy-btn").disabled = true;
            $("payload-preview").textContent = "-";
            $("byte-length-label").textContent = "0 bytes";
        } else {
            try {
                const qr = global.qrcode(0, level);
                qr.addData(payload, "Byte");
                qr.make();
                state.lastQr = qr;

                const moduleCount = qr.getModuleCount();
                const version = (moduleCount - 17) / 4;
                const utf8Bytes = global.qrcode.stringToBytesFuncs["UTF-8"](payload);

                const previewOpts = Object.assign({}, opts, { exportSize: 720 });
                Renderer.renderToCanvas($("qr-canvas"), qr, previewOpts);

                $("qr-canvas").classList.remove("hidden");
                $("empty-state").classList.add("hidden");
                $("verify-pill").classList.remove("hidden");
                $("download-btn").disabled = false;
                $("download-svg-btn").disabled = false;
                $("copy-btn").disabled = false;

                $("verify-text").textContent =
                    "V" + version + " (" + moduleCount + "×" + moduleCount + ") • ECC " + level +
                    (state.logoImage ? " • โลโก้ " + opts.logoPct + "%" : "") +
                    (state.frameStyle !== "none" ? " • Frame" : "");
                $("byte-length-label").textContent = utf8Bytes.length + " bytes (UTF-8)";
                $("payload-preview").textContent = payload;

                if (!$("expandQrModal").classList.contains("hidden") && !$("expandModalSingleActions").classList.contains("hidden")) {
                    $("expandQrImg").src = $("qr-canvas").toDataURL("image/png");
                    $("expandQrMeta").textContent = layoutPrev.width + " × " + layoutPrev.height + " px • ECC " + level;
                }
            } catch (err) {
                console.error("QR Generate Error:", err);
                toast("ข้อมูลยาวเกินขีดจำกัดสูงสุดของ QR Code (ลองลดระดับ ECC เป็น L)", "error");
            }
        }

        // Keep all Batch Card mini previews & Live Studio Stage gallery synced whenever Style/Logo/Frame changes!
        refreshAllBatchMiniPreviews();
        if (isShowingBatchStage()) {
            renderBatchStageGallery();
        }
    }

    /* ----------------------------------------------------------------------
       VISUAL "+" CARD BATCH BUILDER (Starts with 3 "+" Starter Cards)
       ---------------------------------------------------------------------- */
    function resolveBatchCardPayload(card) {
        if (card.status !== "active" || !card.type) return { payload: "", autoLabel: "" };
        if (card.type === "text") {
            const p = card.text || "";
            return { payload: p, autoLabel: p.trim().slice(0, 24) };
        }
        if (card.type === "url") {
            const p = Payloads.normalizeUrl(card.url, state.urlDefaultProto);
            return { payload: p, autoLabel: p.replace(/^https?:\/\//i, "").slice(0, 24) };
        }
        if (card.type === "promptpay") {
            const res = Payloads.buildPromptPayPayload({ target: card.ppTarget, amount: card.ppAmount });
            return {
                payload: res.payload,
                autoLabel: res.payload ? (res.amountVal ? ("PP ฿" + res.amountVal.toFixed(2)) : res.targetInfo.formatted) : ""
            };
        }
        if (card.type === "wifi") {
            const p = Payloads.buildWifiPayload({ ssid: card.wifiSsid, password: card.wifiPass, encryption: card.wifiType });
            return { payload: p, autoLabel: card.wifiSsid ? ("Wi-Fi: " + card.wifiSsid) : "" };
        }
        if (card.type === "contact") {
            const p = Payloads.buildContactPayload({
                subType: card.contactSub,
                phone: card.ctPhone,
                emailTo: card.ctEmail
            });
            return { payload: p, autoLabel: card.contactSub === "email" ? card.ctEmail : card.ctPhone };
        }
        return { payload: "", autoLabel: "" };
    }

    function getReadyBatchEntries() {
        const list = [];
        state.batchCards.forEach((card, idx) => {
            const { payload, autoLabel } = resolveBatchCardPayload(card);
            if (!payload || !payload.trim()) return;
            const displayLabel = (card.label || "").trim() || autoLabel || ("QR #" + String(idx + 1).padStart(2, "0"));
            const fileBase = Payloads.sanitizeFilenamePart(displayLabel || ("QR_" + String(idx + 1).padStart(2, "0")));
            list.push({
                cardId: card.id,
                order: idx + 1,
                type: card.type,
                label: displayLabel,
                payload,
                fileBase
            });
        });
        return list;
    }

    function getBatchTypeMeta(typeId) {
        return BATCH_TYPES.find((t) => t.id === typeId) || BATCH_TYPES[0];
    }

    function renderBatchCardFieldsHtml(card) {
        const labelInput = `<input type="text" class="field-input" data-bcard="${card.id}" data-bfield="label" value="${escapeHtml(card.label)}" placeholder="ชื่อป้าย / ชื่อไฟล์ (ไม่บังคับ)">`;

        if (card.type === "text") {
            return `
                ${labelInput}
                <input type="text" class="field-input" data-bcard="${card.id}" data-bfield="text" value="${escapeHtml(card.text)}" placeholder="พิมพ์ข้อความภาษาไทย หรือตัวเลข...">
            `;
        }
        if (card.type === "url") {
            return `
                ${labelInput}
                <input type="text" class="field-input" data-bcard="${card.id}" data-bfield="url" value="${escapeHtml(card.url)}" placeholder="วางลิงก์เว็บไซต์ หรือลิงก์ Google Maps...">
            `;
        }
        if (card.type === "promptpay") {
            return `
                ${labelInput}
                <div class="two-col">
                    <input type="text" class="field-input mono" data-bcard="${card.id}" data-bfield="ppTarget" value="${escapeHtml(card.ppTarget)}" placeholder="เบอร์มือถือ 10 หลัก / เลขบัตร 13 หลัก" inputmode="numeric">
                    <input type="text" class="field-input mono" data-bcard="${card.id}" data-bfield="ppAmount" value="${escapeHtml(card.ppAmount)}" placeholder="จำนวนเงิน (เว้นว่างได้)" inputmode="decimal">
                </div>
            `;
        }
        if (card.type === "wifi") {
            return `
                ${labelInput}
                <div class="two-col">
                    <input type="text" class="field-input" data-bcard="${card.id}" data-bfield="wifiSsid" value="${escapeHtml(card.wifiSsid)}" placeholder="ชื่อ Wi-Fi (SSID)">
                    <input type="text" class="field-input" data-bcard="${card.id}" data-bfield="wifiPass" value="${escapeHtml(card.wifiPass)}" placeholder="รหัสผ่าน Wi-Fi">
                </div>
            `;
        }
        if (card.type === "contact") {
            const subToggle = `
                <div class="seg-mini" style="align-self:flex-start">
                    <button type="button" class="seg-mini-btn ${card.contactSub === "tel" ? "is-active" : ""}" data-bcard-ctsub="${card.id}" data-val="tel">โทรศัพท์</button>
                    <button type="button" class="seg-mini-btn ${card.contactSub === "email" ? "is-active" : ""}" data-bcard-ctsub="${card.id}" data-val="email">อีเมล</button>
                </div>
            `;
            return `
                <div class="two-col" style="align-items:center">
                    ${subToggle}
                    ${labelInput}
                </div>
                ${card.contactSub === "email"
                    ? `<input type="email" class="field-input" data-bcard="${card.id}" data-bfield="ctEmail" value="${escapeHtml(card.ctEmail)}" placeholder="อีเมลผู้รับ เช่น support@company.com">`
                    : `<input type="tel" class="field-input mono" data-bcard="${card.id}" data-bfield="ctPhone" value="${escapeHtml(card.ctPhone)}" placeholder="เบอร์โทรศัพท์ (ยืนยันก่อนโทร) เช่น 081-234-5678">`
                }
            `;
        }
        return "";
    }

    function renderBatchCardsUI() {
        const container = $("batchCardsContainer");
        if (!container) return;

        container.innerHTML = state.batchCards.map((card, idx) => {
            const numLabel = "QR #" + String(idx + 1).padStart(2, "0");

            if (card.status === "slot") {
                return `
                    <div class="batch-slot-card" data-open-picker="${card.id}" role="button" tabindex="0">
                        <div class="batch-slot-left">
                            <span class="batch-plus-circle"><i class="fa-solid fa-plus"></i></span>
                            <div>
                                <div style="font-size:13px;font-weight:800;color:var(--text-primary)">${numLabel} — คลิกเพื่อเลือกประเภท QR Code</div>
                                <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px">ข้อความ • ลิงก์ URL • พร้อมเพย์ • Wi-Fi • โทร/อีเมล</div>
                            </div>
                        </div>
                        ${state.batchCards.length > 3 ? `
                            <button type="button" class="icon-btn" data-remove-bcard="${card.id}" title="ลบช่องนี้">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        ` : ""}
                    </div>
                `;
            }

            if (card.status === "picking") {
                const typeButtons = BATCH_TYPES.map((t) => `
                    <button type="button" class="batch-type-btn" data-pick-type="${card.id}" data-type="${t.id}">
                        <i class="${t.icon}"></i>
                        <span>${t.label}</span>
                    </button>
                `).join("");

                return `
                    <div class="batch-picker-card">
                        <div class="batch-active-head">
                            <div style="display:flex;align-items:center;gap:8px">
                                <span class="batch-card-idx">${numLabel}</span>
                                <span style="font-size:12.5px;font-weight:800">เลือกประเภทข้อมูลสำหรับการ์ดนี้</span>
                            </div>
                            <button type="button" class="icon-btn" data-cancel-picker="${card.id}" title="ยกเลิก">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                        <div class="batch-type-grid">${typeButtons}</div>
                    </div>
                `;
            }

            const meta = getBatchTypeMeta(card.type);
            return `
                <div class="batch-active-card">
                    <div class="batch-active-head">
                        <div style="display:flex;align-items:center;gap:8px">
                            <span class="batch-card-idx">${numLabel}</span>
                            <span style="font-size:12px;font-weight:800;color:var(--text-primary)">
                                <i class="${meta.icon}" style="color:var(--tool-accent);margin-right:5px"></i>${meta.label}
                            </span>
                        </div>
                        <div style="display:flex;align-items:center;gap:4px">
                            <button type="button" class="btn btn-ghost btn-sm" data-open-picker="${card.id}" title="เปลี่ยนประเภท QR">เปลี่ยนประเภท</button>
                            <button type="button" class="icon-btn" data-remove-bcard="${card.id}" title="ลบหรือรีเซ็ตการ์ดนี้">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                    </div>
                    <div class="batch-active-body">
                        <div class="batch-card-fields">
                            ${renderBatchCardFieldsHtml(card)}
                        </div>
                        <div class="batch-mini-preview" id="bcard-mini-${card.id}">
                            <span class="batch-mini-empty">รอข้อมูล</span>
                        </div>
                    </div>
                </div>
            `;
        }).join("");

        refreshAllBatchMiniPreviews();
        renderBatchStageGallery();
    }

    function renderSingleBatchMini(card) {
        const box = $("bcard-mini-" + card.id);
        if (!box) return;

        const { payload } = resolveBatchCardPayload(card);
        if (!payload || !payload.trim()) {
            box.innerHTML = `<span class="batch-mini-empty">รอข้อมูล</span>`;
            return;
        }

        try {
            const qr = global.qrcode(0, $("qr-level").value);
            qr.addData(payload, "Byte");
            qr.make();

            let canvas = box.querySelector("canvas");
            if (!canvas) {
                box.innerHTML = "";
                canvas = document.createElement("canvas");
                box.appendChild(canvas);
            }
            const miniOpts = getRenderOptions({ exportSize: 220, frameStyle: "none" });
            Renderer.renderToCanvas(canvas, qr, miniOpts);
        } catch (_) {
            box.innerHTML = `<span class="batch-mini-empty" style="color:var(--color-danger)">ยาวเกิน</span>`;
        }
    }

    function refreshAllBatchMiniPreviews() {
        state.batchCards.forEach((card) => {
            if (card.status === "active") renderSingleBatchMini(card);
        });
        const readyCount = getReadyBatchEntries().length;
        $("tabBatchCount").textContent = String(readyCount);
        $("batchStageReadyCount").textContent = "พร้อมส่งออก " + readyCount + " ดวง";
        $("btnExportBatchZip").disabled = readyCount === 0;
        $("btnPrintBatchA4").disabled = readyCount === 0;
        $("batchZipBtnLabel").textContent = readyCount > 0
            ? ("ดาวน์โหลดชุด QR " + readyCount + " ดวง (.ZIP)")
            : "ดาวน์โหลดชุด QR (.ZIP)";
    }

    function renderBatchStageGallery() {
        const gallery = $("batchStageGallery");
        if (!gallery) return;

        const entries = getReadyBatchEntries();
        if (entries.length === 0) {
            gallery.innerHTML = `
                <div class="qr-empty" style="padding:36px 12px">
                    <div class="qr-empty-icon"><i class="fa-solid fa-layer-group"></i></div>
                    <span>คลิกการ์ด + ฝั่งซ้ายเพื่อเพิ่มและดูพรีวิวเรียงเป็นแถวที่นี่</span>
                </div>
            `;
            return;
        }

        const level = $("qr-level").value;
        const useLabelCaption = $("batch-use-label-caption").checked;
        const baseOpts = getRenderOptions({ exportSize: 320 });

        const tilesHtml = entries.map((entry) => {
            try {
                const qr = global.qrcode(0, level);
                qr.addData(entry.payload, "Byte");
                qr.make();

                const itemOpts = Object.assign({}, baseOpts);
                if (useLabelCaption && itemOpts.frameStyle !== "none") {
                    itemOpts.frameBottomText = entry.label;
                }

                const off = document.createElement("canvas");
                Renderer.renderToCanvas(off, qr, itemOpts);
                const dataUrl = off.toDataURL("image/png");

                return `
                    <div class="batch-stage-tile" data-expand-batch="${entry.cardId}" title="คลิกเพื่อขยายดู ${escapeHtml(entry.label)}">
                        <img src="${dataUrl}" alt="${escapeHtml(entry.label)}">
                        <div class="batch-stage-tile-meta">
                            <span class="mono" style="color:var(--tool-accent)">#${String(entry.order).padStart(2, "0")}</span>
                            <span class="truncate">${escapeHtml(entry.label)}</span>
                        </div>
                    </div>
                `;
            } catch (_) {
                return "";
            }
        }).join("");

        gallery.innerHTML = `<div class="batch-stage-grid">${tilesHtml}</div>`;
    }

    function canvasToBlob(canvas) {
        return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
    }

    async function exportBatchZip() {
        const entries = getReadyBatchEntries();
        if (!entries.length) return;

        const fmt = $("batch-zip-format").value || "png";
        const useLabelCaption = $("batch-use-label-caption").checked;
        const level = $("qr-level").value;
        const baseOpts = getRenderOptions({
            exportSize: fmt === "png" ? Math.min(state.exportSize, 2048) : 1024
        });

        Core.utils.setLoading(true, "กำลังสร้างชุด QR Code " + entries.length + " รายการ (" + fmt.toUpperCase() + ")...");
        try {
            await Core.cdn.ensureJSZip();
            const zip = new global.JSZip();
            const used = new Set();

            for (let i = 0; i < entries.length; i++) {
                const it = entries[i];
                const qr = global.qrcode(0, level);
                qr.addData(it.payload, "Byte");
                qr.make();

                const itemOpts = Object.assign({}, baseOpts);
                if (useLabelCaption && itemOpts.frameStyle !== "none") {
                    itemOpts.frameBottomText = it.label;
                }

                let fileName = it.fileBase + "." + fmt;
                let suffix = 2;
                while (used.has(fileName.toLowerCase())) {
                    fileName = it.fileBase + "_" + suffix + "." + fmt;
                    suffix++;
                }
                used.add(fileName.toLowerCase());

                if (fmt === "svg") {
                    zip.file(fileName, Renderer.renderToSvg(qr, itemOpts));
                } else {
                    const off = document.createElement("canvas");
                    Renderer.renderToCanvas(off, qr, itemOpts);
                    const blob = await canvasToBlob(off);
                    if (blob) zip.file(fileName, blob);
                }
            }

            const zipBlob = await zip.generateAsync({
                type: "blob",
                mimeType: "application/zip",
                compression: "DEFLATE",
                compressionOptions: { level: 6 }
            });
            const dateStr = new Date().toISOString().slice(0, 10);
            const zipName = "CLEVERTENSAI_QR_Batch_" + entries.length + "_" + dateStr + ".zip";
            Core.utils.downloadBlob(zipBlob, zipName);
            toast("ดาวน์โหลดชุด QR " + entries.length + " ดวง (" + zipName + ") สำเร็จแล้ว", "success");
        } catch (err) {
            console.error("Batch ZIP Error:", err);
            toast("สร้างชุด QR ZIP ไม่สำเร็จ: " + (err.message || "Unknown error"), "error");
        } finally {
            Core.utils.setLoading(false);
        }
    }

    async function printBatchA4Sheet() {
        const entries = getReadyBatchEntries();
        if (!entries.length) return;

        const cols = $("batch-a4-cols").value || "3";
        const useLabelCaption = $("batch-use-label-caption").checked;
        const level = $("qr-level").value;
        const baseOpts = getRenderOptions({ exportSize: 640 });
        const sheet = $("a4PrintSheet");

        Core.utils.setLoading(true, "กำลังจัดหน้ากระดาษ A4 (" + entries.length + " ดวง)...");
        try {
            sheet.className = "cols-" + cols;
            const cells = [];

            for (let i = 0; i < entries.length; i++) {
                const it = entries[i];
                const qr = global.qrcode(0, level);
                qr.addData(it.payload, "Byte");
                qr.make();

                const itemOpts = Object.assign({}, baseOpts);
                if (useLabelCaption && itemOpts.frameStyle !== "none") {
                    itemOpts.frameBottomText = it.label;
                }

                const off = document.createElement("canvas");
                Renderer.renderToCanvas(off, qr, itemOpts);
                const dataUrl = off.toDataURL("image/png");
                const showFooterLabel = itemOpts.frameStyle === "none" || !useLabelCaption;

                cells.push(`
                    <div class="a4-qr-cell">
                        <img src="${dataUrl}" alt="${escapeHtml(it.label)}">
                        ${showFooterLabel ? `<div class="a4-qr-label">${escapeHtml(it.label)}</div>` : ""}
                    </div>
                `);
            }

            sheet.innerHTML = cells.join("");
            const imgs = Array.from(sheet.querySelectorAll("img"));
            await Promise.all(imgs.map((img) => img.decode ? img.decode().catch(() => {}) : Promise.resolve()));
            Core.utils.setLoading(false);
            global.print();
        } catch (err) {
            Core.utils.setLoading(false);
            console.error("Print A4 Error:", err);
            toast("ไม่สามารถเตรียมหน้าพิมพ์ A4 ได้: " + (err.message || "Unknown error"), "error");
        }
    }

    /* ----------------------------------------------------------------------
       SINGLE EXPORT (HIGH-RES PNG, EXACT VECTOR SVG, COPY)
       ---------------------------------------------------------------------- */
    function getCleanOutputBase() {
        const raw = $("output-filename").value.trim() || "clevertensai-qr";
        return Payloads.sanitizeFilenamePart(raw);
    }

    function renderHighResCanvas(qr, overrides) {
        const off = document.createElement("canvas");
        Renderer.renderToCanvas(off, qr, getRenderOptions(overrides));
        return off;
    }

    function downloadPng() {
        if (!state.lastQr || !state.lastPayload.trim()) return;
        const off = renderHighResCanvas(state.lastQr);
        const fname = getCleanOutputBase() + ".png";
        off.toBlob((blob) => {
            if (!blob) return;
            Core.utils.downloadBlob(blob, fname);
            saveToHistory();
            toast('ดาวน์โหลด "' + fname + '" (' + off.width + "×" + off.height + " px) สำเร็จแล้ว", "success");
        }, "image/png");
    }

    function downloadSvg() {
        if (!state.lastQr || !state.lastPayload.trim()) return;
        const svgStr = Renderer.renderToSvg(state.lastQr, getRenderOptions());
        const fname = getCleanOutputBase() + ".svg";
        const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
        Core.utils.downloadBlob(blob, fname);
        saveToHistory();
        toast('ดาวน์โหลด Vector "' + fname + '" (ตรงกับพรีวิว 100%) สำเร็จแล้ว', "success");
    }

    function copyQrImage() {
        if (!state.lastQr || !state.lastPayload.trim()) return;
        if (!navigator.clipboard || !global.ClipboardItem) {
            toast("เบราว์เซอร์ไม่รองรับการคัดลอกรูปภาพ กรุณากดดาวน์โหลด PNG แทน", "warning");
            return;
        }
        const off = renderHighResCanvas(state.lastQr, { exportSize: Math.min(state.exportSize, 1024) });
        off.toBlob(async (blob) => {
            if (!blob) return;
            try {
                await navigator.clipboard.write([new global.ClipboardItem({ "image/png": blob })]);
                saveToHistory();
                toast("คัดลอกรูปภาพ QR Code ลงคลิปบอร์ดแล้ว", "success");
            } catch (_) {
                toast("เบราว์เซอร์จำกัดการคัดลอกรูปภาพ กรุณากดดาวน์โหลด PNG แทน", "warning");
            }
        }, "image/png");
    }

    /* ----------------------------------------------------------------------
       LOCAL RECENT HISTORY (localStorage, max 12 items)
       ---------------------------------------------------------------------- */
    function loadHistory() {
        try {
            const raw = global.localStorage.getItem(HISTORY_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    }

    function writeHistory(items) {
        try {
            global.localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
        } catch (_) {}
        syncHistoryBadge();
    }

    function syncHistoryBadge() {
        const list = loadHistory();
        if ($("historyCountPill")) $("historyCountPill").textContent = String(list.length);
    }

    function saveToHistory() {
        if (!state.lastQr || !state.lastPayload.trim()) return;
        const thumbCanvas = document.createElement("canvas");
        Renderer.renderToCanvas(thumbCanvas, state.lastQr, getRenderOptions({ exportSize: 160 }));
        let thumbUrl = "";
        try { thumbUrl = thumbCanvas.toDataURL("image/png"); } catch (_) {}

        const entry = {
            id: Date.now(),
            savedAt: new Date().toLocaleString("th-TH", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }),
            mode: state.contentMode,
            label: $("encoded-badge").textContent,
            payload: state.lastPayload,
            thumb: thumbUrl,
            snapshot: {
                qrText: $("qr-text").value,
                qrUrl: $("qr-url").value,
                ppTarget: $("pp-target").value,
                ppAmount: $("pp-amount").value,
                wifiSsid: $("wifi-ssid").value,
                wifiPass: $("wifi-pass").value,
                wifiType: $("wifi-type").value,
                wifiHidden: $("wifi-hidden").checked,
                contactSub: state.contactSub,
                ctPhone: $("ct-phone").value,
                ctEmailTo: $("ct-email-to").value,
                ctEmailSubj: $("ct-email-subj").value,
                ctEmailBody: $("ct-email-body").value,
                dotStyle: state.dotStyle,
                eyeStyle: state.eyeStyle,
                fgColor: $("qr-fg-color").value,
                fgColor2: $("qr-fg2-color").value,
                useGradient: $("opt-use-gradient").checked,
                gradientAngle: state.gradientAngle,
                bgColor: $("qr-bg-color").value,
                transparentBg: $("opt-transparent-bg").checked,
                customEyeColor: $("opt-custom-eye-color").checked,
                eyeColor: $("qr-eye-color").value,
                frameStyle: state.frameStyle,
                frameTopText: $("frame-top-text").value,
                frameBottomText: $("frame-bottom-text").value,
                frameSubText: $("frame-sub-text").value,
                frameColor: $("frame-accent-color").value,
                outName: $("output-filename").value
            }
        };

        const existing = loadHistory().filter((item) => item.payload !== entry.payload || item.mode !== entry.mode);
        existing.unshift(entry);
        writeHistory(existing);
    }

    function restoreHistoryEntry(entry) {
        if (!entry || !entry.snapshot) return;
        const s = entry.snapshot;
        const targetMode = ["text", "url", "promptpay", "wifi", "contact"].includes(entry.mode) ? entry.mode : "text";

        setContentMode(targetMode, true);
        $("qr-text").value = s.qrText || "";
        $("qr-url").value = s.qrUrl || (targetMode === "url" ? (s.qrText || "") : "");
        $("pp-target").value = s.ppTarget || "";
        $("pp-amount").value = s.ppAmount || "";
        $("wifi-ssid").value = s.wifiSsid || "";
        $("wifi-pass").value = s.wifiPass || "";
        $("wifi-type").value = s.wifiType || "WPA";
        $("wifi-hidden").checked = Boolean(s.wifiHidden);
        $("ct-phone").value = s.ctPhone || "";
        $("ct-email-to").value = s.ctEmailTo || "";
        $("ct-email-subj").value = s.ctEmailSubj || "";
        $("ct-email-body").value = s.ctEmailBody || "";

        setContactSub(s.contactSub || "tel", false);

        setDotStyle(s.dotStyle || "square", true);
        setEyeStyle(s.eyeStyle || "square", true);
        $("qr-fg-color").value = s.fgColor || "#000000";
        $("qr-fg2-color").value = s.fgColor2 || "#0284C7";
        $("opt-use-gradient").checked = Boolean(s.useGradient);
        setGradAngle(s.gradientAngle || 135, true);
        $("qr-bg-color").value = s.bgColor || "#ffffff";
        $("opt-transparent-bg").checked = Boolean(s.transparentBg);
        $("opt-custom-eye-color").checked = Boolean(s.customEyeColor);
        $("qr-eye-color").value = s.eyeColor || "#0284C7";
        setFrameStyle(s.frameStyle || "none", true);
        $("frame-top-text").value = s.frameTopText || "";
        $("frame-bottom-text").value = s.frameBottomText || "";
        $("frame-sub-text").value = s.frameSubText || "";
        $("frame-accent-color").value = s.frameColor || "#0284C7";
        $("output-filename").value = s.outName || "clevertensai-qr";

        setStudioTab("content");
        generateQRCode();
        $("historyModal").classList.add("hidden");
        toast("โหลดการตั้งค่า QR จากประวัติเรียบร้อยแล้ว", "success");
    }

    function openHistoryModal() {
        const list = loadHistory();
        const container = $("historyList");
        if (list.length === 0) {
            container.innerHTML = `<div style="text-align:center;padding:34px;color:var(--text-secondary);font-size:13px">ยังไม่มีประวัติ — ระบบจะบันทึกอัตโนมัติทุกครั้งที่คุณกดดาวน์โหลดหรือคัดลอก QR Code</div>`;
        } else {
            container.innerHTML = list.map((item, idx) => `
                <div class="history-item">
                    <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1">
                        ${item.thumb ? `<img class="history-thumb" src="${item.thumb}" alt="QR">` : ""}
                        <div style="min-width:0">
                            <div style="display:flex;align-items:center;gap:6px">
                                <span style="font-size:12.5px;font-weight:800">${escapeHtml(item.label || item.mode)}</span>
                                <span class="mono" style="font-size:10px;color:var(--text-muted)">${escapeHtml(item.savedAt || "")}</span>
                            </div>
                            <div class="mono truncate" style="font-size:11px;color:var(--text-secondary);margin-top:2px">${escapeHtml(item.payload)}</div>
                        </div>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" data-restore-history="${idx}">ใช้งานซ้ำ</button>
                </div>
            `).join("");
        }
        $("historyModal").classList.remove("hidden");
    }

    /* ----------------------------------------------------------------------
       STYLE / LOGO / FRAME SETTERS
       ---------------------------------------------------------------------- */
    function setDotStyle(style, silent) {
        state.dotStyle = style;
        document.querySelectorAll("[data-dot-style]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-dot-style") === style);
        });
        if (!silent) generateQRCode();
    }

    function setEyeStyle(style, silent) {
        state.eyeStyle = style;
        document.querySelectorAll("[data-eye-style]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-eye-style") === style);
        });
        if (!silent) generateQRCode();
    }

    function setGradAngle(angle, silent) {
        state.gradientAngle = Number(angle) || 135;
        document.querySelectorAll("[data-grad-angle]").forEach((btn) => {
            btn.classList.toggle("is-active", Number(btn.getAttribute("data-grad-angle")) === state.gradientAngle);
        });
        if (!silent) generateQRCode();
    }

    function setLogoShape(shape, silent) {
        state.logoShape = shape;
        document.querySelectorAll("[data-shape]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-shape") === shape);
        });
        if (!silent) generateQRCode();
    }

    function setFrameStyle(style, silent) {
        state.frameStyle = style;
        document.querySelectorAll("[data-frame-style]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.getAttribute("data-frame-style") === style);
        });
        $("frame-settings-box").style.opacity = style === "none" ? "0.52" : "1";
        if (!silent) generateQRCode();
    }

    function setExportRes(px) {
        state.exportSize = Number(px) || 1024;
        document.querySelectorAll("[data-res]").forEach((btn) => {
            btn.classList.toggle("is-active", Number(btn.getAttribute("data-res")) === state.exportSize);
        });
        generateQRCode();
    }

    /* ----------------------------------------------------------------------
       LOGO FILE UPLOAD
       ---------------------------------------------------------------------- */
    function handleLogoUpload(event) {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        const validExt = /\.(png|jpe?g|svg|webp|ico|gif|bmp|avif)$/i;
        if (!file.type.startsWith("image/") && !validExt.test(file.name)) {
            toast("รองรับเฉพาะไฟล์รูปภาพโลโก้ (PNG, JPG, SVG, WebP, ICO, GIF)", "error");
            $("logo-file-input").value = "";
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            toast("ขนาดไฟล์โลโก้ควรไม่เกิน 5MB", "error");
            $("logo-file-input").value = "";
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            const img = new Image();
            img.onload = () => {
                state.logoImage = img;
                state.logoDataUrl = dataUrl;
                $("logo-file-name").textContent = file.name;
                $("remove-logo-btn").classList.remove("hidden");
                toast("อัปโหลดโลโก้เรียบร้อยแล้ว (ปรับ ECC อัตโนมัติ)", "success");
                generateQRCode();
            };
            img.onerror = () => toast("ไม่สามารถอ่านไฟล์รูปโลโก้ได้", "error");
            img.src = dataUrl;
        };
        reader.readAsDataURL(file);
    }

    function clearLogo(silent) {
        state.logoImage = null;
        state.logoDataUrl = null;
        $("logo-file-input").value = "";
        $("logo-file-name").textContent = "ยังไม่ได้อัปโหลดโลโก้";
        $("remove-logo-btn").classList.add("hidden");
        $("logo-ecc-notice").classList.add("hidden");
        if (!silent) generateQRCode();
    }

    /* ----------------------------------------------------------------------
       RESET ALL
       ---------------------------------------------------------------------- */
    function resetAll() {
        clearAllContentInputs();
        ["frame-top-text", "frame-bottom-text", "frame-sub-text"].forEach((id) => {
            if ($(id)) $(id).value = "";
        });

        setContactSub("tel", false);

        clearLogo(true);
        $("logo-size-slider").value = "16";
        $("logo-padding-toggle").checked = true;
        $("logo-border-toggle").checked = true;
        $("logo-border-color").value = "#0284C7";
        setLogoShape("circle", true);

        setDotStyle("square", true);
        setEyeStyle("square", true);
        $("qr-fg-color").value = "#000000";
        $("qr-fg2-color").value = "#0284C7";
        $("opt-use-gradient").checked = false;
        setGradAngle(135, true);
        $("qr-bg-color").value = "#ffffff";
        $("opt-transparent-bg").checked = false;
        $("opt-custom-eye-color").checked = false;
        $("qr-eye-color").value = "#0284C7";
        $("qr-level").value = "M";

        setFrameStyle("none", true);
        $("frame-accent-color").value = "#0284C7";
        $("output-filename").value = "clevertensai-qr";
        setExportRes(1024);
        setStageBg("light");
        setContentMode("text", true);
        setStudioTab("content");
        generateQRCode();
        toast("รีเซ็ตสตูดิโอ QR เรียบร้อยแล้ว", "info");
    }

    /* ----------------------------------------------------------------------
       EVENT BINDINGS
       ---------------------------------------------------------------------- */
    function bindEvents() {
        // 5 Studio Tabs
        document.querySelectorAll("[data-studio-tab]").forEach((btn) => {
            btn.addEventListener("click", () => setStudioTab(btn.getAttribute("data-studio-tab")));
        });

        // 5 Strictly Isolated Content Modes
        document.querySelectorAll("[data-mode]").forEach((btn) => {
            btn.addEventListener("click", () => setContentMode(btn.getAttribute("data-mode"), false));
        });

        $("btnClearText").addEventListener("click", () => {
            $("qr-text").value = "";
            $("qr-text").focus();
            generateQRCode();
        });
        $("btnClearUrl").addEventListener("click", () => {
            $("qr-url").value = "";
            $("qr-url").focus();
            generateQRCode();
        });

        // Contact Sub-modes
        document.querySelectorAll("[data-contact-sub]").forEach((btn) => {
            btn.addEventListener("click", () => setContactSub(btn.getAttribute("data-contact-sub"), true));
        });

        // URL protocol buttons
        $("url-proto-https").addEventListener("click", () => {
            state.urlDefaultProto = "https://";
            $("url-proto-https").classList.add("is-active");
            $("url-proto-http").classList.remove("is-active");
            generateQRCode();
        });
        $("url-proto-http").addEventListener("click", () => {
            state.urlDefaultProto = "http://";
            $("url-proto-http").classList.add("is-active");
            $("url-proto-https").classList.remove("is-active");
            generateQRCode();
        });

        // Style Studio buttons
        document.querySelectorAll("[data-dot-style]").forEach((btn) => {
            btn.addEventListener("click", () => setDotStyle(btn.getAttribute("data-dot-style")));
        });
        document.querySelectorAll("[data-eye-style]").forEach((btn) => {
            btn.addEventListener("click", () => setEyeStyle(btn.getAttribute("data-eye-style")));
        });
        document.querySelectorAll("[data-grad-angle]").forEach((btn) => {
            btn.addEventListener("click", () => setGradAngle(btn.getAttribute("data-grad-angle")));
        });
        document.querySelectorAll("[data-palette]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const [fg, fg2, bg, useGrad] = (btn.getAttribute("data-palette") || "").split("|");
                $("qr-fg-color").value = fg || "#000000";
                $("qr-fg2-color").value = fg2 || "#0284C7";
                $("qr-bg-color").value = bg || "#ffffff";
                $("opt-use-gradient").checked = useGrad === "1";
                $("opt-transparent-bg").checked = false;
                generateQRCode();
            });
        });

        $("opt-transparent-bg").addEventListener("change", () => {
            if ($("opt-transparent-bg").checked) setStageBg("checker");
            generateQRCode();
        });

        // Logo Studio
        $("logo-file-input").addEventListener("change", handleLogoUpload);
        $("remove-logo-btn").addEventListener("click", () => clearLogo(false));
        document.querySelectorAll("[data-shape]").forEach((btn) => {
            btn.addEventListener("click", () => setLogoShape(btn.getAttribute("data-shape")));
        });
        document.querySelectorAll("[data-border-preset]").forEach((btn) => {
            btn.addEventListener("click", () => {
                $("logo-border-color").value = btn.getAttribute("data-border-preset");
                $("logo-border-toggle").checked = true;
                generateQRCode();
            });
        });

        // Frame Studio
        document.querySelectorAll("[data-frame-style]").forEach((btn) => {
            btn.addEventListener("click", () => setFrameStyle(btn.getAttribute("data-frame-style")));
        });

        // Visual "+" Batch Cards Interactions
        $("btnAddBatchCard").addEventListener("click", () => {
            state.batchCards.push(createEmptyBatchCard());
            renderBatchCardsUI();
        });

        $("btnClearBatchCards").addEventListener("click", () => {
            state.batchCards = [createEmptyBatchCard(), createEmptyBatchCard(), createEmptyBatchCard()];
            renderBatchCardsUI();
            toast("รีเซ็ตการ์ดชุด QR กลับเป็น 3 ช่องเริ่มต้นแล้ว", "info");
        });

        $("batchCardsContainer").addEventListener("click", (e) => {
            const remBtn = e.target.closest("[data-remove-bcard]");
            if (remBtn) {
                e.stopPropagation();
                const id = Number(remBtn.getAttribute("data-remove-bcard"));
                const idx = state.batchCards.findIndex((c) => c.id === id);
                if (idx >= 0) {
                    if (state.batchCards.length > 3) {
                        state.batchCards.splice(idx, 1);
                    } else {
                        state.batchCards[idx] = createEmptyBatchCard();
                    }
                    renderBatchCardsUI();
                }
                return;
            }

            const cancelBtn = e.target.closest("[data-cancel-picker]");
            if (cancelBtn) {
                const id = Number(cancelBtn.getAttribute("data-cancel-picker"));
                const card = state.batchCards.find((c) => c.id === id);
                if (card) {
                    card.status = card.type ? "active" : "slot";
                    renderBatchCardsUI();
                }
                return;
            }

            const pickTypeBtn = e.target.closest("[data-pick-type]");
            if (pickTypeBtn) {
                const id = Number(pickTypeBtn.getAttribute("data-pick-type"));
                const newType = pickTypeBtn.getAttribute("data-type");
                const card = state.batchCards.find((c) => c.id === id);
                if (card) {
                    const fresh = createEmptyBatchCard();
                    fresh.id = card.id;
                    fresh.status = "active";
                    fresh.type = newType;
                    const idx = state.batchCards.findIndex((c) => c.id === id);
                    state.batchCards[idx] = fresh;
                    renderBatchCardsUI();
                }
                return;
            }

            const openPicker = e.target.closest("[data-open-picker]");
            if (openPicker) {
                const id = Number(openPicker.getAttribute("data-open-picker"));
                const card = state.batchCards.find((c) => c.id === id);
                if (card) {
                    card.status = "picking";
                    renderBatchCardsUI();
                }
                return;
            }

            const ctSubBtn = e.target.closest("[data-bcard-ctsub]");
            if (ctSubBtn) {
                const id = Number(ctSubBtn.getAttribute("data-bcard-ctsub"));
                const card = state.batchCards.find((c) => c.id === id);
                if (card) {
                    card.contactSub = ctSubBtn.getAttribute("data-val");
                    renderBatchCardsUI();
                }
            }
        });

        // 100% Real-Time Typing inside Batch Cards (updates mini QR + Live Stage Row without losing focus!)
        const onBatchCardInput = (e) => {
            const el = e.target.closest("[data-bcard]");
            if (!el) return;
            const id = Number(el.getAttribute("data-bcard"));
            const field = el.getAttribute("data-bfield");
            const card = state.batchCards.find((c) => c.id === id);
            if (!card || !field) return;
            card[field] = el.value;
            renderSingleBatchMini(card);
            refreshAllBatchMiniPreviews();
            renderBatchStageGallery();
        };
        $("batchCardsContainer").addEventListener("input", onBatchCardInput);
        $("batchCardsContainer").addEventListener("change", onBatchCardInput);

        $("batch-use-label-caption").addEventListener("change", renderBatchStageGallery);

        // Expand any Batch tile from the Right Live Studio Stage
        $("batchStageGallery").addEventListener("click", (e) => {
            const tile = e.target.closest("[data-expand-batch]");
            if (!tile) return;
            const id = Number(tile.getAttribute("data-expand-batch"));
            const entry = getReadyBatchEntries().find((it) => it.cardId === id);
            if (!entry) return;
            try {
                const qr = global.qrcode(0, $("qr-level").value);
                qr.addData(entry.payload, "Byte");
                qr.make();
                const opts = getRenderOptions({ exportSize: 720 });
                if ($("batch-use-label-caption").checked && opts.frameStyle !== "none") {
                    opts.frameBottomText = entry.label;
                }
                const off = document.createElement("canvas");
                Renderer.renderToCanvas(off, qr, opts);
                $("expandQrTitle").textContent = "QR #" + String(entry.order).padStart(2, "0") + " — " + entry.label;
                $("expandQrMeta").textContent = entry.payload;
                $("expandQrImg").src = off.toDataURL("image/png");
                $("expandModalSingleActions").classList.add("hidden");
                $("expandQrModal").classList.remove("hidden");
            } catch (_) {}
        });

        // Guaranteed 100% Real-Time Delegated Listeners across ALL single studio controls
        const controlsCard = $("qrControlsCard");
        if (controlsCard) {
            const onRealtimeControl = (e) => {
                const t = e.target;
                if (!t || t.hasAttribute("data-bcard") || t.id === "logo-file-input") return;

                // Auto-enable Frame if user types caption text or changes frame color while frameStyle is "none"
                if (state.frameStyle === "none") {
                    if (t.id === "frame-top-text" || t.id === "frame-sub-text") {
                        setFrameStyle("luxury-card", true);
                    } else if (t.id === "frame-bottom-text" || t.id === "frame-accent-color") {
                        setFrameStyle("minimal-bottom", true);
                    }
                }

                if (t.id === "qr-fg2-color") $("opt-use-gradient").checked = true;
                if (t.id === "qr-eye-color") $("opt-custom-eye-color").checked = true;

                generateQRCode();
            };

            controlsCard.addEventListener("input", onRealtimeControl);
            controlsCard.addEventListener("change", onRealtimeControl);
            controlsCard.addEventListener("paste", (e) => {
                if (!e.target || !e.target.hasAttribute("data-bcard")) {
                    setTimeout(generateQRCode, 0);
                }
            });
        }

        // Stage BG switcher & Resolution pills (shared across single & batch stages)
        document.querySelectorAll("[data-stage-bg]").forEach((btn) => {
            btn.addEventListener("click", () => setStageBg(btn.getAttribute("data-stage-bg")));
        });
        document.querySelectorAll("[data-res]").forEach((btn) => {
            btn.addEventListener("click", () => setExportRes(btn.getAttribute("data-res")));
        });

        // Export & Batch Buttons
        $("btnExportBatchZip").addEventListener("click", exportBatchZip);
        $("btnPrintBatchA4").addEventListener("click", printBatchA4Sheet);
        $("download-btn").addEventListener("click", downloadPng);
        $("download-svg-btn").addEventListener("click", downloadSvg);
        $("copy-btn").addEventListener("click", copyQrImage);
        $("btnModalDownloadPng").addEventListener("click", downloadPng);
        $("btnModalDownloadSvg").addEventListener("click", downloadSvg);
        $("btnModalCopy").addEventListener("click", copyQrImage);

        const openExpand = () => {
            if (!state.lastQr || $("qr-canvas").classList.contains("hidden")) return;
            const layout = Renderer.computeLayout(getRenderOptions());
            $("expandQrTitle").textContent = "พรีวิว QR Code ขนาดใหญ่ (พร้อมสแกนทดสอบ)";
            $("expandQrImg").src = $("qr-canvas").toDataURL("image/png");
            $("expandQrMeta").textContent = layout.width + " × " + layout.height + " px • ECC " + $("qr-level").value;
            $("expandModalSingleActions").classList.remove("hidden");
            $("expandQrModal").classList.remove("hidden");
        };
        $("btnExpandQr").addEventListener("click", openExpand);
        $("qrStageBox").addEventListener("click", openExpand);
        $("btnCloseExpandQr").addEventListener("click", () => $("expandQrModal").classList.add("hidden"));
        $("expandQrModal").addEventListener("click", (e) => {
            if (e.target === $("expandQrModal")) $("expandQrModal").classList.add("hidden");
        });

        // History Modal
        $("btnOpenHistory").addEventListener("click", openHistoryModal);
        $("btnCloseHistory").addEventListener("click", () => $("historyModal").classList.add("hidden"));
        $("historyModal").addEventListener("click", (e) => {
            if (e.target === $("historyModal")) $("historyModal").classList.add("hidden");
        });
        $("btnClearHistory").addEventListener("click", () => {
            writeHistory([]);
            openHistoryModal();
            toast("ล้างประวัติในเครื่องทั้งหมดแล้ว", "info");
        });
        $("historyList").addEventListener("click", (e) => {
            const btn = e.target.closest("[data-restore-history]");
            if (!btn) return;
            const list = loadHistory();
            restoreHistoryEntry(list[Number(btn.getAttribute("data-restore-history"))]);
        });

        $("btnResetAll").addEventListener("click", resetAll);
        $("btnMobilePreview").addEventListener("click", () => {
            $("qr-preview-section").scrollIntoView({ behavior: "smooth", block: "start" });
        });

        global.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                $("expandQrModal").classList.add("hidden");
                $("historyModal").classList.add("hidden");
            }
        });
    }

    function init() {
        renderBatchCardsUI();
        bindEvents();
        syncHistoryBadge();
        setFrameStyle("none", true);
        generateQRCode();
        syncStageMode();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(window);
