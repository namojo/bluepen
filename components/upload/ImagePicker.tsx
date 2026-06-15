"use client";

// components/upload/ImagePicker.tsx — 카메라 촬영 + 갤러리 선택.
// 모바일은 capture 로 카메라, 데스크톱은 파일 선택. 둘 다 같은 처리로:
// canvas 로 긴 변 ~1500px 다운스케일 + JPEG 재인코딩(서버 sharp 대체) 후 전달.
// HEIC 등 디코딩 불가 포맷은 onError 로 친화 메시지를 올려보낸다.
import { useRef, useState } from "react";
import { resizeImageFile, ImageResizeError } from "@/lib/client/imageResize";

export interface PickedImage {
  dataUrl: string; // data:image/jpeg;base64,...  (리사이즈/재인코딩 결과)
  mimeType: "image/jpeg"; // canvas 재인코딩으로 항상 jpeg
  fileName: string;
}

export default function ImagePicker({
  onPick,
  onError,
  disabled,
}: {
  onPick: (img: PickedImage) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setWorking(true);
    try {
      const resized = await resizeImageFile(file);
      onPick({
        dataUrl: resized.dataUrl,
        mimeType: "image/jpeg",
        fileName: file.name,
      });
    } catch (e) {
      const msg =
        e instanceof ImageResizeError
          ? e.message
          : "사진을 읽지 못했어요. 다른 사진으로 다시 시도해 주세요.";
      onError?.(msg);
    } finally {
      setWorking(false);
    }
  }

  const busy = disabled || working;

  return (
    <div className="btn-row no-print">
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy}
        onClick={() => cameraRef.current?.click()}
      >
        📷 카메라로 찍기
      </button>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={busy}
        onClick={() => galleryRef.current?.click()}
      >
        🖼️ 갤러리에서 고르기
      </button>

      {/* 카메라: capture 속성으로 모바일 후면 카메라 우선 */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = ""; // 같은 파일 재선택 허용
        }}
      />
      {/* 갤러리: capture 없이 파일 선택 */}
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
