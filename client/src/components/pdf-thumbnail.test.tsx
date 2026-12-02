import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PDFThumbnail } from "./pdf-thumbnail";

vi.mock("@/lib/pdf-worker", () => ({ initPdfWorker: vi.fn() }));
vi.mock("react-pdf", () => ({
  Document: ({ file }: { file: string }) => <div data-testid="pdf-source">{file}</div>,
  Page: () => null,
}));

afterEach(cleanup);

it("loads a local PDF blob directly without a proxy or cache-busting parameters", () => {
  render(<PDFThumbnail pdfUrl="blob:http://localhost/example" />);
  expect(screen.getByTestId("pdf-source").textContent).toBe("blob:http://localhost/example");
});
