// =====================================================================
// 1. 240-SWATCH CURATED LIBRARY (12 COLOR FAMILIES x 20 SWATCHES = 240)
// =====================================================================
const NAMED_COLORS_REF = [
    // 1. แม่สี & มาตรฐานงานพิมพ์ (20)
    {name: 'แดงแม่สี (RYB Red)', hex: '#E63946', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 3020', pantone: 'PMS 185 C'},
    {name: 'เหลืองแม่สี (RYB Yellow)', hex: '#FACC15', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 1023', pantone: 'PMS 109 C'},
    {name: 'น้ำเงินแม่สี (RYB Blue)', hex: '#1D4ED8', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 5002', pantone: 'PMS 2728 C'},
    {name: 'แดงแสง (RGB Red)', hex: '#FF0000', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 3024', pantone: 'PMS Red 032 C'},
    {name: 'เขียวแสง (RGB Green)', hex: '#00FF00', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 6038', pantone: 'PMS 802 C'},
    {name: 'น้ำเงินแสง (RGB Blue)', hex: '#0000FF', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 5005', pantone: 'PMS Blue 072 C'},
    {name: 'ฟ้าไซแอนพิมพ์ (CMYK Cyan)', hex: '#00FFFF', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 5012', pantone: 'PMS Process Cyan C'},
    {name: 'บานเย็นพิมพ์ (CMYK Magenta)', hex: '#FF00FF', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 4010', pantone: 'PMS Process Magenta C'},
    {name: 'เหลืองพิมพ์ (CMYK Yellow)', hex: '#FFFF00', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 1016', pantone: 'PMS Process Yellow C'},
    {name: 'ดำหมึกพิมพ์แท้ (100K Black)', hex: '#18181B', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 9005', pantone: 'PMS Process Black C'},
    {name: 'ดำเข้มงานพิมพ์ (Rich Black)', hex: '#09090B', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 9011', pantone: 'PMS Black 6 C'},
    {name: 'ขาวบริสุทธิ์งานพิมพ์ (Pure White)', hex: '#FFFFFF', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 9016', pantone: 'PMS White'},
    {name: 'แดงคริมสันสด (Vivid Crimson)', hex: '#E11D48', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 3027', pantone: 'PMS 199 C'},
    {name: 'ส้มสดมาตรฐาน (Vivid Orange)', hex: '#F97316', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 2009', pantone: 'PMS Orange 021 C'},
    {name: 'เขียวมรกตสด (Vivid Emerald)', hex: '#10B981', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 6024', pantone: 'PMS 3395 C'},
    {name: 'น้ำเงินรอยัลสด (Vivid Royal Blue)', hex: '#2563EB', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 5015', pantone: 'PMS 285 C'},
    {name: 'ม่วงไวโอเล็ตสด (Vivid Violet)', hex: '#8B5CF6', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 4005', pantone: 'PMS 2665 C'},
    {name: 'เทากลางอ้างอิง (18% Neutral Grey)', hex: '#808080', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 7037', pantone: 'PMS Cool Gray 8 C'},
    {name: 'ทองเมทัลลิกมาตรฐาน (Metallic Gold)', hex: '#D4AF37', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 1036', pantone: 'PMS 871 C'},
    {name: 'เงินเมทัลลิกมาตรฐาน (Metallic Silver)', hex: '#C0C0C0', category: 'แม่สี & มาตรฐานงานพิมพ์', ral: 'RAL 9006', pantone: 'PMS 877 C'},

    // 2. โทนแดง & เบอร์กันดี (20)
    {name: 'แดงสการ์เล็ต (Scarlet Red)', hex: '#EF4444', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงชาด (Vermilion Red)', hex: '#DC2626', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงคาร์ไมน์ (Carmine Red)', hex: '#B91C1C', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงเชอร์รี (Cherry Red)', hex: '#BE123C', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงทับทิม (Ruby Red)', hex: '#9F1239', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงเบอร์กันดี (Deep Burgundy)', hex: '#881337', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงไวน์มารูน (Wine Maroon)', hex: '#7F1D1D', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงเลือดหมูเข้ม (Oxblood Red)', hex: '#5C1111', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงอิฐ (Brick Red)', hex: '#991B1B', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงราสป์เบอร์รี (Raspberry Red)', hex: '#D61F48', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงสตรอว์เบอร์รี (Strawberry Red)', hex: '#F43F5E', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงแตงโม (Watermelon Red)', hex: '#FB7185', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงสนิมเหล็ก (Iron Oxide Red)', hex: '#8B261D', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงมะฮอกกานี (Mahogany Red)', hex: '#6B1D1D', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงปาปริก้า (Paprika Red)', hex: '#C83E37', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงกุหลาบเข้ม (Deep Rose Red)', hex: '#9E1B32', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงแครนเบอร์รี (Cranberry Red)', hex: '#9E003A', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงโกเมนเข้ม (Dark Garnet)', hex: '#640D14', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงป๊อปปี้ (Poppy Red)', hex: '#E32636', category: 'โทนแดง & เบอร์กันดี'},
    {name: 'แดงคาร์เนเลียน (Carnelian Red)', hex: '#B31B1B', category: 'โทนแดง & เบอร์กันดี'},

    // 3. โทนชมพู & กุหลาบ (20)
    {name: 'ชมพูช็อกกิ้งพิงก์ (Shocking Pink)', hex: '#EC4899', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูบานเย็นเข้ม (Deep Magenta)', hex: '#DB2777', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูฟูเชีย (Fuchsia Pink)', hex: '#D946EF', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูกุหลาบ (Rose Pink)', hex: '#F472B6', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูฟลามิงโก (Flamingo Pink)', hex: '#F984A9', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูซากุระ (Sakura Pink)', hex: '#F9A8D4', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูเบบี้พิงก์ (Baby Pink)', hex: '#FBCFE8', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูพาสเทลอ่อน (Pastel Blush)', hex: '#FCE7F3', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูกะปิ (Dusty Rose)', hex: '#C08081', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูกะปิเข้ม (Deep Dusty Rose)', hex: '#9D5C63', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูนู้ดอุ่น (Warm Nude Pink)', hex: '#E6B8B7', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูแซลมอน (Salmon Pink)', hex: '#FA8072', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูคาร์เนชัน (Carnation Pink)', hex: '#FFA6C9', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูพีโอนี (Peony Pink)', hex: '#DE5D83', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูเบอร์รี (Berry Pink)', hex: '#BE185D', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูมัลเบอร์รี (Mulberry Pink)', hex: '#831843', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูโมแรนดี (Morandi Pink)', hex: '#D8A7B1', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูคอตตอนแคนดี (Cotton Candy)', hex: '#FFBCD9', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูกุหลาบโบราณ (Antique Rose)', hex: '#B56576', category: 'โทนชมพู & กุหลาบ'},
    {name: 'ชมพูอมส้มโรสโกลด์ (Rose Gold Blush)', hex: '#E0A99A', category: 'โทนชมพู & กุหลาบ'},

    // 4. โทนส้ม & คอรัล (20)
    {name: 'ส้มแสด (Tangerine)', hex: '#EA580C', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มแมนดาริน (Mandarin Orange)', hex: '#FB923C', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มแครอท (Carrot Orange)', hex: '#ED7D31', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มฟักทอง (Pumpkin Orange)', hex: '#D95D1E', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มอิฐดินเผา (Terracotta)', hex: '#C2410C', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มสนิม (Burnt Orange)', hex: '#9A3412', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มปะการังสด (Vibrant Coral)', hex: '#FF6F61', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มปะการังอ่อน (Soft Coral)', hex: '#FDA4AF', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มพีช (Peach)', hex: '#FDBA74', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มพีชละมุน (Soft Peach)', hex: '#FED7AA', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มแอปริคอต (Apricot)', hex: '#FFEDD5', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มแคนตาลูป (Cantaloupe)', hex: '#FFA07A', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มมะละกอ (Papaya Orange)', hex: '#FF9E6D', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มทองแดง (Copper Orange)', hex: '#B85D19', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มอำพันเข้ม (Deep Amber)', hex: '#B45309', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มน้ำผึ้ง (Honey Orange)', hex: '#E07A22', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มมาริโกลด์ (Marigold Orange)', hex: '#F28500', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มลูกพลับ (Persimmon)', hex: '#EC5800', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มพีชตุ่น (Muted Apricot)', hex: '#DFB29B', category: 'โทนส้ม & คอรัล'},
    {name: 'ส้มเซียนน่าเผา (Burnt Sienna)', hex: '#E97451', category: 'โทนส้ม & คอรัล'},

    // 5. โทนเหลือง & ทองคำ (20)
    {name: 'เหลืองเลมอน (Lemon Yellow)', hex: '#FEF08A', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองคานารี (Canary Yellow)', hex: '#FDE047', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองดอกทานตะวัน (Sunflower)', hex: '#F59E0B', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองบุษราคัม (Topaz Gold)', hex: '#EAB308', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองอำพัน (Warm Amber)', hex: '#D97706', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองมัสตาร์ด (Warm Mustard)', hex: '#CA8A04', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองมัสตาร์ดเข้ม (Dark Mustard)', hex: '#A16207', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองดินเหลือง (Yellow Ochre)', hex: '#CC7722', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองหญ้าฝรั่น (Saffron Yellow)', hex: '#F4C430', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองข้าวโพด (Corn Yellow)', hex: '#FBEC5D', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองบัตเตอร์ครีม (Buttercream)', hex: '#FEF9C3', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองครีมวานิลลา (Vanilla Cream)', hex: '#FFFBEB', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองแชมเปญอ่อน (Pale Champagne)', hex: '#F7E7CE', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองทองอร่าม (Marigold Gold)', hex: '#EAA221', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองกล้วยหอม (Banana Pastel)', hex: '#FAE7B5', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองขมิ้น (Turmeric Gold)', hex: '#D49B1A', category: 'โทนเหลือง & ทองคำ'},
    {name: 'ทองแชมเปญเข้ม (Champagne Gold)', hex: '#E6C98C', category: 'โทนเหลือง & ทองคำ'},
    {name: 'ทองเหลืองโบราณ (Antique Brass)', hex: '#996515', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองครีมตุ่น (Muted Cream)', hex: '#E3D5B8', category: 'โทนเหลือง & ทองคำ'},
    {name: 'เหลืองดอกแดนดิไลออน (Dandelion)', hex: '#FED85D', category: 'โทนเหลือง & ทองคำ'},

    // 6. โทนเขียวใบไม้ & มรกต (20)
    {name: 'เขียวมรกต (Emerald Forest)', hex: '#059669', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวหยก (Jade Green)', hex: '#00A86B', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวใบไม้ธรรมชาติ (Natural Leaf Green)', hex: '#16A34A', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวเคลลี (Kelly Green)', hex: '#22C55E', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวแอปเปิล (Apple Green)', hex: '#4ADE80', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวมิ้นต์สด (Fresh Mint)', hex: '#34D399', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวมิ้นต์พาสเทล (Pastel Mint)', hex: '#A7F3D0', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวมิ้นต์น้ำแข็ง (Ice Mint)', hex: '#D1FAE5', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวป่าสน (Forest Green)', hex: '#15803D', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวป่าสนเข้ม (Deep Forest Green)', hex: '#14532D', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวฮันเตอร์ (Hunter Green)', hex: '#1B4D3E', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวสนไซเปรส (Cypress Green)', hex: '#065F46', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวมาลาไคต์ (Malachite Green)', hex: '#0BDA51', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวใบเตย (Pandan Green)', hex: '#3B7A57', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวซีโฟม (Seafoam Green)', hex: '#93E9BE', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวยูคาลิปตัส (Eucalyptus Green)', hex: '#44D7A8', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวโคลเวอร์ (Shamrock Green)', hex: '#009E60', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวสนบริติช (British Racing Green)', hex: '#004225', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวศิลาดล (Celadon Green)', hex: '#ACE1AF', category: 'โทนเขียวใบไม้ & มรกต'},
    {name: 'เขียวสเปียร์มิ้นต์ (Spearmint)', hex: '#45B08C', category: 'โทนเขียวใบไม้ & มรกต'},

    // 7. โทนเขียวมะกอก & เอิร์ธกรีน (20)
    {name: 'เขียวมะนาว (Electric Lime)', hex: '#84CC16', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวชาร์ทรูส (Chartreuse)', hex: '#A3E635', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวพิสตาชิโอ (Pistachio)', hex: '#BBF7D0', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวลูกแพร์ (Pear Green)', hex: '#D9F99D', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวมะกอก (Olive Leaf)', hex: '#65A30D', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวมะกอกเข้ม (Dark Olive)', hex: '#3F6212', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวมอส (Moss Green)', hex: '#4D7C0F', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวเสจ (Sage Green)', hex: '#6B8E78', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวเสจอ่อน (Soft Sage)', hex: '#9CAF88', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวขี้ม้า (Army Olive)', hex: '#4B5320', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวอะโวคาโด (Avocado Green)', hex: '#568203', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวมัทฉะ (Matcha Green)', hex: '#74A12E', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวเฟิร์น (Fern Green)', hex: '#4F7942', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวอาร์ติโชก (Artichoke Green)', hex: '#8F9779', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวมะกอกหม่น (Muted Olive)', hex: '#708238', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวไพร (Deep Pine Moss)', hex: '#2D3B1E', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวตุ่นยูคาลิปตัส (Dusty Eucalyptus)', hex: '#95A792', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวมิ้นต์ตุ่น (Muted Celadon)', hex: '#A3B899', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวใบลอเรล (Laurel Green)', hex: '#A9BA9D', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},
    {name: 'เขียวสับปะรด (Sap Green)', hex: '#507D2A', category: 'โทนเขียวมะกอก & เอิร์ธกรีน'},

    // 8. โทนฟ้าอควา & เทอร์ควอยซ์ (20)
    {name: 'ฟ้าเทอร์ควอยซ์ (Turquoise)', hex: '#06B6D4', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าอควาสด (Vivid Aqua)', hex: '#22D3EE', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าทิฟฟานี (Tiffany Blue)', hex: '#0ABAB5', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าน้ำแข็งอควา (Aqua Ice Blue)', hex: '#99F6E4', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าคริสตัล (Crystal Mist)', hex: '#CFFAFE', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'เขียวน้ำทะเล (Ocean Teal)', hex: '#0D9488', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'เขียวหัวเป็ดเข้ม (Deep Teal)', hex: '#115E59', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'เขียวเป็ดน้ำลึก (Dark Petrol Teal)', hex: '#134E4A', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าเซอร์รูเลียน (Cerulean Blue)', hex: '#0284C7', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าสกายบลู (Sky Blue)', hex: '#38BDF8', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าเบบี้บลู (Sky Baby Blue)', hex: '#BAE6FD', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าไอซ์บลู (Ice Blue)', hex: '#E0F2FE', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าแปซิฟิก (Pacific Blue)', hex: '#009DC4', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าลากูน (Lagoon Blue)', hex: '#2DD4BF', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าโรบินเอ้ก (Robin Egg Blue)', hex: '#00CCCC', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าพีค็อก (Peacock Blue)', hex: '#005F69', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าอะความารีน (Aquamarine)', hex: '#7FFFD4', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าแคริบเบียน (Caribbean Blue)', hex: '#1AC1DD', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้าอมเทาหมอก (Misty Slate Blue)', hex: '#8E9AAF', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},
    {name: 'ฟ้ากลาเซียร์ (Glacier Blue)', hex: '#78B1BF', category: 'โทนฟ้าอควา & เทอร์ควอยซ์'},

    // 9. โทนน้ำเงิน & คราม (20)
    {name: 'น้ำเงินคอร์นฟลาวเวอร์ (Cornflower Blue)', hex: '#4E7AE6', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินรอยัลบลู (Royal Blue)', hex: '#1D4ED8', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินโคบอลต์ (Cobalt Blue)', hex: '#0047AB', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินไพลิน (Sapphire Blue)', hex: '#0F52BA', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินอัลตร้ามารีน (Ultramarine)', hex: '#120A8F', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินอาซูร์ (Azure Blue)', hex: '#007FFF', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินเดนิม (Denim Blue)', hex: '#1560BD', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินสตีล (Steel Blue)', hex: '#4682B4', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินเพอริวิงเคิล (Periwinkle)', hex: '#8E9BFF', category: 'โทนน้ำเงิน & คราม'},
    {name: 'ฟ้าพาวเดอร์บลู (Powder Blue)', hex: '#93C5FD', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินโคบอลต์ลึก (Deep Cobalt)', hex: '#1E3A8A', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินกรมท่า (Midnight Navy)', hex: '#1E293B', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินปรัสเซียน (Prussian Blue)', hex: '#0F294A', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินออกซ์ฟอร์ด (Oxford Navy)', hex: '#002147', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินครามเข้ม (Deep Indigo Blue)', hex: '#1E1B4B', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินหม่นสเลท (Muted Slate Blue)', hex: '#475569', category: 'โทนน้ำเงิน & คราม'},
    {name: 'ฟ้าเดนิมตุ่น (Dusty Denim)', hex: '#6C809A', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินอียิปต์ (Egyptian Blue)', hex: '#1034A6', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินลาพิส (Lapis Lazuli)', hex: '#26619C', category: 'โทนน้ำเงิน & คราม'},
    {name: 'น้ำเงินเทาเข้ม (Dark Slate Indigo)', hex: '#3D4856', category: 'โทนน้ำเงิน & คราม'},

    // 10. โทนม่วง & พลัม (20)
    {name: 'ม่วงอเมทิสต์ (Amethyst Violet)', hex: '#834BB1', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงไวโอเล็ต (Royal Violet)', hex: '#7C3AED', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงออร์คิด (Orchid Purple)', hex: '#DA70D6', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงลาเวนเดอร์ (Soft Lavender)', hex: '#C4B5FD', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงไลแลค (Pastel Lilac)', hex: '#DDD6FE', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงวิสทีเรีย (Wisteria Purple)', hex: '#C9A0DC', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงไอริส (Iris Purple)', hex: '#5A4FCF', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงอินดิโก (Deep Indigo)', hex: '#312E81', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงองุ่นเข้ม (Deep Grape)', hex: '#7E4491', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงพลัม (Plum Purple)', hex: '#8E4585', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงเปลือกมังคุด (Deep Eggplant Plum)', hex: '#581C87', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงออบอร์จีน (Aubergine)', hex: '#3B0764', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงบอยเซนเบอร์รี (Boysenberry)', hex: '#873260', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงเฮลิโอโทรป (Heliotrope)', hex: '#DF73FF', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงองุ่นแดง (Concord Grape)', hex: '#6B21A8', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงอมน้ำเงินเข้ม (Byzantium Purple)', hex: '#4C1D95', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงกะปิตุ่น (Muted Mauve)', hex: '#9F8189', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงตุ่นลาเวนเดอร์ (Dusty Lavender)', hex: '#A69CAC', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงมัลเบอร์รีเข้ม (Dark Mulberry)', hex: '#4A0E4E', category: 'โทนม่วง & พลัม'},
    {name: 'ม่วงดอกไฮยาซินธ์ (Hyacinth Purple)', hex: '#6A5ACD', category: 'โทนม่วง & พลัม'},

    // 11. โทนน้ำตาล & สกินโทน (20)
    {name: 'เบจลินิน (Natural Linen)', hex: '#E7DFD5', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'ทรายอุ่น (Warm Sand)', hex: '#D6C7B2', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลกากี (Khaki Tan)', hex: '#C3B091', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลอูฐ (Camel Brown)', hex: '#C19A6B', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลคาราเมล (Caramel)', hex: '#92400E', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลชินนามอน (Cinnamon)', hex: '#7B3F00', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลไม้สัก (Teak Wood)', hex: '#8B5A2B', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลเชสต์นัท (Chestnut)', hex: '#954535', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลเฮเซลนัท (Hazelnut)', hex: '#A67B5B', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลมอคค่า (Mocha Brown)', hex: '#6F4E37', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลกาแฟคั่ว (Roasted Coffee)', hex: '#5C4033', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลโกโก้ (Cocoa Brown)', hex: '#4E3524', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลช็อกโกแลตเข้ม (Dark Chocolate)', hex: '#3E2723', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'น้ำตาลเอสเพรสโซ (Espresso)', hex: '#291D18', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'ผิวขาวพอร์ซเลน (Porcelain Fair)', hex: '#FDEEE6', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'ผิวขาวธรรมชาติ (Natural Fair)', hex: '#F3CBB2', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'ผิวปานกลางธรรมชาติ (Medium Neutral)', hex: '#DFB18B', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'ผิวสีน้ำผึ้ง (Honey Tan)', hex: '#C68B59', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'ผิวสีอัลมอนด์ (Almond Deep)', hex: '#8D5524', category: 'โทนน้ำตาล & สกินโทน'},
    {name: 'ผิวน้ำตาลเข้ม (Deep Mahogany Skin)', hex: '#593118', category: 'โทนน้ำตาล & สกินโทน'},

    // 12. โทนขาว เทา ดำ (20)
    {name: 'ขาวมณี (Pearl Alabaster)', hex: '#F8FAFC', category: 'โทนขาว เทา ดำ'},
    {name: 'ขาวนวลไอวอรี (Warm Ivory)', hex: '#FAF8F5', category: 'โทนขาว เทา ดำ'},
    {name: 'ขาวควันบุหรี่ (Smoke White)', hex: '#F3F4F6', category: 'โทนขาว เทา ดำ'},
    {name: 'ขาวแพลตินัม (Platinum White)', hex: '#E5E4E2', category: 'โทนขาว เทา ดำ'},
    {name: 'เทา 10% (10% Cool Grey)', hex: '#E5E7EB', category: 'โทนขาว เทา ดำ'},
    {name: 'เทา 20% (20% Fog Grey)', hex: '#CBD5E1', category: 'โทนขาว เทา ดำ'},
    {name: 'เทา 30% (30% Silver Ash)', hex: '#B0B7C3', category: 'โทนขาว เทา ดำ'},
    {name: 'เทาอุ่นสโตน (Warm Stone Grey)', hex: '#A8A29E', category: 'โทนขาว เทา ดำ'},
    {name: 'เทาเกรจ (Warm Greige)', hex: '#CFC9C2', category: 'โทนขาว เทา ดำ'},
    {name: 'เทา 45% (Neutral Medium Grey)', hex: '#9CA3AF', category: 'โทนขาว เทา ดำ'},
    {name: 'เทาอมเขียวเสจ (Sage Grey)', hex: '#9DA39A', category: 'โทนขาว เทา ดำ'},
    {name: 'น้ำตาลเทาโทป (Warm Taupe)', hex: '#8B8589', category: 'โทนขาว เทา ดำ'},
    {name: 'เทา 55% (Pewter Grey)', hex: '#78716C', category: 'โทนขาว เทา ดำ'},
    {name: 'เทา 65% (Slate Grey)', hex: '#64748B', category: 'โทนขาว เทา ดำ'},
    {name: 'เทาไทเทเนียม (Titanium Gunmetal)', hex: '#52525B', category: 'โทนขาว เทา ดำ'},
    {name: 'เทา 75% (Graphite Grey)', hex: '#4B5563', category: 'โทนขาว เทา ดำ'},
    {name: 'เทาชาร์โคล (Charcoal Slate)', hex: '#334155', category: 'โทนขาว เทา ดำ'},
    {name: 'ดำถ่านไม้ (Charcoal Black)', hex: '#27272A', category: 'โทนขาว เทา ดำ'},
    {name: 'ดำออบซิเดียน (Obsidian Ink)', hex: '#0F172A', category: 'โทนขาว เทา ดำ'},
    {name: 'ดำสนิท (Pure Black)', hex: '#000000', category: 'โทนขาว เทา ดำ'}
];

const SAMPLE_CATEGORIES = [
    'ทั้งหมด',
    'แม่สี & มาตรฐานงานพิมพ์',
    'โทนแดง & เบอร์กันดี',
    'โทนชมพู & กุหลาบ',
    'โทนส้ม & คอรัล',
    'โทนเหลือง & ทองคำ',
    'โทนเขียวใบไม้ & มรกต',
    'โทนเขียวมะกอก & เอิร์ธกรีน',
    'โทนฟ้าอควา & เทอร์ควอยซ์',
    'โทนน้ำเงิน & คราม',
    'โทนม่วง & พลัม',
    'โทนน้ำตาล & สกินโทน',
    'โทนขาว เทา ดำ'
];

// =====================================================================
// 2. ALL 12 COLOR SYSTEMS METADATA
// =====================================================================
const COLOR_FORMAT_META = {
    CMYK: {
        title: 'CMYK — Cyan, Magenta, Yellow, Key (Black)',
        desc: 'ระบบแม่สีหมึกพิมพ์ 4 สี สำหรับงานโรงพิมพ์ โบรชัวร์ บรรจุภัณฑ์ และสื่อสิ่งพิมพ์ทุกชนิด (ค่าเริ่มต้น)',
        supportsScale: true,
        channels: [
            {key: 'c', labelPct: 'C (%)', labelDec: 'C (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'm', labelPct: 'M (%)', labelDec: 'M (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'y', labelPct: 'Y (%)', labelDec: 'Y (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'k', labelPct: 'K (%)', labelDec: 'K (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true}
        ]
    },
    RGB: {
        title: 'RGB — Red, Green, Blue',
        desc: 'ระบบแม่สีของแสงหน้าจอคอมพิวเตอร์และมือถือ (โหมด % ใช้ 0–255 / โหมดทศนิยมใช้ 0.00–1.00)',
        supportsScale: true,
        channels: [
            {key: 'r', labelPct: 'R (0-255)', labelDec: 'R (0-1)', phPct: '0-255', phDec: '0.00-1', type: 'number', min: 0, maxPct: 255, maxDec: 1, isFractional: true},
            {key: 'g', labelPct: 'G (0-255)', labelDec: 'G (0-1)', phPct: '0-255', phDec: '0.00-1', type: 'number', min: 0, maxPct: 255, maxDec: 1, isFractional: true},
            {key: 'b', labelPct: 'B (0-255)', labelDec: 'B (0-1)', phPct: '0-255', phDec: '0.00-1', type: 'number', min: 0, maxPct: 255, maxDec: 1, isFractional: true}
        ]
    },
    HEX: {
        title: 'HEX — Hexadecimal Color Code',
        desc: 'รหัสสีฐานสิบหก 6 หลักสำหรับงานออกแบบเว็บไซต์ (HTML/CSS) และ UI ดิจิทัล',
        supportsScale: false,
        channels: [
            {key: 'hex', labelPct: 'HEX (6 หลัก)', labelDec: 'HEX (6 หลัก)', phPct: 'E11D48', phDec: 'E11D48', type: 'text', maxLength: 6}
        ]
    },
    HSL: {
        title: 'HSL — Hue, Saturation, Lightness',
        desc: 'แยกองค์ประกอบสีเป็น มุมสี (0–360°), ความสดของสี (S) และความสว่าง (L)',
        supportsScale: true,
        channels: [
            {key: 'h', labelPct: 'H (0-360°)', labelDec: 'H (0-360°)', phPct: '0-360', phDec: '0-360', type: 'number', min: 0, maxPct: 360, maxDec: 360, isFractional: false},
            {key: 's', labelPct: 'S (%)', labelDec: 'S (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'l', labelPct: 'L (%)', labelDec: 'L (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true}
        ]
    },
    HSV: {
        title: 'HSV / HSB — Hue, Saturation, Value',
        desc: 'ระบบสีมาตรฐานในโปรแกรมแต่งภาพและวาดรูปดิจิทัล เช่น Photoshop, Illustrator และ Procreate',
        supportsScale: true,
        channels: [
            {key: 'h', labelPct: 'H (0-360°)', labelDec: 'H (0-360°)', phPct: '0-360', phDec: '0-360', type: 'number', min: 0, maxPct: 360, maxDec: 360, isFractional: false},
            {key: 's', labelPct: 'S (%)', labelDec: 'S (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'v', labelPct: 'V (%)', labelDec: 'V (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true}
        ]
    },
    LAB: {
        title: 'CIE LAB — Perceptual Lightness & Opponent Axes',
        desc: 'ปริภูมิสีมาตรฐานอุตสาหกรรมที่ตรงกับการมองเห็นของดวงตามนุษย์ ใช้เทียบค่าความต่างสี Delta-E',
        supportsScale: true,
        channels: [
            {key: 'l', labelPct: 'L (%)', labelDec: 'L (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'a', labelPct: 'a (-128..127)', labelDec: 'a (-128..127)', phPct: '78', phDec: '78', type: 'number', min: -128, maxPct: 127, maxDec: 127, isFractional: false},
            {key: 'b', labelPct: 'b (-128..127)', labelDec: 'b (-128..127)', phPct: '32', phDec: '32', type: 'number', min: -128, maxPct: 127, maxDec: 127, isFractional: false}
        ]
    },
    LCH: {
        title: 'CIE LCH — Lightness, Chroma, Hue',
        desc: 'แปลงค่าจาก CIE LAB ให้อยู่ในรูปทรงกระบอก (ความสว่าง, ความอิ่มตัวสี Chroma, มุมสี)',
        supportsScale: true,
        channels: [
            {key: 'l', labelPct: 'L (%)', labelDec: 'L (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'c', labelPct: 'C (0-150)', labelDec: 'C (0-150)', phPct: '0-150', phDec: '0-150', type: 'number', min: 0, maxPct: 150, maxDec: 150, isFractional: false},
            {key: 'h', labelPct: 'H (0-360°)', labelDec: 'H (0-360°)', phPct: '0-360', phDec: '0-360', type: 'number', min: 0, maxPct: 360, maxDec: 360, isFractional: false}
        ]
    },
    OKLCH: {
        title: 'OKLCH — Modern CSS Wide-Gamut Color',
        desc: 'มาตรฐานสี CSS ยุคใหม่ล่าสุด รักษาความสว่างของสีให้สม่ำเสมอในทุกเฉด',
        supportsScale: true,
        channels: [
            {key: 'L', labelPct: 'L (%)', labelDec: 'L (0-1)', phPct: '0-100', phDec: '0.63', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'c', labelPct: 'C (0..0.4)', labelDec: 'C (0..0.4)', phPct: '0.24', phDec: '0.24', type: 'number', min: 0, maxPct: 0.4, maxDec: 0.4, isFractional: false},
            {key: 'h', labelPct: 'H (0-360°)', labelDec: 'H (0-360°)', phPct: '0-360', phDec: '0-360', type: 'number', min: 0, maxPct: 360, maxDec: 360, isFractional: false}
        ]
    },
    XYZ: {
        title: 'CIE 1931 XYZ — Master Tristimulus Color Space',
        desc: 'ปริภูมิสีอ้างอิงพื้นฐานทางวิทยาศาสตร์ของค่าแสง ใช้เป็นตัวกลางในการแปลงค่าระหว่างเครื่องวัดสี',
        supportsScale: true,
        channels: [
            {key: 'x', labelPct: 'X (%)', labelDec: 'X (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'y', labelPct: 'Y (%)', labelDec: 'Y (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'z', labelPct: 'Z (%)', labelDec: 'Z (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true}
        ]
    },
    RYB: {
        title: 'RYB — Red, Yellow, Blue (Artist Color Wheel)',
        desc: 'ระบบแม่สีงานจิตรกรรมและศิลปะ แดง-เหลือง-น้ำเงิน สำหรับผสมสีอะคริลิก สีน้ำมัน และสีน้ำ',
        supportsScale: true,
        channels: [
            {key: 'r', labelPct: 'R (%)', labelDec: 'R (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'y', labelPct: 'Y (%)', labelDec: 'Y (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true},
            {key: 'b', labelPct: 'B (%)', labelDec: 'B (0-1)', phPct: '0-100', phDec: '0.00-1', type: 'number', min: 0, maxPct: 100, maxDec: 1, isFractional: true}
        ]
    },
    RAL: {
        title: 'RAL Classic — European Industrial Color Standard',
        desc: 'มาตรฐานรหัสสีอุตสาหกรรมยุโรป (4 หลัก เช่น 3020, 5002, 9005) สำหรับสีพ่นอุตสาหกรรมและสถาปัตยกรรม',
        supportsScale: false,
        channels: [
            {key: 'ral', labelPct: 'รหัส RAL (เช่น 3020)', labelDec: 'รหัส RAL', phPct: '3020', phDec: '3020', type: 'text', maxLength: 12}
        ]
    },
    PANTONE: {
        title: 'PANTONE® Matching System (PMS Coated)',
        desc: 'ระบบเทียบสีมาตรฐานสากลสำหรับงานกราฟิก บรรจุภัณฑ์ และแฟชั่น (เช่น 185 C, 285 C, 109 C)',
        supportsScale: false,
        channels: [
            {key: 'pms', labelPct: 'รหัส PANTONE (เช่น 185 C)', labelDec: 'รหัส PANTONE', phPct: '185 C', phDec: '185 C', type: 'text', maxLength: 20}
        ]
    }
};

const RAL_LOOKUP = [
    {code: 'RAL 1016', hex: '#FFFF00'}, {code: 'RAL 1023', hex: '#FACC15'}, {code: 'RAL 1036', hex: '#D4AF37'},
    {code: 'RAL 2009', hex: '#F97316'}, {code: 'RAL 3020', hex: '#E63946'}, {code: 'RAL 3024', hex: '#FF0000'},
    {code: 'RAL 3027', hex: '#E11D48'}, {code: 'RAL 4005', hex: '#8B5CF6'}, {code: 'RAL 4010', hex: '#FF00FF'},
    {code: 'RAL 5002', hex: '#1D4ED8'}, {code: 'RAL 5005', hex: '#0000FF'}, {code: 'RAL 5012', hex: '#00FFFF'},
    {code: 'RAL 5015', hex: '#2563EB'}, {code: 'RAL 6024', hex: '#10B981'}, {code: 'RAL 6038', hex: '#00FF00'},
    {code: 'RAL 7037', hex: '#808080'}, {code: 'RAL 9005', hex: '#18181B'}, {code: 'RAL 9006', hex: '#C0C0C0'},
    {code: 'RAL 9011', hex: '#09090B'}, {code: 'RAL 9016', hex: '#FFFFFF'}
];

const PANTONE_LOOKUP = [
    {code: 'PMS 185 C', hex: '#E63946'}, {code: 'PMS 109 C', hex: '#FACC15'}, {code: 'PMS 2728 C', hex: '#1D4ED8'},
    {code: 'PMS Red 032 C', hex: '#FF0000'}, {code: 'PMS 802 C', hex: '#00FF00'}, {code: 'PMS Blue 072 C', hex: '#0000FF'},
    {code: 'PMS Process Cyan C', hex: '#00FFFF'}, {code: 'PMS Process Magenta C', hex: '#FF00FF'},
    {code: 'PMS Process Yellow C', hex: '#FFFF00'}, {code: 'PMS Process Black C', hex: '#18181B'},
    {code: 'PMS Black 6 C', hex: '#09090B'}, {code: 'PMS White', hex: '#FFFFFF'}, {code: 'PMS 199 C', hex: '#E11D48'},
    {code: 'PMS Orange 021 C', hex: '#F97316'}, {code: 'PMS 3395 C', hex: '#10B981'}, {code: 'PMS 285 C', hex: '#2563EB'},
    {code: 'PMS 2665 C', hex: '#8B5CF6'}, {code: 'PMS Cool Gray 8 C', hex: '#808080'},
    {code: 'PMS 871 C', hex: '#D4AF37'}, {code: 'PMS 877 C', hex: '#C0C0C0'}
];

