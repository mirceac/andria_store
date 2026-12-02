import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { GalleryItem } from "@/lib/gallery-media";
import { GalleryViewer } from "./gallery-viewer";

afterEach(cleanup);

it("hides an already-open details panel when switching to local items", () => {
  const item: GalleryItem = {
    kind: "image", thumbUrl: "blob:local", fullUrl: "blob:local", isPrivate: true,
    product: {
      id: 1, name: "Local image", description: null, price: "0", stock: 0,
      category_id: null, user_id: 1, is_public: false, image_file: null, image_data: null,
      pdf_file: null, pdf_data: null, storage_url: null, has_physical_variant: false,
      physical_price: null, hidden: false, created_at: null, updated_at: null,
    },
  };
  const props = { items: [item], index: 0, onIndexChange: vi.fn(), onClose: vi.fn() };
  const view = render(<GalleryViewer {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Show details" }));
  expect(screen.getByRole("link", { name: "Open item page" })).toBeTruthy();
  view.rerender(<GalleryViewer {...props} showDetailsLink={false} />);
  expect(screen.queryByRole("link", { name: "Open item page" })).toBeNull();
});
