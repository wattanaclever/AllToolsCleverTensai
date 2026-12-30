/* ==========================================================================
   UNITCONVERTER -- 12-CATEGORY DATABASE (140+ UNITS) & CONVERSION MATH
   ========================================================================== */
(function (global) {
    'use strict';
    const NS = (global.UnitStudio = global.UnitStudio || {});

    const CONVERTER_CATEGORIES = [
        {
            id: 'length',
            code: 'LENGTH',
            name: 'ความยาว & ระยะทาง',
            icon: 'fa-solid fa-ruler-horizontal',
            keywords: ['ยาว', 'ระยะทาง', 'เมตร', 'เซนติเมตร', 'นิ้ว', 'ฟุต', 'หลา', 'ไมล์', 'วา', 'ศอก', 'คืบ', 'เส้น', 'โยชน์', 'กระเบียด', 'ไมครอน', 'นาโน', 'เดินเรือ', 'ปีแสง', 'ฟาทอม', 'มิล'],
            defaultFrom: 'cm',
            defaultTo: 'm',
            units: [
                { id: 'pm', name: 'พิโกเมตร', symbol: 'pm', factor: 1e-12, group: 'เมตริก', aliases: ['picometer'] },
                { id: 'nm', name: 'นาโนเมตร', symbol: 'nm', factor: 1e-9, group: 'เมตริก', aliases: ['nanometer'] },
                { id: 'um', name: 'ไมโครเมตร (ไมครอน)', symbol: 'µm', factor: 1e-6, group: 'เมตริก', aliases: ['micrometer', 'micron', 'ไมครอน'] },
                { id: 'mm', name: 'มิลลิเมตร', symbol: 'mm', factor: 0.001, group: 'เมตริก', aliases: ['millimeter', 'มิล'] },
                { id: 'cm', name: 'เซนติเมตร', symbol: 'cm', factor: 0.01, group: 'เมตริก', aliases: ['centimeter', 'ซม'] },
                { id: 'dm', name: 'เดซิเมตร', symbol: 'dm', factor: 0.1, group: 'เมตริก', aliases: ['decimeter'] },
                { id: 'm', name: 'เมตร', symbol: 'm', factor: 1, group: 'เมตริก', aliases: ['meter', 'metre'] },
                { id: 'km', name: 'กิโลเมตร', symbol: 'km', factor: 1000, group: 'เมตริก', aliases: ['kilometer', 'กม'] },
                { id: 'mil', name: 'มิล (1/1000 นิ้ว)', symbol: 'mil', factor: 0.0000254, group: 'วิศวกรรม / งานพิมพ์', aliases: ['thou'] },
                { id: 'in', name: 'นิ้ว', symbol: 'in', factor: 0.0254, group: 'อิมพีเรียล / US', aliases: ['inch', 'inches', 'นิ้วสากล'] },
                { id: 'ft', name: 'ฟุต', symbol: 'ft', factor: 0.3048, group: 'อิมพีเรียล / US', aliases: ['foot', 'feet'] },
                { id: 'yd', name: 'หลา', symbol: 'yd', factor: 0.9144, group: 'อิมพีเรียล / US', aliases: ['yard', 'yards'] },
                { id: 'fathom', name: 'ฟาทอม (6 ฟุต / วาเดินเรือ)', symbol: 'ftm', factor: 1.8288, group: 'เดินเรือ / การบิน', aliases: ['fathom'] },
                { id: 'mi', name: 'ไมล์', symbol: 'mi', factor: 1609.344, group: 'อิมพีเรียล / US', aliases: ['mile', 'miles'] },
                { id: 'nmi', name: 'ไมล์ทะเล (Nautical Mile)', symbol: 'nmi', factor: 1852, group: 'เดินเรือ / การบิน', aliases: ['nautical mile'] },
                { id: 'krabiat', name: 'กระเบียด (ไทย)', symbol: 'กระเบียด', factor: 0.005208333333333333, group: 'มาตราวัดไทย', aliases: ['ไทย'] },
                { id: 'nio_thai', name: 'นิ้วไทย (4 กระเบียด)', symbol: 'นิ้วไทย', factor: 0.020833333333333332, group: 'มาตราวัดไทย', aliases: ['นิ้วช่างไทย'] },
                { id: 'khuep', name: 'คืบ (12 นิ้วไทย)', symbol: 'คืบ', factor: 0.25, group: 'มาตราวัดไทย', aliases: ['span'] },
                { id: 'sok', name: 'ศอก (2 คืบ)', symbol: 'ศอก', factor: 0.5, group: 'มาตราวัดไทย', aliases: ['cubit'] },
                { id: 'wa', name: 'วา (4 ศอก)', symbol: 'วา', factor: 2, group: 'มาตราวัดไทย', aliases: ['wah'] },
                { id: 'sen', name: 'เส้น (20 วา)', symbol: 'เส้น', factor: 40, group: 'มาตราวัดไทย', aliases: ['sen'] },
                { id: 'yot', name: 'โยชน์ (400 เส้น)', symbol: 'โยชน์', factor: 16000, group: 'มาตราวัดไทย', aliases: ['yojana'] },
                { id: 'au', name: 'หน่วยดาราศาสตร์ (AU)', symbol: 'AU', factor: 149597870700, group: 'ดาราศาสตร์', aliases: ['astronomical unit'] },
                { id: 'ly', name: 'ปีแสง (Light Year)', symbol: 'ly', factor: 9460730472580800, group: 'ดาราศาสตร์', aliases: ['light year'] }
            ]
        },
        {
            id: 'weight',
            code: 'MASS',
            name: 'น้ำหนัก & มวล',
            icon: 'fa-solid fa-weight-hanging',
            keywords: ['น้ำหนัก', 'มวล', 'กรัม', 'กิโลกรัม', 'ปอนด์', 'ออนซ์', 'ตัน', 'ขีด', 'บาททอง', 'ทองคำแท่ง', 'สลึง', 'เฟื้อง', 'ชั่ง', 'หาบ', 'กะรัต', 'เกรน', 'สโตน'],
            defaultFrom: 'kg',
            defaultTo: 'g',
            units: [
                { id: 'ug', name: 'ไมโครกรัม', symbol: 'µg', factor: 1e-6, group: 'เมตริก', aliases: ['microgram', 'mcg'] },
                { id: 'mg', name: 'มิลลิกรัม', symbol: 'mg', factor: 0.001, group: 'เมตริก', aliases: ['milligram'] },
                { id: 'g', name: 'กรัม', symbol: 'g', factor: 1, group: 'เมตริก', aliases: ['gram', 'grams'] },
                { id: 'khit', name: 'ขีด (100 กรัม)', symbol: 'ขีด', factor: 100, group: 'ไทย / ตลาดสด', aliases: ['100g'] },
                { id: 'kg', name: 'กิโลกรัม', symbol: 'kg', factor: 1000, group: 'เมตริก', aliases: ['kilogram', 'กิโล', 'โล'] },
                { id: 'ton', name: 'ตันเมตริก (Metric Ton)', symbol: 't', factor: 1000000, group: 'เมตริก', aliases: ['tonne', 'ตัน'] },
                { id: 'sh_ton', name: 'ชอร์ตตัน (US Short Ton)', symbol: 'short ton', factor: 907184.74, group: 'อิมพีเรียล / US', aliases: ['us ton'] },
                { id: 'lt_ton', name: 'ลองตัน (UK Long Ton)', symbol: 'long ton', factor: 1016046.9088, group: 'อิมพีเรียล / US', aliases: ['imperial ton'] },
                { id: 'gr', name: 'เกรน (Grain)', symbol: 'gr', factor: 0.06479891, group: 'อิมพีเรียล / US', aliases: ['grain'] },
                { id: 'oz', name: 'ออนซ์ (Avoirdupois oz)', symbol: 'oz', factor: 28.349523125, group: 'อิมพีเรียล / US', aliases: ['ounce', 'ounces'] },
                { id: 'ozt', name: 'ทรอยออนซ์ (ทองคำสากล)', symbol: 'oz t', factor: 31.1034768, group: 'อัญมณี / ทองคำ', aliases: ['troy ounce'] },
                { id: 'lb', name: 'ปอนด์ (Pound)', symbol: 'lb', factor: 453.59237, group: 'อิมพีเรียล / US', aliases: ['pound', 'lbs'] },
                { id: 'st', name: 'สโตน (Stone UK)', symbol: 'st', factor: 6350.29318, group: 'อิมพีเรียล / US', aliases: ['stone'] },
                { id: 'ct', name: 'กะรัต (Carat เพชร/พลอย)', symbol: 'ct', factor: 0.2, group: 'อัญมณี / ทองคำ', aliases: ['carat', 'เพชร'] },
                { id: 'baht_gold', name: 'บาททองรูปพรรณ (~15.244 g)', symbol: 'บาททอง (รูปพรรณ)', factor: 15.244, group: 'มาตราชั่งตวงไทย', aliases: ['ทองรูปพรรณ', 'บาททอง', 'สร้อยทอง'] },
                { id: 'baht_bar', name: 'บาททองคำแท่ง (15.16 g)', symbol: 'บาททอง (แท่ง)', factor: 15.16, group: 'มาตราชั่งตวงไทย', aliases: ['ทองคำแท่ง', 'ทองแท่ง', 'สมาคมค้าทองคำ'] },
                { id: 'salueng', name: 'สลึง (1/4 บาททองรูปพรรณ)', symbol: 'สลึง', factor: 3.811, group: 'มาตราชั่งตวงไทย', aliases: ['salueng'] },
                { id: 'fueang', name: 'เฟื้อง (1/8 บาททองรูปพรรณ)', symbol: 'เฟื้อง', factor: 1.9055, group: 'มาตราชั่งตวงไทย', aliases: ['fueang'] },
                { id: 'chang', name: 'ชั่งไทย (80 บาท)', symbol: 'ชั่ง', factor: 1200, group: 'มาตราชั่งตวงไทย', aliases: ['chang'] },
                { id: 'hap', name: 'หาบไทย (50 ชั่ง)', symbol: 'หาบ', factor: 60000, group: 'มาตราชั่งตวงไทย', aliases: ['hap'] }
            ]
        },
        {
            id: 'area',
            code: 'AREA',
            name: 'พื้นที่ & ที่ดินไทย',
            icon: 'fa-solid fa-vector-square',
            keywords: ['พื้นที่', 'ที่ดิน', 'ไร่', 'งาน', 'ตารางวา', 'วา', 'ตารางเมตร', 'ตร.ม.', 'เฮกตาร์', 'เอเคอร์', 'ตารางฟุต', 'ตารางนิ้ว', 'อาร์', 'สึโบะ'],
            defaultFrom: 'rai',
            defaultTo: 'sqm',
            units: [
                { id: 'sqmm', name: 'ตารางมิลลิเมตร', symbol: 'mm²', factor: 1e-6, group: 'เมตริก', aliases: ['square millimeter'] },
                { id: 'sqcm', name: 'ตารางเซนติเมตร', symbol: 'cm²', factor: 1e-4, group: 'เมตริก', aliases: ['square centimeter', 'ตร.ซม.'] },
                { id: 'sqm', name: 'ตารางเมตร', symbol: 'm²', factor: 1, group: 'เมตริก', aliases: ['square meter', 'ตร.ม.', 'ตรม'] },
                { id: 'are', name: 'อาร์ (Are = 100 ตร.ม.)', symbol: 'a', factor: 100, group: 'เมตริก', aliases: ['are'] },
                { id: 'ha', name: 'เฮกตาร์ (Hectare)', symbol: 'ha', factor: 10000, group: 'เมตริก', aliases: ['hectare'] },
                { id: 'sqkm', name: 'ตารางกิโลเมตร', symbol: 'km²', factor: 1e6, group: 'เมตริก', aliases: ['square kilometer', 'ตร.กม.'] },
                { id: 'sqwa', name: 'ตารางวา', symbol: 'ตร.วา', factor: 4, group: 'มาตราวัดที่ดินไทย', aliases: ['square wah', 'วา', 'ตรวา'] },
                { id: 'ngan', name: 'งาน (100 ตารางวา)', symbol: 'งาน', factor: 400, group: 'มาตราวัดที่ดินไทย', aliases: ['ngan'] },
                { id: 'rai', name: 'ไร่ (4 งาน / 400 ตร.วา)', symbol: 'ไร่', factor: 1600, group: 'มาตราวัดที่ดินไทย', aliases: ['rai', 'ที่ดิน'] },
                { id: 'sqsen', name: 'ตารางเส้น (1,600 ตร.ม.)', symbol: 'ตร.เส้น', factor: 1600, group: 'มาตราวัดที่ดินไทย', aliases: ['square sen'] },
                { id: 'tsubo', name: 'สึโบะ (ญี่ปุ่น ~3.3058 ตร.ม.)', symbol: 'tsubo', factor: 3.305785124, group: 'ต่างประเทศ', aliases: ['japan area'] },
                { id: 'sqin', name: 'ตารางนิ้ว', symbol: 'in²', factor: 0.00064516, group: 'อิมพีเรียล / US', aliases: ['square inch', 'ตร.นิ้ว'] },
                { id: 'sqft', name: 'ตารางฟุต', symbol: 'ft²', factor: 0.09290304, group: 'อิมพีเรียล / US', aliases: ['square foot', 'ตร.ฟุต'] },
                { id: 'sqyd', name: 'ตารางหลา', symbol: 'yd²', factor: 0.83612736, group: 'อิมพีเรียล / US', aliases: ['square yard', 'ตร.หลา'] },
                { id: 'acre', name: 'เอเคอร์ (Acre)', symbol: 'ac', factor: 4046.8564224, group: 'อิมพีเรียล / US', aliases: ['acre', 'acres'] },
                { id: 'sqmi', name: 'ตารางไมล์', symbol: 'mi²', factor: 2589988.110336, group: 'อิมพีเรียล / US', aliases: ['square mile', 'ตร.ไมล์'] }
            ]
        },
        {
            id: 'volume',
            code: 'VOLUME',
            name: 'ปริมาตร & ความจุ',
            icon: 'fa-solid fa-flask',
            keywords: ['ปริมาตร', 'ความจุ', 'ลิตร', 'มิลลิลิตร', 'ซีซี', 'แกลลอน', 'ถ้วยตวง', 'ช้อนชา', 'ช้อนโต๊ะ', 'คิว', 'ลูกบาศก์เมตร', 'ถัง', 'เกวียน', 'ออนซ์ของเหลว'],
            defaultFrom: 'l',
            defaultTo: 'ml',
            units: [
                { id: 'ul', name: 'ไมโครลิตร', symbol: 'µL', factor: 1e-6, group: 'เมตริก', aliases: ['microliter'] },
                { id: 'ml', name: 'มิลลิลิตร / ซีซี (cc)', symbol: 'ml', factor: 0.001, group: 'เมตริก', aliases: ['milliliter', 'cc', 'ซีซี'] },
                { id: 'cl', name: 'เซนติลิตร', symbol: 'cL', factor: 0.01, group: 'เมตริก', aliases: ['centiliter'] },
                { id: 'dl', name: 'เดซิลิตร', symbol: 'dL', factor: 0.1, group: 'เมตริก', aliases: ['deciliter'] },
                { id: 'l', name: 'ลิตร', symbol: 'L', factor: 1, group: 'เมตริก', aliases: ['liter', 'litre'] },
                { id: 'm3', name: 'ลูกบาศก์เมตร (คิว)', symbol: 'm³', factor: 1000, group: 'เมตริก / ก่อสร้าง', aliases: ['cubic meter', 'คิว', 'ลบ.ม.'] },
                { id: 'tsp', name: 'ช้อนชา (Teaspoon)', symbol: 'tsp', factor: 0.00492892159375, group: 'ตวงอาหาร / เบเกอรี่', aliases: ['teaspoon', 'ช้อนชา'] },
                { id: 'tbsp', name: 'ช้อนโต๊ะ (Tablespoon)', symbol: 'tbsp', factor: 0.01478676478125, group: 'ตวงอาหาร / เบเกอรี่', aliases: ['tablespoon', 'ช้อนโต๊ะ'] },
                { id: 'floz_us', name: 'ออนซ์ของเหลว (US fl oz)', symbol: 'fl oz', factor: 0.0295735295625, group: 'ตวงอาหาร / เบเกอรี่', aliases: ['fluid ounce', 'fl oz'] },
                { id: 'floz_uk', name: 'ออนซ์ของเหลวอังกฤษ (UK fl oz)', symbol: 'UK fl oz', factor: 0.0284130625, group: 'อิมพีเรียล / UK', aliases: ['uk fluid ounce'] },
                { id: 'cup', name: 'ถ้วยตวง (US Cup)', symbol: 'cup', factor: 0.2365882365, group: 'ตวงอาหาร / เบเกอรี่', aliases: ['cup', 'ถ้วย'] },
                { id: 'pt_us', name: 'ไพนต์ (US Pint)', symbol: 'pt', factor: 0.473176473, group: 'อิมพีเรียล / US', aliases: ['pint'] },
                { id: 'pt_uk', name: 'ไพนต์อังกฤษ (UK Pint)', symbol: 'UK pt', factor: 0.56826125, group: 'อิมพีเรียล / UK', aliases: ['uk pint'] },
                { id: 'qt_us', name: 'ควอร์ต (US Quart)', symbol: 'qt', factor: 0.946352946, group: 'อิมพีเรียล / US', aliases: ['quart'] },
                { id: 'gal_us', name: 'แกลลอน (US Gallon)', symbol: 'gal US', factor: 3.785411784, group: 'อิมพีเรียล / US', aliases: ['gallon', 'แกลลอน'] },
                { id: 'gal_uk', name: 'แกลลอนอังกฤษ (UK Imperial)', symbol: 'gal UK', factor: 4.54609, group: 'อิมพีเรียล / UK', aliases: ['uk gallon'] },
                { id: 'bbl', name: 'บาร์เรลน้ำมัน (Oil Barrel)', symbol: 'bbl', factor: 158.987294928, group: 'อุตสาหกรรม', aliases: ['barrel', 'บาร์เรล'] },
                { id: 'thang', name: 'ถัง (ตวงข้าวไทย 20 ลิตร)', symbol: 'ถัง', factor: 20, group: 'มาตราตวงไทย', aliases: ['thang'] },
                { id: 'kwian', name: 'เกวียน (100 ถัง / 2,000 ลิตร)', symbol: 'เกวียน', factor: 2000, group: 'มาตราตวงไทย', aliases: ['kwian'] }
            ]
        },
        {
            id: 'temperature',
            code: 'TEMP',
            name: 'อุณหภูมิ',
            icon: 'fa-solid fa-temperature-half',
            keywords: ['อุณหภูมิ', 'องศา', 'เซลเซียส', 'ฟาเรนไฮต์', 'เคลวิน', 'แรงคิน', 'โรเมอร์', 'อากาศ', 'ความร้อน'],
            defaultFrom: 'c',
            defaultTo: 'f',
            isCustomFormula: true,
            units: [
                { id: 'c', name: 'องศาเซลเซียส', symbol: '°C', group: 'สากล', aliases: ['celsius', 'centigrade', 'องศา'] },
                { id: 'f', name: 'องศาฟาเรนไฮต์', symbol: '°F', group: 'US / อิมพีเรียล', aliases: ['fahrenheit'] },
                { id: 'k', name: 'เคลวิน (Kelvin)', symbol: 'K', group: 'วิทยาศาสตร์ SI', aliases: ['kelvin'] },
                { id: 'r', name: 'แรงคิน (Rankine)', symbol: '°R', group: 'วิศวกรรม', aliases: ['rankine'] },
                { id: 're', name: 'โรเมอร์ (Réaumur)', symbol: '°Ré', group: 'ประวัติศาสตร์ / อาหาร', aliases: ['reaumur'] }
            ]
        },
        {
            id: 'speed',
            code: 'SPEED',
            name: 'ความเร็ว',
            icon: 'fa-solid fa-gauge-high',
            keywords: ['ความเร็ว', 'กิโลเมตรต่อชั่วโมง', 'ไมล์ต่อชั่วโมง', 'เมตรต่อวินาที', 'นอต', 'มัค', 'ความเร็วแสง'],
            defaultFrom: 'kmh',
            defaultTo: 'mph',
            units: [
                { id: 'mms', name: 'มิลลิเมตรต่อวินาที', symbol: 'mm/s', factor: 0.001, group: 'เมตริก', aliases: ['millimeter per second'] },
                { id: 'cms', name: 'เซนติเมตรต่อวินาที', symbol: 'cm/s', factor: 0.01, group: 'เมตริก', aliases: ['centimeter per second'] },
                { id: 'ms', name: 'เมตรต่อวินาที', symbol: 'm/s', factor: 1, group: 'SI / วิทยาศาสตร์', aliases: ['meter per second'] },
                { id: 'kmh', name: 'กิโลเมตรต่อชั่วโมง', symbol: 'km/h', factor: 1000 / 3600, group: 'การเดินทาง', aliases: ['kph', 'กม./ชม.'] },
                { id: 'mph', name: 'ไมล์ต่อชั่วโมง', symbol: 'mph', factor: 1609.344 / 3600, group: 'US / UK', aliases: ['miles per hour'] },
                { id: 'fps', name: 'ฟุตต่อวินาที', symbol: 'ft/s', factor: 0.3048, group: 'วิศวกรรม', aliases: ['feet per second'] },
                { id: 'knot', name: 'นอต (Knot เดินเรือ/การบิน)', symbol: 'kn', factor: 1852 / 3600, group: 'เดินเรือ / การบิน', aliases: ['knots', 'นอต'] },
                { id: 'mach', name: 'มัค (Mach ความเร็วเสียง ~20°C)', symbol: 'Mach', factor: 343, group: 'การบิน / อวกาศ', aliases: ['mach', 'ความเร็วเสียง'] },
                { id: 'c_light', name: 'สัดส่วนความเร็วแสง (c)', symbol: 'c', factor: 299792458, group: 'ฟิสิกส์ / อวกาศ', aliases: ['speed of light'] }
            ]
        },
        {
            id: 'digital',
            code: 'DATA',
            name: 'ข้อมูลดิจิทัล & Storage',
            icon: 'fa-solid fa-hard-drive',
            keywords: ['ข้อมูล', 'ดิจิทัล', 'ไบต์', 'บิต', 'กิโลไบต์', 'เมกะไบต์', 'กิกะไบต์', 'เทระไบต์', 'kb', 'mb', 'gb', 'tb', 'kib', 'mib', 'gib', 'tib', 'mbps', 'gbps', 'เน็ต'],
            defaultFrom: 'gb',
            defaultTo: 'mb',
            units: [
                { id: 'bit', name: 'บิต (Bit)', symbol: 'bit', factor: 0.125, group: 'พื้นฐาน', aliases: ['bits'] },
                { id: 'byte', name: 'ไบต์ (Byte)', symbol: 'B', factor: 1, group: 'พื้นฐาน', aliases: ['bytes'] },
                { id: 'kb', name: 'กิโลไบต์ (Decimal KB)', symbol: 'KB', factor: 1e3, group: 'ฐาน 10 (SI)', aliases: ['kilobyte'] },
                { id: 'mb', name: 'เมกะไบต์ (Decimal MB)', symbol: 'MB', factor: 1e6, group: 'ฐาน 10 (SI)', aliases: ['megabyte'] },
                { id: 'gb', name: 'กิกะไบต์ (Decimal GB)', symbol: 'GB', factor: 1e9, group: 'ฐาน 10 (SI)', aliases: ['gigabyte'] },
                { id: 'tb', name: 'เทระไบต์ (Decimal TB)', symbol: 'TB', factor: 1e12, group: 'ฐาน 10 (SI)', aliases: ['terabyte'] },
                { id: 'pb', name: 'เพตะไบต์ (Decimal PB)', symbol: 'PB', factor: 1e15, group: 'ฐาน 10 (SI)', aliases: ['petabyte'] },
                { id: 'eb', name: 'เอกซะไบต์ (Decimal EB)', symbol: 'EB', factor: 1e18, group: 'ฐาน 10 (SI)', aliases: ['exabyte'] },
                { id: 'kib', name: 'กิบิไบต์ (Binary 1,024 B)', symbol: 'KiB', factor: 1024, group: 'ฐาน 2 (Binary)', aliases: ['kibibyte'] },
                { id: 'mib', name: 'เมบิไบต์ (Binary 1,024 KiB)', symbol: 'MiB', factor: 1048576, group: 'ฐาน 2 (Binary)', aliases: ['mebibyte'] },
                { id: 'gib', name: 'จิบิไบต์ (Binary 1,024 MiB)', symbol: 'GiB', factor: 1073741824, group: 'ฐาน 2 (Binary)', aliases: ['gibibyte'] },
                { id: 'tib', name: 'เทบิไบต์ (Binary 1,024 GiB)', symbol: 'TiB', factor: 1099511627776, group: 'ฐาน 2 (Binary)', aliases: ['tebibyte'] },
                { id: 'pib', name: 'เพบิไบต์ (Binary 1,024 TiB)', symbol: 'PiB', factor: 1125899906842624, group: 'ฐาน 2 (Binary)', aliases: ['pebibyte'] },
                { id: 'kbps', name: 'กิโลบิต (Kilobit)', symbol: 'kbit', factor: 125, group: 'ความเร็วเน็ต / อัตราบิต', aliases: ['kilobit'] },
                { id: 'mbps', name: 'เมกะบิต (Megabit)', symbol: 'Mbit', factor: 125000, group: 'ความเร็วเน็ต / อัตราบิต', aliases: ['megabit', 'mbps'] },
                { id: 'gbps', name: 'กิกะบิต (Gigabit)', symbol: 'Gbit', factor: 125000000, group: 'ความเร็วเน็ต / อัตราบิต', aliases: ['gigabit', 'gbps'] }
            ]
        },
        {
            id: 'time',
            code: 'TIME',
            name: 'เวลา & ปฏิทิน',
            icon: 'fa-regular fa-clock',
            keywords: ['เวลา', 'วินาที', 'นาที', 'ชั่วโมง', 'วัน', 'สัปดาห์', 'เดือน', 'ปี', 'ทศวรรษ', 'ศตวรรษ', 'มิลลิวินาที', 'ไมโครวินาที'],
            defaultFrom: 'hr',
            defaultTo: 'min',
            units: [
                { id: 'ns', name: 'นาโนวินาที', symbol: 'ns', factor: 1e-9, group: 'ความเร็วสูง', aliases: ['nanosecond'] },
                { id: 'us', name: 'ไมโครวินาที', symbol: 'µs', factor: 1e-6, group: 'ความเร็วสูง', aliases: ['microsecond'] },
                { id: 'ms', name: 'มิลลิวินาที', symbol: 'ms', factor: 0.001, group: 'ละเอียด', aliases: ['millisecond'] },
                { id: 's', name: 'วินาที', symbol: 's', factor: 1, group: 'พื้นฐาน', aliases: ['second', 'sec'] },
                { id: 'min', name: 'นาที', symbol: 'min', factor: 60, group: 'พื้นฐาน', aliases: ['minute'] },
                { id: 'hr', name: 'ชั่วโมง', symbol: 'hr', factor: 3600, group: 'พื้นฐาน', aliases: ['hour', 'ชม.'] },
                { id: 'day', name: 'วัน (24 ชั่วโมง)', symbol: 'day', factor: 86400, group: 'ปฏิทิน', aliases: ['days'] },
                { id: 'wk', name: 'สัปดาห์ (7 วัน)', symbol: 'wk', factor: 604800, group: 'ปฏิทิน', aliases: ['week'] },
                { id: 'mo', name: 'เดือนเฉลี่ย (30.4375 วัน)', symbol: 'mo', factor: 2629800, group: 'ปฏิทิน', aliases: ['month'] },
                { id: 'yr', name: 'ปี (365.25 วัน)', symbol: 'yr', factor: 31557600, group: 'ปฏิทิน', aliases: ['year'] },
                { id: 'decade', name: 'ทศวรรษ (10 ปี)', symbol: 'decade', factor: 315576000, group: 'ระยะยาว', aliases: ['10 years'] },
                { id: 'century', name: 'ศตวรรษ (100 ปี)', symbol: 'century', factor: 3155760000, group: 'ระยะยาว', aliases: ['100 years'] }
            ]
        },
        {
            id: 'pressure',
            code: 'PRESSURE',
            name: 'แรงดัน & ลมยาง',
            icon: 'fa-solid fa-compress-arrows-alt',
            keywords: ['แรงดัน', 'ลมยาง', 'psi', 'bar', 'บาร์', 'kpa', 'mpa', 'atm', 'บรรยากาศ', 'มิลลิเมตรปรอท', 'mmhg', 'ความดัน', 'กก./ตร.ซม.'],
            defaultFrom: 'psi',
            defaultTo: 'bar',
            units: [
                { id: 'pa', name: 'ปาสคาล (Pascal)', symbol: 'Pa', factor: 1, group: 'SI', aliases: ['pascal'] },
                { id: 'hpa', name: 'เฮกโตปาสคาล', symbol: 'hPa', factor: 100, group: 'อุตุนิยมวิทยา', aliases: ['hectopascal'] },
                { id: 'kpa', name: 'กิโลปาสคาล', symbol: 'kPa', factor: 1000, group: 'SI / ลมยาง', aliases: ['kilopascal'] },
                { id: 'mpa', name: 'เมกะปาสคาล', symbol: 'MPa', factor: 1e6, group: 'วิศวกรรม', aliases: ['megapascal'] },
                { id: 'bar', name: 'บาร์ (Bar)', symbol: 'bar', factor: 100000, group: 'อุตสาหกรรม / ลมยาง', aliases: ['บาร์'] },
                { id: 'mbar', name: 'มิลลิบาร์', symbol: 'mbar', factor: 100, group: 'อุตุนิยมวิทยา', aliases: ['millibar'] },
                { id: 'psi', name: 'ปอนด์ต่อตารางนิ้ว (PSI)', symbol: 'PSI', factor: 6894.757293168, group: 'ลมยาง / US', aliases: ['ลมยาง', 'ยางรถยนต์'] },
                { id: 'kgf_cm2', name: 'กิโลกรัมแรงต่อตร.ซม.', symbol: 'kgf/cm²', factor: 98066.5, group: 'วิศวกรรม / ลมยาง', aliases: ['กก./ตร.ซม.', 'kg/cm2'] },
                { id: 'atm', name: 'บรรยากาศมาตรฐาน (atm)', symbol: 'atm', factor: 101325, group: 'วิทยาศาสตร์', aliases: ['atmosphere'] },
                { id: 'mmhg', name: 'มิลลิเมตรปรอท (mmHg / Torr)', symbol: 'mmHg', factor: 133.322387415, group: 'การแพทย์ / ความดันเลือด', aliases: ['torr', 'ความดันโลหิต'] },
                { id: 'inhg', name: 'นิ้วปรอท (inHg)', symbol: 'inHg', factor: 3386.389, group: 'อุตุนิยมวิทยา / การบิน', aliases: ['inch of mercury'] }
            ]
        },
        {
            id: 'energy',
            code: 'ENERGY',
            name: 'พลังงาน & แคลอรี',
            icon: 'fa-solid fa-fire-flame-curved',
            keywords: ['พลังงาน', 'แคลอรี', 'kcal', 'kj', 'จูล', 'กิโลจูล', 'เมกะจูล', 'kwh', 'หน่วยไฟ', 'ค่าไฟ', 'btu', 'อาหาร'],
            defaultFrom: 'kcal',
            defaultTo: 'kj',
            units: [
                { id: 'mj_small', name: 'มิลลิจูล', symbol: 'mJ', factor: 0.001, group: 'SI', aliases: ['millijoule'] },
                { id: 'j', name: 'จูล (Joule)', symbol: 'J', factor: 1, group: 'SI', aliases: ['joule'] },
                { id: 'kj', name: 'กิโลจูล', symbol: 'kJ', factor: 1000, group: 'SI / โภชนาการ', aliases: ['kilojoule'] },
                { id: 'mj', name: 'เมกะจูล', symbol: 'MJ', factor: 1e6, group: 'อุตสาหกรรม', aliases: ['megajoule'] },
                { id: 'cal', name: 'แคลอรีเล็ก (gram calorie)', symbol: 'cal', factor: 4.184, group: 'วิทยาศาสตร์', aliases: ['calorie'] },
                { id: 'kcal', name: 'กิโลแคลอรี (แคลอรีอาหาร)', symbol: 'kcal', factor: 4184, group: 'โภชนาการ / ออกกำลังกาย', aliases: ['แคล', 'แคลอรี', 'อาหาร'] },
                { id: 'wh', name: 'วัตต์-ชั่วโมง', symbol: 'Wh', factor: 3600, group: 'ไฟฟ้า / แบตเตอรี่', aliases: ['watt hour'] },
                { id: 'kwh', name: 'กิโลวัตต์-ชั่วโมง (หน่วยค่าไฟ)', symbol: 'kWh', factor: 3600000, group: 'ไฟฟ้า', aliases: ['หน่วยไฟ', 'ค่าไฟ', 'kilowatt hour'] },
                { id: 'gwh', name: 'กิกะวัตต์-ชั่วโมง', symbol: 'GWh', factor: 3.6e12, group: 'โรงไฟฟ้า', aliases: ['gigawatt hour'] },
                { id: 'btu', name: 'บีทียู (BTU)', symbol: 'BTU', factor: 1055.05585262, group: 'ความร้อน / แอร์', aliases: ['british thermal unit'] },
                { id: 'therm', name: 'เทิร์ม (Therm US)', symbol: 'thm', factor: 105480400, group: 'ก๊าซ / พลังงาน', aliases: ['therm'] }
            ]
        },
        {
            id: 'power',
            code: 'POWER',
            name: 'กำลังไฟฟ้า & แรงม้า',
            icon: 'fa-solid fa-bolt-lightning',
            keywords: ['กำลัง', 'ไฟฟ้า', 'วัตต์', 'กิโลวัตต์', 'แรงม้า', 'hp', 'ps', 'btu/h', 'แอร์', 'ตันความเย็น', 'ev', 'รถยนต์'],
            defaultFrom: 'hp',
            defaultTo: 'kw',
            units: [
                { id: 'mw_small', name: 'มิลลิวัตต์', symbol: 'mW', factor: 0.001, group: 'อิเล็กทรอนิกส์', aliases: ['milliwatt'] },
                { id: 'w', name: 'วัตต์ (Watt)', symbol: 'W', factor: 1, group: 'SI / ไฟฟ้า', aliases: ['watt'] },
                { id: 'kw', name: 'กิโลวัตต์', symbol: 'kW', factor: 1000, group: 'SI / รถยนต์ไฟฟ้า EV', aliases: ['kilowatt', 'ev'] },
                { id: 'mw', name: 'เมกะวัตต์', symbol: 'MW', factor: 1e6, group: 'โรงไฟฟ้า', aliases: ['megawatt'] },
                { id: 'gw', name: 'กิกะวัตต์', symbol: 'GW', factor: 1e9, group: 'โรงไฟฟ้า', aliases: ['gigawatt'] },
                { id: 'hp', name: 'แรงม้าเครื่องกล (Mechanical HP)', symbol: 'HP', factor: 745.69987158227, group: 'ยานยนต์', aliases: ['horsepower', 'แรงม้า'] },
                { id: 'ps', name: 'แรงม้าเมตริก (PS / CV)', symbol: 'PS', factor: 735.49875, group: 'ยานยนต์', aliases: ['metric horsepower', 'cv'] },
                { id: 'btuh', name: 'บีทียูต่อชั่วโมง (ขนาดแอร์)', symbol: 'BTU/h', factor: 0.29307107017, group: 'เครื่องปรับอากาศ', aliases: ['btu', 'แอร์', 'btu/hr'] },
                { id: 'ton_ref', name: 'ตันความเย็น (Ton of Refrigeration)', symbol: 'TR', factor: 3516.85284, group: 'เครื่องปรับอากาศ', aliases: ['ton of refrigeration', 'แอร์ใหญ่', 'chiller'] }
            ]
        },
        {
            id: 'angle',
            code: 'ANGLE',
            name: 'มุม & เรขาคณิต',
            icon: 'fa-solid fa-compass-drafting',
            keywords: ['มุม', 'องศา', 'เรเดียน', 'แกรเดียน', 'ลิปดา', 'ฟิลิปดา', 'รอบ', 'วงกลม', 'มิลลิเรเดียน'],
            defaultFrom: 'deg',
            defaultTo: 'rad',
            units: [
                { id: 'mrad', name: 'มิลลิเรเดียน', symbol: 'mrad', factor: 0.05729577951308232, group: 'วิศวกรรม / เล็งเป้า', aliases: ['milliradian'] },
                { id: 'deg', name: 'องศา (Degree)', symbol: '°', factor: 1, group: 'ทั่วไป', aliases: ['degree', 'องศา'] },
                { id: 'rad', name: 'เรเดียน (Radian)', symbol: 'rad', factor: 180 / Math.PI, group: 'คณิตศาสตร์', aliases: ['radian', 'พาย', 'pi'] },
                { id: 'grad', name: 'แกรเดียน (Gradian / Gon)', symbol: 'grad', factor: 0.9, group: 'สำรวจ / วิศวกรรม', aliases: ['gradian', 'gon'] },
                { id: 'arcmin', name: 'ลิปดา (Arcminute)', symbol: '′', factor: 1 / 60, group: 'ดาราศาสตร์ / พิกัด', aliases: ['arcminute'] },
                { id: 'arcsec', name: 'ฟิลิปดา (Arcsecond)', symbol: '″', factor: 1 / 3600, group: 'ดาราศาสตร์ / พิกัด', aliases: ['arcsecond'] },
                { id: 'quadrant', name: 'ควอดแรนต์ (มุมฉาก 90°)', symbol: 'quad', factor: 90, group: 'เรขาคณิต', aliases: ['quadrant'] },
                { id: 'turn', name: 'รอบวงกลม (Full Turn / Revolution)', symbol: 'rev', factor: 360, group: 'การหมุน', aliases: ['turn', 'revolution', 'รอบ'] }
            ]
        },
        {
            id: 'frequency',
            code: 'FREQ',
            name: 'ความถี่ & คลื่นสัญญาณ',
            icon: 'fa-solid fa-wave-square',
            keywords: ['ความถี่', 'เฮิรตซ์', 'กิโลเฮิรตซ์', 'เมกะเฮิรตซ์', 'กิกะเฮิรตซ์', 'hz', 'khz', 'mhz', 'ghz', 'rpm', 'รอบต่อนาที', 'cpu'],
            defaultFrom: 'mhz',
            defaultTo: 'ghz',
            units: [
                { id: 'hz', name: 'เฮิรตซ์ (Hertz)', symbol: 'Hz', factor: 1, group: 'SI / สัญญาณ', aliases: ['hertz'] },
                { id: 'khz', name: 'กิโลเฮิรตซ์', symbol: 'kHz', factor: 1e3, group: 'SI / วิทยุ', aliases: ['kilohertz'] },
                { id: 'mhz', name: 'เมกะเฮิรตซ์', symbol: 'MHz', factor: 1e6, group: 'SI / Wi-Fi', aliases: ['megahertz'] },
                { id: 'ghz', name: 'กิกะเฮิรตซ์', symbol: 'GHz', factor: 1e9, group: 'SI / โปรเซสเซอร์', aliases: ['gigahertz', 'cpu'] },
                { id: 'rpm', name: 'รอบต่อนาที (RPM)', symbol: 'rpm', factor: 1 / 60, group: 'เครื่องกล / มอเตอร์', aliases: ['revolutions per minute', 'รอบต่อนาที'] }
            ]
        }
    ];

    function convertTemperature(value, fromId, toId) {
        if (!Number.isFinite(value)) return 0;
        if (fromId === toId) return value;
        let c = value;
        if (fromId === 'f') c = (value - 32) * (5 / 9);
        else if (fromId === 'k') c = value - 273.15;
        else if (fromId === 'r') c = (value - 491.67) * (5 / 9);
        else if (fromId === 're') c = value * 1.25;
        if (toId === 'c') return c;
        if (toId === 'f') return (c * 9 / 5) + 32;
        if (toId === 'k') return c + 273.15;
        if (toId === 'r') return (c + 273.15) * (9 / 5);
        if (toId === 're') return c * 0.8;
        return c;
    }

    function convertBetweenEntries(value, fromEntry, toEntry) {
        const num = parseFloat(value);
        if (!Number.isFinite(num) || !fromEntry || !toEntry) return 0;
        if (fromEntry.category.id === toEntry.category.id && fromEntry.unit.id === toEntry.unit.id) return num;
        if (fromEntry.category.id === 'temperature' && toEntry.category.id === 'temperature') {
            return convertTemperature(num, fromEntry.unit.id, toEntry.unit.id);
        }
        return (num * fromEntry.unit.factor) / toEntry.unit.factor;
    }

    function getTotalUnitCount() {
        return CONVERTER_CATEGORIES.reduce((sum, cat) => sum + cat.units.length, 0);
    }

    function findUnitEntry(unitId, preferredCategoryId) {
        if (!unitId) return null;
        if (preferredCategoryId) {
            const prefCat = CONVERTER_CATEGORIES.find((c) => c.id === preferredCategoryId);
            if (prefCat) {
                const u = prefCat.units.find((item) => item.id === unitId);
                if (u) return { category: prefCat, unit: u };
            }
        }
        for (let i = 0; i < CONVERTER_CATEGORIES.length; i++) {
            const cat = CONVERTER_CATEGORIES[i];
            const u = cat.units.find((item) => item.id === unitId);
            if (u) return { category: cat, unit: u };
        }
        return null;
    }

    function getAllFlatUnits() {
        const rows = [];
        CONVERTER_CATEGORIES.forEach((cat) => {
            cat.units.forEach((u) => {
                const aliases = Array.isArray(u.aliases) ? u.aliases.join(' ') : '';
                const catKw = Array.isArray(cat.keywords) ? cat.keywords.join(' ') : '';
                rows.push({
                    categoryId: cat.id,
                    categoryName: cat.name,
                    categoryCode: cat.code,
                    unitId: u.id,
                    unitName: u.name,
                    symbol: u.symbol,
                    group: u.group || '',
                    factor: u.factor,
                    blob: (u.name + ' ' + u.symbol + ' ' + (u.group || '') + ' ' + cat.name + ' ' + cat.code + ' ' + aliases + ' ' + catKw).toLowerCase()
                });
            });
        });
        return rows;
    }

    NS.data = {
        CATEGORIES: CONVERTER_CATEGORIES,
        convertTemperature,
        convertBetweenEntries,
        getTotalUnitCount,
        findUnitEntry,
        getAllFlatUnits
    };
})(window);
