import React from "react";
import { Logo } from "../components/ui";
import { t } from "../lib/i18n";

// แสดงเมื่อยังไม่ได้ใส่ค่า Firebase ใน .env
export default function SetupPage() {
  return (
    <div className="auth-main">
      <div className="auth-card panel stack" style={{ maxWidth: 620 }}>
        <div className="row"><Logo size={44} /><h1 style={{ margin: 0 }}>{t("ตั้งค่า RangPing")}</h1></div>
        <p>{t("ยังไม่ได้เชื่อมต่อ Firebase ทำตามขั้นตอนใน docs/SETUP.md แล้วสร้างไฟล์ .env จาก .env.example")}</p>
        <ol>
          <li>{t("สร้างโครงการที่ console.firebase.google.com (แพ็กเกจ Spark ฟรี)")}</li>
          <li>{t("เปิด Authentication → Email/Password")}</li>
          <li>{t("สร้าง Firestore Database แล้ว deploy firestore.rules และ firestore.indexes.json")}</li>
          <li>{t("เพิ่ม Web app แล้วคัดลอกค่า apiKey, authDomain, projectId, appId ลง .env")}</li>
          <li>{t("รัน npm run dev ใหม่")}</li>
        </ol>
      </div>
    </div>
  );
}
