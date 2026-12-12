import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTIONS, TRANSITIONS, actionsFor, canTransition, caseCode, highestPriority, validateAction } from "../../src/lib/status.js";

test("ทุกการกระทำของผู้ดูแลระบบเป็นการเปลี่ยนสถานะที่อนุญาต", () => {
  for (const [name, a] of Object.entries(ACTIONS)) for (const from of a.from) assert.ok(canTransition(from, a.to), `${name}: ${from} -> ${a.to}`);
});

test("ตารางสถานะในโค้ดตรงกับ firestore.rules", () => {
  const rules = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
  const block = rules.slice(rules.indexOf("function allowedNext"), rules.indexOf("}[from]"));
  for (const [from, tos] of Object.entries(TRANSITIONS)) {
    const m = block.match(new RegExp(`'${from}': \\[([^\\]]*)\\]`));
    assert.ok(m, `ไม่พบ ${from} ใน rules`);
    const ruleTos = m[1].split(",").map((s) => s.trim().replace(/'/g, "")).filter(Boolean).sort();
    assert.deepEqual(ruleTos, [...tos].sort(), from);
  }
});

test("สถานะปิดแล้วทำอะไรต่อไม่ได้", () => {
  for (const s of ["DONE", "REJECTED", "LINKED"]) assert.deepEqual(actionsFor(s), []);
});

test("ปฏิเสธต้องมีเหตุผล (AC-11)", () => {
  assert.ok(validateAction("reject", "NEW", {}));
  assert.ok(validateAction("reject", "NEW", { rejectReason: "OTHER" }));
  assert.equal(validateAction("reject", "NEW", { rejectReason: "OTHER", rejectNote: "x" }), null);
  assert.equal(validateAction("reject", "RECEIVED", { rejectReason: "NOT_FOUND" }), null);
});

test("ปิดเรื่องต้องมีข้อความ และรายการที่ไม่ติ๊กต้องมีเหตุผล", () => {
  assert.ok(validateAction("complete", "RECEIVED", {}));
  const items = [{ fixed: true }, { fixed: false }];
  assert.ok(validateAction("complete", "IN_PROGRESS", { doneNote: "ok" }, items));
  assert.equal(validateAction("complete", "IN_PROGRESS", { doneNote: "ok", unfixedNote: "รออะไหล่" }, items), null);
  assert.equal(validateAction("quickDone", "NEW", { doneNote: "เติมแล้ว" }, items), null);
});

test("ทำรายการผิดสถานะไม่ได้ (AC-10)", () => {
  assert.ok(validateAction("accept", "RECEIVED", {}));
  assert.ok(validateAction("start", "NEW", {}));
  assert.ok(validateAction("requestInfo", "NEW", { infoNote: "x" }));
  assert.equal(validateAction("requestInfo", "IN_PROGRESS", { infoNote: "x" }), null);
});

test("เลขเรื่องและความเร่งด่วน", () => {
  assert.equal(caseCode("2026-15"), "RP-2026-00015");
  assert.equal(highestPriority(["normal", "urgent", "low"]), "urgent");
  assert.equal(highestPriority(["low", "high"]), "high");
});

// ---------- บั๊กที่พบจากการตรวจโค้ด (ต้องผ่านหลังแก้)
test("BUG-1: ชื่อการกระทำที่ไม่มีจริง (แม้ตรงกับชื่อใน Object.prototype) ต้องคืนข้อความผิดพลาด ไม่ throw", () => {
  for (const bad of ["constructor", "toString", "hasOwnProperty", "__proto__", "nope"]) {
    let r;
    assert.doesNotThrow(() => { r = validateAction(bad, "NEW", {}); }, bad);
    assert.equal(typeof r, "string", bad);
  }
});

test("BUG-2: เหตุผลปฏิเสธที่ไม่อยู่ในรายการ (เช่น toString) ต้องไม่ผ่านการตรวจ", () => {
  for (const bad of ["toString", "constructor", "__proto__", "valueOf"]) {
    assert.ok(validateAction("reject", "NEW", { rejectReason: bad }), bad);
  }
});

test("BUG-3: caseCode ของรหัสที่รูปแบบผิดต้องไม่แสดงคำว่า undefined", () => {
  assert.equal(caseCode("2026-17"), "RP-2026-00017");
  assert.ok(!caseCode("garbage").includes("undefined"));
  assert.ok(!caseCode("").includes("undefined"));
  assert.ok(!caseCode(undefined).includes("undefined-undefined"));
});

test("BUG-4: highestPriority ไม่ถูกหลอกด้วยค่าที่ไม่รู้จัก และรายการว่างได้ low", () => {
  assert.equal(highestPriority([]), "low");
  assert.equal(highestPriority(["constructor", "high", "toString"]), "high");
  assert.equal(highestPriority(["normal", "urgent", "low"]), "urgent");
});
