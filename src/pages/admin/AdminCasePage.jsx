import { t } from "../../lib/i18n";
import React, { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { collection, doc, getDoc, orderBy, query } from "firebase/firestore";
import { Camera, Copy, Phone, Mail, EyeOff, Eye, Link2, StickyNote, X } from "lucide-react";
import { prepareImage } from "../../lib/image";
import { db } from "../../lib/firebase";
import { useSession } from "../../lib/session";
import { useLiveDoc, useLiveQuery, useLookups, useSettings } from "../../lib/data";
import { addNote, adminTransition, adminUpdate, errorMessage, linkCase } from "../../lib/api";
import { ACTIONS, DONE_TEMPLATES, PRIORITY, REJECT_REASONS, actionsFor, caseCode, isOpen } from "../../lib/status";
import { Empty, Field, Sheet, Spinner, fmtDate, useToast } from "../../components/ui";
import { CaseView } from "../CaseDetailPage";

export default function AdminCasePage() {
  const { id } = useParams();
  const s = useSession();
  const lookups = useLookups();
  const c = useLiveDoc(["cases", id], [id]);
  if (c.loading) return <Spinner />;
  if (!c.data) return <Empty title={t("ไม่พบเรื่องนี้")}><Link to="/admin" className="btn">{t("กลับคิว")}</Link></Empty>;
  return <CaseView c={c.data} s={s} lookups={lookups} adminPanel={<AdminPanel c={c.data} lookups={lookups} />} />;
}

function AdminPanel({ c, lookups }) {
  const s = useSession();
  const settings = useSettings();
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const uid = s.user.uid;
  const extraTemplates = settings.doneTemplates?.length ? settings.doneTemplates : DONE_TEMPLATES;

  const revRef = useRef(c.revision);
  revRef.current = c.revision;
  const run = async (fn, ok) => {
    setBusy(true);
    const startRev = revRef.current;
    try {
      await fn(); if (ok) toast(ok); setDialog(null);
      // รอให้ข้อมูลเรื่องฉบับใหม่ (revision ใหม่) มาถึงก่อนปลดปุ่ม กันกดต่อติดกันแล้วใช้ revision เก่า
      for (let i = 0; i < 30 && revRef.current === startRev; i++) await new Promise((r) => setTimeout(r, 100));
    }
    catch (e) { toast(errorMessage(e), { error: true }); }
    finally { setBusy(false); }
  };
  const transition = (action, input = {}) => run(() => adminTransition({ adminUid: uid, caseId: c.id, action, expectedRevision: c.revision, input, settings }), t("{action}แล้ว", { action: t(ACTIONS[action].label) }));
  const update = (op, payload, ok) => run(() => adminUpdate({ adminUid: uid, caseId: c.id, expectedRevision: c.revision, op, payload, settings }), ok);

  const acts = actionsFor(c.status);
  return (
    <aside className="stack" aria-label={t("จัดการเรื่อง")}>
      <div className="panel stack">
        <h3>{t("จัดการเรื่อง")}</h3>
        {acts.length === 0 && <p className="muted small">{t("เรื่องนี้ปิดแล้ว")}</p>}
        <div className="admin-actions">
          {acts.includes("accept") && <button className="btn primary" disabled={busy} onClick={() => transition("accept")}>{t("รับเรื่อง")}</button>}
          {acts.includes("start") && <button className="btn primary" disabled={busy} onClick={() => transition("start")}>{t("เริ่มดำเนินการ")}</button>}
          {(acts.includes("complete") || acts.includes("quickDone")) && <button className="btn signal" disabled={busy} onClick={() => setDialog({ type: "done", action: acts.includes("quickDone") ? "quickDone" : "complete" })}>{acts.includes("quickDone") ? t("รับและเสร็จทันที") : t("เสร็จสิ้น")}</button>}
          {acts.includes("requestInfo") && <button className="btn" disabled={busy} onClick={() => setDialog({ type: "info" })}>{t("ขอข้อมูลเพิ่มจากผู้แจ้ง")}</button>}
          {["NEW", "RECEIVED"].includes(c.status) && <button className="btn" disabled={busy} onClick={() => setDialog({ type: "link" })}><Link2 size={18} /> {t("ผูกกับเรื่องที่ซ้ำ")}</button>}
          {acts.includes("reject") && <button className="btn danger" disabled={busy} onClick={() => setDialog({ type: "reject" })}>{t("ปฏิเสธ")}</button>}
        </div>
      </div>

      {isOpen(c.status) && c.itemsTotal > 1 && (
        <div className="panel stack">
          <h3>{t("ติ๊กรายการที่แก้แล้ว")}</h3>
          {c.items.map((it, i) => (
            <label key={i} className={`check ${it.fixed ? "on" : ""}`}>
              <input type="checkbox" checked={Boolean(it.fixed)} disabled={busy || !["RECEIVED", "IN_PROGRESS"].includes(c.status)} onChange={(e) => update("setItemFixed", { index: i, fixed: e.target.checked }, e.target.checked ? t("แจ้งผู้แจ้งแล้ว") : null)} />
              <span>{t(lookups.sub(c.categoryId, it.subcategoryId)?.name)}{it.otherText ? `: ${it.otherText}` : ""}</span>
            </label>
          ))}
          {c.status === "NEW" && <p className="small muted">{t("รับเรื่องก่อนจึงติ๊กได้")}</p>}
        </div>
      )}

      <ReporterBox caseId={c.id} c={c} lookups={lookups} toast={toast} />

      <div className="panel stack">
        <h3>{t("ตั้งค่าเรื่อง")}</h3>
        <Field label={t("ความเร่งด่วน")}>
          <select className="select" value={c.priority} disabled={busy || !isOpen(c.status)} onChange={(e) => update("setPriority", { priority: e.target.value }, t("เปลี่ยนความเร่งด่วนแล้ว"))}>
            {Object.entries(PRIORITY).map(([k, p]) => <option key={k} value={k}>{t(p.label)}</option>)}
          </select>
        </Field>
        {isOpen(c.status) && <button className="btn" disabled={busy} onClick={() => setDialog({ type: "category" })}>{t("เปลี่ยนหมวด")}</button>}
        {c.hidden
          ? <button className="btn" disabled={busy} onClick={() => update("unhide", {}, t("แสดงเรื่องแล้ว"))}><Eye size={18} /> {t("เลิกซ่อน")}</button>
          : <button className="btn" disabled={busy} onClick={() => setDialog({ type: "hide" })}><EyeOff size={18} /> {t("ซ่อนจากรายการสาธารณะ")}</button>}
        {c.hidden && <p className="small muted" style={{ margin: 0 }}>{t("เหตุผลที่ซ่อน:")} {c.hiddenReason}</p>}
      </div>

      <Notes caseId={c.id} uid={uid} toast={toast} />

      {dialog?.type === "done" && <DoneDialog c={c} templates={extraTemplates} lookups={lookups} busy={busy} onClose={() => setDialog(null)} onSubmit={(input) => transition(dialog.action, input)} />}
      {dialog?.type === "info" && <TextDialog title={t("ขอข้อมูลเพิ่มจากผู้แจ้ง")} label={t("ต้องการข้อมูลอะไร")} hint={t("ผู้แจ้งมีเวลา {n} วัน", { n: settings.infoDeadlineDays })} busy={busy} onClose={() => setDialog(null)} onSubmit={(x) => transition("requestInfo", { infoNote: x })} />}
      {dialog?.type === "reject" && <RejectDialog busy={busy} onClose={() => setDialog(null)} onSubmit={(input) => transition("reject", input)} />}
      {dialog?.type === "hide" && <TextDialog title={t("ซ่อนเรื่องนี้")} label={t("เหตุผล")} busy={busy} onClose={() => setDialog(null)} onSubmit={(x) => update("hide", { reason: x }, t("ซ่อนแล้ว"))} />}
      {dialog?.type === "link" && <LinkDialog busy={busy} onClose={() => setDialog(null)} onSubmit={(target) => run(() => linkCase({ adminUid: uid, sourceId: c.id, targetId: target, expectedRevision: c.revision, settings }), t("ผูกเรื่องแล้ว"))} />}
      {dialog?.type === "category" && <CategoryDialog c={c} lookups={lookups} busy={busy} onClose={() => setDialog(null)} onSubmit={(category, items) => update("changeCategory", { category, items }, t("เปลี่ยนหมวดแล้ว"))} />}
    </aside>
  );
}

function ReporterBox({ caseId, c, lookups, toast }) {
  const owner = useLiveDoc(["cases", caseId, "private", "owner"], [caseId]);
  const [people, setPeople] = useState([]);
  useEffect(() => {
    const uids = owner.data?.reporterUids || [];
    Promise.all(uids.map(async (u) => {
      const [user, prof] = await Promise.all([getDoc(doc(db, "users", u)), getDoc(doc(db, "users", u, "private", "profile"))]);
      return { uid: u, username: user.data()?.username || t("(ลบบัญชีแล้ว)"), phone: prof.data()?.phone, email: prof.data()?.email, co: u !== owner.data.reporterUid };
    })).then(setPeople).catch(() => setPeople([]));
  }, [owner.data]);
  const copy = async () => {
    const text = [t("เรื่อง {code} ({cat})", { code: caseCode(caseId), cat: t(lookups.cat[c.categoryId]?.name) }),
      t("รายการ: {items}", { items: c.items.map((i) => t(lookups.sub(c.categoryId, i.subcategoryId)?.name) + (i.otherText ? ` (${i.otherText})` : "")).join(", ") }),
      t("สถานที่: {place}", { place: lookups.placeText(c.location) + (c.location?.placeNote ? ` — ${c.location.placeNote}` : "") }),
      c.description ? t("รายละเอียด: {text}", { text: c.description }) : "", t("ลิงก์: {url}", { url: `${location.origin}/cases/${caseId}` })].filter(Boolean).join("\n");
    try { await navigator.clipboard.writeText(text); toast(t("คัดลอกรายละเอียดแล้ว ส่งต่อให้ผู้แก้ไขได้เลย")); } catch { toast(t("คัดลอกไม่สำเร็จ"), { error: true }); }
  };
  return (
    <div className="panel stack">
      <h3>{t("ผู้แจ้ง")}</h3>
      {people.length === 0 && <p className="small muted">{c.purgedAt ? t("ข้อมูลถูกลบตามรอบแล้ว") : t("กำลังโหลด…")}</p>}
      {people.map((p) => (
        <div key={p.uid} className="stack" style={{ gap: 4 }}>
          <b>{p.username}{p.co && <span className="badge muted plain" style={{ marginLeft: 6 }}>{t("ผู้แจ้งร่วม")}</span>}</b>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {p.phone && <a className="btn small" href={`tel:${p.phone}`}><Phone size={16} /> {p.phone}</a>}
          </div>
          {p.email && (
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              <button type="button" className="btn small" style={{ overflowWrap: "anywhere", textAlign: "left" }} title={t("กดเพื่อคัดลอกอีเมล")}
                onClick={async () => { try { await navigator.clipboard.writeText(p.email); toast(t("คัดลอกอีเมลแล้ว")); } catch { toast(t("คัดลอกไม่สำเร็จ"), { error: true }); } }}>
                <Mail size={16} /> {p.email}
              </button>
              <a className="small" href={`mailto:${p.email}`}>{t("เปิดแอปอีเมล")}</a>
            </div>
          )}
          {!p.phone && !p.email && <span className="small muted">{t("ไม่มีข้อมูลติดต่อ")}</span>}
        </div>
      ))}
      <button className="btn" onClick={copy}><Copy size={18} /> {t("คัดลอกรายละเอียดเรื่อง")}</button>
      <p className="small muted" style={{ margin: 0 }}>{t("แจ้ง {date} · +1 {votes} · ติดตาม {followers}", { date: fmtDate(c.createdAt), votes: c.voteCount, followers: c.followerCount })}</p>
    </div>
  );
}

function Notes({ caseId, uid, toast }) {
  const notes = useLiveQuery(() => query(collection(db, "cases", caseId, "notes"), orderBy("at", "asc")), [caseId]);
  const [text, setText] = useState("");
  return (
    <div className="panel stack">
      <h3><StickyNote size={18} style={{ verticalAlign: -3 }} /> {t("บันทึกภายใน")}</h3>
      <p className="small muted" style={{ margin: 0 }}>{t("ผู้แจ้งไม่เห็นส่วนนี้")}</p>
      {notes.docs.map((n) => <div key={n.id} className="small"><span className="muted">{fmtDate(n.at)}</span><div style={{ whiteSpace: "pre-wrap" }}>{n.text}</div></div>)}
      <textarea className="textarea" style={{ minHeight: 70 }} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} aria-label={t("บันทึกภายใน")} />
      <button className="btn" disabled={!text.trim()} onClick={async () => { try { await addNote(uid, caseId, text); setText(""); } catch (e) { toast(errorMessage(e), { error: true }); } }}>{t("บันทึก")}</button>
    </div>
  );
}

function DoneDialog({ c, templates, lookups, busy, onClose, onSubmit }) {
  const [note, setNote] = useState("");
  const [unfixed, setUnfixed] = useState("");
  const [after, setAfter] = useState([]);
  const [imgBusy, setImgBusy] = useState(false);
  const toast = useToast();
  const addPhotos = async (files) => {
    setImgBusy(true);
    try {
      const room = 3 - after.length;
      const out = [];
      for (const f of Array.from(files).slice(0, room)) out.push(await prepareImage(f));
      setAfter((a) => [...a, ...out]);
    } catch (e) { toast(e.message, { error: true }); }
    finally { setImgBusy(false); }
  };
  const remaining = c.items.filter((i) => !i.fixed);
  const needsUnfixed = c.status !== "NEW" && remaining.length > 0;
  return (
    <Sheet title={t("ปิดเรื่องว่าเสร็จสิ้น")} onClose={onClose}>
      <div className="stack">
        <div className="row">{templates.map((tpl) => <button key={tpl} type="button" className={`btn small ${note === tpl ? "primary" : ""}`} onClick={() => setNote(tpl)}>{t(tpl)}</button>)}</div>
        <Field label={t("ข้อความสรุปถึงผู้แจ้ง")}><textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} /></Field>
        {needsUnfixed && <Field label={t("ยังไม่ได้ติ๊ก {n} รายการ: ระบุเหตุผล", { n: remaining.length })} hint={remaining.map((i) => t(lookups.sub(c.categoryId, i.subcategoryId)?.name)).join(", ")}><input className="input" value={unfixed} onChange={(e) => setUnfixed(e.target.value)} /></Field>}
        <p className="small muted" style={{ margin: 0 }}>{t("ข้อความนี้จะส่งถึงผู้แจ้งของเรื่อง {code}", { code: caseCode(c.id) })}</p>
        <Field label={t("รูปหลังแก้ไข (ไม่บังคับ สูงสุด 3 รูป)")}>
          <div className="gallery">
            {after.map((img, i) => (
              <div key={i} style={{ position: "relative" }}>
                <img src={img.thumb} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 12 }} />
                <button type="button" className="icon-btn" style={{ position: "absolute", top: 2, right: 2, width: 30, height: 30, background: "var(--surface)" }} onClick={() => setAfter((a) => a.filter((_, j) => j !== i))} aria-label={t("ลบรูป")}><X size={16} /></button>
              </div>
            ))}
            {after.length < 3 && (
              <label className="btn" style={{ aspectRatio: "1", display: "grid", placeItems: "center", cursor: "pointer" }}>
                {imgBusy ? t("กำลังย่อรูป…") : <span style={{ textAlign: "center" }}><Camera size={24} style={{ margin: "0 auto" }} />{t("ถ่าย/เลือกรูป")}</span>}
                <input type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
              </label>
            )}
          </div>
        </Field>
        <button className="btn signal block" disabled={busy || imgBusy || !note.trim() || (needsUnfixed && !unfixed.trim())} onClick={() => onSubmit({ doneNote: note, unfixedNote: unfixed, afterImages: after })}>{t("ยืนยันเสร็จสิ้น")}</button>
      </div>
    </Sheet>
  );
}
function TextDialog({ title, label, hint, busy, onClose, onSubmit }) {
  const [txt, setTxt] = useState("");
  return <Sheet title={title} onClose={onClose}><div className="stack"><Field label={label} hint={hint}><textarea className="textarea" value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={1000} autoFocus /></Field><button className="btn primary block" disabled={busy || !txt.trim()} onClick={() => onSubmit(txt)}>{t("ยืนยัน")}</button></div></Sheet>;
}
function RejectDialog({ busy, onClose, onSubmit }) {
  const [reason, setReason] = useState(""); const [note, setNote] = useState("");
  return (
    <Sheet title={t("ปฏิเสธเรื่องนี้")} onClose={onClose}>
      <div className="stack">
        <p className="small muted" style={{ margin: 0 }}>{t("ผู้แจ้งจะเห็นเหตุผล และประเมินเรื่องนี้ไม่ได้ ถ้าเป็นเรื่องซ้ำให้ใช้ \"ผูกกับเรื่องที่ซ้ำ\" แทน")}</p>
        {Object.entries(REJECT_REASONS).map(([k, v]) => <label key={k} className={`check ${reason === k ? "on" : ""}`}><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} /><span>{t(v)}</span></label>)}
        <Field label={reason === "OTHER" ? t("ระบุเหตุผล (บังคับ)") : t("ข้อความเพิ่มเติม (ไม่บังคับ)")}><textarea className="textarea" style={{ minHeight: 70 }} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} /></Field>
        <button className="btn danger block" disabled={busy || !reason || (reason === "OTHER" && !note.trim())} onClick={() => onSubmit({ rejectReason: reason, rejectNote: note })}>{t("ยืนยันปฏิเสธ")}</button>
      </div>
    </Sheet>
  );
}
function LinkDialog({ busy, onClose, onSubmit }) {
  const [code, setCode] = useState(""); const [target, setTarget] = useState(null); const [err, setErr] = useState("");
  const lookups = useLookups();
  const find = async () => {
    setErr(t("")); setTarget(null);
    const m = code.trim().toUpperCase().match(/^(?:RP-)?(\d{4})-0*(\d+)$/);
    if (!m) return setErr(t("รูปแบบเลขเรื่อง เช่น RP-2026-00012"));
    const snap = await getDoc(doc(db, "cases", `${m[1]}-${m[2]}`));
    if (!snap.exists()) return setErr(t("ไม่พบเรื่องนี้"));
    if (!isOpen(snap.data().status)) return setErr(t("เรื่องหลักต้องยังไม่ปิด"));
    setTarget({ id: snap.id, ...snap.data() });
  };
  return (
    <Sheet title={t("ผูกกับเรื่องที่ซ้ำ")} onClose={onClose}>
      <div className="stack">
        <p className="small muted" style={{ margin: 0 }}>{t("เรื่องนี้จะถูกรวมเข้าเรื่องหลัก ผู้แจ้งจะกลายเป็นผู้แจ้งร่วม ข้อมูลเดิมไม่ถูกลบ")}</p>
        <div className="row"><input className="input grow" placeholder="RP-2026-00012" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn" onClick={find}>{t("ค้นหา")}</button></div>
        {err && <div className="error-box">{err}</div>}
        {target && <div className="panel tight"><b>{caseCode(target.id)}</b> · {t(lookups.cat[target.categoryId]?.name)}<div className="small muted">{lookups.placeText(target.location)}</div></div>}
        <button className="btn primary block" disabled={busy || !target} onClick={() => onSubmit(target.id)}>{t("ยืนยันผูกเรื่อง")}</button>
      </div>
    </Sheet>
  );
}
function CategoryDialog({ c, lookups, busy, onClose, onSubmit }) {
  const [catId, setCatId] = useState(c.categoryId); const [items, setItems] = useState([]);
  const cat = lookups.cat[catId];
  return (
    <Sheet title={t("เปลี่ยนหมวด")} onClose={onClose}>
      <div className="stack">
        <select className="select" value={catId} onChange={(e) => { setCatId(e.target.value); setItems([]); }}>{lookups.categories.map((x) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}</select>
        {cat?.subcategories.filter((x) => !x.callOnly).map((sub) => { const on = items.includes(sub.id); return <label key={sub.id} className={`check ${on ? "on" : ""}`}><input type="checkbox" checked={on} onChange={() => setItems(on ? items.filter((i) => i !== sub.id) : [...items, sub.id])} /><span>{t(sub.name)}</span></label>; })}
        <button className="btn primary block" disabled={busy || !items.length} onClick={() => onSubmit(cat, items.map((id) => ({ subcategoryId: id })))}>{t("บันทึก")}</button>
      </div>
    </Sheet>
  );
}
