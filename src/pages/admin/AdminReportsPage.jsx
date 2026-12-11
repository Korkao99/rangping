import React from "react";
import { Link } from "react-router-dom";
import { collection, limit, orderBy, query } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useLiveQuery } from "../../lib/data";
import { errorMessage, resolveReport } from "../../lib/api";
import { Empty, Spinner, timeAgo, useToast } from "../../components/ui";
import { t } from "../../lib/i18n";

const REASON = { SPAM: "สแปม / โฆษณา", ABUSIVE: "คำหยาบ / ด่าทอ / ไม่เหมาะสม", OTHER: "อื่น ๆ" };

export default function AdminReportsPage() {
  const toast = useToast();
  const live = useLiveQuery(() => query(collection(db, "postReports"), orderBy("createdAt", "desc"), limit(100)), []);
  const close = async (id) => { try { await resolveReport(id); toast(t("ปิดรายงานแล้ว")); } catch (e) { toast(errorMessage(e), { error: true }); } };
  return (
    <div className="stack" style={{ maxWidth: 760, margin: "0 auto" }}>
      <h1 style={{ margin: 0 }}>{t("รายงานเนื้อหา")}</h1>
      <p className="muted" style={{ margin: 0 }}>{t("โพสต์และความคิดเห็นที่ผู้ใช้รายงาน กด \"ดูโพสต์\" เพื่อตรวจและลบ แล้วกด \"ปิดรายงาน\"")}</p>
      {live.loading ? <Spinner /> : live.docs.length === 0 ? <Empty title={t("ไม่มีรายงานค้าง")} /> : (
        <div className="stack" style={{ gap: 8 }}>
          {live.docs.map((r) => (
            <div key={r.id} className="panel tight stack" style={{ gap: 6 }}>
              <div className="row between">
                <b>{r.commentId ? t("ความคิดเห็น") : t("โพสต์")} · {t(REASON[r.reason] || r.reason)}</b>
                <span className="small muted">{timeAgo(r.createdAt)}</span>
              </div>
              <div className="post-text clamp">{r.excerpt}</div>
              <div className="row" style={{ gap: 8 }}>
                <Link className="btn small" to={`/board/${r.postId}`}>{t("ดูโพสต์")}</Link>
                <button className="btn small ghost" onClick={() => close(r.id)}>{t("ปิดรายงาน")}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
