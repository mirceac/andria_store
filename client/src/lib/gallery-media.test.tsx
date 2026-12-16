import { expect, it } from "vitest";
import { getGalleryItem } from "./gallery-media";
import type { SelectProduct } from "@db/schema";

it("recognizes Firebase images even when their folder name contains pdf", () => {
  const product = {
    id: 1, is_public: false, updated_at: null,
    storage_url: "https://firebasestorage.googleapis.com/v0/b/example/o/pdf%2Fphoto.png?alt=media&token=abc",
  } as SelectProduct;
  expect(getGalleryItem(product)?.kind).toBe("image");
  expect(getGalleryItem({ ...product, storage_url: "https://firebasestorage.googleapis.com/v0/b/example/o/andria%2Fplan.pdf?alt=media" })?.kind).toBe("pdf");
});
