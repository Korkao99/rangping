import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { t, dateLocale } from "../lib/i18n";
import { Link } from "react-router-dom";
import {
  Presentation, Bath, Lightbulb, Droplets, ArrowUpDown, Wifi, Trash2, Building2, ShieldAlert, Car, Trees,
  Accessibility, BedDouble, Utensils, CircleHelp, Phone, X, ImageOff, Inbox, Loader2, MapPin, ThumbsUp,
} from "lucide-react";
import { STATUS, caseCode } from "../lib/status";
import { useEmergency } from "../lib/data";

const ICONS = {
  presentation: Presentation, bath: Bath, lightbulb: Lightbulb, droplets: Droplets, "arrow-up-down": ArrowUpDown,
  wifi: Wifi, "trash-2": Trash2, "building-2": Building2, "shield-alert": ShieldAlert, car: Car, trees: Trees,
  accessibility: Accessibility, "bed-double": BedDouble, utensils: Utensils, "circle-help": CircleHelp,
};
export function CatIcon({ name, size = 22 }) {
  const C = ICONS[name] || CircleHelp;
  return <C size={size} aria-hidden="true" />;
}

// โลโก้: หมุดตำแหน่งที่มีคลื่น "ping" — สัญลักษณ์เดียวของระบบ
export function Logo({ size = 34, className = "" }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="21" r="20" fill="none" stroke="#F5A524" strokeWidth="2.5" opacity=".35" />
      <circle cx="24" cy="21" r="14" fill="none" stroke="#F5A524" strokeWidth="2.5" opacity=".7" />
      <path d="M24 9c-6.1 0-11 4.8-11 10.8C13 28 24 40 24 40s11-12 11-20.2C35 13.8 30.1 9 24 9z" fill="#1B2340" />
      <circle cx="24" cy="20" r="4.3" fill="#F5A524" />
    </svg>
  );
}

export function StatusBadge({ status }) {
  const s = STATUS[status] || { label: status, tone: "muted" };
  return <span className={`badge ${s.tone}`}>{t(s.label)}</span>;
}
export function PriorityBadge({ priority }) {
  if (priority !== "urgent" && priority !== "high") return null;
  return <span className={`badge ${priority === "urgent" ? "urgent" : "new"} plain`}>{priority === "urgent" ? t("⚠ ด่วน") : t("สำคัญ")}</span>;
}

export function timeAgo(ts) {
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null;
  if (!d) return t("เมื่อสักครู่");
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return t("เมื่อสักครู่");
  if (s < 3600) return t("{n} นาทีที่แล้ว", { n: Math.floor(s / 60) });
  if (s < 86400) return t("{n} ชม.ที่แล้ว", { n: Math.floor(s / 3600) });
  if (s < 86400 * 7) return t("{n} วันที่แล้ว", { n: Math.floor(s / 86400) });
  return d.toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "2-digit" });
}
export const fmtDate = (ts) => (ts?.toDate ? ts.toDate().toLocaleString(dateLocale(), { dateStyle: "medium", timeStyle: "short" }) : "");

export function CaseCard({ c, lookups, to }) {
  const cat = lookups.cat[c.categoryId];
  const names = (c.items || []).map((i) => (i.otherText ? `${t(lookups.sub(c.categoryId, i.subcategoryId)?.name || "อื่น ๆ")}: ${i.otherText}` : t(lookups.sub(c.categoryId, i.subcategoryId)?.name || ""))).filter(Boolean);
  return (
    <Link to={to} className={`case-card ${c.priority === "urgent" ? "urgent" : ""}`}>
      {c.coverThumb ? <img className="thumb" src={c.coverThumb} alt="" loading="lazy" /> : <span className="thumb"><CatIcon name={cat?.icon} size={26} /></span>}
      <div className="grow">
        <div className="row between" style={{ gap: 6 }}>
          <StatusBadge status={c.status} />
          <PriorityBadge priority={c.priority} />
        </div>
        <div className="title" style={{ marginTop: 6 }}>{names.slice(0, 2).join(", ") || t(cat?.name)}{names.length > 2 ? ` +${names.length - 2}` : ""}</div>
        <div className="meta"><MapPin size={13} style={{ verticalAlign: -2 }} /> {lookups.placeText(c.location)}</div>
        <div className="meta">{caseCode(c.id)} · {timeAgo(c.createdAt)}{c.voteCount ? <> · <ThumbsUp size={12} style={{ verticalAlign: -1 }} /> {c.voteCount}</> : null}</div>
      </div>
    </Link>
  );
}

export function Empty({ icon: I = Inbox, title, children }) {
  return <div className="empty"><I size={44} /><h3 style={{ color: "var(--ink)" }}>{title}</h3>{children}</div>;
}
export function Spinner({ label = t("กำลังโหลด") }) {
  return <div className="empty" role="status"><Loader2 size={30} className="spin" /><div>{label}</div><style>{`.spin{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.spin{animation:none}}`}</style></div>;
}

export function Sheet({ title, onClose, children, labelledBy = "sheet-title" }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={labelledBy} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2 id={labelledBy}>{title}</h2><button className="icon-btn" onClick={onClose} aria-label={t("ปิด")}><X /></button></div>
        {children}
      </div>
    </div>
  );
}

// ---------- กล่องโทรด่วน (AC-35) ----------
const EmergencyCtx = createContext(() => {});
export const useEmergencySheet = () => useContext(EmergencyCtx);
export function EmergencyProvider({ children }) {
  const [open, setOpen] = useState(null);
  const show = useCallback((note) => setOpen({ note: note || "" }), []);
  return (
    <EmergencyCtx.Provider value={show}>
      {children}
      {open && <EmergencySheet note={open.note} onClose={() => setOpen(null)} />}
    </EmergencyCtx.Provider>
  );
}
function EmergencySheet({ note, onClose }) {
  const contacts = useEmergency();
  return (
    <Sheet title={t("โทรแจ้งด่วน")} onClose={onClose} labelledBy="emergency-title">
      {note && <div className="warn-box" style={{ marginBottom: 12 }}>{note}</div>}
      {contacts.map((c) => (
        <div key={c.id}>
          <a className="call-row" href={`tel:${c.dial}`}>
            <div className="grow">
              <div className="num">{c.phone}</div>
              <div className="who">{t(c.label)}</div>
              <div className="when">{t(c.whenToUse)}</div>
            </div>
            <span className="phone" aria-hidden="true"><Phone size={20} /></span>
            <span className="sr-only">{t("โทร")}</span>
          </a>
          {c.extraLines?.length ? <p className="small muted" style={{ margin: "-2px 0 10px 12px" }}>{c.extraLines.join(" · ")}</p> : null}
        </div>
      ))}
      <p className="small muted">{t("กดที่รายการเพื่อโทรทันที เหตุอันตรายต่อชีวิตให้โทรก่อนแจ้งในระบบ")}</p>
    </Sheet>
  );
}
export function CallButton() {
  const show = useEmergencySheet();
  return <button className="icon-btn call-btn" onClick={() => show()} aria-label={t("โทรแจ้งด่วน")} title={t("โทรแจ้งด่วน")}><Phone size={22} /></button>;
}

// ---------- แจ้งผลสั้น ๆ ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((message, opts = {}) => {
    const id = Math.random().toString(36).slice(2);
    setList((l) => [...l, { id, message, ...opts }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), opts.duration || 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast ${t.error ? "error" : ""}`}>
            <span className="grow">{t.message}</span>
            {t.action && <button onClick={() => { t.action.run(); setList((l) => l.filter((x) => x.id !== t.id)); }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useOnline() {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}

export function Lightbox({ src, onClose }) {
  useEffect(() => { const k = (e) => e.key === "Escape" && onClose(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  return <div className="lightbox" onClick={onClose} role="dialog" aria-label={t("ภาพเต็มจอ")}>{src ? <img src={src} alt="" /> : <ImageOff color="#fff" />}<button type="button" className="btn small" style={{ position: "fixed", top: "calc(12px + env(safe-area-inset-top, 0px))", right: 12 }} onClick={onClose}>{t("ปิดรูป")}</button></div>;
}

export function Field({ label, hint, children }) {
  return <label className="field"><span className="label">{label}</span>{children}{hint && <div className="hint">{hint}</div>}</label>;
}
