import React, { useEffect, useRef, useState } from "react";
import { MailCheck } from "lucide-react";
import { auth } from "../lib/firebase";
import { useSession } from "../lib/session";
import { autoCreateProfile, errorMessage, logout, resendVerification } from "../lib/api";
import { CallButton, Logo, Spinner } from "../components/ui";
import { t, LangToggle } from "../lib/i18n";

// ผู้ใช้ใหม่ที่ยังไม่ยืนยันอีเมล: รอจนกดลิงก์ในอีเมล แล้วระบบพาเข้าหน้าหลักเอง (ไม่ต้องกรอกอะไรเพิ่ม)
export default function VerifyEmailPage() {
  const s = useSession();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // ตรวจสถานะยืนยันเองทุก 5 วินาที และเมื่อกลับมาที่แท็บ (กรณีกดลิงก์จากมือถือหรือแท็บอื่น)
  useEffect(() => {
    const check = () => { s.refresh().catch(() => {}); };
    const t = setInterval(check, 5000);
    window.addEventListener("focus", check);
    return () => { clearInterval(t); window.removeEventListener("focus", check); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resend = async () => {
    setBusy(true); setMsg("");
    try { await resendVerification(); setMsg(t("ส่งอีเมลยืนยันใหม่แล้ว ตรวจกล่องจดหมายขยะด้วย")); }
    catch (e) { setMsg(errorMessage(e)); } finally { setBusy(false); }
  };
  const done = async () => {
    setBusy(true); setMsg("");
    try { await s.refresh(); if (!auth.currentUser?.emailVerified) setMsg(t("ยังไม่พบการยืนยัน ลองตรวจกล่องจดหมายขยะ แล้วกดลิงก์ในอีเมลก่อน")); }
    finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <header className="topbar"><div className="topbar-in"><span className="grow" /><CallButton /></div></header>
      <main className="auth-main" style={{ position: "relative" }}>
        <div style={{ position: "absolute", top: 12, right: 12 }}><LangToggle /></div>
        <div className="auth-card panel stack center">
          <Logo size={56} />
          <MailCheck size={44} style={{ margin: "0 auto", color: "var(--route)" }} />
          <h1>{t("ยืนยันอีเมลของคุณ")}</h1>
          <p className="muted">{t("เราส่งลิงก์ยืนยันไปที่ {email} แล้ว กดลิงก์ในอีเมล จากนั้นหน้านี้จะพาเข้าสู่หน้าหลักให้เอง", { email: s.user?.email })}</p>
          <button className="btn primary block" disabled={busy} onClick={done}>{t("ยืนยันแล้ว ไปต่อ")}</button>
          <button className="btn block" disabled={busy} onClick={resend}>{t("ส่งอีเมลยืนยันอีกครั้ง")}</button>
          <button className="btn ghost block" onClick={logout}>{t("ออกจากระบบ")}</button>
          {msg && <div className="info-box" role="status">{msg}</div>}
        </div>
      </main>
    </div>
  );
}

// ยืนยันอีเมลแล้วแต่ยังไม่มีโปรไฟล์: สร้างให้อัตโนมัติ แล้ว Gate จะพาเข้าหน้าหลักเอง
export function ProfileBootstrap() {
  const s = useSession();
  const started = useRef(false);
  const [error, setError] = useState("");
  const run = async () => {
    setError("");
    try { await autoCreateProfile(s.user); }
    catch (e) { started.current = false; setError(errorMessage(e)); }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!error) return <Spinner label={t("กำลังเตรียมบัญชีของคุณ")} />;
  return (
    <div className="auth-main">
      <div className="auth-card panel stack center">
        <Logo size={56} />
        <h1>{t("เตรียมบัญชีไม่สำเร็จ")}</h1>
        <div className="error-box" role="alert">{error}</div>
        <button className="btn primary block" onClick={() => { started.current = true; run(); }}>{t("ลองอีกครั้ง")}</button>
        <button className="btn ghost block" onClick={logout}>{t("ออกจากระบบ")}</button>
      </div>
    </div>
  );
}
