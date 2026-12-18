import { expect, it } from "vitest";
import { getGalleryItem, getStorageGalleryItem } from "./gallery-media";
import type { SelectProduct } from "@db/schema";

it("recognizes Firebase images even when their folder name contains pdf", () => {
  const product = {
    id: 1, is_public: false, updated_at: null,
    storage_url: "https://firebasestorage.googleapis.com/v0/b/example/o/pdf%2Fphoto.png?alt=media&token=abc",
  } as SelectProduct;
  expect(getGalleryItem(product)?.kind).toBe("image");
  expect(getGalleryItem({ ...product, storage_url: "https://firebasestorage.googleapis.com/v0/b/example/o/andria%2Fplan.pdf?alt=media" })?.kind).toBe("pdf");
});

it("detects external media independently of higher-priority product files", () => {
  const product = {
    id: 2, is_public: true, image_file: "/photo.jpg",
    storage_url: "https://example.com/clip.mp4?token=abc",
  } as SelectProduct;
  expect(getGalleryItem(product)?.kind).toBe("image");
  expect(getStorageGalleryItem(product)).toMatchObject({
    product, kind: "video", thumbUrl: product.storage_url, fullUrl: product.storage_url,
  });
  const pdf = { ...product, storage_url: "https://example.com/plan.pdf?token=abc" };
  expect(getStorageGalleryItem(pdf)).toMatchObject({ product: pdf, kind: "pdf", fullUrl: pdf.storage_url });
  expect(getStorageGalleryItem({ ...product, storage_url: null })).toBeNull();
});
