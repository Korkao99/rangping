import test from "node:test";
import assert from "node:assert/strict";
import { translate } from "../../src/lib/translate.js";

const DICT = { "สวัสดี": "Hello", "แจ้งแล้ว {n} คน": "{n} reported", "ลบ": "Delete" };

test("ภาษาไทย: คืนข้อความเดิมและแทนค่า {ตัวแปร}", () => {
  assert.equal(translate("สวัสดี", "th", DICT), "สวัสดี");
  assert.equal(translate("แจ้งแล้ว {n} คน", "th", DICT, { n: 3 }), "แจ้งแล้ว 3 คน");
});

test("ภาษาอังกฤษ: แปลตามพจนานุกรม ไม่พบคำแปลให้คืนข้อความไทยเดิม", () => {
  assert.equal(translate("สวัสดี", "en", DICT), "Hello");
  assert.equal(translate("แจ้งแล้ว {n} คน", "en", DICT, { n: 3 }), "3 reported");
  assert.equal(translate("ไม่มีในพจนานุกรม", "en", DICT), "ไม่มีในพจนานุกรม");
});

test("BUG-5: ข้อความที่ตรงกับชื่อใน Object.prototype ต้องคืนเป็นข้อความ ไม่ใช่ฟังก์ชัน", () => {
  for (const word of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"]) {
    assert.equal(translate(word, "en", DICT), word);
  }
});

test("ค่าที่ไม่ใช่ข้อความ (undefined/null/ตัวเลข) คืนค่าเดิม และตัวแปรที่ไม่ได้ส่งมาไม่ถูกลบ", () => {
  assert.equal(translate(undefined, "en", DICT), undefined);
  assert.equal(translate(null, "en", DICT), null);
  assert.equal(translate("a {x} b", "th", DICT, {}), "a {x} b");
  assert.equal(translate("a {x} b", "th", DICT, { x: 0 }), "a 0 b");
});
