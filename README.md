# RangPing

เว็บแอป (PWA) สำหรับแจ้งและติดตามปัญหาภายในมหาวิทยาลัยรังสิต
ผู้แจ้งสแกน QR → เข้าสู่ระบบ → ติ๊กปัญหา → เลือกสถานที่ → ส่ง · ผู้ดูแลระบบ 1 คนจัดการทุกเรื่อง · ผู้เยี่ยมชมดูภาพรวมได้

- เอกสารเจตนา: `docs/intent.md` (ฉบับ 10) · ข้อกำหนดทางเทคนิค: `docs/Spec.md` (ฉบับ 3 ตรงกับโค้ด) · ถ้าเอกสารขัดกับโค้ด ให้ยึดโค้ดและ `firestore.rules`
- **ความต่างจาก Spec เพราะใช้ Firebase แพ็กเกจ Spark (ฟรี):** ดู `docs/SPARK-NOTES.md`
- **ตั้งค่าครั้งแรก:** ดู `docs/SETUP.md`

## เริ่มใช้งานเร็ว

```bash
npm install
cp .env.example .env        # ใส่ค่า Firebase
npm run dev                 # เปิดที่ http://localhost:5173
npm test                    # unit test (ตารางสถานะตรงกับ firestore.rules)
npm run test:rules          # ทดสอบ Security Rules (ต้องมี firebase-tools + Java)
npm run deploy              # build + deploy hosting และ rules
```

## โครงสร้าง

```
firestore.rules            กฎความปลอดภัยทั้งหมด (Spark ไม่มี Cloud Functions จึงตรวจทุกอย่างที่นี่)
firestore.indexes.json     index ที่ query ต้องใช้
firebase.json              hosting (SPA rewrite) + emulators
public/                    manifest, service worker, ไอคอน
src/lib/                   status.js (เครื่องสถานะ) · api.js (การเขียนข้อมูลทั้งหมด) · data.js (hooks อ่านแบบเรียลไทม์)
                           session.jsx (คงการเข้าสู่ระบบ 9 ชม.) · draft.js (ฟอร์มค้าง 1 ชม.) · image.js (ย่อรูป ลบ EXIF)
                           seed.js (หมวด อาคาร จุดนอกอาคาร เบอร์ด่วน) · email.js (EmailJS ไม่บังคับ)
src/pages/                 หน้าผู้แจ้ง ผู้เยี่ยมชม
src/pages/admin/           หน้าผู้ดูแลระบบ
tests/unit                 node --test
tests/rules                emulator tests
docs/legacy-wireframes     ไวร์เฟรมจากต้นแบบ TownTrack เดิม (อ้างอิงเท่านั้น)
```

## อุปกรณ์ที่รองรับ

ทำงานผ่านเบราว์เซอร์ จึงใช้ได้ทุกอุปกรณ์ที่มีเบราว์เซอร์รุ่นใหม่ และติดตั้งลงหน้าจอหลักได้ (PWA)

| อุปกรณ์ | เบราว์เซอร์ที่ทดสอบควรใช้ | ติดตั้งลงหน้าจอหลัก |
|---|---|---|
| iPhone / iPad (iOS/iPadOS 16.4+) | Safari | ปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม |
| Android มือถือ/แท็บเล็ต | Chrome, Samsung Internet | เมนู → ติดตั้งแอป |
| Huawei มือถือ/แท็บเล็ต (ไม่มี Google Services) | Huawei Browser, Chrome (ถ้ามี) | เมนู → เพิ่มลงในหน้าจอหลัก |
| คอมพิวเตอร์ (ผู้ดูแลระบบ) | Chrome, Edge, Safari, Firefox | Chrome/Edge: ไอคอนติดตั้งในแถบที่อยู่ |

เลย์เอาต์: มือถือใช้แถบเมนูล่าง · ตั้งแต่ 900 px (แท็บเล็ตแนวนอน/คอมพิวเตอร์) ใช้เมนูด้านซ้าย · หน้าจัดการเรื่องแบ่ง 2 คอลัมน์ตั้งแต่ 1000 px · คิวผู้ดูแลระบบเป็นตารางบนจอใหญ่ การ์ดบนมือถือ
