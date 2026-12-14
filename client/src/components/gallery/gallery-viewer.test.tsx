import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useState, type ReactNode } from "react";
import type { GalleryItem } from "@/lib/gallery-media";
import { GalleryViewer } from "./gallery-viewer";
vi.mock("@/components/pdf-thumbnail", () => ({ PDFThumbnail: () => null }));

vi.mock("react-pdf", () => ({
  Document: ({ file, onLoadSuccess, onLoadError, children }: {
    file: string; onLoadSuccess: (pdf: { numPages: number }) => void; onLoadError: () => void; children: ReactNode;
  }) => <div>
    <span data-testid="pdf-source">{file}</span>
    <button onClick={() => onLoadSuccess({ numPages: 3 })}>Load PDF</button>
    <button onClick={onLoadError}>Fail PDF</button>
    {children}
  </div>,
  Page: ({ pageNumber, onLoadSuccess, onRenderSuccess }: {
    pageNumber: number; onLoadSuccess: (page: { getViewport: () => { width: number; height: number } }) => void; onRenderSuccess: () => void;
  }) => <button onClick={() => {
    onLoadSuccess({ getViewport: () => ({ width: 600, height: 800 }) }); onRenderSuccess();
  }}>Render page {pageNumber}</button>,
}));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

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
