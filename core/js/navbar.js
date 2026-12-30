/* ==========================================================================
   CLEVERTENSAI CORE — MINIMAL LUXURY GLOBAL NAVBAR & WORKSPACE SWITCHER
   Mounted on EVERY page (Portal, PDF Studio, all remade & legacy apps).
   Zero Tailwind dependency — adapts seamlessly to Light / Dark / Warm-Dark.
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = (global.CleverCore = global.CleverCore || {});
    if (Core.navbarMounted) return;
    Core.navbarMounted = true;

    const registry = Core.appsRegistry;
    const basePath = registry ? registry.basePath : "";

    function escapeHtml(str) {
        if (Core.utils && Core.utils.escapeHtml) return Core.utils.escapeHtml(str);
        return String(str == null ? "" : str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function ensureNavbarCss() {
        if (document.getElementById("ct-core-navbar-css")) return;
        const links = document.querySelectorAll('link[rel="stylesheet"]');
        for (let i = 0; i < links.length; i++) {
            const href = (links[i].getAttribute("href") || "").replace(/\\/g, "/");
            if (href.includes("core/css/main.css") || href.includes("core/css/navbar.css") || href.includes("PDF/app/css/main.css") || href.endsWith("./app/css/main.css")) {
                return;
            }
        }
        const link = document.createElement("link");
        link.id = "ct-core-navbar-css";
        link.rel = "stylesheet";
        link.href = basePath + "core/css/navbar.css";
        document.head.appendChild(link);
    }

    const FALLBACK_PALETTE = [
        { hex: "#FB7185", rgb: "251, 113, 133" },
        { hex: "#34D399", rgb: "52, 211, 153" },
        { hex: "#38BDF8", rgb: "56, 189, 248" },
        { hex: "#FBBF24", rgb: "251, 191, 36" },
        { hex: "#A78BFA", rgb: "167, 139, 250" },
        { hex: "#2DD4BF", rgb: "45, 212, 191" }
    ];

    function getShortcutMode() {
        const attr = document.body ? document.body.getAttribute("data-ct-shortcut") : "";
        return (attr || "ctrl+k").toLowerCase();
    }

    function getShortcutLabel() {
        return getShortcutMode() === "ctrl+shift+k" ? "Ctrl⇧K" : "Ctrl K";
    }

    function syncThemeButtons() {
        const isDark = Core.theme
            ? Core.theme.isDark()
            : document.documentElement.classList.contains("dark");
        const isWarm = Core.theme
            ? (isDark && Core.theme.getDarkTone() === "warm")
            : (isDark && document.documentElement.classList.contains("dark-warm"));

        const themeIcon = document.getElementById("ctNavThemeIcon");
        const themeBtn = document.getElementById("ctNavThemeBtn");
        if (themeIcon) {
            themeIcon.className = isDark ? "fa-regular fa-sun" : "fa-regular fa-moon";
        }
        if (themeBtn) {
            themeBtn.classList.toggle("is-dark-mode", isDark);
            themeBtn.title = isDark
                ? "สลับเป็นโหมดสว่าง (Alabaster Light)"
                : "สลับเป็นโหมดมืด (Soft Charcoal Dark)";
        }

        const warmBtn = document.getElementById("ctNavWarmBtn");
        if (warmBtn) {
            warmBtn.classList.toggle("is-warm-active", isWarm);
            warmBtn.title = isWarm
                ? "สลับโทนมืดเป็น Charcoal ปกติ"
                : "สลับโทนมืดเป็น Warm Graphite (ถนอมสายตา)";
        }
    }

    function renderHubCards(appsList) {
        const grid = document.getElementById("hubModalGrid");
        if (!grid) return;

        const apps = Array.isArray(appsList) ? appsList : (registry ? registry.list() : []);
        const isIndex = registry ? registry.isIndexPage() : false;
        const currentFile = registry ? registry.getCurrentFile().toLowerCase() : "";

        const portalCard = isIndex ? "" : `
            <a href="${escapeHtml(basePath)}index.html"
                style="--i: 0; --acc-color: #E2E8F0; --acc-rgb: 226, 232, 240;"
                class="ct-hub-card">
                <div class="ct-hub-card-icon">
                    <i class="fa-solid fa-house"></i>
                </div>
                <div class="ct-hub-card-info">
                    <div class="ct-hub-card-top">
                        <span class="ct-hub-card-title">Main Portal</span>
                        <span class="ct-hub-card-badge">HOME</span>
                    </div>
                    <p class="ct-hub-card-desc">กลับสู่ศูนย์รวมระบบ CLEVERTENSAI ทั้งหมด</p>
                </div>
            </a>
        `;

        const idxOffset = isIndex ? 0 : 1;
        const cardsHtml = apps.map((app, index) => {
            const cleanUrl = String(app.url || "#").replace(/^\.\//, "");
            const finalUrl = basePath + cleanUrl;
            const isCurrent = !isIndex && currentFile === cleanUrl.split("/").pop().toLowerCase();

            const fallback = FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];
            const accHex = app.accentHex || fallback.hex;
            const accRgb = app.accentRgb || fallback.rgb;

            const badgeText = isCurrent ? "Active" : (app.version || app.category || "App");
            const descText = isCurrent ? "กำลังเปิดใช้งานอยู่ในหน้านี้" : (app.description || "");

            return `
                <a href="${escapeHtml(finalUrl)}"
                    style="--i: ${index + idxOffset}; --acc-color: ${escapeHtml(accHex)}; --acc-rgb: ${escapeHtml(accRgb)};"
                    class="ct-hub-card ${isCurrent ? "is-active" : ""}">
                    <div class="ct-hub-card-icon">
                        <i class="${escapeHtml(app.icon || "fa-solid fa-cube")}"></i>
                    </div>
                    <div class="ct-hub-card-info">
                        <div class="ct-hub-card-top">
                            <span class="ct-hub-card-title">${escapeHtml(app.title || "Web App")}</span>
                            <span class="ct-hub-card-badge">${escapeHtml(badgeText)}</span>
                        </div>
                        <p class="ct-hub-card-desc">${escapeHtml(descText)}</p>
                    </div>
                </a>
            `;
        }).join("");

        grid.innerHTML = portalCard + cardsHtml;
    }

    function toggleNavPopup(forceOpen) {
        const modal = document.getElementById("navPopupModal");
        const switchBtn = document.getElementById("ctNavSwitcherBtn");
        if (!modal) return;

        const willOpen = typeof forceOpen === "boolean"
            ? forceOpen
            : modal.classList.contains("hidden");

        modal.classList.toggle("hidden", !willOpen);
        if (switchBtn) switchBtn.classList.toggle("is-open", willOpen);

        if (willOpen) {
            renderHubCards();
        }
    }

    function buildNavbarHtml() {
        const apps = registry ? registry.list() : [];
        const isIndex = registry ? registry.isIndexPage() : false;
        const currentApp = registry ? registry.getCurrentApp() : null;

        const contextName = currentApp ? currentApp.title : "Portal";
        const centerLabel = (!isIndex && currentApp) ? currentApp.title : "All Studios";
        const centerIcon = (!isIndex && currentApp) ? (currentApp.icon || "fa-solid fa-grip") : "fa-solid fa-grip";
        const accentHex = (!isIndex && currentApp && currentApp.accentHex) ? currentApp.accentHex : "#FB7185";
        const accentRgb = (!isIndex && currentApp && currentApp.accentRgb) ? currentApp.accentRgb : "251, 113, 133";
        const shortcutLabel = getShortcutLabel();

        const rightEndHtml = isIndex ? `
            <span class="ct-status-quiet" title="100% Client-Side Processing">
                <span class="ct-status-quiet-dot"></span>
                <span>${apps.length} Studios</span>
            </span>
        ` : `
            <a href="${escapeHtml(basePath)}index.html"
                class="ct-portal-link"
                title="กลับสู่หน้าหลัก CLEVERTENSAI Portal">
                <i class="fa-solid fa-arrow-left"></i>
                <span>Portal</span>
            </a>
        `;

        const brandEmblemHtml = (!isIndex && currentApp && currentApp.icon)
            ? `<span class="ct-nav-monogram is-app-icon"><i class="${escapeHtml(currentApp.icon)}"></i></span>`
            : `<span class="ct-nav-monogram">CT</span>`;

        return `
            <div class="ct-nav-spacer" aria-hidden="true"></div>

            <nav class="ct-navbar" style="--ct-acc-hex:${escapeHtml(accentHex)};--ct-acc-rgb:${escapeHtml(accentRgb)};" aria-label="CLEVERTENSAI Global Navigation">
                <div class="ct-nav-left">
                    <a href="${escapeHtml(basePath)}index.html" class="ct-nav-brand" title="กลับสู่หน้าหลัก CLEVERTENSAI Portal">
                        ${brandEmblemHtml}
                        <span class="ct-nav-brand-stack">
                            <span class="ct-nav-wordmark">CLEVER<span>TENSAI</span></span>
                            <span class="ct-nav-subline">
                                <span class="ct-nav-context-dot"></span>
                                <span>${escapeHtml(contextName)}</span>
                            </span>
                        </span>
                    </a>
                </div>

                <div class="ct-nav-center">
                    <button type="button" id="ctNavSwitcherBtn" class="ct-switcher-btn" title="สลับเว็บแอปพลิเคชัน (${shortcutLabel})">
                        <i class="${escapeHtml(centerIcon)} ct-switcher-icon"></i>
                        <span>${escapeHtml(centerLabel)}</span>
                        <span class="ct-kbd-badge">${shortcutLabel}</span>
                        <i class="fa-solid fa-chevron-down ct-switcher-chev"></i>
                    </button>
                </div>

                <div class="ct-nav-right">
                    <button type="button" id="ctNavMobileAppsBtn" class="ct-nav-mobile-apps" title="เลือกเว็บแอปพลิเคชัน">
                        <i class="fa-solid fa-grip"></i>
                        <span>Studios</span>
                    </button>

                    ${rightEndHtml}

                    <span class="ct-nav-hairline" aria-hidden="true"></span>

                    <button type="button" id="ctNavWarmBtn" class="ct-nav-icon-btn ct-nav-warm-btn" title="สลับโทน Warm Graphite">
                        <i class="fa-solid fa-mug-hot"></i>
                    </button>

                    <button type="button" id="ctNavThemeBtn" class="ct-nav-icon-btn" title="สลับโหมดสว่าง / มืด">
                        <i id="ctNavThemeIcon" class="fa-regular fa-moon"></i>
                    </button>
                </div>
            </nav>

            <div id="navPopupModal" class="ct-hub-backdrop hidden" role="dialog" aria-modal="true" aria-label="เลือกเว็บแอปพลิเคชัน">
                <div class="ct-hub-modal">
                    <div class="ct-hub-head">
                        <div>
                            <div class="ct-hub-eyebrow">CLEVERTENSAI &middot; WORKSPACE HUB</div>
                            <h3 class="ct-hub-title">เลือกสตูดิโอที่ต้องการใช้งาน</h3>
                        </div>
                        <button type="button" id="ctHubCloseBtn" class="ct-hub-close" title="ปิดหน้าต่าง (ESC)">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>

                    <div class="ct-hub-body">
                        <div id="hubModalGrid" class="ct-hub-grid"></div>
                    </div>

                    <div class="ct-hub-foot">
                        <span>${shortcutLabel} สลับสตูดิโอ &middot; ESC ปิด</span>
                        <span>100% CLIENT-SIDE</span>
                    </div>
                </div>
            </div>
        `;
    }

    function bindEvents() {
        const switchBtn = document.getElementById("ctNavSwitcherBtn");
        const mobileBtn = document.getElementById("ctNavMobileAppsBtn");
        const closeBtn = document.getElementById("ctHubCloseBtn");
        const modal = document.getElementById("navPopupModal");
        const themeBtn = document.getElementById("ctNavThemeBtn");
        const warmBtn = document.getElementById("ctNavWarmBtn");

        if (switchBtn) switchBtn.addEventListener("click", () => toggleNavPopup());
        if (mobileBtn) mobileBtn.addEventListener("click", () => toggleNavPopup());
        if (closeBtn) closeBtn.addEventListener("click", () => toggleNavPopup(false));
        if (modal) {
            modal.addEventListener("click", (e) => {
                if (e.target === modal) toggleNavPopup(false);
            });
        }

        if (themeBtn) {
            themeBtn.addEventListener("click", () => {
                if (Core.theme) {
                    Core.theme.toggle();
                } else {
                    const isDark = document.documentElement.classList.toggle("dark");
                    try { localStorage.setItem("clevertensai_theme", isDark ? "dark" : "light"); } catch (_) {}
                    syncThemeButtons();
                }
            });
        }

        if (warmBtn) {
            warmBtn.addEventListener("click", () => {
                if (Core.theme) {
                    Core.theme.toggleDarkTone();
                } else {
                    document.documentElement.classList.toggle("dark-warm");
                    syncThemeButtons();
                }
            });
        }

        if (Core.theme && Core.theme.subscribe) {
            Core.theme.subscribe(syncThemeButtons);
        }

        const mo = new MutationObserver(syncThemeButtons);
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

        global.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                const navModal = document.getElementById("navPopupModal");
                if (navModal && !navModal.classList.contains("hidden")) {
                    toggleNavPopup(false);
                }
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                const mode = getShortcutMode();
                const wantsShift = mode === "ctrl+shift+k";
                if (wantsShift !== e.shiftKey) return;

                const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
                if (tag === "input" || tag === "textarea" || tag === "select") return;
                e.preventDefault();
                toggleNavPopup();
            }
        });
    }

    function mountNavbar() {
        ensureNavbarCss();

        let container = document.getElementById("navbar-container");
        if (!container) {
            container = document.createElement("div");
            container.id = "navbar-container";
            document.body.insertBefore(container, document.body.firstChild);
        }

        container.innerHTML = buildNavbarHtml();
        renderHubCards();
        syncThemeButtons();
        bindEvents();
    }

    global.renderGlobalHubCards = renderHubCards;
    global.toggleNavPopup = toggleNavPopup;
    Core.navbar = {
        mount: mountNavbar,
        toggleHub: toggleNavPopup,
        renderHubCards,
        syncThemeButtons
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mountNavbar);
    } else {
        mountNavbar();
    }
})(window);
