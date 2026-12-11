import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CAMPUS_CENTER } from "../lib/constants";
import { t } from "../lib/i18n";

// แผนที่มหาวิทยาลัย: แสดงจุดตามอาคาร/จุดนอกอาคาร (พิกัดอาคารเป็นค่าประมาณ แก้ได้ในหน้าผู้ดูแลระบบ)
export default function CampusMap({ points = [], short = false, onPick, pick = null }) {
  const el = useRef(null), map = useRef(null), layer = useRef(null), picker = useRef(null);
  useEffect(() => {
    map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([CAMPUS_CENTER.lat, CAMPUS_CENTER.lng], 16);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    if (onPick) map.current.on("click", (e) => onPick({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }));
    return () => map.current.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    layer.current.clearLayers();
    points.forEach((p) => {
      if (p.lat == null) return;
      const color = p.tone === "urgent" ? "#d33a3f" : p.tone === "done" ? "#1e8a5a" : "#f5a524";
      const m = L.circleMarker([p.lat, p.lng], { radius: p.count ? Math.min(8 + p.count * 2, 22) : 9, color: "#1b2340", weight: 2, fillColor: color, fillOpacity: .9 });
      if (p.label) m.bindPopup(p.label);
      m.addTo(layer.current);
    });
  }, [points]);
  useEffect(() => {
    if (!onPick) return;
    if (picker.current) { picker.current.remove(); picker.current = null; }
    if (pick) picker.current = L.circleMarker([pick.lat, pick.lng], { radius: 11, color: "#1b2340", weight: 3, fillColor: "#2f5bea", fillOpacity: 1 }).addTo(map.current);
  }, [pick, onPick]);
  return <div ref={el} className={`map ${short ? "short" : ""}`} role="region" aria-label={t("แผนที่มหาวิทยาลัย")} />;
}
