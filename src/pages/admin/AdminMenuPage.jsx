import { t } from "../../lib/i18n";
import React from "react";
import { Link } from "react-router-dom";
import { Settings, Users, BarChart3, ScrollText, QrCode, Eye, ListChecks, Flag } from "lucide-react";
import { useSession } from "../../lib/session";

export default function AdminMenuPage() {
  const s = useSession();
  return (
    <div className="stack">
      <h1>{t("จัดการระบบ")}</h1>
      <div className="menu-grid">
        <Link to="/admin"><ListChecks />{t("คิวเรื่อง")}</Link>
        <Link to="/admin/settings"><Settings />{t("ตั้งค่าข้อมูล")}</Link>
        <Link to="/admin/users"><Users />{t("ผู้ใช้")}</Link>
        <Link to="/admin/stats"><BarChart3 />{t("สถิติและส่งออก")}</Link>
        <Link to="/admin/audit"><ScrollText />{t("บันทึกการใช้งาน")}</Link>
        <Link to="/admin/reports"><Flag />{t("รายงานเนื้อหา")}</Link>
        <Link to="/admin/qr"><QrCode />{t("QR สำหรับพิมพ์")}</Link>
        <button onClick={() => s.setViewAs("reporter")}><Eye />{t("ดูหน้าจอแบบผู้แจ้ง")}</button>
      </div>
    </div>
  );
}
