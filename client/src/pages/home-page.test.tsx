import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import HomePage from "./home-page";

const auth = vi.hoisted(() => ({ user: null as { id: number } | null }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    isLoading: false,
    data: queryKey[0] === "/api/products" ? [
      { id: 1, name: "Featured video", description: null, storage_url: "/one.mp4", is_public: true },
      { id: 2, name: "Other video", description: null, storage_url: "/two.mp4", is_public: true },
    ] : [],
  }),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/contexts/search-context", () => ({ useSearch: () => ({ search: "" }) }));
vi.mock("@/contexts/sort-context", () => ({ useSort: () => ({ sort: "name" }) }));
vi.mock("@/components/gallery/category-sidebar", () => ({ CategorySidebar: () => null }));
vi.mock("@/components/gallery/gallery-viewer", () => ({ GalleryViewer: () => null }));
vi.mock("@/components/pdf-viewer-dialog-protected", () => ({ PDFViewerDialogProtected: () => null }));

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
});

afterEach(() => {
  cleanup();
  auth.user = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker;
});

it("keeps the featured item when a gallery card is hovered or focused", () => {
  render(<HomePage galleryPrefs={{ layout: "grid", size: "md", setLayout: vi.fn(), setSize: vi.fn() }} />);
  expect(screen.getByRole("heading", { name: "Featured video" })).toBeTruthy();
  const card = screen.getByRole("button", { name: "View Other video video" });
  fireEvent.mouseEnter(card.parentElement!);
  fireEvent.focus(card);
  expect(screen.getByRole("heading", { name: "Featured video" })).toBeTruthy();
});

it("browses and refreshes a private local folder without product links", async () => {
  auth.user = { id: 7 };
  let files = [new File(["image"], "photo.png", { type: "image/png", lastModified: 1 })];
  const subfolder = {
    kind: "directory", name: "Designs",
    async *values() {
      for (const file of files) yield { kind: "file", name: file.name, getFile: async () => file };
    },
  };
  const root = {
    name: "Portfolio", kind: "directory",
    async *values() { yield subfolder; },
  };
  Object.defineProperty(window, "showDirectoryPicker", { configurable: true, value: vi.fn().mockResolvedValue(root) });
  const create = vi.fn().mockReturnValueOnce("blob:first").mockReturnValueOnce("blob:second");
  const revoke = vi.fn();
  class MockURL extends URL {
    static createObjectURL = create;
    static revokeObjectURL = revoke;
  }
  vi.stubGlobal("URL", MockURL);

  const view = render(<HomePage galleryPrefs={{ layout: "grid", size: "md", setLayout: vi.fn(), setSize: vi.fn() }} />);
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  fireEvent.click(screen.getByRole("button", { name: "Choose folder" }));
  expect(await screen.findByRole("heading", { name: "photo.png" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: /details/i })).toBeNull();
  expect(screen.queryByText("Featured video")).toBeNull();
  fireEvent(window, new CustomEvent("selectCategory", { detail: { categoryId: 1 } }));
  expect(screen.getByText("Designs")).toBeTruthy();

  files = [new File(["image"], "new.png", { type: "image/png", lastModified: 2 })];
  fireEvent.click(screen.getByRole("button", { name: "Refresh folder" }));
  expect(await screen.findByRole("heading", { name: "new.png" })).toBeTruthy();
  await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:first"));

  fireEvent.click(screen.getByRole("button", { name: "Store gallery" }));
  expect(screen.getByRole("heading", { name: "Featured video" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  auth.user = null;
  view.rerender(<HomePage galleryPrefs={{ layout: "grid", size: "md", setLayout: vi.fn(), setSize: vi.fn() }} />);
  expect(screen.queryByText("new.png")).toBeNull();
  expect(screen.queryByRole("button", { name: "Local folder" })).toBeNull();
  expect(revoke).toHaveBeenCalledWith("blob:second");
});