import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, limit, query, where } from "firebase/firestore";
import { Lock, MapPin, Users } from "lucide-react";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";
import { useLiveQuery, useLookups } from "../lib/data";
import { caseCode } from "../lib/status";
import { CatIcon, Empty, Spinner, StatusBadge, timeAgo } from "../components/ui";
import CampusMap from "../components/CampusMap";
import { t } from "../lib/i18n";

// ผู้เยี่ยมชม: เห็นรายการเรื่องที่ผู้อื่นแจ้งไว้ (หมวด สถานที่ สถานะ จำนวนผู้แจ้ง) แต่ไม่เห็นรายละเอียด รูป หรือผู้แจ้ง
// กดดูรายละเอียดแล้วระบบพาไปเข้าสู่ระบบก่อน (Gate ในหน้า App) แล้วกลับมาที่เรื่องนั้น (AC-22, AC-23)
export default function GuestPage() {
  const s = useSession();
  const lookups = useLookups();
  const [cat, setCat] = useState("");
  const live = useLiveQuery(() => query(collection(db, "caseSummaries"), where("guestVisible", "==", true), limit(200)), []);
  const rows = useMemo(() => live.docs
    .filter((r) => !cat || r.categoryId === cat)
    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)), [live.docs, cat]);
  const points = useMemo(() => rows.map((r) => {
    const ref = r.buildingId ? lookups.bld[r.buildingId] : lookups.loc[r.locationPointId];
    return ref?.lat ? { lat: ref.lat, lng: ref.lng, count: r.count, tone: "open", label: `${t(lookups.cat[r.categoryId]?.name)}: ${t("{n} คน", { n: r.count })}` } : null;
  }).filter(Boolean), [rows, lookups]);
  const categories = useMemo(() => lookups.categories.filter((c) => c.publicVisible !== false && c.active !== false), [lookups.categories]);
  const guest = !s.user;

  return (
    <div className="stack-l">
      <div className="row between">
        <div>
          <h1 style={{ marginBottom: 0 }}>{t("เรื่องที่แจ้งไว้ในมหาวิทยาลัย")}</h1>
          <p className="muted" style={{ margin: 0 }}>{t("แสดงเรื่องที่ผู้ใช้แจ้งไว้และยังไม่ปิด · ไม่แสดงรูป รายละเอียด หรือชื่อผู้แจ้ง")}{guest && " · " + t("เข้าสู่ระบบเพื่อดูรายละเอียดของแต่ละเรื่อง")}</p>
        </div>
        {guest && <Link className="btn signal" to="/login?next=%2Freport">{t("เข้าสู่ระบบเพื่อแจ้งเรื่อง")}</Link>}
      </div>
      <CampusMap points={points} short />
      <div className="row">
        <select className="select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t("กรองตามหมวด")} style={{ maxWidth: 320 }}>
          <option value="">{t("ทุกหมวด")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}
        </select>
        <span className="muted small">{live.loading ? "" : t("{n} เรื่อง", { n: rows.length })}</span>
      </div>
      {live.loading ? <Spinner /> : rows.length === 0 ? <Empty title={t("ตอนนี้ยังไม่มีเรื่องที่แจ้งไว้")} /> : (
        <div className="case-list grid">
          {rows.map((r) => (
            // กดแล้วไปหน้าเรื่อง: ผู้เยี่ยมชมถูกพาไปเข้าสู่ระบบก่อนโดยอัตโนมัติ แล้วกลับมาที่เรื่องนี้
            <Link key={r.id} to={`/cases/${r.id}`} className="case-card">
              <span className="thumb"><CatIcon name={lookups.cat[r.categoryId]?.icon} size={26} /></span>
              <div className="grow">
                <div className="row between" style={{ gap: 6 }}>
                  <div className="title">{t(lookups.cat[r.categoryId]?.name)}</div>
                  <StatusBadge status={r.status} />
                </div>
                <div className="meta"><MapPin size={13} style={{ verticalAlign: -2 }} /> {lookups.placeText({ buildingId: r.buildingId, locationPointId: r.locationPointId, floor: r.floor })}</div>
                <div className="meta"><Users size={13} style={{ verticalAlign: -2 }} /> {t("แจ้งแล้ว {n} คน", { n: r.count })} · {timeAgo(r.createdAt)} · {caseCode(r.id)}</div>
                {guest && <div className="meta"><Lock size={13} style={{ verticalAlign: -2 }} /> {t("เข้าสู่ระบบเพื่อดูรายละเอียด")}</div>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
