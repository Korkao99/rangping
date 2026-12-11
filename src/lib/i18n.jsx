import React, { Fragment, useState } from "react";
import { Languages } from "lucide-react";
import { EN } from "../i18n";

// ภาษาเก็บในตัวแปรโมดูล + localStorage · เปลี่ยนภาษาแล้ว remount ทั้งแอป (key) ทุกคอมโพเนนต์จึงเรียก t() ใหม่เอง
const KEY = "rp_lang";
const read = () => { try { return localStorage.getItem(KEY) === "en" ? "en" : "th"; } catch { return "th"; } };
let lang = read();
let rerender = () => {};
if (typeof document !== "undefined") document.documentElement.lang = lang;

export const getLang = () => lang;
export const dateLocale = () => (lang === "en" ? "en-GB" : "th-TH");

// t("ข้อความไทย") หรือ t("แจ้งแล้ว {n} คน", { n }) · ข้อความไทยต้นฉบับเป็นคีย์
export function t(s, vars) {
  if (typeof s !== "string") return s;
  let out = lang === "en" ? (EN[s] ?? s) : s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return out;
}

export function setLang(next) {
  if (next === lang) return;
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* ใช้ได้โดยไม่จำค่า */ }
  document.documentElement.lang = next;
  rerender();
}

export function LangRoot({ children }) {
  const [, setN] = useState(0);
  rerender = () => setN((n) => n + 1);
  return <Fragment key={lang}>{children}</Fragment>;
}

export function LangToggle() {
  const en = lang === "en";
  return (
    <button type="button" className="icon-btn lang-btn" onClick={() => setLang(en ? "th" : "en")}
      aria-label={en ? "เปลี่ยนเป็นภาษาไทย / Switch to Thai" : "Switch to English / เปลี่ยนเป็นภาษาอังกฤษ"} title={en ? "ไทย" : "English"}>
      <Languages size={20} /><span>{en ? "EN" : "TH"}</span>
    </button>
  );
}
