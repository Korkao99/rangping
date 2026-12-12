// ทดสอบ Security Rules ด้วย Firebase Emulator — รันด้วย: npm run test:rules
// (ต้องติดตั้ง firebase-tools และ Java 11+ ในเครื่อง)
import test, { before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc, writeBatch, serverTimestamp, collection, getDocs, query, where, Timestamp } from "firebase/firestore";

let env;
const nowSec = () => Math.floor(Date.now() / 1000);
const as = (uid, extra = {}) => env.authenticatedContext(uid, { email_verified: true, auth_time: nowSec() - 60, ...extra }).firestore();
const guest = () => env.unauthenticatedContext().firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId: "rangping-test", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [uid, role, status] of [["alice", "reporter", "active"], ["bob", "reporter", "active"], ["carol", "reporter", "suspended"], ["admin", "admin", "active"]]) {
      await setDoc(doc(db, "users", uid), { username: uid, usernameLower: uid, displayName: uid, role, status, createdAt: Timestamp.now() });
      await setDoc(doc(db, "users", uid, "private", "profile"), { email: `${uid}@x.th`, phone: "0812345678", createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    }
    await setDoc(doc(db, "settings", "public"), { adminUid: "admin", dailyCaseLimit: 10 });
    await setDoc(doc(db, "categories", "restroom"), { name: "ห้องน้ำ", publicVisible: true });
    await setDoc(doc(db, "categories", "safety"), { name: "ความปลอดภัย", publicVisible: false });
    // เรื่องตัวอย่าง 2026-1 ของ alice
    await setDoc(doc(db, "cases", "2026-1"), baseCase({}));
    await setDoc(doc(db, "cases", "2026-1", "private", "owner"), { reporterUid: "alice", reporterUids: ["alice"], coReporters: [] });
    await setDoc(doc(db, "cases", "2026-2"), baseCase({ categoryId: "safety", publicVisible: false }));
    await setDoc(doc(db, "cases", "2026-2", "private", "owner"), { reporterUid: "alice", reporterUids: ["alice"], coReporters: [] });
    await setDoc(doc(db, "counters", "case-2026"), { next: 3 });
  });
});

function baseCase(over) {
  return { categoryId: "restroom", items: [{ subcategoryId: "tissue", fixed: false }], itemsTotal: 1, itemsFixed: 0, location: { buildingId: "11", floor: "3" },
    status: "NEW", priority: "normal", priorityRank: 2, publicVisible: true, hidden: false, revision: 1, reporterCount: 1, voteCount: 0, followerCount: 0,
    mediaCount: 0, linkedFromCount: 0, ratingSum: 0, ratingCount: 0, createdAt: Timestamp.now(), updatedAt: Timestamp.now(), ...over };
}

// ---------- ผู้เยี่ยมชม (AC-22, AC-23)
test("ผู้เยี่ยมชมอ่านข้อมูลอ้างอิงได้ แต่อ่านเรื่องไม่ได้", async () => {
  await assertSucceeds(getDoc(doc(guest(), "categories", "restroom")));
  await assertSucceeds(getDoc(doc(guest(), "settings", "public")));
  await assertFails(getDoc(doc(guest(), "cases", "2026-1")));
  await assertFails(setDoc(doc(guest(), "cases", "2026-1", "votes", "x"), { at: serverTimestamp() }));
});

// ---------- ความเป็นส่วนตัว (AC-2, AC-3, AC-29)
test("ผู้แจ้งคนอื่นอ่านข้อมูลส่วนตัวและผู้แจ้งไม่ได้", async () => {
  const db = as("bob");
  await assertSucceeds(getDoc(doc(db, "cases", "2026-1")));
  await assertFails(getDoc(doc(db, "cases", "2026-1", "private", "owner")));
  await assertFails(getDoc(doc(db, "users", "alice")));
  await assertFails(getDoc(doc(db, "users", "alice", "private", "profile")));
  await assertFails(getDoc(doc(db, "cases", "2026-2"))); // หมวดความปลอดภัย
  await assertSucceeds(getDoc(doc(as("alice"), "cases", "2026-2"))); // เจ้าของอ่านได้
});
test("query สาธารณะต้องกรอง publicVisible/hidden", async () => {
  const db = as("bob");
  await assertFails(getDocs(collection(db, "cases")));
  await assertSucceeds(getDocs(query(collection(db, "cases"), where("publicVisible", "==", true), where("hidden", "==", false))));
});

// ---------- สิทธิ์ (AC-5, AC-30)
test("ผู้แจ้งเปลี่ยนสถานะ บทบาท หรือ audit log เองไม่ได้", async () => {
  const db = as("alice");
  await assertFails(updateDoc(doc(db, "cases", "2026-1"), { status: "DONE", revision: 2, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, "users", "alice"), { role: "admin" }));
  await assertFails(setDoc(doc(db, "auditLog", "x"), { actorUid: "alice", action: "accept", at: serverTimestamp() }));
});

// ---------- เปลี่ยนสถานะต้องมี audit log ใน batch เดียวกัน (AC-16)
test("ผู้ดูแลระบบรับเรื่องได้เมื่อมี audit log และ revision ถูกต้อง", async () => {
  const db = as("admin");
  await assertFails(updateDoc(doc(db, "cases", "2026-1"), { status: "RECEIVED", revision: 2, updatedAt: serverTimestamp() }));
  const b = writeBatch(db);
  b.update(doc(db, "cases", "2026-1"), { status: "RECEIVED", revision: 2, updatedAt: serverTimestamp() });
  b.set(doc(db, "auditLog", "2026-1_2"), { actorUid: "admin", action: "accept", targetType: "case", targetId: "2026-1", before: null, after: null, at: serverTimestamp() });
  await assertSucceeds(b.commit());
});
test("ปฏิเสธต้องมีเหตุผล และข้ามสถานะไม่ได้ (AC-10, AC-11)", async () => {
  const db = as("admin");
  const tryUpdate = (upd) => { const b = writeBatch(db); b.update(doc(db, "cases", "2026-1"), { revision: 2, updatedAt: serverTimestamp(), ...upd }); b.set(doc(db, "auditLog", "2026-1_2"), { actorUid: "admin", action: "x", targetType: "case", targetId: "2026-1", at: serverTimestamp() }); return b.commit(); };
  await assertFails(tryUpdate({ status: "REJECTED", closedAt: serverTimestamp() }));
  await assertFails(tryUpdate({ status: "IN_PROGRESS" })); // NEW -> IN_PROGRESS ไม่อนุญาต
  await assertSucceeds(tryUpdate({ status: "REJECTED", rejectReason: "NOT_FOUND", closedAt: serverTimestamp() }));
});

// ---------- +1 (AC-23)
test("+1 เรื่องตัวเองไม่ได้ คนอื่นกดได้พร้อมตัวนับ", async () => {
  const mk = (uid) => { const db = as(uid); const b = writeBatch(db); b.set(doc(db, "cases", "2026-1", "votes", uid), { at: serverTimestamp() }); b.update(doc(db, "cases", "2026-1"), { voteCount: 1 }); return b.commit(); };
  await assertFails(mk("alice"));
  await assertSucceeds(mk("bob"));
});

// ---------- เซสชัน 9 ชั่วโมง และการระงับ (AC-26, AC-28)
test("โทเคนที่เข้าสู่ระบบเกิน 9 ชม. ถูกปฏิเสธ", async () => {
  const old = env.authenticatedContext("bob", { email_verified: true, auth_time: nowSec() - 9 * 3600 - 60 }).firestore();
  await assertFails(getDoc(doc(old, "cases", "2026-1")));
});
test("ผู้ใช้ที่ถูกระงับอ่านเรื่องไม่ได้", async () => {
  await assertFails(getDoc(doc(as("carol"), "cases", "2026-1")));
});

// ---------- แจ้งเรื่องใหม่
test("แจ้งเรื่องใหม่ได้เมื่อออกเลขจากตัวนับ มี owner audit และโควตา", async () => {
  const db = as("bob");
  const b = writeBatch(db);
  b.update(doc(db, "counters", "case-2026"), { next: 4 });
  b.set(doc(db, "cases", "2026-3"), { ...baseCase({}), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  b.set(doc(db, "cases", "2026-3", "private", "owner"), { reporterUid: "bob", reporterUids: ["bob"], coReporters: [] });
  b.set(doc(db, "auditLog", "2026-3_1"), { actorUid: "bob", action: "createCase", targetType: "case", targetId: "2026-3", at: serverTimestamp() });
  b.set(doc(db, "users", "bob", "private", "limits"), { at: serverTimestamp(), count: 1 });
  await assertSucceeds(b.commit());
});
test("แจ้งเรื่องโดยไม่ยืนยันอีเมลไม่ได้", async () => {
  const db = env.authenticatedContext("bob", { email_verified: false, auth_time: nowSec() - 60 }).firestore();
  const b = writeBatch(db);
  b.update(doc(db, "counters", "case-2026"), { next: 4 });
  b.set(doc(db, "cases", "2026-3"), { ...baseCase({}), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  b.set(doc(db, "cases", "2026-3", "private", "owner"), { reporterUid: "bob", reporterUids: ["bob"], coReporters: [] });
  b.set(doc(db, "auditLog", "2026-3_1"), { actorUid: "bob", action: "createCase", targetType: "case", targetId: "2026-3", at: serverTimestamp() });
  b.set(doc(db, "users", "bob", "private", "limits"), { at: serverTimestamp(), count: 1 });
  await assertFails(b.commit());
});

// ---------- โอนสิทธิ์ (AC-7)
test("โอนสิทธิ์ผู้ดูแลระบบต้องทำพร้อมกันในชุดเดียว", async () => {
  const db = as("admin");
  await assertFails(updateDoc(doc(db, "users", "bob"), { role: "admin" })); // มี admin 2 คนไม่ได้
  const b = writeBatch(db);
  b.set(doc(db, "settings", "public"), { adminUid: "bob" }, { merge: true });
  b.update(doc(db, "users", "bob"), { role: "admin" });
  b.update(doc(db, "users", "admin"), { role: "reporter" });
  await assertSucceeds(b.commit());
});

// ---------- สรุปสำหรับผู้เยี่ยมชม (ผู้เยี่ยมชมเห็นทุกเรื่องสาธารณะที่ยังไม่ปิด)
test("caseSummaries: เขียนได้เฉพาะที่ตรงกับเรื่อง และผู้เยี่ยมชมอ่านได้เฉพาะ guestVisible", async () => {
  const db = as("bob");
  const c = (await getDoc(doc(db, "cases", "2026-1"))).data();
  const good = { categoryId: c.categoryId, buildingId: "11", locationPointId: null, floor: "3", status: "NEW", createdAt: c.createdAt, count: 1, guestVisible: true, updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(db, "caseSummaries", "2026-1"), good));
  await assertFails(setDoc(doc(db, "caseSummaries", "2026-1"), { ...good, status: "DONE" }));          // สถานะไม่ตรงเรื่อง
  await assertFails(setDoc(doc(db, "caseSummaries", "2026-1"), { ...good, guestVisible: false }));      // เรื่องสาธารณะที่ยังเปิดต้องเห็นได้
  await assertFails(setDoc(doc(db, "caseSummaries", "2026-1"), { ...good, description: "x" }));         // ห้ามมีฟิลด์เพิ่ม
  await assertSucceeds(getDoc(doc(guest(), "caseSummaries", "2026-1")));
  await assertSucceeds(getDocs(query(collection(guest(), "caseSummaries"), where("guestVisible", "==", true))));
  // หมวดความปลอดภัย (ไม่สาธารณะ): สรุปต้องเป็น guestVisible=false และผู้เยี่ยมชมอ่านไม่ได้
  const c2 = (await getDoc(doc(as("alice"), "cases", "2026-2"))).data();
  const safety = { categoryId: "safety", buildingId: "11", locationPointId: null, floor: "3", status: "NEW", createdAt: c2.createdAt, count: 1, guestVisible: false, updatedAt: serverTimestamp() };
  await assertFails(setDoc(doc(db, "caseSummaries", "2026-2"), { ...safety, guestVisible: true }));
  await assertSucceeds(setDoc(doc(db, "caseSummaries", "2026-2"), safety));
  await assertFails(getDoc(doc(guest(), "caseSummaries", "2026-2")));
});

// ---------- กระดานพูดคุย
// สร้างโพสต์พร้อมอัปเดตโควตาโพสต์รายวัน (Rules บังคับ)
const mkPost = (db, uid, id, data) => { const w = writeBatch(db); w.set(doc(db, "posts", id), data); w.set(doc(db, "users", uid, "private", "postLimits"), { at: serverTimestamp(), count: 1 }); return w.commit(); };
test("กระดานพูดคุย: เฉพาะผู้เข้าสู่ระบบ ห้ามปลอมชื่อ ตัวนับต้องตรงกับความคิดเห็นจริง", async () => {
  const a = as("alice"), b = as("bob");
  const post = (over = {}) => ({ authorUid: "alice", authorName: "alice", authorRole: "reporter", text: "สวัสดี", commentCount: 0, pinned: false, createdAt: serverTimestamp(), lastCommentAt: serverTimestamp(), ...over });
  await assertFails(setDoc(doc(a, "posts", "x"), post({ authorName: "admin" })));                 // ปลอมชื่อ
  await assertFails(setDoc(doc(a, "posts", "x"), post({ authorRole: "admin" })));                 // ปลอมบทบาท
  await assertFails(setDoc(doc(a, "posts", "x"), post({ pinned: true })));                        // ปักหมุดเองไม่ได้
  await assertFails(setDoc(doc(as("carol"), "posts", "x"), post({ authorUid: "carol", authorName: "carol" }))); // ถูกระงับ
  await assertFails(setDoc(doc(a, "posts", "p1"), post()));                                       // ไม่ได้อัปเดตโควตารายวัน
  await assertSucceeds(mkPost(a, "alice", "p1", post()));
  await assertFails(getDoc(doc(guest(), "posts", "p1")));
  await assertSucceeds(getDoc(doc(b, "posts", "p1")));

  const comment = { authorUid: "bob", authorName: "bob", authorRole: "reporter", text: "ตอบ", createdAt: serverTimestamp() };
  const add = (db, id) => { const w = writeBatch(db); w.set(doc(db, "posts", "p1", "comments", id), comment); w.update(doc(db, "posts", "p1"), { commentCount: 1, lastCommentAt: serverTimestamp(), lastCommentId: id }); return w.commit(); };
  await assertFails(setDoc(doc(b, "posts", "p1", "comments", "c1"), comment));                   // ไม่เพิ่มตัวนับ
  await assertFails(updateDoc(doc(b, "posts", "p1"), { commentCount: 5 }));                       // แก้ตัวนับมั่ว
  await assertSucceeds(add(b, "c1"));
  await assertFails(updateDoc(doc(b, "posts", "p1"), { text: "แก้โพสต์คนอื่น" }));
  await assertFails(updateDoc(doc(a, "posts", "p1"), { pinned: true }));
  await assertSucceeds(updateDoc(doc(as("admin"), "posts", "p1"), { pinned: true }));

  const del = (db) => { const w = writeBatch(db); w.delete(doc(db, "posts", "p1", "comments", "c1")); w.update(doc(db, "posts", "p1"), { commentCount: 0, removedCommentId: "c1" }); return w.commit(); };
  await assertFails(del(as("carol")));                            // ผู้ถูกระงับลบไม่ได้
  await assertSucceeds(del(a));                                                                   // เจ้าของโพสต์ลบความคิดเห็นได้
  await assertFails(deleteDoc(doc(b, "posts", "p1")));                                            // ลบโพสต์คนอื่นไม่ได้
  await assertSucceeds(deleteDoc(doc(a, "posts", "p1")));
});

test("รีแอคชัน +1/-1: ตัวนับต้องตรงกับโหวตจริง โหวตซ้ำ/ปลอมไม่ได้", async () => {
  const a = as("alice"), b = as("bob");
  await assertSucceeds(mkPost(a, "alice", "v1", { authorUid: "alice", authorName: "alice", authorRole: "reporter", text: "โหวตกัน", commentCount: 0, pinned: false, createdAt: serverTimestamp(), lastCommentAt: serverTimestamp() }));
  const vote = (db, uid, prev, next, counts) => {
    const w = writeBatch(db); const ref = doc(db, "posts", "v1", "votes", uid);
    if (next === 0) w.delete(ref); else w.set(ref, { value: next });
    w.update(doc(db, "posts", "v1"), { ...counts, voteBy: uid, voteAt: serverTimestamp() });
    return w.commit();
  };
  await assertFails(updateDoc(doc(b, "posts", "v1"), { up: 5 }));                                  // แก้ตัวนับเฉยๆ
  await assertFails(setDoc(doc(b, "posts", "v1", "votes", "bob"), { value: 1 }));                  // โหวตโดยไม่ขยับตัวนับ
  await assertFails(vote(b, "bob", 0, 1, { up: 2, down: 0 }));                                     // บวกเกิน
  await assertFails(vote(b, "bob", 0, 5, { up: 1, down: 0 }));                                     // ค่าโหวตผิด
  await assertFails(vote(b, "alice", 0, 1, { up: 1, down: 0 }));                                   // โหวตแทนคนอื่น
  await assertSucceeds(vote(b, "bob", 0, 1, { up: 1, down: 0 }));
  await assertFails(vote(b, "bob", 0, 1, { up: 2, down: 0 }));                                     // โหวตซ้ำ
  await assertSucceeds(vote(a, "alice", 0, -1, { up: 1, down: 1 }));
  await assertSucceeds(vote(b, "bob", 1, -1, { up: 0, down: 2 }));                                 // เปลี่ยนใจ
  await assertSucceeds(vote(b, "bob", -1, 0, { up: 0, down: 1 }));                                 // ยกเลิก
  await assertFails(getDoc(doc(a, "posts", "v1", "votes", "bob")));                                // อ่านโหวตคนอื่นไม่ได้
  await assertSucceeds(getDoc(doc(a, "posts", "v1", "votes", "alice")));
  await assertFails(vote(as("carol"), "carol", 0, 1, { up: 1, down: 2 }));                         // ถูกระงับ
});

test("โพสต์: โควตารายวัน · แจ้งเตือนเจ้าของโพสต์เมื่อมีคนตอบ · รายงานเนื้อหา", async () => {
  const a = as("alice"), b = as("bob");
  const post = { authorUid: "alice", authorName: "alice", authorRole: "reporter", text: "ถามหน่อย", commentCount: 0, pinned: false, createdAt: serverTimestamp(), lastCommentAt: serverTimestamp() };
  const limitsRef = doc(a, "users", "alice", "private", "postLimits");
  const mk = (id, count) => { const w = writeBatch(a); w.set(doc(a, "posts", id), post); w.set(limitsRef, { at: serverTimestamp(), count }); return w.commit(); };
  await assertSucceeds(mk("q1", 1));
  await assertFails(mk("q2", 1));                              // วันเดียวกัน ตัวนับต้องเป็น 2
  await assertFails(mk("q2", 5));                              // ข้ามเลข
  for (let n = 2; n <= 10; n++) await assertSucceeds(mk("q" + n, n));
  await assertFails(mk("q11", 11));                            // เกิน 10 โพสต์ต่อวัน

  const comment = { authorUid: "bob", authorName: "bob", authorRole: "reporter", text: "ตอบ", createdAt: serverTimestamp() };
  const notif = (over = {}) => ({ uid: "alice", caseId: null, type: "POST_COMMENT", title: "มีคนตอบโพสต์ของคุณ", body: "bob: ตอบ", link: "/board/q1", createdAt: serverTimestamp(), readAt: null, ...over });
  const reply = (extra) => { const w = writeBatch(b); w.set(doc(b, "posts", "q1", "comments", "c1"), comment); w.update(doc(b, "posts", "q1"), { commentCount: 1, lastCommentAt: serverTimestamp(), lastCommentId: "c1" }); if (extra) w.set(doc(collection(b, "notifications")), extra); return w.commit(); };
  await assertFails(setDoc(doc(collection(b, "notifications")), notif()));                       // ส่งแจ้งเตือนลอยๆ ไม่ได้
  await assertFails(reply(notif({ uid: "carol" })));                                             // ส่งถึงคนที่ไม่ใช่เจ้าของโพสต์ไม่ได้
  await assertFails(reply(notif({ type: "NEW_CASE" })));                                         // ปลอมประเภทไม่ได้
  await assertFails(reply(notif({ link: "/admin" })));                                           // ลิงก์ผิดรูปแบบ
  await assertSucceeds(reply(notif()));
  await assertSucceeds(getDocs(query(collection(a, "notifications"), where("uid", "==", "alice"))));

  const rep = (db, uid, id, over = {}) => setDoc(doc(db, "postReports", id), { reporterUid: uid, postId: "q1", commentId: null, reason: "SPAM", excerpt: "ถามหน่อย", createdAt: serverTimestamp(), ...over });
  await assertFails(rep(b, "bob", "wrong-id"));                                                  // รหัสต้องเป็น uid_เป้าหมาย
  await assertFails(rep(b, "bob", "bob_q1", { reason: "X" }));
  await assertFails(rep(b, "alice", "bob_q1"));                                                  // แอบอ้างผู้รายงาน
  await assertSucceeds(rep(b, "bob", "bob_q1"));
  await assertFails(getDoc(doc(b, "postReports", "bob_q1")));                                    // ผู้ใช้อ่านรายงานไม่ได้
  await assertSucceeds(getDoc(doc(as("admin"), "postReports", "bob_q1")));
  await assertSucceeds(deleteDoc(doc(as("admin"), "postReports", "bob_q1")));
});

test("เปลี่ยนชื่อผู้ใช้: ต้องจองชื่อใหม่/ปล่อยชื่อเก่าพร้อมกัน ห้ามชนชื่อ เว้น 7 วัน", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const u of ["alice", "bob"]) await setDoc(doc(db, "usernames", u), { uid: u });
  });
  const a = as("alice");
  const rename = (db, uid, oldLower, name, over = {}) => {
    const w = writeBatch(db);
    w.delete(doc(db, "usernames", oldLower));
    w.set(doc(db, "usernames", name.toLowerCase()), { uid });
    w.update(doc(db, "users", uid), { username: name, usernameLower: name.toLowerCase(), displayName: name, usernameChangedAt: serverTimestamp(), ...over });
    return w.commit();
  };
  await assertFails(rename(a, "alice", "alice", "bob"));                                  // ชื่อชนคนอื่น
  await assertFails(rename(a, "alice", "alice", "ab"));                                   // สั้นเกิน
  await assertFails(rename(a, "alice", "alice", "Alice2", { role: "admin" }));            // แอบเปลี่ยนบทบาท
  await assertFails(rename(a, "alice", "alice", "Alice2", { displayName: "admin" }));     // ชื่อที่แสดงไม่ตรง
  await assertFails(updateDoc(doc(a, "users", "alice"), { username: "Zed", usernameLower: "zed", usernameChangedAt: serverTimestamp() })); // ไม่จองชื่อ
  await assertSucceeds(rename(a, "alice", "alice", "Alice2"));
  await assertFails(rename(a, "alice", "alice2", "Alice3"));                              // ยังไม่ครบ 7 วัน
  await assertSucceeds(getDoc(doc(as("bob"), "usernames", "alice")));                     // ปล่อยชื่อเก่าแล้ว (ว่าง = อ่านได้แต่ไม่มีเอกสาร)
});

test("BUG-7: ปล่อยชื่อผู้ใช้ทิ้งโดยบัญชียังใช้ชื่อเดิมอยู่ไม่ได้ (กันคนอื่นฉวยชื่อไปสวมรอย)", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "usernames", "alice"), { uid: "alice" }); });
  const a = as("alice");
  await assertFails(deleteDoc(doc(a, "usernames", "alice")));                     // ลบเฉพาะชื่อ แต่ users/alice ยังใช้ชื่อนี้
  const w = writeBatch(a);                                                        // ลบบัญชีทั้งชุด (ทำได้ตามปกติ)
  w.delete(doc(a, "usernames", "alice")); w.delete(doc(a, "users", "alice"));
  await assertSucceeds(w.commit());
});
