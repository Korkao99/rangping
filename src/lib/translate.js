// ตัวแปลข้อความแบบบริสุทธิ์ (ไม่พึ่ง React/เบราว์เซอร์ เพื่อให้ทดสอบได้) · คีย์พจนานุกรมคือข้อความไทยต้นฉบับ
export function translate(s, lang, dict, vars) {
  if (typeof s !== "string") return s;
  // ใช้ Object.hasOwn: ข้อความอย่าง "constructor" ต้องไม่ไปดึงฟังก์ชันจาก Object.prototype
  let out = lang === "en" && Object.hasOwn(dict, s) ? dict[s] : s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(vars, k) && vars[k] != null ? vars[k] : m));
  return out;
}
