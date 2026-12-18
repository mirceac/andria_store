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
vi.mock("@/components/gallery/firebase-export-dialog", () => ({
  FirebaseExportDialog: ({ file }: { file: File }) => <div data-testid="export-dialog">{file.name}</div>,
}));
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

it("offers export beside View for local images and PDFs", async () => {
  auth.user = { id: 7 };
  class MockURL extends URL {
    static createObjectURL = vi.fn(() => "blob:photo");
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal("URL", MockURL);
  render(page());
  expect(screen.queryByRole("button", { name: /export.*firebase/i })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  fireEvent.change(screen.getByLabelText("Select photos or files", { selector: "input" }), {
    target: { files: [
      new File(["image"], "photo.png", { type: "image/png", lastModified: 200 }),
      new File(["pdf"], "plan.pdf", { type: "application/pdf", lastModified: 100 }),
      new File(["video"], "clip.mp4", { type: "video/mp4", lastModified: 50 }),
    ] },
  });
  const featuredExport = await screen.findByRole("button", { name: "Export image to Firebase" });
  expect(featuredExport.previousElementSibling).toBe(screen.getByRole("button", { name: "View" }));
  const tileExport = screen.getByRole("button", { name: "Export photo.png to Firebase" });
  expect(tileExport.previousElementSibling?.getAttribute("title")).toBe("View");
  const pdfExport = screen.getByRole("button", { name: "Export plan.pdf to Firebase" });
  expect(pdfExport.previousElementSibling?.getAttribute("title")).toBe("View");
  expect(screen.queryByRole("button", { name: "Export clip.mp4 to Firebase" })).toBeNull();
  fireEvent.click(pdfExport);
  expect(screen.getByTestId("export-dialog").textContent).toBe("plan.pdf");
});

it("offers export for a featured local PDF", async () => {
  auth.user = { id: 7 };
  class MockURL extends URL {
    static createObjectURL = vi.fn(() => "blob:plan");
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal("URL", MockURL);
  render(page());
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  fireEvent.change(screen.getByLabelText("Select photos or files", { selector: "input" }), {
    target: { files: [new File(["pdf"], "plan.pdf", { type: "application/pdf" })] },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Export PDF to Firebase" }));
  expect(screen.getByTestId("export-dialog").textContent).toBe("plan.pdf");
});

it("exports the featured local image from its View controls", async () => {
  auth.user = { id: 7 };
  class MockURL extends URL {
    static createObjectURL = vi.fn(() => "blob:photo");
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal("URL", MockURL);
  render(page());
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  fireEvent.change(screen.getByLabelText("Select photos or files", { selector: "input" }), {
    target: { files: [new File(["image"], "photo.png", { type: "image/png" })] },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Export image to Firebase" }));
  expect(screen.getByTestId("export-dialog").textContent).toBe("photo.png");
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

it("lets phones select photos without a directory picker and replace the selection", async () => {
  auth.user = { id: 7 };
  const revoke = vi.fn();
  class MockURL extends URL {
    static createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
    static revokeObjectURL = revoke;
  }
  vi.stubGlobal("URL", MockURL);
  render(page());
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  expect(screen.getAllByText(/Folder selection isn't available/).length).toBeGreaterThan(0);
  const input = screen.getByLabelText("Select photos or files", { selector: "input" });
  const click = vi.spyOn(input as HTMLInputElement, "click").mockImplementation(() => {});
  fireEvent.click(screen.getAllByRole("button", { name: "Choose photos or files" })[0]);
  expect(click).toHaveBeenCalledOnce();
  fireEvent.change(input, { target: { files: [new File(["image"], "phone.jpg", { type: "image/jpeg" })] } });
  expect(await screen.findByRole("heading", { name: "phone.jpg" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Refresh folder" })).toBeNull();
  expect(screen.getAllByText(/select again to see changes/).length).toBeGreaterThan(0);
  fireEvent.change(input, { target: { files: [new File(["image"], "next.jpg", { type: "image/jpeg" })] } });
  expect(await screen.findByRole("heading", { name: "next.jpg" })).toBeTruthy();
  await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:phone.jpg"));
});

it("batches large local galleries while keeping every file in the viewer", async () => {
  auth.user = { id: 7 };
  class MockURL extends URL {
    static createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal("URL", MockURL);
  render(page());
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  const input = screen.getByLabelText("Select photos or files", { selector: "input" });
  const files = Array.from({ length: 65 }, (_, index) =>
    new File(["image"], `file-${String(index).padStart(3, "0")}.jpg`, { type: "image/jpeg" })
  );
  fireEvent.change(input, { target: { files } });
  expect(await screen.findByRole("button", { name: "Load more" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "View file-064.jpg" })).toBeNull();
  fireEvent.click(screen.getAllByRole("button", { name: "View file-000.jpg" })[0]);
  expect(screen.getByTestId("viewer").textContent).toContain("file-064.jpg");
  fireEvent.click(screen.getByRole("button", { name: "Load more" }));
  expect(screen.getAllByRole("button", { name: "View file-064.jpg" }).length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
});

it("wraps local folder sections into a grid in rows layout", async () => {
  auth.user = { id: 7 };
  class MockURL extends URL {
    static createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal("URL", MockURL);
  render(
    <GallerySourceProvider>
      <GallerySourcePanel />
      <HomePage galleryPrefs={{ ...prefs, layout: "rows" }} />
    </GallerySourceProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
  const input = screen.getByLabelText("Select photos or files", { selector: "input" });
  const files = Array.from({ length: 65 }, (_, index) =>
    new File(["image"], `file-${String(index).padStart(3, "0")}.jpg`, { type: "image/jpeg" })
  );
  fireEvent.change(input, { target: { files } });
  const section = (await screen.findByRole("heading", { name: "More" })).closest("section")!;
  const grid = section.querySelector(".grid")!;
  expect(grid.children).toHaveLength(60);
  expect((grid as HTMLElement).style.gridTemplateColumns).toContain("auto-fill");
  fireEvent.click(screen.getByRole("button", { name: "Load more" }));
  expect(grid.children).toHaveLength(65);
});

it("uses the folder input when the directory picker API is unavailable", async () => {
  auth.user = { id: 7 };
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "webkitdirectory");
  Object.defineProperty(HTMLInputElement.prototype, "webkitdirectory", { configurable: true, value: false });
  const photo = new File(["image"], "photo.png", { type: "image/png" });
  Object.defineProperty(photo, "webkitRelativePath", { value: "Portfolio/Designs/photo.png" });
  class MockURL extends URL {
    static createObjectURL = vi.fn(() => "blob:photo");
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal("URL", MockURL);
  try {
    render(page());
    fireEvent.click(screen.getByRole("button", { name: "Local folder" }));
    const input = screen.getByLabelText("Select folder files", { selector: "input" });
    expect(input.hasAttribute("webkitdirectory")).toBe(true);
    const click = vi.spyOn(input as HTMLInputElement, "click").mockImplementation(() => {});
    fireEvent.click(screen.getAllByRole("button", { name: "Choose folder" })[0]);
    expect(click).toHaveBeenCalledOnce();
    fireEvent.change(input, { target: { files: [photo] } });
    expect(await screen.findByRole("heading", { name: "photo.png" })).toBeTruthy();
    fireEvent(window, new CustomEvent("selectCategory", { detail: { categoryId: 1 } }));
    expect(screen.getByText("Designs")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Refresh folder" })).toBeNull();
  } finally {
    if (descriptor) Object.defineProperty(HTMLInputElement.prototype, "webkitdirectory", descriptor);
    else Reflect.deleteProperty(HTMLInputElement.prototype, "webkitdirectory");
  }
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