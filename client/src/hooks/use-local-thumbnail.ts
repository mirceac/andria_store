import { useEffect, useState } from "react";
import type { GalleryItem } from "@/lib/gallery-media";

const MAX_CONCURRENT = 3;
const resolved = new Map<string, string>();
const wanted = new Map<string, number>();
const waiting: Array<() => void> = [];
let active = 0;

// Newest request first: items the user just scrolled to matter more than ones scrolled past
function acquire(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active++;
    return Promise.resolve();
  }
  return new Promise((resolve) => waiting.push(() => { active++; resolve(); }));
}

function release() {
  active--;
  waiting.pop()?.();
}

const pending = new Map<string, Promise<string>>();

function makeThumbnail(url: string, width: number): Promise<string> {
  const key = `${url}|${width}`;
  let result = pending.get(key);
  if (!result) {
    result = (async () => {
      await acquire();
      try {
        // Unmounted while queued: skip the decode and let a later request retry
        if (!wanted.get(key)) return "";
        const blob = await (await fetch(url)).blob();
        const bitmap = await createImageBitmap(blob, { resizeWidth: width, resizeQuality: "low" });
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
        bitmap.close();
        const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.8));
        const thumb = small ? URL.createObjectURL(small) : url;
        resolved.set(key, thumb);
        return thumb;
      } catch {
        resolved.set(key, url);
        return url;
      } finally {
        pending.delete(key);
        release();
      }
    })();
    pending.set(key, result);
  }
  return result;
}

// Local files have no server preview, so full-size photos are downscaled once; "" while pending
export function useLocalThumbnail(item: GalleryItem, width: number): string {
  const isLocalImage = item.kind === "image" && item.thumbUrl === item.fullUrl && item.thumbUrl.startsWith("blob:");
  const key = `${item.fullUrl}|${width}`;
  const [, rerender] = useState(0);

  useEffect(() => {
    if (!isLocalImage || resolved.has(key)) return;
    let cancelled = false;
    wanted.set(key, (wanted.get(key) ?? 0) + 1);
    makeThumbnail(item.fullUrl, width).then(() => {
      if (!cancelled) rerender((n) => n + 1);
    });
    return () => {
      cancelled = true;
      const left = (wanted.get(key) ?? 1) - 1;
      if (left <= 0) wanted.delete(key);
      else wanted.set(key, left);
    };
  }, [isLocalImage, item.fullUrl, width, key]);

  if (!isLocalImage) return item.thumbUrl;
  return resolved.get(key) ?? "";
}
