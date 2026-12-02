import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { GalleryItem } from "@/lib/gallery-media";
import ProductPage from "./product-page";

vi.mock("wouter", () => ({
  useRoute: () => [true, { id: "1" }],
  useLocation: () => ["/product/1", vi.fn()],
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    isLoading: false,
    data: queryKey[0] === "/api/products/1"
      ? { id: 1, name: "PDF plan", category_id: null, pdf_file: "/plan.pdf", is_public: false, price: "0" }
      : [],
  }),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/use-cart", () => ({ useCart: () => ({ items: [], addToCart: vi.fn() }) }));
vi.mock("@/components/pdf-thumbnail", () => ({ PDFThumbnail: () => null }));
vi.mock("@/components/variant-selection-dialog", () => ({ VariantSelectionDialog: () => null }));
vi.mock("@/components/gallery/gallery-viewer", () => ({
  GalleryViewer: ({ items, index }: { items: GalleryItem[]; index: number | null }) =>
    index === null ? null : <div data-testid="viewer">{items[index]?.kind}: {items[index]?.product.name}</div>,
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("opens a product PDF in the full-screen gallery viewer", () => {
  vi.stubGlobal("scrollTo", vi.fn());
  render(<ProductPage />);
  fireEvent.click(screen.getByRole("button", { name: "View PDF plan" }));
  expect(screen.getByTestId("viewer").textContent).toBe("pdf: PDF plan");
});
