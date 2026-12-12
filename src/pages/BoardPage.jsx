import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { mergePosts } from "../lib/posts";
import { MessageCircle, MessagesSquare, Pin, Send } from "lucide-react";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";
import { useLiveQuery } from "../lib/data";
import { POST_MAX, createPost, errorMessage } from "../lib/api";
import { Empty, Spinner, timeAgo, useToast } from "../components/ui";
import { t } from "../lib/i18n";

export function AuthorLine({ d }) {
  return (
    <div className="post-author">
      <span className="avatar" aria-hidden="true">{(d.authorName || "?").slice(0, 1).toUpperCase()}</span>
      <span className="grow">
        <b>{d.authorName || t("ผู้ใช้")}</b>{d.authorRole === "admin" && <span className="badge new plain" style={{ marginLeft: 6 }}>{t("ผู้ดูแลระบบ")}</span>}
        <span className="small muted" style={{ display: "block" }}>{timeAgo(d.createdAt)}</span>
      </span>
    </div>
  );
}

export default function BoardPage() {
  const s = useSession();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const live = useLiveQuery(() => query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(100)), []);
  const pinnedLive = useLiveQuery(() => query(collection(db, "posts"), where("pinned", "==", true), limit(20)), []);
  const posts = useMemo(() => mergePosts(live.docs, pinnedLive.docs), [live.docs, pinnedLive.docs]);

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { await createPost(s.user.uid, s.profile, text); setText(""); toast(t("โพสต์แล้ว")); }
    catch (err) { toast(errorMessage(err), { error: true }); }
    finally { setBusy(false); }
  };

  return (
    <div className="stack" style={{ maxWidth: 760, margin: "0 auto" }}>
      <div>
        <h1 style={{ marginBottom: 0 }}>{t("พูดคุย")}</h1>
        <p className="muted" style={{ margin: 0 }}>{t("ถามตอบ แลกเปลี่ยน หรือแจ้งข่าวกับผู้ใช้คนอื่นในมหาวิทยาลัย · ปัญหาที่ต้องให้แก้ไขให้กด \"แจ้งปัญหา\" เพื่อให้ติดตามได้")}</p>
      </div>
      <form className="panel stack" onSubmit={submit}>
        <textarea className="textarea" value={text} maxLength={POST_MAX} onChange={(e) => setText(e.target.value)}
          placeholder={t("อยากถามหรือบอกอะไรทุกคน…")} aria-label={t("เขียนโพสต์")} />
        <div className="row between">
          <span className="small muted">{text.length}/{POST_MAX} · {t("ทุกคนที่เข้าสู่ระบบเห็นชื่อของคุณ")}</span>
          <button className="btn primary" disabled={busy || !text.trim()}><Send size={18} /> {t("โพสต์")}</button>
        </div>
      </form>
      {live.loading ? <Spinner /> : live.error ? <div className="error-box">{errorMessage(live.error)}</div>
        : posts.length === 0 ? <Empty icon={MessagesSquare} title={t("ยังไม่มีโพสต์")}><p>{t("เริ่มเป็นคนแรกที่ถามหรือแชร์อะไรสักอย่าง")}</p></Empty> : (
        <div className="stack" style={{ gap: 10 }}>
          {posts.map((p) => (
            <Link key={p.id} to={`/board/${p.id}`} className={`panel post-card ${p.pinned ? "pinned" : ""}`}>
              {p.pinned && <div className="small" style={{ color: "var(--route)", fontWeight: 600 }}><Pin size={13} style={{ verticalAlign: -2 }} /> {t("ปักหมุด")}</div>}
              <AuthorLine d={p} />
              <div className="post-text clamp">{p.text}</div>
              <div className="small muted row" style={{ gap: 12 }}>
                <span><MessageCircle size={14} style={{ verticalAlign: -2 }} /> {p.commentCount ? t("{n} ความคิดเห็น", { n: p.commentCount }) : t("แสดงความคิดเห็น")}</span>
                {(p.up > 0 || p.down > 0) && <span className="vote-sum">{p.up > 0 && <span className="up">+{p.up}</span>}{p.up > 0 && p.down > 0 && ","}{p.down > 0 && <span className="down">-{p.down}</span>}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
