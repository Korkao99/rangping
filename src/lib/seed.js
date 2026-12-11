// ข้อมูลตั้งต้น (Spec หัวข้อ 13) — ใช้เป็นค่าเริ่มต้นเมื่อ Firestore ยังไม่มีข้อมูล และใช้ปุ่ม "นำเข้าข้อมูลตั้งต้น" ในหน้าผู้ดูแลระบบ
// พิกัดอาคารเป็นค่าประมาณรอบจุดกลางมหาวิทยาลัย ให้ผู้ดูแลระบบแก้ในหน้าจัดการอาคาร
export const SEED_CATEGORIES = [
 {
  "id": "classroom",
  "name": "ห้องเรียน / ห้องประชุม / ห้องปฏิบัติการ",
  "icon": "presentation",
  "publicVisible": true,
  "sort": 0,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "projector",
    "name": "จอ/โปรเจกเตอร์ไม่ติด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "hdmi",
    "name": "สาย HDMI/ตัวแปลงใช้ไม่ได้",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "audio",
    "name": "ไมโครโฟน/เครื่องเสียง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "pc",
    "name": "คอมพิวเตอร์ประจำห้อง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "mouse",
    "name": "เมาส์/คีย์บอร์ด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "net",
    "name": "อินเทอร์เน็ตในห้อง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "ac_cool",
    "name": "แอร์ไม่เย็น",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "ac_drip",
    "name": "แอร์น้ำหยด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "ac_noise",
    "name": "แอร์เสียงดัง/มีกลิ่น",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "plug",
    "name": "ปลั๊กไฟใช้ไม่ได้",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "spark",
    "name": "สายไฟชำรุด/ไฟรั่ว/มีประกายไฟ",
    "defaultPriority": "urgent",
    "isUrgent": true,
    "callOnly": false,
    "active": true
   },
   {
    "id": "lamp",
    "name": "หลอดไฟดับ/กะพริบ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "furniture",
    "name": "โต๊ะ/เก้าอี้ชำรุด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "door",
    "name": "ประตู/กุญแจ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "curtain",
    "name": "ม่าน/หน้าต่าง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "marker",
    "name": "ปากกาไวท์บอร์ดหมด",
    "defaultPriority": "low",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "dirty",
    "name": "ห้องสกปรก",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "restroom",
  "name": "ห้องน้ำ",
  "icon": "bath",
  "publicVisible": true,
  "sort": 1,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "tissue",
    "name": "กระดาษชำระหมด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "soap",
    "name": "สบู่/เจลล้างมือหมด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "smell",
    "name": "สกปรก/มีกลิ่น",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "wet",
    "name": "พื้นเปียกลื่น",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "clog",
    "name": "ส้วมตัน",
    "defaultPriority": "high",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "flush",
    "name": "ชักโครก/โถปัสสาวะกดไม่ลง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "tap",
    "name": "ก๊อกเสีย/น้ำไม่ไหล",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "leak",
    "name": "น้ำรั่ว",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "light",
    "name": "ไฟดับ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "lock",
    "name": "ประตูล็อกไม่ได้",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "power",
  "name": "ไฟฟ้าและแสงสว่าง (ส่วนกลาง)",
  "icon": "lightbulb",
  "publicVisible": true,
  "sort": 2,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "corridor",
    "name": "ไฟทางเดินดับ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "stairs",
    "name": "ไฟบันไดดับ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "blackout",
    "name": "ไฟดับทั้งชั้น/อาคาร",
    "defaultPriority": "urgent",
    "isUrgent": true,
    "callOnly": false,
    "active": true
   },
   {
    "id": "socket",
    "name": "ปลั๊กส่วนกลางใช้ไม่ได้",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "wire",
    "name": "สายไฟห้อย/ชำรุด",
    "defaultPriority": "urgent",
    "isUrgent": true,
    "callOnly": false,
    "active": true
   },
   {
    "id": "exit",
    "name": "ป้ายทางออกฉุกเฉินไม่ติด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "water",
  "name": "น้ำดื่มและประปา (ส่วนกลาง)",
  "icon": "droplets",
  "publicVisible": true,
  "sort": 3,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "cooler",
    "name": "ตู้น้ำดื่มเสีย",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "empty",
    "name": "น้ำดื่มหมด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "pipe",
    "name": "ท่อรั่ว",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "pool",
    "name": "น้ำขังในอาคาร",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "lift",
  "name": "ลิฟต์และบันได",
  "icon": "arrow-up-down",
  "publicVisible": true,
  "sort": 4,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "trapped",
    "name": "มีคนติดในลิฟต์",
    "defaultPriority": "urgent",
    "isUrgent": true,
    "callOnly": false,
    "active": true
   },
   {
    "id": "down",
    "name": "ลิฟต์ไม่ทำงาน",
    "defaultPriority": "high",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "noise",
    "name": "เสียงผิดปกติ/กระตุก",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "button",
    "name": "ปุ่มเสีย",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "rail",
    "name": "ราวบันไดชำรุด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "it",
  "name": "อินเทอร์เน็ตและ IT",
  "icon": "wifi",
  "publicVisible": true,
  "sort": 5,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "wifi",
    "name": "Wi-Fi เชื่อมต่อไม่ได้",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "weak",
    "name": "สัญญาณอ่อน",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "lan",
    "name": "สาย LAN ใช้ไม่ได้",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "lab",
    "name": "เครื่องในห้องคอมพิวเตอร์",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "printer",
    "name": "เครื่องพิมพ์ส่วนกลาง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "clean",
  "name": "ความสะอาดและขยะ",
  "icon": "trash-2",
  "publicVisible": true,
  "sort": 6,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "bin",
    "name": "ถังขยะเต็ม/ล้น",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "floor",
    "name": "พื้นสกปรก",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "spill",
    "name": "ของเหลวหก",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "odor",
    "name": "กลิ่นเหม็น",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "pest",
    "name": "สัตว์รบกวน (หนู แมลงสาบ มด)",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "building",
  "name": "อาคารและโครงสร้าง",
  "icon": "building-2",
  "publicVisible": true,
  "sort": 7,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "ceiling",
    "name": "ฝ้ารั่ว/หลุด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "falling",
    "name": "วัสดุเสี่ยงหล่นใส่คน",
    "defaultPriority": "urgent",
    "isUrgent": true,
    "callOnly": false,
    "active": true
   },
   {
    "id": "crack",
    "name": "ผนังร้าว",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "tile",
    "name": "กระเบื้องแตก",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "window",
    "name": "ประตู/หน้าต่างพัง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "gutter",
    "name": "กันสาด/รางน้ำ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "safety",
  "name": "ความปลอดภัย",
  "icon": "shield-alert",
  "publicVisible": false,
  "sort": 8,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "dark",
    "name": "จุดมืด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "cctv",
    "name": "กล้อง CCTV ใช้ไม่ได้",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "entry",
    "name": "ประตูทางเข้าอาคารล็อกไม่ได้",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "extinguisher",
    "name": "ถังดับเพลิงหาย/หมดอายุ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "fireexit",
    "name": "ทางหนีไฟถูกปิดกั้น",
    "defaultPriority": "high",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "smoke",
    "name": "กลิ่นไหม้/ควัน",
    "defaultPriority": "urgent",
    "isUrgent": true,
    "callOnly": false,
    "active": true
   },
   {
    "id": "suspicious",
    "name": "บุคคลหรือพฤติกรรมน่าสงสัย",
    "defaultPriority": "urgent",
    "isUrgent": false,
    "callOnly": true,
    "active": true
   }
  ]
 },
 {
  "id": "road",
  "name": "ถนน ทางเดิน ที่จอดรถ",
  "icon": "car",
  "publicVisible": true,
  "sort": 9,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "sidewalk",
    "name": "ทางเท้าแตก/ต่างระดับ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "pothole",
    "name": "หลุมบ่อ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "flood",
    "name": "น้ำท่วมขัง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "barrier",
    "name": "ไม้กั้นที่จอดเสีย",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "sign",
    "name": "ป้ายจราจรชำรุด",
    "defaultPriority": "low",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "blocking",
    "name": "รถจอดกีดขวาง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "green",
  "name": "ต้นไม้และภูมิทัศน์",
  "icon": "trees",
  "publicVisible": true,
  "sort": 10,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "branch",
    "name": "กิ่งไม้หัก/กีดขวาง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "tree",
    "name": "ต้นไม้เสี่ยงล้ม",
    "defaultPriority": "urgent",
    "isUrgent": true,
    "callOnly": false,
    "active": true
   },
   {
    "id": "grass",
    "name": "หญ้ารก",
    "defaultPriority": "low",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "sprinkler",
    "name": "สปริงเกอร์เสีย",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "snake",
    "name": "งู/รังผึ้ง/รังต่อ",
    "defaultPriority": "urgent",
    "isUrgent": true,
    "callOnly": false,
    "active": true
   },
   {
    "id": "stray",
    "name": "สุนัข/แมวจรจัดสร้างปัญหา",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "access",
  "name": "การเข้าถึงสำหรับผู้พิการ",
  "icon": "accessibility",
  "publicVisible": true,
  "sort": 11,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "ramp",
    "name": "ทางลาดชำรุด/ถูกกีดขวาง",
    "defaultPriority": "high",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "toilet",
    "name": "ห้องน้ำผู้พิการใช้ไม่ได้",
    "defaultPriority": "high",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "lift",
    "name": "ลิฟต์สำหรับวีลแชร์เสีย",
    "defaultPriority": "high",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "dorm",
  "name": "หอพัก",
  "icon": "bed-double",
  "publicVisible": true,
  "sort": 12,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "ac",
    "name": "แอร์/พัดลม",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "utility",
    "name": "น้ำ/ไฟ",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "washer",
    "name": "เครื่องซักผ้า",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "heater",
    "name": "น้ำอุ่น",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "wifi",
    "name": "Wi-Fi หอพัก",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "common",
    "name": "ความสะอาดส่วนกลาง",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "canteen",
  "name": "โรงอาหารและร้านค้า",
  "icon": "utensils",
  "publicVisible": true,
  "sort": 13,
  "active": true,
  "helpText": "",
  "subcategories": [
   {
    "id": "table",
    "name": "โต๊ะ/เก้าอี้สกปรกหรือชำรุด",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "bin",
    "name": "ถังขยะเต็ม",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "sink",
    "name": "อ่างล้างมือเสีย",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   },
   {
    "id": "hygiene",
    "name": "สุขอนามัยร้านค้า",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 },
 {
  "id": "other",
  "name": "อื่น ๆ",
  "icon": "circle-help",
  "publicVisible": true,
  "sort": 14,
  "active": true,
  "helpText": "รับเฉพาะปัญหาที่ต้องแก้ไข",
  "subcategories": [
   {
    "id": "other",
    "name": "อื่น ๆ (พิมพ์ระบุ)",
    "defaultPriority": "normal",
    "isUrgent": false,
    "callOnly": false,
    "active": true
   }
  ]
 }
];
export const SEED_BUILDINGS = [
 {
  "id": "1",
  "code": "1",
  "name": "อาคารอาทิตย์ อุไรรัตน์",
  "parentCode": null,
  "floors": 8,
  "lat": 13.966387,
  "lng": 100.585198,
  "sort": 0,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "2",
  "code": "2",
  "name": "อาคารประสิทธิรัตน์",
  "parentCode": null,
  "floors": 8,
  "lat": 13.966874,
  "lng": 100.584068,
  "sort": 1,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "3",
  "code": "3",
  "name": "อาคารอุไรรัตน์",
  "parentCode": null,
  "floors": 9,
  "lat": 13.96555,
  "lng": 100.58467,
  "sort": 2,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "4",
  "code": "4",
  "name": "อาคารวิทยาศาสตร์",
  "parentCode": null,
  "floors": 6,
  "lat": 13.967147,
  "lng": 100.585184,
  "sort": 3,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "4-1",
  "code": "4/1",
  "name": "อาคารปฏิบัติการวิทยาศาสตร์",
  "parentCode": "4",
  "floors": 4,
  "lat": 13.966203,
  "lng": 100.583534,
  "sort": 4,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "4-2",
  "code": "4/2",
  "name": "อาคารปฏิบัติการวิทยาศาสตร์",
  "parentCode": "4",
  "floors": 4,
  "lat": 13.965738,
  "lng": 100.585607,
  "sort": 5,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "5",
  "code": "5",
  "name": "อาคารวิษณุรัตน์",
  "parentCode": null,
  "floors": 8,
  "lat": 13.967664,
  "lng": 100.584263,
  "sort": 6,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "6",
  "code": "6",
  "name": "อาคารพระพิฆเนศ Student Center",
  "parentCode": null,
  "floors": 4,
  "lat": 13.965114,
  "lng": 100.583926,
  "sort": 7,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "7",
  "code": "7",
  "name": "อาคารหอสมุด",
  "parentCode": null,
  "floors": 6,
  "lat": 13.966911,
  "lng": 100.586067,
  "sort": 8,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "8",
  "code": "8",
  "name": "อาคารคุณหญิงพัฒนา",
  "parentCode": null,
  "floors": 6,
  "lat": 13.967041,
  "lng": 100.583051,
  "sort": 9,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "8-1",
  "code": "8/1",
  "name": "PATANA GALLERY",
  "parentCode": "8",
  "floors": 2,
  "lat": 13.964749,
  "lng": 100.585345,
  "sort": 10,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "9",
  "code": "9",
  "name": "อาคารประสิทธิ์พัฒนา",
  "parentCode": null,
  "floors": 4,
  "lat": 13.968213,
  "lng": 100.585192,
  "sort": 11,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "9A",
  "code": "9A",
  "name": "หอพัก 9A",
  "parentCode": "9",
  "floors": 12,
  "lat": 13.965385,
  "lng": 100.582821,
  "sort": 12,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "9B",
  "code": "9B",
  "name": "หอพัก 9B",
  "parentCode": "9",
  "floors": 12,
  "lat": 13.965897,
  "lng": 100.586702,
  "sort": 13,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "9C",
  "code": "9C",
  "name": "หอพัก 9C",
  "parentCode": "9",
  "floors": 12,
  "lat": 13.96827,
  "lng": 100.583312,
  "sort": 14,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "9D",
  "code": "9D",
  "name": "หอพัก 9D",
  "parentCode": "9",
  "floors": 12,
  "lat": 13.964012,
  "lng": 100.584255,
  "sort": 15,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "9N",
  "code": "9N",
  "name": "อาคาร 9N (ห้องเรียนรวม)",
  "parentCode": "9",
  "floors": 3,
  "lat": 13.967981,
  "lng": 100.58655,
  "sort": 16,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "10",
  "code": "10",
  "name": "อาคารคณะรังสีเทคนิค",
  "parentCode": null,
  "floors": 6,
  "lat": 13.966539,
  "lng": 100.581962,
  "sort": 17,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "11",
  "code": "11",
  "name": "อาคารรัตนคุณากร",
  "parentCode": null,
  "floors": 10,
  "lat": 13.964407,
  "lng": 100.58652,
  "sort": 18,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "12",
  "code": "12",
  "name": "อาคารรังสิตประยูรศักดิ์",
  "parentCode": null,
  "floors": 10,
  "lat": 13.969266,
  "lng": 100.584518,
  "sort": 19,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "12-1",
  "code": "12/1",
  "name": "อาคารรังสิตประยูรศักดิ์",
  "parentCode": "12",
  "floors": 10,
  "lat": 13.964121,
  "lng": 100.582632,
  "sort": 20,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "13",
  "code": "13",
  "name": "อาคารสำนักงานอาคารและสิ่งแวดล้อม",
  "parentCode": null,
  "floors": 3,
  "lat": 13.96674,
  "lng": 100.587698,
  "sort": 21,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "14",
  "code": "14",
  "name": "อาคารนันทนาการ",
  "parentCode": null,
  "floors": 4,
  "lat": 13.968293,
  "lng": 100.581978,
  "sort": 22,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "15",
  "code": "15",
  "name": "อาคาร Digital Multimedia Complex",
  "parentCode": null,
  "floors": 8,
  "lat": 13.963093,
  "lng": 100.585263,
  "sort": 23,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "16",
  "code": "16",
  "name": "อาคารบริการ",
  "parentCode": null,
  "floors": 4,
  "lat": 13.969366,
  "lng": 100.586398,
  "sort": 24,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "17",
  "code": "17",
  "name": "อาคารศาลาดนตรีสุริยเทพ",
  "parentCode": null,
  "floors": 5,
  "lat": 13.965376,
  "lng": 100.581143,
  "sort": 25,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "18",
  "code": "18",
  "name": "อาคารศาลากวนอิม",
  "parentCode": null,
  "floors": 4,
  "lat": 13.964743,
  "lng": 100.587935,
  "sort": 26,
  "active": true,
  "approxLocation": true
 },
 {
  "id": "19",
  "code": "19",
  "name": "อาคารสถาปัตย์",
  "parentCode": null,
  "floors": 6,
  "lat": 13.969967,
  "lng": 100.583208,
  "sort": 27,
  "active": true,
  "approxLocation": true
 }
];
export const SEED_LOCATIONS = [
 {
  "id": "gate1",
  "kind": "gate",
  "name": "ประตู 1",
  "lat": 13.966387,
  "lng": 100.586598,
  "sort": 0,
  "active": true
 },
 {
  "id": "gate2",
  "kind": "gate",
  "name": "ประตู 2",
  "lat": 13.96807,
  "lng": 100.585679,
  "sort": 1,
  "active": true
 },
 {
  "id": "gate3",
  "kind": "gate",
  "name": "ประตู 3",
  "lat": 13.968206,
  "lng": 100.583766,
  "sort": 2,
  "active": true
 },
 {
  "id": "parking9",
  "kind": "parking",
  "name": "ลานจอดรถโครงการ 9",
  "lat": 13.966669,
  "lng": 100.582618,
  "sort": 3,
  "active": true
 },
 {
  "id": "parking",
  "kind": "parking",
  "name": "ลานจอดรถอื่น (ระบุโซนในรายละเอียด)",
  "lat": 13.964873,
  "lng": 100.583291,
  "sort": 4,
  "active": true
 },
 {
  "id": "stadium",
  "kind": "sport",
  "name": "สนามกีฬามหาวิทยาลัย",
  "lat": 13.964469,
  "lng": 100.585165,
  "sort": 5,
  "active": true
 },
 {
  "id": "pool",
  "kind": "sport",
  "name": "สระว่ายน้ำ",
  "lat": 13.965828,
  "lng": 100.586518,
  "sort": 6,
  "active": true
 },
 {
  "id": "fitness",
  "kind": "sport",
  "name": "Fitness Center (อาคาร 14)",
  "lat": 13.967701,
  "lng": 100.586106,
  "sort": 7,
  "active": true
 },
 {
  "id": "foodcourt",
  "kind": "food",
  "name": "โรงอาหารกลาง / Food Court (อาคาร 6)",
  "lat": 13.968366,
  "lng": 100.584307,
  "sort": 8,
  "active": true
 },
 {
  "id": "dormfood",
  "kind": "food",
  "name": "ศูนย์อาหารหอพัก",
  "lat": 13.967211,
  "lng": 100.582776,
  "sort": 9,
  "active": true
 },
 {
  "id": "autocenter",
  "kind": "service",
  "name": "ศูนย์บริการยานยนต์",
  "lat": 13.965299,
  "lng": 100.58292,
  "sort": 10,
  "active": true
 },
 {
  "id": "park",
  "kind": "garden",
  "name": "สวนสุขภาพ (ใกล้ประตู 2)",
  "lat": 13.964387,
  "lng": 100.584607,
  "sort": 11,
  "active": true
 },
 {
  "id": "plaza6",
  "kind": "garden",
  "name": "ลานหน้าอาคาร 6 (พระพิฆเนศ)",
  "lat": 13.965314,
  "lng": 100.586286,
  "sort": 12,
  "active": true
 },
 {
  "id": "plaza17",
  "kind": "garden",
  "name": "ลานหน้าอาคาร 17 (องค์สุริยเทพ)",
  "lat": 13.967227,
  "lng": 100.586413,
  "sort": 13,
  "active": true
 },
 {
  "id": "walkway",
  "kind": "path",
  "name": "ทางเดินระหว่างอาคาร",
  "lat": 13.968368,
  "lng": 100.584871,
  "sort": 14,
  "active": true
 },
 {
  "id": "road",
  "kind": "path",
  "name": "ถนนภายใน",
  "lat": 13.967688,
  "lng": 100.583079,
  "sort": 15,
  "active": true
 },
 {
  "id": "pin",
  "kind": "other",
  "name": "อื่น ๆ (ปักหมุดบนแผนที่)",
  "lat": 13.965811,
  "lng": 100.582683,
  "sort": 16,
  "active": true
 }
];
export const SEED_EMERGENCY = [
 {
  "id": "rsu-police",
  "phone": "02-997-2200",
  "dial": "029972200",
  "label": "ตำรวจมหาวิทยาลัยรังสิต",
  "whenToUse": "เหตุด่วนภายในมหาวิทยาลัย ความปลอดภัย คนติดลิฟต์ บุคคลน่าสงสัย",
  "sort": 0,
  "active": true,
  "extraLines": []
 },
 {
  "id": "rsu-hospital",
  "phone": "02-791-5555",
  "dial": "027915555",
  "label": "โรงพยาบาลมหาวิทยาลัย (ติดต่อด่วน)",
  "whenToUse": "เจ็บป่วยหรือบาดเจ็บภายในมหาวิทยาลัย",
  "sort": 1,
  "active": true,
  "extraLines": []
 },
 {
  "id": "dorm",
  "phone": "02-791-6000 ต่อ 1688",
  "dial": "027916000,1688",
  "label": "สำนักงานหอพัก (24 ชม.)",
  "whenToUse": "ปัญหาด่วนในหอพัก 9A–9D",
  "sort": 2,
  "active": true,
  "extraLines": [
   "LINE @dormrsu",
   "dormitory@rsu.ac.th"
  ]
 },
 {
  "id": "ems",
  "phone": "1669",
  "dial": "1669",
  "label": "สายด่วนการแพทย์ฉุกเฉิน",
  "whenToUse": "เจ็บป่วยฉุกเฉินรุนแรง",
  "sort": 3,
  "active": true,
  "extraLines": []
 },
 {
  "id": "fire",
  "phone": "199",
  "dial": "199",
  "label": "ดับเพลิงและกู้ภัย",
  "whenToUse": "ไฟไหม้ ควัน",
  "sort": 4,
  "active": true,
  "extraLines": []
 },
 {
  "id": "police",
  "phone": "191",
  "dial": "191",
  "label": "ตำรวจ",
  "whenToUse": "เหตุร้ายนอกเหนือการดูแลของมหาวิทยาลัย",
  "sort": 5,
  "active": true,
  "extraLines": []
 }
];
export const SEED_SETTINGS = {
 "adminAway": {
  "enabled": false,
  "message": ""
 },
 "dormContacts": {
  "9A": "02-791-6000 ต่อ 2846",
  "9B": "02-791-6000 ต่อ 1662",
  "9C": "02-791-6000 ต่อ 2150",
  "9D": "02-791-6000 ต่อ 1753"
 },
 "doneTemplates": [],
 "retentionDays": 120,
 "dailyCaseLimit": 10,
 "infoDeadlineDays": 7
};
