"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { PDFDocumentProxy } from "pdfjs-dist";

import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CopyIcon,
  DownloadIcon,
  LockIcon,
  RefreshIcon,
  SignatureIcon,
  TrashIcon,
} from "@/components/icons";
import { SiteHeader } from "@/components/site-header";
import { buttonClasses } from "@/components/ui/button";
import {
  documentFileUrl,
  getDocument,
  signDocument,
  signedDocumentFileUrl,
} from "@/features/documents/api";
import type { DocumentRead } from "@/features/documents/types";
import { listPlacements, savePlacements } from "@/features/editor/api";
import { PageThumbnail } from "@/features/editor/page-thumbnail";
import { PdfPageSurface } from "@/features/editor/pdf-page";
import { PlacementBox } from "@/features/editor/placement-box";
import { clampInsidePage, type OrientedBox } from "@/features/editor/geometry";
import type { Placement, PlacementInput } from "@/features/editor/types";
import { listSignatures, signatureFileUrl } from "@/features/signatures/api";
import type { SignatureRead } from "@/features/signatures/types";
import { SigningRequestPanel } from "@/features/signing-requests/signing-request-panel";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";

const HISTORY_LIMIT = 40;

type EditorState = {
  items: Placement[];
  past: Placement[][];
  future: Placement[][];
  revision: number;
};

type Action =
  | { type: "load"; items: Placement[] }
  | { type: "add"; placement: Placement }
  | { type: "replace"; placement: Placement }
  | { type: "remove"; id: string }
  | { type: "begin" }
  | { type: "draft"; placement: Placement }
  | { type: "finish" }
  | { type: "undo" }
  | { type: "redo" };

const initialState: EditorState = {
  items: [],
  past: [],
  future: [],
  revision: 0,
};

function withPast(state: EditorState, items: Placement[]): EditorState {
  return {
    items,
    past: [...state.past, state.items].slice(-HISTORY_LIMIT),
    future: [],
    revision: state.revision + 1,
  };
}

function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case "load":
      return { items: action.items, past: [], future: [], revision: 0 };
    case "add":
      return withPast(state, [...state.items, action.placement]);
    case "replace":
      return withPast(
        state,
        state.items.map((item) =>
          item.id === action.placement.id ? action.placement : item,
        ),
      );
    case "remove":
      return withPast(
        state,
        state.items.filter((item) => item.id !== action.id),
      );
    case "begin":
      return {
        ...state,
        past: [...state.past, state.items].slice(-HISTORY_LIMIT),
        future: [],
      };
    case "draft":
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.placement.id ? action.placement : item,
        ),
      };
    case "finish":
      return { ...state, revision: state.revision + 1 };
    case "undo": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        items: previous,
        past: state.past.slice(0, -1),
        future: [state.items, ...state.future].slice(0, HISTORY_LIMIT),
        revision: state.revision + 1,
      };
    }
    case "redo": {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        items: next,
        past: [...state.past, state.items].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        revision: state.revision + 1,
      };
    }
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function toInput(placement: Placement): PlacementInput {
  return {
    signature_id: placement.signature_id,
    page_number: placement.page_number,
    x: placement.x,
    y: placement.y,
    width: placement.width,
    height: placement.height,
    rotation: placement.rotation,
  };
}

function toBox(placement: Placement): OrientedBox {
  return {
    x: placement.x,
    y: placement.y,
    width: placement.width,
    height: placement.height,
    rotation: placement.rotation,
  };
}

function normalizeRotation(value: number) {
  let rotation = value;
  while (rotation > 180) rotation -= 360;
  while (rotation <= -180) rotation += 360;
  return rotation;
}

const toolbarButton =
  "grid size-8 cursor-pointer place-items-center rounded-[3px] border border-transparent text-ink transition-colors hover:border-line hover:bg-wash disabled:pointer-events-none disabled:opacity-30";

function SaveStatus({
  state,
  onRetry,
}: {
  state: "saved" | "dirty" | "saving" | "error";
  onRetry: () => void;
}) {
  const labels = {
    saved: "Guardado",
    dirty: "Cambios sin guardar",
    saving: "Guardando…",
    error: "No se pudo guardar",
  } as const;

  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-[2px] border border-line bg-wash/60 px-2.5 py-1 text-xs text-ash"
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          state === "saved" ? "bg-ink" : state === "error" ? "bg-seal" : "bg-ash",
          state === "saving" && "animate-pulse",
        )}
        aria-hidden="true"
      />
      {labels[state]}
      {state === "error" && (
        <button
          type="button"
          onClick={onRetry}
          className="cursor-pointer text-[11px] text-seal underline underline-offset-2"
        >
          Reintentar
        </button>
      )}
    </span>
  );
}

function CenteredPanel({ children }: { children: ReactNode }) {
  return (
    <main
      id="contenido"
      tabIndex={-1}
      className="flex flex-1 items-center justify-center px-5 py-24"
    >
      <div className="w-full max-w-sm rounded-[4px] border border-line bg-paper p-8 text-center shadow-[0_18px_50px_-40px_rgba(22,36,44,0.6)]">
        {children}
      </div>
    </main>
  );
}

export function EditorView({ documentId }: { documentId: string }) {
  const [documentData, setDocumentData] = useState<DocumentRead | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [signatures, setSignatures] = useState<SignatureRead[]>([]);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "error">(
    "saved",
  );
  const [signState, setSignState] = useState<"idle" | "working" | "error">("idle");
  const [signError, setSignError] = useState<string | null>(null);
  const [state, dispatch] = useReducer(reducer, initialState);

  const itemsRef = useRef(state.items);
  const viewerRef = useRef<HTMLDivElement>(null);
  const saveSeq = useRef(0);
  const [viewerWidth, setViewerWidth] = useState(0);

  const locked = documentData?.status === "signed";
  const busy = signState === "working";
  const readOnly = locked || busy;

  const handleSigned = useCallback((document: DocumentRead) => {
    setDocumentData(document);
    setSelectedId(null);
    setSaveState("saved");
  }, []);

  useEffect(() => {
    itemsRef.current = state.items;
  }, [state.items]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;

    async function load() {
      setLoading(true);
      setLoadError(null);

      try {
        const [documentInfo, signatureList, placementList] = await Promise.all([
          getDocument(documentId),
          listSignatures(),
          listPlacements(documentId),
        ]);

        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const task = pdfjs.getDocument({ url: documentFileUrl(documentId) });
        loadingTask = task;
        const pdfDocument = await task.promise;
        if (cancelled) return;

        setDocumentData(documentInfo);
        setSignatures(signatureList.items);
        dispatch({ type: "load", items: placementList.items });
        setPdf(pdfDocument);
        setPage(1);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof ApiError
              ? error.message
              : "No fue posible abrir el documento. Intente de nuevo.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [documentId]);

  useEffect(() => {
    const element = viewerRef.current;
    if (!element) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setViewerWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [loading]);

  const buildPayload = useCallback(
    () =>
      itemsRef.current.map((item) =>
        toInput({ ...item, ...clampInsidePage(toBox(item)) }),
      ),
    [],
  );

  const persist = useCallback(async () => {
    const sequence = ++saveSeq.current;
    setSaveState("saving");

    try {
      // Red de seguridad: nunca enviamos una firma fuera de la página.
      await savePlacements(documentId, buildPayload());
      if (sequence === saveSeq.current) setSaveState("saved");
    } catch {
      if (sequence === saveSeq.current) setSaveState("error");
    }
  }, [buildPayload, documentId]);

  useEffect(() => {
    if (readOnly || state.revision === 0) return;

    setSaveState("dirty");
    const timer = setTimeout(() => {
      void persist();
    }, 650);

    return () => clearTimeout(timer);
  }, [persist, readOnly, state.revision]);

  useEffect(() => {
    if (saveState !== "dirty" && saveState !== "saving") return;

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState]);

  const selected = state.items.find((item) => item.id === selectedId) ?? null;
  const selectedSignature = selected
    ? (signatures.find((item) => item.id === selected.signature_id) ?? null)
    : null;

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    dispatch({ type: "remove", id: selectedId });
    setSelectedId(null);
  }, [selectedId]);

  const finalize = useCallback(async () => {
    if (!documentData || readOnly) return;

    setSignState("working");
    setSignError(null);

    try {
      if (saveState !== "saved") {
        await savePlacements(documentId, buildPayload());
        setSaveState("saved");
      }

      await signDocument(documentId);

      const deadline = Date.now() + 90_000;
      while (Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const latest = await getDocument(documentId);
        setDocumentData(latest);

        if (latest.status === "signed") {
          setSelectedId(null);
          setSignState("idle");
          setSaveState("saved");
          return;
        }
        if (latest.status === "failed") {
          throw new Error(
            "El proceso de firma falló. Revise la auditoría e intente de nuevo.",
          );
        }
      }

      throw new Error(
        "La firma está tardando más de lo esperado. Recargue la página en unos segundos.",
      );
    } catch (error) {
      setSignState("error");
      setSignError(
        error instanceof Error
          ? error.message
          : "No fue posible finalizar el documento.",
      );
    }
  }, [buildPayload, documentData, documentId, readOnly, saveState]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (readOnly) return;

      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        dispatch({ type: event.shiftKey ? "redo" : "undo" });
        return;
      }

      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        removeSelected();
        return;
      }

      if (
        selectedId &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
      ) {
        const current = state.items.find((item) => item.id === selectedId);
        if (!current) return;

        event.preventDefault();
        const step = event.shiftKey ? 0.02 : 0.005;
        const dx =
          event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
        const dy =
          event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;

        dispatch({
          type: "replace",
          placement: {
            ...current,
            ...clampInsidePage({
              ...toBox(current),
              x: clamp(current.x + dx, 0, 1),
              y: clamp(current.y + dy, 0, 1),
            }),
          },
        });
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [readOnly, selectedId, removeSelected, state.items]);

  const pageCount = documentData?.page_count ?? 1;

  const pageCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const placement of state.items) {
      counts.set(placement.page_number, (counts.get(placement.page_number) ?? 0) + 1);
    }
    return counts;
  }, [state.items]);

  const currentPlacements = state.items.filter(
    (placement) => placement.page_number === page,
  );

  function addSignature(signature: SignatureRead) {
    if (!documentData || readOnly) return;

    const meta = documentData.page_meta[page - 1];
    const rotation = (meta?.rotation ?? 0) % 180;
    const baseWidth = meta?.width ?? 595;
    const baseHeight = meta?.height ?? 842;
    const pageWidth = rotation === 90 ? baseHeight : baseWidth;
    const pageHeight = rotation === 90 ? baseWidth : baseHeight;
    const aspect = signature.width / signature.height;

    let width = 0.3;
    let height = (width * pageWidth) / (aspect * pageHeight);
    if (height > 0.3) {
      height = 0.3;
      width = (height * aspect * pageHeight) / pageWidth;
    }

    const placement: Placement = {
      id: crypto.randomUUID(),
      signature_id: signature.id,
      page_number: page,
      x: (1 - width) / 2,
      y: clamp(0.8 - height, 0.04, 1 - height),
      width,
      height,
      rotation: 0,
    };

    dispatch({ type: "add", placement });
    setSelectedId(placement.id);
  }

  function rotateSelected(delta: number) {
    if (!selected || readOnly) return;

    dispatch({
      type: "replace",
      placement: {
        ...selected,
        ...clampInsidePage({
          ...toBox(selected),
          rotation: normalizeRotation(selected.rotation + delta),
        }),
      },
    });
  }

  function duplicateSelected() {
    if (!selected || readOnly) return;

    const copy: Placement = {
      ...selected,
      ...clampInsidePage({
        ...toBox(selected),
        x: selected.x + 0.03,
        y: selected.y + 0.03,
      }),
      id: crypto.randomUUID(),
    };

    dispatch({ type: "add", placement: copy });
    setSelectedId(copy.id);
  }

  // Ajustar ancho: 100 % equivale a la página encajada en el visor.
  const fitWidth = Math.max(260, Math.min((viewerWidth || 640) - 48, 780));
  const pageWidth = fitWidth * zoom;

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col">
        <SiteHeader active="documents" />
        <CenteredPanel>
          <span className="mx-auto grid size-12 place-items-center rounded-full border border-line bg-wash">
            <RefreshIcon className="size-5 animate-spin text-ash" />
          </span>
          <p className="mt-5 font-display text-lg font-medium">Preparando el editor</p>
          <p className="mt-1.5 text-xs leading-relaxed text-ash">
            Cargando el documento y sus firmas…
          </p>
        </CenteredPanel>
      </div>
    );
  }

  if (loadError || !documentData || !pdf) {
    return (
      <div className="flex min-h-dvh flex-col">
        <SiteHeader active="documents" />
        <CenteredPanel>
          <p className="font-display text-lg font-medium">
            No se pudo abrir el documento
          </p>
          <p className="mt-2 text-xs leading-relaxed text-ash">
            {loadError ?? "El documento no está disponible."}
          </p>
          <Link
            href="/documents"
            className={buttonClasses({ className: "mt-6", size: "sm" })}
          >
            <ArrowLeft className="size-3.5" />
            Volver a documentos
          </Link>
        </CenteredPanel>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-wash/25">
      <SiteHeader active="documents" />

      <div className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 lg:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Link
              href="/documents"
              className="inline-flex shrink-0 items-center gap-1.5 text-xs text-ash transition-colors hover:text-ink"
            >
              <ArrowLeft className="size-3.5" />
              Documentos
            </Link>
            <span aria-hidden="true" className="hidden h-6 w-px bg-line sm:block" />
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-medium">
                {documentData.original_filename}
              </h1>
              <p className="mt-0.5 text-[11px] text-ash">
                {documentData.page_count}{" "}
                {documentData.page_count === 1 ? "página" : "páginas"} ·{" "}
                {formatBytes(documentData.size_bytes)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {locked ? (
              <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-seal px-2.5 py-1 text-[11px] font-medium text-paper">
                <LockIcon className="size-3.5" />
                Firmado
              </span>
            ) : (
              <SaveStatus state={saveState} onRetry={() => void persist()} />
            )}

            <div className="flex items-center rounded-[3px] border border-line bg-paper">
              <button
                type="button"
                onClick={() => dispatch({ type: "undo" })}
                disabled={readOnly || state.past.length === 0}
                className={toolbarButton}
                aria-label="Deshacer"
                title="Deshacer (Ctrl+Z)"
              >
                <RefreshIcon className="size-4 -scale-x-100" />
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: "redo" })}
                disabled={readOnly || state.future.length === 0}
                className={toolbarButton}
                aria-label="Rehacer"
                title="Rehacer (Ctrl+Shift+Z)"
              >
                <RefreshIcon className="size-4" />
              </button>
            </div>

            <a
              href={documentFileUrl(documentId)}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              Ver PDF
            </a>
          </div>
        </div>
      </div>

      <main id="contenido" tabIndex={-1} className="flex-1">
        <div className="mx-auto grid max-w-[1500px] gap-4 px-4 py-4 lg:grid-cols-[128px_minmax(0,1fr)_312px] lg:px-6">
          <aside className="hidden lg:block">
            <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pr-1">
              <p className="mb-2 text-xs text-ash">Páginas</p>
              <div className="space-y-2">
                {Array.from({ length: pageCount }, (_, index) => index + 1).map(
                  (number) => (
                    <PageThumbnail
                      key={number}
                      pdf={pdf}
                      pageNumber={number}
                      active={page === number}
                      count={pageCounts.get(number) ?? 0}
                      onSelect={() => setPage(number)}
                    />
                  ),
                )}
              </div>
            </div>
          </aside>

          <section className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center rounded-[3px] border border-line bg-paper">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(current - 1, 1))}
                  disabled={page <= 1}
                  className={toolbarButton}
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="min-w-16 px-2 text-center font-mono text-[11px] tabular-nums">
                  {page} / {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.min(current + 1, pageCount))}
                  disabled={page >= pageCount}
                  className={toolbarButton}
                  aria-label="Página siguiente"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              <div className="flex items-center rounded-[3px] border border-line bg-paper">
                <button
                  type="button"
                  onClick={() => setZoom((current) => Math.max(0.5, current - 0.25))}
                  disabled={zoom <= 0.5}
                  className={toolbarButton}
                  aria-label="Reducir zoom"
                >
                  −
                </button>
                <span className="min-w-14 px-1 text-center font-mono text-[11px] tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((current) => Math.min(2.5, current + 0.25))}
                  disabled={zoom >= 2.5}
                  className={toolbarButton}
                  aria-label="Ampliar zoom"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="cursor-pointer border-l border-line px-2.5 py-1.5 text-[11px] text-ash transition-colors hover:bg-wash hover:text-ink"
                >
                  Ajustar ancho
                </button>
              </div>
            </div>

            <div
              ref={viewerRef}
              className="min-h-[62vh] overflow-auto rounded-[4px] border border-line bg-wash/60 p-4 lg:p-6"
            >
              <PdfPageSurface pdf={pdf} pageNumber={page} cssWidth={pageWidth}>
                {currentPlacements.map((placement) => {
                  const signature = signatures.find(
                    (item) => item.id === placement.signature_id,
                  );
                  if (!signature) return null;

                  return (
                    <PlacementBox
                      key={placement.id}
                      placement={placement}
                      signature={signature}
                      imageUrl={signatureFileUrl(signature.id)}
                      selected={placement.id === selectedId}
                      locked={readOnly}
                      onSelect={() => setSelectedId(placement.id)}
                      onBegin={() => dispatch({ type: "begin" })}
                      onDraft={(next) => dispatch({ type: "draft", placement: next })}
                      onCommit={() => dispatch({ type: "finish" })}
                    />
                  );
                })}
              </PdfPageSurface>
            </div>

            <p className="mt-2 flex items-center gap-2 text-xs text-ash">
              {locked ? (
                <>
                  <LockIcon className="size-3.5 text-seal" />
                  Documento firmado. La versión original se conserva intacta.
                </>
              ) : (
                <>
                  <span aria-hidden="true" className="text-seal">
                    ×
                  </span>
                  Arrastre la firma para moverla. Use el tirador inferior derecho para
                  redimensionar y las flechas del teclado para ajustar.
                </>
              )}
            </p>
          </section>

          <aside className="space-y-4">
            <section className="overflow-hidden rounded-[4px] border border-line bg-paper">
              <header className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="font-sans text-sm font-medium">Documento</h2>
                <span className="text-[11px] text-ash">
                  {locked ? "Firmado" : busy ? "Procesando" : "Borrador"}
                </span>
              </header>

              {locked ? (
                <div className="space-y-3 p-4">
                  <p className="text-xs leading-relaxed text-ash">
                    El documento está firmado y ya no se puede editar. La versión firmada
                    incluye una hoja de constancia con los hashes.
                  </p>
                  <a
                    href={signedDocumentFileUrl(documentId)}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonClasses({ className: "w-full", size: "sm" })}
                  >
                    <DownloadIcon className="size-3.5" />
                    Descargar firmado
                  </a>
                  <a
                    href={documentFileUrl(documentId)}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonClasses({
                      variant: "secondary",
                      className: "w-full",
                      size: "sm",
                    })}
                  >
                    Ver original
                  </a>
                </div>
              ) : (
                <div className="space-y-3 p-4">
                  <p className="text-xs leading-relaxed text-ash">
                    Al finalizar, las firmas se estampan sobre el PDF y se agrega una hoja
                    de constancia con los hashes.
                  </p>
                  <button
                    type="button"
                    onClick={() => void finalize()}
                    disabled={readOnly || state.items.length === 0}
                    className={buttonClasses({
                      variant: "seal",
                      className: "w-full",
                      size: "sm",
                    })}
                  >
                    {busy ? "Firmando…" : "Finalizar y firmar"}
                  </button>
                  {state.items.length === 0 && (
                    <p className="text-[11px] leading-relaxed text-ash">
                      Coloque al menos una firma sobre el documento.
                    </p>
                  )}
                  {signError && (
                    <p className="rounded-[2px] border border-seal/35 bg-seal-wash/70 px-3 py-2 text-[11px] leading-relaxed text-seal-deep">
                      {signError}
                    </p>
                  )}
                </div>
              )}
            </section>

            {!locked && (
              <SigningRequestPanel documentId={documentId} onSigned={handleSigned} />
            )}

            <section className="overflow-hidden rounded-[4px] border border-line bg-paper">
              <header className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="font-sans text-sm font-medium">Firmas</h2>
                <Link
                  href="/signatures"
                  className="text-[11px] text-ash underline underline-offset-4 transition-colors hover:text-ink"
                >
                  Administrar
                </Link>
              </header>

              {signatures.length === 0 ? (
                <div className="p-4">
                  <p className="text-xs leading-relaxed text-ash">
                    Todavía no tiene firmas guardadas.
                  </p>
                  <Link
                    href="/signatures"
                    className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-ink underline underline-offset-4"
                  >
                    Crear una firma
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="max-h-[320px] space-y-1 overflow-y-auto p-2">
                  {signatures.map((signature) => (
                    <button
                      key={signature.id}
                      type="button"
                      onClick={() => addSignature(signature)}
                      disabled={readOnly}
                      className="group flex w-full cursor-pointer items-center gap-3 rounded-[3px] border border-transparent p-1.5 text-left transition-colors hover:border-line hover:bg-wash/60 disabled:pointer-events-none disabled:opacity-40"
                      title={
                        readOnly
                          ? "El documento ya está finalizado"
                          : "Colocar en la página actual"
                      }
                    >
                      <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded-[2px] border border-line bg-white p-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={signatureFileUrl(signature.id)}
                          alt=""
                          className="max-h-full max-w-full object-contain"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">
                          {signature.name}
                        </span>
                        <span className="mt-0.5 block font-mono text-[9px] text-ash">
                          {signature.width}×{signature.height}
                        </span>
                      </span>
                      <SignatureIcon className="size-4 shrink-0 text-ash transition-colors group-hover:text-ink" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-[4px] border border-line bg-paper">
              <header className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="font-sans text-sm font-medium">Firma seleccionada</h2>
                <span className="text-[11px] text-ash">Página {page}</span>
              </header>

              {selected && selectedSignature ? (
                <div className="space-y-4 p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded-[2px] border border-line bg-white p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={signatureFileUrl(selectedSignature.id)}
                        alt=""
                        className="max-h-full max-w-full object-contain"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-medium">
                        {selectedSignature.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ash">
                        Pág. {selected.page_number} · {Math.round(selected.width * 100)} %
                        del ancho
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => rotateSelected(-90)}
                      disabled={readOnly}
                      className={buttonClasses({
                        variant: "secondary",
                        className: "text-[11px]",
                        size: "sm",
                      })}
                    >
                      <RefreshIcon className="size-3.5 -scale-x-100" />
                      −90°
                    </button>
                    <button
                      type="button"
                      onClick={() => rotateSelected(90)}
                      disabled={readOnly}
                      className={buttonClasses({
                        variant: "secondary",
                        className: "text-[11px]",
                        size: "sm",
                      })}
                    >
                      <RefreshIcon className="size-3.5" />
                      +90°
                    </button>
                    <button
                      type="button"
                      onClick={duplicateSelected}
                      disabled={readOnly}
                      className={buttonClasses({
                        variant: "secondary",
                        className: "text-[11px]",
                        size: "sm",
                      })}
                    >
                      <CopyIcon className="size-3.5" />
                      Duplicar
                    </button>
                    <button
                      type="button"
                      onClick={removeSelected}
                      disabled={readOnly}
                      className={buttonClasses({
                        variant: "secondary",
                        className: "text-[11px]",
                        size: "sm",
                      })}
                    >
                      <TrashIcon className="size-3.5" />
                      Eliminar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="p-4 text-xs leading-relaxed text-ash">
                  Seleccione una firma sobre el documento para moverla, girarla,
                  duplicarla o eliminarla. Las flechas del teclado la ajustan.
                </p>
              )}
            </section>

            <section className="rounded-[4px] border border-line bg-wash/45 p-4">
              <p className="text-xs font-medium">Guardado automático</p>
              <p className="mt-1.5 text-xs leading-relaxed text-ash">
                Cada cambio de posición se guarda solo. Las coordenadas son relativas a
                la página, así que se mantienen al cambiar el zoom.
              </p>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
