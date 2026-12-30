// =====================================================================
// 4. SAFE UTILITY HELPERS
// =====================================================================
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function copyToClipboardSafe(text) {
    const val = String(text ?? '');
    try {
        const ta = document.createElement('textarea');
        ta.value = val;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(`คัดลอก "${val}" แล้ว`);
    } catch (_) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(val).then(() => showToast(`คัดลอก "${val}" แล้ว`));
        }
    }
}

function showToast(msg) {
    const toast = document.getElementById('toastNotice');
    const textEl = document.getElementById('toastText');
    if (!toast || !textEl) return;

    textEl.textContent = msg;
    toast.classList.remove('translate-y-20', 'opacity-0');

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.add('translate-y-20', 'opacity-0');
    }, 3200);
}

// =====================================================================
// 5. 12-SYSTEM COLOR CONVERSION MATHEMATICS
// =====================================================================
function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
}

function normalizeHex(raw) {
    if (!raw) return null;
    let s = String(raw).trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(s)) {
        s = s.split('').map(ch => ch + ch).join('');
    }
    return /^[0-9a-fA-F]{6}$/.test(s) ? '#' + s.toUpperCase() : null;
}

function hexToRgb(hex) {
    const clean = (normalizeHex(hex) || '#000000').slice(1);
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16)
    };
}

function rgbToHex(r, g, b) {
    const toHex = n => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToCmyk(r, g, b) {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const k = 1 - Math.max(rn, gn, bn);
    if (k >= 0.9999) return {c: 0, m: 0, y: 0, k: 100};
    return {
        c: Math.round(((1 - rn - k) / (1 - k)) * 100),
        m: Math.round(((1 - gn - k) / (1 - k)) * 100),
        y: Math.round(((1 - bn - k) / (1 - k)) * 100),
        k: Math.round(k * 100)
    };
}

function cmykToRgb(c, m, y, k) {
    const cn = clamp(c, 0, 100) / 100;
    const mn = clamp(m, 0, 100) / 100;
    const yn = clamp(y, 0, 100) / 100;
    const kn = clamp(k, 0, 100) / 100;
    return {
        r: Math.round(255 * (1 - cn) * (1 - kn)),
        g: Math.round(255 * (1 - mn) * (1 - kn)),
        b: Math.round(255 * (1 - yn) * (1 - kn))
    };
}

function rgbToHsl(r, g, b) {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    let h = 0, s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h /= 6;
    }
    return {h: Math.round(h * 360) % 360, s: Math.round(s * 100), l: Math.round(l * 100)};
}

function hslToRgb(h, s, l) {
    const hn = (((h % 360) + 360) % 360) / 360;
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;
    if (sn === 0) {
        const v = Math.round(ln * 255);
        return {r: v, g: v, b: v};
    }
    const hue2rgb = (p, q, t) => {
        let tn = t;
        if (tn < 0) tn += 1;
        if (tn > 1) tn -= 1;
        if (tn < 1 / 6) return p + (q - p) * 6 * tn;
        if (tn < 1 / 2) return q;
        if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
        return p;
    };
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    return {
        r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
        g: Math.round(hue2rgb(p, q, hn) * 255),
        b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255)
    };
}

function rgbToHsv(r, g, b) {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    const s = max === 0 ? 0 : d / max;
    const v = max;
    if (max !== min) {
        if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h /= 6;
    }
    return {h: Math.round(h * 360) % 360, s: Math.round(s * 100), v: Math.round(v * 100)};
}

function hsvToRgb(h, s, v) {
    const hn = (((h % 360) + 360) % 360) / 60;
    const sn = clamp(s, 0, 100) / 100;
    const vn = clamp(v, 0, 100) / 100;
    const i = Math.floor(hn);
    const f = hn - i;
    const p = vn * (1 - sn);
    const q = vn * (1 - f * sn);
    const t = vn * (1 - (1 - f) * sn);
    let r = 0, g = 0, b = 0;
    const mod = i % 6;
    if (mod === 0) {r = vn; g = t; b = p;}
    else if (mod === 1) {r = q; g = vn; b = p;}
    else if (mod === 2) {r = p; g = vn; b = t;}
    else if (mod === 3) {r = p; g = q; b = vn;}
    else if (mod === 4) {r = t; g = p; b = vn;}
    else {r = vn; g = p; b = q;}
    return {r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255)};
}

function srgbToLinear(c) {
    const v = clamp(c, 0, 255) / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(v) {
    const c = clamp(v, 0, 1);
    const out = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(clamp(out, 0, 1) * 255);
}

function rgbToXyz(r, g, b) {
    const rl = srgbToLinear(r);
    const gl = srgbToLinear(g);
    const bl = srgbToLinear(b);
    return {
        x: Number(((rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) * 100).toFixed(2)),
        y: Number(((rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) * 100).toFixed(2)),
        z: Number(((rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) * 100).toFixed(2))
    };
}

function xyzToRgb(x, y, z) {
    const xn = x / 100;
    const yn = y / 100;
    const zn = z / 100;
    const rl = xn * 3.2404542 - yn * 1.5371385 - zn * 0.4985314;
    const gl = -xn * 0.9692660 + yn * 1.8760108 + zn * 0.0415560;
    const bl = xn * 0.0556434 - yn * 0.2040259 + zn * 1.0572252;
    return {r: linearToSrgb(rl), g: linearToSrgb(gl), b: linearToSrgb(bl)};
}

function rgbToLab(r, g, b) {
    const xyz = rgbToXyz(r, g, b);
    const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const fx = f(xyz.x / 95.047);
    const fy = f(xyz.y / 100.0);
    const fz = f(xyz.z / 108.883);
    return {
        l: Number((116 * fy - 16).toFixed(1)),
        a: Number((500 * (fx - fy)).toFixed(1)),
        b: Number((200 * (fy - fz)).toFixed(1))
    };
}

function labToRgb(l, a, b) {
    const fy = (l + 16) / 116;
    const fx = a / 500 + fy;
    const fz = fy - b / 200;
    const inv = t => (Math.pow(t, 3) > 0.008856 ? Math.pow(t, 3) : (t - 16 / 116) / 7.787);
    return xyzToRgb(95.047 * inv(fx), 100.0 * inv(fy), 108.883 * inv(fz));
}

function rgbToLch(r, g, b) {
    const lab = rgbToLab(r, g, b);
    const c = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
    let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
    if (h < 0) h += 360;
    return {l: lab.l, c: Number(c.toFixed(1)), h: Number(h.toFixed(1))};
}

function lchToRgb(l, c, h) {
    const rad = (h * Math.PI) / 180;
    return labToRgb(l, c * Math.cos(rad), c * Math.sin(rad));
}

function rgbToOklab(r, g, b) {
    const rl = srgbToLinear(r);
    const gl = srgbToLinear(g);
    const bl = srgbToLinear(b);
    const l = 0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl;
    const m = 0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl;
    const s = 0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl;
    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);
    return {
        L: Number((0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_).toFixed(3)),
        a: Number((1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_).toFixed(3)),
        b: Number((0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_).toFixed(3))
    };
}

function oklabToRgb(L, a, b) {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    const rl = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const gl = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
    return {r: linearToSrgb(rl), g: linearToSrgb(gl), b: linearToSrgb(bl)};
}

function rgbToOklch(r, g, b) {
    const ok = rgbToOklab(r, g, b);
    const c = Math.sqrt(ok.a * ok.a + ok.b * ok.b);
    let h = (Math.atan2(ok.b, ok.a) * 180) / Math.PI;
    if (h < 0) h += 360;
    return {L: ok.L, c: Number(c.toFixed(3)), h: Number(h.toFixed(1))};
}

function oklchToRgb(L, c, h) {
    const rad = (h * Math.PI) / 180;
    return oklabToRgb(L, c * Math.cos(rad), c * Math.sin(rad));
}

function rgbToRyb(r, g, b) {
    let rn = r / 255;
    let gn = g / 255;
    let bn = b / 255;
    const w = Math.min(rn, gn, bn);
    rn -= w;
    gn -= w;
    bn -= w;

    const maxG = Math.max(rn, gn, bn);
    const y = Math.min(rn, gn);
    rn -= y;
    gn -= y;

    if (bn > 0 && gn > 0) {
        bn /= 2;
        gn /= 2;
    }
    const outY = y + gn;
    const outB = bn + gn;

    const maxY = Math.max(rn, outY, outB);
    if (maxY > 0) {
        const n = maxG / maxY;
        rn *= n;
        return {r: rn + w, y: outY * n + w, b: outB * n + w};
    }
    return {r: rn + w, y: outY + w, b: outB + w};
}

function rybToRgb(r, y, b) {
    let rn = r;
    let yn = y;
    let bn = b;
    const w = Math.min(rn, yn, bn);
    rn -= w;
    yn -= w;
    bn -= w;

    const maxY = Math.max(rn, yn, bn);
    let g = Math.min(yn, bn);
    yn -= g;
    bn -= g;

    if (bn > 0 && g > 0) {
        bn *= 2;
        g *= 2;
    }
    const outR = rn + yn;
    const outG = g + yn;

    const maxG = Math.max(outR, outG, bn);
    if (maxG > 0) {
        const n = maxY / maxG;
        return {r: (outR * n + w) * 255, g: (outG * n + w) * 255, b: (bn * n + w) * 255};
    }
    return {r: (outR + w) * 255, g: (outG + w) * 255, b: (bn + w) * 255};
}

function findNearestRalCode(hex) {
    const norm = normalizeHex(hex) || '#000000';
    const exact = NAMED_COLORS_REF.find(c => c.hex === norm && c.ral);
    if (exact) return exact.ral;
    const rgb = hexToRgb(norm);
    let best = RAL_LOOKUP[0];
    let bestDist = Infinity;
    for (const item of RAL_LOOKUP) {
        const p = hexToRgb(item.hex);
        const d = Math.hypot(rgb.r - p.r, rgb.g - p.g, rgb.b - p.b);
        if (d < bestDist) {
            bestDist = d;
            best = item;
        }
    }
    return best.code;
}

function findNearestPantoneCode(hex) {
    const norm = normalizeHex(hex) || '#000000';
    const exact = NAMED_COLORS_REF.find(c => c.hex === norm && c.pantone);
    if (exact) return exact.pantone;
    const rgb = hexToRgb(norm);
    let best = PANTONE_LOOKUP[0];
    let bestDist = Infinity;
    for (const item of PANTONE_LOOKUP) {
        const p = hexToRgb(item.hex);
        const d = Math.hypot(rgb.r - p.r, rgb.g - p.g, rgb.b - p.b);
        if (d < bestDist) {
            bestDist = d;
            best = item;
        }
    }
    return best.code;
}

function formatNumDec(val, maxBase = 100, decimals = 2) {
    return Number((val / maxBase).toFixed(decimals));
}

function getAll12ColorCodes(hex, scaleMode = 'percent') {
    const norm = normalizeHex(hex) || '#000000';
    const {r, g, b} = hexToRgb(norm);
    const cmyk = rgbToCmyk(r, g, b);
    const hsl = rgbToHsl(r, g, b);
    const hsv = rgbToHsv(r, g, b);
    const lab = rgbToLab(r, g, b);
    const lch = rgbToLch(r, g, b);
    const oklch = rgbToOklch(r, g, b);
    const xyz = rgbToXyz(r, g, b);
    const ryb = rgbToRyb(r, g, b);
    const ralCode = findNearestRalCode(norm);
    const pmsCode = findNearestPantoneCode(norm);

    if (scaleMode === 'decimal') {
        return {
            CMYK: `cmyk(${formatNumDec(cmyk.c, 100)}, ${formatNumDec(cmyk.m, 100)}, ${formatNumDec(cmyk.y, 100)}, ${formatNumDec(cmyk.k, 100)})`,
            RGB: `rgb(${formatNumDec(r, 255)}, ${formatNumDec(g, 255)}, ${formatNumDec(b, 255)})`,
            HEX: norm,
            HSL: `hsl(${hsl.h}, ${formatNumDec(hsl.s, 100)}, ${formatNumDec(hsl.l, 100)})`,
            HSV: `hsv(${hsv.h}, ${formatNumDec(hsv.s, 100)}, ${formatNumDec(hsv.v, 100)})`,
            LAB: `lab(${formatNumDec(lab.l, 100)} ${lab.a} ${lab.b})`,
            LCH: `lch(${formatNumDec(lch.l, 100)} ${lch.c} ${lch.h})`,
            OKLCH: `oklch(${oklch.L} ${oklch.c} ${oklch.h})`,
            XYZ: `xyz(${formatNumDec(xyz.x, 100)} ${formatNumDec(xyz.y, 100)} ${formatNumDec(xyz.z, 100)})`,
            RYB: `ryb(${Number(ryb.r.toFixed(2))}, ${Number(ryb.y.toFixed(2))}, ${Number(ryb.b.toFixed(2))})`,
            RAL: ralCode,
            PANTONE: pmsCode
        };
    }

    return {
        CMYK: `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`,
        RGB: `rgb(${r}, ${g}, ${b})`,
        HEX: norm,
        HSL: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
        HSV: `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`,
        LAB: `lab(${lab.l}% ${lab.a} ${lab.b})`,
        LCH: `lch(${lch.l}% ${lch.c} ${lch.h})`,
        OKLCH: `oklch(${Math.round(oklch.L * 100)}% ${oklch.c} ${oklch.h})`,
        XYZ: `xyz(${xyz.x}, ${xyz.y}, ${xyz.z})`,
        RYB: `ryb(${Math.round(ryb.r * 100)}%, ${Math.round(ryb.y * 100)}%, ${Math.round(ryb.b * 100)}%)`,
        RAL: ralCode,
        PANTONE: pmsCode
    };
}

function formatHexInSelectedSystem(hex, format = state.activeFormat, scaleMode = 'percent') {
    const all = getAll12ColorCodes(hex, scaleMode);
    return all[format] || all.CMYK;
}

function hexToDraftChannels(hex, format = state.activeFormat, scaleMode = 'percent') {
    const norm = normalizeHex(hex) || '#000000';
    const {r, g, b} = hexToRgb(norm);
    const isDec = scaleMode === 'decimal';

    if (format === 'CMYK') {
        const c = rgbToCmyk(r, g, b);
        return isDec
            ? {c: formatNumDec(c.c, 100), m: formatNumDec(c.m, 100), y: formatNumDec(c.y, 100), k: formatNumDec(c.k, 100)}
            : {c: c.c, m: c.m, y: c.y, k: c.k};
    }
    if (format === 'RGB') {
        return isDec
            ? {r: formatNumDec(r, 255), g: formatNumDec(g, 255), b: formatNumDec(b, 255)}
            : {r, g, b};
    }
    if (format === 'HEX') return {hex: norm.slice(1)};
    if (format === 'HSL') {
        const h = rgbToHsl(r, g, b);
        return isDec
            ? {h: h.h, s: formatNumDec(h.s, 100), l: formatNumDec(h.l, 100)}
            : {h: h.h, s: h.s, l: h.l};
    }
    if (format === 'HSV') {
        const hv = rgbToHsv(r, g, b);
        return isDec
            ? {h: hv.h, s: formatNumDec(hv.s, 100), v: formatNumDec(hv.v, 100)}
            : {h: hv.h, s: hv.s, v: hv.v};
    }
    if (format === 'LAB') {
        const l = rgbToLab(r, g, b);
        return isDec
            ? {l: formatNumDec(l.l, 100), a: l.a, b: l.b}
            : {l: l.l, a: l.a, b: l.b};
    }
    if (format === 'LCH') {
        const lc = rgbToLch(r, g, b);
        return isDec
            ? {l: formatNumDec(lc.l, 100), c: lc.c, h: lc.h}
            : {l: lc.l, c: lc.c, h: lc.h};
    }
    if (format === 'OKLCH') {
        const oc = rgbToOklch(r, g, b);
        return isDec
            ? {L: oc.L, c: oc.c, h: oc.h}
            : {L: Math.round(oc.L * 100), c: oc.c, h: oc.h};
    }
    if (format === 'XYZ') {
        const x = rgbToXyz(r, g, b);
        return isDec
            ? {x: formatNumDec(x.x, 100), y: formatNumDec(x.y, 100), z: formatNumDec(x.z, 100)}
            : {x: x.x, y: x.y, z: x.z};
    }
    if (format === 'RYB') {
        const ryb = rgbToRyb(r, g, b);
        return isDec
            ? {r: Number(ryb.r.toFixed(2)), y: Number(ryb.y.toFixed(2)), b: Number(ryb.b.toFixed(2))}
            : {r: Math.round(ryb.r * 100), y: Math.round(ryb.y * 100), b: Math.round(ryb.b * 100)};
    }
    if (format === 'RAL') {
        return {ral: findNearestRalCode(norm).replace(/^RAL\s*/i, '')};
    }
    if (format === 'PANTONE') {
        return {pms: findNearestPantoneCode(norm).replace(/^PMS\s*/i, '')};
    }
    return {};
}

function translateDraftChannels(draft, oldFormat, newFormat, oldScale, newScale) {
    if (!draft || typeof draft !== 'object') return {};
    const hasAnyVal = Object.values(draft).some(v => String(v ?? '').trim() !== '');
    if (!hasAnyVal) return {};

    const parsed = parseSplitChannelsToHex(oldFormat, draft, oldScale);
    if (parsed.hex) {
        return hexToDraftChannels(parsed.hex, newFormat, newScale);
    }
    return {};
}

// =====================================================================
// 6. SPLIT-CHANNEL PARSER
// =====================================================================
function formatRawInputString(format, scaleMode, rawVals) {
    const isDec = scaleMode === 'decimal';
    if (format === 'CMYK') {
        return isDec
            ? `cmyk(${rawVals.c}, ${rawVals.m}, ${rawVals.y}, ${rawVals.k})`
            : `cmyk(${rawVals.c}%, ${rawVals.m}%, ${rawVals.y}%, ${rawVals.k}%)`;
    }
    if (format === 'RGB') return `rgb(${rawVals.r}, ${rawVals.g}, ${rawVals.b})`;
    if (format === 'HEX') return normalizeHex(rawVals.hex) || `#${String(rawVals.hex || '').toUpperCase()}`;
    if (format === 'HSL') {
        return isDec
            ? `hsl(${rawVals.h}, ${rawVals.s}, ${rawVals.l})`
            : `hsl(${rawVals.h}, ${rawVals.s}%, ${rawVals.l}%)`;
    }
    if (format === 'HSV') {
        return isDec
            ? `hsv(${rawVals.h}, ${rawVals.s}, ${rawVals.v})`
            : `hsv(${rawVals.h}, ${rawVals.s}%, ${rawVals.v}%)`;
    }
    if (format === 'LAB') {
        return isDec
            ? `lab(${rawVals.l} ${rawVals.a} ${rawVals.b})`
            : `lab(${rawVals.l}% ${rawVals.a} ${rawVals.b})`;
    }
    if (format === 'LCH') {
        return isDec
            ? `lch(${rawVals.l} ${rawVals.c} ${rawVals.h})`
            : `lch(${rawVals.l}% ${rawVals.c} ${rawVals.h})`;
    }
    if (format === 'OKLCH') {
        return isDec
            ? `oklch(${rawVals.L} ${rawVals.c} ${rawVals.h})`
            : `oklch(${rawVals.L}% ${rawVals.c} ${rawVals.h})`;
    }
    if (format === 'XYZ') return `xyz(${rawVals.x}, ${rawVals.y}, ${rawVals.z})`;
    if (format === 'RYB') {
        return isDec
            ? `ryb(${rawVals.r}, ${rawVals.y}, ${rawVals.b})`
            : `ryb(${rawVals.r}%, ${rawVals.y}%, ${rawVals.b}%)`;
    }
    if (format === 'RAL') return `RAL ${String(rawVals.ral || '').replace(/^RAL\s*/i, '').trim().toUpperCase()}`;
    if (format === 'PANTONE') return `PMS ${String(rawVals.pms || '').replace(/^PMS\s*/i, '').trim().toUpperCase()}`;
    return '';
}

function parseSplitChannelsToHex(format, draft, scaleMode = 'percent') {
    const meta = COLOR_FORMAT_META[format];
    if (!meta) return {hex: null, error: 'ไม่พบระบบสีที่เลือก', rawInputText: ''};

    const isDec = scaleMode === 'decimal';
    const rawVals = {};
    const normVals = {};

    for (const ch of meta.channels) {
        const rawStr = String(draft[ch.key] ?? '').trim();
        const label = isDec ? ch.labelDec : ch.labelPct;

        if (rawStr === '') {
            return {hex: null, error: `กรุณากรอกค่าในช่อง ${label}`, rawInputText: ''};
        }

        if (ch.type === 'number') {
            const num = Number(rawStr);
            const maxAllowed = isDec ? ch.maxDec : ch.maxPct;
            if (!Number.isFinite(num)) {
                return {hex: null, error: `ช่อง ${label} ต้องเป็นตัวเลข`, rawInputText: ''};
            }
            if (ch.min !== undefined && num < ch.min) {
                return {hex: null, error: `ค่าในช่อง ${label} ต้องไม่ต่ำกว่า ${ch.min}`, rawInputText: ''};
            }
            if (maxAllowed !== undefined && num > maxAllowed) {
                return {
                    hex: null,
                    error: `โหมด${isDec ? 'ทศนิยม' : 'เปอร์เซ็นต์'} ช่อง ${label} ต้องอยู่ระหว่าง ${ch.min} ถึง ${maxAllowed}`,
                    rawInputText: ''
                };
            }
            rawVals[ch.key] = num;

            if (ch.isFractional) {
                if (format === 'RGB') {
                    normVals[ch.key] = isDec ? Math.round(num * 255) : Math.round(num);
                } else if (format === 'OKLCH') {
                    normVals[ch.key] = isDec ? num : num / 100;
                } else {
                    normVals[ch.key] = isDec ? num * 100 : num;
                }
            } else {
                normVals[ch.key] = num;
            }
        } else {
            rawVals[ch.key] = rawStr;
            normVals[ch.key] = rawStr;
        }
    }

    let parsedHex = null;
    if (format === 'CMYK') {
        const rgb = cmykToRgb(normVals.c, normVals.m, normVals.y, normVals.k);
        parsedHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    } else if (format === 'RGB') {
        parsedHex = rgbToHex(normVals.r, normVals.g, normVals.b);
    } else if (format === 'HEX') {
        const norm = normalizeHex(normVals.hex);
        if (!norm) {
            return {hex: null, error: 'รหัส HEX ไม่ถูกต้อง (เช่น E11D48)', rawInputText: ''};
        }
        parsedHex = norm;
    } else if (format === 'HSL') {
        const rgb = hslToRgb(normVals.h, normVals.s, normVals.l);
        parsedHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    } else if (format === 'HSV') {
        const rgb = hsvToRgb(normVals.h, normVals.s, normVals.v);
        parsedHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    } else if (format === 'LAB') {
        const rgb = labToRgb(normVals.l, normVals.a, normVals.b);
        parsedHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    } else if (format === 'LCH') {
        const rgb = lchToRgb(normVals.l, normVals.c, normVals.h);
        parsedHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    } else if (format === 'OKLCH') {
        const rgb = oklchToRgb(normVals.L, normVals.c, normVals.h);
        parsedHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    } else if (format === 'XYZ') {
        const rgb = xyzToRgb(normVals.x, normVals.y, normVals.z);
        parsedHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    } else if (format === 'RYB') {
        const rgb = rybToRgb(normVals.r / 100, normVals.y / 100, normVals.b / 100);
        parsedHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    } else if (format === 'RAL') {
        const clean = String(normVals.ral).replace(/^RAL\s*/i, '').trim().toUpperCase();
        const found = RAL_LOOKUP.find(r => r.code.replace(/^RAL\s*/i, '') === clean);
        if (!found) {
            return {hex: null, error: 'ไม่พบรหัส RAL นี้ในฐานข้อมูล (ลอง 3020, 5002, 1023, 9005)', rawInputText: ''};
        }
        parsedHex = found.hex;
    } else if (format === 'PANTONE') {
        const clean = String(normVals.pms).replace(/^PMS\s*/i, '').trim().toUpperCase();
        const found = PANTONE_LOOKUP.find(p => p.code.replace(/^PMS\s*/i, '').toUpperCase() === clean || p.code.replace(/^PMS\s*|\s*C$/gi, '').toUpperCase() === clean);
        if (!found) {
            return {hex: null, error: 'ไม่พบรหัส PANTONE นี้ (ลอง 185 C, 285 C, 109 C, 199 C)', rawInputText: ''};
        }
        parsedHex = found.hex;
    }

    if (!parsedHex) {
        return {hex: null, error: 'รูปแบบโค้ดสีไม่ถูกต้อง', rawInputText: ''};
    }

    return {
        hex: parsedHex,
        rawCmyk: format === 'CMYK'
            ? {c: normVals.c, m: normVals.m, y: normVals.y, k: normVals.k}
            : null,
        error: '',
        rawInputText: formatRawInputString(format, scaleMode, rawVals)
    };
}

// =====================================================================
// 7. MIXING ALGORITHMS & PERCEPTUAL CIEDE2000 MATCHING
// =====================================================================
function getRelativeLuminance(rgb) {
    return 0.2126 * srgbToLinear(rgb.r) + 0.7152 * srgbToLinear(rgb.g) + 0.0722 * srgbToLinear(rgb.b);
}

function rgbToCmykFloat(r, g, b) {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const k = 1 - Math.max(rn, gn, bn);
    if (k >= 0.999999) return {c: 0, m: 0, y: 0, k: 100};
    return {
        c: ((1 - rn - k) / (1 - k)) * 100,
        m: ((1 - gn - k) / (1 - k)) * 100,
        y: ((1 - bn - k) / (1 - k)) * 100,
        k: k * 100
    };
}

function reflectanceToKS(R) {
    const rClamped = clamp(R, 0.005, 0.999);
    return ((1 - rClamped) * (1 - rClamped)) / (2 * rClamped);
}

function ksToReflectance(ks) {
    const val = Math.max(0, ks);
    return clamp(1 + val - Math.sqrt(val * val + 2 * val), 0, 1);
}

function deltaE2000(lab1, lab2) {
    const L1 = lab1.l, a1 = lab1.a, b1 = lab1.b;
    const L2 = lab2.l, a2 = lab2.a, b2 = lab2.b;
    const rad = Math.PI / 180;
    const deg = 180 / Math.PI;

    const C1 = Math.sqrt(a1 * a1 + b1 * b1);
    const C2 = Math.sqrt(a2 * a2 + b2 * b2);
    const Cbar = (C1 + C2) / 2;
    const Cbar7 = Math.pow(Cbar, 7);
    const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));

    const a1p = (1 + G) * a1;
    const a2p = (1 + G) * a2;
    const C1p = Math.sqrt(a1p * a1p + b1 * b1);
    const C2p = Math.sqrt(a2p * a2p + b2 * b2);

    let h1p = (Math.atan2(b1, a1p) * deg) % 360;
    if (h1p < 0) h1p += 360;
    if (C1p === 0) h1p = 0;

    let h2p = (Math.atan2(b2, a2p) * deg) % 360;
    if (h2p < 0) h2p += 360;
    if (C2p === 0) h2p = 0;

    const dLp = L2 - L1;
    const dCp = C2p - C1p;

    let dhp = 0;
    if (C1p * C2p !== 0) {
        if (Math.abs(h2p - h1p) <= 180) dhp = h2p - h1p;
        else if (h2p - h1p > 180) dhp = h2p - h1p - 360;
        else dhp = h2p - h1p + 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);

    const Lbarp = (L1 + L2) / 2;
    const Cbarp = (C1p + C2p) / 2;

    let hbarp = h1p + h2p;
    if (C1p * C2p !== 0) {
        if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
        else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
        else hbarp = (h1p + h2p - 360) / 2;
    }

    const T = 1
        - 0.17 * Math.cos((hbarp - 30) * rad)
        + 0.24 * Math.cos((2 * hbarp) * rad)
        + 0.32 * Math.cos((3 * hbarp + 6) * rad)
        - 0.20 * Math.cos((4 * hbarp - 63) * rad);

    const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
    const Cbarp7 = Math.pow(Cbarp, 7);
    const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
    const LbarpMinus50Sq = Math.pow(Lbarp - 50, 2);
    const SL = 1 + (0.015 * LbarpMinus50Sq) / Math.sqrt(20 + LbarpMinus50Sq);
    const SC = 1 + 0.045 * Cbarp;
    const SH = 1 + 0.015 * Cbarp * T;
    const RT = -Math.sin(2 * dTheta * rad) * RC;

    const termL = dLp / SL;
    const termC = dCp / SC;
    const termH = dHp / SH;

    return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH);
}

function mixWeightedHexes(items, model = state.mixingModel) {
    if (!items || items.length === 0) return null;
    const positive = items.filter(s => Number(s.amount) > 0);
    const active = positive.length > 0 ? positive : items;

    if (active.length === 1) {
        return normalizeHex(active[0].hex);
    }

    const totalAmt = active.reduce((sum, s) => sum + (Number(s.amount) || 1), 0);
    if (totalAmt <= 1e-9) return normalizeHex(active[0].hex);

    if (model === 'cmyk') {
        let c = 0, m = 0, y = 0, k = 0;
        active.forEach(s => {
            const w = (Number(s.amount) || 1) / totalAmt;
            const cmyk = s.rawCmyk || (() => {
                const rgb = hexToRgb(s.hex);
                return rgbToCmykFloat(rgb.r, rgb.g, rgb.b);
            })();
            c += cmyk.c * w;
            m += cmyk.m * w;
            y += cmyk.y * w;
            k += cmyk.k * w;
        });
        const outRgb = cmykToRgb(c, m, y, k);
        return rgbToHex(outRgb.r, outRgb.g, outRgb.b);
    }

    if (model === 'km') {
        let ksR = 0, ksG = 0, ksB = 0;
        active.forEach(s => {
            const w = (Number(s.amount) || 1) / totalAmt;
            const rgb = hexToRgb(s.hex);
            ksR += reflectanceToKS(srgbToLinear(rgb.r)) * w;
            ksG += reflectanceToKS(srgbToLinear(rgb.g)) * w;
            ksB += reflectanceToKS(srgbToLinear(rgb.b)) * w;
        });
        return rgbToHex(
            linearToSrgb(ksToReflectance(ksR)),
            linearToSrgb(ksToReflectance(ksG)),
            linearToSrgb(ksToReflectance(ksB))
        );
    }

    if (model === 'rgb') {
        let r = 0, g = 0, b = 0;
        active.forEach(s => {
            const w = (Number(s.amount) || 1) / totalAmt;
            const rgb = hexToRgb(s.hex);
            r += rgb.r * w;
            g += rgb.g * w;
            b += rgb.b * w;
        });
        return rgbToHex(r, g, b);
    }

    let r = 0, y = 0, b = 0;
    active.forEach(s => {
        const w = (Number(s.amount) || 1) / totalAmt;
        const rgb = hexToRgb(s.hex);
        const ryb = rgbToRyb(rgb.r, rgb.g, rgb.b);
        r += ryb.r * w;
        y += ryb.y * w;
        b += ryb.b * w;
    });
    const outRgb = rybToRgb(r, y, b);
    return rgbToHex(outRgb.r, outRgb.g, outRgb.b);
}

function calculateMixedHex(filledSlots) {
    return mixWeightedHexes(filledSlots, state.mixingModel);
}

function calculateMixedRawCmyk(filledSlots) {
    if (!filledSlots || filledSlots.length === 0) return null;
    const positive = filledSlots.filter(s => Number(s.amount) > 0);
    const active = positive.length > 0 ? positive : filledSlots;
    const totalAmt = active.reduce((sum, s) => sum + (Number(s.amount) || 1), 0);
    if (totalAmt <= 1e-9) return null;

    let c = 0, m = 0, y = 0, k = 0;
    active.forEach(s => {
        const w = (Number(s.amount) || 1) / totalAmt;
        const cmyk = s.rawCmyk || (() => {
            const rgb = hexToRgb(s.hex);
            return rgbToCmykFloat(rgb.r, rgb.g, rgb.b);
        })();
        c += cmyk.c * w;
        m += cmyk.m * w;
        y += cmyk.y * w;
        k += cmyk.k * w;
    });
    return {c, m, y, k};
}

function getMixedResultDisplayCode(scaleMode = 'percent') {
    if (state.activeFormat === 'CMYK' && state.mixingModel === 'cmyk' && state.resultRawCmyk) {
        const {c, m, y, k} = state.resultRawCmyk;
        if (scaleMode === 'decimal') {
            return `cmyk(${formatNumDec(c, 100)}, ${formatNumDec(m, 100)}, ${formatNumDec(y, 100)}, ${formatNumDec(k, 100)})`;
        }
        return `cmyk(${Math.round(c)}%, ${Math.round(m)}%, ${Math.round(y)}%, ${Math.round(k)}%)`;
    }
    return formatHexInSelectedSystem(state.resultHex, state.activeFormat, scaleMode);
}

function setMixingModel(newModel) {
    if (!MIXING_MODEL_META[newModel] || state.mixingModel === newModel) return;
    state.mixingModel = newModel;
    renderMixingModelSwitchers();
    renderResultPanel();

    if (state.activeWorkspaceTab === 'solver') {
        const hasTarget = Boolean(state.solver.targetHex);
        const hasPrimaries = state.solver.primarySlots.some(s => Boolean(s.hex));
        if (hasTarget && hasPrimaries && state.solver.candidates.length > 0) {
            calculateSolverFormulas(false);
        } else {
            updateSidebarSolverPreview();
        }
    }
    showToast(`เปลี่ยนโหมดผสมสีเป็น ${MIXING_MODEL_META[newModel].shortLabel} แล้ว`);
}

function renderMixingModelSwitchers() {
    const activeId = state.mixingModel || 'cmyk';
    const activeMeta = MIXING_MODEL_META[activeId] || MIXING_MODEL_META.cmyk;
    const modelKeys = ['cmyk', 'km', 'ryb', 'rgb'];

    const tab1Badge = document.getElementById('tab1ActiveModelBadge');
    const tab1Desc = document.getElementById('tab1ActiveModelDesc');
    const tab1Mount = document.getElementById('tab1MixingModelSwitcher');
    if (tab1Badge) tab1Badge.textContent = activeMeta.shortLabel;
    if (tab1Desc) tab1Desc.textContent = activeMeta.desc;
    const tab1NoticeText = document.getElementById('tab1ActiveModelNoticeText');
    if (tab1NoticeText) tab1NoticeText.textContent = activeMeta.notice || '';
    if (tab1Mount) {
        tab1Mount.innerHTML = modelKeys.map(k => {
            const m = MIXING_MODEL_META[k];
            const isAct = k === activeId;
            return `
                <button type="button" onclick="setMixingModel('${k}')"
                    class="py-1.5 px-2 rounded-xl font-mono text-[10px] font-extrabold transition cursor-pointer truncate ${isAct
                    ? 'bg-[#E11D48] text-white shadow-2xs'
                    : 'studio-panel hover:border-[#E11D48] border border-[var(--border-color)]'
                }"
                    title="${escapeHtml(m.fullLabel)}">
                    ${escapeHtml(m.shortLabel)}
                </button>
            `;
        }).join('');
    }

    const tab2Mount = document.getElementById('tab2MixingModelSwitcher');
    if (tab2Mount) {
        tab2Mount.innerHTML = modelKeys.map(k => {
            const m = MIXING_MODEL_META[k];
            const isAct = k === activeId;
            return `
                <button type="button" onclick="setMixingModel('${k}')"
                    class="px-2.5 py-1 rounded-lg font-mono text-[10px] font-extrabold transition cursor-pointer ${isAct
                    ? 'bg-[#E11D48] text-white'
                    : 'studio-muted hover:text-[var(--text-primary)]'
                }"
                    title="${escapeHtml(m.fullLabel)}">
                    ${escapeHtml(m.shortLabel)}
                </button>
            `;
        }).join('');
    }

    const sidebarLabel = document.getElementById('sidebarActiveModelLabel');
    const sidebarMount = document.getElementById('sidebarMixingModelSwitcher');
    if (sidebarLabel) sidebarLabel.textContent = activeMeta.shortLabel;
    if (sidebarMount) {
        sidebarMount.innerHTML = modelKeys.map(k => {
            const m = MIXING_MODEL_META[k];
            const isAct = k === activeId;
            const compact = k === 'cmyk' ? 'CMYK Direct' : k === 'km' ? 'Kubelka-Munk' : k === 'ryb' ? 'RYB Pigment' : 'RGB Light';
            return `
                <button type="button" onclick="setMixingModel('${k}')"
                    class="py-1.5 px-2 rounded-xl font-mono text-[10px] font-extrabold transition cursor-pointer truncate ${isAct
                    ? 'bg-[#E11D48] text-white shadow-2xs'
                    : 'studio-subtle hover:border-[#E11D48] border'
                }"
                    title="${escapeHtml(m.fullLabel)}">
                    ${compact}
                </button>
            `;
        }).join('');
    }
}

function describeColorTone(hsl) {
    if (hsl.l >= 93) return 'ขาวสว่าง (Pure White / Light)';
    if (hsl.l <= 10) return 'ดำเข้มลึก (Deep Obsidian Black)';
    if (hsl.s <= 12) {
        if (hsl.l > 75) return 'เทาอ่อน (Light Mist Grey)';
        if (hsl.l < 35) return 'เทาชาร์โคล (Charcoal Slate Grey)';
        return 'เทากลาง (Neutral Slate Grey)';
    }

    const h = hsl.h, s = hsl.s, l = hsl.l;
    const isMuted = s < 42, isDark = l < 36, isLight = l > 68;

    if (h < 15 || h >= 340) {
        if (isDark) return 'แดงเบอร์กันดี / แดงเลือดหมู (Deep Burgundy)';
        if (isLight) return 'ชมพูคอรัล / ชมพูกุหลาบ (Rose Coral)';
        if (isMuted) return 'แดงอิฐตุ่น / ชมพูกะปิ (Muted Terracotta Rose)';
        return 'แดงคริมสัน (Crimson Red)';
    }
    if (h >= 15 && h < 42) {
        if (isDark) return 'น้ำตาลเอสเพรสโซ / น้ำตาลเข้ม (Dark Cocoa Brown)';
        if (isMuted && l <= 55) return 'น้ำตาลดินเผา / น้ำตาลกากี (Warm Earth Brown)';
        if (isLight) return 'ส้มพีชละมุน (Soft Peach)';
        return 'ส้มอุ่น (Warm Orange)';
    }
    if (h >= 42 && h < 68) {
        if (isDark) return 'เขียวมะกอกเข้ม / น้ำตาลมัสตาร์ด (Dark Olive Ochre)';
        if (isLight) return 'เหลืองครีมวานิลลา (Vanilla Cream)';
        if (isMuted) return 'เหลืองมัสตาร์ดอุ่น (Warm Mustard)';
        return 'เหลืองทอง (Golden Yellow)';
    }
    if (h >= 68 && h < 155) {
        if (isDark) return 'เขียวป่าสนเข้ม (Deep Forest Green)';
        if (isLight) return 'เขียวมิ้นต์พาสเทล (Pastel Mint)';
        if (isMuted) return 'เขียวเสจ / เขียวมะกอก (Sage Olive Green)';
        return 'เขียวใบไม้ธรรมชาติ (Natural Leaf Green)';
    }
    if (h >= 155 && h < 195) {
        if (isDark) return 'เขียวหัวเป็ดเข้ม (Deep Teal)';
        if (isLight) return 'ฟ้าน้ำแข็งอควา (Aqua Ice Blue)';
        return 'เขียวน้ำทะเล (Ocean Teal / Cyan)';
    }
    if (h >= 195 && h < 255) {
        if (isDark) return 'น้ำเงินกรมท่าเข้ม (Midnight Navy Blue)';
        if (isLight) return 'ฟ้าเบบี้บลู (Sky Baby Blue)';
        if (isMuted) return 'น้ำเงินหม่นสเลท (Muted Slate Blue)';
        return 'น้ำเงินรอยัลบลู / น้ำเงินคราม (Royal Cobalt Blue)';
    }
    if (h >= 255 && h < 295) {
        if (isDark) return 'ม่วงเปลือกมังคุด / ม่วงพลัมเข้ม (Deep Eggplant Plum)';
        if (isLight) return 'ม่วงลาเวนเดอร์ (Soft Lavender)';
        if (isMuted) return 'ม่วงกะปิตุ่น (Muted Mauve Purple)';
        return 'ม่วงอเมทิสต์ / ม่วงไวโอเล็ต (Amethyst Violet)';
    }
    if (isDark) return 'ม่วงพลัมอมแดงเข้ม (Dark Plum Burgundy)';
    if (isLight) return 'ชมพูซากุระพาสเทล (Sakura Pastel Pink)';
    if (isMuted) return 'ชมพูกะปิอมน้ำตาล (Dusty Mauve Rose)';
    return 'ชมพูบานเย็น / แดงอมม่วง (Magenta Rose)';
}

function resolveColorNameByHex(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return 'สีผสมเอง (Custom Mix)';

    const exact = NAMED_COLORS_REF.find(p => p.hex === norm);
    if (exact) return exact.name;

    const rgb = hexToRgb(norm);
    const cmyk = rgbToCmyk(rgb.r, rgb.g, rgb.b);
    let bestMatch = null;
    let bestDist = Infinity;

    for (const p of NAMED_COLORS_REF) {
        const pRgb = hexToRgb(p.hex);
        const pCmyk = rgbToCmyk(pRgb.r, pRgb.g, pRgb.b);
        if (pCmyk.c === cmyk.c && pCmyk.m === cmyk.m && pCmyk.y === cmyk.y && pCmyk.k === cmyk.k) {
            const dist = Math.hypot(rgb.r - pRgb.r, rgb.g - pRgb.g, rgb.b - pRgb.b);
            if (dist <= 6 && dist < bestDist) {
                bestDist = dist;
                bestMatch = p;
            }
        }
    }
    if (bestMatch) return bestMatch.name;

    return describeColorTone(rgbToHsl(rgb.r, rgb.g, rgb.b));
}

function getFilledSlots() {
    return state.slots.filter(s => Boolean(s.hex));
}

