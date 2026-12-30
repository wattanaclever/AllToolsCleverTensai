/* ==========================================================================
   HOMEQRCODE v3.0 — UNIFIED CANVAS & EXACT-PARITY VECTOR SVG RENDERER
   Supports:
     - 5 Dot Styles (square, dots, rounded, diamond, classy)
     - 4 Finder Eye Styles (square, rounded, circle, leaf) + custom eye color
     - Solid or Linear Gradient fill + Transparent Background
     - 6 Center Logo Shapes with exact SVG <clipPath> & module cutout parity
     - 5 Minimal Luxury Frame & Caption Templates (Canvas + SVG parity)
     - High-Resolution Export up to 4000px PNG & infinite-scale Vector SVG
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.QRStudio = global.QRStudio || {});

    function escapeXml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function computeContrastRatio(fgHex, bgHex) {
        function lum(hex) {
            const clean = String(hex || "#000000").replace("#", "");
            const full = clean.length === 3
                ? clean.split("").map((c) => c + c).join("")
                : clean.padEnd(6, "0");
            const r = parseInt(full.slice(0, 2), 16) / 255;
            const g = parseInt(full.slice(2, 4), 16) / 255;
            const b = parseInt(full.slice(4, 6), 16) / 255;
            const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
            return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        }
        const l1 = lum(fgHex);
        const l2 = lum(bgHex);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        return { ratio, isInverted: l1 >= l2, isLow: l1 >= l2 || ratio < 3.0 };
    }

    function isInFinderZone(r, c, count) {
        if (r < 7 && c < 7) return true;
        if (r < 7 && c >= count - 7) return true;
        if (r >= count - 7 && c < 7) return true;
        return false;
    }

    /* ----------------------------------------------------------------------
       LAYOUT METRICS FOR FRAMES (Normalized to base QR width = qrSize)
       ---------------------------------------------------------------------- */
    function computeLayout(opts) {
        const qrSize = Math.max(256, Number(opts.exportSize) || 1024);
        const frame = opts.frameStyle || "none";

        if (frame === "none") {
            return {
                width: qrSize,
                height: qrSize,
                qrX: 0,
                qrY: 0,
                qrSize,
                cardRadius: 0,
                frame
            };
        }

        const pad = Math.round(qrSize * 0.085);
        if (frame === "minimal-bottom") {
            const footerH = Math.round(qrSize * 0.19);
            return {
                width: qrSize + pad * 2,
                height: qrSize + pad * 2 + footerH,
                qrX: pad,
                qrY: pad,
                qrSize,
                pad,
                footerH,
                cardRadius: Math.round(qrSize * 0.06),
                frame
            };
        }

        if (frame === "badge-pill") {
            const footerH = Math.round(qrSize * 0.21);
            return {
                width: qrSize + pad * 2,
                height: qrSize + pad * 2 + footerH,
                qrX: pad,
                qrY: pad,
                qrSize,
                pad,
                footerH,
                cardRadius: Math.round(qrSize * 0.065),
                frame
            };
        }

        if (frame === "luxury-card" || frame === "obsidian-dark") {
            const headerH = Math.round(qrSize * 0.14);
            const hasSub = Boolean(String(opts.frameSubText || "").trim());
            const footerH = Math.round(qrSize * (hasSub ? 0.27 : 0.22));
            const innerPad = Math.round(qrSize * 0.095);
            return {
                width: qrSize + innerPad * 2,
                height: headerH + qrSize + footerH + innerPad,
                qrX: innerPad,
                qrY: headerH,
                qrSize,
                pad: innerPad,
                headerH,
                footerH,
                hasSub,
                cardRadius: Math.round(qrSize * 0.07),
                frame
            };
        }

        return { width: qrSize, height: qrSize, qrX: 0, qrY: 0, qrSize, cardRadius: 0, frame: "none" };
    }

    /* ----------------------------------------------------------------------
       ROUNDED RECT WITH PER-CORNER RADII (Canvas & SVG Path Helper)
       ---------------------------------------------------------------------- */
    function canvasRoundedRect(ctx, x, y, w, h, rTL, rTR, rBR, rBL) {
        ctx.beginPath();
        ctx.moveTo(x + rTL, y);
        ctx.lineTo(x + w - rTR, y);
        if (rTR > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + rTR);
        ctx.lineTo(x + w, y + h - rBR);
        if (rBR > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - rBR, y + h);
        ctx.lineTo(x + rBL, y + h);
        if (rBL > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - rBL);
        ctx.lineTo(x, y + rTL);
        if (rTL > 0) ctx.quadraticCurveTo(x, y, x + rTL, y);
        ctx.closePath();
    }

    function svgRoundedRectPath(x, y, w, h, rTL, rTR, rBR, rBL) {
        const f = (n) => Number(n.toFixed(2));
        return [
            "M" + f(x + rTL) + "," + f(y),
            "L" + f(x + w - rTR) + "," + f(y),
            rTR > 0 ? ("Q" + f(x + w) + "," + f(y) + " " + f(x + w) + "," + f(y + rTR)) : "",
            "L" + f(x + w) + "," + f(y + h - rBR),
            rBR > 0 ? ("Q" + f(x + w) + "," + f(y + h) + " " + f(x + w - rBR) + "," + f(y + h)) : "",
            "L" + f(x + rBL) + "," + f(y + h),
            rBL > 0 ? ("Q" + f(x) + "," + f(y + h) + " " + f(x) + "," + f(y + h - rBL)) : "",
            "L" + f(x) + "," + f(y + rTL),
            rTL > 0 ? ("Q" + f(x) + "," + f(y) + " " + f(x + rTL) + "," + f(y)) : "",
            "Z"
        ].filter(Boolean).join(" ");
    }

    /* ----------------------------------------------------------------------
       6 LOGO SHAPE PATHS — IDENTICAL GEOMETRY FOR CANVAS & SVG
       ---------------------------------------------------------------------- */
    function traceLogoShapeCanvas(ctx, cx, cy, boxSize, shape) {
        const half = boxSize / 2;
        const left = cx - half;
        const top = cy - half;

        ctx.beginPath();
        if (shape === "circle") {
            ctx.arc(cx, cy, half, 0, Math.PI * 2);
        } else if (shape === "square") {
            ctx.rect(left, top, boxSize, boxSize);
        } else if (shape === "hexagon") {
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * i - Math.PI / 2;
                const px = cx + half * Math.cos(angle);
                const py = cy + half * Math.sin(angle);
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
        } else if (shape === "diamond") {
            ctx.moveTo(cx, top);
            ctx.lineTo(cx + half, cy);
            ctx.lineTo(cx, top + boxSize);
            ctx.lineTo(left, cy);
        } else if (shape === "shield") {
            const topY = top + boxSize * 0.04;
            const midY = top + boxSize * 0.52;
            const botY = top + boxSize * 0.98;
            const sidePad = boxSize * 0.08;
            ctx.moveTo(cx, topY);
            ctx.lineTo(left + boxSize - sidePad, top + boxSize * 0.16);
            ctx.lineTo(left + boxSize - sidePad, midY);
            ctx.quadraticCurveTo(left + boxSize - sidePad, top + boxSize * 0.82, cx, botY);
            ctx.quadraticCurveTo(left + sidePad, top + boxSize * 0.82, left + sidePad, midY);
            ctx.lineTo(left + sidePad, top + boxSize * 0.16);
        } else {
            const r = Math.min(Math.max(4, boxSize * 0.2), half);
            canvasRoundedRect(ctx, left, top, boxSize, boxSize, r, r, r, r);
            return;
        }
        ctx.closePath();
    }

    function getLogoShapeSvgPath(cx, cy, boxSize, shape) {
        const half = boxSize / 2;
        const left = cx - half;
        const top = cy - half;
        const f = (n) => Number(n.toFixed(2));

        if (shape === "circle") {
            return "M" + f(cx - half) + "," + f(cy) +
                " A" + f(half) + "," + f(half) + " 0 1,0 " + f(cx + half) + "," + f(cy) +
                " A" + f(half) + "," + f(half) + " 0 1,0 " + f(cx - half) + "," + f(cy) + " Z";
        }
        if (shape === "square") {
            return "M" + f(left) + "," + f(top) + " H" + f(left + boxSize) + " V" + f(top + boxSize) + " H" + f(left) + " Z";
        }
        if (shape === "hexagon") {
            const pts = [];
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * i - Math.PI / 2;
                pts.push((i === 0 ? "M" : "L") + f(cx + half * Math.cos(angle)) + "," + f(cy + half * Math.sin(angle)));
            }
            return pts.join(" ") + " Z";
        }
        if (shape === "diamond") {
            return "M" + f(cx) + "," + f(top) +
                " L" + f(cx + half) + "," + f(cy) +
                " L" + f(cx) + "," + f(top + boxSize) +
                " L" + f(left) + "," + f(cy) + " Z";
        }
        if (shape === "shield") {
            const topY = top + boxSize * 0.04;
            const midY = top + boxSize * 0.52;
            const botY = top + boxSize * 0.98;
            const sidePad = boxSize * 0.08;
            return "M" + f(cx) + "," + f(topY) +
                " L" + f(left + boxSize - sidePad) + "," + f(top + boxSize * 0.16) +
                " L" + f(left + boxSize - sidePad) + "," + f(midY) +
                " Q" + f(left + boxSize - sidePad) + "," + f(top + boxSize * 0.82) + " " + f(cx) + "," + f(botY) +
                " Q" + f(left + sidePad) + "," + f(top + boxSize * 0.82) + " " + f(left + sidePad) + "," + f(midY) +
                " L" + f(left + sidePad) + "," + f(top + boxSize * 0.16) + " Z";
        }
        const r = Math.min(Math.max(4, boxSize * 0.2), half);
        return svgRoundedRectPath(left, top, boxSize, boxSize, r, r, r, r);
    }

    function getLogoGeometry(matrixX, matrixY, matrixSize, opts) {
        const shape = opts.logoShape || "circle";
        const logoPct = Number(opts.logoPct) || 16;
        const logoBoxSize = matrixSize * (logoPct / 100);
        const cx = matrixX + matrixSize / 2;
        const cy = matrixY + matrixSize / 2;
        const shapeScale = (shape === "diamond" || shape === "hexagon" || shape === "shield") ? 1.18 : 1.0;
        const effectiveLogoSize = logoBoxSize * shapeScale;
        const padSize = opts.logoPadding ? Math.max(4, effectiveLogoSize * 0.16) : 0;
        const totalBoxSize = effectiveLogoSize + padSize * 2;
        const innerBoxSize = (shape === "diamond" || shape === "hexagon" || shape === "shield")
            ? effectiveLogoSize * 0.78
            : logoBoxSize;
        return { cx, cy, shape, logoBoxSize, effectiveLogoSize, padSize, totalBoxSize, innerBoxSize };
    }

    function isCellUnderLogo(cellCx, cellCy, logoGeo) {
        if (!logoGeo) return false;
        const dx = Math.abs(cellCx - logoGeo.cx);
        const dy = Math.abs(cellCy - logoGeo.cy);
        const r = logoGeo.totalBoxSize / 2;
        if (logoGeo.shape === "circle") {
            return (dx * dx + dy * dy) <= r * r;
        }
        if (logoGeo.shape === "diamond") {
            return (dx + dy) <= r;
        }
        return dx <= r && dy <= r;
    }

    /* ----------------------------------------------------------------------
       GRADIENT COORDINATES BY ANGLE (0, 45, 90, 135)
       ---------------------------------------------------------------------- */
    function getGradientCoords(x, y, size, angle) {
        const a = Number(angle) || 135;
        if (a === 0) return { x1: x, y1: y + size / 2, x2: x + size, y2: y + size / 2 };
        if (a === 90) return { x1: x + size / 2, y1: y, x2: x + size / 2, y2: y + size };
        if (a === 45) return { x1: x, y1: y + size, x2: x + size, y2: y };
        return { x1: x, y1: y, x2: x + size, y2: y + size };
    }

    /* ----------------------------------------------------------------------
       CANVAS 2D RENDERER
       ---------------------------------------------------------------------- */
    function drawFinderEyeCanvas(ctx, x, y, cell, eyeStyle, fillStyle, bgFill, cornerIdx) {
        const outer = cell * 7;
        const mid = cell * 5;
        const inner = cell * 3;
        const isTransparent = !bgFill;

        ctx.save();
        // Outer 7x7 ring (using evenodd clip so transparent BG stays genuinely transparent!)
        if (eyeStyle === "circle") {
            ctx.beginPath();
            ctx.arc(x + outer / 2, y + outer / 2, outer / 2, 0, Math.PI * 2);
            ctx.arc(x + outer / 2, y + outer / 2, mid / 2, 0, Math.PI * 2, true);
            ctx.fillStyle = fillStyle;
            ctx.fill("evenodd");

            ctx.beginPath();
            ctx.arc(x + outer / 2, y + outer / 2, inner / 2, 0, Math.PI * 2);
            ctx.fillStyle = fillStyle;
            ctx.fill();
        } else if (eyeStyle === "rounded" || eyeStyle === "leaf") {
            const rOut = eyeStyle === "leaf" ? cell * 2.3 : cell * 1.75;
            const rMid = eyeStyle === "leaf" ? cell * 1.5 : cell * 1.15;
            const rIn = eyeStyle === "leaf" ? cell * 1.1 : cell * 0.85;

            // Leaf keeps the corner pointing toward center sharp
            const sharpOut = eyeStyle === "leaf" ? cell * 0.25 : rOut;
            const sharpMid = eyeStyle === "leaf" ? cell * 0.15 : rMid;
            const sharpIn = eyeStyle === "leaf" ? cell * 0.15 : rIn;

            const cornersOut = cornerIdx === 0
                ? [rOut, rOut, sharpOut, rOut]
                : (cornerIdx === 1 ? [rOut, rOut, rOut, sharpOut] : [rOut, sharpOut, rOut, rOut]);
            const cornersMid = cornerIdx === 0
                ? [rMid, rMid, sharpMid, rMid]
                : (cornerIdx === 1 ? [rMid, rMid, rMid, sharpMid] : [rMid, sharpMid, rMid, rMid]);
            const cornersIn = cornerIdx === 0
                ? [rIn, rIn, sharpIn, rIn]
                : (cornerIdx === 1 ? [rIn, rIn, rIn, sharpIn] : [rIn, sharpIn, rIn, rIn]);

            if (!isTransparent) {
                canvasRoundedRect(ctx, x, y, outer, outer, ...cornersOut);
                ctx.fillStyle = fillStyle;
                ctx.fill();
                canvasRoundedRect(ctx, x + cell, y + cell, mid, mid, ...cornersMid);
                ctx.fillStyle = bgFill;
                ctx.fill();
            } else {
                // Use offscreen composite or path evenodd? Canvas Path2D evenodd handles transparency cleanly!
                const p = new Path2D(
                    svgRoundedRectPath(x, y, outer, outer, ...cornersOut) + " " +
                    svgRoundedRectPath(x + cell, y + cell, mid, mid, ...cornersMid)
                );
                ctx.fillStyle = fillStyle;
                ctx.fill(p, "evenodd");
            }

            canvasRoundedRect(ctx, x + cell * 2, y + cell * 2, inner, inner, ...cornersIn);
            ctx.fillStyle = fillStyle;
            ctx.fill();
        } else {
            // Classic square
            const p = new Path2D(
                "M" + x + "," + y + "h" + outer + "v" + outer + "h" + (-outer) + "z " +
                "M" + (x + cell) + "," + (y + cell) + "h" + mid + "v" + mid + "h" + (-mid) + "z"
            );
            ctx.fillStyle = fillStyle;
            ctx.fill(p, "evenodd");
            ctx.fillRect(x + cell * 2, y + cell * 2, inner, inner);
        }
        ctx.restore();
    }

    function drawFrameCanvas(ctx, layout, opts) {
        const frame = layout.frame;
        if (frame === "none") return;

        const W = layout.width;
        const H = layout.height;
        const r = layout.cardRadius;
        const accent = opts.frameColor || "#0284C7";
        const isDark = frame === "obsidian-dark";
        const cardBg = isDark ? "#0D1017" : (opts.bgColor || "#FFFFFF");
        const borderCol = isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.12)";
        const topText = String(opts.frameTopText || "").trim();
        const botText = String(opts.frameBottomText || "SCAN ME").trim();
        const subText = String(opts.frameSubText || "").trim();

        ctx.save();
        canvasRoundedRect(ctx, 0, 0, W, H, r, r, r, r);
        ctx.fillStyle = cardBg;
        ctx.fill();
        ctx.lineWidth = Math.max(2, Math.round(layout.qrSize * 0.004));
        ctx.strokeStyle = borderCol;
        ctx.stroke();

        // Dark card gets a subtle bright QR tile inlay behind the QR code
        if (isDark) {
            const inlayR = Math.round(layout.qrSize * 0.045);
            canvasRoundedRect(ctx, layout.qrX, layout.qrY, layout.qrSize, layout.qrSize, inlayR, inlayR, inlayR, inlayR);
            ctx.fillStyle = opts.bgColor || "#FFFFFF";
            ctx.fill();
        }

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        if (frame === "minimal-bottom") {
            const footerY = layout.qrY + layout.qrSize + layout.pad + layout.footerH / 2 - layout.pad * 0.35;
            // Subtle hairline divider
            ctx.strokeStyle = "rgba(148,163,184,0.28)";
            ctx.lineWidth = Math.max(1.5, layout.qrSize * 0.0025);
            ctx.beginPath();
            ctx.moveTo(layout.pad, layout.qrY + layout.qrSize + layout.pad * 0.45);
            ctx.lineTo(W - layout.pad, layout.qrY + layout.qrSize + layout.pad * 0.45);
            ctx.stroke();

            ctx.fillStyle = accent;
            ctx.font = "800 " + Math.round(layout.qrSize * 0.072) + "px 'Prompt', 'Space Grotesk', sans-serif";
            ctx.fillText(botText || "SCAN ME", W / 2, footerY, W - layout.pad * 2);
        } else if (frame === "badge-pill") {
            const pillH = Math.round(layout.footerH * 0.62);
            const pillW = Math.min(W - layout.pad * 2, Math.max(layout.qrSize * 0.56, botText.length * layout.qrSize * 0.048 + layout.qrSize * 0.18));
            const pillX = (W - pillW) / 2;
            const pillY = layout.qrY + layout.qrSize + layout.pad * 0.65 + (layout.footerH - pillH) / 2;
            canvasRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2, pillH / 2, pillH / 2, pillH / 2);
            ctx.fillStyle = accent;
            ctx.fill();

            ctx.fillStyle = "#FFFFFF";
            ctx.font = "800 " + Math.round(layout.qrSize * 0.062) + "px 'Prompt', 'Space Grotesk', sans-serif";
            ctx.fillText(botText || "SCAN ME", W / 2, pillY + pillH / 2 + 1, pillW - layout.qrSize * 0.08);
        } else if (frame === "luxury-card" || frame === "obsidian-dark") {
            // Top Eyebrow
            const headerMidY = layout.headerH / 2;
            ctx.fillStyle = isDark ? "#38BDF8" : accent;
            ctx.font = "700 " + Math.round(layout.qrSize * 0.040) + "px 'JetBrains Mono', 'Prompt', monospace";
            ctx.fillText((topText || "CLEVERTENSAI STUDIO").toUpperCase(), W / 2, headerMidY, W - layout.pad * 2);

            // Bottom Bold Title + Optional Accent Line
            const footStart = layout.qrY + layout.qrSize;
            const accentBarW = Math.round(layout.qrSize * 0.18);
            const accentBarH = Math.max(3, Math.round(layout.qrSize * 0.008));
            canvasRoundedRect(ctx, (W - accentBarW) / 2, footStart + layout.footerH * 0.20, accentBarW, accentBarH, accentBarH / 2, accentBarH / 2, accentBarH / 2, accentBarH / 2);
            ctx.fillStyle = accent;
            ctx.fill();

            ctx.fillStyle = isDark ? "#F8FAFC" : "#0F172A";
            ctx.font = "800 " + Math.round(layout.qrSize * 0.066) + "px 'Prompt', 'Space Grotesk', sans-serif";
            ctx.fillText(botText || "SCAN ME", W / 2, footStart + layout.footerH * (subText ? 0.48 : 0.58), W - layout.pad * 2);

            if (subText) {
                ctx.fillStyle = isDark ? "#94A3B8" : "#475569";
                ctx.font = "600 " + Math.round(layout.qrSize * 0.038) + "px 'JetBrains Mono', 'Prompt', sans-serif";
                ctx.fillText(subText, W / 2, footStart + layout.footerH * 0.78, W - layout.pad * 2);
            }
        }

        ctx.restore();
    }

    function renderToCanvas(canvas, qr, opts) {
        const layout = computeLayout(opts);
        canvas.width = layout.width;
        canvas.height = layout.height;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, layout.width, layout.height);

        const isFramed = layout.frame !== "none";
        const useTransparent = Boolean(opts.transparentBg) && !isFramed;
        const bgColor = opts.bgColor || "#FFFFFF";

        if (isFramed) {
            drawFrameCanvas(ctx, layout, opts);
        } else if (!useTransparent) {
            ctx.fillStyle = bgColor;
            ctx.fillRect(0, 0, layout.width, layout.height);
        }

        const moduleCount = qr.getModuleCount();
        const quietZone = 4;
        const totalModules = moduleCount + quietZone * 2;
        const cell = layout.qrSize / totalModules;
        const matrixX = layout.qrX + quietZone * cell;
        const matrixY = layout.qrY + quietZone * cell;
        const matrixSize = moduleCount * cell;

        // Fill style (Solid or Linear Gradient)
        let fgFill = opts.fgColor || "#000000";
        if (opts.useGradient) {
            const gCoords = getGradientCoords(matrixX, matrixY, matrixSize, opts.gradientAngle);
            const grad = ctx.createLinearGradient(gCoords.x1, gCoords.y1, gCoords.x2, gCoords.y2);
            grad.addColorStop(0, opts.fgColor || "#0284C7");
            grad.addColorStop(1, opts.fgColor2 || "#6366F1");
            fgFill = grad;
        }

        const eyeFill = opts.customEyeColor ? (opts.eyeColor || opts.fgColor || "#000000") : fgFill;
        const eyeBg = useTransparent ? null : bgColor;
        const eyeStyle = opts.eyeStyle || "square";
        const dotStyle = opts.dotStyle || "square";

        // Draw 3 Finder Eyes
        drawFinderEyeCanvas(ctx, matrixX, matrixY, cell, eyeStyle, eyeFill, eyeBg, 0);
        drawFinderEyeCanvas(ctx, matrixX + (moduleCount - 7) * cell, matrixY, cell, eyeStyle, eyeFill, eyeBg, 1);
        drawFinderEyeCanvas(ctx, matrixX, matrixY + (moduleCount - 7) * cell, cell, eyeStyle, eyeFill, eyeBg, 2);

        // Logo exclusion region (if logo + quiet zone enabled)
        const logoGeo = (opts.logoImage && opts.logoPadding)
            ? getLogoGeometry(matrixX, matrixY, matrixSize, opts)
            : null;

        // Draw Data Modules
        ctx.fillStyle = fgFill;
        const isDarkSafe = (r, c) => r >= 0 && c >= 0 && r < moduleCount && c < moduleCount && !isInFinderZone(r, c, moduleCount) && qr.isDark(r, c);

        for (let r = 0; r < moduleCount; r++) {
            for (let c = 0; c < moduleCount; c++) {
                if (isInFinderZone(r, c, moduleCount) || !qr.isDark(r, c)) continue;

                const x = matrixX + c * cell;
                const y = matrixY + r * cell;
                if (logoGeo && isCellUnderLogo(x + cell / 2, y + cell / 2, logoGeo)) continue;

                if (dotStyle === "dots") {
                    ctx.beginPath();
                    ctx.arc(x + cell / 2, y + cell / 2, cell * 0.43, 0, Math.PI * 2);
                    ctx.fill();
                } else if (dotStyle === "rounded") {
                    const pad = cell * 0.06;
                    const s = cell - pad * 2;
                    const rad = s * 0.32;
                    canvasRoundedRect(ctx, x + pad, y + pad, s, s, rad, rad, rad, rad);
                    ctx.fill();
                } else if (dotStyle === "diamond") {
                    const cx = x + cell / 2;
                    const cy = y + cell / 2;
                    const hr = cell * 0.48;
                    ctx.beginPath();
                    ctx.moveTo(cx, cy - hr);
                    ctx.lineTo(cx + hr, cy);
                    ctx.lineTo(cx, cy + hr);
                    ctx.lineTo(cx - hr, cy);
                    ctx.closePath();
                    ctx.fill();
                } else if (dotStyle === "classy") {
                    const top = isDarkSafe(r - 1, c);
                    const right = isDarkSafe(r, c + 1);
                    const bottom = isDarkSafe(r + 1, c);
                    const left = isDarkSafe(r, c - 1);
                    const rad = cell * 0.42;
                    const rTL = (!top && !left) ? rad : 0;
                    const rTR = (!top && !right) ? rad : 0;
                    const rBR = (!bottom && !right) ? rad : 0;
                    const rBL = (!bottom && !left) ? rad : 0;
                    canvasRoundedRect(ctx, x - 0.15, y - 0.15, cell + 0.3, cell + 0.3, rTL, rTR, rBR, rBL);
                    ctx.fill();
                } else {
                    const px = Math.floor(x);
                    const py = Math.floor(y);
                    const pw = Math.floor(x + cell) - px;
                    const ph = Math.floor(y + cell) - py;
                    ctx.fillRect(px, py, Math.max(1, pw), Math.max(1, ph));
                }
            }
        }

        // Draw Center Logo
        if (opts.logoImage) {
            const g = getLogoGeometry(matrixX, matrixY, matrixSize, opts);
            ctx.save();
            if (opts.logoPadding && !useTransparent) {
                ctx.fillStyle = bgColor;
                traceLogoShapeCanvas(ctx, g.cx, g.cy, g.totalBoxSize, g.shape);
                ctx.fill();
            }

            const imgW = opts.logoImage.naturalWidth || opts.logoImage.width || 100;
            const imgH = opts.logoImage.naturalHeight || opts.logoImage.height || 100;
            const aspect = (imgW > 0 && imgH > 0) ? (imgW / imgH) : 1;
            let drawW = g.innerBoxSize;
            let drawH = g.innerBoxSize;
            if (aspect > 1) drawH = g.innerBoxSize / aspect;
            else if (aspect < 1) drawW = g.innerBoxSize * aspect;

            ctx.save();
            traceLogoShapeCanvas(ctx, g.cx, g.cy, g.effectiveLogoSize, g.shape);
            ctx.clip();
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(opts.logoImage, g.cx - drawW / 2, g.cy - drawH / 2, drawW, drawH);
            ctx.restore();

            if (opts.logoBorder) {
                const lw = Math.max(2, Math.round(matrixSize * 0.0085));
                ctx.strokeStyle = opts.logoBorderColor || "#0284C7";
                ctx.lineWidth = lw;
                ctx.lineJoin = "round";
                traceLogoShapeCanvas(ctx, g.cx, g.cy, g.totalBoxSize - lw, g.shape);
                ctx.stroke();
            }
            ctx.restore();
        }

        return layout;
    }

    /* ----------------------------------------------------------------------
       EXACT-PARITY VECTOR SVG BUILDER
       ---------------------------------------------------------------------- */
    function buildFinderEyeSvg(x, y, cell, eyeStyle, fillAttr, cornerIdx) {
        const f = (n) => Number(n.toFixed(2));
        const outer = cell * 7;
        const mid = cell * 5;
        const inner = cell * 3;

        if (eyeStyle === "circle") {
            const cx = x + outer / 2;
            const cy = y + outer / 2;
            const rO = outer / 2;
            const rM = mid / 2;
            const rI = inner / 2;
            const ringPath =
                "M" + f(cx - rO) + "," + f(cy) + " A" + f(rO) + "," + f(rO) + " 0 1,0 " + f(cx + rO) + "," + f(cy) + " A" + f(rO) + "," + f(rO) + " 0 1,0 " + f(cx - rO) + "," + f(cy) + " Z " +
                "M" + f(cx - rM) + "," + f(cy) + " A" + f(rM) + "," + f(rM) + " 0 1,0 " + f(cx + rM) + "," + f(cy) + " A" + f(rM) + "," + f(rM) + " 0 1,0 " + f(cx - rM) + "," + f(cy) + " Z";
            return `<path d="${ringPath}" fill="${fillAttr}" fill-rule="evenodd"/>` +
                `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rI)}" fill="${fillAttr}"/>`;
        }

        if (eyeStyle === "rounded" || eyeStyle === "leaf") {
            const rOut = eyeStyle === "leaf" ? cell * 2.3 : cell * 1.75;
            const rMid = eyeStyle === "leaf" ? cell * 1.5 : cell * 1.15;
            const rIn = eyeStyle === "leaf" ? cell * 1.1 : cell * 0.85;
            const sharpOut = eyeStyle === "leaf" ? cell * 0.25 : rOut;
            const sharpMid = eyeStyle === "leaf" ? cell * 0.15 : rMid;
            const sharpIn = eyeStyle === "leaf" ? cell * 0.15 : rIn;

            const cOut = cornerIdx === 0
                ? [rOut, rOut, sharpOut, rOut]
                : (cornerIdx === 1 ? [rOut, rOut, rOut, sharpOut] : [rOut, sharpOut, rOut, rOut]);
            const cMid = cornerIdx === 0
                ? [rMid, rMid, sharpMid, rMid]
                : (cornerIdx === 1 ? [rMid, rMid, rMid, sharpMid] : [rMid, sharpMid, rMid, rMid]);
            const cIn = cornerIdx === 0
                ? [rIn, rIn, sharpIn, rIn]
                : (cornerIdx === 1 ? [rIn, rIn, rIn, sharpIn] : [rIn, sharpIn, rIn, rIn]);

            const ringD = svgRoundedRectPath(x, y, outer, outer, ...cOut) + " " +
                svgRoundedRectPath(x + cell, y + cell, mid, mid, ...cMid);
            const inD = svgRoundedRectPath(x + cell * 2, y + cell * 2, inner, inner, ...cIn);
            return `<path d="${ringD}" fill="${fillAttr}" fill-rule="evenodd"/>` +
                `<path d="${inD}" fill="${fillAttr}"/>`;
        }

        const ringD = `M${f(x)},${f(y)}h${f(outer)}v${f(outer)}h${f(-outer)}z M${f(x + cell)},${f(y + cell)}h${f(mid)}v${f(mid)}h${f(-mid)}z`;
        return `<path d="${ringD}" fill="${fillAttr}" fill-rule="evenodd"/>` +
            `<rect x="${f(x + cell * 2)}" y="${f(y + cell * 2)}" width="${f(inner)}" height="${f(inner)}" fill="${fillAttr}"/>`;
    }

    function buildFrameSvg(layout, opts) {
        const frame = layout.frame;
        if (frame === "none") return "";
        const f = (n) => Number(n.toFixed(2));
        const W = layout.width;
        const H = layout.height;
        const r = layout.cardRadius;
        const accent = escapeXml(opts.frameColor || "#0284C7");
        const isDark = frame === "obsidian-dark";
        const cardBg = isDark ? "#0D1017" : escapeXml(opts.bgColor || "#FFFFFF");
        const borderCol = isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.12)";
        const topText = escapeXml(String(opts.frameTopText || "CLEVERTENSAI").trim().toUpperCase());
        const botText = escapeXml(String(opts.frameBottomText || "SCAN ME").trim() || "SCAN ME");
        const subText = escapeXml(String(opts.frameSubText || "").trim());
        const strokeW = Math.max(2, Math.round(layout.qrSize * 0.004));

        const pieces = [
            `<rect x="0" y="0" width="${W}" height="${H}" rx="${r}" fill="${cardBg}" stroke="${borderCol}" stroke-width="${strokeW}"/>`
        ];

        if (isDark) {
            const inlayR = Math.round(layout.qrSize * 0.045);
            pieces.push(`<rect x="${layout.qrX}" y="${layout.qrY}" width="${layout.qrSize}" height="${layout.qrSize}" rx="${inlayR}" fill="${escapeXml(opts.bgColor || "#FFFFFF")}"/>`);
        }

        if (frame === "minimal-bottom") {
            const lineY = f(layout.qrY + layout.qrSize + layout.pad * 0.45);
            const textY = f(layout.qrY + layout.qrSize + layout.pad + layout.footerH / 2 - layout.pad * 0.35);
            pieces.push(`<line x1="${layout.pad}" y1="${lineY}" x2="${W - layout.pad}" y2="${lineY}" stroke="rgba(148,163,184,0.32)" stroke-width="${f(Math.max(1.5, layout.qrSize * 0.0025))}"/>`);
            pieces.push(`<text x="${f(W / 2)}" y="${textY}" text-anchor="middle" dominant-baseline="central" fill="${accent}" font-family="'Prompt','Space Grotesk',sans-serif" font-weight="800" font-size="${Math.round(layout.qrSize * 0.072)}">${botText}</text>`);
        } else if (frame === "badge-pill") {
            const pillH = Math.round(layout.footerH * 0.62);
            const rawLen = String(opts.frameBottomText || "SCAN ME").trim().length;
            const pillW = Math.min(W - layout.pad * 2, Math.max(layout.qrSize * 0.56, rawLen * layout.qrSize * 0.048 + layout.qrSize * 0.18));
            const pillX = f((W - pillW) / 2);
            const pillY = f(layout.qrY + layout.qrSize + layout.pad * 0.65 + (layout.footerH - pillH) / 2);
            pieces.push(`<rect x="${pillX}" y="${pillY}" width="${f(pillW)}" height="${pillH}" rx="${f(pillH / 2)}" fill="${accent}"/>`);
            pieces.push(`<text x="${f(W / 2)}" y="${f(Number(pillY) + pillH / 2 + 1)}" text-anchor="middle" dominant-baseline="central" fill="#FFFFFF" font-family="'Prompt','Space Grotesk',sans-serif" font-weight="800" font-size="${Math.round(layout.qrSize * 0.062)}">${botText}</text>`);
        } else if (frame === "luxury-card" || frame === "obsidian-dark") {
            const headY = f(layout.headerH / 2);
            const footStart = layout.qrY + layout.qrSize;
            const barW = Math.round(layout.qrSize * 0.18);
            const barH = Math.max(3, Math.round(layout.qrSize * 0.008));
            pieces.push(`<text x="${f(W / 2)}" y="${headY}" text-anchor="middle" dominant-baseline="central" fill="${isDark ? "#38BDF8" : accent}" font-family="'JetBrains Mono','Prompt',monospace" font-weight="700" font-size="${Math.round(layout.qrSize * 0.040)}">${topText}</text>`);
            pieces.push(`<rect x="${f((W - barW) / 2)}" y="${f(footStart + layout.footerH * 0.20)}" width="${barW}" height="${barH}" rx="${f(barH / 2)}" fill="${accent}"/>`);
            pieces.push(`<text x="${f(W / 2)}" y="${f(footStart + layout.footerH * (subText ? 0.48 : 0.58))}" text-anchor="middle" dominant-baseline="central" fill="${isDark ? "#F8FAFC" : "#0F172A"}" font-family="'Prompt','Space Grotesk',sans-serif" font-weight="800" font-size="${Math.round(layout.qrSize * 0.066)}">${botText}</text>`);
            if (subText) {
                pieces.push(`<text x="${f(W / 2)}" y="${f(footStart + layout.footerH * 0.78)}" text-anchor="middle" dominant-baseline="central" fill="${isDark ? "#94A3B8" : "#475569"}" font-family="'JetBrains Mono','Prompt',sans-serif" font-weight="600" font-size="${Math.round(layout.qrSize * 0.038)}">${subText}</text>`);
            }
        }

        return pieces.join("\n  ");
    }

    function renderToSvg(qr, opts) {
        const svgOpts = Object.assign({}, opts, { exportSize: 1024 });
        const layout = computeLayout(svgOpts);
        const f = (n) => Number(n.toFixed(2));
        const isFramed = layout.frame !== "none";
        const useTransparent = Boolean(opts.transparentBg) && !isFramed;
        const bgColor = escapeXml(opts.bgColor || "#FFFFFF");

        const moduleCount = qr.getModuleCount();
        const quietZone = 4;
        const totalModules = moduleCount + quietZone * 2;
        const cell = layout.qrSize / totalModules;
        const matrixX = layout.qrX + quietZone * cell;
        const matrixY = layout.qrY + quietZone * cell;
        const matrixSize = moduleCount * cell;

        const defs = [];
        let fgFillAttr = escapeXml(opts.fgColor || "#000000");
        if (opts.useGradient) {
            const gCoords = getGradientCoords(matrixX, matrixY, matrixSize, opts.gradientAngle);
            defs.push(
                `<linearGradient id="qrGrad" gradientUnits="userSpaceOnUse" x1="${f(gCoords.x1)}" y1="${f(gCoords.y1)}" x2="${f(gCoords.x2)}" y2="${f(gCoords.y2)}">` +
                `<stop offset="0%" stop-color="${escapeXml(opts.fgColor || "#0284C7")}"/>` +
                `<stop offset="100%" stop-color="${escapeXml(opts.fgColor2 || "#6366F1")}"/>` +
                `</linearGradient>`
            );
            fgFillAttr = "url(#qrGrad)";
        }

        const eyeFillAttr = opts.customEyeColor ? escapeXml(opts.eyeColor || opts.fgColor || "#000000") : fgFillAttr;
        const eyeStyle = opts.eyeStyle || "square";
        const dotStyle = opts.dotStyle || "square";

        const logoGeo = (opts.logoImage && opts.logoPadding)
            ? getLogoGeometry(matrixX, matrixY, matrixSize, opts)
            : null;

        const isDarkSafe = (r, c) => r >= 0 && c >= 0 && r < moduleCount && c < moduleCount && !isInFinderZone(r, c, moduleCount) && qr.isDark(r, c);
        const dotPaths = [];

        for (let r = 0; r < moduleCount; r++) {
            for (let c = 0; c < moduleCount; c++) {
                if (isInFinderZone(r, c, moduleCount) || !qr.isDark(r, c)) continue;
                const x = matrixX + c * cell;
                const y = matrixY + r * cell;
                if (logoGeo && isCellUnderLogo(x + cell / 2, y + cell / 2, logoGeo)) continue;

                if (dotStyle === "dots") {
                    const cx = x + cell / 2;
                    const cy = y + cell / 2;
                    const rad = cell * 0.43;
                    dotPaths.push("M" + f(cx - rad) + "," + f(cy) + "a" + f(rad) + "," + f(rad) + " 0 1,0 " + f(rad * 2) + ",0a" + f(rad) + "," + f(rad) + " 0 1,0 " + f(-rad * 2) + ",0");
                } else if (dotStyle === "rounded") {
                    const pad = cell * 0.06;
                    const s = cell - pad * 2;
                    const rad = s * 0.32;
                    dotPaths.push(svgRoundedRectPath(x + pad, y + pad, s, s, rad, rad, rad, rad));
                } else if (dotStyle === "diamond") {
                    const cx = x + cell / 2;
                    const cy = y + cell / 2;
                    const hr = cell * 0.48;
                    dotPaths.push("M" + f(cx) + "," + f(cy - hr) + "L" + f(cx + hr) + "," + f(cy) + "L" + f(cx) + "," + f(cy + hr) + "L" + f(cx - hr) + "," + f(cy) + "Z");
                } else if (dotStyle === "classy") {
                    const top = isDarkSafe(r - 1, c);
                    const right = isDarkSafe(r, c + 1);
                    const bottom = isDarkSafe(r + 1, c);
                    const left = isDarkSafe(r, c - 1);
                    const rad = cell * 0.42;
                    const rTL = (!top && !left) ? rad : 0;
                    const rTR = (!top && !right) ? rad : 0;
                    const rBR = (!bottom && !right) ? rad : 0;
                    const rBL = (!bottom && !left) ? rad : 0;
                    dotPaths.push(svgRoundedRectPath(x - 0.08, y - 0.08, cell + 0.16, cell + 0.16, rTL, rTR, rBR, rBL));
                } else {
                    dotPaths.push("M" + f(x) + "," + f(y) + "h" + f(cell) + "v" + f(cell) + "h" + f(-cell) + "z");
                }
            }
        }

        const eyesSvg = [
            buildFinderEyeSvg(matrixX, matrixY, cell, eyeStyle, eyeFillAttr, 0),
            buildFinderEyeSvg(matrixX + (moduleCount - 7) * cell, matrixY, cell, eyeStyle, eyeFillAttr, 1),
            buildFinderEyeSvg(matrixX, matrixY + (moduleCount - 7) * cell, cell, eyeStyle, eyeFillAttr, 2)
        ].join("\n  ");

        let logoSvg = "";
        if (opts.logoImage && opts.logoDataUrl) {
            const g = getLogoGeometry(matrixX, matrixY, matrixSize, opts);
            const clipPathD = getLogoShapeSvgPath(g.cx, g.cy, g.effectiveLogoSize, g.shape);
            defs.push(`<clipPath id="qrLogoClip"><path d="${clipPathD}"/></clipPath>`);

            const imgW = opts.logoImage.naturalWidth || opts.logoImage.width || 100;
            const imgH = opts.logoImage.naturalHeight || opts.logoImage.height || 100;
            const aspect = (imgW > 0 && imgH > 0) ? (imgW / imgH) : 1;
            let drawW = g.innerBoxSize;
            let drawH = g.innerBoxSize;
            if (aspect > 1) drawH = g.innerBoxSize / aspect;
            else if (aspect < 1) drawW = g.innerBoxSize * aspect;

            const parts = [];
            if (opts.logoPadding && !useTransparent) {
                const padPath = getLogoShapeSvgPath(g.cx, g.cy, g.totalBoxSize, g.shape);
                parts.push(`<path d="${padPath}" fill="${bgColor}"/>`);
            }
            parts.push(
                `<image href="${opts.logoDataUrl}" x="${f(g.cx - drawW / 2)}" y="${f(g.cy - drawH / 2)}" ` +
                `width="${f(drawW)}" height="${f(drawH)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#qrLogoClip)"/>`
            );
            if (opts.logoBorder) {
                const lw = Math.max(2, Math.round(matrixSize * 0.0085));
                const borderPath = getLogoShapeSvgPath(g.cx, g.cy, g.totalBoxSize - lw, g.shape);
                parts.push(`<path d="${borderPath}" fill="none" stroke="${escapeXml(opts.logoBorderColor || "#0284C7")}" stroke-width="${lw}" stroke-linejoin="round"/>`);
            }
            logoSvg = "\n  " + parts.join("\n  ");
        }

        const bgRect = isFramed
            ? buildFrameSvg(layout, opts)
            : (!useTransparent ? `<rect width="100%" height="100%" fill="${bgColor}"/>` : "");

        const defsBlock = defs.length ? `\n  <defs>\n    ${defs.join("\n    ")}\n  </defs>` : "";

        return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}">${defsBlock}
  ${bgRect}
  <path d="${dotPaths.join(" ")}" fill="${fgFillAttr}"/>
  ${eyesSvg}${logoSvg}
</svg>`;
    }

    /* ----------------------------------------------------------------------
       LOGO THUMBNAIL PREVIEW (Used in Logo Studio Tab)
       ---------------------------------------------------------------------- */
    function renderLogoThumbnail(canvas, opts) {
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        const w = canvas.width;
        const h = canvas.height;
        const cx = w / 2;
        const cy = h / 2;
        const outerSize = 84;
        const lw = 4;
        const shape = opts.logoShape || "circle";

        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.fillStyle = opts.logoPadding ? (opts.bgColor || "#FFFFFF") : "#FFFFFF";
        traceLogoShapeCanvas(ctx, cx, cy, outerSize, shape);
        ctx.fill();

        ctx.save();
        const innerClip = opts.logoBorder ? (outerSize - lw * 2) : outerSize;
        traceLogoShapeCanvas(ctx, cx, cy, innerClip, shape);
        ctx.clip();

        if (opts.logoImage) {
            const imgW = opts.logoImage.naturalWidth || opts.logoImage.width || 64;
            const imgH = opts.logoImage.naturalHeight || opts.logoImage.height || 64;
            const aspect = (imgW > 0 && imgH > 0) ? (imgW / imgH) : 1;
            const contentMax = (shape === "diamond" || shape === "hexagon" || shape === "shield")
                ? innerClip * 0.72
                : innerClip * 0.84;
            let drawW = contentMax;
            let drawH = contentMax;
            if (aspect > 1) drawH = contentMax / aspect;
            else if (aspect < 1) drawW = contentMax * aspect;

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(opts.logoImage, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
        } else {
            ctx.fillStyle = opts.logoBorder ? (opts.logoBorderColor || "#0284C7") : "#64748B";
            ctx.fillRect(cx - 11, cy - 12, 22, 24);
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(cx - 7, cy - 8, 5, 4);
            ctx.fillRect(cx + 2, cy - 8, 5, 4);
            ctx.fillRect(cx - 7, cy - 1, 5, 4);
            ctx.fillRect(cx + 2, cy - 1, 5, 4);
            ctx.fillRect(cx - 3, cy + 5, 6, 7);
        }
        ctx.restore();

        ctx.strokeStyle = opts.logoBorder ? (opts.logoBorderColor || "#0284C7") : "#CBD5E1";
        ctx.lineWidth = opts.logoBorder ? lw : 2;
        ctx.lineJoin = "round";
        traceLogoShapeCanvas(ctx, cx, cy, opts.logoBorder ? (outerSize - lw / 2) : (outerSize - 1), shape);
        ctx.stroke();
        ctx.restore();
    }

    NS.renderer = {
        computeContrastRatio,
        computeLayout,
        renderToCanvas,
        renderToSvg,
        renderLogoThumbnail
    };
})(window);
