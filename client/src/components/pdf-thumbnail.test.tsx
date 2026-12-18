import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PDFThumbnail } from "./pdf-thumbnail";
import { VideoThumbnail } from "./gallery/video-thumbnail";

vi.mock("@/lib/pdf-worker", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/pdf-worker")>(),
  initPdfWorker: vi.fn(),
}));
vi.mock("react-pdf", () => ({
  Document: ({ file }: { file: string }) => <div data-testid="pdf-source">{file}</div>,
  Page: () => null,
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("loads a local PDF blob directly without a proxy or cache-busting parameters", () => {
  render(<PDFThumbnail pdfUrl="blob:http://localhost/example" />);
  expect(screen.getByTestId("pdf-source").textContent).toBe("blob:http://localhost/example");
});

it("loads an external PDF through the PDF proxy", () => {
  const url = "https://example.com/plan.pdf?token=abc";
  render(<PDFThumbnail pdfUrl={url} />);
  expect(screen.getByTestId("pdf-source").textContent).toMatch(
    new RegExp(`^/api/proxy/pdf\\?url=${encodeURIComponent(url)}&t=\\d+$`),
  );
});

it("loads nearby PDF and video previews and releases them when they leave view", () => {
  let notify: IntersectionObserverCallback = () => {};
  const observe = vi.fn();
  const unobserve = vi.fn();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: IntersectionObserverCallback) { notify = callback; }
    observe = observe;
    unobserve = unobserve;
  });
  const pdf = render(<PDFThumbnail pdfUrl="blob:pdf" />);
  const video = render(<VideoThumbnail src="blob:video" />);
  const pdfElement = pdf.container.firstElementChild!;
  const videoElement = video.container.firstElementChild!;
  expect(observe).toHaveBeenCalledTimes(2);
  expect(screen.queryByTestId("pdf-source")).toBeNull();
  expect(video.container.querySelector("video")).toBeNull();

  act(() => notify([
    { target: pdfElement, isIntersecting: true } as IntersectionObserverEntry,
    { target: videoElement, isIntersecting: true } as IntersectionObserverEntry,
  ], {} as IntersectionObserver));
  expect(screen.getByTestId("pdf-source").textContent).toBe("blob:pdf");
  expect(video.container.querySelector("video")).toBeTruthy();

  act(() => notify([
    { target: pdfElement, isIntersecting: false } as IntersectionObserverEntry,
    { target: videoElement, isIntersecting: false } as IntersectionObserverEntry,
  ], {} as IntersectionObserver));
  expect(screen.queryByTestId("pdf-source")).toBeNull();
  expect(video.container.querySelector("video")).toBeNull();
  pdf.unmount();
  video.unmount();
  expect(unobserve).toHaveBeenCalledTimes(2);
});
