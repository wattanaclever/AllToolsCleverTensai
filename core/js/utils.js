/* ==========================================================================
   CLEVERTENSAI CORE — SHARED UTILITIES
   Common helpers reused across Portal, PDF Studio, and all remade apps.
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = (global.CleverCore = global.CleverCore || {});
    if (Core.utils) return;

    function escapeHtml(str) {
        return String(str == null ? "" : str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatBytes(bytes) {
        const num = Number(bytes) || 0;
        if (num < 1024) return num + " B";
        if (num < 1024 * 1024) return (num / 1024).toFixed(1) + " KB";
        return (num / (1024 * 1024)).toFixed(2) + " MB";
    }

    function debounce(fn, waitMs) {
        let timer = null;
        return function () {
            const ctx = this;
            const args = arguments;
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(ctx, args), waitMs || 150);
        };
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename || "download";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    async function copyText(text) {
        const val = String(text == null ? "" : text);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            try {
                await navigator.clipboard.writeText(val);
                return true;
            } catch (_) {}
        }
        const ta = document.createElement("textarea");
        ta.value = val;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try {
            ok = document.execCommand("copy");
        } catch (_) {}
        ta.remove();
        return ok;
    }

    // Creates a Web Worker from a function or source string via Blob URL (safe on file://)
    function createInlineWorker(fnOrSource) {
        const src = typeof fnOrSource === "function"
            ? "(" + fnOrSource.toString() + ")();"
            : String(fnOrSource || "");
        const blob = new Blob([src], { type: "application/javascript" });
        const url = URL.createObjectURL(blob);
        const worker = new Worker(url);
        const origTerminate = worker.terminate.bind(worker);
        worker.terminate = function () {
            URL.revokeObjectURL(url);
            return origTerminate();
        };
        return worker;
    }

    function showToast(message, type, durationMs) {
        let container = document.getElementById("toastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            container.className = "toast-container";
            container.setAttribute("aria-live", "polite");
            document.body.appendChild(container);
        }

        const kind = type || "info";
        const iconMap = {
            success: "fa-solid fa-circle-check",
            error: "fa-solid fa-circle-exclamation",
            warning: "fa-solid fa-triangle-exclamation",
            info: "fa-solid fa-circle-info"
        };

        const item = document.createElement("div");
        item.className = "toast-item is-" + kind;
        item.innerHTML = `<i class="${iconMap[kind] || iconMap.info}"></i><span>${escapeHtml(message)}</span>`;
        container.appendChild(item);

        setTimeout(() => {
            item.style.opacity = "0";
            item.style.transform = "translateY(8px)";
            item.style.transition = "opacity 0.18s ease, transform 0.18s ease";
            setTimeout(() => item.remove(), 200);
        }, durationMs || 3200);
    }

    function setLoading(active, message) {
        let overlay = document.getElementById("loaderOverlay");
        if (!overlay && active) {
            overlay = document.createElement("div");
            overlay.id = "loaderOverlay";
            overlay.className = "loader-overlay hidden";
            overlay.innerHTML = `
                <div class="loader-card">
                    <div class="spinner"></div>
                    <div id="loaderMessage" style="font-size:13px;font-weight:600">กำลังโหลด...</div>
                </div>
            `;
            document.body.appendChild(overlay);
        }
        if (!overlay) return;
        overlay.classList.toggle("hidden", !active);
        const msgEl = document.getElementById("loaderMessage");
        if (msgEl && message) msgEl.textContent = message;
    }

    Core.utils = {
        escapeHtml,
        formatBytes,
        debounce,
        downloadBlob,
        copyText,
        createInlineWorker,
        showToast,
        setLoading
    };
})(window);
