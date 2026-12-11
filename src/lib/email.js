// อีเมลแจ้งเตือน (ไม่บังคับ) — แพ็กเกจ Spark ส่งอีเมลเองไม่ได้ จึงใช้ EmailJS ส่งจากเบราว์เซอร์
// ตั้งค่า VITE_EMAILJS_SERVICE_ID / VITE_EMAILJS_TEMPLATE_ID / VITE_EMAILJS_PUBLIC_KEY
// ถ้าไม่ได้ตั้ง ระบบใช้แจ้งเตือนในระบบอย่างเดียว
const env = import.meta.env;
export const emailEnabled = Boolean(env.VITE_EMAILJS_SERVICE_ID && env.VITE_EMAILJS_TEMPLATE_ID && env.VITE_EMAILJS_PUBLIC_KEY);

export async function sendEmail({ to, subject, message, link }) {
  if (!emailEnabled || !to) return false;
  try {
    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: env.VITE_EMAILJS_SERVICE_ID,
        template_id: env.VITE_EMAILJS_TEMPLATE_ID,
        user_id: env.VITE_EMAILJS_PUBLIC_KEY,
        template_params: { to_email: to, subject, message, link: link ? location.origin + link : location.origin },
      }),
    });
    return res.ok;
  } catch {
    return false; // ส่งไม่สำเร็จไม่กระทบการทำงานหลัก แจ้งเตือนในระบบยังอยู่
  }
}
