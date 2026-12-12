import test from "node:test";
import assert from "node:assert/strict";
import { mergePosts } from "../../src/lib/posts.js";

const ts = (n) => ({ toMillis: () => n });
const P = (id, createdAt, pinned = false) => ({ id, createdAt: ts(createdAt), pinned });

test("โพสต์ปักหมุดขึ้นก่อน แล้วตามด้วยโพสต์ล่าสุด", () => {
  const out = mergePosts([P("a", 30), P("b", 20), P("c", 10)], [P("c", 10, true)]);
  assert.deepEqual(out.map((p) => p.id), ["c", "a", "b"]);
});

test("BUG-6: โพสต์ปักหมุดที่เก่ากว่า 100 โพสต์ล่าสุด ต้องยังแสดง", () => {
  const recent = Array.from({ length: 100 }, (_, i) => P("n" + i, 1000 - i));
  const out = mergePosts(recent, [P("announce", 5, true)]);
  assert.equal(out[0].id, "announce");
  assert.equal(out.length, 101);
});

test("ไม่แสดงซ้ำเมื่อโพสต์อยู่ทั้งสองชุด และเลิกปักหมุดแล้วไม่ค้างด้านบน", () => {
  const out = mergePosts([P("x", 9, false), P("y", 8)], [P("x", 9, true)]);
  assert.equal(out.filter((p) => p.id === "x").length, 1);
  const out2 = mergePosts([P("x", 9, false), P("y", 8)], []);
  assert.deepEqual(out2.map((p) => p.id), ["x", "y"]);
});

test("ปักหมุดหลายโพสต์เรียงใหม่ก่อนเก่า", () => {
  const out = mergePosts([], [P("p1", 5, true), P("p2", 50, true)]);
  assert.deepEqual(out.map((p) => p.id), ["p2", "p1"]);
});
