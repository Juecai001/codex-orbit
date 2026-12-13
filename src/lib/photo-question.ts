// Normalized in the orientation currently shown, independent of display density.
export type Bounds = { left: number; top: number; right: number; bottom: number };
export type Grip = "nw" | "ne" | "sw" | "se" | "move";
export const wholePicture = (): Bounds => ({ left: 0, top: 0, right: 1, bottom: 1 });
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

export function adjustCrop(start: Bounds, grip: Grip, dx: number, dy: number, width: number, height: number): Bounds {
  const { left, top, right, bottom } = start;
  if (grip === "move") {
    const x = clamp(dx, -left, 1 - right);
    const y = clamp(dy, -top, 1 - bottom);
    return { left: left+x, right: right+x, top: top+y, bottom: bottom+y };
  }
  const minX = Math.min(right - left, 0.4, 36 / width);
  const minY = Math.min(bottom - top, 0.4, 36 / height);
  return {
    left: grip.endsWith("w") ? clamp(left+dx, 0, right-minX) : left,
    right: grip.endsWith("e") ? clamp(right+dx, left+minX, 1) : right,
    top: grip.startsWith("n") ? clamp(top+dy, 0, bottom-minY) : top,
    bottom: grip.startsWith("s") ? clamp(bottom+dy, top+minY, 1) : bottom
  };
}

export function rotateCrop(b: Bounds): Bounds {
  return { left: 1-b.bottom, top: b.left, right: 1-b.top, bottom: b.right };
}

export const explanations = {
  steps: { label: "详细讲解", instruction: "请先给出答案，再分步讲清思路、依据和易错点，最后简短验算或核对。" },
  hint: { label: "只给提示", instruction: "请只给一个关键提示和下一步可以尝试的问题，不要给最终答案或完整解法。" },
  answer: { label: "直接答案", instruction: "请只给出最终答案，保留题号、单位和必要条件，不展开解题过程。" }
} as const;
export type Explanation = keyof typeof explanations;

export function questionPrompt(mode: Explanation, note: string) {
  const extra = note.trim();
  return [
    "拍照搜题 · " + explanations[mode].label,
    "请用中文识读并解答图片中的题目。" + explanations[mode].instruction,
    "看不清或缺少条件时请指出具体位置，先向我确认，不要猜题。",
    extra ? "补充要求：" + extra : ""
  ].filter(Boolean).join("\n");
}

export function supportsPhoto(modalities?: string[] | null) {
  return !modalities?.length || modalities.some(m => m.toLowerCase() === "image");
}

export function fitSize(width: number, height: number, limit: number) {
  if (!(width > 0 && height > 0)) throw new Error("图片没有有效内容，请重新选择。");
  const scale = Math.min(1, limit / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function selectedPixels(b: Bounds, width: number, height: number) {
  const x = Math.round(b.left * width), y = Math.round(b.top * height);
  return { x, y, width: Math.round(b.right * width) - x, height: Math.round(b.bottom * height) - y };
}

function surface(canvas: HTMLCanvasElement, width: number, height: number) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("图片处理失败，请尝试较小的照片。");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

export async function readPhoto(file: File) {
  if (!file.size || !/^(?:image\/(?:jpeg|jpg|png|webp|heic|heif|avif|gif|bmp))$/i.test(file.type || inferMime(file.name))) {
    throw new Error("请选择题目照片或截图，推荐 JPG、PNG 或 WebP。");
  }
  if (file.size > 24 * 1024 * 1024) throw new Error("照片超过 24 MB，请截取题目后重试。");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error("浏览器打不开这张图片，请换用 JPG 或截图。");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function inferMime(name: string) {
  return "image/" + name.split(".").pop()?.toLowerCase();
}

export function drawPhoto(canvas: HTMLCanvasElement, source: HTMLVideoElement | HTMLImageElement) {
  const w = "videoWidth" in source ? source.videoWidth : source.naturalWidth;
  const h = "videoHeight" in source ? source.videoHeight : source.naturalHeight;
  const {width, height} = fitSize(w, h, 2560);
  surface(canvas, width, height).drawImage(source, 0, 0, width, height);
  return width / height;
}

export function turnPhoto(canvas: HTMLCanvasElement) {
  const copy = document.createElement("canvas");
  const {width, height} = canvas;
  surface(copy, width, height).drawImage(canvas, 0, 0);
  const ctx = surface(canvas, height, width);
  ctx.translate(height, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(copy, 0, 0);
  copy.width = copy.height = 1;
  return height / width;
}

// Only the chosen pixels leave the browser; no source file name or EXIF data.
export async function exportQuestion(source: HTMLCanvasElement, bounds: Bounds) {
  const area = selectedPixels(bounds, source.width, source.height);
  const {width, height} = fitSize(area.width, area.height, 2048);
  const output = document.createElement("canvas");
  try {
    surface(output, width, height).drawImage(source, area.x, area.y, area.width, area.height, 0, 0, width, height);
    const jpeg = (quality: number) => new Promise<Blob>((resolve, reject) => {
      output.toBlob(b => b?.type === "image/jpeg" ? resolve(b) : reject(new Error("转换照片失败，请重新选图。")), "image/jpeg", quality);
    });
    let blob = await jpeg(0.92);
    if (blob.size > 3 * 1024 * 1024) blob = await jpeg(0.78);
    return new File([blob], "题目.jpg", {type: "image/jpeg"});
  } finally {
    output.width = output.height = 1;
  }
}
