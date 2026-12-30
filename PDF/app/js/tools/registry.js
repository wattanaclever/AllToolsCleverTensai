/* ==========================================================================
   APP/JS/TOOLS/REGISTRY.JS — Central Tool Registry
   Defines display order and metadata lookup for all 6 integrated PDF studios.
   ========================================================================== */
(function (global) {
    "use strict";

    const NS = (global.PDFStudio = global.PDFStudio || {});
    NS.tools = NS.tools || {};

    const ORDER = ["edit", "merge", "split", "crop", "compress", "convert"];

    function list() {
        return ORDER.map((id) => NS.tools[id]).filter(Boolean);
    }

    function get(id) {
        return NS.tools[id] || NS.tools.edit;
    }

    NS.toolRegistry = {
        ORDER,
        list,
        get
    };
})(window);
