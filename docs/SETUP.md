# ตั้งค่า RangPing ครั้งแรก (Firebase แพ็กเกจ Spark)

ใช้เวลาประมาณ 30 นาที ไม่ต้องผูกบัตร

## 1. สร้างโครงการ Firebase
1. ไปที่ https://console.firebase.google.com → Add project → ตั้งชื่อ เช่น `rangping` (Project ID เปลี่ยนทีหลังไม่ได้)
2. ปิด Google Analytics ได้

## 2. เปิดการเข้าสู่ระบบด้วยอีเมล
Build → Authentication → Get started → Sign-in method → **Email/Password** → Enable → Save
Authentication → Settings → **User account management**: เปิด "Email enumeration protection"
Authentication → Templates: เปลี่ยนภาษาอีเมลเป็นไทยได้ที่ "Template language"

## 3. สร้างฐานข้อมูล
Build → Firestore Database → Create database → Location: `asia-southeast1 (Singapore)` → Start in **production mode**

## 4. เพิ่มแอปเว็บและใส่ค่าใน .env
Project settings (รูปเฟือง) → Your apps → `</>` Web → ตั้งชื่อ → Register
คัดลอก `apiKey`, `authDomain`, `projectId`, `appId` ไปใส่ใน `.env` (สร้างจาก `.env.example`)

## 5. ติดตั้งเครื่องมือและ deploy กฎ
```bash
npm install -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc     # แก้ rangping-xxxxx เป็น Project ID ของคุณ
firebase deploy --only firestore       # ส่ง firestore.rules และ firestore.indexes.json
```
index ต้องสร้างเสร็จก่อน (ดูได้ที่ Firestore → Indexes ใช้เวลาไม่กี่นาที) ถ้ายังไม่เสร็จบางหน้าจะแสดงว่าโหลดไม่ได้

## 6. รันและสมัครบัญชีผู้ดูแลระบบ
```bash
npm run dev
```
1. เปิดเว็บ → สมัครด้วยอีเมล → กดลิงก์ยืนยันในอีเมล (หน้าเว็บพาเข้าหน้าหลักให้เอง ระบบสร้างชื่อผู้ใช้ให้อัตโนมัติ เบอร์มือถือถามตอนแจ้งเรื่องครั้งแรก)
2. ไปที่ Firebase Console → Firestore → `users` → เอกสารของคุณ → แก้ฟิลด์ `role` จาก `reporter` เป็น `admin`
   (นี่คือวิธีตั้งผู้ดูแลระบบคนแรก และวิธีกู้คืนถ้าเข้าแอปไม่ได้)
3. รีเฟรชหน้าเว็บ จะเห็นเมนูผู้ดูแลระบบ
4. ไปที่ **จัดการ → ตั้งค่าข้อมูล → ข้อมูลระบบ → นำเข้าข้อมูลตั้งต้น** (ทำครั้งเดียว)
5. แก้พิกัดและจำนวนชั้นของอาคารให้ตรงจริงในแท็บ "อาคาร" (ค่าตั้งต้นเป็นค่าประมาณ)

## 7. ขึ้นเว็บจริง (ฟรี)
```bash
npm run deploy
```
ได้ลิงก์ `https://<project-id>.web.app` · พิมพ์ QR จากเมนู **จัดการ → QR สำหรับพิมพ์** ไปติดที่จุดประชาสัมพันธ์ทุกอาคาร

## 8. (ไม่บังคับ) อีเมลแจ้งเตือนด้วย EmailJS
1. สมัคร https://www.emailjs.com (มีแพ็กเกจฟรีจำนวนจำกัดต่อเดือน) → เชื่อม Gmail ของโครงการเป็น Email Service
2. สร้าง Template ที่ใช้ตัวแปร `{{to_email}}` ในช่อง To, `{{subject}}` ในหัวเรื่อง, และ `{{message}}` `{{link}}` ในเนื้อหา
3. ใส่ Service ID, Template ID, Public Key และอีเมลผู้ดูแลระบบลง `.env` แล้ว build ใหม่

## 9. ทดสอบ Security Rules (แนะนำก่อนส่งงาน)
ต้องมี Java 11+ ในเครื่อง
```bash
npm run test:rules
```

## เช็กลิสต์ทดสอบบนอุปกรณ์จริง
- [ ] iPhone Safari: สแกน QR → เข้าสู่ระบบ → แจ้งเรื่องพร้อมถ่ายรูป → เพิ่มไปยังหน้าจอโฮม แล้วเปิดใหม่ยังอยู่ในระบบ
- [ ] iPad แนวตั้งและแนวนอน: เมนูเปลี่ยนจากแถบล่างเป็นเมนูซ้ายตอนแนวนอน
- [ ] Android Chrome: ติดตั้งแอป · กดเบอร์หอพักแล้วต่อสาย 1688 อัตโนมัติ
- [ ] Huawei Browser (มือถือและแท็บเล็ต): เข้าสู่ระบบ แจ้งเรื่อง ดูแผนที่
- [ ] คอมพิวเตอร์ผู้ดูแลระบบ: คิวเป็นตาราง · เลือกหลายเรื่องแล้วกดเสร็จทันที · ส่งออก CSV · พิมพ์ QR
- [ ] เปิดสองเครื่องพร้อมกัน: แจ้งเรื่องในเครื่องหนึ่ง อีกเครื่องเห็นภายในไม่กี่วินาที
- [ ] ผู้เยี่ยมชม: เห็นรายการเรื่องที่ผู้อื่นแจ้ง (ไม่มีรูป/รายละเอียด) · กดดูรายละเอียดแล้วต้องเข้าสู่ระบบก่อน แล้วกลับมาที่เรื่องนั้น
