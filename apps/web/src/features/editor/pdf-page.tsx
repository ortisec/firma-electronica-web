"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import type { PDFDocumentProxy } from "pdfjs-dist";

export function PdfPageSurface({
  pdf,
  pageNumber,
  cssWidth,
  children,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  cssWidth: number;
  children?: ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderSeq = useRef(0);
  const [height, setHeight] = useState(0);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    const seq = ++renderSeq.current;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;

    async function render() {
      setRendering(true);

      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;

      const base = page.getViewport({ scale: 1 });
      const ratio = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: (cssWidth / base.width) * ratio });
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;

      const cssHeight = (cssWidth * base.height) / base.width;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;
      setHeight(cssHeight);

      const context = canvas.getContext("2d");
      if (!context) return;

      task = page.render({ canvas, canvasContext: context, viewport });
      try {
        await task.promise;
      } catch (error) {
        if ((error as { name?: string }).name !== "RenderingCancelledException") {
          throw error;
        }
      } finally {
        if (renderSeq.current === seq) setRendering(false);
      }
    }

    void render();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, pageNumber, cssWidth]);

  return (
    <div
      data-page-surface
      aria-busy={rendering}
      className="relative mx-auto bg-white shadow-[0_14px_40px_-26px_rgba(22,36,44,0.65)]"
      style={{ width: cssWidth, height: height || undefined }}
    >
      <canvas ref={canvasRef} className="block" />
      {children}
      {rendering && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-paper/60">
          <span className="rounded-[2px] border border-line bg-paper px-3 py-1.5 text-[11px] text-ash">
            Cargando página
          </span>
        </div>
      )}
    </div>
  );
}
