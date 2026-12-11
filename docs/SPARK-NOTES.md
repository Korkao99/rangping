# ความต่างจาก Spec.md เพราะใช้ Firebase แพ็กเกจ Spark (ฟรี)

Spec.md ออกแบบบน Cloud Functions ซึ่งต้องใช้แพ็กเกจ Blaze ผู้ดูแลโครงการเลือกแพ็กเกจฟรี จึงปรับดังนี้ **`docs/intent.md` ฉบับ 10 และ `docs/Spec.md` ฉบับ 3 ปรับให้ตรงกับระบบจริงตามตารางนี้แล้ว** (ฉบับเก่ายังใช้ Cloud Functions/LINE ห้ามใช้อ้างอิง)

| เรื่อง | Spec (Blaze) | ระบบนี้ (Spark) | ผลกระทบ |
|---|---|---|---|
| ตรวจสิทธิ์และความถูกต้อง | Cloud Functions + Rules | **Security Rules อย่างเดียว** หน้าเว็บเขียนเป็น batch/transaction ที่ Rules ตรวจทั้งชุด | Rules ยาวและซับซ้อนขึ้น ต้องรัน `npm run test:rules` ก่อน deploy |
| การเปลี่ยนสถานะ + audit log ในธุรกรรมเดียว | Function | Rules บังคับว่าเปลี่ยนเรื่องได้เมื่อ `revision` เพิ่ม 1 และมี `auditLog/{caseId}_{revision}` ใน batch เดียวกัน | เหมือนเดิม (AC-16) |
| เลขเรื่อง | Function + transaction | transaction ฝั่งเว็บ + Rules ตรวจตัวนับ `counters/case-<ปี>` | id เอกสาร = `2026-15` แสดงเป็น `RP-2026-00015` |
| เข้าสู่ระบบด้วย LINE | custom token จาก Function | **ตัดออก** (ตกลงแล้ว) เหลืออีเมล + รหัสผ่าน | — |
| แจ้งเตือน LINE | Messaging API | **ตัดออก** | — |
| แจ้งเตือนอีเมล | Trigger Email + Gmail | **ไม่บังคับ** ผ่าน EmailJS จากเบราว์เซอร์ (ตั้งค่าใน `.env`) ไม่ตั้ง = แจ้งเตือนในระบบอย่างเดียว | ไม่มีคิวลองส่งใหม่ (AC-20 เหลือเฉพาะในระบบ) |
| ไฟล์รูป | Cloud Storage | **เก็บใน Firestore** เป็นรูปที่ย่อแล้ว (≤ ~500 KB/รูป) เพราะโครงการใหม่บนแพ็กเกจ Spark สร้าง Storage bucket ไม่ได้ | วิดีโอไม่รองรับ · การวาดลง canvas ลบ EXIF/GPS ให้ (AC-4) |
| งานตามเวลา (ปิดเรื่องหมดเวลา, ลบข้อมูลตามรอบ) | Cloud Scheduler | ปิดเรื่องหมดเวลา: รันอัตโนมัติเมื่อผู้ดูแลระบบเปิดแอป · ลบข้อมูลตามรอบ: ปุ่มในหน้า ตั้งค่าข้อมูล → ข้อมูลระบบ | ผู้ดูแลระบบต้องกดลบข้อมูลเดือนละครั้ง |
| บันทึกการเปิดดูข้อมูลผู้แจ้ง | Function `adminGetReporter` | ผู้ดูแลระบบอ่านจาก Firestore โดยตรง (Rules บันทึกการอ่านไม่ได้) | ไม่มี audit ของการเปิดดู |
| สรุปสำหรับผู้เยี่ยมชม | trigger | `caseSummaries/{caseId}` เขียนพร้อมทุกการเปลี่ยนแปลง Rules ตรวจว่าตรงกับเอกสารเรื่อง | เหมือนเดิม (AC-22) |
| ยืนยันสองชั้นผู้ดูแลระบบ | Identity Platform | ไม่มี (ต้องอัปเกรด) | อยู่ในรายการ "ตัดได้" ของ intent อยู่แล้ว |
| โควตา | — | Spark: อ่าน 50,000 / เขียน 20,000 / ลบ 20,000 ต่อวัน, พื้นที่ 1 GiB | พอสำหรับโปรเจกต์ รูปกินพื้นที่มากที่สุด จึงควรกดลบข้อมูลตามรอบ |
| "วันละ 10 เรื่อง" | วันตามเวลาไทย | วันตาม UTC (เริ่มนับใหม่ 07:00 น.) | เล็กน้อย |

ถ้าอนาคตเปิด Blaze ได้ ย้ายตรรกะใน `src/lib/api.js` ไปเป็น Cloud Functions ตาม Spec ได้โดยหน้าจอไม่ต้องเปลี่ยน

## ชื่อและฟิลด์ที่ต่างจาก Spec ฉบับ 2

Spec ฉบับ 2 เขียนก่อนตัดสินใจใช้ Spark ถ้าเจอชื่อทางซ้ายในเอกสารเก่า ให้ใช้ชื่อทางขวาในโค้ดจริง

| Spec ฉบับ 2 | โค้ดจริง |
|---|---|
| `guestBoard/{id}` (`reporterCount`) | `caseSummaries/{id}` (`count`, `status`, `floor`, `createdAt`, `guestVisible`) · ผู้เยี่ยมชมเห็นทุกเรื่องสาธารณะที่ยังไม่ปิด ไม่มีเกณฑ์ "ตั้งแต่ 3 คน" |
| `settings/app` แยกจาก `settings/public` | มีเฉพาะ `settings/public` (รวม `retentionDays`, `infoDeadlineDays`, `dailyCaseLimit`, `adminUid`) |
| `cases.code` | ไม่มี ใช้ id `2026-15` แปลงเป็น `RP-2026-00015` ตอนแสดง |
| `itemsFixedCount` | `itemsFixed` |
| `ratingAvg` | `ratingSum` + `ratingCount` |
| `private/limits {day, casesCreated}` | `{at, count}` |
| `infoRequests/{id}` | ฟิลด์ `infoNote`, `infoDeadline`, `infoAnswer`, `infoAnsweredAt` ในเอกสารเรื่อง |
| `media.path` (Storage) | `media.data` + `media.thumb` (data URL ในเอกสาร) |
| `admin/meta` + `purgeHold` | ไม่มี |
| `notifications.channels/attempts/digestKey` | ไม่มี มีแค่ `uid, caseId, type, title, body, link, createdAt, readAt` |
| `stats/daily-*` | ไม่มี หน้าสถิติคำนวณสดจากเรื่องย้อนหลังสูงสุด 2,000 เรื่อง |
| `maxAdmins` เป็นค่าตั้ง | ล็อก 1 คนใน Rules |
| `clientRequestId` กันส่งซ้ำ | ไม่มี ใช้การปิดปุ่มระหว่างส่ง |
| หน้ารายการ 20 เรื่อง / รูปย่อ 2,000 px | 30 เรื่อง (`PAGE_SIZE`) / 1,280 px (`IMAGE_MAX_SIDE`) |
| หน้าตั้งค่า 5 เส้นทาง | `/admin/settings` หน้าเดียวแบบแท็บ |
| `CANNOT_RATE_REJECTED` | ใช้ `NOT_DONE` |
| แถบ "ยกเลิก" 10 วินาที | ยังไม่ทำ |
| ส่งเรื่องได้แม้ออฟไลน์ | ส่งไม่ได้ (ออกเลขเรื่องเป็น transaction ที่ต้องออนไลน์) ฟอร์มที่กรอกค้างยังอยู่ในเครื่อง |

## ปัญหาที่พบตอนติดตั้งจริง

| อาการ | สาเหตุ | วิธีแก้ |
|---|---|---|
| `auth/configuration-not-found` ตอนสมัคร | ยังไม่ได้เปิด Email/Password ใน Console (CLI เปิดให้ไม่ได้) | Console → Authentication → Get started → Email/Password → Enable |
| Console ขึ้น "project does not exist or you do not have permission" | เบราว์เซอร์ login คนละบัญชีกับที่สร้างโปรเจกต์ | สลับบัญชี (ดูบัญชีของ CLI ด้วย `firebase login:list`) |
| สร้าง Project ID แล้ว "invalid characters" | Project ID รับเฉพาะ a-z 0-9 `-` | ใช้ภาษาอังกฤษพิมพ์เล็ก |
| สร้างฐานข้อมูลได้ 403 "API has not been used" | Firestore API เพิ่งเปิดยังไม่มีผล | รอ 1–2 นาทีแล้วรันซ้ำ |
| แจ้งเรื่อง/รับเรื่องไม่ได้ ขึ้น "ทำรายการนี้ไม่ได้ อาจหมดเวลา…" | ยังไม่ได้ deploy Rules · โทเคนเก่า (เข้าสู่ระบบเกิน 9 ชม. หรือยืนยันอีเมลจากอีกเครื่อง) · `settings/public` ยังไม่มี `dailyCaseLimit` ตอนที่ Rules ยังอ่านฟิลด์ตรง ๆ | `firebase deploy --only firestore` · ออก/เข้าสู่ระบบใหม่ · กด "นำเข้าข้อมูลตั้งต้น" (โค้ดและ Rules ปัจจุบันจัดการสองข้อหลังให้แล้ว) |
