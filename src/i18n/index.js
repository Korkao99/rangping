import app from "./en/app";
import user from "./en/user";
import report from "./en/report";
import board from "./en/board";
import admin from "./en/admin";
import seed from "./en/seed";
import extra from "./en/extra";

// พจนานุกรมไทย → อังกฤษ (คีย์คือข้อความไทยต้นฉบับ) · ไม่พบคีย์จะแสดงข้อความไทยเดิม
export const EN = { ...app, ...user, ...report, ...board, ...admin, ...seed, ...extra };
