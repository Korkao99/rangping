import React, { useState } from "react";
import { LogOut, Trash2, Eye, Smartphone } from "lucide-react";
import { useSession } from "../lib/session";
import { useLiveDoc } from "../lib/data";
import { changeUsername, deleteMyAccount, errorMessage, logout, setExternalNotify, updatePhone } from "../lib/api";
import { emailEnabled } from "../lib/email";
import { PHONE_RE, USERNAME_CHANGE_DAYS } from "../lib/constants";
import { useToast } from "../components/ui";
import { t, dateLocale } from "../lib/i18n";

export default function MePage() {
  const s = useSession();
  const toast = useToast();
  const uid = s.user.uid;
  const profile = useLiveDoc(["users", uid, "private", "profile"], [uid]);
  const prefs = useLiveDoc(["users", uid, "prefs", "notifications"], [uid]);
  const [phone, setPhone] = useState("");
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [nameBusy, setNameBusy] = useState(false);
  const changedAt = s.profile.usernameChangedAt?.toMillis?.() ?? 0;
  const nextChangeAt = changedAt + USERNAME_CHANGE_DAYS * 86_400_000;
  const canRename = Date.now() >= nextChangeAt;
  const saveName = async () => {
    setNameBusy(true);
    try { await changeUsername(uid, s.profile, newName); toast(t("เปลี่ยนชื่อผู้ใช้แล้ว")); setRenaming(false); setNewName(""); }
    catch (e) { toast(errorMessage(e), { error: true }); }
    finally { setNameBusy(false); }
  };
  const [confirmDel, setConfirmDel] = useState("");
  const [delPw, setDelPw] = useState("");
  const ends = s.sessionEndsAt ? new Date(s.sessionEndsAt).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" }) : "";
  const external = prefs.data?.externalEnabled !== false;

  return (
    <div className="stack-l" style={{ maxWidth: 640, margin: "0 auto" }}>
      <h1>{t("บัญชีของฉัน")}</h1>
      <div className="panel">
        <dl className="kv">
          <dt>{t("ชื่อผู้ใช้")}</dt><dd>{s.profile.username} <button className="btn small ghost" onClick={() => setRenaming((v) => !v)}>{t("เปลี่ยน")}</button></dd>
          <dt>{t("อีเมล")}</dt><dd>{s.user.email} {s.emailVerified ? <span className="badge done plain">{t("ยืนยันแล้ว")}</span> : <span className="badge new plain">{t("ยังไม่ยืนยัน")}</span>}</dd>
          <dt>{t("เบอร์มือถือ")}</dt><dd>{profile.data?.phone || "-"}</dd>
          <dt>{t("บทบาท")}</dt><dd>{s.isAdmin ? t("ผู้ดูแลระบบ") : t("ผู้แจ้ง")}</dd>
          <dt>{t("เข้าสู่ระบบถึง")}</dt><dd>{t("{time} น. (9 ชั่วโมงนับจากเวลาที่เข้า)", { time: ends })}</dd>
        </dl>
      </div>
      {renaming && (
        <div className="panel stack">
          <h3>{t("เปลี่ยนชื่อผู้ใช้")}</h3>
          {canRename ? (
            <>
              <p className="small muted" style={{ margin: 0 }}>{t("3-20 ตัวอักษร ใช้ได้เฉพาะตัวอักษร ตัวเลข _ และ . เปลี่ยนได้ทุก {n} วัน โพสต์เก่าในพูดคุยจะยังแสดงชื่อเดิม", { n: USERNAME_CHANGE_DAYS })}</p>
              <div className="row"><input className="input grow" maxLength={20} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={s.profile.username} aria-label={t("ชื่อผู้ใช้ใหม่")} autoCapitalize="none" />
                <button className="btn primary" disabled={nameBusy || newName.trim().length < 3} onClick={saveName}>{t("บันทึก")}</button></div>
            </>
          ) : <p className="small muted" style={{ margin: 0 }}>{t("เพิ่งเปลี่ยนชื่อไป เปลี่ยนใหม่ได้วันที่ {date}", { date: new Date(nextChangeAt).toLocaleDateString(dateLocale(), { dateStyle: "medium" }) })}</p>}
        </div>
      )}
      <div className="panel stack">
        <h3>{t("แก้เบอร์มือถือ")}</h3>
        <div className="row"><input className="input grow" inputMode="tel" placeholder={profile.data?.phone} value={phone} onChange={(e) => setPhone(e.target.value)} aria-label={t("เบอร์มือถือใหม่")} />
          <button className="btn" disabled={!PHONE_RE.test(phone.replace(/\D/g, ""))} onClick={async () => { try { await updatePhone(uid, phone.replace(/\D/g, "")); setPhone(""); toast(t("บันทึกเบอร์แล้ว")); } catch (e) { toast(errorMessage(e), { error: true }); } }}>{t("บันทึก")}</button></div>
      </div>
      <div className="panel stack">
        <h3>{t("แจ้งเตือน")}</h3>
        <label className={`check ${external ? "on" : ""}`}><input type="checkbox" checked={external} onChange={(e) => setExternalNotify(uid, e.target.checked).catch((er) => toast(errorMessage(er), { error: true }))} /><span>{t("รับแจ้งเตือนทางอีเมลด้วย")}<div className="small muted">{t("แจ้งเตือนในระบบ (กระดิ่ง) แสดงเสมอ")}{!emailEnabled && " · " + t("ตอนนี้ระบบยังไม่ได้เปิดการส่งอีเมล")}</div></span></label>
      </div>
      <div className="panel stack">
        <h3><Smartphone size={18} style={{ verticalAlign: -3 }} /> {t("ติดตั้งบนมือถือ")}</h3>
        <p className="small" style={{ margin: 0 }}>{t("iPhone/iPad: กดปุ่มแชร์ใน Safari แล้วเลือก \"เพิ่มไปยังหน้าจอโฮม\" · Android/Huawei: เปิดเมนูของเบราว์เซอร์ แล้วเลือก \"เพิ่มลงในหน้าจอหลัก\" หรือ \"ติดตั้งแอป\"")}</p>
      </div>
      {s.isAdmin && <button className="btn block" onClick={() => s.setViewAs(s.viewAs ? null : "reporter")}><Eye size={18} /> {s.viewAs ? t("กลับเป็นผู้ดูแลระบบ") : t("ดูหน้าจอแบบผู้แจ้ง")}</button>}
      <button className="btn block" onClick={logout}><LogOut size={18} /> {t("ออกจากระบบ")}</button>
      {!s.isAdmin && (
        <details className="panel">
          <summary style={{ cursor: "pointer", color: "var(--urgent)" }}>{t("ลบบัญชี")}</summary>
          <p className="small">{t("ลบชื่อผู้ใช้ อีเมล และเบอร์ของคุณออกจากระบบ เรื่องที่เคยแจ้งยังอยู่แต่ไม่ผูกกับคุณ พิมพ์ \"ลบบัญชี\" เพื่อยืนยัน")}</p>
          <input className="input" type="password" autoComplete="current-password" placeholder={t("รหัสผ่านของคุณ (ยืนยันตัวตน)")} value={delPw} onChange={(e) => setDelPw(e.target.value)} aria-label={t("รหัสผ่าน")} style={{ marginBottom: 8 }} />
          <div className="row"><input className="input grow" value={confirmDel} onChange={(e) => setConfirmDel(e.target.value)} aria-label={t("พิมพ์ ลบบัญชี")} />
            <button className="btn danger" disabled={confirmDel !== t("ลบบัญชี") || !delPw} onClick={async () => { try { await deleteMyAccount(s.user, s.profile.usernameLower, delPw); window.location.replace("/login"); } catch (e) { toast(errorMessage(e), { error: true }); } }}><Trash2 size={18} /> {t("ลบ")}</button></div>
        </details>
      )}
    </div>
  );
}
