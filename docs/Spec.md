# Spec.md — RangPing (ฉบับที่ 3: Firebase Spark)

> **เอกสารนี้คืออะไร:** ข้อกำหนดทางเทคนิคของระบบ **ตามที่พัฒนาจริง** แปลงจาก `intent.md` ฉบับที่ 10 และตรงกับโค้ดในโฟลเดอร์ `rangping/`
> `intent.md` บอก **ทำไมและอะไร** · `Spec.md` บอก **ทำอย่างไร** ถ้าสองเอกสารขัดกันเรื่องเจตนา ให้ถือ `intent.md` เป็นหลัก ถ้าขัดกับโค้ดเรื่องรายละเอียดเทคนิค ให้ถือ **โค้ดและ `firestore.rules`** เป็นหลักแล้วแก้เอกสาร
>
> **ต่างจากฉบับ 2:** ฉบับ 2 ออกแบบบน Cloud Functions (แพ็กเกจ Blaze) ฉบับนี้ใช้ **แพ็กเกจ Spark (ฟรี)** จึงไม่มี Cloud Functions / Storage / LINE / ยืนยันสองชั้น / งานตามเวลา ดูตารางเทียบใน `SPARK-NOTES.md`
>
> **ชื่อระบบ:** RangPing · ตัวย่อเลขเรื่อง `RP` · appId `com.rangping.app`
>
> **การอ้างอิง:** `[I-x]` = หัวข้อ x ใน intent.md · `[AC-n]` = เกณฑ์ยอมรับข้อ n ใน intent.md หัวข้อ 17

---

## สารบัญ

1. สถาปัตยกรรม
2. โครงสร้างโปรเจกต์
3. การตั้งค่า Firebase
4. การยืนยันตัวตนและเซสชัน
5. บทบาทและการตรวจสิทธิ์
6. โมเดลข้อมูล Firestore
7. เครื่องสถานะ (State machine)
8. ฟังก์ชันเขียนข้อมูล (`src/lib/api.js`)
9. Security Rules
10. รูปภาพ
11. การแจ้งเตือน
12. หน้าจอและเส้นทาง
13. ข้อมูลตั้งต้น (Seed)
14. การเก็บและลบข้อมูล
15. ค่าคงที่
16. รหัสข้อผิดพลาด
17. การทดสอบ และการโยงกับเกณฑ์ยอมรับ
18. การย้ายจากโค้ดต้นแบบ
19. สถานะงานพัฒนา
20. นอกขอบเขต Spec นี้

---

## 1. สถาปัตยกรรม

```mermaid
flowchart LR
  subgraph Client["เว็บแอป PWA (React 19 + Vite 7)"]
    UI[หน้าจอ src/pages] --> API["src/lib/api.js (เขียน)"]
    UI --> DATA["src/lib/data.js (อ่านเรียลไทม์)"]
  end
  API -- "batch / transaction" --> FS[(Cloud Firestore)]
  DATA -- "onSnapshot / getDocs" --> FS
  FS --- RULES["firestore.rules ตรวจทุกการเขียน"]
  API -- "อีเมล+รหัสผ่าน" --> AUTH[Firebase Auth]
  API -. "ไม่บังคับ" .-> EJS[EmailJS]
```

| หลัก | รายละเอียด |
|---|---|
| **ไม่มีเซิร์ฟเวอร์ของเราเอง** | แอปอ่านและเขียน Firestore โดยตรง ความปลอดภัยทั้งหมดอยู่ที่ `firestore.rules` |
| **เขียนเป็นชุดเดียว** | การเปลี่ยนสถานะ + event + audit log + summary + แจ้งเตือน อยู่ใน `runTransaction`/`writeBatch` เดียว และ Rules ตรวจทั้งชุดด้วย `getAfter()`/`existsAfter()` [I-7.2, AC-16] |
| **ข้อมูลส่วนตัวแยกเอกสาร** | เอกสาร `cases` ที่ผู้แจ้งทุกคนอ่านได้ ไม่มี uid ชื่อ อีเมล เบอร์ [I-12.2, AC-29] |
| **ภูมิภาค** | Firestore ที่ `asia-southeast1` |
| **ภาษา** | หน้าจอภาษาไทย ข้อความอยู่ในไฟล์หน้าเว็บโดยตรง (ยังไม่แยกไฟล์ i18n) |
| **PWA** | `public/manifest.webmanifest` + `public/sw.js` + ไอคอน ติดตั้งลงหน้าจอหลักได้ |

---

## 2. โครงสร้างโปรเจกต์

```
rangping/
├─ firebase.json                 # hosting (SPA rewrite) + emulators
├─ .firebaserc                   # (ไม่ commit) สร้างจาก .firebaserc.example
├─ .env                          # (ไม่ commit) สร้างจาก .env.example
├─ firestore.rules               # กฎความปลอดภัยทั้งหมด
├─ firestore.indexes.json
├─ index.html · vite.config.js · package.json
├─ public/                       # manifest, sw.js, ไอคอน
├─ src/
│  ├─ main.jsx · App.jsx         # เส้นทาง + เลย์เอาต์ + งานเมื่อผู้ดูแลระบบเปิดแอป
│  ├─ styles.css
│  ├─ components/                # ui.jsx (Toast, EmergencySheet, CaseCard ...) · CampusMap.jsx
│  ├─ lib/
│  │  ├─ firebase.js             # init + persistence + emulator
│  │  ├─ session.jsx             # คงเข้าสู่ระบบ 9 ชม. · viewAs
│  │  ├─ api.js                  # การเขียนข้อมูลทั้งหมด + errorMessage
│  │  ├─ data.js                 # hooks อ่านแบบเรียลไทม์ (useLiveQuery, useLiveDoc, useLookups, useSettings)
│  │  ├─ status.js               # เครื่องสถานะ (ต้องตรงกับ firestore.rules)
│  │  ├─ constants.js · seed.js · draft.js · image.js · email.js
│  └─ pages/
│     ├─ LoginPage · VerifyEmailPage · GuestPage · HomePage · MapPage
│     ├─ ReportPage · CaseDetailPage · NotificationsPage · MePage · SetupPage
│     └─ admin/ Queue · Case · Menu · Settings · Users · Stats · Audit · Qr
├─ tests/
│  ├─ unit/status.test.mjs       # node --test
│  └─ rules/rules.test.mjs       # Firestore Emulator
└─ docs/
   ├─ intent.md · Spec.md · SETUP.md · SPARK-NOTES.md
   └─ legacy-wireframes/         # ไวร์เฟรมต้นแบบเดิม (อ้างอิงเท่านั้น)
```

---

## 3. การตั้งค่า Firebase

### 3.1 โครงการ

| รายการ | ค่า |
|---|---|
| แพ็กเกจ | **Spark (ฟรี)** ไม่ต้องผูกบัตร |
| Firestore | Native mode, `asia-southeast1`, เริ่มแบบ production mode แล้ว deploy `firestore.rules` |
| Auth providers | **Email/Password** เท่านั้น · เปิด Email enumeration protection |
| Hosting | `dist/` (`npm run build`) |
| Storage / Functions / Scheduler | **ไม่ใช้** |

### 3.2 ค่าในเว็บ (`.env` สร้างจาก `.env.example`)

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
VITE_USE_EMULATORS=false            # true = ใช้ Emulator ในเครื่อง
# ไม่บังคับ: อีเมลแจ้งเตือนผ่าน EmailJS (เว้นว่าง = ในระบบอย่างเดียว)
VITE_EMAILJS_SERVICE_ID=
VITE_EMAILJS_TEMPLATE_ID=
VITE_EMAILJS_PUBLIC_KEY=
VITE_ADMIN_NOTIFY_EMAIL=            # อีเมลผู้ดูแลระบบที่รับแจ้งเรื่องใหม่
```

ถ้ายังไม่ใส่ `VITE_FIREBASE_API_KEY` และ `VITE_FIREBASE_PROJECT_ID` หน้าเว็บแสดง `SetupPage` (คู่มือตั้งค่า) แทนตัวแอป ค่า Firebase ในไฟล์นี้ไม่ใช่ความลับ ความปลอดภัยอยู่ที่ Rules

### 3.3 ขั้นตอนตั้งค่าและ deploy

ดู `docs/SETUP.md` (สร้างโปรเจกต์ → เปิด Email/Password → สร้าง Firestore → ใส่ `.env` → `firebase deploy --only firestore` → สมัครแล้วแก้ `role` เป็น `admin` ใน Console → กด "นำเข้าข้อมูลตั้งต้น" → `npm run deploy`)

### 3.4 ข้อควรระวังตอนติดตั้ง (พบจริงตอนตั้งค่า)

| อาการ | สาเหตุ | วิธีแก้ |
|---|---|---|
| `auth/configuration-not-found` ตอนสมัคร | ยังไม่ได้เปิด Authentication/Email-Password ใน Console (เปิดผ่าน CLI ไม่ได้) | Console → Authentication → Get started → Sign-in method → Email/Password → Enable |
| "The project does not exist or you do not have permission" ใน Console | เบราว์เซอร์ login คนละบัญชีกับที่สร้างโปรเจกต์ | สลับเป็นบัญชีที่สร้างโปรเจกต์ (`firebase login:list` ดูบัญชีของ CLI) |
| `firebase firestore:databases:create` ได้ 403 "API has not been used" | Firestore API เพิ่งถูกเปิด ยังไม่มีผล | รอ 1–2 นาทีแล้วรันซ้ำ |
| ตั้ง Project ID แล้ว error "invalid characters" | Project ID รับเฉพาะ a-z 0-9 และ `-` ยาว 6–30 ตัว | ใช้ภาษาอังกฤษพิมพ์เล็กเท่านั้น |
| แจ้งเรื่อง/รับเรื่องไม่ได้ ขึ้น "ทำรายการนี้ไม่ได้ อาจหมดเวลา…" | (1) ยังไม่ได้ deploy Rules (2) โทเคนเก่า: เข้าสู่ระบบเกิน 9 ชม. หรือยืนยันอีเมลจากอีกเครื่อง (3) `settings/public` ยังไม่มี `dailyCaseLimit` ตอนที่ Rules ยังอ่านฟิลด์ตรง ๆ | `firebase deploy --only firestore` · ออกจากระบบแล้วเข้าใหม่ (โค้ดปัจจุบันต่ออายุโทเคนเองก่อนแจ้งเรื่อง) · กด "นำเข้าข้อมูลตั้งต้น" (Rules ปัจจุบันมีค่าเริ่มต้นให้แล้ว) |
| เมนู "จัดการ" ไม่ขึ้นหลังแก้ `role` | หน้าเว็บอ่านโปรไฟล์ค้าง | รีเฟรช หรือออก/เข้าสู่ระบบใหม่ |

---

## 4. การยืนยันตัวตนและเซสชัน

### 4.1 สมัครและเข้าด้วยอีเมล [I-4.1]

```
สมัคร: signUpEmail(อีเมล, รหัสผ่าน ≥ 8 ตัว) → createUserWithEmailAndPassword
       → sendEmailVerification (ลิงก์กลับมาที่ origin) → หน้า "ตรวจอีเมลของคุณ"
       → ผู้ใช้กดลิงก์ → ระบบสร้างโปรไฟล์ให้เอง (4.2) → หน้าหลัก
เข้า:  signInEmail → ถ้ายังไม่ยืนยันอีเมล ดูได้แต่แจ้งเรื่องไม่ได้ (ฟอร์มแสดงหน้า "ยืนยันอีเมลก่อน" ส่งลิงก์ใหม่ได้)
ลืม:   resetPassword → sendPasswordResetEmail
```

Rules บังคับ `email_verified == true` ในโทเคนตอนสร้างเรื่อง ปุ่ม "ยืนยันแล้ว ไปต่อ" เรียก `refresh()` (reload + ขอโทเคนใหม่)

### 4.2 สร้างโปรไฟล์อัตโนมัติ (หลังยืนยันอีเมล)

ผู้ใช้ใหม่ไม่ต้องกรอกฟอร์มตั้งค่าบัญชี ขั้นตอนใน `src/App.jsx` (`Gate`):

1. เข้าสู่ระบบแล้วแต่ยังไม่มี `users/{uid}` และยังไม่ยืนยันอีเมล → `VerifyEmailPage` (ตรวจสถานะยืนยันเองทุก 5 วินาทีและเมื่อกลับมาที่แท็บ มีปุ่ม "ยืนยันแล้ว ไปต่อ" และ "ส่งอีเมลยืนยันอีกครั้ง")
2. ยืนยันแล้ว → `ProfileBootstrap` เรียก `autoCreateProfile(user)` → batch เดียว: `usernames/{lower}` + `users/{uid}` (`role: reporter`, `status: active`) · Rules ตรวจว่า `usernames` ถูกจองใน batch เดียวกัน (`existsAfter`)
3. Username สร้างจากชื่อหน้าอีเมล (เฉพาะ `[a-zA-Z0-9_.]` ไม่เกิน 12 ตัว) ต่อด้วยเลขสุ่ม 4 หลัก ถ้าซ้ำสุ่มใหม่ได้สูงสุด 6 ครั้ง (`USERNAME_RE` = `^[a-zA-Z0-9_.ก-๙]{3,20}$`) · Rules ไม่ให้เปลี่ยน Username ภายหลัง
4. สร้างเสร็จ `Gate` พาเข้าหน้าหลักทันที (หรือ `next` ถ้ามาจาก QR → `/report`)
5. **เบอร์มือถือ** (`PHONE_RE` = `^0[689]\d{8}$`) ขอครั้งเดียวตอนแจ้งเรื่องครั้งแรก: `ReportPage` แสดง `PhonePrompt` ถ้ายังไม่มี `private/profile.phone` แล้วเรียก `savePhone()` (สร้าง `private/profile` พร้อมอีเมล) ฟอร์มที่กรอกค้างยังอยู่ · แก้เบอร์ภายหลังที่ `/me`

ผู้ใช้เดิมที่มีโปรไฟล์อยู่แล้วไม่ผ่านขั้นตอนนี้ (ถ้ายังไม่ยืนยันอีเมล ดูหน้าหลักได้ แต่ฟอร์มแจ้งเรื่องแสดง `VerifyPrompt`)

### 4.3 คงการเข้าสู่ระบบ 9 ชั่วโมง [I-4.2, AC-24–28]

| ชั้น | การทำงาน |
|---|---|
| ที่เก็บ | `setPersistence(auth, browserLocalPersistence)` (`src/lib/firebase.js`) ปิดเปิดเบราว์เซอร์ยังอยู่ในระบบ |
| `SessionProvider` | เมื่อโทเคนเปลี่ยน อ่าน `authTime` จาก `getIdTokenResult()` · ถ้าเกิน 9 ชม. → `signOut` · ไม่เกิน → ตั้ง `setTimeout` ให้ออกตรงเวลา (ยิง event `rp:session-expiring` ให้ฟอร์มบันทึก draft ก่อน) |
| ตอนกลับมาที่แท็บ | ตัวจับเวลาหยุดนับเมื่อคอมพิวเตอร์ sleep จึงตรวจซ้ำตอน `visibilitychange`/`focus` ถ้าครบ 9 ชม. แล้วออกจากระบบ |
| ก่อนแจ้งเรื่อง | `createCase` เรียก `ensureFreshToken()`: ถ้าใกล้ครบ 9 ชม. (เหลือ < 1 นาที) → บันทึก draft + ออกจากระบบ + ขึ้น `SESSION_EXPIRED` · ถ้าโทเคนยังเป็น `email_verified = false` → `reload()` แล้วขอโทเคนใหม่ ถ้ายังไม่ยืนยันจริง → `EMAIL_NOT_VERIFIED` |
| Security Rules | `sessionValid()` ตรวจ `request.time - auth_time*1000 < 9 ชม.` ทุกคำขอ (แก้เวลาในเครื่องก็ไม่ผ่าน) |
| ระงับ/ถอนสิทธิ์ | Rules อ่าน `users/{uid}.status` และ `.role` ทุกคำขอ จึงมีผลทันที [AC-28] |

`auth_time` คือเวลา **เข้าสู่ระบบ** ไม่เปลี่ยนตอนต่ออายุโทเคน จึงนับคงที่ตามที่ตกลง

### 4.4 เก็บฟอร์มค้าง 1 ชั่วโมง [I-4.2, AC-27]

- คีย์ `localStorage`: `rp.reportDraft.v1` (`DRAFT_KEY`) · `src/lib/draft.js`
- บันทึกเมื่อฟอร์มเปลี่ยน และก่อนออกจากระบบ (event `rp:session-expiring`)
- ตอนแอปเริ่มทำงานเรียก `purgeOldDraft()` ลบ draft ที่เกิน `DRAFT_MS` (1 ชม.)
- ส่งเรื่องสำเร็จ หรือกด "+1 เรื่องนี้แทน" → ลบ draft
- รูปอยู่ในฟอร์มเป็นข้อมูลในเครื่อง ไม่มีพาธไฟล์อัปโหลดชั่วคราว (ไม่มี Storage)
- `rp.lastPlace.v1` (`LAST_PLACE_KEY`) เก็บ "สถานที่ล่าสุด" เสนอเป็นตัวเลือกแรกในฟอร์ม

### 4.5 ผู้เยี่ยมชม [I-4.1]

ไม่เข้าสู่ระบบใดเลย (ไม่ใช้ anonymous auth) ปุ่ม "เข้าแบบผู้เยี่ยมชม" ที่หน้า `/login` พาไป `/guest` อ่านได้เฉพาะคอลเลกชันที่ Rules เปิด `allow read: if true` คือข้อมูลอ้างอิง `settings/public` และ `caseSummaries` ที่ `guestVisible == true` (หัวข้อ 6.4, 9) · เห็นรายการเรื่องที่ผู้อื่นแจ้ง แต่กดเข้าหน้า `/cases/:id` แล้ว `Gate` พาไป `/login?next=/cases/:id` ก่อนและกลับมาที่เรื่องนั้นหลังเข้าสู่ระบบ

---

## 5. บทบาทและการตรวจสิทธิ์

| บทบาท | อยู่ที่ | ค่า |
|---|---|---|
| ผู้เยี่ยมชม | ไม่มีเอกสาร | ไม่ได้เข้าสู่ระบบ |
| ผู้แจ้ง | `users/{uid}.role` | `"reporter"` |
| ผู้ดูแลระบบ | `users/{uid}.role` | `"admin"` · **มีได้ 1 คน** ล็อกใน Rules (หัวข้อ 9) |

**ฟังก์ชันตรวจสิทธิ์ใน `firestore.rules`**

```
sessionValid()   เข้าสู่ระบบอยู่ และ auth_time ไม่เกิน 9 ชม.
active()         sessionValid() และมี users/{uid} และ status == 'active'
isAdmin()        active() และ role == 'admin'
emailVerified()  request.auth.token.email_verified == true
isCaseReporter(caseId)  uid อยู่ใน cases/{id}/private/owner.reporterUids
```

**ไม่ใช้ custom claims เก็บบทบาท** เพราะ claims ค้างในโทเคนได้นานประมาณ 1 ชม. หลังถอนสิทธิ์ [I-12.2 ข้อ 3, AC-6]

**การสลับมุมมอง** (ผู้ดูแลระบบดูแบบผู้แจ้ง/ผู้เยี่ยมชม) เป็นแค่ state ในหน้าเว็บ (`viewAs` ใน `session.jsx`) ไม่เปลี่ยนโทเคนและสิทธิ์จริง [AC-8]

**ตั้งผู้ดูแลระบบคนแรก / กู้คืน:** แก้ `users/{uid}.role` เป็น `admin` ใน Firebase Console (ผู้ดูแลระบบเป็นเจ้าของโครงการ [I-3.2]) เมื่อผู้ดูแลระบบเปิดแอป `ensureAdminUid()` จะบันทึก `settings/public.adminUid` ให้เอง

**โอนสิทธิ์:** `adminTransfer(adminUid, toUid)` เขียน batch เดียว: `settings/public.adminUid = toUid`, `users/{toUid}.role = admin`, `users/{adminUid}.role = reporter`, audit log, แจ้งเตือนผู้รับ Rules ตรวจว่าสามอย่างแรกเกิดพร้อมกัน จึงมี admin คนเดียวเสมอ [AC-7]

---

## 6. โมเดลข้อมูล Firestore

ชนิดข้อมูล: `ts` = Timestamp · `?` = ไม่บังคับ · ชื่อและฟิลด์ตรงกับโค้ดและ `firestore.rules` (`caseKeys()` กำหนดฟิลด์ที่เอกสารเรื่องมีได้)

### 6.1 ผู้ใช้

| พาธ | อ่าน | เนื้อหา |
|---|---|---|
| `users/{uid}` | เจ้าของ, admin | `username` · `usernameLower` · `displayName` · `role` (`reporter\|admin`) · `status` (`active\|suspended`) · `createdAt` |
| `users/{uid}/private/profile` | เจ้าของ, admin | `email` · `phone` · `createdAt` · `updatedAt` |
| `users/{uid}/private/limits` | เจ้าของ (ใช้นับโควตา) | `{at, count}` จำนวนเรื่องที่แจ้งในวัน (UTC) |
| `users/{uid}/prefs/notifications` | เจ้าของ | `{externalEnabled: bool}` |
| `users/{uid}/myCases/{caseId}` | เจ้าของ, admin | `{relation: "reporter"\|"coReporter", addedAt}` ใช้แสดงแท็บ "ของฉัน" |
| `usernames/{usernameLower}` | ดูกติกาใน Rules | `{uid}` กันชื่อซ้ำ |

### 6.2 ข้อมูลอ้างอิง (ทุกคนอ่านได้ รวมผู้เยี่ยมชม · เขียนได้เฉพาะ admin ผ่าน `adminUpsert`)

| คอลเลกชัน | ฟิลด์ |
|---|---|
| `buildings/{id}` | `code` ("11", "9A") · `name` · `parentCode?` · `floors` · `lat` · `lng` · `sort` · `active` |
| `locationPoints/{id}` | `kind` · `name` · `lat` · `lng` · `sort` · `active` |
| `categories/{id}` | `name` · `icon` · `publicVisible` · `sort` · `active` · `helpText?` · `subcategories: [{id, name, icon?, defaultPriority, isUrgent, callOnly, active}]` |
| `emergencyContacts/{id}` | `phone` · `dial` · `label` · `whenToUse` · `sort` · `active` · `extraLines?` |
| `settings/public` | `adminUid` · `dailyCaseLimit` (10) · `infoDeadlineDays` (7) · `retentionDays` (120) · `adminAway: {enabled, message, until?}` · `dormContacts: {"9A": "ต่อ 2846", ...}` · **ไม่มี `settings/app`** · ถ้า `dailyCaseLimit` หายไป Rules ใช้ค่าเริ่มต้น 10 · `summaryVersion` (2) บอกว่าสรุปผู้เยี่ยมชมถูกสร้างใหม่แล้ว |

### 6.3 เรื่อง (Case)

`cases/{caseId}` — id = `<ปี>-<ลำดับ>` เช่น `2026-15` แสดงเป็น `RP-2026-00015` (`caseCode()` ใน `status.js`) **ไม่มีฟิลด์ `code`**
อ่าน: ผู้แจ้งที่เข้าสู่ระบบถ้า `publicVisible && !hidden` · เจ้าของ/ผู้แจ้งร่วม · admin
**ห้ามมี uid ชื่อ อีเมล เบอร์ ของผู้ใดในเอกสารนี้** [AC-29]

| ฟิลด์ | ชนิด | หมายเหตุ |
|---|---|---|
| `categoryId` | string | |
| `items` | `[{subcategoryId, otherText?, fixed}]` | 1–10 รายการ [I-7.2] |
| `itemsTotal` / `itemsFixed` | number | "แก้แล้ว x จาก y" [AC-14] |
| `location` | `{buildingId?, locationPointId?, floor?, roomText?, placeNote?, lat?, lng?}` | |
| `description` | string? | ≤ 1,000 ตัวอักษร |
| `status` | หัวข้อ 7 | |
| `priority` / `priorityRank` | `urgent\|high\|normal\|low` / 0–3 | เรียงคิวด้วย `priorityRank` |
| `publicVisible` / `hidden` / `hiddenReason?` | bool / bool / string | `publicVisible` คัดลอกจากหมวด Rules ตรวจให้ตรงกับหมวด |
| `revision` | number | เริ่ม 1 เพิ่มทีละ 1 ทุกการเปลี่ยนแปลงโดยผู้ดูแลระบบ/ผู้แจ้งตอบข้อมูล |
| `reporterCount` / `voteCount` / `followerCount` / `mediaCount` / `linkedFromCount` | number | |
| `linkedToCaseId?` | string | เมื่อ `LINKED` |
| `rejectReason?` / `rejectNote?` | string | |
| `doneNote?` / `unfixedNote?` | string | |
| `infoNote?` / `infoDeadline?` | string / ts | เมื่อ `NEEDS_INFO` |
| `infoAnswer?` / `infoAnsweredAt?` | string / ts | เมื่อผู้แจ้งตอบ |
| `ratingSum` / `ratingCount` | number | คะแนนเฉลี่ย = `ratingSum / ratingCount` |
| `coverThumb?` | string | รูปย่อรูปแรก (data URL < 60,000 ตัวอักษร) ใช้ในรายการ |
| `createdAt` / `updatedAt` / `closedAt?` / `purgedAt?` | ts | |

Subcollection ของเรื่อง

| พาธ | อ่าน | เนื้อหา |
|---|---|---|
| `private/owner` | เจ้าของ/ผู้แจ้งร่วม, admin | `reporterUid` · `reporterUids: string[]` · `coReporters: [{uid, sourceCaseId, joinedAt}]` |
| `events/{eid}` | ผู้ที่อ่านเรื่องได้ | `action` · `fromStatus` · `toStatus` · `publicText` · `at` (ไม่มี uid) |
| `media/{mid}` | ผู้ที่อ่านเรื่องได้ | `kind` (`report`) · `data` (data URL < 700,000 ตัวอักษร) · `thumb` · `width` · `height` · `createdAt` |
| `notes/{nid}` | admin | `text` · `at` |
| `votes/{uid}` | เจ้าของเอกสาร, admin | `at` |
| `follows/{uid}` | เจ้าของเอกสาร, admin | `at` |
| `ratings/{uid}` | เจ้าของเอกสาร, admin | `score` 1–5 · `comment?` ≤ 500 · `at` |

**ไม่มีในฉบับ Spark:** `admin/meta` (`purgeHold`) · `infoRequests` (ใช้ฟิลด์ `info*` ในเอกสารเรื่อง)

### 6.4 สรุปสำหรับผู้เยี่ยมชม

`caseSummaries/{caseId}` — อ่าน: ทุกคนถ้า `guestVisible == true` · admin อ่านได้ทั้งหมด

| ฟิลด์ | หมายเหตุ |
|---|---|
| `categoryId` · `buildingId` · `locationPointId` · `floor` | ตรงกับเอกสารเรื่อง |
| `status` | ตรงกับเอกสารเรื่อง |
| `createdAt` | เวลาแจ้ง (ตรงกับเอกสารเรื่อง) ใช้เรียงและแสดง "x ชม.ที่แล้ว" |
| `count` | `reporterCount + voteCount` |
| `guestVisible` | `publicVisible && !hidden && เรื่องยังไม่ปิด` (**ไม่มีเงื่อนไขจำนวนผู้แจ้งแล้ว**) |
| `updatedAt` | |

ไม่มีข้อความที่ผู้แจ้งพิมพ์ (`description`, `otherText`) รายการย่อย รูป หรือข้อมูลผู้แจ้ง จึงไม่มีทางรั่วจากตารางนี้ และ Rules ปฏิเสธฟิลด์ที่ไม่อยู่ในรายการ

หน้าเว็บเขียน summary **พร้อมทุกการเปลี่ยนเรื่อง** (ใน transaction เดียวกัน) และ Rules (`summaryValid`) ตรวจว่าตรงกับเอกสารเรื่องหลังเขียน [AC-22] เมื่อลบข้อมูลตามรอบ summary ถูกลบ

### 6.5 ระบบ

| พาธ | อ่าน | เนื้อหา |
|---|---|---|
| `counters/case-{ปี}` | ไม่มี (แอปอ่านผ่าน transaction) | `{next}` |
| `notifications/{nid}` | ผู้รับ | `uid` · `caseId?` · `type` · `title` · `body` · `link` · `createdAt` · `readAt?` |
| `auditLog/{id}` | admin | `actorUid` · `action` · `targetType` · `targetId` · `before?` · `after?` · `at` · id ของเรื่องคือ `{caseId}_{revision}` |

**ไม่มีในฉบับ Spark:** `lineIndex` · `mail` · `stats/daily-*` · `processedEvents` · `settings/app` · ฟิลด์ `channels/attempts/digestKey` ของ notifications

### 6.6 Index (`firestore.indexes.json`)

| คอลเลกชัน | ฟิลด์ | ใช้กับ |
|---|---|---|
| `cases` | `publicVisible ↑, hidden ↑, createdAt ↓` | รายการสาธารณะ |
| `cases` | `publicVisible ↑, hidden ↑, status ↑, createdAt ↓` | กรองสถานะ |
| `cases` | `publicVisible ↑, hidden ↑, location.buildingId ↑, status ↑` | กรองอาคาร / หาเรื่องคล้ายกัน |
| `cases` | `status ↑, priorityRank ↑, createdAt ↑` | คิวผู้ดูแลระบบ |
| `cases` | `status ↑, createdAt ↓` | รายการตามสถานะ |
| `notifications` | `uid ↑, createdAt ↓` | กระดิ่ง |

index ต้องสร้างเสร็จก่อน (Console → Firestore → Indexes) ถ้ายังไม่เสร็จ บางหน้าจะแสดงว่าโหลดไม่ได้

query รายการสาธารณะต้องใส่ `where("publicVisible","==",true)` และ `where("hidden","==",false)` เสมอ มิฉะนั้น Rules ปฏิเสธทั้ง query

---

## 7. เครื่องสถานะ (State machine)

นิยามไว้ที่ `src/lib/status.js` (ตารางสถานะ/การกระทำ/ตรวจข้อมูลที่ต้องมี) ใช้ในหน้าเว็บเพื่อแสดงปุ่มที่กดได้ และ **ต้องตรงกับ `allowedNext()` และ `statusRequirements()` ใน `firestore.rules`** ซึ่งเป็นตัวบังคับจริง (unit test `tests/unit/status.test.mjs` ตรวจว่าสองที่ตรงกัน)

### 7.1 สถานะ

| สถานะ | ข้อความถึงผู้แจ้ง | ปิดแล้ว |
|---|---|---|
| `NEW` | แจ้งเรื่องแล้ว | |
| `RECEIVED` | รับเรื่องแล้ว | |
| `IN_PROGRESS` | กำลังดำเนินการ | |
| `NEEDS_INFO` | รอข้อมูลจากคุณ | |
| `DONE` | เสร็จสิ้น | ✓ |
| `REJECTED` | ไม่รับดำเนินการ | ✓ |
| `LINKED` | รวมกับเรื่อง {code} แล้ว | ✓ |

### 7.2 การกระทำ

| การกระทำ | จาก | ไป | ใคร | ข้อมูลที่ต้องมี | event ที่บันทึก |
|---|---|---|---|---|---|
| `accept` | NEW | RECEIVED | admin | — | accept |
| `start` | RECEIVED | IN_PROGRESS | admin | — | start |
| `complete` | RECEIVED, IN_PROGRESS | DONE | admin | `doneNote` (≥ 1 ตัว) · ถ้ายังมีรายการไม่ติ๊ก ต้องมี `unfixedNote` | complete |
| `quickDone` | NEW | DONE | admin | `doneNote` | accept **และ** complete (2 events เวลาเดียวกัน) [AC-13] |
| `reject` | NEW, RECEIVED, IN_PROGRESS | REJECTED | admin | `rejectReason` จากรายการ 7.3 | reject |
| `requestInfo` | RECEIVED, IN_PROGRESS | NEEDS_INFO | admin | `infoNote` · กำหนดส่ง = now + `infoDeadlineDays` เก็บเป็น `infoNote`/`infoDeadline` ในเอกสารเรื่อง | requestInfo |
| `answerInfo` | NEEDS_INFO | RECEIVED | ผู้แจ้ง/ผู้แจ้งร่วม | `answer` (≤ 1,000 ตัวอักษร เก็บเป็น `infoAnswer`) | answerInfo |
| `expireInfo` | NEEDS_INFO | DONE | ระบบ (รันเมื่อผู้ดูแลระบบเปิดแอป) | — (`doneNote` = "ปิดอัตโนมัติ: ไม่ได้รับข้อมูลเพิ่มภายในกำหนด") | expireInfo |
| `link` | NEW, RECEIVED | LINKED | admin | `targetCaseId` | link (ทั้งสองเรื่อง) |

ทุกการกระทำของ admin ต้องส่ง `expectedRevision` ถ้าไม่ตรงกับ `revision` ปัจจุบัน → `REVISION_CONFLICT` [AC-15]

การกระทำอื่นที่ไม่เปลี่ยนสถานะ (ยังต้องส่ง `expectedRevision`, เพิ่ม `revision`, บันทึก audit log)

| การกระทำ | ใช้ได้ตอน | หมายเหตุ |
|---|---|---|
| `setItemFixed` | RECEIVED, IN_PROGRESS | ติ๊ก/ยกเลิกติ๊กรายการ แจ้งเตือนผู้แจ้งเมื่อติ๊ก [AC-14] |
| `setPriority` | ทุกสถานะที่ยังไม่ปิด | |
| `changeCategory` | NEW, RECEIVED, IN_PROGRESS | ต้องส่งรายการย่อยใหม่ด้วย และคำนวณ `publicVisible` ใหม่ |
| `hide` / `unhide` | ทุกสถานะ | `hide` ต้องมีเหตุผล |
| `addNote` | ทุกสถานะ | บันทึกภายใน · เรียก `addNote()` แยก **ไม่เพิ่ม `revision` และไม่ต้องส่ง `expectedRevision`** (เขียน `notes` + audit log) |

### 7.3 เหตุผลการปฏิเสธ (`rejectReason`)

`NOT_RESPONSIBLE` ไม่อยู่ในความรับผิดชอบ · `NOT_FOUND` ตรวจแล้วไม่พบปัญหา · `NEEDS_BUDGET` ต้องดำเนินการผ่านงบประมาณ · `NOT_A_PROBLEM` ไม่ใช่ปัญหา (ของหาย ข้อเสนอแนะ คำถาม) · `INAPPROPRIATE` ไม่เหมาะสม · `FALSE_REPORT` ข้อมูลเท็จ · `OTHER` อื่น ๆ (ต้องมี `rejectNote`)

> **หมายเหตุ:** คอลัมน์ "ใช้ได้ตอน" ของการกระทำที่ไม่เปลี่ยนสถานะ (`setItemFixed`, `setPriority`, `changeCategory`, `hide`, `unhide`) จำกัดที่หน้าจอ ส่วน Rules ตรวจเฉพาะ `revision` + audit log + ว่าเป็นผู้ดูแลระบบ · ไม่มี `addResolutionMedia` (รูปหลังแก้ไข) ในฉบับ Spark

### 7.4 การทดสอบตารางสถานะ

- `tests/unit/status.test.mjs` ตรวจว่า (1) ตารางในโค้ดตรงกับ `firestore.rules` (2) ทุกการกระทำของผู้ดูแลระบบเป็นการเปลี่ยนสถานะที่อนุญาต (3) สถานะที่ปิดแล้วทำอะไรต่อไม่ได้ (4) ปฏิเสธต้องมีเหตุผล (5) ปิดเรื่องต้องมีข้อความ และรายการที่ไม่ติ๊กต้องมีเหตุผล (6) ทำผิดสถานะไม่ได้ (7) เลขเรื่องและความเร่งด่วน [AC-10, AC-11]
- `tests/rules/rules.test.mjs` ตรวจที่ Emulator ว่า Rules ปฏิเสธการข้ามสถานะ การปฏิเสธโดยไม่มีเหตุผล และการเปลี่ยนสถานะโดยผู้แจ้งเอง
- ตารางเต็ม `สถานะ × การกระทำ × บทบาท` ยังไม่ได้สร้างอัตโนมัติ (ช่องว่างที่ควรเติมถ้ามีเวลา)

---

## 8. ฟังก์ชันเขียนข้อมูล (`src/lib/api.js`)

ไม่มี Cloud Functions ฟังก์ชันทั้งหมดรันในเบราว์เซอร์ และ **Security Rules คือผู้ตรวจจริง** ถ้าหน้าเว็บถูกแก้ Rules ยังปฏิเสธ ข้อผิดพลาดใช้ `AppError(code, message)` และ `errorMessage()` แปลงเป็นข้อความไทย (หัวข้อ 16)

### 8.1 บัญชีผู้ใช้

| ฟังก์ชัน | ทำอะไร |
|---|---|
| `signUpEmail(email, password)` | สร้างบัญชี + ส่งลิงก์ยืนยันอีเมล |
| `signInEmail` · `resetPassword` · `resendVerification` · `logout` | ตามชื่อ |
| `usernameAvailable(username)` | อ่าน `usernames/{lower}` |
| `autoCreateProfile(user)` | batch: `usernames` + `users` (สร้าง Username จากอีเมล ไม่มี `private/profile`) · เรียกจาก `ProfileBootstrap` |
| `savePhone(user, phone)` | `private/profile` (อีเมล + เบอร์) ครั้งแรกที่แจ้งเรื่อง |
| `updatePhone(uid, phone)` · `setExternalNotify(uid, enabled)` | เขียนโปรไฟล์/ตั้งค่าแจ้งเตือนของตน |
| `deleteMyAccount(uid, usernameLower)` | batch ลบ `private/profile`, `prefs`, `usernames`, `users` แล้วลบบัญชี Auth · ผู้ดูแลระบบลบตัวเองไม่ได้ (Rules) · **ข้อจำกัด:** เรื่องที่เคยแจ้งยังมี uid ใน `private/owner` และ `myCases`/`limits` ไม่ถูกลบ [ต้องปรับถ้าต้องการลบสมบูรณ์] |

### 8.2 เรื่อง (ผู้แจ้ง)

| ฟังก์ชัน | เขียนอะไรในชุดเดียว | Rules / ข้อผิดพลาดที่ตรวจ |
|---|---|---|
| `createCase({uid, form, images, category, settings})` | `ensureFreshToken()` ก่อน แล้ว transaction: อ่าน `counters/case-{ปี}` + `users/{uid}/private/limits` → เขียน `limits`, `counters`, `cases/{id}`, `private/owner`, `events` (create), `users/{uid}/myCases/{id}`, `auditLog/{id}_1`, `caseSummaries/{id}`, `media/*`, แจ้งเตือนผู้ดูแลระบบ · `priority` = ระดับสูงสุดของรายการย่อย | `newCaseValid`: เข้าสู่ระบบ + ยืนยันอีเมล + ฟิลด์ตรง `caseKeys()` + เลขเรื่องจากตัวนับ + `publicVisible` ตรงหมวด + `reporterCount=1` ฯลฯ + `limitsValid` · `RATE_LIMITED` (เกิน `dailyCaseLimit` ต่อวัน UTC) |
| `setVote(uid, caseId, on, threshold)` | `votes/{uid}` + `voteCount` + `caseSummaries` | `counterUpdateValid` · +1 เรื่องตัวเองไม่ได้ · เรื่องต้องสาธารณะและยังเปิด |
| `setFollow(uid, caseId, on)` | `follows/{uid}` + `followerCount` | `counterUpdateValid` |
| `answerInfo(uid, caseId, answer, settings)` | `status NEEDS_INFO→RECEIVED`, `infoAnswer`, `revision+1`, `events`, `auditLog`, `caseSummaries`, แจ้งเตือนผู้ดูแลระบบ | `answerInfoValid` (ต้องเป็นผู้แจ้ง/ผู้แจ้งร่วม) · `INVALID_TRANSITION` |
| `rateCase(uid, caseId, score, comment)` | `ratings/{uid}` + `ratingSum`/`ratingCount` | `ratingUpdateValid` · `NOT_DONE` (รวมกรณี REJECTED) · `ALREADY_RATED` |
| `markRead(id)` · `markAllRead(list)` | `readAt` ของแจ้งเตือนตน | Rules อนุญาตแก้เฉพาะ `readAt` |

### 8.3 เรื่อง (ผู้ดูแลระบบ)

| ฟังก์ชัน | ทำอะไร |
|---|---|
| `adminTransition({adminUid, caseId, action, expectedRevision, input, settings})` | transaction: ตรวจ `revision` (`REVISION_CONFLICT`) → ตรวจตาราง 7.2 และข้อมูลที่ต้องมี (`validateAction`) → เขียนเรื่อง (`status`, `revision+1`, `closedAt` ถ้าปิด) → `events` (`quickDone` เขียน 2 events) → `auditLog/{id}_{rev}` → `caseSummaries` → แจ้งเตือนผู้แจ้ง ผู้แจ้งร่วม ผู้ติดตาม → หลังสำเร็จส่งอีเมล (ถ้าตั้ง EmailJS) |
| `adminUpdate({adminUid, caseId, expectedRevision, op, payload, settings})` | `op` = `setItemFixed` (แจ้งเตือน `ITEM_FIXED`) · `setPriority` · `changeCategory` (คำนวณ `publicVisible` ใหม่ ล้างรายการติ๊ก) · `hide` (บังคับ `reason` → `REASON_REQUIRED`) · `unhide` · เพิ่ม `revision` + audit + summary |
| `addNote(adminUid, caseId, text)` | `notes` + audit (ไม่เพิ่ม `revision`) |
| `linkCase({adminUid, sourceId, targetId, expectedRevision, settings})` | transaction เดียว: ย้าย votes/follows (นับซ้ำครั้งเดียว) · เพิ่มผู้แจ้งของ source เป็น coReporter ของ target · รวมรายการย่อยที่หมวดเดียวกัน · source เป็น `LINKED` · events + audit ทั้งสองเรื่อง · summary ทั้งสอง · แจ้งเตือน `CASE_LINKED` · ข้อผิดพลาด `LINK_SELF`, `LINK_INVALID_TARGET`, `LINK_TOO_LARGE` (จำนวนเอกสารที่ย้ายเกินขีดจำกัด transaction) · ข้อมูลผู้แจ้งและรูปของ source ไม่ถูกลบ [AC-17–18] |
| `expireOverdueInfo(adminUid, settings)` | หาเรื่อง `NEEDS_INFO` ที่ `infoDeadline` ผ่านแล้ว (สูงสุด 50) เรียก `adminTransition` action `expireInfo` ทีละเรื่อง · รันอัตโนมัติเมื่อผู้ดูแลระบบเปิดแอป และกดเองได้ |

### 8.4 ผู้ดูแลระบบ: ผู้ใช้ ข้อมูลอ้างอิง และงานระบบ

| ฟังก์ชัน | ทำอะไร |
|---|---|
| `adminSetUserStatus(adminUid, uid, status, reason)` | `users/{uid}.status` + audit · ระงับตัวเองไม่ได้ (Rules) · มีผลทันทีเพราะ Rules อ่าน `status` ทุกคำขอ |
| `adminTransfer(adminUid, toUid)` | โอนสิทธิ์ (หัวข้อ 5) |
| `ensureAdminUid(adminUid, settings)` | บันทึก `settings/public.adminUid` ถ้ายังไม่ตรง |
| `adminUpsert(adminUid, collectionName, id, data)` | เขียนข้อมูลอ้างอิง/`settings` + audit ใน batch เดียว |
| `importSeed(adminUid)` | เขียนข้อมูลตั้งต้นทั้งหมด (หัวข้อ 13) · **เขียนทับค่าที่แก้ไว้** |
| `purgeExpired(adminUid, settings)` | ลบข้อมูลตามรอบ (หัวข้อ 14) |
| `toCsv(rows, lookups)` | สร้าง CSV ไม่มีข้อมูลส่วนตัว (หน้าสถิติ) |

### 8.5 อ่านข้อมูล (`src/lib/data.js`)

`useLiveQuery(fn, deps)` / `useLiveDoc` ฟังด้วย `onSnapshot` · ถ้า listener ผิดพลาด (ที่ไม่ใช่ `permission-denied`) จะดึงด้วย `getDocs` ทุก 30 วินาทีจนกว่าจะกลับมา [AC-1] · `useLookups()` รวมหมวด อาคาร จุด ให้ใช้ค้นชื่อ · `useSettings()` อ่าน `settings/public` (ถ้าไม่มี ใช้ค่าจาก `seed.js`)

---

## 9. Security Rules

ตัวบังคับจริงอยู่ที่ [`firestore.rules`](../firestore.rules) ทั้งไฟล์ (ไม่คัดลอกมาไว้ที่นี่เพื่อไม่ให้ล้าสมัย) หลักการ:

1. **ทุกคำขอต้อง `sessionValid()`** (ยกเว้นอ่านข้อมูลอ้างอิงและ `caseSummaries` ที่เปิดสาธารณะ) และ `active()` (บัญชีไม่ถูกระงับ)
2. **เรื่อง:** อ่านได้ถ้าสาธารณะ/เจ้าของ/admin · สร้างได้ต้องผ่าน `newCaseValid` (ยืนยันอีเมล, เลขเรื่องจาก `counters`, `private/owner` ของตน, audit `_1`, โควตาต่อวัน) · แก้ได้ 4 ทาง: `adminCaseUpdateValid` (admin, `revision`+1, audit ในชุดเดียว, สถานะอยู่ใน `allowedNext`, ข้อมูลตาม `statusRequirements`) · `answerInfoValid` · `counterUpdateValid` (+1/ติดตาม) · `ratingUpdateValid` · ลบไม่ได้เลย
3. **`caseSummaries`:** เขียนได้ต้องตรงกับเอกสารเรื่องหลังเขียน (`summaryValid`)
4. **ข้อมูลส่วนตัว:** `users/{uid}/private/*`, `cases/*/private/owner` อ่านได้เฉพาะเจ้าของและ admin · `auditLog` อ่านได้เฉพาะ admin
5. **ผู้ดูแลระบบ 1 คน:** `users/{uid}.role` เปลี่ยนเป็น `admin` ได้เฉพาะในการโอนสิทธิ์ (batch เดียวกับ `settings/public.adminUid` และการลดตัวเองเป็น `reporter`)
6. **ค่าเริ่มต้นเมื่อ `settings/public` ไม่มีฟิลด์:** `dailyCaseLimit` = 10 (ถ้าไม่ใช้ `.get(field, default)` เอกสารที่ยังไม่มีฟิลด์จะทำให้การรับเรื่อง/แจ้งเรื่องถูกปฏิเสธ)
7. **ขีดจำกัดของ Rules:** Firestore ประเมินได้ไม่เกิน 1,000 นิพจน์ต่อคำขอ ส่วน `allow update` ของ `cases` ซับซ้อนจนบางกรณี (ที่ควรถูกปฏิเสธอยู่แล้ว) ชนเพดาน ถ้าเพิ่มเงื่อนไขต้องรัน `npm run test:rules`

### 9.1 ตารางสรุปสิทธิ์

| ข้อมูล | ผู้เยี่ยมชม | ผู้แจ้ง | ผู้ดูแลระบบ |
|---|---|---|---|
| `categories` `buildings` `locationPoints` `emergencyContacts` `settings/public` | อ่าน | อ่าน | อ่าน/เขียน |
| `caseSummaries` | อ่านเฉพาะ `guestVisible` | เหมือนผู้เยี่ยมชม | อ่านทั้งหมด |
| `cases` | ✗ | อ่านเรื่องสาธารณะ + ของตน · สร้างได้ | อ่านทั้งหมด · เปลี่ยนสถานะ/แก้ได้ |
| `cases/*/private/owner`, `notes`, `auditLog` | ✗ | owner: เฉพาะเรื่องตน | อ่านได้ |
| `votes` `follows` `ratings` | ✗ | เขียน/อ่านของตนเอง | อ่านได้ |
| `users/{uid}` + `private/profile` | ✗ | ของตน | อ่านได้ทั้งหมด · ระงับ/โอนสิทธิ์ได้ |
| `notifications` | ✗ | ของตน (อ่าน/ทำเครื่องหมายอ่าน/ลบ) | ของตน + สร้างให้ผู้อื่นได้ |

Storage Rules: **ไม่มี** (ไม่ใช้ Cloud Storage)

---

## 10. รูปภาพ

| ขั้น | รายละเอียด |
|---|---|
| เลือกไฟล์ | `<input type="file" accept="image/*" multiple>` สูงสุด `MAX_FILES` = 5 รูปต่อเรื่อง · **ไม่รองรับวิดีโอ** |
| ย่อและลบ EXIF (`src/lib/image.js`) | วาดลง canvas ย่อด้านยาวสุดเหลือ `IMAGE_MAX_SIDE` = 1,280 px · ลดคุณภาพ/ขนาดซ้ำจนข้อมูลไม่เกิน `IMAGE_MAX_CHARS` = 700,000 ตัวอักษร · สร้าง thumbnail ด้านยาว `THUMB_MAX_SIDE` = 320 px (ลดเหลือประมาณ 220 px ถ้าเกินราว 55,000 ตัวอักษร) · การวาดผ่าน canvas ทำให้ EXIF/GPS หายไป [AC-4] |
| เก็บ | ใน `cases/{id}/media/{mid}` เป็น data URL (`data`, `thumb`) ในธุรกรรมเดียวกับการสร้างเรื่อง · รูปแรก (thumb) ซ้ำใน `coverThumb` เพื่อแสดงในรายการ · Rules จำกัด `data` < 700,000 ตัวอักษร และ `mediaCount` ≤ 5 |
| เปิดดู | อ่านจาก Firestore ตามสิทธิ์อ่านเรื่องนั้น (Rules ตรวจทุกครั้ง) ไม่มีลิงก์ถาวร |
| ข้อจำกัด | รูปกินพื้นที่ Spark (1 GiB) มากที่สุด จึงควรกดลบข้อมูลตามรอบ (หัวข้อ 14) · เอกสาร Firestore มีขนาดสูงสุด 1 MiB จึงเก็บทีละรูปเป็นเอกสารแยก |

---

## 11. การแจ้งเตือน

### 11.1 ช่องทาง [I-10]

| ช่องทาง | การทำงาน |
|---|---|
| ในระบบ | เขียน `notifications/{id}` ใน batch/transaction เดียวกับการเปลี่ยนสถานะ · หน้าเว็บฟัง `notifications where uid == me order by createdAt desc` แสดงที่กระดิ่ง (`/notifications`) เสมอ |
| อีเมล (ไม่บังคับ) | `src/lib/email.js` เรียก EmailJS จากเบราว์เซอร์ · เปิดใช้เมื่อตั้ง `VITE_EMAILJS_*` ครบ (`emailEnabled`) · ส่งหลังบันทึกสำเร็จ ไม่ลองใหม่ · ผู้ใช้ปิดได้ด้วย `prefs/notifications.externalEnabled = false` |

อีเมลที่ส่งจากเบราว์เซอร์ของผู้ดูแลระบบ: `adminTransition` เรียก `emailRecipients()` ซึ่งอ่านอีเมลผู้แจ้งจาก `private/profile` และตรวจ `prefs` ส่งสูงสุด 30 คนต่อครั้ง · `createCase` ส่งอีเมลหา `VITE_ADMIN_NOTIFY_EMAIL`

### 11.2 ชนิดข้อความ (`type`)

| type | ผู้รับ | สร้างเมื่อ |
|---|---|---|
| `NEW_CASE` / `NEW_CASE_URGENT` | ผู้ดูแลระบบ (`settings.adminUid`) | `createCase` (⚠ เรื่องด่วนใช้ `_URGENT`) |
| `STATUS_CHANGED` | ผู้แจ้ง ผู้แจ้งร่วม ผู้ติดตาม | `adminTransition` |
| `INFO_REQUESTED` | ผู้แจ้ง ผู้แจ้งร่วม ผู้ติดตาม | `adminTransition` (ถึง `NEEDS_INFO`) |
| `ITEM_FIXED` | ผู้แจ้ง ผู้แจ้งร่วม | `adminUpdate` op `setItemFixed` (เมื่อติ๊ก) |
| `INFO_ANSWERED` | ผู้ดูแลระบบ | `answerInfo` |
| `CASE_LINKED` | ผู้แจ้งของเรื่องที่ถูกผูก | `linkCase` |
| `ADMIN_TRANSFERRED` | ผู้ดูแลระบบคนใหม่ | `adminTransfer` |

Rules: ผู้แจ้งสร้างแจ้งเตือนได้เฉพาะถึงผู้ดูแลระบบและเฉพาะ type `NEW_CASE`, `NEW_CASE_URGENT`, `INFO_ANSWERED` · ผู้ดูแลระบบสร้างได้ทุกชนิด

ทุกข้อความมี `link` ไปที่ `/cases/{id}` (หรือ `/admin/cases/{id}` สำหรับผู้ดูแลระบบ) ถ้าเซสชันหมดอายุ หน้าเข้าสู่ระบบพาไปที่ลิงก์นั้นต่อ

**ตัดออก:** LINE · digest 10 นาที · retry 5 ครั้ง · เตือนก่อนครบกำหนดขอข้อมูล · ช่องทางตามที่สมัคร (มีแค่ในระบบ + อีเมล)

---

## 12. หน้าจอและเส้นทาง

### 12.1 ส่วนที่อยู่ทุกหน้า

| ส่วน | รายละเอียด |
|---|---|
| Header | โลโก้ · กระดิ่ง (เมื่อเข้าสู่ระบบ) · **ไอคอนโทรศัพท์มุมขวาบน** [I-5] · เมนูโปรไฟล์ |
| `EmergencySheet` | อ่าน `emergencyContacts` · แต่ละแถว: เบอร์ใหญ่ · โทรหาใคร · ใช้เมื่อไร · ปุ่มโทร `tel:{dial}` · ใต้รายการแสดง `extraLines` [AC-35] |
| แถบ "ผู้ดูแลระบบไม่อยู่" | แสดงเมื่อ `settings/public.adminAway.enabled` |
| แถบออฟไลน์ | แสดง "ออฟไลน์อยู่ ข้อมูลที่เห็นอาจไม่ใช่ล่าสุด" เมื่อขาดการเชื่อมต่อ |
| เลย์เอาต์ | มือถือใช้แถบเมนูล่าง · ตั้งแต่ 900 px ใช้เมนูด้านซ้าย · หน้าจัดการเรื่องแบ่ง 2 คอลัมน์ตั้งแต่ 1000 px · คิวผู้ดูแลระบบเป็นตารางบนจอใหญ่ การ์ดบนมือถือ · รองรับโหมดมืด |

### 12.2 เส้นทาง (`src/App.jsx`)

| เส้นทาง | ใครเข้าได้ | หน้าที่ |
|---|---|---|
| `/q` | ทุกคน | ปลายทางของ QR: ถ้าเซสชันยังใช้ได้ → `/report` · ไม่ใช่ → `/login` แล้วกลับมา [AC-33] |
| `/login` | ทุกคน | อีเมล+รหัสผ่าน · สมัคร · ลืมรหัสผ่าน · ปุ่ม "เข้าแบบผู้เยี่ยมชม" |
| ~~`/profile/setup`~~ | (ยกเลิกแล้ว) | เส้นทางเก่า พาไป `/` · ผู้ใช้ใหม่ผ่านหน้ายืนยันอีเมล + สร้างโปรไฟล์อัตโนมัติ (4.2) |
| `/guest` | ผู้เยี่ยมชม (ผู้ที่เข้าสู่ระบบแล้วเปิดได้ด้วย) | แผนที่ + รายการเรื่องจาก `caseSummaries` (หมวด + สถานที่ + สถานะ + เวลา + จำนวน กรองตามหมวด) · กดการ์ดแล้วไป `/cases/:id` ผู้เยี่ยมชมถูกพาไป `/login` ก่อน [AC-22–23] |
| `/` · `/home` | ผู้แจ้ง | แท็บ ทั้งหมด · ของฉัน · ติดตาม · กรองหมวด อาคาร สถานะ · ปุ่ม "แจ้งปัญหา" |
| `/map` | ผู้แจ้ง | แผนที่เรื่องที่ยังไม่เสร็จแยกตามอาคาร/จุด |
| `/report` | ผู้แจ้ง (ยืนยันอีเมลแล้ว) | ฟอร์มแจ้งเรื่อง 12.3 |
| `/cases/:id` | ผู้ที่อ่านเรื่องได้ | รายละเอียด 12.4 |
| `/notifications` | ผู้แจ้ง | รายการแจ้งเตือน |
| `/me` | ผู้แจ้ง | Username · เบอร์ · สวิตช์แจ้งเตือนอีเมล · ลบบัญชี · ออกจากระบบ · (admin) สลับมุมมอง |
| `/admin` | admin | คิว 12.5 |
| `/admin/menu` | admin | เมนูจัดการ (หน้าแรกของส่วนผู้ดูแลระบบบนมือถือ) |
| `/admin/cases/:id` | admin | 12.6 |
| `/admin/settings` | admin | **หน้าเดียวแบบแท็บ:** หมวด · อาคาร · จุดนอกอาคาร · เบอร์ด่วน · ทั่วไป (ข้อความสำเร็จรูป ผู้ดูแลระบบไม่อยู่ เบอร์หอ) · ข้อมูลระบบ (นำเข้าข้อมูลตั้งต้น ปิดเรื่องหมดเวลา ลบข้อมูลตามรอบ) |
| `/admin/users` | admin | ค้นหา (prefix ของ Username) · ระงับ · โอนสิทธิ์ |
| `/admin/stats` | admin | ตัวเลข (คำนวณสดจากเรื่องย้อนหลังสูงสุด 2,000 เรื่อง) · ส่งออก CSV |
| `/admin/audit` | admin | รายการ audit log |
| `/admin/qr` | admin | แสดง/พิมพ์ QR ของ `https://<host>/q` (QR เดียวกันทุกอาคาร) [AC-34] |

### 12.3 ฟอร์มแจ้งเรื่อง (`/report`) [I-6]

```
ขั้น 1  หมวด         การ์ดไอคอน 15 ใบ (2 คอลัมน์บนมือถือ)
ขั้น 2  รายการย่อย    เช็กบ็อกซ์ใหญ่ · "อื่น ๆ" เปิดช่องพิมพ์
                    ติ๊กรายการ callOnly → เปิด EmergencySheet ทันที และไม่ให้ไปต่อ
                    ติ๊กรายการ ⚠ → เปิด EmergencySheet หนึ่งครั้ง แล้วไปต่อได้
ขั้น 3  สถานที่       แถวบนสุด: "ที่ล่าสุด: อาคาร 11 ชั้น 3 ห้อง 305" (แตะครั้งเดียว)
                    ปุ่มเลขอาคารเรียงเป็นตาราง + ช่องค้นชื่อ + แท็บ "นอกอาคาร"
                    เลือกอาคาร → ปุ่มเลขชั้น (1..floors) + "ทั้งอาคาร" + "ภายนอกอาคาร"
                    ช่องห้อง (ไม่บังคับ) · ช่องรายละเอียดสถานที่ (ไม่บังคับ)
                    นอกอาคาร: เลือกจุด หรือ "อื่น ๆ" → ปักหมุด (ขอ GPS เฉพาะตอนนี้)
                    อาคาร 9A–9D: แสดงเบอร์ประจำหอจาก settings/public.dormContacts
ขั้น 4  รายละเอียด+รูป ช่องข้อความ (ไม่บังคับ) · ปุ่มถ่าย/เลือกรูป (ไม่บังคับ)
ก่อนส่ง เรื่องคล้ายกัน  ถ้าพบ (query ตามอาคารที่เลือก แล้วกรองหมวด ชั้น และรายการย่อยในเครื่อง) แสดงสูงสุด 3 เรื่อง: "+1 เรื่องนี้แทน" หรือ "ส่งเป็นเรื่องใหม่"
ส่ง                 ปุ่มใหญ่ · กันกดซ้ำด้วยการปิดปุ่มระหว่างส่ง · สำเร็จ → หน้ารายละเอียดเรื่อง
```

ขั้นทั้งหมดอยู่ในหน้าเดียวแบบเลื่อนลง ไม่ใช่หลายหน้า (ลดการกดถัดไป) แต่ละส่วนพับเก็บเมื่อเลือกแล้ว

### 12.4 รายละเอียดเรื่อง (`/cases/:id`)

- หัว: เลขเรื่อง · หมวด · สถานะ (สีและข้อความตาม 7.1) · อายุเรื่อง
- ตำแหน่ง · รายการย่อยพร้อมเครื่องหมายแก้แล้ว และ "แก้แล้ว x จาก y"
- รูป (thumbnail → เต็มจอ) · เส้นเวลา events (ไม่มีชื่อผู้กระทำ)
- ปุ่มตามสิทธิ์: +1 / ยกเลิก +1 (ไม่ใช่เรื่องตน) · ติดตาม/เลิกติดตาม · ตอบข้อมูลเพิ่ม (NEEDS_INFO + เป็นผู้แจ้ง) · ประเมินดาว 1–5 (DONE + เป็นผู้แจ้ง + ยังไม่ประเมิน) · ไม่มีปุ่มประเมินเมื่อ REJECTED [AC-12]
- LINKED: แสดงลิงก์ไปเรื่องหลัก
- ฟังเอกสารเรื่องแบบเรียลไทม์ (`onSnapshot`)

### 12.5 คิวผู้ดูแลระบบ (`/admin`) [I-7.3]

- แท็บ: **ใหม่** (NEW) · **กำลังดำเนินการ** (RECEIVED, IN_PROGRESS) · **รอผู้แจ้ง** (NEEDS_INFO) · **ทั้งหมด**
- เรียง `priorityRank ↑, createdAt ↑` · เรื่อง ⚠ แถบสีแดงอยู่บนสุด · แสดงอายุเรื่อง
- กรองหมวด อาคาร ความเร่งด่วน
- เลือกหลายเรื่อง → "รับเรื่องทั้งหมด" หรือ "เสร็จทันทีทั้งหมด" (พร้อมข้อความสำเร็จรูป) ทำทีละเรื่องผ่าน `adminTransition` ผลแสดงว่าเรื่องไหนสำเร็จ/ไม่สำเร็จ
- เรียลไทม์ด้วย `onSnapshot` · แบ่งหน้า 30 เรื่อง (`PAGE_SIZE`)

### 12.6 จัดการเรื่อง (`/admin/cases/:id`)

- ทุกอย่างใน 12.4 + ปุ่มการกระทำที่ใช้ได้ตามสถานะ (จาก `src/lib/status.js`)
- เช็กลิสต์รายการย่อยติ๊กได้ · ข้อความสำเร็จรูปตอนปิด (แก้ในหน้า settings/general)
- ปุ่ม "ดูข้อมูลผู้แจ้ง" → อ่าน `users/{uid}` และ `private/profile` จาก Firestore โดยตรง (**ไม่มี audit log ของการเปิดดู**) · ปุ่มโทร/อีเมลผู้แจ้ง
- ปุ่ม "คัดลอกรายละเอียดเรื่อง" → ข้อความสรุป (เลขเรื่อง หมวด รายการ สถานที่ รายละเอียด ลิงก์) สำหรับส่งต่อให้ผู้แก้ไขนอกระบบ [I-15 ข้อ 2]
- ผูกเคส: ช่องค้นด้วยเลขเรื่อง → แสดงตัวอย่างเรื่องหลัก → ยืนยัน
- บันทึกภายใน · ซ่อน/เลิกซ่อน
- ถ้าได้ `REVISION_CONFLICT` → แสดง "เรื่องนี้ถูกแก้ไปแล้ว" และโหลดใหม่

### 12.7 หลักการหน้าจอ [I-11]

ตัวอักษรเนื้อหา ≥ 16 px (หัวข้อสำคัญ ≥ 20 px) · ปุ่มหลักสูง ≥ 48 px เต็มความกว้างบนมือถือ · ไอคอนคู่ข้อความ · ไม่มีเมนูซ่อนหรือการปัด · [ยังไม่ทำ: แถบ "ยกเลิก" 10 วินาที ปัจจุบันกดแล้วทำทันที] · รองรับโหมดมืด · ผ่าน WCAG AA ด้านคอนทราสต์

---


## 13. ข้อมูลตั้งต้น (Seed)

เก็บใน `src/lib/seed.js` ใช้เป็นค่าเริ่มต้นเมื่อ Firestore ยังไม่มีข้อมูล และนำเข้าด้วยปุ่ม **"นำเข้าข้อมูลตั้งต้น"** (`importSeed`) ในหน้า จัดการ → ตั้งค่าข้อมูล → ข้อมูลระบบ (ทำครั้งเดียวหลังตั้งผู้ดูแลระบบคนแรก ทำซ้ำจะเขียนทับค่าที่แก้ไว้)

| รายการ | จำนวน | เนื้อหา |
|---|---|---|
| `categories` | 15 หมวด | หมวดและรายการย่อยตาม I-6.2 · หมวด 9 (ความปลอดภัย) `publicVisible: false` · "บุคคลหรือพฤติกรรมน่าสงสัย" `callOnly: true` · รายการ ⚠ `isUrgent: true, defaultPriority: "urgent"` · หมวด 12 `defaultPriority: "high"` |
| `buildings` | 28 รายการ | อาคาร 1–19 พร้อมอาคารย่อย 4/1, 4/2, 8/1, 9A–9D, 9N, 12/1 ตาม I-6.3 · **`floors` และพิกัดเป็นค่าประมาณ ต้องแก้ในแท็บ "อาคาร"** |
| `locationPoints` | 17 จุด | ประตู · ลานจอดรถ · สนามกีฬา · สระว่ายน้ำ · Fitness Center · โรงอาหาร ฯลฯ ตาม I-6.3 |
| `emergencyContacts` | 6 เบอร์ | ตำรวจมหาวิทยาลัย · โรงพยาบาล · หอพัก (`dial: "027916000,1688"`) · 1669 · 199 · 191 |
| `settings/public` | 1 | `adminAway` · `dormContacts` (A ต่อ 2846 · B ต่อ 1662 · C ต่อ 2150 · D ต่อ 1753) · และ `adminUid` ของผู้กดนำเข้า |

ไม่มี `scripts/seed.ts` และไม่มี `settings/app`

---

## 14. การเก็บและลบข้อมูล [I-9]

ไม่มีงานตามเวลา ผู้ดูแลระบบกดปุ่ม **"ลบข้อมูลที่ครบกำหนด"** (`purgeExpired`) ที่หน้า ตั้งค่าข้อมูล → ข้อมูลระบบ ควรกดเดือนละครั้ง ทำได้ครั้งละไม่เกิน 40 เรื่อง

**เงื่อนไข:** `closedAt` เก่ากว่า `retentionDays` (ค่าเริ่มต้น 120 วัน ตั้งใน `settings/public.retentionDays`) และยังไม่มี `purgedAt`

| ลบ | เก็บ (ไม่ระบุตัวตน) |
|---|---|
| `media`, `notes`, `votes`, `follows`, `ratings` ของเรื่อง | `categoryId`, `items` (เหลือ `subcategoryId` + `fixed`), `location` (ตัด `placeNote`, `lat`, `lng`, `roomText`) |
| `users/{uid}/myCases/{id}` ของทุกคนที่เกี่ยวข้อง | `status`, `priority`, เวลาทุก event, `ratingSum`/`ratingCount`, `voteCount`, `followerCount` |
| `private/owner` → แทนด้วย `{reporterUid: "purged", reporterUids: [], coReporters: []}` | |
| ฟิลด์ `description`, `coverThumb`, `unfixedNote`, `rejectNote`, `infoNote`, `infoAnswer` · `doneNote` แทนด้วย `"-"` | |
| `caseSummaries/{id}` | |

ตั้ง `purgedAt`, `publicVisible = false`, `mediaCount = 0`, เพิ่ม `revision` และบันทึก audit log `purge` · นอกจากนี้ลบ `auditLog` ที่เก่ากว่า 121 วัน (ครั้งละไม่เกิน 300 รายการ)

**ไม่มี:** การระงับการลบรายเรื่อง (`purgeHold`) [I-9 ตัดออกในฉบับที่ 10]

**สำรองข้อมูล:** Spark ไม่มีสำรองอัตโนมัติ และการส่งออก Firestore ด้วย `gcloud` ต้องใช้แพ็กเกจ Blaze [ต้องยืนยัน] ทางที่ทำได้: ส่งออก CSV จากหน้าสถิติ (ไม่รวมข้อมูลส่วนตัว ไม่ใช่การสำรองเต็ม) · อัปเกรดเป็น Blaze ถ้าต้องการสำรองและกู้คืนจริง [AC-37]

---

## 15. ค่าคงที่ (`src/lib/constants.js`)

| ชื่อ | ค่า | ปรับใน |
|---|---|---|
| `SESSION_MS` | 9 ชม. | โค้ด + `firestore.rules` (**ต้องแก้สองที่พร้อมกัน**) |
| `DRAFT_MS` | 1 ชม. | โค้ด |
| `RETENTION_DAYS` | 120 | `settings/public.retentionDays` |
| `INFO_DEADLINE_DAYS` | 7 | `settings/public.infoDeadlineDays` |
| `DAILY_CASE_LIMIT` | 10 เรื่อง/บัญชี/วัน (วัน UTC = เริ่มนับใหม่ 07:00 น. เวลาไทย) | `settings/public.dailyCaseLimit` · ค่าเริ่มต้นใน Rules |
| `MAX_ITEMS` / `MAX_FILES` | 10 / 5 | โค้ด + Rules |
| `DESCRIPTION_MAX` / `COMMENT_MAX` / `NOTE_MAX` | 1,000 / 500 / 1,000 ตัวอักษร | โค้ด + Rules |
| `PAGE_SIZE` | 30 | โค้ด |
| `IMAGE_MAX_SIDE` / `THUMB_MAX_SIDE` / `IMAGE_MAX_CHARS` | 1,280 px / 320 px / 700,000 ตัวอักษร | โค้ด + Rules |
| `PHONE_RE` / `USERNAME_RE` | ตามหัวข้อ 4.2 | โค้ด |
| `CAMPUS_CENTER` | 13.966387, 100.584598 | โค้ด |
| ทางสำรองเรียลไทม์ | ดึงด้วย `getDocs` ทุก 30 วินาทีเมื่อ listener ผิดพลาด | `src/lib/data.js` |

---

## 16. รหัสข้อผิดพลาด

**`AppError` ในโค้ด (`src/lib/api.js`)**

| รหัส | ข้อความถึงผู้ใช้ (ย่อ) |
|---|---|
| `SESSION_EXPIRED` | หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่ |
| `EMAIL_NOT_VERIFIED` | กรุณายืนยันอีเมลก่อน |
| `USERNAME_TAKEN` | ชื่อผู้ใช้นี้มีคนใช้แล้ว |
| `RATE_LIMITED` | วันนี้แจ้งเรื่องครบ N เรื่องแล้ว |
| `CASE_NOT_FOUND` | ไม่พบเรื่องนี้ |
| `INVALID_TRANSITION` | ทำรายการนี้กับสถานะปัจจุบันไม่ได้ |
| `REVISION_CONFLICT` | เรื่องนี้ถูกแก้ไปแล้ว กำลังโหลดข้อมูลล่าสุด |
| `INVALID_INPUT` | ข้อมูลไม่ถูกต้อง |
| `REASON_REQUIRED` | กรุณาระบุเหตุผล |
| `NOT_DONE` | ประเมินได้เฉพาะเรื่องที่เสร็จสิ้น (ใช้กับเรื่อง REJECTED ด้วย) |
| `ALREADY_RATED` | คุณประเมินเรื่องนี้แล้ว |
| `LINK_SELF` / `LINK_INVALID_TARGET` / `LINK_TOO_LARGE` | ผูกเรื่องนี้ไม่ได้ |

**รหัสจาก Firebase ที่ `errorMessage()` แปลเป็นไทย:** `auth/invalid-credential` `auth/wrong-password` `auth/user-not-found` `auth/email-already-in-use` `auth/weak-password` `auth/invalid-email` `auth/too-many-requests` `auth/network-request-failed` `auth/requires-recent-login` · `permission-denied` ("ทำรายการนี้ไม่ได้ อาจหมดเวลาการเข้าสู่ระบบ ไม่มีสิทธิ์ หรือข้อมูลถูกเปลี่ยนไปแล้ว") · `unavailable` · `failed-precondition` · `resource-exhausted`

`permission-denied` คือข้อความรวมของทุกกรณีที่ Rules ปฏิเสธ ตอนวินิจฉัยให้ดูหัวข้อ 3.4

**ไม่มีในฉบับ Spark:** `MFA_REQUIRED` · `LINE_*` · `MAX_ADMINS` · `LAST_ADMIN` (Rules กันแทน) · `CALL_ONLY` (หน้าฟอร์มกันก่อน) · `CANNOT_RATE_REJECTED` (ใช้ `NOT_DONE`) · `NOT_ADMIN` / `NOT_CASE_REPORTER` (Rules ปฏิเสธเป็น `permission-denied`)

---

## 17. การทดสอบ และการโยงกับเกณฑ์ยอมรับ

### 17.1 ชนิดการทดสอบ

| ชนิด | คำสั่ง | ครอบคลุม |
|---|---|---|
| Unit | `npm test` (`tests/unit/status.test.mjs`, `node --test`) | 7 ข้อ: ตารางสถานะตรงกับ Rules, เหตุผลปฏิเสธ, ข้อมูลปิดเรื่อง, เลขเรื่อง, ความเร่งด่วน |
| Security Rules | `npm run test:rules` (`tests/rules/rules.test.mjs` ต้องมี Java 11+) | 12 ข้อ: สิทธิ์ผู้เยี่ยมชม/ผู้แจ้ง/ผู้ดูแลระบบ, ความเป็นส่วนตัว, เปลี่ยนสถานะ, +1, โทเคนเกิน 9 ชม., บัญชีถูกระงับ, แจ้งเรื่อง, โอนสิทธิ์ |
| ทดสอบด้วยมือ | เช็กลิสต์ท้าย `docs/SETUP.md` | iPhone Safari · iPad · Android Chrome · Huawei Browser · คอมพิวเตอร์ผู้ดูแลระบบ · สองเครื่องพร้อมกัน · ผู้เยี่ยมชม |
| E2E อัตโนมัติ | — | **ยังไม่มี** |

ทดสอบ Rules ก่อน `deploy` ทุกครั้ง (ดูข้อจำกัดเรื่อง 1,000 นิพจน์ หัวข้อ 9)

### 17.2 ตารางโยงเกณฑ์ยอมรับ

| AC | สถานะ | วิธี |
|---|---|---|
| 1 เรียลไทม์ | ทดสอบมือ | สองเบราว์เซอร์ · ทางสำรอง 30 วินาทีใน `data.js` |
| 2–3 ความเป็นส่วนตัว / หมวดความปลอดภัย | **มี test** (Rules) | "ผู้แจ้งคนอื่นอ่านข้อมูลส่วนตัวและผู้แจ้งไม่ได้" |
| 4 ไฟล์แนบ + EXIF | ปรับ | ไม่มี URL หมดอายุ (รูปอยู่ในเอกสาร) · EXIF หายจากการวาด canvas · ทดสอบมือ |
| 5 ผู้แจ้งเรียกคำสั่งผู้ดูแลระบบ | **มี test** (Rules) | "ผู้แจ้งเปลี่ยนสถานะ บทบาท หรือ audit log เองไม่ได้" |
| 6 ถอนสิทธิ์มีผลทันที | บังคับโดย Rules | Rules อ่าน `role` ทุกคำขอ · ทดสอบมือ |
| 7 ผู้ดูแลระบบ 1 คน / โอนสิทธิ์ | **มี test** (Rules) | "โอนสิทธิ์ผู้ดูแลระบบต้องทำพร้อมกันในชุดเดียว" · ไม่มียืนยันสองชั้น |
| 8 สลับมุมมอง | ทดสอบมือ | `viewAs` เป็น state หน้าเว็บ |
| 9 audit log ครบ | บังคับโดย Rules | `revisionAudited` ทุกการแก้เรื่อง · การกระทำอื่นเขียน audit ใน batch เดียว |
| 10–11 ตารางสถานะ / เหตุผลปฏิเสธ | **มี test** (unit + Rules) | หัวข้อ 7.4 |
| 12 ประเมิน REJECTED ไม่ได้ | โค้ด | `NOT_DONE` (ไม่มี test เฉพาะ) |
| 13–14 รับและเสร็จทันที / "แก้แล้ว x จาก y" | โค้ด + ทดสอบมือ | |
| 15 กดพร้อมกัน | บังคับโดย Rules | `revision` ต้อง +1 พอดี · ไม่มี test เฉพาะ |
| 16 audit ล้มแล้วสถานะไม่เปลี่ยน | บังคับโดย Rules | ขาด audit ใน batch → ปฏิเสธทั้งชุด |
| 17–18 ผูกเคส | โค้ด | ยังไม่มี test อัตโนมัติ → ทดสอบมือ |
| 19–21 แจ้งเตือน | ปรับ | ในระบบเขียนในชุดเดียว · ไม่มีคิว/ลองใหม่/digest |
| 22–23 ผู้เยี่ยมชม | **มี test** (Rules) | "ผู้เยี่ยมชมอ่านข้อมูลอ้างอิงได้ แต่อ่านเรื่องไม่ได้" · "caseSummaries: เขียนได้เฉพาะที่ตรงกับเรื่อง และผู้เยี่ยมชมอ่านได้เฉพาะ guestVisible" · การพาไปเข้าสู่ระบบก่อนดูรายละเอียด ทดสอบมือ |
| 24–25 คงเข้าสู่ระบบ 9 ชม. | ทดสอบมือ | |
| 26 โทเคนเกิน 9 ชม. | **มี test** (Rules) | "โทเคนที่เข้าสู่ระบบเกิน 9 ชม. ถูกปฏิเสธ" |
| 27 ฟอร์มค้าง 1 ชม. | ทดสอบมือ | `draft.js` |
| 28 ระงับบัญชีมีผลทันที | **มี test** (Rules) | "ผู้ใช้ที่ถูกระงับอ่านเรื่องไม่ได้" |
| 29 ไม่มีข้อมูลส่วนตัวในเอกสารเรื่อง | บังคับโดย Rules | `caseKeys()` จำกัดฟิลด์ |
| 30 แอปเขียนสถานะ/สิทธิ์/audit เอง | **มี test** (Rules) | ข้อเดียวกับ 5 |
| 31 ครอบคลุมตารางสิทธิ์ | **ยังไม่ครบ** | 12 ข้อ ยังไม่ครอบคลุมทุกแถวของ I-3.1 |
| 32 แจ้งเตือนตามช่องทาง | ปรับ | ในระบบ + อีเมล (ไม่มี LINE) · ทดสอบมือ |
| 33–35 QR / ปุ่มโทร | ทดสอบมือ | |
| 36 ลบข้อมูลตามรอบ | โค้ด | ทดสอบมือ · ไม่มี `purgeHold` |
| 37 สำรองข้อมูล | **ไม่รองรับใน Spark** | หัวข้อ 14 |

---

## 18. การย้ายจากโค้ดต้นแบบ

**ไม่เกี่ยวข้องแล้ว** RangPing เขียนใหม่ทั้งหมด ไม่มีโค้ด TownTrack เดิมเหลืออยู่ในโปรเจกต์ ไวร์เฟรมของต้นแบบเก็บไว้อ้างอิงที่ `docs/legacy-wireframes/` เท่านั้น (ฉบับ 2 เคยมีตารางย้ายไฟล์ `model.js` / `store.jsx` / `oidc.js` ฯลฯ ซึ่งตัดออกแล้ว)

---

## 19. สถานะงานพัฒนา

| ขั้น | งาน | สถานะ |
|---|---|---|
| **M0 ตั้งโครง** | โครงการ Firebase · Emulator · โครงสร้างโปรเจกต์ · seed · ลบโค้ดเดโม | ✅ เสร็จ |
| **M1 เข้าสู่ระบบ** | อีเมล+รหัสผ่าน · ยืนยันอีเมล → สร้างโปรไฟล์อัตโนมัติ · คงเข้าสู่ระบบ 9 ชม. · หน้าผู้เยี่ยมชม · ปุ่มโทรด่วน | ✅ เสร็จ (ไม่มี LINE) |
| **M2 แจ้งเรื่อง** | `createCase` · ฟอร์ม 12.3 · รูป + ลบ EXIF · draft 1 ชม. · `/q` | ✅ เสร็จ (ไม่มีวิดีโอ) |
| **M3 รายการและเรียลไทม์** | `/`, `/cases/:id` · +1/ติดตาม · เรื่องคล้ายกัน · `caseSummaries` · ทางสำรอง 30 วินาที | ✅ เสร็จ |
| **M4 ผู้ดูแลระบบ** | `adminTransition`, `adminUpdate`, `linkCase`, `rateCase` · คิว · หน้าจัดการ · audit log | ✅ เสร็จ |
| **M5 แจ้งเตือน** | ในระบบ + อีเมล EmailJS (ไม่บังคับ) | ✅ เสร็จเท่าที่ Spark ทำได้ (ไม่มี LINE/digest/retry) |
| **M6 หน้า admin และงานระบบ** | settings · ผู้ใช้/โอนสิทธิ์/ระงับ · สถิติ/CSV · QR · ลบข้อมูลตามรอบ | ✅ เสร็จ (สำรองข้อมูลยังไม่มี) |
| **M7 ทดสอบรวมและส่งงาน** | ตั้งผู้ดูแลระบบคนแรก + นำเข้าข้อมูลตั้งต้น · ทดสอบบนมือถือจริง (เช็กลิสต์ `docs/SETUP.md`) · ทดลองอาคาร 1–3 · deploy | ⏳ กำลังดำเนินการ |

**ที่ยังค้างและควรทำต่อ**

1. `npm run deploy` เวอร์ชันล่าสุด (Rules และเว็บต้องขึ้นพร้อมกัน เพราะโครง `caseSummaries` เปลี่ยน) แล้วเปิดแอปด้วยบัญชีผู้ดูแลระบบหนึ่งครั้ง ระบบสร้างสรุปผู้เยี่ยมชมของเรื่องเดิมให้เอง (หรือกดที่ ตั้งค่าข้อมูล → ข้อมูลระบบ)
2. เพิ่ม test: ผูกเคส, ประเมิน, ตอบข้อมูลเพิ่ม, ลบข้อมูลตามรอบ, `caseSummaries` ให้ครอบคลุมตาราง I-3.1 (AC-31)
3. แถบ "ยกเลิก" 10 วินาที (ยังไม่ทำ)
4. `deleteMyAccount` ลบ `private/owner`, `myCases`, `limits` ให้สมบูรณ์
5. แก้พิกัดและจำนวนชั้นของอาคารให้ตรงจริง

---

## 20. นอกขอบเขต Spec นี้

- บทบาทอื่นนอกจากผู้แจ้ง/ผู้ดูแลระบบ/ผู้เยี่ยมชม · หน่วยงาน · เวลาทำงาน · SLA [I-19]
- Push notification ของเบราว์เซอร์ (FCM) · แอปมือถือ native
- ภาษาอังกฤษ · AI แนะนำหมวด · heatmap · ขอเปิดเรื่องซ้ำ
- ระบบของหาย–พบของ และคำร้องที่ไม่ใช่ปัญหา
- **ทำได้เมื่ออัปเกรดเป็น Blaze:** เข้าสู่ระบบ/แจ้งเตือนด้วย LINE · ยืนยันสองชั้นของผู้ดูแลระบบ · วิดีโอและ Cloud Storage · งานตามเวลา (digest, retry, ปิดเรื่องหมดเวลา, ลบข้อมูล) · บันทึกการเปิดดูข้อมูลผู้แจ้ง · สำรองข้อมูลอัตโนมัติ · ย้ายตรรกะใน `api.js` ไปเป็น Cloud Functions โดยหน้าจอไม่ต้องเปลี่ยน

---

## ประวัติการแก้ไข

| ฉบับ | การเปลี่ยนแปลง |
|---|---|
| 1 | ร่างแรก จาก intent.md ฉบับที่ 8 |
| 2 | เปลี่ยนชื่อระบบเป็น **RangPing** · เลขเรื่อง `RP-ปี-ลำดับ` · โฟลเดอร์ `rangping/` · คีย์ draft `rp.reportDraft.v1` |
| 3.3 | ผู้เยี่ยมชมเห็นรายการเรื่องที่ผู้อื่นแจ้ง (ตัดเงื่อนไข "ตั้งแต่ 3 คน" และ `guestThreshold`) กดดูรายละเอียดต้องเข้าสู่ระบบ · `caseSummaries` เพิ่ม `floor`, `status`, `createdAt` · เพิ่ม `rebuildSummaries()` (สร้างสรุปของเรื่องเดิมใหม่ ทำเองครั้งเดียวเมื่อผู้ดูแลระบบเปิดแอป) · แก้ `setVote()` ไม่รับ threshold |
| 3.2 | แก้บั๊กหลังสมัคร/เข้าสู่ระบบแล้วไปหน้า `/me` (ออกจากระบบที่หน้าบัญชีแล้วระบบจำ `next=/me`) |
| 3.1 | ผู้ใช้ใหม่ไม่ต้องกรอกฟอร์มตั้งค่าบัญชี: ยืนยันอีเมลแล้วสร้างโปรไฟล์อัตโนมัติ เข้าหน้าหลักทันที ขอเบอร์มือถือตอนแจ้งเรื่องครั้งแรก (หัวข้อ 4.2) |
| 3 | **ปรับให้ตรงกับระบบจริงบน Firebase Spark:** เขียนหัวข้อ 1–6, 8–11, 13–20 ใหม่ตามโค้ด · ตัด Cloud Functions/Storage/LINE/MFA/วิดีโอ · เปลี่ยน `guestBoard`→`caseSummaries`, `settings/app`→`settings/public`, `code`→id, `itemsFixedCount`→`itemsFixed`, `ratingAvg`→`ratingSum`+`ratingCount` · เพิ่มหัวข้อ 3.4 ปัญหาที่พบตอนติดตั้ง · เส้นทางและค่าคงที่ตามโค้ด · แปลงจาก intent.md ฉบับที่ 10 |
