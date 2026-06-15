// lib/client/imageResize.ts — 브라우저 canvas 로 업로드 이미지를 다운스케일.
// 서버 sharp 가 없는 정적 사이트에서 인식 전 전처리를 담당한다. 긴 변을 ~1500px 로
// 줄여 전송량을 낮추되, 글씨가 뭉개지지 않게 충분한 해상도를 남긴다(고품질 보간).
// HEIC 등 브라우저가 디코딩 못 하는 포맷은 명확한 에러로 안내한다.

const MAX_EDGE = 1500; // 긴 변 목표 px. 손글씨/수식 가독 유지에 충분.
const JPEG_QUALITY = 0.9; // 글씨 보존 위해 높게.

export interface ResizedImage {
  dataUrl: string; // data:image/jpeg;base64,...  (리사이즈/재인코딩 결과)
  mimeType: "image/jpeg";
  width: number;
  height: number;
}

export class ImageResizeError extends Error {
  code: "DECODE_FAILED" | "ENCODE_FAILED";
  constructor(code: ImageResizeError["code"], message: string) {
    super(message);
    this.code = code;
    this.name = "ImageResizeError";
  }
}

// HEIC/HEIF 는 대부분의 브라우저 canvas 가 디코딩하지 못한다 → 친화 메시지로 분기.
function isLikelyUnsupported(file: File): boolean {
  const t = (file.type || "").toLowerCase();
  const n = (file.name || "").toLowerCase();
  if (t.includes("heic") || t.includes("heif")) return true;
  if (n.endsWith(".heic") || n.endsWith(".heif")) return true;
  return false;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new ImageResizeError(
          "DECODE_FAILED",
          "이 사진 형식은 읽지 못했어요. JPG 나 PNG 로 다시 올려 주세요.",
        ),
      );
    img.src = dataUrl;
  });
}

// File → 리사이즈된 JPEG dataUrl. 원본이 이미 작으면 그대로 두되 JPEG 로 통일.
export async function resizeImageFile(file: File): Promise<ResizedImage> {
  if (isLikelyUnsupported(file)) {
    throw new ImageResizeError(
      "DECODE_FAILED",
      "HEIC 사진은 아직 지원하지 않아요. 갤러리에서 JPG 로 저장해 올리거나, 카메라로 다시 찍어 주세요.",
    );
  }

  const dataUrl = await fileToDataUrl(file);
  const img = await loadImage(dataUrl);

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) {
    throw new ImageResizeError(
      "DECODE_FAILED",
      "사진을 읽지 못했어요. 다른 사진으로 다시 시도해 주세요.",
    );
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new ImageResizeError(
      "ENCODE_FAILED",
      "사진 처리에 실패했어요. 다시 시도해 주세요.",
    );
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, outW, outH);

  let out: string;
  try {
    out = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  } catch {
    throw new ImageResizeError(
      "ENCODE_FAILED",
      "사진 처리에 실패했어요. 다시 시도해 주세요.",
    );
  }

  return { dataUrl: out, mimeType: "image/jpeg", width: outW, height: outH };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () =>
      reject(
        new ImageResizeError(
          "DECODE_FAILED",
          "사진을 읽지 못했어요. 다른 사진으로 다시 시도해 주세요.",
        ),
      );
    fr.readAsDataURL(file);
  });
}
