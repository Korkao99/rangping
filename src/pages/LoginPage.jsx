import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Mail, Eye, EyeOff, ArrowLeft } from "lucide-react";
import { useSession } from "../lib/session";
import { errorMessage, resetPassword, signInEmail, signUpEmail } from "../lib/api";
import { CallButton, Field, Logo } from "../components/ui";
import { t, LangToggle } from "../lib/i18n";

export default function LoginPage() {
  const [mode, setMode] = useState("choose"); // choose | login | signup | forgot
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [params] = useSearchParams();
  const nav = useNavigate();
  const s = useSession();
  const next = params.get("next") || "/";

  const run = (fn) => async (e) => {
    e.preventDefault(); setError(""); setNotice(""); setBusy(true);
    try { await fn(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const login = run(async () => { await signInEmail(email, password); nav(next, { replace: true }); });
  const signup = run(async () => {
    if (password.length < 8) throw new Error(t("รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร"));
    if (password !== password2) throw new Error(t("รหัสผ่านทั้งสองช่องไม่ตรงกัน"));
    await signUpEmail(email, password);
    // สมัครใหม่: ไปหน้าแรกเสมอ ยกเว้นมาจากการสแกน QR (/report) หรือลิงก์เรื่อง (/cases/...)
    nav(/^\/(report|cases\/)/.test(next) ? next : "/", { replace: true });
  });
  const forgot = run(async () => { await resetPassword(email); setNotice(t("ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลแล้ว ตรวจกล่องจดหมายและจดหมายขยะ")); });

  return (
    <div className="auth-wrap">
      <header className="topbar"><div className="topbar-in"><span className="grow" /><CallButton /></div></header>
      <main className="auth-main" style={{ position: "relative" }}>
        <div style={{ position: "absolute", top: 12, right: 12 }}><LangToggle /></div>
        <div className="auth-card">
          <div className="auth-hero">
            <Logo size={76} className="logo-big" />
            <h1>RangPing</h1>
            <p className="muted" style={{ margin: 0 }}>{t("เจอปัญหาในมหาวิทยาลัย แจ้งได้ในไม่กี่แตะ")}</p>
            <span className="auth-domain">{location.host}</span>
          </div>
          {s.expired && mode === "choose" && <div className="info-box" style={{ marginBottom: 14 }}>{t("ครบ 9 ชั่วโมงแล้ว กรุณาเข้าสู่ระบบใหม่ ข้อมูลที่กรอกค้างไว้ยังอยู่ 1 ชั่วโมง")}</div>}

          {mode === "choose" && (
            <div className="stack">
              <button className="btn primary block" onClick={() => setMode("login")}><Mail size={20} /> {t("เข้าสู่ระบบด้วยอีเมล")}</button>
              <button className="btn block" onClick={() => setMode("signup")}>{t("สมัครด้วยอีเมล")}</button>
              <div className="divider">{t("หรือ")}</div>
              <Link className="btn ghost block" to="/guest"><Eye size={20} /> {t("เข้าแบบผู้เยี่ยมชม")}</Link>
              <p className="small muted center">{t("ผู้เยี่ยมชมดูภาพรวมปัญหาได้ แต่ต้องเข้าสู่ระบบก่อนแจ้งเรื่อง")}</p>
            </div>
          )}

          {mode !== "choose" && (
            <form className="panel stack" onSubmit={mode === "login" ? login : mode === "signup" ? signup : forgot} noValidate>
              <button type="button" className="btn ghost small" style={{ alignSelf: "flex-start", paddingLeft: 0 }} onClick={() => { setMode("choose"); setError(""); setNotice(""); }}><ArrowLeft size={18} /> {t("กลับ")}</button>
              <h2>{mode === "login" ? t("เข้าสู่ระบบ") : mode === "signup" ? t("สมัครสมาชิก") : t("ลืมรหัสผ่าน")}</h2>
              <Field label={t("อีเมล")}><input className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
              {mode !== "forgot" && <Field label={t("รหัสผ่าน")} hint={mode === "signup" ? t("อย่างน้อย 8 ตัวอักษร") : null}><PasswordInput show={showPw} onToggle={() => setShowPw((v) => !v)} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>}
              {mode === "signup" && <Field label={t("ยืนยันรหัสผ่าน")}><PasswordInput show={showPw} onToggle={() => setShowPw((v) => !v)} autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} /></Field>}
              {error && <div className="error-box" role="alert">{error}</div>}
              {notice && <div className="info-box" role="status">{notice}</div>}
              <button className="btn primary block" disabled={busy || !email}>{busy ? t("กำลังดำเนินการ…") : mode === "login" ? t("เข้าสู่ระบบ") : mode === "signup" ? t("สมัครและรับอีเมลยืนยัน") : t("ส่งลิงก์ตั้งรหัสผ่านใหม่")}</button>
              {mode === "login" && <div className="row between small"><button type="button" className="btn ghost small" onClick={() => setMode("forgot")}>{t("ลืมรหัสผ่าน")}</button><button type="button" className="btn ghost small" onClick={() => setMode("signup")}>{t("ยังไม่มีบัญชี? สมัคร")}</button></div>}
              {mode === "signup" && <p className="small muted">{t("ระบบเก็บอีเมล ชื่อผู้ใช้ และเบอร์มือถือ เพื่อติดต่อเรื่องที่แจ้ง ข้อมูลของเรื่องที่ปิดแล้วถูกลบหลัง 1 ภาคการศึกษา ผู้แจ้งคนอื่นไม่เห็นข้อมูลส่วนตัวของคุณ")}</p>}
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

// ช่องรหัสผ่านที่กดดูรหัสได้ (ปุ่มเดียวควบคุมทุกช่องในฟอร์ม)
function PasswordInput({ show, onToggle, ...props }) {
  return (
    <div className="pw-wrap">
      <input className="input" type={show ? "text" : "password"} required {...props} />
      <button type="button" className="pw-toggle" onClick={onToggle} aria-label={show ? t("ซ่อนรหัสผ่าน") : t("แสดงรหัสผ่าน")} aria-pressed={show}>
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
}
