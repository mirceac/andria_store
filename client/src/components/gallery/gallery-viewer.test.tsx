import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useState, type ReactNode } from "react";
import type { GalleryItem } from "@/lib/gallery-media";
import { GalleryViewer } from "./gallery-viewer";
vi.mock("@/components/pdf-thumbnail", () => ({ PDFThumbnail: () => null }));

vi.mock("react-pdf", () => ({
  Document: ({ file, onLoadSuccess, onLoadError, children }: {
    file: string; onLoadSuccess: (pdf: { numPages: number }) => void; onLoadError: (error: Error) => void; children: ReactNode;
  }) => <div>
    <span data-testid="pdf-source">{file}</span>
    <button onClick={() => onLoadSuccess({ numPages: 3 })}>Load PDF</button>
    <button onClick={() => onLoadError(new Error("PDF load failed"))}>Fail PDF</button>
    {children}
  </div>,
  Page: ({ pageNumber, onLoadSuccess, onRenderSuccess }: {
    pageNumber: number; onLoadSuccess: (page: { getViewport: () => { width: number; height: number } }) => void; onRenderSuccess: () => void;
  }) => <button onClick={() => {
    onLoadSuccess({ getViewport: () => ({ width: 600, height: 800 }) }); onRenderSuccess();
  }}>Render page {pageNumber}</button>,
}));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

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

it("views PDFs in the gallery, navigates pages and media, and resets the document", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const product = {
    id: 1, name: "Document", description: null, price: "0", stock: 0,
    category_id: null, user_id: 1, is_public: false, image_file: null, image_data: null,
    pdf_file: null, pdf_data: null, storage_url: null, has_physical_variant: false,
    physical_price: null, hidden: false, created_at: null, updated_at: null,
  };
  const pdf: GalleryItem = { kind: "pdf", product, thumbUrl: "blob:pdf", fullUrl: "blob:pdf", isPrivate: true };
  const image: GalleryItem = { kind: "image", product: { ...product, id: 2, name: "Photo" }, thumbUrl: "blob:image", fullUrl: "blob:image", isPrivate: true };
  function Viewer() {
    const [index, setIndex] = useState<number | null>(0);
    return <GalleryViewer items={[pdf, image]} index={index} onIndexChange={setIndex} onClose={() => setIndex(null)} />;
  }
  render(<Viewer />);
  expect(screen.getByTestId("pdf-source").textContent).toBe("blob:pdf");
  expect((screen.getByRole("button", { name: "Previous item" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByText("Load PDF"));
  fireEvent.click(screen.getByText("Render page 1"));
  expect(screen.getByText("Page 1 / 3")).toBeTruthy();
  expect((screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(screen.getByText("Render page 2")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect((screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Next item" }));
  expect(screen.queryByTestId("pdf-source")).toBeNull();
  expect(screen.getByRole("img", { name: "Photo" })).toBeTruthy();
  expect((screen.getByRole("button", { name: "Next item" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Previous item" }));
  expect(screen.getByText("Render page 1")).toBeTruthy();
  fireEvent.click(screen.getByText("Fail PDF"));
  expect(screen.getByRole("alert").textContent).toContain("Failed to load media");
  const failedDocument = screen.getByTestId("pdf-source");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByTestId("pdf-source")).not.toBe(failedDocument);
  expect(screen.getByTestId("pdf-source").textContent).toBe("blob:pdf");
});

it("loads external PDFs through the proxy while leaving same-origin PDFs direct", () => {
  const product = { id: 1, name: "Document" } as GalleryItem["product"];
  const externalUrl = "https://example.com/plan.pdf?token=a%2Bb&download=1";
  const pdf: GalleryItem = { kind: "pdf", product, thumbUrl: externalUrl, fullUrl: externalUrl, isPrivate: true };
  const props = { items: [pdf], index: 0, onIndexChange: vi.fn(), onClose: vi.fn() };
  const view = render(<GalleryViewer {...props} />);
  expect(screen.getByTestId("pdf-source").textContent).toBe(`/api/proxy/pdf?url=${encodeURIComponent(externalUrl)}`);
  vi.spyOn(console, "error").mockImplementation(() => {});
  fireEvent.click(screen.getByText("Fail PDF"));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(screen.getByTestId("pdf-source").textContent).toBe(`/api/proxy/pdf?url=${encodeURIComponent(externalUrl)}`);
  const localPdf = { ...pdf, fullUrl: "/api/products/1/pdf?v=123" };
  view.rerender(<GalleryViewer {...props} items={[localPdf]} />);
  expect(screen.getByTestId("pdf-source").textContent).toBe(localPdf.fullUrl);
});

it("plays video in the gallery viewer", () => {
  const url = "https://example.com/clip.mp4?token=abc";
  const video: GalleryItem = {
    kind: "video", product: { id: 1, name: "Clip" } as GalleryItem["product"],
    thumbUrl: url, fullUrl: url, isPrivate: false,
  };
  render(<GalleryViewer items={[video]} index={0} onIndexChange={vi.fn()} onClose={vi.fn()} />);
  const player = document.querySelector("video")!;
  expect(player.getAttribute("src")).toBe(url);
  expect(player.controls).toBe(true);
  fireEvent.loadedData(player);
  expect(screen.queryByRole("status", { name: "Loading media" })).toBeNull();
});

it("displays images with gallery zoom and rotation controls", () => {
  const image: GalleryItem = {
    kind: "image", product: { id: 1, name: "Photo" } as GalleryItem["product"],
    thumbUrl: "/photo.jpg", fullUrl: "/photo.jpg", isPrivate: true,
  };
  render(<GalleryViewer items={[image]} index={0} onIndexChange={vi.fn()} onClose={vi.fn()} />);
  const preview = screen.getByRole("img", { name: "Photo" });
  fireEvent.load(preview);
  fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
  fireEvent.click(screen.getByRole("button", { name: "Rotate image" }));
  expect(preview.style.transform).toContain("scale(1.5) rotate(90deg)");
});

it("keeps large filmstrips bounded while scrolling and selecting distant items", async () => {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(640);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(80);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(640);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(320000);
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value(this: HTMLElement, options: ScrollToOptions) { this.scrollLeft = options.left ?? 0; },
  });
  const items = Array.from({ length: 5000 }, (_, index) => ({
    kind: "image", product: { id: index + 1, name: `Image ${index}` },
    thumbUrl: `blob:${index}`, fullUrl: `blob:${index}`, isPrivate: true,
  } as GalleryItem));
  function Viewer({ initialIndex = 0 }: { initialIndex?: number }) {
    const [index, setIndex] = useState<number | null>(initialIndex);
    return <GalleryViewer items={items} index={index} onIndexChange={setIndex} onClose={() => setIndex(null)} />;
  }
  const view = render(<Viewer />);
  const strip = screen.getByLabelText("Gallery thumbnails");
  expect(within(strip).getAllByRole("button").length).toBeLessThan(30);
  expect(within(strip).queryByRole("button", { name: "Show Image 500" })).toBeNull();
  strip.scrollLeft = 500 * 64;
  fireEvent.scroll(strip);
  await waitFor(() => expect(within(strip).getByRole("button", { name: "Show Image 500" })).toBeTruthy());
  expect(within(strip).getAllByRole("button").length).toBeLessThan(30);
  fireEvent.click(within(strip).getByRole("button", { name: "Show Image 500" }));
  expect(screen.getByRole("img", { name: "Image 500" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Next item" }));
  expect(screen.getByRole("img", { name: "Image 501" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Previous item" }));
  expect(screen.getByRole("img", { name: "Image 500" })).toBeTruthy();
  view.unmount();
  render(<Viewer initialIndex={3000} />);
  const reopenedStrip = screen.getByLabelText("Gallery thumbnails");
  expect(reopenedStrip.scrollLeft).toBeGreaterThan(0);
  fireEvent.scroll(reopenedStrip);
  await waitFor(() => expect(within(reopenedStrip).getByRole("button", { name: "Show Image 3000" })).toBeTruthy());
  expect(within(reopenedStrip).getAllByRole("button").length).toBeLessThan(30);
  Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
});
