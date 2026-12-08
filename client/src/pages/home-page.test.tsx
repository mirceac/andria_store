import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { GalleryItem } from "@/lib/gallery-media";
import HomePage from "./home-page";
import { GallerySourceProvider } from "@/contexts/gallery-source-context";
import { GallerySourcePanel } from "@/components/gallery/gallery-source-panel";

const prefs = { layout: "grid", size: "md", setLayout: vi.fn(), setSize: vi.fn() } as const;
const page = () => (
  <GallerySourceProvider>
    {auth.user && <GallerySourcePanel />}
    <HomePage galleryPrefs={prefs} />
  </GallerySourceProvider>
);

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
vi.mock("@/components/pdf-thumbnail", () => ({ PDFThumbnail: () => null }));
vi.mock("@/components/gallery/gallery-viewer", () => ({
  GalleryViewer: ({ items, index }: { items: GalleryItem[]; index: number | null }) =>
    index === null ? null : <div data-testid="viewer">{items[index]?.product.name}: {items.map((item) => item.product.name).join(", ")}</div>,
}));

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
});

it("opens a local PDF in the same mixed-media viewer as images", async () => {
  auth.user = { id: 7 };
  const files = [new File(["pdf"], "plan.pdf", { type: "application/pdf" }), new File(["image"], "photo.png", { type: "image/png" })];
  const root = {
    name: "Portfolio", kind: "directory",
    async *values() {
      for (const file of files) yield { kind: "file", name: file.name, getFile: async () => file };
    },
  };
  Object.defineProperty(window, "showDirectoryPicker", { configurable: true, value: vi.fn().mockResolvedValue(root) });
  class MockURL extends URL {
    static createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal("URL", MockURL);
  render(page());
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Choose folder" })[0]);
  const buttons = await screen.findAllByRole("button", { name: "View plan.pdf" });
  fireEvent.click(buttons[buttons.length - 1]);
  expect(screen.getByTestId("viewer").textContent).toBe("plan.pdf: photo.png, plan.pdf");
});

afterEach(() => {
  cleanup();
  auth.user = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker;
});

it("keeps the featured item when a gallery card is hovered or focused", () => {
  render(page());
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

  const view = render(page());
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Choose folder" })[0]);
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
  view.rerender(page());
  expect(screen.queryByText("new.png")).toBeNull();
  expect(screen.queryByRole("button", { name: "Local folder" })).toBeNull();
  expect(revoke).toHaveBeenCalledWith("blob:second");
});