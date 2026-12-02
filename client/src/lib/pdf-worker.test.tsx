import { expect, it } from "vitest";
import { pdfjs } from "react-pdf";
import { initPdfWorker } from "./pdf-worker";

it("configures the worker used by react-pdf with an absolute path", () => {
  const previous = pdfjs.GlobalWorkerOptions.workerSrc;
  try {
    initPdfWorker();
    expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe("/pdf.worker.min.js");
  } finally {
    pdfjs.GlobalWorkerOptions.workerSrc = previous;
  }
});
