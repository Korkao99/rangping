import React from "react";
import { useNavigate } from "react-router-dom";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { BellOff } from "lucide-react";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";
import { useLiveQuery } from "../lib/data";
import { markAllRead, markRead } from "../lib/api";
import { Empty, Spinner, timeAgo } from "../components/ui";
import { t } from "../lib/i18n";

export default function NotificationsPage() {
  const s = useSession();
  const nav = useNavigate();
  const live = useLiveQuery(() => query(collection(db, "notifications"), where("uid", "==", s.user.uid), orderBy("createdAt", "desc"), limit(50)), [s.user.uid]);
  const unread = live.docs.filter((n) => !n.readAt);
  const open = (n) => { if (!n.readAt) markRead(n.id).catch(() => {}); if (n.link) nav(n.link); };
  return (
    <div className="stack" style={{ maxWidth: 760, margin: "0 auto" }}>
      <div className="row between"><h1 style={{ margin: 0 }}>{t("แจ้งเตือน")}</h1>{unread.length > 0 && <button className="btn small" onClick={() => markAllRead(live.docs)}>{t("อ่านทั้งหมด")}</button>}</div>
      {live.loading ? <Spinner /> : live.docs.length === 0 ? <Empty icon={BellOff} title={t("ยังไม่มีแจ้งเตือน")}><p>{t("เมื่อเรื่องที่คุณแจ้งหรือติดตามมีความคืบหน้า จะแสดงที่นี่")}</p></Empty> : (
        <div className="stack" style={{ gap: 8 }}>
          {live.docs.map((n) => (
            <button key={n.id} className="panel tight" onClick={() => open(n)} style={{ textAlign: "left", cursor: "pointer", borderLeft: n.readAt ? undefined : "4px solid var(--signal)", width: "100%" }}>
              <div style={{ fontWeight: n.readAt ? 500 : 700 }}>{t(n.title)}</div>
              {n.body && <div className="small">{n.body}</div>}
              <div className="small muted">{timeAgo(n.createdAt)}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
