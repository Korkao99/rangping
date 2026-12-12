// รวมโพสต์ปักหมุด (ดึงแยก) กับโพสต์ล่าสุด: ปักหมุดขึ้นก่อน (ใหม่ก่อนเก่า) ตามด้วยโพสต์ล่าสุด ไม่ซ้ำ
// ปักหมุดต้องดึงแยก ไม่เช่นนั้นประกาศเก่ากว่า 100 โพสต์ล่าสุดจะหายไปจากหน้าพูดคุย
const ms = (p) => p.createdAt?.toMillis?.() ?? 0;
export function mergePosts(recent, pinned) {
  const pin = new Map(pinned.filter((p) => p.pinned === true).map((p) => [p.id, p]));
  const pinnedList = [...pin.values()].sort((a, b) => ms(b) - ms(a));
  const rest = recent.filter((p) => !pin.has(p.id)).sort((a, b) => ms(b) - ms(a));
  return [...pinnedList, ...rest];
}
