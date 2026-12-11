import React, { useMemo } from "react";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";
import { useLiveQuery, useLookups } from "../lib/data";
import { OPEN_STATUSES } from "../lib/status";
import CampusMap from "../components/CampusMap";
import { t } from "../lib/i18n";

export default function MapPage() {
  const s = useSession();
  const lookups = useLookups();
  const live = useLiveQuery(() => {
    const parts = s.isAdmin && !s.asReporter ? [] : [where("publicVisible", "==", true), where("hidden", "==", false)];
    return query(collection(db, "cases"), ...parts, where("status", "in", OPEN_STATUSES), orderBy("createdAt", "desc"), limit(300));
  }, [s.isAdmin, s.asReporter]);
  const points = useMemo(() => {
    const groups = {};
    live.docs.forEach((c) => {
      const key = c.location?.buildingId || c.location?.locationPointId || "pin-" + c.id;
      const ref = c.location?.buildingId ? lookups.bld[c.location.buildingId] : c.location?.lat ? c.location : lookups.loc[c.location?.locationPointId];
      if (!ref?.lat) return;
      const g = (groups[key] ||= { lat: ref.lat, lng: ref.lng, count: 0, urgent: false, name: lookups.placeText({ buildingId: c.location?.buildingId, locationPointId: c.location?.locationPointId }) });
      g.count++; if (c.priority === "urgent") g.urgent = true;
    });
    return Object.values(groups).map((g) => ({ ...g, tone: g.urgent ? "urgent" : "open", label: t("{name}: {n} เรื่องที่ยังไม่เสร็จ", { name: g.name, n: g.count }) }));
  }, [live.docs, lookups]);
  return (
    <div className="stack">
      <h1>{t("แผนที่ปัญหา")}</h1>
      <p className="muted">{t("วงกลมใหญ่ = มีหลายเรื่องในจุดนั้น สีแดง = มีเรื่องด่วน (ตำแหน่งอาคารเป็นค่าโดยประมาณ)")}</p>
      <CampusMap points={points} />
    </div>
  );
}
