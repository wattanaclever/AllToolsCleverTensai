/* ==========================================================================
   CLEVERTENSAI CORE — CENTRAL PORTAL CONTROLLER (index.html)
   Reads WEB_APPS directly from core/js/apps-registry.js (Single Source of Truth)
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = (global.CleverCore = global.CleverCore || {});
    let activeCategory = "ALL";

    function escapeHtml(str) {
        return Core.utils ? Core.utils.escapeHtml(str) : String(str == null ? "" : str);
    }

    function getApps() {
        return Core.appsRegistry ? Core.appsRegistry.list() : [];
    }

    function renderPreviewGraphic(app) {
        const safeCategory = escapeHtml((app.category || "UTILITY").toUpperCase());
        const safeVersion = escapeHtml(app.version || "v1.0");
        const safeTitle = escapeHtml(app.title || "Web App");

        let innerHtml = "";

        if (app.previewType === "pdf") {
            innerHtml = `
                <div class="portal-prev-head">
                    <div class="portal-prev-dots">
                        <span style="background:#FB7185"></span>
                        <span style="background:#FBBF24"></span>
                        <span style="background:#34D399"></span>
                    </div>
                    <span style="color:#FB7185;font-weight:700">PDF_STUDIO_V2</span>
                </div>
                <div class="prev-grid-6">
                    <div class="prev-mini-tile"><i class="fa-solid fa-pen-to-square" style="color:#FB7185"></i>EDIT</div>
                    <div class="prev-mini-tile"><i class="fa-solid fa-object-ungroup" style="color:#818CF8"></i>MERGE</div>
                    <div class="prev-mini-tile"><i class="fa-solid fa-scissors" style="color:#FBBF24"></i>SPLIT</div>
                    <div class="prev-mini-tile"><i class="fa-solid fa-crop-simple" style="color:#2DD4BF"></i>CROP</div>
                    <div class="prev-mini-tile"><i class="fa-solid fa-file-zipper" style="color:#34D399"></i>COMPRESS</div>
                    <div class="prev-mini-tile"><i class="fa-solid fa-file-import" style="color:#38BDF8"></i>CONVERT</div>
                </div>
            `;
        } else if (app.previewType === "excel") {
            innerHtml = `
                <div class="portal-prev-head">
                    <span style="color:#34D399;font-weight:700"><i class="fa-solid fa-file-excel"></i> SHEET_UNLOCKER</span>
                    <span class="prev-pill" style="background:rgba(52,211,153,0.18);color:#34D399">UNLOCKED</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:7px">
                    <div class="prev-row">
                        <div class="prev-box mono" style="font-size:9px;color:#94A3B8;flex:0 0 68px;text-align:center">CELL A1</div>
                        <div class="prev-box" style="flex:1;height:27px;display:flex;align-items:center">
                            <span style="display:block;height:6px;width:68%;border-radius:99px;background:rgba(52,211,153,0.65)"></span>
                        </div>
                    </div>
                    <div class="prev-row prev-box" style="background:rgba(52,211,153,0.12);border-color:rgba(52,211,153,0.30)">
                        <span class="mono" style="font-size:9.5px;color:#E2E8F0">PROTECTION: OFF</span>
                        <i class="fa-solid fa-lock-open" style="color:#34D399;font-size:12px"></i>
                    </div>
                </div>
            `;
        } else if (app.previewType === "qr") {
            innerHtml = `
                <div class="prev-row" style="gap:12px">
                    <div style="width:64px;height:64px;border-radius:10px;background:#FFFFFF;display:flex;align-items:center;justify-content:center;position:relative;flex-shrink:0">
                        <i class="fa-solid fa-qrcode" style="color:#0F172A;font-size:40px"></i>
                        <span style="position:absolute;width:15px;height:15px;border-radius:3px;background:#0284C7;color:#FFF;font-size:7px;font-weight:800;display:flex;align-items:center;justify-content:center">CT</span>
                    </div>
                    <div style="flex:1;display:flex;flex-direction:column;gap:7px">
                        <div class="mono" style="font-size:10px;font-weight:700;color:#38BDF8">QR_MATRIX_GEN</div>
                        <div style="height:6px;border-radius:99px;background:#1E293B;overflow:hidden">
                            <div style="width:82%;height:100%;background:#38BDF8"></div>
                        </div>
                        <div style="display:flex;gap:5px">
                            <span class="prev-pill" style="background:#1E293B;color:#CBD5E1">PNG</span>
                            <span class="prev-pill" style="background:#1E293B;color:#CBD5E1">SVG</span>
                            <span class="prev-pill" style="background:rgba(56,189,248,0.20);color:#38BDF8">HD</span>
                        </div>
                    </div>
                </div>
            `;
        } else if (app.previewType === "unit") {
            innerHtml = `
                <div class="portal-prev-head">
                    <span style="color:#FBBF24;font-weight:700"><i class="fa-solid fa-ruler-combined"></i> UNIT_CONVERTER</span>
                    <span class="prev-pill" style="background:rgba(251,191,36,0.18);color:#FBBF24">12 MODS</span>
                </div>
                <div class="prev-row" style="text-align:center">
                    <div class="prev-box" style="flex:1">
                        <div class="mono" style="font-size:13px;font-weight:800;color:#FFFFFF">100</div>
                        <div class="mono" style="font-size:9px;color:#94A3B8">cm</div>
                    </div>
                    <i class="fa-solid fa-arrow-right" style="color:#FBBF24;font-size:12px"></i>
                    <div class="prev-box" style="flex:1;background:rgba(251,191,36,0.14);border-color:rgba(251,191,36,0.38)">
                        <div class="mono" style="font-size:13px;font-weight:800;color:#FDE68A">39.37</div>
                        <div class="mono" style="font-size:9px;color:#FBBF24">in</div>
                    </div>
                </div>
            `;
        } else if (app.previewType === "color") {
            innerHtml = `
                <div class="portal-prev-head">
                    <span style="color:#A78BFA;font-weight:700"><i class="fa-solid fa-droplet"></i> COLOR_STUDIO</span>
                    <span class="prev-pill" style="background:rgba(167,139,250,0.18);color:#C4B5FD">240 SWATCHES</span>
                </div>
                <div class="prev-row">
                    <div style="display:flex;align-items:center">
                        <span style="width:26px;height:26px;border-radius:50%;background:#22D3EE;border:2px solid #0F172A"></span>
                        <span style="width:26px;height:26px;border-radius:50%;background:#EC4899;border:2px solid #0F172A;margin-left:-8px"></span>
                        <span style="width:26px;height:26px;border-radius:50%;background:#FACC15;border:2px solid #0F172A;margin-left:-8px"></span>
                    </div>
                    <i class="fa-solid fa-arrow-right" style="color:#A78BFA;font-size:11px"></i>
                    <div class="prev-box" style="flex:1;text-align:center;background:rgba(167,139,250,0.14);border-color:rgba(167,139,250,0.36)">
                        <div class="mono" style="font-size:10px;font-weight:800;color:#FFFFFF">CMYK / LAB</div>
                        <div class="mono" style="font-size:8px;color:#DDD6FE">FORMULA SOLVER</div>
                    </div>
                </div>
            `;
        } else if (app.previewType === "image") {
            innerHtml = `
                <div class="portal-prev-head">
                    <span style="color:#2DD4BF;font-weight:700"><i class="fa-solid fa-wand-magic-sparkles"></i> CUTOUT_AI</span>
                    <span class="prev-pill" style="background:rgba(45,212,191,0.18);color:#2DD4BF">2X WORKER</span>
                </div>
                <div class="prev-row" style="gap:10px">
                    <div class="prev-checker">
                        <i class="fa-solid fa-shapes" style="color:#2DD4BF;font-size:20px"></i>
                    </div>
                    <div style="flex:1;display:flex;flex-direction:column;gap:6px">
                        <div class="mono" style="font-size:10px;font-weight:700;color:#FFFFFF">ALPHA MATTING</div>
                        <div style="display:flex;gap:5px">
                            <span class="prev-pill" style="background:#1E293B;color:#CBD5E1">PNG</span>
                            <span class="prev-pill" style="background:rgba(45,212,191,0.18);color:#5EEAD4">STICKER</span>
                        </div>
                    </div>
                </div>
            `;
        } else {
            innerHtml = `
                <div style="text-align:center;padding:8px 0">
                    <i class="${escapeHtml(app.icon || "fa-solid fa-cube")}" style="font-size:26px;color:var(--card-acc-hex)"></i>
                    <div class="mono" style="font-size:11px;margin-top:8px">${safeTitle}</div>
                </div>
            `;
        }

        return `
            <div class="portal-preview">
                <div class="portal-preview-dots"></div>
                <div class="portal-scanline"></div>
                <div class="portal-preview-inner">${innerHtml}</div>
                <span class="portal-prev-cat">${safeCategory}</span>
                <span class="portal-prev-ver">${safeVersion}</span>
            </div>
        `;
    }

    function buildCardHtml(app) {
        const url = Core.appsRegistry ? Core.appsRegistry.resolveUrl(app.url) : app.url;
        const accHex = app.accentHex || "#FB7185";
        const accRgb = app.accentRgb || "251, 113, 133";

        const tagsHtml = (app.tags || []).map((tag) => {
            if (typeof tag === "object" && tag.query) {
                const deepUrl = url + tag.query;
                return `<a href="${escapeHtml(deepUrl)}" class="portal-tag" title="เปิดโหมด ${escapeHtml(tag.label)} ทันที">${escapeHtml(tag.label)}</a>`;
            }
            const label = typeof tag === "object" ? tag.label : tag;
            return `<span class="portal-tag">${escapeHtml(label)}</span>`;
        }).join("");

        return `
            <article class="portal-card" style="--card-acc-hex:${escapeHtml(accHex)};--card-acc-rgb:${escapeHtml(accRgb)};">
                <div>
                    ${renderPreviewGraphic(app)}
                    <div class="portal-card-body">
                        <div class="portal-card-title-row">
                            <span class="portal-card-icon">
                                <i class="${escapeHtml(app.icon || "fa-solid fa-cube")}"></i>
                            </span>
                            <h2 class="portal-card-title">${escapeHtml(app.title)}</h2>
                        </div>
                        <p class="portal-card-desc">${escapeHtml(app.description)}</p>
                        <div class="portal-tags">${tagsHtml}</div>
                    </div>
                </div>

                <div class="portal-card-foot">
                    <span class="portal-ready-badge" title="Target: ${escapeHtml(url)}">
                        <i class="fa-solid fa-terminal"></i>
                        <span>READY</span>
                    </span>
                    <a href="${escapeHtml(url)}" class="portal-launch-btn">
                        <span>เข้าใช้งานระบบ</span>
                        <i class="fa-solid fa-arrow-right"></i>
                    </a>
                </div>
            </article>
        `;
    }

    function renderPortal() {
        const apps = getApps();
        const grid = document.getElementById("portalGrid");
        const emptyState = document.getElementById("emptyState");
        const searchEl = document.getElementById("searchInput");
        const catBar = document.getElementById("categoryFilterBar");
        const counterEl = document.getElementById("appCounter");

        const searchVal = (searchEl ? searchEl.value : "").trim().toLowerCase();
        const categories = ["ALL", ...new Set(apps.map((a) => (a.category || "UTILITY").toUpperCase()))];
        if (!categories.includes(activeCategory)) activeCategory = "ALL";

        if (catBar) {
            catBar.innerHTML = categories.map((cat) => {
                const isActive = activeCategory === cat;
                const safeCat = escapeHtml(cat);
                const label = cat === "ALL" ? "ทั้งหมด (ALL)" : safeCat;
                return `
                    <button type="button" class="portal-cat-btn ${isActive ? "is-active" : ""}" data-cat="${safeCat}">
                        ${label}
                    </button>
                `;
            }).join("");
        }

        const filtered = apps.filter((app) => {
            const catUpper = (app.category || "UTILITY").toUpperCase();
            const matchCat = activeCategory === "ALL" || catUpper === activeCategory;
            const tagsText = (app.tags || []).map((t) => (typeof t === "object" ? t.label : t)).join(" ").toLowerCase();
            const matchText = !searchVal ||
                (app.title || "").toLowerCase().includes(searchVal) ||
                (app.description || "").toLowerCase().includes(searchVal) ||
                catUpper.toLowerCase().includes(searchVal) ||
                tagsText.includes(searchVal);
            return matchCat && matchText;
        });

        if (counterEl) counterEl.textContent = String(filtered.length);

        if (filtered.length === 0) {
            if (grid) grid.innerHTML = "";
            if (emptyState) emptyState.classList.remove("hidden");
        } else {
            if (emptyState) emptyState.classList.add("hidden");
            if (grid) grid.innerHTML = filtered.map(buildCardHtml).join("");
        }
    }

    function init() {
        const searchEl = document.getElementById("searchInput");
        const catBar = document.getElementById("categoryFilterBar");
        const resetBtn = document.getElementById("btnResetSearch");

        if (searchEl) searchEl.addEventListener("input", renderPortal);
        if (catBar) {
            catBar.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-cat]");
                if (!btn) return;
                activeCategory = btn.getAttribute("data-cat") || "ALL";
                renderPortal();
            });
        }
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                if (searchEl) searchEl.value = "";
                activeCategory = "ALL";
                renderPortal();
            });
        }

        renderPortal();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(window);
