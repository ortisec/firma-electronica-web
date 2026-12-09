"use client";

import { useRef, useState, type DragEvent, type RefObject } from "react";

import { CheckIcon, FileIcon, UploadIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { MAX_UPLOAD_MB, uploadDocument } from "@/features/documents/api";
import type { DocumentRead } from "@/features/documents/types";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/cn";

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

  if (state.status === "done") {
    return (
      <div className="border border-ink bg-ink p-6 text-paper sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center border border-paper/25">
              <CheckIcon className="size-4" />
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-paper/50">
                Documento cargado
              </p>
              <p className="mt-1.5 text-sm font-medium">{state.document.original_filename}</p>
              <p className="mt-1 text-xs text-paper/60">
                {state.document.page_count} página{state.document.page_count === 1 ? "" : "s"} ·{" "}
                {formatBytes(state.document.size_bytes)} · SHA-256{" "}
                {state.document.sha256.slice(0, 12)}…
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="border-paper/30 bg-transparent text-paper hover:bg-paper/10"
              onClick={() => setState({ status: "idle" })}
            >
              Subir otro
            </Button>
            <Button
              variant="secondary"
              className="border-paper bg-paper text-ink hover:bg-paper/90"
              onClick={() => inputRef.current?.click()}
            >
              Seleccionar PDF
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const uploading = state.status === "uploading";

  return (
    <div>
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
          "relative flex min-h-44 cursor-pointer flex-col items-center justify-center gap-4 border border-dashed px-6 py-10 text-center transition-colors",
          dragging
            ? "border-ink bg-mist"
            : "border-ink/30 bg-paper hover:border-ink hover:bg-mist/60",
          uploading && "pointer-events-none opacity-70",
        )}
      >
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

        <span className="grid size-11 place-items-center border border-line bg-paper">
          <UploadIcon className={cn("size-5", dragging ? "text-ink" : "text-ash")} />
        </span>

        {uploading ? (
          <div className="w-full max-w-sm">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
              <span className="max-w-[70%] truncate normal-case tracking-normal">
                {state.fileName}
              </span>
              <span className="tabular-nums">{state.progress}%</span>
            </div>
            <div className="mt-2 h-1 w-full bg-line">
              <div
                className="h-1 bg-ink transition-[width] duration-150"
                style={{ width: `${state.progress}%` }}
              />
            </div>
          </div>
        ) : (
          <>
            <div>
              <p className="text-sm font-medium">
                Arrastre su PDF aquí o haga clic para seleccionarlo
              </p>
              <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                PDF · Máximo {MAX_UPLOAD_MB} MB
              </p>
            </div>
            <span className="inline-flex h-9 items-center border border-ink px-4 text-xs font-medium">
              Seleccionar archivo
            </span>
          </>
        )}
      </label>

      {state.status === "error" && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-3 border border-ink bg-mist px-4 py-3 text-sm"
        >
          <FileIcon className="mt-0.5 size-4 shrink-0" />
          <p>{state.message}</p>
        </div>
      )}
    </div>
  );
}
