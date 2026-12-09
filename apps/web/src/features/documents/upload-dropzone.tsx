"use client";

import { useRef, useState, type DragEvent, type RefObject } from "react";

import { AlertIcon, CheckIcon, UploadIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { MAX_UPLOAD_MB, uploadDocument } from "@/features/documents/api";
import type { DocumentRead } from "@/features/documents/types";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";

type UploadState =
  | { status: "idle" }
  | { status: "uploading"; fileName: string; progress: number }
  | { status: "done"; document: DocumentRead }
  | { status: "error"; message: string };

export function UploadDropzone({
  inputRef,
  onUploaded,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  onUploaded: (document: DocumentRead) => void;
}) {
  const [state, setState] = useState<UploadState>({ status: "idle" });
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  async function handleFile(file: File) {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setState({ status: "error", message: "Solo se permiten archivos PDF." });
      return;
    }

    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setState({
        status: "error",
        message: `El archivo supera el límite de ${MAX_UPLOAD_MB} MB.`,
      });
      return;
    }

    setState({ status: "uploading", fileName: file.name, progress: 0 });

    try {
      const document = await uploadDocument(file, (progress) => {
        setState({ status: "uploading", fileName: file.name, progress });
      });
      setState({ status: "done", document });
      onUploaded(document);
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : "No se pudo cargar el archivo.",
      });
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);

    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  const uploading = state.status === "uploading";
  const doneDocument = state.status === "done" ? state.document : null;

  return (
    <div>
      {/* El input vive fuera del panel para que el botón superior siga funcionando. */}
      <input
        ref={inputRef}
        id="document-file"
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
          event.target.value = "";
        }}
      />

      {doneDocument ? (
        <div
          aria-live="polite"
          className="rounded-[4px] border border-line bg-paper p-5 shadow-[0_10px_30px_-24px_rgba(22,36,44,0.5)] sm:p-6"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-full border border-seal/45 bg-seal-wash text-seal">
                <CheckIcon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-seal-deep">Documento cargado</p>
                <p className="mt-1 truncate font-display text-lg font-medium">
                  {doneDocument.original_filename}
                </p>
                <p className="mt-1 text-xs text-ash">
                  {doneDocument.page_count} página
                  {doneDocument.page_count === 1 ? "" : "s"} ·{" "}
                  {formatBytes(doneDocument.size_bytes)} · SHA-256{" "}
                  {doneDocument.sha256.slice(0, 12)}…
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setState({ status: "idle" })}
              >
                Subir otro
              </Button>
              <Button size="sm" onClick={() => inputRef.current?.click()}>
                Seleccionar PDF
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <label
            htmlFor="document-file"
            onDragEnter={(event) => {
              event.preventDefault();
              dragDepth.current += 1;
              setDragging(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              event.preventDefault();
              dragDepth.current -= 1;
              if (dragDepth.current <= 0) setDragging(false);
            }}
            onDrop={onDrop}
            className={cn(
              "relative flex min-h-[204px] cursor-pointer flex-col items-center justify-center gap-4 rounded-[4px] border border-dashed px-6 py-9 text-center transition-colors",
              dragging
                ? "border-seal bg-seal-wash/60"
                : "border-line-strong bg-paper hover:border-ink hover:bg-wash/40",
              uploading && "pointer-events-none",
            )}
          >
            <span
              className={cn(
                "grid size-12 place-items-center rounded-[3px] transition-colors",
                dragging
                  ? "bg-seal text-paper"
                  : "border border-line bg-wash text-ink",
              )}
            >
              <UploadIcon className="size-5" />
            </span>

            {uploading ? (
              <div className="w-full max-w-sm" role="status" aria-live="polite">
                <div className="flex items-center justify-between gap-3 text-xs text-ash">
                  <span className="max-w-[70%] truncate">{state.fileName}</span>
                  <span className="font-mono tabular-nums">{state.progress}%</span>
                </div>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-line">
                  <div
                    className="h-1 rounded-full bg-seal transition-[width] duration-150"
                    style={{ width: `${state.progress}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-ash">Subiendo el documento…</p>
              </div>
            ) : (
              <>
                <div>
                  <p className="font-display text-lg font-medium">
                    Arrastre su PDF aquí
                  </p>
                  <p className="mt-1 text-sm text-ash">o elíjalo desde su equipo</p>
                </div>
                <span className="inline-flex h-9 items-center rounded-[3px] border border-line-strong px-4 text-xs font-medium">
                  Seleccionar archivo
                </span>
                <p className="text-[11px] text-ash">PDF, hasta {MAX_UPLOAD_MB} MB</p>
              </>
            )}
          </label>

          {state.status === "error" && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-3 rounded-[3px] border border-seal/35 bg-seal-wash/70 px-4 py-3 text-sm text-seal-deep"
            >
              <AlertIcon className="mt-0.5 size-4 shrink-0" />
              <p>{state.message}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
