// เครื่องสถานะ (Spec หัวข้อ 7) — ต้องตรงกับฟังก์ชัน allowedNext() ใน firestore.rules

export const STATUS = {
  NEW: { label: "แจ้งเรื่องแล้ว", tone: "new" },
  RECEIVED: { label: "รับเรื่องแล้ว", tone: "progress" },
  IN_PROGRESS: { label: "กำลังดำเนินการ", tone: "progress" },
  NEEDS_INFO: { label: "รอข้อมูลจากผู้แจ้ง", tone: "wait" },
  DONE: { label: "เสร็จสิ้น", tone: "done" },
  REJECTED: { label: "ไม่รับดำเนินการ", tone: "muted" },
  LINKED: { label: "รวมกับเรื่องอื่นแล้ว", tone: "muted" },
};

export const OPEN_STATUSES = ["NEW", "RECEIVED", "IN_PROGRESS", "NEEDS_INFO"];
export const CLOSED_STATUSES = ["DONE", "REJECTED", "LINKED"];
export const isOpen = (s) => OPEN_STATUSES.includes(s);

// การเปลี่ยนสถานะที่อนุญาต (from -> to)
export const TRANSITIONS = {
  NEW: ["RECEIVED", "DONE", "REJECTED", "LINKED"],
  RECEIVED: ["IN_PROGRESS", "DONE", "REJECTED", "LINKED", "NEEDS_INFO"],
  IN_PROGRESS: ["DONE", "REJECTED", "NEEDS_INFO"],
  NEEDS_INFO: ["RECEIVED", "DONE"], // RECEIVED = ผู้แจ้งตอบ, DONE = หมดเวลา
  DONE: [],
  REJECTED: [],
  LINKED: [],
};

// การกระทำของผู้ดูแลระบบ
export const ACTIONS = {
  accept: { label: "รับเรื่อง", from: ["NEW"], to: "RECEIVED" },
  start: { label: "เริ่มดำเนินการ", from: ["RECEIVED"], to: "IN_PROGRESS" },
  quickDone: { label: "รับและเสร็จทันที", from: ["NEW"], to: "DONE", needs: ["doneNote"] },
  complete: { label: "เสร็จสิ้น", from: ["RECEIVED", "IN_PROGRESS"], to: "DONE", needs: ["doneNote"] },
  requestInfo: { label: "ขอข้อมูลเพิ่ม", from: ["RECEIVED", "IN_PROGRESS"], to: "NEEDS_INFO", needs: ["infoNote"] },
  reject: { label: "ปฏิเสธ", from: ["NEW", "RECEIVED", "IN_PROGRESS"], to: "REJECTED", needs: ["rejectReason"] },
};

export const actionsFor = (status) =>
  Object.entries(ACTIONS).filter(([, a]) => a.from.includes(status)).map(([k]) => k);

export const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to);

export const REJECT_REASONS = {
  NOT_RESPONSIBLE: "ไม่อยู่ในความรับผิดชอบ",
  NOT_FOUND: "ตรวจแล้วไม่พบปัญหา",
  NEEDS_BUDGET: "ต้องดำเนินการผ่านงบประมาณ",
  NOT_A_PROBLEM: "ไม่ใช่ปัญหา (ของหาย ข้อเสนอแนะ คำถาม)",
  INAPPROPRIATE: "ไม่เหมาะสม",
  FALSE_REPORT: "ข้อมูลเท็จ",
  OTHER: "อื่น ๆ",
};

export const PRIORITY = {
  urgent: { label: "ด่วน", rank: 0 },
  high: { label: "สูง", rank: 1 },
  normal: { label: "ปกติ", rank: 2 },
  low: { label: "ต่ำ", rank: 3 },
};

export const highestPriority = (list) =>
  list.reduce((best, p) => (Object.hasOwn(PRIORITY, p) && PRIORITY[p].rank < PRIORITY[best].rank ? p : best), "low");

// ตรวจข้อมูลที่ต้องมีของการกระทำ คืนข้อความผิดพลาดหรือ null
export function validateAction(action, status, input, items = []) {
  const a = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!a) return "ไม่รู้จักการกระทำนี้";
  if (!a.from.includes(status)) return "ทำรายการนี้กับสถานะปัจจุบันไม่ได้";
  if (a.needs?.includes("doneNote") && !input.doneNote?.trim()) return "กรุณาใส่ข้อความสรุป";
  if (action === "complete" && items.some((i) => !i.fixed) && !input.unfixedNote?.trim())
    return "ยังมีรายการที่ไม่ได้ติ๊กว่าแก้แล้ว กรุณาระบุเหตุผล";
  if (a.needs?.includes("infoNote") && !input.infoNote?.trim()) return "กรุณาระบุข้อมูลที่ต้องการ";
  if (a.needs?.includes("rejectReason")) {
    if (!Object.hasOwn(REJECT_REASONS, input.rejectReason)) return "กรุณาเลือกเหตุผล";
    if (input.rejectReason === "OTHER" && !input.rejectNote?.trim()) return "กรุณาระบุเหตุผล";
  }
  return null;
}

export const caseCode = (id) => {
  if (!/^\d+-\d+$/.test(String(id ?? ""))) return String(id ?? "");
  const [year, n] = String(id).split("-");
  return `RP-${year}-${String(n).padStart(5, "0")}`;
};

export const DONE_TEMPLATES = [
  "เติมกระดาษชำระแล้ว",
  "เติมสบู่แล้ว",
  "ทำความสะอาดเรียบร้อยแล้ว",
  "เก็บขยะเรียบร้อยแล้ว",
  "ซ่อมเรียบร้อยแล้ว",
  "เปลี่ยนหลอดไฟแล้ว",
  "แจ้งผู้รับผิดชอบดำเนินการเรียบร้อยแล้ว",
];
