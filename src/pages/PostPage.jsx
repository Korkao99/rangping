import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { collection, limit, orderBy, query } from "firebase/firestore";
import { ArrowLeft, Flag, Pin, PinOff, Send, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";
import { useLiveDoc, useLiveQuery, useSettings } from "../lib/data";
import { COMMENT_MAX, addComment, deleteComment, deletePost, errorMessage, reportContent, setPinned, setPostVote } from "../lib/api";
import { Empty, Sheet, Spinner, useToast } from "../components/ui";
import { t } from "../lib/i18n";
import { AuthorLine } from "./BoardPage";

export default function PostPage() {
  const { id } = useParams();
  const s = useSession();
  const nav = useNavigate();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(null); // { commentId, excerpt }
  const settings = useSettings();
  const post = useLiveDoc(["posts", id], [id]);
  const comments = useLiveQuery(() => query(collection(db, "posts", id, "comments"), orderBy("createdAt", "asc"), limit(300)), [id]);
  const uid = s.user.uid;
  const myVote = useLiveDoc(["posts", id, "votes", uid], [id, uid]);
  const mine = myVote.data?.value ?? 0;
  const vote = (v) => run(() => setPostVote(uid, id, mine, mine === v ? 0 : v));

  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); return true; }
    catch (err) { toast(errorMessage(err), { error: true }); return false; }
    finally { setBusy(false); }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (await run(() => addComment(uid, s.profile, post.data, text))) setText("");
  };
  const removePost = async () => {
    if (!confirm(t("ลบโพสต์นี้และความคิดเห็นทั้งหมด?"))) return;
    if (await run(() => deletePost(id), t("ลบโพสต์แล้ว"))) nav("/board", { replace: true });
  };
  const sendReport = async (reason) => {
    const r = reporting;
    if (await run(() => reportContent(uid, { postId: id, commentId: r.commentId, reason, excerpt: r.excerpt }, settings.adminUid), t("ส่งรายงานแล้ว ผู้ดูแลระบบจะตรวจสอบ"))) setReporting(null);
  };
  const removeComment = (cid) => { if (confirm(t("ลบความคิดเห็นนี้?"))) run(() => deleteComment(id, cid)); };

  if (post.loading) return <Spinner />;
  const p = post.data;
  if (!p) return <Empty title={t("ไม่พบโพสต์นี้")}><p>{t("อาจถูกลบไปแล้ว")}</p><Link className="btn" to="/board">{t("กลับไปหน้าพูดคุย")}</Link></Empty>;
  const isOwner = p.authorUid === uid;

  return (
    <div className="stack" style={{ maxWidth: 760, margin: "0 auto" }}>
      <Link to="/board" className="btn ghost small" style={{ alignSelf: "flex-start" }}><ArrowLeft size={18} /> {t("พูดคุย")}</Link>
      <article className="panel stack">
        <AuthorLine d={p} />
        <div className="post-text">{p.text}</div>
        <div className="row" style={{ gap: 8 }}>
          <button className={`vote-btn up ${mine === 1 ? "on" : ""}`} disabled={busy || myVote.loading} onClick={() => vote(1)} aria-pressed={mine === 1} aria-label={t("เห็นด้วย +1")}><ThumbsUp size={16} /> {p.up > 0 ? `+${p.up}` : "+1"}</button>
          <button className={`vote-btn down ${mine === -1 ? "on" : ""}`} disabled={busy || myVote.loading} onClick={() => vote(-1)} aria-pressed={mine === -1} aria-label={t("ไม่เห็นด้วย -1")}><ThumbsDown size={16} /> {p.down > 0 ? `-${p.down}` : "-1"}</button>
        </div>
        {!isOwner && <button className="btn small ghost" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={() => setReporting({ commentId: null, excerpt: p.text.slice(0, 120) })}><Flag size={16} /> {t("รายงานโพสต์นี้")}</button>}
        {(isOwner || s.isAdmin) && (
          <div className="row" style={{ gap: 8 }}>
            {s.isAdmin && <button className="btn small" disabled={busy} onClick={() => run(() => setPinned(id, !p.pinned), p.pinned ? t("เลิกปักหมุดแล้ว") : t("ปักหมุดแล้ว"))}>{p.pinned ? <><PinOff size={16} /> {t("เลิกปักหมุด")}</> : <><Pin size={16} /> {t("ปักหมุด")}</>}</button>}
            <button className="btn small ghost" disabled={busy} onClick={removePost}><Trash2 size={16} /> {t("ลบโพสต์")}</button>
          </div>
        )}
      </article>

      <h2 style={{ margin: "8px 0 0" }}>{t("ความคิดเห็น")} {p.commentCount ? `(${p.commentCount})` : ""}</h2>
      {comments.loading ? <Spinner /> : comments.docs.length === 0 ? <p className="muted">{t("ยังไม่มีความคิดเห็น")}</p> : (
        <div className="stack" style={{ gap: 8 }}>
          {comments.docs.map((c) => (
            <div key={c.id} className="panel tight stack" style={{ gap: 6 }}>
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <AuthorLine d={c} />
                <span className="row" style={{ gap: 0 }}>
                  {c.authorUid !== uid && <button className="icon-btn" disabled={busy} onClick={() => setReporting({ commentId: c.id, excerpt: c.text.slice(0, 120) })} aria-label={t("รายงานความคิดเห็นนี้")}><Flag size={18} /></button>}
                  {(c.authorUid === uid || isOwner || s.isAdmin) && <button className="icon-btn" disabled={busy} onClick={() => removeComment(c.id)} aria-label={t("ลบความคิดเห็น")}><Trash2 size={18} /></button>}
                </span>
              </div>
              <div className="post-text">{c.text}</div>
            </div>
          ))}
        </div>
      )}

      <form className="panel stack" onSubmit={submit}>
        <textarea className="textarea" value={text} maxLength={COMMENT_MAX} onChange={(e) => setText(e.target.value)} placeholder={t("เขียนความคิดเห็น…")} aria-label={t("เขียนความคิดเห็น")} />
        <div className="row between">
          <span className="small muted">{text.length}/{COMMENT_MAX}</span>
          <button className="btn primary" disabled={busy || !text.trim()}><Send size={18} /> {t("ส่ง")}</button>
        </div>
      </form>

      {reporting && (
        <Sheet title={reporting.commentId ? t("รายงานความคิดเห็นนี้") : t("รายงานโพสต์นี้")} onClose={() => setReporting(null)}>
          <div className="stack">
            <p className="muted" style={{ margin: 0 }}>{t("เลือกเหตุผล ผู้ดูแลระบบจะตรวจสอบและลบถ้าไม่เหมาะสม")}</p>
            <button className="btn block" disabled={busy} onClick={() => sendReport("SPAM")}>{t("สแปม / โฆษณา")}</button>
            <button className="btn block" disabled={busy} onClick={() => sendReport("ABUSIVE")}>{t("คำหยาบ / ด่าทอ / ไม่เหมาะสม")}</button>
            <button className="btn block" disabled={busy} onClick={() => sendReport("OTHER")}>{t("อื่น ๆ")}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
