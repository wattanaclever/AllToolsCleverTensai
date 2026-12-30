/* ==========================================================================
   CLEVERTENSAI CORE — UNIFIED THEME MANAGER (FOUC-Safe)
   Load synchronously in <head> before CSS paints to prevent Light/Dark flash.
   Syncs Light / Dark / Warm-Dark across Portal, PDF Studio, and legacy apps.
   ========================================================================== */
(function (global) {
    "use strict";

    const Core = (global.CleverCore = global.CleverCore || {});
    if (Core.theme) return;

    const STORAGE_KEY = "clevertensai_theme";
    const DARK_TONE_KEY = "clevertensai_dark_tone";
    const LEGACY_KEYS = ["clevertensai_pdf_theme", "clevertensai_mixcolor_theme"];

    const listeners = new Set();

    function readStorage(key) {
        try {
            return global.localStorage.getItem(key);
        } catch (_) {
            return null;
        }
    }

    function writeStorage(key, value) {
        try {
            global.localStorage.setItem(key, value);
        } catch (_) {
            // Ignore restricted storage contexts
        }
    }

    function detectTheme() {
        const saved = readStorage(STORAGE_KEY);
        if (saved === "dark" || saved === "light") return saved;

        for (let i = 0; i < LEGACY_KEYS.length; i++) {
            const legacy = readStorage(LEGACY_KEYS[i]);
            if (legacy === "dark" || legacy === "light") {
                writeStorage(STORAGE_KEY, legacy);
                return legacy;
            }
        }
        return "light";
    }

    function detectDarkTone() {
        const tone = readStorage(DARK_TONE_KEY);
        return tone === "warm" ? "warm" : "charcoal";
    }

    let currentTheme = detectTheme();
    let currentDarkTone = detectDarkTone();

    function applyToDom() {
        const root = document.documentElement;
        if (!root) return;
        const isDark = currentTheme === "dark";
        root.classList.toggle("dark", isDark);
        root.classList.toggle("dark-warm", isDark && currentDarkTone === "warm");
    }

    function notify() {
        const detail = { theme: currentTheme, darkTone: currentDarkTone };
        listeners.forEach((fn) => {
            try { fn(detail); } catch (_) {}
        });
        try {
            global.dispatchEvent(new CustomEvent("clevertensai:themechange", { detail }));
        } catch (_) {}
    }

    function set(nextTheme) {
        const normalized = nextTheme === "dark" ? "dark" : "light";
        currentTheme = normalized;
        writeStorage(STORAGE_KEY, normalized);
        // Keep legacy apps synced during phased migration
        for (let i = 0; i < LEGACY_KEYS.length; i++) {
            writeStorage(LEGACY_KEYS[i], normalized);
        }
        applyToDom();
        notify();
        return currentTheme;
    }

    function toggle() {
        return set(currentTheme === "dark" ? "light" : "dark");
    }

    function setDarkTone(nextTone) {
        currentDarkTone = nextTone === "warm" ? "warm" : "charcoal";
        writeStorage(DARK_TONE_KEY, currentDarkTone);
        applyToDom();
        notify();
        return currentDarkTone;
    }

    function toggleDarkTone() {
        return setDarkTone(currentDarkTone === "warm" ? "charcoal" : "warm");
    }

    function subscribe(fn) {
        if (typeof fn === "function") listeners.add(fn);
        return () => listeners.delete(fn);
    }

    // Apply immediately to avoid FOUC
    applyToDom();

    // Sync across open tabs/windows
    global.addEventListener("storage", (e) => {
        if (e.key === STORAGE_KEY || LEGACY_KEYS.includes(e.key)) {
            const next = e.newValue === "dark" ? "dark" : "light";
            if (next !== currentTheme) {
                currentTheme = next;
                applyToDom();
                notify();
            }
        } else if (e.key === DARK_TONE_KEY) {
            const nextTone = e.newValue === "warm" ? "warm" : "charcoal";
            if (nextTone !== currentDarkTone) {
                currentDarkTone = nextTone;
                applyToDom();
                notify();
            }
        }
    });

    Core.theme = {
        STORAGE_KEY,
        DARK_TONE_KEY,
        get: () => currentTheme,
        isDark: () => currentTheme === "dark",
        set,
        toggle,
        getDarkTone: () => currentDarkTone,
        setDarkTone,
        toggleDarkTone,
        apply: applyToDom,
        subscribe
    };
})(window);
