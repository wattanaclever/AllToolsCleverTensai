// =========================================================================
// CLEVERTENSAI — PDF/JS/NavbarPDF.js (Polished Luxury Portal Pill & Hub)
// =========================================================================
(function () {
    const currentFile = window.location.pathname.split("/").pop() || "HomePDF.html";

    // รายการเครื่องมือ PDF ทั้ง 6 โมดูล (อยู่ในโฟลเดอร์ /PDF/ เดียวกัน)
    const PDF_TOOLS_MENU = [
        {
            title: "Merge PDF",
            subtitle: "MERGE STUDIO",
            tag: "COMBINE",
            desc: "รวมไฟล์เอกสารหลายหน้าเข้าด้วยกันเป็นเล่มเดียวอย่างรวดเร็ว",
            url: "MergePDF.html",
            icon: "fa-solid fa-object-ungroup",
            accentHex: "#818CF8",       // Indigo / Violet
            accentRgb: "129, 140, 248"
        },
        {
            title: "Split PDF",
            subtitle: "SPLIT STUDIO",
            tag: "EXTRACT",
            desc: "แยกหน้าหรือตัดเลือกบางส่วนของเอกสาร PDF ตามช่วงที่ต้องการ",
            url: "SplitPDF.html",
            icon: "fa-solid fa-scissors",
            accentHex: "#FBBF24",       // Warm Amber
            accentRgb: "251, 191, 36"
        },
        {
            title: "Crop & Rotate PDF",
            subtitle: "CROP & ROTATE STUDIO",
            tag: "TRANSFORM",
            desc: "ตัดขอบ หมุนหน้าเอกสาร และปรับสัดส่วนแบบเรียลไทม์",
            url: "CropPDF.html",
            icon: "fa-solid fa-crop-simple",
            accentHex: "#2DD4BF",       // Teal / Cyan
            accentRgb: "45, 212, 191"
        },
        {
            title: "Edit PDF",
            subtitle: "EDIT STUDIO",
            tag: "ANNOTATE",
            desc: "เขียน วาด พิมพ์ข้อความ 34 ฟอนต์ และประทับตราบนหน้า PDF",
            url: "EditPDF.html",
            icon: "fa-solid fa-pen-to-square",
            accentHex: "#FB7185",       // Crimson Rose
            accentRgb: "251, 113, 133"
        },
        {
            title: "Compress PDF",
            subtitle: "COMPRESS STUDIO",
            tag: "OPTIMIZE",
            desc: "ลดขนาดไฟล์ PDF ให้ส่งง่ายพร้อมคงความคมชัดของตัวอักษร",
            url: "CompressPDF.html",
            icon: "fa-solid fa-file-zipper",
            accentHex: "#34D399",       // Emerald Green
            accentRgb: "52, 211, 153"
        },
        {
            title: "Convert to PDF",
            subtitle: "CONVERT STUDIO",
            tag: "SCAN & IMPORT",
            desc: "ถ่ายรูป สแกนเอกสาร และแปลงไฟล์ทุกประเภทให้เป็น PDF",
            url: "ConvertToPDF.html",
            icon: "fa-solid fa-file-import",
            accentHex: "#38BDF8",       // Sky Blue
            accentRgb: "56, 189, 248"
        }
    ];

    // ตรวจจับหน้าปัจจุบันเพื่อปรับ Brand, ไอคอน และปุ่มกลางอัตโนมัติ
    const isPdfHome = (currentFile === "HomePDF.html" || currentFile === "");
    const activeTool = PDF_TOOLS_MENU.find(t => t.url === currentFile);

    const navIcon = activeTool ? activeTool.icon : "fa-solid fa-file-pdf";
    const navSubtitle = activeTool ? activeTool.subtitle : "PDF STUDIO SUITE";
    const centerLabel = activeTool ? activeTool.title : "All PDF Tools";
    const centerIcon = activeTool ? activeTool.icon : "fa-solid fa-table-cells-large";
    const centerAccentHex = activeTool ? activeTool.accentHex : "#FB7185";

    // แทรก CSS ควบคุมสีพื้นหลังเข้ม แถบสีตัดระหว่างเมนู และปุ่ม Portal สไตล์พรีเมียม
    if (!document.getElementById("ct-navbar-pdf-style")) {
        const styleEl = document.createElement("style");
        styleEl.id = "ct-navbar-pdf-style";
        styleEl.textContent = `
            @keyframes ctLuxModalIn {
                from { opacity: 0; transform: translateY(10px) scale(0.985); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .ct-lux-navbar {
                background-color: #0B0E15 !important;
                border-bottom: 1px solid rgba(255, 255, 255, 0.1) !important;
                box-shadow: 0 4px 24px rgba(0, 0, 0, 0.35);
            }
            /* ปุ่ม Portal มุมขวาแบบมีมิติและลูกเล่นแสง Crimson */
            .ct-portal-btn {
                background: linear-gradient(145deg, #1A1F2E, #121622) !important;
                border: 1px solid rgba(255, 255, 255, 0.12) !important;
                box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 4px 14px rgba(0, 0, 0, 0.3);
                transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
            }
            .ct-portal-btn:hover {
                background: linear-gradient(145deg, #2B1520, #161B29) !important;
                border-color: rgba(225, 29, 72, 0.6) !important;
                box-shadow: 0 6px 20px -4px rgba(225, 29, 72, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.1);
                transform: translateY(-1px);
            }
            .ct-portal-icon-box {
                background: linear-gradient(135deg, rgba(225, 29, 72, 0.24), rgba(225, 29, 72, 0.08)) !important;
                border: 1px solid rgba(225, 29, 72, 0.38) !important;
                color: #FB7185 !important;
                transition: all 0.22s ease;
            }
            .ct-portal-btn:hover .ct-portal-icon-box {
                background: #E11D48 !important;
                border-color: #E11D48 !important;
                color: #FFFFFF !important;
                box-shadow: 0 0 14px rgba(225, 29, 72, 0.55);
            }

            .ct-lux-backdrop {
                background-color: rgba(5, 7, 11, 0.82) !important;
                backdrop-filter: blur(10px);
                -webkit-backdrop-filter: blur(10px);
            }
            .ct-lux-modal {
                animation: ctLuxModalIn 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                background-color: #0E121B !important;
                background-image:
                    radial-gradient(circle at 50% -10%, rgba(225, 29, 72, 0.16), transparent 55%),
                    radial-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 0) !important;
                background-size: 100% 100%, 22px 22px !important;
            }
            .ct-lux-modal::before,
            .ct-lux-modal::after {
                content: '';
                position: absolute;
                width: 14px;
                height: 14px;
                pointer-events: none;
                z-index: 20;
            }
            .ct-lux-modal::before {
                top: 14px;
                left: 14px;
                border-top: 2px solid rgba(225, 29, 72, 0.75);
                border-left: 2px solid rgba(225, 29, 72, 0.75);
                border-top-left-radius: 6px;
            }
            .ct-lux-modal::after {
                bottom: 14px;
                right: 14px;
                border-bottom: 2px solid rgba(225, 29, 72, 0.75);
                border-right: 2px solid rgba(225, 29, 72, 0.75);
                border-bottom-right-radius: 6px;
            }

            /* การ์ดเมนูแยกสีด้วย CSS Variables (--acc-color, --acc-rgb) */
            .ct-color-card {
                position: relative;
                overflow: hidden;
                background: linear-gradient(155deg, rgba(22, 28, 41, 0.96), rgba(14, 18, 28, 0.98)) !important;
                border: 1px solid rgba(var(--acc-rgb), 0.22) !important;
                transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s ease, box-shadow 0.22s ease, background 0.2s ease;
            }
            .ct-color-card::before {
                content: '';
                position: absolute;
                left: 0;
                top: 14px;
                bottom: 14px;
                width: 3.5px;
                border-radius: 0 4px 4px 0;
                background-color: var(--acc-color);
                opacity: 0.75;
                transition: top 0.2s ease, bottom 0.2s ease, opacity 0.2s ease, box-shadow 0.2s ease;
            }
            .ct-color-card:hover {
                transform: translateY(-3px);
                background: linear-gradient(145deg, rgba(var(--acc-rgb), 0.14), rgba(18, 23, 35, 0.98)) !important;
                border-color: rgba(var(--acc-rgb), 0.65) !important;
                box-shadow: 0 14px 30px -10px rgba(var(--acc-rgb), 0.32);
            }
            .ct-color-card:hover::before {
                top: 0;
                bottom: 0;
                opacity: 1;
                box-shadow: 0 0 12px var(--acc-color);
            }
            .ct-color-icon {
                background-color: rgba(var(--acc-rgb), 0.13) !important;
                border: 1px solid rgba(var(--acc-rgb), 0.32) !important;
                color: var(--acc-color) !important;
                transition: transform 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease;
            }
            .ct-color-card:hover .ct-color-icon {
                transform: scale(1.06);
                background-color: rgba(var(--acc-rgb), 0.22) !important;
                box-shadow: 0 0 18px rgba(var(--acc-rgb), 0.28);
            }
            .ct-color-tag {
                background-color: rgba(var(--acc-rgb), 0.12) !important;
                border: 1px solid rgba(var(--acc-rgb), 0.28) !important;
                color: var(--acc-color) !important;
            }

            /* สถานะการ์ดที่กำลังใช้งานอยู่ในหน้าปัจจุบัน */
            .ct-color-card.is-active {
                background: linear-gradient(145deg, rgba(var(--acc-rgb), 0.24), rgba(18, 23, 35, 0.98)) !important;
                border-color: var(--acc-color) !important;
                box-shadow: 0 14px 34px -10px rgba(var(--acc-rgb), 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.12);
            }
            .ct-color-card.is-active::before {
                top: 0;
                bottom: 0;
                width: 4px;
                opacity: 1;
                box-shadow: 0 0 14px var(--acc-color);
            }
            .ct-color-card.is-active .ct-color-icon {
                background-color: var(--acc-color) !important;
                color: #0B0E15 !important;
                border-color: transparent !important;
                box-shadow: 0 0 20px rgba(var(--acc-rgb), 0.5);
            }
            .ct-color-card.is-active .ct-color-tag {
                background-color: var(--acc-color) !important;
                color: #0B0E15 !important;
                border-color: transparent !important;
            }

            .ct-lux-scroll::-webkit-scrollbar { width: 6px; }
            .ct-lux-scroll::-webkit-scrollbar-track { background: transparent; }
            .ct-lux-scroll::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.16); border-radius: 999px; }
            .ct-lux-scroll::-webkit-scrollbar-thumb:hover { background: rgba(225, 29, 72, 0.8); }
        `;
        document.head.appendChild(styleEl);
    }

    // โครงสร้าง HTML ของ Fixed Top Navbar + Smart Spacer + Color-Coded PDF Modal Hub
    const navbarHtml = `
        <!-- Smart Spacer: ดันพื้นที่ด้านบนพอดี h-16 (64px) ป้องกัน Navbar ทับเนื้อหา -->
        <div class="h-16 w-full shrink-0" aria-hidden="true"></div>

        <!-- MINIMAL LUXURY FIXED TOP NAVBAR -->
        <nav class="ct-lux-navbar fixed top-0 inset-x-0 z-50 h-16 px-4 sm:px-7 flex items-center justify-between font-sans text-white">

            <!-- ฝั่งซ้าย: Dynamic Brand (คลิกกลับสู่ PDF Studio Home) -->
            <div class="flex items-center min-w-0">
                <a href="HomePDF.html" class="flex items-center gap-3 group shrink-0" title="กลับสู่หน้าหลัก PDF Studio Suite">
                    <div class="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 group-hover:border-rose-500 flex items-center justify-center text-base transition-all duration-300" style="color: ${centerAccentHex};">
                        <i class="${navIcon}"></i>
                    </div>
                    <div class="flex flex-col">
                        <span class="text-sm sm:text-[15px] font-bold tracking-[0.12em] leading-none text-white">
                            CLEVER<span class="text-rose-500">TENSAI</span>
                        </span>
                        <span class="font-mono text-[9px] text-gray-400 tracking-[0.22em] mt-1">
                            ${navSubtitle}
                        </span>
                    </div>
                </a>
            </div>

            <!-- ตรงกลาง: ปุ่มสลับเครื่องมือ PDF -->
            <div class="hidden sm:block absolute left-1/2 -translate-x-1/2">
                <button type="button" onclick="toggleNavPopup()"
                    class="px-5 py-2.5 bg-[#151A26] hover:bg-[#1E2536] border border-white/15 hover:border-rose-500/60 rounded-full font-semibold flex items-center gap-3 text-gray-100 transition-all duration-200 text-sm cursor-pointer shadow-[0_4px_20px_-4px_rgba(0,0,0,0.5)] group"
                    title="เปิดหน้าต่างเลือกเครื่องมือ (Ctrl+K)">
                    <i class="${centerIcon} text-sm transition-transform duration-200 group-hover:scale-110" style="color: ${centerAccentHex};"></i>
                    <span class="tracking-wide">${centerLabel}</span>
                    <span class="hidden lg:inline-block px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-[10px] text-gray-400">Ctrl+K</span>
                    <i class="fa-solid fa-chevron-down text-[11px] text-gray-400 group-hover:text-white transition-colors"></i>
                </button>
            </div>

            <!-- ฝั่งขวา: ปุ่ม Portal ดีไซน์มีมิติ (กล่องไอคอนแดง + ข้อความ 2 ระดับ + ลูกศร) -->
            <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="toggleNavPopup()"
                    class="sm:hidden px-3 py-2 bg-[#151A26] hover:bg-[#1E2536] border border-white/15 rounded-xl font-semibold flex items-center gap-2 text-gray-100 text-xs cursor-pointer transition-all">
                    <i class="fa-solid fa-table-cells-large text-rose-500"></i>
                    <span>Tools</span>
                </button>

                <a href="../index.html"
                    class="ct-portal-btn pl-2 pr-3 sm:pr-3.5 py-1.5 rounded-2xl flex items-center gap-2.5 group"
                    title="กลับสู่หน้าหลัก CLEVERTENSAI Portal">
                    <div class="ct-portal-icon-box w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center text-xs shrink-0">
                        <i class="fa-solid fa-house"></i>
                    </div>
                    <div class="flex flex-col text-left leading-none">
                        <span class="text-xs sm:text-[13px] font-bold tracking-wide text-gray-100 group-hover:text-white">
                            Portal
                        </span>
                        <span class="hidden md:inline font-mono text-[9px] text-gray-400 group-hover:text-rose-300 tracking-wider mt-0.5 transition-colors">
                            ALL APPS
                        </span>
                    </div>
                    <i class="fa-solid fa-arrow-up-right-from-square text-[10px] text-gray-500 group-hover:text-rose-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all ml-0.5"></i>
                </a>
            </div>
        </nav>

        <!-- JEWEL-TONED COLOR-CODED PDF STUDIO MODAL HUB -->
        <div id="navPopupModal" onclick="if (event.target === this) toggleNavPopup()"
            class="ct-lux-backdrop hidden fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6">
            <div class="ct-lux-modal border border-white/15 rounded-3xl w-[94vw] sm:w-[84vw] lg:w-[70vw] max-w-5xl max-h-[86dvh] shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85)] relative text-white font-sans flex flex-col overflow-hidden">

                <!-- แถบสี Crimson เรียบๆ ด้านบนสุด -->
                <div class="h-[2px] w-full shrink-0 bg-rose-500/55"></div>

                <!-- Header ของ Modal -->
                <div class="px-6 sm:px-10 py-5 sm:py-6 border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
                    <div class="flex items-center gap-4 min-w-0">
                        <div class="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-500 flex items-center justify-center text-xl shrink-0 shadow-[0_0_20px_rgba(225,29,72,0.2)]">
                            <i class="fa-solid fa-table-cells-large"></i>
                        </div>
                        <div class="min-w-0">
                            <div class="flex items-center gap-2">
                                <span class="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                                <span class="font-mono text-[11px] text-rose-400 uppercase tracking-[0.22em] font-semibold">
                                    CLEVERTENSAI &bull; PDF STUDIO SUITE
                                </span>
                            </div>
                            <h3 class="text-xl sm:text-2xl font-bold text-white tracking-wide mt-0.5 truncate">
                                เลือกเครื่องมือจัดการเอกสาร PDF
                            </h3>
                        </div>
                    </div>

                    <button type="button" onclick="toggleNavPopup()"
                        class="w-11 h-11 rounded-2xl bg-[#161C29] hover:bg-rose-500 border border-white/10 hover:border-rose-500 text-gray-300 hover:text-white flex items-center justify-center transition-all text-lg cursor-pointer shrink-0"
                        title="ปิดหน้าต่าง (ESC)">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>

                <!-- พื้นที่รายการเครื่องมือ PDF แยกสีชัดเจน -->
                <div class="overflow-y-auto ct-lux-scroll p-6 sm:p-10">
                    <div class="font-mono text-xs text-gray-400 uppercase tracking-widest font-semibold mb-4 flex items-center justify-between">
                        <span class="flex items-center gap-2">
                            <i class="fa-solid fa-file-pdf text-rose-500"></i>
                            <span>PDF WORKSPACE MODULES</span>
                        </span>
                        <span class="hidden sm:inline text-[11px] text-gray-500">COLOR-CODED WORKFLOW</span>
                    </div>
                    <div id="pdfToolsModalGrid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"></div>
                </div>
            </div>
        </div>
    `;

    // แสดงผลลงในหน้าเว็บ
    const container = document.getElementById("navbar-container");
    if (container) {
        container.innerHTML = navbarHtml;
    }

    // เรนเดอร์การ์ดเครื่องมือ PDF แบบแยกสีเฉพาะตัวใน Modal
    const pdfGrid = document.getElementById("pdfToolsModalGrid");
    if (pdfGrid) {
        const homeCard = isPdfHome ? "" : `
            <a href="HomePDF.html"
                style="--acc-color: #E2E8F0; --acc-rgb: 226, 232, 240;"
                class="ct-color-card p-6 rounded-2xl flex items-start gap-4 group">
                <div class="ct-color-icon w-12 h-12 rounded-2xl flex items-center justify-center text-lg shrink-0">
                    <i class="fa-solid fa-layer-group"></i>
                </div>
                <div class="min-w-0 flex-grow">
                    <div class="flex items-center justify-between gap-2">
                        <span class="font-bold text-base text-gray-100 group-hover:text-white tracking-wide truncate transition-colors">PDF Studio Home</span>
                        <span class="ct-color-tag px-2 py-0.5 rounded font-mono text-[9px] font-bold shrink-0">HUB</span>
                    </div>
                    <p class="text-xs sm:text-[13px] text-gray-400 group-hover:text-gray-300 mt-1.5 leading-relaxed transition-colors">กลับสู่หน้ารวมเครื่องมือ PDF ทั้งหมด</p>
                </div>
            </a>
        `;

        const toolCards = PDF_TOOLS_MENU.map(tool => {
            const isCurrent = (currentFile === tool.url);
            const activeClass = isCurrent ? "is-active" : "";
            const badgeText = isCurrent ? "ACTIVE" : tool.tag;
            const descText = isCurrent ? "กำลังใช้งานอยู่ในหน้านี้" : tool.desc;

            return `
                <a href="${tool.url}"
                    style="--acc-color: ${tool.accentHex}; --acc-rgb: ${tool.accentRgb};"
                    class="ct-color-card ${activeClass} p-6 rounded-2xl flex items-start gap-4 group">
                    <div class="ct-color-icon w-12 h-12 rounded-2xl flex items-center justify-center text-lg shrink-0">
                        <i class="${tool.icon}"></i>
                    </div>
                    <div class="min-w-0 flex-grow">
                        <div class="flex items-center justify-between gap-2">
                            <span class="font-bold text-base text-white tracking-wide truncate">${tool.title}</span>
                            <span class="ct-color-tag px-2 py-0.5 rounded font-mono text-[9px] font-bold shrink-0">${badgeText}</span>
                        </div>
                        <p class="text-xs sm:text-[13px] text-gray-300/90 group-hover:text-white mt-1.5 leading-relaxed transition-colors">${descText}</p>
                    </div>
                </a>
            `;
        }).join("");

        pdfGrid.innerHTML = homeCard + toolCards;
    }

    // ฟังก์ชันเปิด-ปิด Modal และรองรับคีย์ลัด ESC / Ctrl+K (⌘+K)
    window.toggleNavPopup = function () {
        const modal = document.getElementById("navPopupModal");
        if (modal) modal.classList.toggle("hidden");
    };

    window.addEventListener("keydown", e => {
        if (e.key === "Escape") {
            const navModal = document.getElementById("navPopupModal");
            if (navModal && !navModal.classList.contains("hidden")) {
                navModal.classList.add("hidden");
            }
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
            if (tag === "input" || tag === "textarea" || tag === "select") return;
            e.preventDefault();
            window.toggleNavPopup();
        }
    });
})();
