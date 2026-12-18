import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { GalleryItem } from "@/lib/gallery-media";
import AdminProductsPage from "./products-page";

const products = [
  {
    id: 1, name: "Plan", description: null, price: "0", stock: 0, category_id: null,
    is_public: false, hidden: true, image_file: "/photo.jpg", image_data: true,
    pdf_file: "/plan.pdf", pdf_data: true,
    storage_url: "https://firebasestorage.googleapis.com/v0/b/example/o/plan.pdf?alt=media&token=abc",
  },
  {
    id: 2, name: "Clip", description: null, price: "0", stock: 0, category_id: null,
    is_public: true, hidden: false, image_file: null, image_data: null, pdf_file: null, pdf_data: null,
    storage_url: "https://example.com/clip.mp4?token=abc",
  },
  {
    id: 3, name: "Photo", description: null, price: "0", stock: 0, category_id: null,
    is_public: true, hidden: false, image_file: null, image_data: null, pdf_file: null, pdf_data: null,
    storage_url: "https://example.com/photo.png?token=abc",
  },
];

vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...await importOriginal<typeof import("@tanstack/react-query")>(),
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === "/api/products" ? products : [], isLoading: false,
  }),
  useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: 1, is_admin: true } }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/components/pdf-thumbnail", () => ({
  PDFThumbnail: ({ pdfUrl }: { pdfUrl: string }) => <div data-testid="pdf-thumbnail">{pdfUrl}</div>,
}));
vi.mock("@/components/gallery/video-thumbnail", () => ({
  VideoThumbnail: ({ src }: { src: string }) => <div data-testid="video-thumbnail">{src}</div>,
}));
vi.mock("@/components/gallery/gallery-viewer", () => ({
  GalleryViewer: ({ items, onClose }: { items: GalleryItem[]; onClose: () => void }) => (
    <div data-testid="gallery-viewer">
      {items[0].kind}: {items[0].fullUrl}
      <button onClick={onClose}>Close preview</button>
    </div>
  ),
}));

afterEach(cleanup);

it("previews the selected PDF storage source in the gallery viewer", () => {
  render(<AdminProductsPage />);
  const row = screen.getByText("Plan").closest("tr")!;

  fireEvent.click(within(row).getByRole("button", { name: "View Plan PDF file" }));
  expect(screen.getByTestId("gallery-viewer").textContent).toMatch(/^pdf: \/plan\.pdf\?v=\d+/);
  fireEvent.click(screen.getByRole("button", { name: "Close preview" }));

  fireEvent.click(within(row).getByRole("button", { name: "View Plan PDF database" }));
  expect(screen.getByTestId("gallery-viewer").textContent).toMatch(/^pdf: \/api\/products\/1\/pdf\?v=\d+/);
  fireEvent.click(screen.getByRole("button", { name: "Close preview" }));

  fireEvent.click(within(row).getByRole("button", { name: "View Plan pdf" }));
  expect(screen.getByTestId("gallery-viewer").textContent).toContain(`pdf: ${products[0].storage_url}`);
});

it("shows a video thumbnail and opens the video in the gallery viewer", () => {
  render(<AdminProductsPage />);
  expect(screen.getByTestId("video-thumbnail").textContent).toBe(products[1].storage_url);
  fireEvent.click(screen.getByRole("button", { name: "View Clip video" }));
  expect(screen.getByTestId("gallery-viewer").textContent).toContain(`video: ${products[1].storage_url}`);
});

it("opens each image source in the gallery viewer", () => {
  render(<AdminProductsPage />);
  const row = screen.getByText("Plan").closest("tr")!;
  fireEvent.click(within(row).getByRole("button", { name: "View Plan image file" }));
  expect(screen.getByTestId("gallery-viewer").textContent).toMatch(/^image: \/photo\.jpg\?v=\d+/);
  fireEvent.click(screen.getByRole("button", { name: "Close preview" }));
  fireEvent.click(within(row).getByRole("button", { name: "View Plan image database" }));
  expect(screen.getByTestId("gallery-viewer").textContent).toMatch(/^image: \/api\/products\/1\/img\?v=\d+/);
  fireEvent.click(screen.getByRole("button", { name: "Close preview" }));
  fireEvent.click(screen.getByRole("button", { name: "View Photo image" }));
  expect(screen.getByTestId("gallery-viewer").textContent).toContain(`image: /api/proxy/image?url=${encodeURIComponent(products[2].storage_url)}`);
});
