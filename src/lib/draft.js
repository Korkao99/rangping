import { DRAFT_KEY, DRAFT_MS } from "./constants";

// เก็บฟอร์มที่กรอกค้างไว้ในเครื่องไม่เกิน 1 ชม. (AC-27)
export function saveDraft(uid, data) {
  const payload = { savedAt: Date.now(), uid, data };
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(payload)); }
  catch {
    // พื้นที่ไม่พอ (รูปใหญ่) — เก็บเฉพาะข้อความ
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...payload, data: { ...data, images: [] } })); } catch { /* ignore */ }
  }
}
export function loadDraft(uid) {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    if (!raw) return null;
    if (Date.now() - raw.savedAt > DRAFT_MS || raw.uid !== uid) { clearDraft(); return null; }
    return raw.data;
  } catch { clearDraft(); return null; }
}
export function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } }
export function purgeOldDraft() {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    if (raw && Date.now() - raw.savedAt > DRAFT_MS) clearDraft();
  } catch { clearDraft(); }
}
