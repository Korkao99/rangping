import { t } from "../../lib/i18n";
import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { Inbox } from "lucide-react";
import { db } from "../../lib/firebase";
import { useSession } from "../../lib/session";
import { useLiveQuery, useLookups, useSettings } from "../../lib/data";
import { adminTransition } from "../../lib/api";
import { DONE_TEMPLATES, PRIORITY, caseCode } from "../../lib/status";
import { CaseCard, Empty, PriorityBadge, Spinner, StatusBadge, timeAgo, useToast } from "../../components/ui";

const TABS = {
  new: { label: "ใหม่", statuses: ["NEW"] },
  progress: { label: "กำลังดำเนินการ", statuses: ["RECEIVED", "IN_PROGRESS"] },
  wait: { label: "รอผู้แจ้ง", statuses: ["NEEDS_INFO"] },
  all: { label: "ทั้งหมด", statuses: null },
};

export default function AdminQueuePage() {
  const s = useSession();
  const settings = useSettings();
  const lookups = useLookups();
  const toast = useToast();
  const nav = useNavigate();
  const [tab, setTab] = useState("new");
  const [cat, setCat] = useState(""); const [bld, setBld] = useState(""); const [pri, setPri] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(new Set());
  const [bulkNote, setBulkNote] = useState(DONE_TEMPLATES[0]);
  const [busy, setBusy] = useState(false);

  const live = useLiveQuery(() => {
    const st = TABS[tab].statuses;
    return st
      ? query(collection(db, "cases"), where("status", "in", st), orderBy("priorityRank", "asc"), orderBy("createdAt", "asc"), limit(200))
      : query(collection(db, "cases"), orderBy("createdAt", "desc"), limit(200));
  }, [tab]);
  const counts = useLiveQuery(() => query(collection(db, "cases"), where("status", "in", ["NEW", "RECEIVED", "IN_PROGRESS", "NEEDS_INFO"]), limit(500)), []);
  const countOf = (k) => (TABS[k].statuses ? counts.docs.filter((c) => TABS[k].statuses.includes(c.status)).length : null);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const hit = (c) => !needle || caseCode(c.id).toLowerCase().includes(needle) || c.id.includes(needle)
      || (c.description || "").toLowerCase().includes(needle) || (c.items || []).some((i) => (i.otherText || "").toLowerCase().includes(needle));
    return live.docs.filter((c) => (!cat || c.categoryId === cat) && (!bld || c.location?.buildingId === bld) && (!pri || c.priority === pri) && hit(c));
  }, [live.docs, cat, bld, pri, q]);
  const toggle = (id) => setSel((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const bulk = async (action) => {
    setBusy(true);
    let ok = 0, fail = 0;
    for (const id of sel) {
      const c = live.docs.find((d) => d.id === id);
      if (!c) continue;
      try { await adminTransition({ adminUid: s.user.uid, caseId: id, action, expectedRevision: c.revision, input: { doneNote: bulkNote, unfixedNote: bulkNote }, settings }); ok++; }
      catch { fail++; }
    }
    setBusy(false); setSel(new Set());
    toast(fail ? t("สำเร็จ {ok} เรื่อง · ไม่สำเร็จ {fail} เรื่อง (สถานะอาจเปลี่ยนไปแล้ว)", { ok, fail }) : t("สำเร็จ {ok} เรื่อง", { ok }), { error: fail > 0 && ok === 0 });
  };
  const selectedNew = [...sel].every((id) => live.docs.find((d) => d.id === id)?.status === "NEW");

  return (
    <div className="stack">
      <div className="row between"><h1 style={{ margin: 0 }}>{t("คิวเรื่อง")}</h1><span className="small muted">{t("อัปเดตอัตโนมัติ")}</span></div>
      <div className="tabs" role="tablist">
        {Object.entries(TABS).map(([k, tb]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); setSel(new Set()); }}>{t(tb.label)}{countOf(k) != null ? ` (${countOf(k)})` : ""}</button>)}
      </div>
      <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาด้วยเลข RP หรือคำในรายละเอียด")} aria-label={t("ค้นหาเรื่อง")} />
      <div className="toolbar">
        <select className="select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t("หมวด")}><option value="">{t("ทุกหมวด")}</option>{lookups.categories.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}</select>
        <select className="select" value={bld} onChange={(e) => setBld(e.target.value)} aria-label={t("อาคาร")}><option value="">{t("ทุกอาคาร")}</option>{lookups.buildings.map((b) => <option key={b.id} value={b.id}>{t("อาคาร {code}", { code: b.code })}</option>)}</select>
        <select className="select" value={pri} onChange={(e) => setPri(e.target.value)} aria-label={t("ความเร่งด่วน")}><option value="">{t("ทุกระดับ")}</option>{Object.entries(PRIORITY).map(([k, p]) => <option key={k} value={k}>{t(p.label)}</option>)}</select>
      </div>
      {live.loading ? <Spinner /> : rows.length === 0 ? <Empty icon={Inbox} title={t("ไม่มีเรื่องในคิวนี้")} /> : (
        <>
          <div className="only-desktop table-wrap">
            <table className="data">
              <thead><tr><th style={{ width: 36 }}><span className="sr-only">{t("เลือก")}</span></th><th>{t("เรื่อง")}</th><th>{t("สถานที่")}</th><th>{t("สถานะ")}</th><th>{t("อายุ")}</th><th>+1</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className={`clickable ${c.priority === "urgent" ? "urgent" : ""}`} onClick={() => nav(`/admin/cases/${c.id}`)}>
                    <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} aria-label={t("เลือก {code}", { code: caseCode(c.id) })} style={{ width: 20, height: 20 }} /></td>
                    <td><div style={{ fontWeight: 600 }}>{(c.items || []).map((i) => lookups.sub(c.categoryId, i.subcategoryId)?.name).filter(Boolean).map((n) => t(n)).slice(0, 2).join(", ")}</div><div className="small muted">{caseCode(c.id)} · {t(lookups.cat[c.categoryId]?.name)}</div></td>
                    <td>{lookups.placeText(c.location)}</td>
                    <td><StatusBadge status={c.status} /> <PriorityBadge priority={c.priority} />{c.hidden && <span className="badge muted plain">{t("ซ่อน")}</span>}</td>
                    <td className="small">{timeAgo(c.createdAt)}</td>
                    <td>{c.voteCount + c.reporterCount - 1 || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="only-mobile case-list">
            {rows.map((c) => (
              <div key={c.id} className="row" style={{ alignItems: "stretch", flexWrap: "nowrap" }}>
                <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} aria-label={t("เลือก {code}", { code: caseCode(c.id) })} style={{ width: 22, flexShrink: 0 }} />
                <div className="grow"><CaseCard c={c} lookups={lookups} to={`/admin/cases/${c.id}`} /></div>
              </div>
            ))}
          </div>
        </>
      )}
      {sel.size > 0 && (
        <div className="bulkbar">
          <b>{t("เลือก {n} เรื่อง", { n: sel.size })}</b>
          {selectedNew && <button className="btn small" disabled={busy} onClick={() => bulk("accept")}>{t("รับเรื่องทั้งหมด")}</button>}
          <select className="select" style={{ width: "auto", minHeight: 40, color: "var(--ink)" }} value={bulkNote} onChange={(e) => setBulkNote(e.target.value)} aria-label={t("ข้อความสรุป")}>{DONE_TEMPLATES.map((x) => <option key={x} value={x}>{t(x)}</option>)}</select>
          <button className="btn small signal" disabled={busy} onClick={() => bulk(selectedNew ? "quickDone" : "complete")}>{t("เสร็จทันทีทั้งหมด")}</button>
          <button className="btn small ghost" style={{ color: "var(--paper)" }} onClick={() => setSel(new Set())}>{t("ยกเลิก")}</button>
        </div>
      )}
      <p className="small muted">{t("เปิดเรื่องจากรายการเพื่อดูรายละเอียดและจัดการ")} <Link to="/admin/settings">{t("ตั้งค่าข้อมูล")}</Link></p>
    </div>
  );
}
