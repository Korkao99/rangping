import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocFromServer, getDocs, increment, limit, query, runTransaction, serverTimestamp,
  setDoc, Timestamp, updateDoc, where, writeBatch, orderBy,
} from "firebase/firestore";
import {
  EmailAuthProvider, createUserWithEmailAndPassword, deleteUser, reauthenticateWithCredential, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut,
} from "firebase/auth";
import { auth, db } from "./firebase";
import { ACTIONS, PRIORITY, STATUS, caseCode, highestPriority, isOpen, validateAction } from "./status";
import { USERNAME_RE, DAILY_CASE_LIMIT, DAILY_POST_LIMIT, INFO_DEADLINE_DAYS, RETENTION_DAYS, SESSION_MS } from "./constants";
import { SEED_BUILDINGS, SEED_CATEGORIES, SEED_EMERGENCY, SEED_LOCATIONS, SEED_SETTINGS } from "./seed";
import { t, dateLocale } from "./i18n";
import { sendEmail, emailEnabled } from "./email";

// ---------------------------------------------------------------- ข้อผิดพลาด
export class AppError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
export function errorMessage(e) {
  if (!e) return "";
  if (e instanceof AppError) return e.message;
  const map = {
    "auth/invalid-credential": t("อีเมลหรือรหัสผ่านไม่ถูกต้อง"),
    "auth/wrong-password": t("อีเมลหรือรหัสผ่านไม่ถูกต้อง"),
    "auth/user-not-found": t("อีเมลหรือรหัสผ่านไม่ถูกต้อง"),
    "auth/email-already-in-use": t("อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบหรือกดลืมรหัสผ่าน"),
    "auth/weak-password": t("รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร"),
    "auth/invalid-email": t("รูปแบบอีเมลไม่ถูกต้อง"),
    "auth/too-many-requests": t("ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่"),
    "auth/network-request-failed": t("เชื่อมต่ออินเทอร์เน็ตไม่ได้"),
    "auth/requires-recent-login": t("เพื่อความปลอดภัย กรุณาออกจากระบบแล้วเข้าใหม่ก่อนทำรายการนี้"),
    "permission-denied": t("ทำรายการนี้ไม่ได้ อาจหมดเวลาการเข้าสู่ระบบ ไม่มีสิทธิ์ หรือข้อมูลถูกเปลี่ยนไปแล้ว"),
    "unavailable": t("เชื่อมต่อฐานข้อมูลไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่"),
    "failed-precondition": t("ทำรายการนี้กับสถานะปัจจุบันไม่ได้"),
    "resource-exhausted": t("ใช้งานเกินโควตาของระบบ กรุณาลองใหม่ภายหลัง"),
  };
  return map[e.code] || e.message || t("เกิดข้อผิดพลาด");
}

// ตรวจโทเคนก่อนเขียน: Rules อ่าน email_verified และ auth_time จากโทเคน ไม่ใช่จากหน้าจอ
// - ยืนยันอีเมลจากอีกเครื่อง/อีกแท็บ: โทเคนเก่ายังเป็น false จนกว่าจะขอใหม่
// - คอมพิวเตอร์ sleep ทำให้ตัวจับเวลาออกจากระบบ 9 ชม. ไม่ทำงาน หน้าจอยังดูเหมือนเข้าสู่ระบบอยู่
async function ensureFreshToken() {
  const user = auth.currentUser;
  if (!user) throw new AppError("SESSION_EXPIRED", t("หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่"));
  let t = await user.getIdTokenResult();
  if (Date.parse(t.authTime) + SESSION_MS <= Date.now() + 60_000) {
    window.dispatchEvent(new Event("rp:session-expiring"));
    await signOut(auth);
    throw new AppError("SESSION_EXPIRED", t("หมดเวลาการเข้าสู่ระบบ (9 ชั่วโมง) ข้อมูลที่กรอกถูกบันทึกไว้แล้ว กรุณาเข้าสู่ระบบใหม่"));
  }
  if (t.claims.email_verified !== true) {
    await user.reload();
    if (user.emailVerified) await user.getIdToken(true);
    else throw new AppError("EMAIL_NOT_VERIFIED", t("กรุณายืนยันอีเมลก่อน (กดลิงก์ในอีเมลที่ส่งไป)"));
  }
}

const now = () => serverTimestamp();
const caseRef = (id) => doc(db, "cases", id);
const auditRef = (caseId, rev) => doc(db, "auditLog", `${caseId}_${rev}`);
const newAuditRef = () => doc(collection(db, "auditLog"));
const summaryRef = (id) => doc(db, "caseSummaries", id);

// สรุปสำหรับผู้เยี่ยมชม (caseSummaries): ทุกฟิลด์ต้องตรงกับเอกสารเรื่อง (Rules ตรวจ summaryValid)
// ไม่มีข้อความที่ผู้แจ้งพิมพ์ รูป หรือข้อมูลผู้แจ้ง · ผู้เยี่ยมชมเห็นทุกเรื่องสาธารณะที่ยังไม่ปิด
function summaryOf(c) {
  const count = (c.reporterCount || 0) + (c.voteCount || 0);
  return {
    categoryId: c.categoryId,
    buildingId: c.location?.buildingId ?? null,
    locationPointId: c.location?.locationPointId ?? null,
    floor: c.location?.floor ?? null,
    status: c.status,
    createdAt: c.createdAt,
    count,
    guestVisible: c.publicVisible === true && c.hidden === false && isOpen(c.status),
    updatedAt: now(),
  };
}
function audit(actorUid, action, targetType, targetId, before, after) {
  return { actorUid, action, targetType, targetId, before: before ?? null, after: after ?? null, at: now() };
}
function notif(uid, caseId, type, title, body, link) {
  return { uid, caseId: caseId ?? null, type, title, body, link, createdAt: now(), readAt: null };
}

// ---------------------------------------------------------------- บัญชี
export async function signUpEmail(email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await sendEmailVerification(cred.user, { url: `${location.origin}/` }).catch(() => {});
  return cred.user;
}
export const signInEmail = (email, password) => signInWithEmailAndPassword(auth, email.trim(), password);
export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim(), { url: `${location.origin}/login` });
export const resendVerification = () => sendEmailVerification(auth.currentUser, { url: `${location.origin}/` });
export const logout = () => { try { sessionStorage.removeItem("rp_viewAs"); sessionStorage.removeItem("rp_homeFilter"); } catch { /* ข้าม */ } return signOut(auth); };

export async function usernameAvailable(username) {
  const snap = await getDoc(doc(db, "usernames", username.toLowerCase()));
  return !snap.exists();
}

// เปลี่ยนชื่อผู้ใช้: จองชื่อใหม่ + ปล่อยชื่อเก่า + แก้โปรไฟล์ใน batch เดียว (ชื่อที่แสดงตามชื่อผู้ใช้ ถ้ายังไม่เคยตั้งแยก)
export async function changeUsername(uid, profile, username) {
  const name = username.trim();
  const lower = name.toLowerCase();
  if (!USERNAME_RE.test(name)) throw new AppError("INVALID_INPUT", t("ชื่อผู้ใช้ต้องมี 3-20 ตัวอักษร ใช้ได้เฉพาะตัวอักษร ตัวเลข _ และ ."));
  if (lower === profile.usernameLower) throw new AppError("INVALID_INPUT", t("ชื่อนี้คือชื่อปัจจุบันของคุณ"));
  if (!(await usernameAvailable(name))) throw new AppError("USERNAME_TAKEN", t("ชื่อผู้ใช้นี้มีคนใช้แล้ว"));
  await ensureFreshToken();
  const b = writeBatch(db);
  b.delete(doc(db, "usernames", profile.usernameLower));
  b.set(doc(db, "usernames", lower), { uid });
  b.update(doc(db, "users", uid), {
    username: name, usernameLower: lower,
    displayName: profile.displayName && profile.displayName !== profile.username ? profile.displayName : name,
    usernameChangedAt: now(),
  });
  try { await b.commit(); }
  catch (e) { if (e.code === "permission-denied") throw new AppError("USERNAME_TAKEN", t("เปลี่ยนชื่อไม่สำเร็จ อาจมีคนใช้ชื่อนี้ไปแล้ว หรือเพิ่งเปลี่ยนไม่ถึง 7 วัน")); throw e; }
}

// สร้างโปรไฟล์อัตโนมัติหลังยืนยันอีเมล (ผู้ใช้ไม่ต้องกรอกอะไร ได้เห็นหน้าหลักทันที)
// Username สร้างจากชื่อหน้าอีเมล + เลขสุ่ม 4 หลัก เบอร์มือถือขอตอนแจ้งเรื่องครั้งแรก (ReportPage)
let deletingAccount = false; // กำลังลบบัญชี: ห้ามสร้างโปรไฟล์ใหม่ทับ
export async function autoCreateProfile(user) {
  if (deletingAccount) return;
  // มีโปรไฟล์อยู่แล้วบนเซิร์ฟเวอร์ (เช่น แคชในเครื่องยังไม่ทัน) ไม่ต้องสร้างซ้ำ
  try { if ((await getDocFromServer(doc(db, "users", user.uid))).exists()) return; } catch { /* ออฟไลน์: ลองสร้างตามปกติ */ }
  const base = ((user.email || "").split("@")[0].replace(/[^a-zA-Z0-9_.]/g, "").slice(0, 12)) || "user";
  const stem = base.length >= 3 ? base : `${base}user`.slice(0, 12);
  for (let i = 0; i < 6; i++) {
    const username = `${stem}${Math.floor(1000 + Math.random() * 9000)}`;
    const lower = username.toLowerCase();
    if (!(await usernameAvailable(username))) continue;
    const b = writeBatch(db);
    b.set(doc(db, "usernames", lower), { uid: user.uid });
    b.set(doc(db, "users", user.uid), { username, usernameLower: lower, displayName: username, role: "reporter", status: "active", createdAt: now() });
    try { await b.commit(); return; } catch (e) { if (e.code !== "permission-denied") throw e; /* ชื่อชนกันพอดี ลองสุ่มใหม่ */ }
  }
  throw new AppError("INVALID_INPUT", t("สร้างบัญชีไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
}

// บันทึกเบอร์มือถือ (ครั้งแรกสร้าง private/profile พร้อมอีเมล ครั้งต่อไปแก้เบอร์)
export async function savePhone(user, phone) {
  await setDoc(doc(db, "users", user.uid, "private", "profile"), { email: user.email ?? "", phone, updatedAt: now() }, { merge: true });
}
export const updatePhone = (uid, phone) => setDoc(doc(db, "users", uid, "private", "profile"), { phone, updatedAt: now() }, { merge: true });
export async function setExternalNotify(uid, enabled) {
  await setDoc(doc(db, "users", uid, "prefs", "notifications"), { externalEnabled: enabled });
}

// ลบบัญชี: ยืนยันรหัสผ่านอีกครั้งก่อน (กัน requires-recent-login) แล้วลบข้อมูล แล้วลบบัญชีเข้าสู่ระบบ
export async function deleteMyAccount(user, usernameLower, password) {
  if (user.providerData.some((p) => p.providerId === "password")) {
    if (!password) throw new AppError("INVALID_INPUT", t("กรุณาใส่รหัสผ่านเพื่อยืนยันการลบบัญชี"));
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  }
  deletingAccount = true;
  try {
    const b = writeBatch(db);
    b.delete(doc(db, "users", user.uid, "private", "profile"));
    b.delete(doc(db, "users", user.uid, "prefs", "notifications"));
    if (usernameLower) b.delete(doc(db, "usernames", usernameLower));
    b.delete(doc(db, "users", user.uid));
    await b.commit();
    try { await deleteUser(auth.currentUser); }
    catch (e) { await signOut(auth).catch(() => {}); throw e; } // ข้อมูลถูกลบแล้ว: ออกจากระบบกันค้าง
  } finally { deletingAccount = false; }
}

// ---------------------------------------------------------------- แจ้งเรื่อง
export async function createCase({ uid, form, images, category, settings }) {
  const year = new Date().getUTCFullYear();
  const counterRef = doc(db, "counters", `case-${year}`);
  const limitsRef = doc(db, "users", uid, "private", "limits");
  const dailyLimit = settings?.dailyCaseLimit ?? DAILY_CASE_LIMIT;
  const items = form.items.map((it) => {
    const row = { subcategoryId: it.subcategoryId, fixed: false };
    if (it.otherText?.trim()) row.otherText = it.otherText.trim().slice(0, 200);
    return row;
  });
  const priority = highestPriority(form.items.map((it) => category.subcategories.find((s) => s.id === it.subcategoryId)?.defaultPriority || "normal"));
  const urgent = priority === "urgent";

  await ensureFreshToken();
  const caseId = await runTransaction(db, async (tx) => {
    const counter = await tx.get(counterRef);
    const limits = await tx.get(limitsRef);
    const n = counter.exists() ? counter.data().next : 1;
    const id = `${year}-${n}`;
    const today = new Date().toISOString().slice(0, 10);
    let count = 1;
    if (limits.exists() && limits.data().at?.toDate().toISOString().slice(0, 10) === today) count = limits.data().count + 1;
    if (count > dailyLimit) throw new AppError("RATE_LIMITED", t("วันนี้แจ้งเรื่องครบ {n} เรื่องแล้ว แจ้งเพิ่มได้พรุ่งนี้", { n: dailyLimit }));

    const location = {};
    for (const k of ["buildingId", "locationPointId", "floor", "roomText", "placeNote"]) if (form.location[k]) location[k] = String(form.location[k]).slice(0, 120);
    if (form.location.lat && form.location.lng) { location.lat = form.location.lat; location.lng = form.location.lng; }

    const c = {
      categoryId: category.id, items, itemsTotal: items.length, itemsFixed: 0, location,
      status: "NEW", priority, priorityRank: PRIORITY[priority].rank,
      publicVisible: category.publicVisible !== false, hidden: false,
      revision: 1, reporterCount: 1, voteCount: 0, followerCount: 0, mediaCount: images.length,
      linkedFromCount: 0, ratingSum: 0, ratingCount: 0, createdAt: now(), updatedAt: now(),
    };
    if (form.description?.trim()) c.description = form.description.trim().slice(0, 1000);
    if (images[0]) c.coverThumb = images[0].thumb;

    const ref = caseRef(id);
    tx.set(limitsRef, { at: now(), count });
    if (counter.exists()) tx.update(counterRef, { next: n + 1 }); else tx.set(counterRef, { next: 2 });
    tx.set(ref, c);
    tx.set(doc(ref, "private", "owner"), { reporterUid: uid, reporterUids: [uid], coReporters: [] });
    tx.set(doc(collection(ref, "events")), { action: "create", fromStatus: null, toStatus: "NEW", publicText: "", at: now() });
    tx.set(doc(db, "users", uid, "myCases", id), { relation: "reporter", addedAt: now() });
    tx.set(auditRef(id, 1), audit(uid, "createCase", "case", id, null, { status: "NEW" }));
    tx.set(summaryRef(id), summaryOf(c));
    images.forEach((img) => tx.set(doc(collection(ref, "media")), { kind: "report", data: img.data, thumb: img.thumb, width: img.width, height: img.height, createdAt: now() }));
    if (settings?.adminUid) {
      tx.set(doc(collection(db, "notifications")), notif(settings.adminUid, id, urgent ? "NEW_CASE_URGENT" : "NEW_CASE",
        urgent ? `⚠ เรื่องด่วน ${caseCode(id)}` : `เรื่องใหม่ ${caseCode(id)}`, category.name, `/admin/cases/${id}`));
    }
    return id;
  });

  if (emailEnabled && import.meta.env.VITE_ADMIN_NOTIFY_EMAIL) {
    sendEmail({ to: import.meta.env.VITE_ADMIN_NOTIFY_EMAIL, subject: `${urgent ? "⚠ เรื่องด่วน" : "เรื่องใหม่"} ${caseCode(caseId)}`, message: category.name, link: `/admin/cases/${caseId}` });
  }
  return caseId;
}

// ---------------------------------------------------------------- กระดานพูดคุย (posts + comments)
// ชื่อและบทบาทผู้เขียนต้องตรงกับเอกสาร users ของตัวเอง (Rules ตรวจ) กันการปลอมชื่อ
const authorOf = (uid, profile) => ({ authorUid: uid, authorName: profile.displayName ?? profile.username, authorRole: profile.role });
export const POST_MAX = 2000;
export const COMMENT_MAX = 1000;

export async function createPost(uid, profile, text) {
  await ensureFreshToken();
  const ref = doc(collection(db, "posts"));
  const limitsRef = doc(db, "users", uid, "private", "postLimits");
  await runTransaction(db, async (tx) => {
    const limits = await tx.get(limitsRef);
    const today = new Date().toISOString().slice(0, 10);
    const count = limits.exists() && limits.data().at?.toDate().toISOString().slice(0, 10) === today ? limits.data().count + 1 : 1;
    if (count > DAILY_POST_LIMIT) throw new AppError("RATE_LIMITED", t("วันนี้โพสต์ครบ {n} โพสต์แล้ว โพสต์เพิ่มได้พรุ่งนี้", { n: DAILY_POST_LIMIT }));
    tx.set(limitsRef, { at: now(), count });
    tx.set(ref, { ...authorOf(uid, profile), text: text.trim(), commentCount: 0, pinned: false, createdAt: now(), lastCommentAt: now() });
  });
  return ref.id;
}
export const deletePost = (postId) => deleteDoc(doc(db, "posts", postId));
export const setPinned = (postId, pinned) => updateDoc(doc(db, "posts", postId), { pinned });

export async function addComment(uid, profile, post, text) {
  await ensureFreshToken();
  const postId = post.id;
  const cRef = doc(collection(db, "posts", postId, "comments"));
  const b = writeBatch(db);
  b.set(cRef, { ...authorOf(uid, profile), text: text.trim(), createdAt: now() });
  b.update(doc(db, "posts", postId), { commentCount: increment(1), lastCommentAt: now(), lastCommentId: cRef.id });
  // แจ้งเจ้าของโพสต์ (ไม่แจ้งตัวเอง) — Rules ตรวจว่าเกิดพร้อมความคิดเห็นจริง
  if (post.authorUid && post.authorUid !== uid) {
    b.set(doc(collection(db, "notifications")), notif(post.authorUid, null, "POST_COMMENT", "มีคนตอบโพสต์ของคุณ",
      `${profile.displayName ?? profile.username}: ${text.trim().slice(0, 100)}`, `/board/${postId}`));
  }
  await b.commit();
}

// รายงานโพสต์/ความคิดเห็นที่ไม่เหมาะสม → เข้าคิวผู้ดูแลระบบ (กดซ้ำเรื่องเดิมไม่ได้ เพราะรหัสเอกสารคงที่)
export async function reportContent(uid, { postId, commentId = null, reason, excerpt }, adminUid) {
  await ensureFreshToken();
  const id = `${uid}_${commentId ?? postId}`;
  const b = writeBatch(db);
  b.set(doc(db, "postReports", id), { reporterUid: uid, postId, commentId, reason, excerpt: String(excerpt || "").slice(0, 120), createdAt: now() });
  if (adminUid) b.set(doc(collection(db, "notifications")), notif(adminUid, null, "POST_REPORT", "มีรายงานเนื้อหาไม่เหมาะสม", String(excerpt || "").slice(0, 100), "/admin/reports"));
  try { await b.commit(); }
  catch (e) { if (e.code === "permission-denied") throw new AppError("ALREADY_REPORTED", t("คุณรายงานเรื่องนี้ไปแล้ว หรือไม่สามารถรายงานได้")); throw e; }
}
export const resolveReport = (id) => deleteDoc(doc(db, "postReports", id));
// รีแอคชัน: prev/next เป็น 0 (ไม่โหวต) | 1 | -1 · กดซ้ำค่าเดิม = ยกเลิก (เรียกด้วย next = 0)
export async function setPostVote(uid, postId, prev, next) {
  if (prev === next) return;
  await ensureFreshToken();
  const vRef = doc(db, "posts", postId, "votes", uid);
  const b = writeBatch(db);
  if (next === 0) b.delete(vRef); else b.set(vRef, { value: next });
  b.update(doc(db, "posts", postId), {
    up: increment((next === 1 ? 1 : 0) - (prev === 1 ? 1 : 0)),
    down: increment((next === -1 ? 1 : 0) - (prev === -1 ? 1 : 0)),
    voteBy: uid, voteAt: now(),
  });
  await b.commit();
}

export async function deleteComment(postId, commentId) {
  const b = writeBatch(db);
  b.delete(doc(db, "posts", postId, "comments", commentId));
  b.update(doc(db, "posts", postId), { commentCount: increment(-1), removedCommentId: commentId });
  await b.commit();
}

// ---------------------------------------------------------------- +1 และติดตาม
export async function setVote(uid, caseId, on) {
  const vRef = doc(db, "cases", caseId, "votes", uid);
  await runTransaction(db, async (tx) => {
    const c = (await tx.get(caseRef(caseId))).data();
    const v = await tx.get(vRef);
    if (on === v.exists()) return;
    const voteCount = c.voteCount + (on ? 1 : -1);
    if (on) tx.set(vRef, { at: now() }); else tx.delete(vRef);
    tx.update(caseRef(caseId), { voteCount });
    tx.set(summaryRef(caseId), summaryOf({ ...c, voteCount }));
  });
}
export async function setFollow(uid, caseId, on) {
  const fRef = doc(db, "cases", caseId, "follows", uid);
  await runTransaction(db, async (tx) => {
    const c = (await tx.get(caseRef(caseId))).data();
    const f = await tx.get(fRef);
    if (on === f.exists()) return;
    if (on) tx.set(fRef, { at: now() }); else tx.delete(fRef);
    tx.update(caseRef(caseId), { followerCount: c.followerCount + (on ? 1 : -1) });
  });
}

// ---------------------------------------------------------------- ผู้แจ้งตอบข้อมูลเพิ่ม / ประเมิน
export async function answerInfo(uid, caseId, answer, settings) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(caseRef(caseId));
    const c = snap.data();
    if (c.status !== "NEEDS_INFO") throw new AppError("INVALID_TRANSITION", t("เรื่องนี้ไม่ได้รอข้อมูลแล้ว"));
    const rev = c.revision + 1;
    tx.update(caseRef(caseId), { status: "RECEIVED", revision: rev, infoAnswer: answer.trim().slice(0, 1000), infoAnsweredAt: now(), updatedAt: now() });
    tx.set(doc(collection(caseRef(caseId), "events")), { action: "answerInfo", fromStatus: "NEEDS_INFO", toStatus: "RECEIVED", publicText: "ผู้แจ้งส่งข้อมูลเพิ่มแล้ว", at: now() });
    tx.set(auditRef(caseId, rev), audit(uid, "answerInfo", "case", caseId, { status: "NEEDS_INFO" }, { status: "RECEIVED" }));
    tx.set(summaryRef(caseId), summaryOf({ ...c, status: "RECEIVED" }));
    if (settings?.adminUid) tx.set(doc(collection(db, "notifications")), notif(settings.adminUid, caseId, "INFO_ANSWERED", `ผู้แจ้งตอบข้อมูลเพิ่ม ${caseCode(caseId)}`, answer.slice(0, 80), `/admin/cases/${caseId}`));
  });
}

export async function rateCase(uid, caseId, score, comment) {
  const rRef = doc(db, "cases", caseId, "ratings", uid);
  await runTransaction(db, async (tx) => {
    const c = (await tx.get(caseRef(caseId))).data();
    if (c.status !== "DONE") throw new AppError("NOT_DONE", t("ประเมินได้เฉพาะเรื่องที่เสร็จสิ้น"));
    if ((await tx.get(rRef)).exists()) throw new AppError("ALREADY_RATED", t("คุณประเมินเรื่องนี้แล้ว"));
    tx.set(rRef, { score, comment: (comment || "").slice(0, 500), at: now() });
    tx.update(caseRef(caseId), { ratingSum: c.ratingSum + score, ratingCount: c.ratingCount + 1 });
  });
}

// ---------------------------------------------------------------- แจ้งเตือนในระบบ
export const markRead = (id) => updateDoc(doc(db, "notifications", id), { readAt: now() });
export async function markAllRead(list) {
  const b = writeBatch(db);
  list.filter((n) => !n.readAt).slice(0, 400).forEach((n) => b.update(doc(db, "notifications", n.id), { readAt: now() }));
  await b.commit();
}

// ---------------------------------------------------------------- ผู้ดูแลระบบ: ผู้รับแจ้งเตือน
async function recipientsOf(caseId) {
  const owner = (await getDoc(doc(db, "cases", caseId, "private", "owner"))).data() || { reporterUids: [] };
  const follows = await getDocs(collection(db, "cases", caseId, "follows"));
  const reporters = owner.reporterUids || [];
  const followers = follows.docs.map((d) => d.id).filter((u) => !reporters.includes(u));
  return { reporters, followers };
}
async function emailRecipients(uids, subject, message, link) {
  if (!emailEnabled) return;
  for (const uid of uids.slice(0, 30)) {
    try {
      const prefs = (await getDoc(doc(db, "users", uid, "prefs", "notifications"))).data();
      if (prefs && prefs.externalEnabled === false) continue;
      const profile = (await getDoc(doc(db, "users", uid, "private", "profile"))).data();
      if (profile?.email) await sendEmail({ to: profile.email, subject, message, link });
    } catch { /* แจ้งเตือนในระบบยังอยู่ */ }
  }
}

const statusMessage = (id, status, extra) => ({
  title: `เรื่อง ${caseCode(id)}: ${STATUS[status].label}`,
  body: extra || "",
});

// ---------------------------------------------------------------- ผู้ดูแลระบบ: เปลี่ยนสถานะ
export async function adminTransition({ adminUid, caseId, action, expectedRevision, input = {}, settings }) {
  const { reporters, followers } = await recipientsOf(caseId);
  let result;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(caseRef(caseId));
    if (!snap.exists()) throw new AppError("CASE_NOT_FOUND", t("ไม่พบเรื่องนี้"));
    const c = snap.data();
    if (c.revision !== expectedRevision) throw new AppError("REVISION_CONFLICT", t("เรื่องนี้ถูกแก้ไปแล้ว กำลังโหลดข้อมูลล่าสุด"));
    let to, upd = {}, events = [], afterImages = [];
    if (action === "expireInfo") {
      if (c.status !== "NEEDS_INFO" || !(c.infoDeadline?.toMillis() < Date.now())) throw new AppError("INVALID_TRANSITION", t("ยังไม่ครบกำหนด"));
      to = "DONE";
      upd = { doneNote: "ปิดอัตโนมัติ: ไม่ได้รับข้อมูลเพิ่มภายในกำหนด", closedAt: now() };
      events = [["expireInfo", "NEEDS_INFO", "DONE", upd.doneNote]];
    } else {
      const err = validateAction(action, c.status, input, c.items);
      if (err) throw new AppError("INVALID_INPUT", err);
      to = ACTIONS[action].to;
      if (to === "DONE") {
        afterImages = (input.afterImages || []).slice(0, 3);
        upd = { doneNote: input.doneNote.trim().slice(0, 1000), closedAt: now() };
        if (input.unfixedNote?.trim()) upd.unfixedNote = input.unfixedNote.trim().slice(0, 1000);
      }
      if (to === "REJECTED") {
        upd = { rejectReason: input.rejectReason, closedAt: now() };
        if (input.rejectNote?.trim()) upd.rejectNote = input.rejectNote.trim().slice(0, 1000);
      }
      if (to === "NEEDS_INFO") {
        const days = settings?.infoDeadlineDays ?? INFO_DEADLINE_DAYS;
        upd = { infoNote: input.infoNote.trim().slice(0, 1000), infoDeadline: Timestamp.fromMillis(Date.now() + days * 86_400_000) };
      }
      const publicText = upd.doneNote || upd.rejectNote || upd.infoNote || "";
      events = action === "quickDone"
        ? [["accept", "NEW", "RECEIVED", ""], ["complete", "RECEIVED", "DONE", publicText]]
        : [[action, c.status, to, publicText]];
    }
    const rev = c.revision + 1;
    tx.update(caseRef(caseId), { ...upd, status: to, revision: rev, updatedAt: now() });
    afterImages.forEach((img) => tx.set(doc(collection(caseRef(caseId), "media")), { kind: "after", data: img.data, thumb: img.thumb, width: img.width, height: img.height, createdAt: now() }));
    events.forEach(([a, f, t, text]) => tx.set(doc(collection(caseRef(caseId), "events")), { action: a, fromStatus: f, toStatus: t, publicText: text, at: now() }));
    tx.set(auditRef(caseId, rev), audit(adminUid, action, "case", caseId, { status: c.status }, { status: to }));
    tx.set(summaryRef(caseId), summaryOf({ ...c, status: to }));
    const { title, body } = statusMessage(caseId, to, upd.doneNote || (upd.rejectReason ? "" : upd.infoNote));
    const type = to === "NEEDS_INFO" ? "INFO_REQUESTED" : "STATUS_CHANGED";
    [...reporters, ...followers].forEach((u) => tx.set(doc(collection(db, "notifications")), notif(u, caseId, type, title, body, `/cases/${caseId}`)));
    result = { to, title, body };
  });
  emailRecipients(reporters, result.title, result.body, `/cases/${caseId}`);
  return result;
}

// ---------------------------------------------------------------- ผู้ดูแลระบบ: แก้เรื่องโดยไม่เปลี่ยนสถานะ
export async function adminUpdate({ adminUid, caseId, expectedRevision, op, payload = {}, settings }) {
  const { reporters } = op === "setItemFixed" ? await recipientsOf(caseId) : { reporters: [] };
  await runTransaction(db, async (tx) => {
    const c = (await tx.get(caseRef(caseId))).data();
    if (c.revision !== expectedRevision) throw new AppError("REVISION_CONFLICT", t("เรื่องนี้ถูกแก้ไปแล้ว กำลังโหลดข้อมูลล่าสุด"));
    let upd = {};
    if (op === "setItemFixed") {
      const items = c.items.map((it, i) => (i === payload.index ? { ...it, fixed: payload.fixed } : it));
      upd = { items, itemsFixed: items.filter((i) => i.fixed).length };
      if (payload.fixed) reporters.forEach((u) => tx.set(doc(collection(db, "notifications")), notif(u, caseId, "ITEM_FIXED", `เรื่อง ${caseCode(caseId)}: แก้แล้ว ${upd.itemsFixed} จาก ${c.itemsTotal} รายการ`, "", `/cases/${caseId}`)));
    } else if (op === "setPriority") {
      upd = { priority: payload.priority, priorityRank: PRIORITY[payload.priority].rank };
    } else if (op === "changeCategory") {
      const items = payload.items.map((it) => ({ subcategoryId: it.subcategoryId, fixed: false, ...(it.otherText ? { otherText: it.otherText } : {}) }));
      upd = { categoryId: payload.category.id, publicVisible: payload.category.publicVisible !== false, items, itemsTotal: items.length, itemsFixed: 0 };
    } else if (op === "hide") {
      if (!payload.reason?.trim()) throw new AppError("REASON_REQUIRED", t("กรุณาระบุเหตุผล"));
      upd = { hidden: true, hiddenReason: payload.reason.trim().slice(0, 300) };
    } else if (op === "unhide") {
      upd = { hidden: false, hiddenReason: deleteField() };
    } else throw new AppError("INVALID_INPUT", t("ไม่รู้จักคำสั่ง"));
    const rev = c.revision + 1;
    tx.update(caseRef(caseId), { ...upd, revision: rev, updatedAt: now() });
    tx.set(auditRef(caseId, rev), audit(adminUid, op, "case", caseId, null, { ...payload, category: undefined, items: undefined }));
    const after = { ...c, ...upd, hidden: op === "hide" ? true : op === "unhide" ? false : c.hidden };
    tx.set(summaryRef(caseId), summaryOf(after));
  });
}

export async function addNote(adminUid, caseId, text) {
  const b = writeBatch(db);
  b.set(doc(collection(db, "cases", caseId, "notes")), { text: text.trim().slice(0, 1000), at: now() });
  b.set(newAuditRef(), audit(adminUid, "addNote", "case", caseId));
  await b.commit();
}

// ---------------------------------------------------------------- ผู้ดูแลระบบ: ผูกเคส
export async function linkCase({ adminUid, sourceId, targetId, expectedRevision, settings }) {
  if (sourceId === targetId) throw new AppError("LINK_SELF", t("ผูกเรื่องเข้ากับตัวเองไม่ได้"));
  const [sVotes, sFollows, tVotes, tFollows, sOwnerSnap, tOwnerSnap] = await Promise.all([
    getDocs(collection(db, "cases", sourceId, "votes")), getDocs(collection(db, "cases", sourceId, "follows")),
    getDocs(collection(db, "cases", targetId, "votes")), getDocs(collection(db, "cases", targetId, "follows")),
    getDoc(doc(db, "cases", sourceId, "private", "owner")), getDoc(doc(db, "cases", targetId, "private", "owner")),
  ]);
  if (sVotes.size + sFollows.size > 200) throw new AppError("LINK_TOO_LARGE", t("เรื่องนี้มีผู้ติดตามมากเกินกว่าจะผูกในครั้งเดียว"));
  const sOwner = sOwnerSnap.data(), tOwner = tOwnerSnap.data();
  if (!sOwner || !tOwner) throw new AppError("CASE_NOT_FOUND", t("ไม่พบเรื่อง"));
  const tVoteSet = new Set(tVotes.docs.map((d) => d.id));
  const tFollowSet = new Set(tFollows.docs.map((d) => d.id));
  const newReporters = sOwner.reporterUids.filter((u) => !tOwner.reporterUids.includes(u));

  await runTransaction(db, async (tx) => {
    const s = (await tx.get(caseRef(sourceId))).data();
    const t = (await tx.get(caseRef(targetId))).data();
    if (!s || !t) throw new AppError("CASE_NOT_FOUND", t("ไม่พบเรื่อง"));
    if (s.revision !== expectedRevision) throw new AppError("REVISION_CONFLICT", t("เรื่องนี้ถูกแก้ไปแล้ว กำลังโหลดข้อมูลล่าสุด"));
    if (!["NEW", "RECEIVED"].includes(s.status)) throw new AppError("INVALID_TRANSITION", t("ผูกได้เฉพาะเรื่องที่ยังไม่เริ่มดำเนินการ"));
    if (!isOpen(t.status)) throw new AppError("LINK_INVALID_TARGET", t("เรื่องหลักต้องยังไม่ปิด"));
    let addVotes = 0, addFollows = 0;
    sVotes.docs.forEach((d) => {
      tx.delete(d.ref);
      if (!tVoteSet.has(d.id) && !tOwner.reporterUids.includes(d.id)) { tx.set(doc(db, "cases", targetId, "votes", d.id), { at: now() }); addVotes++; }
    });
    sFollows.docs.forEach((d) => {
      tx.delete(d.ref);
      if (!tFollowSet.has(d.id)) { tx.set(doc(db, "cases", targetId, "follows", d.id), { at: now() }); addFollows++; }
    });
    const existingSubs = new Set(t.items.map((i) => i.subcategoryId));
    const items = [...t.items, ...s.items.filter((i) => !existingSubs.has(i.subcategoryId) && s.categoryId === t.categoryId).map((i) => ({ ...i, fixed: false }))].slice(0, 10);
    const sRev = s.revision + 1, tRev = t.revision + 1;
    const tUpd = {
      revision: tRev, updatedAt: now(), reporterCount: t.reporterCount + newReporters.length,
      voteCount: t.voteCount + addVotes, followerCount: t.followerCount + addFollows,
      linkedFromCount: (t.linkedFromCount || 0) + 1, items, itemsTotal: items.length, itemsFixed: items.filter((i) => i.fixed).length,
    };
    tx.update(caseRef(sourceId), { status: "LINKED", linkedToCaseId: targetId, revision: sRev, closedAt: now(), updatedAt: now(), voteCount: 0, followerCount: 0 });
    tx.update(caseRef(targetId), tUpd);
    tx.update(doc(db, "cases", targetId, "private", "owner"), {
      reporterUids: [...tOwner.reporterUids, ...newReporters],
      coReporters: [...(tOwner.coReporters || []), ...newReporters.map((uid) => ({ uid, sourceCaseId: sourceId, joinedAt: Timestamp.now() }))],
    });
    newReporters.forEach((uid) => tx.set(doc(db, "users", uid, "myCases", targetId), { relation: "coReporter", addedAt: now() }));
    tx.set(doc(collection(caseRef(sourceId), "events")), { action: "link", fromStatus: s.status, toStatus: "LINKED", publicText: `รวมกับเรื่อง ${caseCode(targetId)}`, at: now() });
    tx.set(doc(collection(caseRef(targetId), "events")), { action: "linkedFrom", fromStatus: t.status, toStatus: t.status, publicText: `มีผู้แจ้งเรื่องเดียวกันเพิ่ม (${caseCode(sourceId)})`, at: now() });
    tx.set(auditRef(sourceId, sRev), audit(adminUid, "link", "case", sourceId, { status: s.status }, { status: "LINKED", targetId, movedVotes: addVotes, movedFollows: addFollows }));
    tx.set(auditRef(targetId, tRev), audit(adminUid, "linkedFrom", "case", targetId, null, { sourceId, newReporters: newReporters.length }));
    tx.set(summaryRef(sourceId), summaryOf({ ...s, status: "LINKED", voteCount: 0 }));
    tx.set(summaryRef(targetId), summaryOf({ ...t, ...tUpd }));
    sOwner.reporterUids.forEach((u) => tx.set(doc(collection(db, "notifications")), notif(u, sourceId, "CASE_LINKED", `เรื่อง ${caseCode(sourceId)} ถูกรวมกับ ${caseCode(targetId)}`, "ติดตามความคืบหน้าได้ที่เรื่องหลัก", `/cases/${targetId}`)));
  });
}

// ---------------------------------------------------------------- ผู้ดูแลระบบ: ผู้ใช้
export async function adminSetUserStatus(adminUid, uid, status, reason) {
  const b = writeBatch(db);
  b.update(doc(db, "users", uid), { status });
  b.set(newAuditRef(), audit(adminUid, status === "suspended" ? "suspendUser" : "unsuspendUser", "user", uid, null, { reason: reason || "" }));
  await b.commit();
}
export async function adminTransfer(adminUid, toUid) {
  const b = writeBatch(db);
  b.set(doc(db, "settings", "public"), { adminUid: toUid }, { merge: true });
  b.update(doc(db, "users", toUid), { role: "admin" });
  b.update(doc(db, "users", adminUid), { role: "reporter" });
  b.set(newAuditRef(), audit(adminUid, "transferAdmin", "user", toUid, { adminUid }, { adminUid: toUid }));
  b.set(doc(collection(db, "notifications")), notif(toUid, null, "ADMIN_TRANSFERRED", "คุณได้รับสิทธิ์ผู้ดูแลระบบ", "เข้าสู่ระบบใหม่หากยังไม่เห็นเมนูผู้ดูแลระบบ", "/admin"));
  await b.commit();
}
export async function ensureAdminUid(adminUid, settings) {
  if (settings?.adminUid === adminUid) return;
  await setDoc(doc(db, "settings", "public"), { adminUid }, { merge: true });
}

// ---------------------------------------------------------------- ผู้ดูแลระบบ: ข้อมูลอ้างอิงและตั้งค่า
export async function adminUpsert(adminUid, collectionName, id, data) {
  const b = writeBatch(db);
  const ref = id ? doc(db, collectionName, id) : doc(collection(db, collectionName));
  b.set(ref, data, { merge: collectionName === "settings" });
  b.set(newAuditRef(), audit(adminUid, "upsert", collectionName, ref.id, null, { keys: Object.keys(data) }));
  await b.commit();
  return ref.id;
}
export async function importSeed(adminUid) {
  const b = writeBatch(db);
  SEED_CATEGORIES.forEach((c) => b.set(doc(db, "categories", c.id), c));
  SEED_BUILDINGS.forEach((x) => b.set(doc(db, "buildings", x.id), x));
  SEED_LOCATIONS.forEach((x) => b.set(doc(db, "locationPoints", x.id), x));
  SEED_EMERGENCY.forEach((x) => b.set(doc(db, "emergencyContacts", x.id), x));
  b.set(doc(db, "settings", "public"), { ...SEED_SETTINGS, adminUid }, { merge: true });
  b.set(newAuditRef(), audit(adminUid, "importSeed", "settings", "all"));
  await b.commit();
}

// ---------------------------------------------------------------- ผู้ดูแลระบบ: งานระบบ (Spark ไม่มีงานตามเวลา จึงรันจากหน้าผู้ดูแลระบบ)
export async function expireOverdueInfo(adminUid, settings) {
  const snap = await getDocs(query(collection(db, "cases"), where("status", "==", "NEEDS_INFO"), limit(50)));
  let done = 0;
  for (const d of snap.docs) {
    if (d.data().infoDeadline?.toMillis() < Date.now()) {
      try { await adminTransition({ adminUid, caseId: d.id, action: "expireInfo", expectedRevision: d.data().revision, settings }); done++; } catch { /* ข้ามเรื่องที่เปลี่ยนไปแล้ว */ }
    }
  }
  return done;
}

export async function purgeExpired(adminUid, settings) {
  const days = settings?.retentionDays ?? RETENTION_DAYS;
  const cutoff = Timestamp.fromMillis(Date.now() - days * 86_400_000);
  const snap = await getDocs(query(collection(db, "cases"), where("closedAt", "<", cutoff), orderBy("closedAt"), limit(40)));
  let purged = 0;
  for (const d of snap.docs) {
    const c = d.data();
    if (c.purgedAt) continue;
    const id = d.id;
    const subs = await Promise.all(["media", "notes", "votes", "follows", "ratings"].map((s) => getDocs(collection(db, "cases", id, s))));
    const owner = (await getDoc(doc(db, "cases", id, "private", "owner"))).data() || { reporterUids: [] };
    const b = writeBatch(db);
    subs.forEach((s) => s.docs.forEach((x) => b.delete(x.ref)));
    owner.reporterUids.forEach((u) => b.delete(doc(db, "users", u, "myCases", id)));
    b.update(doc(db, "cases", id, "private", "owner"), { reporterUid: "purged", reporterUids: [], coReporters: [] });
    const rev = c.revision + 1;
    const location = { ...(c.location || {}) }; delete location.placeNote; delete location.lat; delete location.lng; delete location.roomText;
    b.update(caseRef(id), {
      revision: rev, updatedAt: now(), purgedAt: now(), publicVisible: false, mediaCount: 0,
      items: c.items.map(({ subcategoryId, fixed }) => ({ subcategoryId, fixed })), location,
      description: deleteField(), coverThumb: deleteField(), doneNote: c.doneNote ? "-" : deleteField(),
      unfixedNote: deleteField(), rejectNote: deleteField(), infoNote: deleteField(), infoAnswer: deleteField(),
    });
    b.set(auditRef(id, rev), { ...audit(adminUid, "purge", "case", id), actorUid: adminUid });
    b.delete(summaryRef(id));
    await b.commit();
    purged++;
  }
  const oldAudit = await getDocs(query(collection(db, "auditLog"), where("at", "<", Timestamp.fromMillis(Date.now() - 121 * 86_400_000)), limit(300)));
  if (!oldAudit.empty) { const b = writeBatch(db); oldAudit.docs.forEach((x) => b.delete(x.ref)); await b.commit(); }
  return purged;
}

// สร้างสรุปสำหรับผู้เยี่ยมชมใหม่จากเรื่องที่มีอยู่ (ใช้ครั้งเดียวหลังเปลี่ยนโครงสรุป · Rules จำกัดจำนวนเอกสารต่อ batch จึงเขียนทีละ 8)
export const SUMMARY_VERSION = 2;
export async function rebuildSummaries(adminUid) {
  const snap = await getDocs(query(collection(db, "cases"), orderBy("createdAt", "desc"), limit(500)));
  const docs = snap.docs.filter((d) => !d.data().purgedAt);
  for (let i = 0; i < docs.length; i += 8) {
    const b = writeBatch(db);
    docs.slice(i, i + 8).forEach((d) => b.set(summaryRef(d.id), summaryOf(d.data())));
    await b.commit();
  }
  const b = writeBatch(db);
  b.set(doc(db, "settings", "public"), { summaryVersion: SUMMARY_VERSION }, { merge: true });
  b.set(newAuditRef(), audit(adminUid, "rebuildSummaries", "settings", "caseSummaries", null, { count: docs.length }));
  await b.commit();
  return docs.length;
}

// ---------------------------------------------------------------- ส่งออก CSV (ไม่มีข้อมูลส่วนตัว)
export function toCsv(rows, lookups) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["เลขเรื่อง", "หมวด", "รายการ", "อาคาร/จุด", "ชั้น", "สถานะ", "ความเร่งด่วน", "แจ้งเมื่อ", "ปิดเมื่อ", "+1", "คะแนนเฉลี่ย"].map((h) => t(h));
  const lines = rows.map((c) => [
    caseCode(c.id), lookups.cat[c.categoryId]?.name, (c.items || []).map((i) => lookups.sub(c.categoryId, i.subcategoryId)?.name).join(" / "),
    c.location?.buildingId ? lookups.bld[c.location.buildingId]?.code : lookups.loc[c.location?.locationPointId]?.name,
    c.location?.floor, t(STATUS[c.status]?.label), t(PRIORITY[c.priority]?.label),
    c.createdAt?.toDate?.().toLocaleString(dateLocale()), c.closedAt?.toDate?.().toLocaleString(dateLocale()),
    c.voteCount, c.ratingCount ? (c.ratingSum / c.ratingCount).toFixed(2) : "",
  ].map(esc).join(","));
  return "\uFEFF" + [head.map(esc).join(","), ...lines].join("\n");
}
