"use client";

import { useEffect, useRef } from "react";

import type { PDFDocumentProxy } from "pdfjs-dist";

export function PageThumbnail({
  pdf,
  pageNumber,
  active,
  count = 0,
  onSelect,
  width = 116,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  count?: number;
  onSelect: () => void;
  width?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;

    async function render() {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;

      const base = page.getViewport({ scale: 1 });
      const ratio = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: (width / base.width) * ratio });
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${(width * base.height) / base.width}px`;

      const context = canvas.getContext("2d");
      if (!context) return;

      task = page.render({ canvas, canvasContext: context, viewport });
      try {
        await task.promise;
      } catch (error) {
        if ((error as { name?: string }).name !== "RenderingCancelledException") {
          throw error;
        }
      }
    }

    void render();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, pageNumber, width]);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "page" : undefined}
      aria-label={`Página ${pageNumber}`}
      className={
        "w-full cursor-pointer rounded-[3px] border p-1.5 text-left transition-colors " +
        (active
          ? "border-seal bg-paper shadow-[0_8px_20px_-16px_rgba(22,36,44,0.7)]"
          : "border-transparent bg-transparent hover:border-line hover:bg-paper")
      }
    >
      <canvas
        ref={canvasRef}
        className="block w-full rounded-[1px] border border-line bg-white"
      />
      <span className="mt-1.5 flex items-center justify-between px-0.5 text-[10px] text-ash">
        <span>Pág. {pageNumber}</span>
        {count > 0 && (
          <span className="grid min-w-4 place-items-center rounded-[2px] bg-seal px-1 text-paper">
            {count}
          </span>
        )}
      </span>
    </button>
  );
}
