import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { t } from "../lib/i18n";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { Camera, X, MailCheck, ThumbsUp, Check, Phone } from "lucide-react";
import { db, auth } from "../lib/firebase";
import { useSession } from "../lib/session";
import { useLiveDoc, useLookups, useSettings } from "../lib/data";
import { createCase, errorMessage, resendVerification, savePhone, setVote } from "../lib/api";
import { prepareImage } from "../lib/image";
import { clearDraft, loadDraft, saveDraft } from "../lib/draft";
import { DESCRIPTION_MAX, LAST_PLACE_KEY, MAX_FILES, MAX_ITEMS, PHONE_RE } from "../lib/constants";
import { OPEN_STATUSES, caseCode } from "../lib/status";
import { CatIcon, Field, Spinner, StatusBadge, useEmergencySheet, useToast } from "../components/ui";
import CampusMap from "../components/CampusMap";

const emptyForm = { categoryId: "", items: [], location: { mode: "building" }, description: "", images: [] };

export default function ReportPage() {
  const s = useSession();
  const nav = useNavigate();
  const toast = useToast();
  const showEmergency = useEmergencySheet();
  const lookups = useLookups();
  const settings = useSettings();
  const [form, setForm] = useState(() => loadDraft(s.user.uid) || emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [imgBusy, setImgBusy] = useState(false);
  const [similar, setSimilar] = useState(null);
  const [bSearch, setBSearch] = useState("");
  const warnedUrgent = useRef(false);
  const restored = useRef(Boolean(loadDraft(s.user.uid)));

  const category = lookups.cat[form.categoryId];
  const lastPlace = useMemo(() => { try { return JSON.parse(localStorage.getItem(LAST_PLACE_KEY) || "null"); } catch { return null; } }, []);
  const needsVerify = auth.currentUser?.providerData.some((p) => p.providerId === "password") && !s.emailVerified;
  const profileDoc = useLiveDoc(["users", s.user.uid, "private", "profile"], [s.user.uid]);

  // บันทึก draft ทุกครั้งที่ฟอร์มเปลี่ยน และก่อนหมดเวลาเข้าสู่ระบบ (AC-27)
  useEffect(() => {
    const t = setTimeout(() => { if (form !== emptyForm) saveDraft(s.user.uid, form); }, 800);
    return () => clearTimeout(t);
  }, [form, s.user.uid]);
  useEffect(() => {
    const h = () => saveDraft(s.user.uid, form);
    window.addEventListener("rp:session-expiring", h);
    return () => window.removeEventListener("rp:session-expiring", h);
  }, [form, s.user.uid]);
  useEffect(() => { if (restored.current) { toast(t("กู้คืนข้อมูลที่กรอกค้างไว้แล้ว"), { action: { label: t("เริ่มใหม่"), run: () => { clearDraft(); setForm(emptyForm); } } }); restored.current = false; } }, [toast]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setLoc = (patch) => setForm((f) => ({ ...f, location: { ...f.location, ...patch } }));

  // เลื่อนลงไปหัวข้อถัดไปเอง (รอให้หัวข้อใหม่แสดงก่อน) · ผู้ใช้ที่ปิดแอนิเมชันในเครื่องจะเลื่อนทันที
  const scrollToStep = (id) => setTimeout(() => {
    const el = document.getElementById(id)?.closest("section");
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, 80);
  // กดหมวดเดิมอีกครั้ง = ยกเลิกการเลือก (ล้างรายการย่อยที่เลือกไว้ด้วย) · เลือกหมวดใหม่แล้วเลื่อนไปเลือกรายการย่อย
  const pickCategory = (id) => {
    setSimilar(null);
    if (form.categoryId === id) { set({ categoryId: "", items: [] }); return; }
    set({ categoryId: id, items: [] });
    scrollToStep("s2");
  };
  const toggleItem = (sub) => {
    if (sub.callOnly) { showEmergency(t("เรื่องนี้ต้องโทรแจ้งทันที ไม่ต้องแจ้งในระบบ")); return; }
    const on = form.items.some((i) => i.subcategoryId === sub.id);
    if (!on && sub.isUrgent && !warnedUrgent.current) { warnedUrgent.current = true; showEmergency(t("เหตุด่วน: ถ้ามีอันตรายต่อคน โทรก่อน แล้วค่อยแจ้งในระบบ")); }
    if (!on && form.items.length >= MAX_ITEMS) return;
    set({ items: on ? form.items.filter((i) => i.subcategoryId !== sub.id) : [...form.items, { subcategoryId: sub.id }] });
    setSimilar(null);
  };
  const setOther = (text) => set({ items: form.items.map((i) => (i.subcategoryId === "other" ? { ...i, otherText: text } : i)) });

  const building = lookups.bld[form.location.buildingId];
  const floors = building ? Array.from({ length: building.floors || 1 }, (_, i) => String(i + 1)) : [];
  const buildingsShown = lookups.buildings.filter((b) => !bSearch || `${b.code} ${b.name}`.toLowerCase().includes(bSearch.toLowerCase()));
  const point = lookups.loc[form.location.locationPointId];

  const locationValid = form.location.mode === "building"
    ? Boolean(form.location.buildingId && form.location.floor)
    : Boolean(form.location.locationPointId && (form.location.locationPointId !== "pin" || form.location.lat));
  const needsZone = Boolean(point?.name?.includes("ระบุโซน"));
  const zoneValid = !needsZone || Boolean(form.location.placeNote?.trim());
  const otherValid = !form.items.some((i) => i.subcategoryId === "other") || form.items.find((i) => i.subcategoryId === "other")?.otherText?.trim();
  const prevLocationValid = useRef(locationValid);
  useEffect(() => {
    if (!prevLocationValid.current && locationValid) scrollToStep("s4");
    prevLocationValid.current = locationValid;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationValid]);
  const canSubmit = category && form.items.length > 0 && locationValid && otherValid && zoneValid && !busy && !imgBusy;

  const addFiles = async (files) => {
    setImgBusy(true); setError("");
    try {
      const room = MAX_FILES - form.images.length;
      const out = [];
      for (const f of [...files].slice(0, room)) out.push(await prepareImage(f));
      setForm((x) => ({ ...x, images: [...x.images, ...out] }));
    } catch (e) { setError(e.message); } finally { setImgBusy(false); }
  };

  const findSimilar = async () => {
    if (form.location.mode !== "building") return [];
    const snap = await getDocs(query(collection(db, "cases"), where("publicVisible", "==", true), where("hidden", "==", false),
      where("location.buildingId", "==", form.location.buildingId), where("status", "in", OPEN_STATUSES), limit(30)));
    const subs = new Set(form.items.map((i) => i.subcategoryId));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((c) => c.categoryId === form.categoryId && c.location?.floor === form.location.floor && c.items?.some((i) => subs.has(i.subcategoryId)))
      .slice(0, 3);
  };

  const submit = async (force = false) => {
    setError("");
    if (!force) {
      try { const found = await findSimilar(); if (found.length) { setSimilar(found); return; } } catch { /* ข้ามการตรวจถ้าค้นไม่ได้ */ }
    }
    setBusy(true);
    try {
      const loc = form.location.mode === "building"
        ? { buildingId: form.location.buildingId, floor: form.location.floor, roomText: form.location.roomText, placeNote: form.location.placeNote }
        : { locationPointId: form.location.locationPointId, placeNote: form.location.placeNote, lat: form.location.lat, lng: form.location.lng };
      const id = await createCase({ uid: s.user.uid, form: { ...form, location: loc }, images: form.images, category, settings });
      localStorage.setItem(LAST_PLACE_KEY, JSON.stringify(form.location));
      clearDraft();
      toast(t("ส่งเรื่อง {code} แล้ว", { code: caseCode(id) }));
      nav(`/cases/${id}`, { replace: true });
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  const voteInstead = async (c) => {
    try { await setVote(s.user.uid, c.id, true); clearDraft(); toast(t("กด +1 แล้ว เราจะแจ้งเมื่อมีความคืบหน้า")); nav(`/cases/${c.id}`); }
    catch (e) { setError(errorMessage(e)); }
  };

  if (needsVerify) return <VerifyPrompt onRefresh={s.refresh} />;
  if (profileDoc.loading) return <Spinner />;
  // ผู้ใช้ใหม่ยังไม่มีเบอร์มือถือ: ขอครั้งเดียวก่อนแจ้งเรื่องครั้งแรก (ฟอร์มที่กรอกค้างยังอยู่)
  if (!profileDoc.error && !profileDoc.data?.phone) return <PhonePrompt user={s.user} />;

  return (
    <div className="stack" style={{ maxWidth: 760, margin: "0 auto" }}>
      <h1>{t("แจ้งปัญหา")}</h1>

      <section className={`step ${category ? "done-step" : ""}`} aria-labelledby="s1">
        <h2 id="s1"><span className="n">{category ? <Check size={16} /> : 1}</span>{t("ปัญหาเกี่ยวกับอะไร")}</h2>
        <div className="cat-grid">
          {lookups.categories.map((c) => (
            <button key={c.id} type="button" className={`cat-card ${form.categoryId === c.id ? "on" : ""}`} onClick={() => pickCategory(c.id)} aria-pressed={form.categoryId === c.id}>
              <CatIcon name={c.icon} size={24} />{t(c.name)}
            </button>
          ))}
        </div>
      </section>

      {category && (
        <section className={`step ${form.items.length ? "done-step" : ""}`} aria-labelledby="s2">
          <h2 id="s2"><span className="n">{form.items.length ? <Check size={16} /> : 2}</span>{t("เลือกได้มากกว่า 1 ข้อ")}</h2>
          {category.helpText && <p className="small muted">{t(category.helpText)}</p>}
          <div className="stack" style={{ gap: 6 }}>
            {category.subcategories.filter((x) => x.active !== false).map((sub) => {
              const on = form.items.some((i) => i.subcategoryId === sub.id);
              return (
                <label key={sub.id} className={`check ${on ? "on" : ""}`}>
                  <input type="checkbox" checked={on} onChange={() => toggleItem(sub)} />
                  <span>{t(sub.name)}</span>
                  {sub.callOnly ? <span className="badge urgent plain tag">{t("โทรแจ้ง")}</span> : sub.isUrgent ? <span className="badge urgent plain tag">{t("⚠ ด่วน")}</span> : null}
                </label>
              );
            })}
          </div>
          {form.items.some((i) => i.subcategoryId === "other") && (
            <Field label={t("ระบุปัญหา")}><input className="input" value={form.items.find((i) => i.subcategoryId === "other")?.otherText || ""} onChange={(e) => setOther(e.target.value)} maxLength={200} /></Field>
          )}
          {form.items.length > 0 && <button type="button" className="btn primary block" style={{ marginTop: 12 }} onClick={() => scrollToStep("s3")}>{t("ถัดไป: เลือกสถานที่")}</button>}
        </section>
      )}

      {form.items.length > 0 && (
        <section className={`step ${locationValid ? "done-step" : ""}`} aria-labelledby="s3">
          <h2 id="s3"><span className="n">{locationValid ? <Check size={16} /> : 3}</span>{t("อยู่ที่ไหน")}</h2>
          {lastPlace && !form.location.buildingId && !form.location.locationPointId && (
            <button type="button" className="btn block" style={{ marginBottom: 10, justifyContent: "flex-start" }} onClick={() => set({ location: lastPlace })}>
              {t("ที่ล่าสุด: {place}", { place: lookups.placeText(lastPlace) })}
            </button>
          )}
          <div className="seg" style={{ marginBottom: 12 }}>
            <button type="button" className={form.location.mode === "building" ? "on" : ""} onClick={() => set({ location: { mode: "building" } })}>{t("ในอาคาร")}</button>
            <button type="button" className={form.location.mode === "outside" ? "on" : ""} onClick={() => set({ location: { mode: "outside" } })}>{t("นอกอาคาร")}</button>
          </div>
          {form.location.mode === "building" ? (
            <div className="stack">
              <input className="input" placeholder={t("ค้นหาอาคาร เช่น 11 หรือ หอสมุด")} value={bSearch} onChange={(e) => setBSearch(e.target.value)} aria-label={t("ค้นหาอาคาร")} />
              <div className="pill-grid" role="group" aria-label={t("อาคาร")}>
                {buildingsShown.length === 0 && <p className="small muted" style={{ gridColumn: "1 / -1", margin: 0 }}>{t("ไม่พบอาคาร")} <button type="button" className="btn small ghost" onClick={() => setBSearch("")}>{t("ล้างคำค้น")}</button></p>}
                {buildingsShown.map((b) => <button type="button" key={b.id} className={form.location.buildingId === b.id ? "on" : ""} onClick={() => setLoc({ buildingId: b.id, floor: "" })} title={t(b.name)}>{b.code}</button>)}
              </div>
              {building && <p className="small muted" style={{ margin: 0 }}>{t("อาคาร {code}", { code: building.code })} · {t(building.name)}</p>}
              {building && settings.dormContacts?.[building.code] && <div className="info-box small">{t("ติดต่อหอ {code}: {contact}", { code: building.code, contact: settings.dormContacts[building.code] })}</div>}
              {building && (
                <>
                  <div className="field"><span className="label">{t("ชั้น")}</span>
                    <div className="pill-grid" role="group" aria-label={t("ชั้น")}>
                      {floors.map((f) => <button type="button" key={f} className={form.location.floor === f ? "on" : ""} onClick={() => setLoc({ floor: f })}>{f}</button>)}
                      <button type="button" className={form.location.floor === "all" ? "on" : ""} onClick={() => setLoc({ floor: "all" })} style={{ gridColumn: "span 2" }}>{t("ทั้งอาคาร")}</button>
                      <button type="button" className={form.location.floor === "outside" ? "on" : ""} onClick={() => setLoc({ floor: "outside" })} style={{ gridColumn: "span 2" }}>{t("ภายนอกอาคาร")}</button>
                    </div>
                  </div>
                  <Field label={t("เลขห้อง (ถ้ามี)")}><input className="input" value={form.location.roomText || ""} onChange={(e) => setLoc({ roomText: e.target.value })} maxLength={30} placeholder={t("เช่น 305")} /></Field>
                </>
              )}
            </div>
          ) : (
            <div className="stack">
              <div className="pill-grid wide" role="group" aria-label={t("จุดนอกอาคาร")}>
                {lookups.locations.map((l) => <button type="button" key={l.id} className={form.location.locationPointId === l.id ? "on" : ""} onClick={() => setLoc({ locationPointId: l.id, lat: undefined, lng: undefined })}>{t(l.name)}</button>)}
              </div>
              {point?.id === "pin" && <><p className="small muted" style={{ margin: 0 }}>{t("แตะบนแผนที่ตรงจุดที่พบปัญหา")}</p><CampusMap short onPick={(p) => setLoc(p)} pick={form.location.lat ? { lat: form.location.lat, lng: form.location.lng } : null} /></>}
            </div>
          )}
          {(building || point) && <Field label={needsZone ? t("ระบุโซน (จำเป็น)") : t("รายละเอียดสถานที่ (ถ้ามี)")}><input className="input" value={form.location.placeNote || ""} onChange={(e) => setLoc({ placeNote: e.target.value })} maxLength={120} placeholder={needsZone ? t("เช่น โซน B ด้านหลังอาคาร 11") : t("เช่น ห้องน้ำหญิงฝั่งลิฟต์")} /></Field>}
        </section>
      )}

      {locationValid && form.items.length > 0 && (
        <section className="step" aria-labelledby="s4">
          <h2 id="s4"><span className="n">4</span>{t("รายละเอียดและรูป (ไม่บังคับ)")}</h2>
          <Field label={t("อธิบายเพิ่มเติม")} hint={`${form.description.length}/${DESCRIPTION_MAX}`}>
            <textarea className="textarea" value={form.description} onChange={(e) => set({ description: e.target.value.slice(0, DESCRIPTION_MAX) })} />
          </Field>
          <div className="field" style={{ marginTop: 12 }}><span className="label">{t("รูป ({n}/{max})", { n: form.images.length, max: MAX_FILES })}</span>
            <div className="photos">
              {form.images.map((img, i) => (
                <div className="ph" key={i}><img src={img.thumb} alt={t("รูปที่ {n}", { n: i + 1 })} /><button type="button" aria-label={t("ลบรูป")} onClick={() => set({ images: form.images.filter((_, j) => j !== i) })}><X size={16} /></button></div>
              ))}
              {form.images.length < MAX_FILES && (
                <label className="add">{imgBusy ? t("กำลังย่อรูป…") : <span><Camera size={24} style={{ margin: "0 auto" }} />{t("ถ่าย/เลือกรูป")}</span>}
                  <input type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                </label>
              )}
            </div>
            <div className="hint">{t("ระบบลบข้อมูลตำแหน่งที่ติดมากับรูปให้อัตโนมัติ")}</div>
          </div>
        </section>
      )}

      {similar && (
        <section className="step" aria-live="polite" style={{ borderColor: "var(--signal)" }}>
          <h2>{t("มีคนแจ้งเรื่องคล้ายกันแล้ว")}</h2>
          <p className="muted">{t("กด +1 เรื่องเดิมแทน จะได้รับแจ้งความคืบหน้าเหมือนกัน และช่วยให้เรื่องถูกเห็นเร็วขึ้น")}</p>
          <div className="stack">
            {similar.map((c) => (
              <div key={c.id} className="panel tight row between">
                <div className="grow"><StatusBadge status={c.status} /><div style={{ fontWeight: 600, marginTop: 4 }}>{(c.items || []).map((i) => lookups.sub(c.categoryId, i.subcategoryId)?.name).filter(Boolean).map((n) => t(n)).join(", ")}</div><div className="small muted">{lookups.placeText(c.location)} · {caseCode(c.id)}</div></div>
                <button className="btn signal small" onClick={() => voteInstead(c)}><ThumbsUp size={16} /> {t("+1 เรื่องนี้แทน")}</button>
              </div>
            ))}
          </div>
          <button className="btn block" style={{ marginTop: 10 }} onClick={() => submit(true)} disabled={busy}>{t("ส่งเป็นเรื่องใหม่")}</button>
        </section>
      )}

      {error && <div className="error-box" role="alert">{error}</div>}
      {!similar && (
        <div className="sticky-submit">
          <button className="btn primary block" disabled={!canSubmit} onClick={() => submit(false)}>{busy ? t("กำลังส่ง…") : t("ส่งเรื่อง")}</button>
          {!canSubmit && !busy && <p className="small muted center" style={{ margin: "6px 0 0", background: "var(--paper)" }}>{!category ? t("เลือกหมวดปัญหา") : !form.items.length ? t("เลือกอย่างน้อย 1 ข้อ") : !otherValid ? t("ระบุปัญหาในช่อง อื่น ๆ") : !locationValid ? t("เลือกสถานที่และชั้น") : ""}</p>}
        </div>
      )}
    </div>
  );
}

function VerifyPrompt({ onRefresh }) {
  const [msg, setMsg] = useState("");
  return (
    <div style={{ maxWidth: 560, margin: "0 auto" }}><div className="panel stack center">
      <MailCheck size={44} style={{ margin: "0 auto", color: "var(--route)" }} />
      <h1>{t("ยืนยันอีเมลก่อนแจ้งเรื่อง")}</h1>
      <p className="muted">{t("เราส่งลิงก์ยืนยันไปที่อีเมลของคุณแล้ว กดลิงก์ในอีเมล แล้วกลับมากดปุ่มด้านล่าง")}</p>
      <button className="btn primary block" onClick={async () => { await onRefresh(); setMsg(auth.currentUser?.emailVerified ? "" : t("ยังไม่พบการยืนยัน ลองตรวจกล่องจดหมายขยะ")); }}>{t("ยืนยันแล้ว ไปต่อ")}</button>
      <button className="btn block" onClick={async () => { try { await resendVerification(); setMsg(t("ส่งอีเมลยืนยันใหม่แล้ว")); } catch (e) { setMsg(errorMessage(e)); } }}>{t("ส่งอีเมลยืนยันอีกครั้ง")}</button>
      {msg && <div className="info-box">{msg}</div>}
    </div></div>
  );
}

function PhonePrompt({ user }) {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError("");
    const p = phone.replace(/\D/g, "");
    if (!p) return setError(t("กรุณากรอกเบอร์มือถือ"));
    if (!PHONE_RE.test(p)) return setError(t("เบอร์มือถือต้องมี 10 หลัก ขึ้นต้นด้วย 06, 08 หรือ 09 เช่น 0812345678"));
    setBusy(true);
    try { await savePhone(user, p); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <div style={{ maxWidth: 560, margin: "0 auto" }}>
      <form className="panel stack" onSubmit={submit}>
        <div className="center"><Phone size={44} style={{ color: "var(--route)" }} /></div>
        <h1 className="center">{t("ขอเบอร์มือถือก่อนแจ้งเรื่องครั้งแรก")}</h1>
        <p className="muted center">{t("ผู้ดูแลระบบใช้ติดต่อกลับเรื่องที่คุณแจ้ง ผู้แจ้งคนอื่นจะไม่เห็นเบอร์นี้ ถามครั้งเดียว")}</p>
        <Field label={t("เบอร์มือถือ")} hint={t("เช่น 0812345678")}><input className="input" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        {error && <div className="error-box" role="alert">{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? t("กำลังบันทึก…") : t("บันทึกและไปต่อ")}</button>
      </form>
    </div>
  );
}
