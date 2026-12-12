import { t } from "../../lib/i18n";
import React, { useState } from "react";
import { collection, limit, orderBy, query } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useLiveQuery } from "../../lib/data";
import { Spinner, fmtDate } from "../../components/ui";
import { caseCode } from "../../lib/status";

const LABEL = { createCase: "แจ้งเรื่อง", accept: "รับเรื่อง", start: "เริ่มดำเนินการ", complete: "เสร็จสิ้น", quickDone: "รับและเสร็จทันที", reject: "ปฏิเสธ", requestInfo: "ขอข้อมูลเพิ่ม", answerInfo: "ผู้แจ้งตอบข้อมูล", expireInfo: "ปิดอัตโนมัติ", link: "ผูกเคส", linkedFrom: "รับเรื่องที่ผูกเข้ามา", setItemFixed: "ติ๊กรายการ", setPriority: "เปลี่ยนความเร่งด่วน", changeCategory: "เปลี่ยนหมวด", hide: "ซ่อนเรื่อง", unhide: "เลิกซ่อน", addNote: "บันทึกภายใน", suspendUser: "ระงับผู้ใช้", unsuspendUser: "ยกเลิกระงับ", transferAdmin: "โอนสิทธิ์ผู้ดูแลระบบ", upsert: "แก้ข้อมูลอ้างอิง", importSeed: "นำเข้าข้อมูลตั้งต้น", purge: "ลบข้อมูลตามรอบ" };

export default function AdminAuditPage() {
  const [max, setMax] = useState(100);
  const [filter, setFilter] = useState("");
  const live = useLiveQuery(() => query(collection(db, "auditLog"), orderBy("at", "desc"), limit(max)), [max]);
  const rows = live.docs.filter((r) => !filter || r.action === filter);
  return (
    <div className="stack">
      <h1>{t("บันทึกการใช้งาน")}</h1>
      <p className="muted">{t("ใครทำอะไรเมื่อไร แก้ไขหรือลบไม่ได้ เก็บ 1 ภาคการศึกษา")}</p>
      <select className="select" style={{ maxWidth: 320 }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t("กรองการกระทำ")}><option value="">{t("ทุกการกระทำ")}</option>{Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
      {live.loading ? <Spinner /> : (
        <div className="table-wrap"><table className="data">
          <thead><tr><th>{t("เวลา")}</th><th>{t("การกระทำ")}</th><th>{t("เป้าหมาย")}</th><th>{t("ผู้กระทำ")}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td className="small">{fmtDate(r.at)}</td><td>{t(LABEL[r.action] || r.action)}</td><td className="small">{r.targetType === "case" ? caseCode(r.targetId) : `${r.targetType} ${r.targetId}`}</td><td className="small muted">{r.actorUid?.slice(0, 8)}…</td></tr>)}</tbody>
        </table></div>
      )}
      {live.docs.length >= max && <button className="btn" onClick={() => setMax((m) => m + 100)}>{t("โหลดเพิ่ม")}</button>}
    </div>
  );
}
