import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { Plus, SearchX } from "lucide-react";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";
import { useLiveDoc, useLiveQuery, useLookups } from "../lib/data";
import { OPEN_STATUSES, CLOSED_STATUSES } from "../lib/status";
import { CaseCard, Empty, Spinner } from "../components/ui";
import { t } from "../lib/i18n";

export default function HomePage() {
  const s = useSession();
  const lookups = useLookups();
  const [saved] = useState(() => { try { return JSON.parse(sessionStorage.getItem("rp_homeFilter") || "{}"); } catch { return {}; } });
  const [tab, setTab] = useState(saved.tab || "all");
  const [statusFilter, setStatusFilter] = useState(saved.statusFilter || "open");
  const [cat, setCat] = useState(saved.cat || "");
  const [bld, setBld] = useState(saved.bld || "");
  useEffect(() => { try { sessionStorage.setItem("rp_homeFilter", JSON.stringify({ tab, statusFilter, cat, bld })); } catch { /* ไม่จำค่าก็ใช้ได้ */ } }, [tab, statusFilter, cat, bld]);
  const [max, setMax] = useState(60);

  const live = useLiveQuery(() => {
    const parts = [where("publicVisible", "==", true), where("hidden", "==", false)];
    if (statusFilter !== "all") parts.push(where("status", "in", statusFilter === "open" ? OPEN_STATUSES : CLOSED_STATUSES));
    return query(collection(db, "cases"), ...parts, orderBy("createdAt", "desc"), limit(max));
  }, [statusFilter, max], { enabled: tab === "all" });
  const mine = useLiveQuery(() => query(collection(db, "users", s.user.uid, "myCases"), orderBy("addedAt", "desc"), limit(100)), [s.user.uid], { enabled: tab === "mine" });

  const rows = useMemo(() => live.docs.filter((c) => (!cat || c.categoryId === cat) && (!bld || c.location?.buildingId === bld)), [live.docs, cat, bld]);

  return (
    <div className="stack-l">
      <div className="row between">
        <div><h1 style={{ marginBottom: 0 }}>{t("สวัสดี {name}", { name: s.profile?.displayName })}</h1><p className="muted" style={{ margin: 0 }}>{t("ดูปัญหาที่คนอื่นแจ้ง กด +1 ถ้าเจอเหมือนกัน")}</p></div>
        <Link to="/report" className="btn signal"><Plus size={20} /> {t("แจ้งปัญหา")}</Link>
      </div>
      <div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>{t("เรื่องทั้งหมด")}</button>
          <button role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}>{t("เรื่องของฉัน")}</button>
        </div>
        {tab === "all" && (
          <>
            <div className="toolbar">
              <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t("สถานะ")}>
                <option value="open">{t("ยังไม่เสร็จ")}</option><option value="closed">{t("ปิดแล้ว")}</option><option value="all">{t("ทุกสถานะ")}</option>
              </select>
              <select className="select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t("หมวด")}>
                <option value="">{t("ทุกหมวด")}</option>{lookups.categories.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}
              </select>
              <select className="select" value={bld} onChange={(e) => setBld(e.target.value)} aria-label={t("อาคาร")}>
                <option value="">{t("ทุกอาคาร")}</option>{lookups.buildings.map((b) => <option key={b.id} value={b.id}>{t("อาคาร {code}", { code: b.code })}</option>)}
              </select>
            </div>
            {live.loading ? <Spinner /> : rows.length === 0 ? (
              <Empty icon={SearchX} title={t("ยังไม่มีเรื่องตามที่เลือก")}><p>{t("ลองเปลี่ยนตัวกรอง หรือแจ้งปัญหาที่คุณเจอ")}</p></Empty>
            ) : (
              <>
                <div className="case-list grid">{rows.map((c) => <CaseCard key={c.id} c={c} lookups={lookups} to={`/cases/${c.id}`} />)}</div>
                {live.docs.length >= max && <button className="btn block" style={{ marginTop: 12 }} onClick={() => setMax((m) => m + 60)}>{t("โหลดเพิ่ม")}</button>}
              </>
            )}
          </>
        )}
        {tab === "mine" && (mine.loading ? <Spinner /> : mine.docs.length === 0
          ? <Empty title={t("คุณยังไม่ได้แจ้งเรื่อง")}><Link className="btn signal" to="/report">{t("แจ้งปัญหาแรก")}</Link></Empty>
          : <div className="case-list grid">{mine.docs.map((m) => <MyCaseRow key={m.id} id={m.id} lookups={lookups} />)}</div>)}
      </div>
    </div>
  );
}

// เรื่องของฉันรวมเรื่องที่ไม่สาธารณะ อ่านทีละเอกสาร (Spec 9.1)
function MyCaseRow({ id, lookups }) {
  const d = useLiveDoc(["cases", id], [id]);
  if (!d.data) return null;
  return <CaseCard c={d.data} lookups={lookups} to={`/cases/${id}`} />;
}
