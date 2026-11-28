import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import HomePage from "./home-page";

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    isLoading: false,
    data: queryKey[0] === "/api/products" ? [
      { id: 1, name: "Featured video", description: null, storage_url: "/one.mp4", is_public: true },
      { id: 2, name: "Other video", description: null, storage_url: "/two.mp4", is_public: true },
    ] : [],
  }),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/contexts/search-context", () => ({ useSearch: () => ({ search: "" }) }));
vi.mock("@/contexts/sort-context", () => ({ useSort: () => ({ sort: "name" }) }));
vi.mock("@/components/gallery/category-sidebar", () => ({ CategorySidebar: () => null }));
vi.mock("@/components/gallery/gallery-viewer", () => ({ GalleryViewer: () => null }));
vi.mock("@/components/pdf-viewer-dialog-protected", () => ({ PDFViewerDialogProtected: () => null }));

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
});

afterEach(cleanup);

it("keeps the featured item when a gallery card is hovered or focused", () => {
  render(<HomePage galleryPrefs={{ layout: "grid", size: "md", setLayout: vi.fn(), setSize: vi.fn() }} />);
  expect(screen.getByRole("heading", { name: "Featured video" })).toBeTruthy();
  const card = screen.getByRole("button", { name: "View Other video video" });
  fireEvent.mouseEnter(card.parentElement!);
  fireEvent.focus(card);
  expect(screen.getByRole("heading", { name: "Featured video" })).toBeTruthy();
});