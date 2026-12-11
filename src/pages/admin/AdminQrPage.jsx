import { t } from "../../lib/i18n";
import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Printer, Download } from "lucide-react";
import { useEmergency } from "../../lib/data";
import { Logo } from "../../components/ui";

// QR เดียวกันทุกอาคาร พาไปหน้าเข้าสู่ระบบ (AC-33, AC-34)
export default function AdminQrPage() {
  const url = `${location.origin}/q`;
  const [img, setImg] = useState("");
  const contacts = useEmergency();
  useEffect(() => { QRCode.toDataURL(url, { width: 640, margin: 1, color: { dark: "#1b2340", light: "#ffffff" } }).then(setImg); }, [url]);
  return (
    <div className="stack">
      <div className="row between no-print"><h1 style={{ margin: 0 }}>{t("QR สำหรับพิมพ์")}</h1>
        <div className="row"><a className="btn" href={img} download="rangping-qr.png"><Download size={18} /> {t("ดาวน์โหลด")}</a><button className="btn primary" onClick={() => print()}><Printer size={18} /> {t("พิมพ์")}</button></div></div>
      <p className="muted no-print">{t("ใช้ QR เดียวกันทุกอาคาร ติดที่จุดประชาสัมพันธ์ สแกนแล้วเปิดหน้าเข้าสู่ระบบ")}</p>
      <div className="qr-print" style={{ maxWidth: 520, margin: "0 auto" }}>
        <div className="row"><Logo size={44} /><b style={{ fontSize: 28 }}>RangPing</b></div>
        <div style={{ fontSize: 20, fontWeight: 600 }}>{t("เจอปัญหาในอาคาร สแกนแจ้งได้เลย")}</div>
        {img && <img src={img} alt={t("QR ไปที่ {url}", { url })} style={{ width: 320 }} />}
        <div style={{ fontSize: 15 }}>{url}</div>
        <div style={{ fontSize: 14, textAlign: "center" }}>{t("เหตุด่วน:")} {contacts.slice(0, 2).map((c) => `${t(c.label)} ${c.phone}`).join(" · ")}</div>
      </div>
    </div>
  );
}
