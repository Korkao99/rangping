import { t } from "../../lib/i18n";
import React, { useMemo, useState } from "react";
import { collection, limit, orderBy, query, where, Timestamp } from "firebase/firestore";
import { Download } from "lucide-react";
import { db } from "../../lib/firebase";
import { useLiveQuery, useLookups } from "../../lib/data";
import { toCsv } from "../../lib/api";
import { STATUS, OPEN_STATUSES } from "../../lib/status";
import { Spinner } from "../../components/ui";

const RANGES = { 7: "7 วัน", 30: "30 วัน", 120: "1 ภาคการศึกษา", 365: "1 ปี" };

export default function AdminStatsPage() {
  const lookups = useLookups();
  const [days, setDays] = useState(30);
  const live = useLiveQuery(() => query(collection(db, "cases"), where("createdAt", ">=", Timestamp.fromMillis(Date.now() - days * 86_400_000)), orderBy("createdAt", "desc"), limit(2000)), [days]);
  const st = useMemo(() => {
    const rows = live.docs;
    const by = (fn) => rows.reduce((m, c) => { const k = fn(c); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
    const closed = rows.filter((c) => c.status === "DONE" && c.closedAt && c.createdAt);
    const avgHours = closed.length ? closed.reduce((a, c) => a + (c.closedAt.toMillis() - c.createdAt.toMillis()), 0) / closed.length / 3_600_000 : null;
    const rated = rows.filter((c) => c.ratingCount);
    const avgRating = rated.length ? rated.reduce((a, c) => a + c.ratingSum, 0) / rated.reduce((a, c) => a + c.ratingCount, 0) : null;
    return { total: rows.length, open: rows.filter((c) => OPEN_STATUSES.includes(c.status)).length, done: closed.length, avgHours, avgRating,
      byStatus: by((c) => c.status), byCat: by((c) => c.categoryId), byBld: by((c) => c.location?.buildingId) };
  }, [live.docs]);
  const download = () => {
    const blob = new Blob([toCsv(live.docs, lookups)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `rangping-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  const Bars = ({ data, label }) => {
    const entries = Object.entries(data).sort((a, b) => b[1] - a[1]).slice(0, 12); const max = Math.max(1, ...entries.map((e) => e[1]));
    return <div className="bars">{entries.map(([k, v]) => <div className="bar" key={k}><span>{label(k)}</span><span className="track"><i style={{ width: `${(v / max) * 100}%` }} /></span><b>{v}</b></div>)}</div>;
  };
  return (
    <div className="stack-l">
      <div className="row between"><h1 style={{ margin: 0 }}>{t("สถิติ")}</h1>
        <div className="row"><div className="seg">{Object.entries(RANGES).map(([k, v]) => <button key={k} className={+k === days ? "on" : ""} onClick={() => setDays(+k)}>{t(v)}</button>)}</div>
          <button className="btn" onClick={download} disabled={!live.docs.length}><Download size={18} /> {t("ส่งออก CSV")}</button></div></div>
      {live.loading ? <Spinner /> : <>
        <div className="stat-grid">
          <div className="stat"><span className="muted small">{t("เรื่องทั้งหมด")}</span><b>{st.total}</b></div>
          <div className="stat"><span className="muted small">{t("ยังไม่เสร็จ")}</span><b>{st.open}</b></div>
          <div className="stat"><span className="muted small">{t("เวลาเฉลี่ยจนเสร็จ")}</span><b>{st.avgHours == null ? "-" : st.avgHours < 48 ? t("{n} ชม.", { n: st.avgHours.toFixed(1) }) : t("{n} วัน", { n: (st.avgHours / 24).toFixed(1) })}</b></div>
          <div className="stat"><span className="muted small">{t("ความพึงพอใจ")}</span><b>{st.avgRating == null ? "-" : `${st.avgRating.toFixed(2)} / 5`}</b></div>
        </div>
        <div className="detail two">
          <div className="panel"><h3>{t("ตามหมวด")}</h3><Bars data={st.byCat} label={(k) => t(lookups.cat[k]?.name || k)} /></div>
          <div className="panel"><h3>{t("ตามอาคาร")}</h3><Bars data={st.byBld} label={(k) => t("อาคาร {code}", { code: lookups.bld[k]?.code || k })} /></div>
        </div>
        <div className="panel"><h3>{t("ตามสถานะ")}</h3><Bars data={st.byStatus} label={(k) => t(STATUS[k]?.label || k)} /></div>
        <p className="small muted">{t("ไฟล์ CSV ไม่มีข้อมูลส่วนตัวของผู้แจ้ง")}</p>
      </>}
    </div>
  );
}
