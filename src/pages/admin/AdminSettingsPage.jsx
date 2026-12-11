import { t } from "../../lib/i18n";
import React, { useEffect, useState } from "react";
import { Plus, Database, Trash2, TimerOff } from "lucide-react";
import { useSession } from "../../lib/session";
import { useAllReference, useSettings } from "../../lib/data";
import { adminUpsert, errorMessage, expireOverdueInfo, importSeed, purgeExpired, rebuildSummaries } from "../../lib/api";
import { SEED_BUILDINGS, SEED_CATEGORIES, SEED_EMERGENCY, SEED_LOCATIONS } from "../../lib/seed";
import { DONE_TEMPLATES, PRIORITY } from "../../lib/status";
import { Field, Spinner, useToast } from "../../components/ui";

const TABS = { general: "ทั่วไป", categories: "หมวดปัญหา", buildings: "อาคาร", locations: "จุดนอกอาคาร", emergency: "เบอร์โทรด่วน", data: "ข้อมูลระบบ" };

export default function AdminSettingsPage() {
  const [tab, setTab] = useState("general");
  return (
    <div className="stack">
      <h1>{t("ตั้งค่าข้อมูล")}</h1>
      <div className="tabs" role="tablist">{Object.entries(TABS).map(([k, v]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{t(v)}</button>)}</div>
      {tab === "general" && <General />}
      {tab === "categories" && <Categories />}
      {tab === "buildings" && <SimpleTable name="buildings" seed={SEED_BUILDINGS} cols={[["code", "เลขอาคาร", "text"], ["name", "ชื่อ", "text"], ["floors", "จำนวนชั้น", "number"], ["lat", "ละติจูด", "number"], ["lng", "ลองจิจูด", "number"]]} blank={{ code: "", name: "", floors: 1, lat: 13.9664, lng: 100.5846 }} />}
      {tab === "locations" && <SimpleTable name="locationPoints" seed={SEED_LOCATIONS} cols={[["name", "ชื่อจุด", "text"], ["kind", "ประเภท", "text"], ["lat", "ละติจูด", "number"], ["lng", "ลองจิจูด", "number"]]} blank={{ name: "", kind: "other", lat: 13.9664, lng: 100.5846 }} />}
      {tab === "emergency" && <SimpleTable name="emergencyContacts" seed={SEED_EMERGENCY} cols={[["phone", "เบอร์ที่แสดง", "text"], ["dial", "เบอร์ที่โทร (เบอร์ต่อใช้ ,)", "text"], ["label", "โทรหา", "text"], ["whenToUse", "ใช้เมื่อ", "text"]]} blank={{ phone: "", dial: "", label: "", whenToUse: "", extraLines: [] }} />}
      {tab === "data" && <DataTools />}
    </div>
  );
}

function useSave() {
  const s = useSession(); const toast = useToast();
  return async (col, id, data, msg = t("บันทึกแล้ว")) => { try { await adminUpsert(s.user.uid, col, id, data); toast(msg); return true; } catch (e) { toast(errorMessage(e), { error: true }); return false; } };
}

function General() {
  const settings = useSettings(); const save = useSave();
  const [f, setF] = useState(null);
  useEffect(() => { if (!f) setF({ ...settings, templates: (settings.doneTemplates?.length ? settings.doneTemplates : DONE_TEMPLATES).join("\n") }); }, [settings, f]);
  if (!f) return <Spinner />;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="panel stack" style={{ maxWidth: 720 }}>
      <label className={`check ${f.adminAway?.enabled ? "on" : ""}`}><input type="checkbox" checked={Boolean(f.adminAway?.enabled)} onChange={(e) => set("adminAway", { ...f.adminAway, enabled: e.target.checked })} /><span>{t("แสดงข้อความ \"ผู้ดูแลระบบไม่อยู่\"")}</span></label>
      <Field label={t("ข้อความ")} hint={t("เช่น ผู้ดูแลระบบจะกลับมาตรวจเรื่องวันจันทร์ หากเร่งด่วนกดปุ่มโทรด่วน")}><input className="input" value={f.adminAway?.message || ""} onChange={(e) => set("adminAway", { ...f.adminAway, message: e.target.value })} /></Field>
      <div className="row">
        <Field label={t("แจ้งได้ต่อคนต่อวัน (เรื่อง)")}><input className="input" type="number" min={1} value={f.dailyCaseLimit} onChange={(e) => set("dailyCaseLimit", +e.target.value)} /></Field>
        <Field label={t("เวลาส่งข้อมูลเพิ่ม (วัน)")}><input className="input" type="number" min={1} value={f.infoDeadlineDays} onChange={(e) => set("infoDeadlineDays", +e.target.value)} /></Field>
        <Field label={t("เก็บข้อมูลหลังปิดเรื่อง (วัน)")}><input className="input" type="number" min={30} value={f.retentionDays} onChange={(e) => set("retentionDays", +e.target.value)} /></Field>
      </div>
      <Field label={t("ข้อความสำเร็จรูปตอนปิดเรื่อง (บรรทัดละ 1 ข้อความ)")}><textarea className="textarea" value={f.templates} onChange={(e) => set("templates", e.target.value)} /></Field>
      <Field label={t("เบอร์ประจำหอพัก (รูปแบบ 9A=02-791-6000 ต่อ 2846 บรรทัดละหอ)")}>
        <textarea className="textarea" value={Object.entries(f.dormContacts || {}).map(([k, v]) => `${k}=${v}`).join("\n")} onChange={(e) => set("dormContacts", Object.fromEntries(e.target.value.split("\n").map((l) => l.split("=")).filter((p) => p[0]?.trim() && p[1]).map(([k, v]) => [k.trim(), v.trim()])))} />
      </Field>
      <button className="btn primary" onClick={() => save("settings", "public", { adminAway: f.adminAway, dailyCaseLimit: f.dailyCaseLimit, infoDeadlineDays: f.infoDeadlineDays, retentionDays: f.retentionDays, dormContacts: f.dormContacts, doneTemplates: f.templates.split("\n").map((t) => t.trim()).filter(Boolean) })}>{t("บันทึก")}</button>
    </div>
  );
}

function SimpleTable({ name, seed, cols, blank }) {
  const { rows, seeded, loading } = useAllReference(name, seed); const save = useSave();
  const [draft, setDraft] = useState({});
  if (loading) return <Spinner />;
  const val = (r, k) => (draft[r.id]?.[k] ?? r[k] ?? "");
  const change = (id, k, v) => setDraft((d) => ({ ...d, [id]: { ...d[id], [k]: v } }));
  const cast = (r) => Object.fromEntries(cols.map(([k, , ty]) => [k, ty === "number" ? Number(val(r, k)) : String(val(r, k))]));
  return (
    <div className="stack">
      {!seeded && <div className="warn-box">{t("ยังใช้ข้อมูลตั้งต้นในโค้ด กด \"นำเข้าข้อมูลตั้งต้น\" ในแท็บข้อมูลระบบก่อน แล้วจึงแก้ไขได้")}</div>}
      {rows.map((r) => (
        <div key={r.id} className={`edit-row ${cols.length >= 5 ? "cols-6" : "cols-5"}`}>
          {cols.map(([k, label, ty]) => <div key={k}><label className="mini">{t(label)}</label><input className="input" type={ty} step="any" value={val(r, k)} onChange={(e) => change(r.id, k, e.target.value)} /></div>)}
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={(draft[r.id]?.active ?? r.active) !== false} onChange={(e) => change(r.id, "active", e.target.checked)} />{t("ใช้งาน")}</label>
            <button className="btn small primary" disabled={!seeded || !draft[r.id]} onClick={async () => { if (await save(name, r.id, { ...r, ...cast(r), active: (draft[r.id]?.active ?? r.active) !== false })) setDraft((d) => { const n = { ...d }; delete n[r.id]; return n; }); }}>{t("บันทึก")}</button>
          </div>
        </div>
      ))}
      <button className="btn" disabled={!seeded} onClick={() => save(name, null, { ...blank, sort: rows.length, active: true }, t("เพิ่มแถวใหม่แล้ว แก้ข้อมูลแล้วกดบันทึก"))}><Plus size={18} /> {t("เพิ่ม")}</button>
    </div>
  );
}

function Categories() {
  const { rows, seeded, loading } = useAllReference("categories", SEED_CATEGORIES); const save = useSave();
  const [open, setOpen] = useState(null); const [edit, setEdit] = useState(null);
  if (loading) return <Spinner />;
  const start = (c) => { setOpen(c.id); setEdit(JSON.parse(JSON.stringify(c))); };
  return (
    <div className="stack">
      {!seeded && <div className="warn-box">{t("กด \"นำเข้าข้อมูลตั้งต้น\" ในแท็บข้อมูลระบบก่อนแก้ไขหมวด")}</div>}
      {rows.map((c) => (
        <div key={c.id} className="panel tight">
          <div className="row between"><b>{t(c.name)}</b><span className="row small">{c.active === false && <span className="badge muted plain">{t("ปิดใช้")}</span>}{!c.publicVisible && <span className="badge muted plain">{t("ไม่สาธารณะ")}</span>}<button className="btn small" disabled={!seeded} onClick={() => (open === c.id ? setOpen(null) : start(c))}>{open === c.id ? t("ปิด") : t("แก้ไข")}</button></span></div>
          {open === c.id && edit && (
            <div className="stack" style={{ marginTop: 10 }}>
              <Field label={t("ชื่อหมวด")}><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <label className="check"><input type="checkbox" checked={edit.publicVisible} onChange={(e) => setEdit({ ...edit, publicVisible: e.target.checked })} /><span>{t("แสดงในรายการสาธารณะ")}</span></label>
              <label className="check"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /><span>{t("เปิดใช้หมวดนี้")}</span></label>
              <b>{t("รายการย่อย")}</b>
              {edit.subcategories.map((s, i) => (
                <div key={s.id} className="edit-row cols-5">
                  <div><label className="mini">{t("ชื่อ")}</label><input className="input" value={s.name} onChange={(e) => { const x = [...edit.subcategories]; x[i] = { ...s, name: e.target.value }; setEdit({ ...edit, subcategories: x }); }} /></div>
                  <div><label className="mini">{t("ความเร่งด่วน")}</label><select className="select" value={s.defaultPriority} onChange={(e) => { const x = [...edit.subcategories]; x[i] = { ...s, defaultPriority: e.target.value, isUrgent: e.target.value === "urgent" }; setEdit({ ...edit, subcategories: x }); }}>{Object.entries(PRIORITY).map(([k, p]) => <option key={k} value={k}>{t(p.label)}</option>)}</select></div>
                  <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={Boolean(s.callOnly)} onChange={(e) => { const x = [...edit.subcategories]; x[i] = { ...s, callOnly: e.target.checked }; setEdit({ ...edit, subcategories: x }); }} />{t("ให้โทรแทนแจ้ง")}</label>
                  <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={s.active !== false} onChange={(e) => { const x = [...edit.subcategories]; x[i] = { ...s, active: e.target.checked }; setEdit({ ...edit, subcategories: x }); }} />{t("ใช้งาน")}</label>
                  <span />
                </div>
              ))}
              <button className="btn small" onClick={() => setEdit({ ...edit, subcategories: [...edit.subcategories, { id: `s${Date.now().toString(36)}`, name: t("รายการใหม่"), defaultPriority: "normal", isUrgent: false, callOnly: false, active: true }] })}><Plus size={16} /> {t("เพิ่มรายการย่อย")}</button>
              <button className="btn primary" onClick={async () => { if (await save("categories", c.id, edit)) setOpen(null); }}>{t("บันทึกหมวด")}</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function DataTools() {
  const s = useSession(); const settings = useSettings(); const toast = useToast();
  const [busy, setBusy] = useState("");
  const run = (key, fn, msg) => async () => { setBusy(key); try { const r = await fn(); toast(msg(r)); } catch (e) { toast(errorMessage(e), { error: true }); } finally { setBusy(""); } };
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <div className="panel stack">
        <h3><Database size={18} style={{ verticalAlign: -3 }} /> {t("นำเข้าข้อมูลตั้งต้น")}</h3>
        <p className="small muted" style={{ margin: 0 }}>{t("เขียนหมวด อาคาร จุดนอกอาคาร เบอร์โทรด่วน และค่าตั้งเริ่มต้นลงฐานข้อมูล ทำครั้งแรกครั้งเดียว ถ้ากดซ้ำจะเขียนทับค่าที่แก้ไว้")}</p>
        <button className="btn primary" disabled={!!busy} onClick={() => { if (confirm(t("นำเข้าข้อมูลตั้งต้น? ค่าที่แก้ไว้จะถูกเขียนทับ"))) run("seed", () => importSeed(s.user.uid), () => t("นำเข้าข้อมูลตั้งต้นแล้ว"))(); }}>{busy === "seed" ? t("กำลังนำเข้า…") : t("นำเข้าข้อมูลตั้งต้น")}</button>
      </div>
      <div className="panel stack">
        <h3><Database size={18} style={{ verticalAlign: -3 }} /> {t("สร้างสรุปสำหรับผู้เยี่ยมชมใหม่")}</h3>
        <p className="small muted" style={{ margin: 0 }}>{t("ระบบทำให้อัตโนมัติครั้งเดียวเมื่อผู้ดูแลระบบเปิดแอปหลังอัปเดต ถ้าหน้าผู้เยี่ยมชมไม่เห็นเรื่องเก่า กดเองได้ที่นี่")}</p>
        <button className="btn" disabled={!!busy} onClick={run("summary", () => rebuildSummaries(s.user.uid), (n) => t("สร้างสรุปแล้ว {n} เรื่อง", { n }))}>{t("สร้างใหม่")}</button>
      </div>
      <div className="panel stack">
        <h3><TimerOff size={18} style={{ verticalAlign: -3 }} /> {t("ปิดเรื่องที่หมดเวลารอข้อมูล")}</h3>
        <p className="small muted" style={{ margin: 0 }}>{t("ระบบทำให้อัตโนมัติทุกครั้งที่ผู้ดูแลระบบเปิดแอป กดเองได้ที่นี่")}</p>
        <button className="btn" disabled={!!busy} onClick={run("expire", () => expireOverdueInfo(s.user.uid, settings), (n) => t("ปิดแล้ว {n} เรื่อง", { n }))}>{t("ตรวจและปิด")}</button>
      </div>
      <div className="panel stack">
        <h3><Trash2 size={18} style={{ verticalAlign: -3 }} /> {t("ลบข้อมูลที่ครบกำหนด")}</h3>
        <p className="small muted" style={{ margin: 0 }}>{t("ลบข้อมูลส่วนตัว รูป และข้อความ ของเรื่องที่ปิดเกิน {n} วัน เก็บไว้เฉพาะสถิติ (ทำครั้งละ 40 เรื่อง ควรกดเดือนละครั้ง)", { n: settings.retentionDays })}</p>
        <button className="btn danger" disabled={!!busy} onClick={() => { if (confirm(t("ลบข้อมูลที่ครบกำหนด? ย้อนกลับไม่ได้"))) run("purge", () => purgeExpired(s.user.uid, settings), (n) => t("ลบข้อมูลแล้ว {n} เรื่อง", { n }))(); }}>{busy === "purge" ? t("กำลังลบ…") : t("ลบข้อมูลที่ครบกำหนด")}</button>
      </div>
    </div>
  );
}
