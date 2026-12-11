import { t } from "./i18n";
import { IMAGE_MAX_SIDE, THUMB_MAX_SIDE, IMAGE_MAX_CHARS } from "./constants";

// ย่อและเข้ารหัสภาพใหม่ด้วย canvas — การวาดลง canvas ทิ้งข้อมูล EXIF/GPS ทั้งหมด (AC-4)
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t("เปิดไฟล์ภาพนี้ไม่ได้ ลองถ่ายใหม่หรือเลือกภาพ JPG/PNG"))); };
    img.src = url;
  });
}

function render(img, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return { data: canvas.toDataURL("image/jpeg", quality), width: w, height: h };
}

export async function prepareImage(file) {
  if (!file.type.startsWith("image/")) throw new Error(t("แนบได้เฉพาะไฟล์ภาพ"));
  const img = await loadImage(file);
  let side = IMAGE_MAX_SIDE, q = 0.82, out = render(img, side, q);
  while (out.data.length > IMAGE_MAX_CHARS && (q > 0.45 || side > 640)) {
    if (q > 0.45) q -= 0.1; else side = Math.round(side * 0.8);
    out = render(img, side, q);
  }
  if (out.data.length > IMAGE_MAX_CHARS) throw new Error(t("ภาพมีขนาดใหญ่เกินไป"));
  let thumb = render(img, THUMB_MAX_SIDE, 0.7);
  if (thumb.data.length > 55000) thumb = render(img, 220, 0.6);
  return { data: out.data, thumb: thumb.data, width: out.width, height: out.height };
}
