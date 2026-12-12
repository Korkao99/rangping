import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, orderBy, query } from "firebase/firestore";
import { ThumbsUp, BellRing, BellOff, Star, MapPin, Settings2, Link2, ArrowLeft } from "lucide-react";
import { db } from "../lib/firebase";
import { t } from "../lib/i18n";
import { useSession } from "../lib/session";
import { useLiveDoc, useLiveQuery, useLookups, useSettings } from "../lib/data";
import { answerInfo, errorMessage, rateCase, setFollow, setVote } from "../lib/api";
import { REJECT_REASONS, caseCode, isOpen } from "../lib/status";
import { CatIcon, Empty, Lightbox, PriorityBadge, Spinner, StatusBadge, fmtDate, timeAgo, useToast } from "../components/ui";

export const EVENT_LABEL = {
  create: "แจ้งเรื่อง", accept: "รับเรื่อง", start: "เริ่มดำเนินการ", complete: "เสร็จสิ้น", quickDone: "เสร็จสิ้น",
  reject: "ไม่รับดำเนินการ", requestInfo: "ขอข้อมูลเพิ่ม", answerInfo: "ผู้แจ้งส่งข้อมูลเพิ่ม", expireInfo: "ปิดอัตโนมัติ",
  link: "รวมกับเรื่องอื่น", linkedFrom: "มีผู้แจ้งเรื่องเดียวกันเพิ่ม",
};

export default function CaseDetailPage() {
  const { id } = useParams();
  const s = useSession();
  const lookups = useLookups();
  const c = useLiveDoc(["cases", id], [id]);
  if (c.loading) return <Spinner />;
  if (!c.data) return <Empty title={t("ไม่พบเรื่องนี้ หรือคุณไม่มีสิทธิ์ดู")}><Link to="/" className="btn">{t("กลับหน้าแรก")}</Link></Empty>;
  return <CaseView c={c.data} s={s} lookups={lookups} />;
}

export function CaseView({ c, s, lookups, adminPanel = null }) {
  const settings = useSettings();
  const toast = useToast();
  const uid = s.user.uid;
  const owner = useLiveDoc(["cases", c.id, "private", "owner"], [c.id]);
  const isReporter = Boolean(owner.data?.reporterUids?.includes(uid));
  const vote = useLiveDoc(["cases", c.id, "votes", uid], [c.id, uid]);
  const follow = useLiveDoc(["cases", c.id, "follows", uid], [c.id, uid]);
  const rating = useLiveDoc(["cases", c.id, "ratings", uid], [c.id, uid], { enabled: isReporter && c.status === "DONE" });
  const events = useLiveQuery(() => query(collection(db, "cases", c.id, "events"), orderBy("at", "asc")), [c.id]);
  const media = useLiveQuery(() => query(collection(db, "cases", c.id, "media"), orderBy("createdAt", "asc")), [c.id], { enabled: c.mediaCount > 0 || c.status === "DONE" });
  const [zoom, setZoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const cat = lookups.cat[c.categoryId];
  const open = isOpen(c.status);

  const act = (fn, ok) => async () => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); } catch (e) { toast(errorMessage(e), { error: true }); } finally { setBusy(false); }
  };

  return (
    <div className={`detail ${adminPanel ? "two" : ""}`} style={adminPanel ? {} : { maxWidth: 820, margin: "0 auto" }}>
      <div className="stack-l">
        <div>
          <Link to={adminPanel ? "/admin" : "/home"} className="btn ghost small" style={{ paddingLeft: 0 }}><ArrowLeft size={18} /> {t("กลับ")}</Link>
          <div className="row" style={{ marginTop: 6 }}><StatusBadge status={c.status} /><PriorityBadge priority={c.priority} />{c.hidden && <span className="badge muted plain">{t("ซ่อนอยู่")}</span>}{!c.publicVisible && <span className="badge muted plain">{t("ไม่แสดงสาธารณะ")}</span>}</div>
          <h1 style={{ marginTop: 10 }}><CatIcon name={cat?.icon} size={24} /> {cat?.name ? t(cat.name) : cat?.name}</h1>
          <p className="muted" style={{ margin: 0 }}>{t("{code} · แจ้ง{ago}", { code: caseCode(c.id), ago: timeAgo(c.createdAt) })}{" "}
            <button type="button" className="btn small ghost" style={{ minHeight: 28, padding: "0 8px" }} aria-label={t("คัดลอกเลขเรื่อง")}
              onClick={async () => { try { await navigator.clipboard.writeText(caseCode(c.id)); toast(t("คัดลอกเลขเรื่องแล้ว")); } catch { toast(t("คัดลอกไม่สำเร็จ"), { error: true }); } }}>{t("คัดลอก")}</button></p>
        </div>

        <div className="panel stack">
          <div className="row" style={{ alignItems: "flex-start" }}><MapPin size={20} style={{ color: "var(--route)", flexShrink: 0, marginTop: 3 }} /><div><b>{lookups.placeText(c.location)}</b>{c.location?.placeNote && <div className="muted">{c.location.placeNote}</div>}</div></div>
          <div>
            <div className="row between"><b>{t("รายการปัญหา")}</b>{c.itemsTotal > 1 && <span className="small muted">{t("แก้แล้ว {fixed} จาก {total} รายการ", { fixed: c.itemsFixed, total: c.itemsTotal })}</span>}</div>
            {c.itemsTotal > 1 && <div className="progress-bar" style={{ margin: "8px 0" }}><span style={{ width: `${(c.itemsFixed / c.itemsTotal) * 100}%` }} /></div>}
            <ul className="items-list">
              {c.items.map((it, i) => <li key={i} className={it.fixed ? "fixed" : ""}>{it.fixed ? "✓" : "•"} {t(lookups.sub(c.categoryId, it.subcategoryId)?.name || "อื่น ๆ")}{it.otherText ? `: ${it.otherText}` : ""}</li>)}
            </ul>
          </div>
          {c.description && <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{c.description}</p>}
          {c.mediaCount > 0 && (
            <div className="gallery">
              {media.docs.filter((m) => m.kind !== "after").map((m) => <button key={m.id} onClick={() => setZoom(m.data)} aria-label={t("ดูรูปขนาดเต็ม")}><img src={m.thumb} alt="" loading="lazy" /></button>)}
            </div>
          )}
          {c.status === "DONE" && media.docs.some((m) => m.kind === "after") && (
            <div className="stack" style={{ gap: 6 }}>
              <b>{t("ภาพหลังแก้ไข")}</b>
              <div className="gallery">
                {media.docs.filter((m) => m.kind === "after").map((m) => <button key={m.id} onClick={() => setZoom(m.data)} aria-label={t("ดูรูปขนาดเต็ม")}><img src={m.thumb} alt="" loading="lazy" /></button>)}
              </div>
            </div>
          )}
          {c.linkedFromCount > 0 && <p className="small muted" style={{ margin: 0 }}>{t("มีผู้แจ้งเรื่องเดียวกันอีก {n} เรื่อง รวมไว้ที่นี่แล้ว", { n: c.linkedFromCount })}</p>}
        </div>

        {c.status === "NEEDS_INFO" && (
          <div className="warn-box stack">
            <b>{t("ผู้ดูแลระบบขอข้อมูลเพิ่ม")}</b>
            <p style={{ margin: 0 }}>{c.infoNote}</p>
            <p className="small" style={{ margin: 0 }}>{t("ส่งภายใน {date} หากไม่ส่ง เรื่องจะปิดอัตโนมัติ", { date: fmtDate(c.infoDeadline) })}</p>
            {isReporter && <AnswerForm onSend={(text) => answerInfo(uid, c.id, text, settings)} />}
          </div>
        )}
        {c.status === "DONE" && <div className="panel" style={{ background: "var(--done-soft)", borderColor: "transparent" }}><b>{t("เสร็จสิ้น")}</b><p style={{ margin: "4px 0 0" }}>{c.doneNote}</p>{c.unfixedNote && <p className="small" style={{ margin: "4px 0 0" }}>{t("รายการที่ยังไม่ได้แก้: {note}", { note: c.unfixedNote })}</p>}</div>}
        {c.status === "REJECTED" && <div className="panel"><b>{t("ไม่รับดำเนินการ: {reason}", { reason: t(REJECT_REASONS[c.rejectReason]) })}</b>{c.rejectNote && <p style={{ margin: "4px 0 0" }}>{c.rejectNote}</p>}</div>}
        {c.status === "LINKED" && <div className="info-box"><Link2 size={16} style={{ verticalAlign: -3 }} /> {t("เรื่องนี้ถูกรวมกับ")} <Link to={`/cases/${c.linkedToCaseId}`}>{caseCode(c.linkedToCaseId)}</Link> {t("ติดตามความคืบหน้าได้ที่นั่น")}</div>}

        {!adminPanel && (
          <div className="row">
            {!isReporter && open && c.publicVisible && !c.hidden && (
              <button className={`btn ${vote.data ? "primary" : "signal"}`} disabled={busy} onClick={act(() => setVote(uid, c.id, !vote.data), vote.data ? t("ยกเลิก +1 แล้ว") : t("กด +1 แล้ว"))}>
                <ThumbsUp size={18} /> {vote.data ? t("ยกเลิก +1") : t("ฉันเจอเหมือนกัน +1")} ({c.voteCount})
              </button>
            )}
            {!isReporter && (
              <button className="btn" disabled={busy} onClick={act(() => setFollow(uid, c.id, !follow.data), follow.data ? t("เลิกติดตามแล้ว") : t("ติดตามแล้ว เราจะแจ้งเมื่อมีความคืบหน้า"))}>
                {follow.data ? <><BellOff size={18} /> {t("เลิกติดตาม")}</> : <><BellRing size={18} /> {t("ติดตาม")}</>}
              </button>
            )}
            {s.isAdmin && !s.asReporter && <Link className="btn" to={`/admin/cases/${c.id}`}><Settings2 size={18} /> {t("จัดการเรื่องนี้")}</Link>}
          </div>
        )}

        {isReporter && c.status === "DONE" && !rating.loading && (rating.data
          ? <div className="panel small">{t("คุณให้คะแนน {stars} ขอบคุณที่ประเมิน", { stars: "★".repeat(rating.data.score) + "☆".repeat(5 - rating.data.score) })}</div>
          : <RateForm onSend={(score, comment) => rateCase(uid, c.id, score, comment)} />)}

        <div className="panel">
          <h3>{t("ความคืบหน้า")}</h3>
          <ol className="timeline">
            {events.docs.map((e) => (
              <li key={e.id}><b>{EVENT_LABEL[e.action] ? t(EVENT_LABEL[e.action]) : e.action}</b> <span className="small muted">{fmtDate(e.at)}</span>{e.publicText && <div className="small">{e.publicText}</div>}</li>
            ))}
            {c.infoAnswer && <li><b>{t("คำตอบของผู้แจ้ง")}</b><div className="small">{c.infoAnswer}</div></li>}
          </ol>
        </div>
      </div>
      {adminPanel}
      {zoom && <Lightbox src={zoom} onClose={() => setZoom(null)} />}
    </div>
  );
}

function AnswerForm({ onSend }) {
  const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const toast = useToast();
  return (
    <div className="stack">
      <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} aria-label={t("ข้อมูลเพิ่มเติม")} placeholder={t("พิมพ์ข้อมูลที่ผู้ดูแลระบบขอ")} />
      {err && <div className="error-box">{err}</div>}
      <button className="btn primary" disabled={!text.trim() || busy} onClick={async () => { setBusy(true); setErr(""); try { await onSend(text); toast(t("ส่งข้อมูลเพิ่มแล้ว")); setText(""); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); } }}>{t("ส่งข้อมูลเพิ่ม")}</button>
    </div>
  );
}

function RateForm({ onSend }) {
  const [score, setScore] = useState(0); const [comment, setComment] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  return (
    <div className="panel stack">
      <h3>{t("เรื่องนี้แก้ไขได้ดีแค่ไหน")}</h3>
      <div className="stars" role="radiogroup" aria-label={t("คะแนน")}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={score === n} aria-label={t("{n} ดาว", { n })} className={n <= score ? "on" : ""} onClick={() => setScore(n)}><Star size={24} fill={n <= score ? "currentColor" : "none"} /></button>)}
      </div>
      <textarea className="textarea" placeholder={t("ความเห็นเพิ่มเติม (ไม่บังคับ)")} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} style={{ minHeight: 70 }} />
      {err && <div className="error-box">{err}</div>}
      <button className="btn primary" disabled={!score || busy} onClick={async () => { setBusy(true); setErr(""); try { await onSend(score, comment); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); } }}>{t("ส่งคะแนน")}</button>
    </div>
  );
}
