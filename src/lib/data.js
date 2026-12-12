import { useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDocs, onSnapshot, query, getDoc } from "firebase/firestore";
import { db, firebaseConfigured } from "./firebase";
import { t } from "./i18n";
import { SEED_BUILDINGS, SEED_CATEGORIES, SEED_EMERGENCY, SEED_LOCATIONS, SEED_SETTINGS } from "./seed";

// ฟังข้อมูลแบบเรียลไทม์ ถ้า listener ล้ม ใช้การดึงซ้ำทุก 30 วินาทีแทน (AC-1)
export function useLiveQuery(makeQuery, deps, { enabled = true } = {}) {
  const [state, setState] = useState({ loading: true, docs: [], error: null });
  useEffect(() => {
    if (!enabled || !firebaseConfigured) { setState({ loading: false, docs: [], error: null }); return; }
    const q = makeQuery();
    if (!q) { setState({ loading: false, docs: [], error: null }); return; }
    let poll = null, alive = true;
    const toDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    // ผลจากแคชที่ว่างเปล่ายังไม่ใช่คำตอบ: รอผลจากเซิร์ฟเวอร์ (สูงสุด 4 วินาที กรณีออฟไลน์) กันขึ้น "ยังไม่มีเรื่อง" ก่อนโหลดเสร็จ
    const wait = setTimeout(() => alive && setState((s) => (s.loading ? { loading: false, docs: [], error: null } : s)), 4000);
    const unsub = onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      if (!alive) return;
      if (snap.empty && snap.metadata.fromCache) return;
      clearTimeout(wait);
      setState({ loading: false, docs: toDocs(snap), error: null });
    },
      (error) => {
        if (!alive) return;
        setState((s) => ({ ...s, loading: false, error }));
        if (error.code === "permission-denied") return;
        const run = () => getDocs(q).then((snap) => alive && setState({ loading: false, docs: toDocs(snap), error: null })).catch(() => {});
        run(); poll = setInterval(run, 30_000);
      });
    return () => { alive = false; clearTimeout(wait); unsub(); clearInterval(poll); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);
  return state;
}

export function useLiveDoc(path, deps, { enabled = true } = {}) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const waited = useRef(false);
  useEffect(() => {
    if (!enabled || !firebaseConfigured || !path) { setState({ loading: false, data: null, error: null }); return; }
    const ref = doc(db, ...path);
    waited.current = false;
    const timer = setTimeout(() => { waited.current = true; setState((s) => (s.loading ? { loading: false, data: null, error: null } : s)); }, 4000);
    const unsub = onSnapshot(ref, { includeMetadataChanges: true },
      // เอกสารที่ "ไม่มี" จากแคชในเครื่องยังไม่ใช่คำตอบ: รอเซิร์ฟเวอร์ก่อน (กันขึ้น "ไม่พบเรื่อง" ตอนเปิดลิงก์ในแท็บใหม่) · ออฟไลน์รอไม่เกิน 4 วินาที
      (snap) => {
        if (!snap.exists() && snap.metadata.fromCache && !waited.current) return;
        setState({ loading: false, data: snap.exists() ? { id: snap.id, ...snap.data() } : null, error: null });
      },
      (error) => setState({ loading: false, data: null, error }));
    return () => { clearTimeout(timer); unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);
  return state;
}

export async function readDoc(...path) {
  const snap = await getDoc(doc(db, ...path));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// ข้อมูลอ้างอิง: ใช้จาก Firestore ถ้ามี ไม่มีใช้ข้อมูลตั้งต้นในโค้ด
function useReference(name, seed) {
  const live = useLiveQuery(() => query(collection(db, name)), [name]);
  return useMemo(() => {
    const rows = live.docs.length ? live.docs : seed;
    return rows.filter((r) => r.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  }, [live.docs, seed]);
}
export const useCategories = () => useReference("categories", SEED_CATEGORIES);
export const useBuildings = () => useReference("buildings", SEED_BUILDINGS);
export const useLocations = () => useReference("locationPoints", SEED_LOCATIONS);
export const useEmergency = () => useReference("emergencyContacts", SEED_EMERGENCY);
export function useAllReference(name, seed) {
  const live = useLiveQuery(() => query(collection(db, name)), [name]);
  return { rows: (live.docs.length ? live.docs : seed).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)), seeded: live.docs.length > 0, loading: live.loading };
}
export function useSettings() {
  const live = useLiveDoc(["settings", "public"], []);
  return useMemo(() => ({ ...SEED_SETTINGS, ...(live.data || {}) }), [live.data]);
}

export function useLookups() {
  const categories = useCategories();
  const buildings = useBuildings();
  const locations = useLocations();
  return useMemo(() => {
    const cat = Object.fromEntries(categories.map((c) => [c.id, c]));
    const sub = (catId, subId) => cat[catId]?.subcategories?.find((s) => s.id === subId);
    const bld = Object.fromEntries(buildings.map((b) => [b.id, b]));
    const loc = Object.fromEntries(locations.map((l) => [l.id, l]));
    const placeText = (l = {}) => {
      if (l.buildingId) {
        const b = bld[l.buildingId];
        const parts = [t("อาคาร {c}", { c: b?.code ?? l.buildingId })];
        if (l.floor === "all") parts.push(t("ทั้งอาคาร"));
        else if (l.floor === "outside") parts.push(t("ภายนอกอาคาร"));
        else if (l.floor) parts.push(t("ชั้น {f}", { f: l.floor }));
        if (l.roomText) parts.push(t("ห้อง {r}", { r: l.roomText }));
        return parts.join(" ");
      }
      if (l.locationPointId) return loc[l.locationPointId]?.name ?? t("นอกอาคาร");
      return t("ไม่ระบุสถานที่");
    };
    return { categories, buildings, locations, cat, sub, bld, loc, placeText };
  }, [categories, buildings, locations]);
}
