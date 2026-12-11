import { t } from "../../lib/i18n";
import React, { useState } from "react";
import { collection, getDocs, limit, orderBy, query, where, doc, getDoc } from "firebase/firestore";
import { Search, ShieldCheck } from "lucide-react";
import { db } from "../../lib/firebase";
import { useSession } from "../../lib/session";
import { adminSetUserStatus, adminTransfer, errorMessage } from "../../lib/api";
import { Empty, Field, Sheet, useToast } from "../../components/ui";

export default function AdminUsersPage() {
  const s = useSession(); const toast = useToast();
  const [q, setQ] = useState(""); const [rows, setRows] = useState(null); const [transfer, setTransfer] = useState(null);
  const search = async (e) => {
    e?.preventDefault();
    const term = q.trim().toLowerCase();
    const snap = term
      ? await getDocs(query(collection(db, "users"), where("usernameLower", ">=", term), where("usernameLower", "<=", term + "\uf8ff"), limit(25)))
      : await getDocs(query(collection(db, "users"), orderBy("createdAt", "desc"), limit(25)));
    const list = await Promise.all(snap.docs.map(async (d) => ({ id: d.id, ...d.data(), profile: (await getDoc(doc(db, "users", d.id, "private", "profile"))).data() })));
    setRows(list);
  };
  const setStatus = async (u, status) => {
    const reason = status === "suspended" ? prompt(t("เหตุผลที่ระงับ {name}", { name: u.username })) : "";
    if (status === "suspended" && !reason) return;
    try { await adminSetUserStatus(s.user.uid, u.id, status, reason); toast(status === "suspended" ? t("ระงับแล้ว") : t("ยกเลิกระงับแล้ว")); search(); } catch (e) { toast(errorMessage(e), { error: true }); }
  };
  return (
    <div className="stack">
      <h1>{t("ผู้ใช้")}</h1>
      <form className="row" onSubmit={search}><input className="input grow" placeholder={t("ค้นด้วยชื่อผู้ใช้ (เว้นว่าง = ล่าสุด)")} value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn primary"><Search size={18} /> {t("ค้นหา")}</button></form>
      {rows === null ? <p className="muted">{t("กดค้นหาเพื่อแสดงรายชื่อ")}</p> : rows.length === 0 ? <Empty title={t("ไม่พบผู้ใช้")} /> : (
        <div className="table-wrap"><table className="data">
          <thead><tr><th>{t("ชื่อผู้ใช้")}</th><th>{t("ติดต่อ")}</th><th>{t("บทบาท")}</th><th>{t("สถานะ")}</th><th></th></tr></thead>
          <tbody>{rows.map((u) => (
            <tr key={u.id}>
              <td><b>{u.username}</b></td>
              <td className="small">{u.profile?.email}<br />{u.profile?.phone}</td>
              <td>{u.role === "admin" ? <span className="badge progress plain">{t("ผู้ดูแลระบบ")}</span> : t("ผู้แจ้ง")}</td>
              <td>{u.status === "active" ? t("ใช้งาน") : <span className="badge urgent plain">{t("ถูกระงับ")}</span>}</td>
              <td>{u.id !== s.user.uid && <div className="row">
                {u.status === "active" ? <button className="btn small danger" onClick={() => setStatus(u, "suspended")}>{t("ระงับ")}</button> : <button className="btn small" onClick={() => setStatus(u, "active")}>{t("ยกเลิกระงับ")}</button>}
                {u.status === "active" && u.role !== "admin" && <button className="btn small" onClick={() => setTransfer(u)}><ShieldCheck size={16} /> {t("โอนสิทธิ์ผู้ดูแลระบบ")}</button>}
              </div>}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      {transfer && <TransferSheet u={transfer} onClose={() => setTransfer(null)} onConfirm={async () => { try { await adminTransfer(s.user.uid, transfer.id); toast(t("โอนสิทธิ์แล้ว คุณเป็นผู้แจ้งตั้งแต่ตอนนี้")); setTransfer(null); } catch (e) { toast(errorMessage(e), { error: true }); } }} />}
    </div>
  );
}
function TransferSheet({ u, onClose, onConfirm }) {
  const [typed, setTyped] = useState("");
  return (
    <Sheet title={t("โอนสิทธิ์ผู้ดูแลระบบ")} onClose={onClose}>
      <div className="stack">
        <div className="warn-box">{t("ระบบมีผู้ดูแลระบบได้ 1 คน เมื่อโอนให้")} <b>{u.username}</b> {t("แล้ว คุณจะกลายเป็นผู้แจ้งทันที")}</div>
        <Field label={t("พิมพ์ \"{name}\" เพื่อยืนยัน", { name: u.username })}><input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>
        <button className="btn danger block" disabled={typed !== u.username} onClick={onConfirm}>{t("ยืนยันโอนสิทธิ์")}</button>
      </div>
    </Sheet>
  );
}
