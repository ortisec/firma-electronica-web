"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import type { PDFDocumentProxy } from "pdfjs-dist";

import { Logo } from "@/components/logo";
import { ArrowRight, RefreshIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/button";
import { PdfPageSurface } from "@/features/editor/pdf-page";
import {
  acceptPublicSigning,
  getPublicSigning,
  markPublicViewed,
  publicDocumentUrl,
  publicSignatureUrl,
  publicSignedUrl,
  rejectPublicSigning,
  type PublicSigningRequest,
  type PublicSigningStatus,
} from "@/features/public-signing/api";
import { cn } from "@/lib/cn";

const STATUS_LABELS: Record<PublicSigningStatus, string> = {
  invited: "Pendiente",
  viewed: "Pendiente",
  processing: "Firmando",
  signed: "Firmado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
  expired: "Expirado",
  failed: "Error",
};

const ACTIVE: PublicSigningStatus[] = ["invited", "viewed"];

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("es", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

const control =
  "grid size-8 cursor-pointer place-items-center border border-transparent text-ink transition-colors hover:border-line hover:bg-mist disabled:pointer-events-none disabled:opacity-30";

function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-mist/30">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Logo />
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
            Firma electrónica
          </span>
        </div>
      </header>
      {children}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-20">
      <div className="w-full max-w-md border border-line bg-paper p-8 text-center">
        {children}
      </div>
    </main>
  );
}

export function PublicSignView({ token }: { token: string }) {
  const [info, setInfo] = useState<PublicSigningRequest | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [viewerWidth, setViewerWidth] = useState(0);
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const viewerRef = useRef<HTMLDivElement>(null);
  const viewed = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;

    async function load() {
      try {
        const request = await getPublicSigning(token);
        if (cancelled) return;

        setInfo(request);
        setFullName((current) => current || request.recipient_name || "");

        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const task = pdfjs.getDocument({ url: publicDocumentUrl(token) });
        loadingTask = task;
        const document = await task.promise;
        if (cancelled) return;
        setPdf(document);

        if (ACTIVE.includes(request.status) && !viewed.current) {
          viewed.current = true;
          markPublicViewed(token)
            .then((updated) => {
              if (!cancelled) setInfo(updated);
            })
            .catch(() => undefined);
        }
      } catch (cause) {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : "No fue posible abrir el enlace",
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
  }, [token]);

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

  const status = info?.status ?? "invited";
  const processing = status === "processing";

  useEffect(() => {
    if (!processing) return;

    let cancelled = false;
    const timer = setInterval(() => {
      getPublicSigning(token)
        .then((updated) => {
          if (!cancelled) setInfo(updated);
        })
        .catch(() => undefined);
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [processing, token]);

  const signaturesById = useMemo(() => {
    const map = new Map<string, PublicSigningRequest["signatures"][number]>();
    for (const signature of info?.signatures ?? []) {
      map.set(signature.id, signature);
    }
    return map;
  }, [info]);

  async function handleAccept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !info) return;

    setBusy(true);
    setActionError(null);
    try {
      const updated = await acceptPublicSigning(token, fullName.trim());
      setInfo(updated);
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "No fue posible firmar el documento",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (busy || !info) return;

    setBusy(true);
    setActionError(null);
    try {
      const updated = await rejectPublicSigning(token, reason.trim());
      setInfo(updated);
      setRejecting(false);
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "No fue posible rechazar el documento",
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <PublicShell>
        <Centered>
          <span className="mx-auto grid size-11 place-items-center border border-line bg-mist">
            <RefreshIcon className="size-5 animate-spin text-ash" />
          </span>
          <p className="mt-5 text-sm font-medium">Abriendo el documento</p>
          <p className="mt-1.5 text-xs text-ash">Verificando el enlace de firma…</p>
        </Centered>
      </PublicShell>
    );
  }

  if (error || !info) {
    return (
      <PublicShell>
        <Centered>
          <p className="text-sm font-medium">Enlace no disponible</p>
          <p className="mt-2 text-xs leading-relaxed text-ash">
            {error ?? "El enlace no es válido o ya fue utilizado."}
          </p>
        </Centered>
      </PublicShell>
    );
  }

  const pageCount = info.page_count;
  const currentPlacements = info.placements.filter(
    (placement) => placement.page_number === page,
  );
  const pageWidth =
    Math.max(260, Math.min(viewerWidth || 620, 780)) * zoom;

  return (
    <PublicShell>
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:px-6">
        <section className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center border border-line bg-paper">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(current - 1, 1))}
                disabled={page <= 1}
                className={control}
                aria-label="Página anterior"
              >
                ←
              </button>
              <span className="min-w-16 px-2 text-center font-mono text-[11px] tabular-nums">
                {page} / {pageCount}
              </span>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(current + 1, pageCount))}
                disabled={page >= pageCount}
                className={control}
                aria-label="Página siguiente"
              >
                →
              </button>
            </div>

            <div className="flex items-center border border-line bg-paper">
              <button
                type="button"
                onClick={() => setZoom((current) => Math.max(0.5, current - 0.25))}
                disabled={zoom <= 0.5}
                className={control}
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
                className={control}
                aria-label="Ampliar zoom"
              >
                +
              </button>
            </div>
          </div>

          <div
            ref={viewerRef}
            className="max-h-[calc(100dvh-10rem)] overflow-auto border border-line bg-mist/50 p-4"
          >
            {pdf ? (
              <PdfPageSurface pdf={pdf} pageNumber={page} cssWidth={pageWidth}>
                {currentPlacements.map((placement, index) => {
                  const signature = signaturesById.get(placement.signature_id);
                  if (!signature) return null;

                  return (
                    <div
                      key={`${placement.signature_id}-${index}`}
                      className="pointer-events-none absolute"
                      style={{
                        left: `${placement.x * 100}%`,
                        top: `${placement.y * 100}%`,
                        width: `${placement.width * 100}%`,
                        height: `${placement.height * 100}%`,
                        transform: `rotate(${placement.rotation}deg)`,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={publicSignatureUrl(token, signature.id)}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    </div>
                  );
                })}
              </PdfPageSurface>
            ) : (
              <div className="grid h-64 place-items-center text-xs text-ash">
                Cargando documento…
              </div>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="border border-line bg-paper">
            <header className="flex items-center justify-between border-b border-line px-4 py-3">
              <h1 className="text-sm font-medium">Firma del documento</h1>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]",
                  status === "signed"
                    ? "border-ink bg-ink text-paper"
                    : "border-line bg-paper text-ink",
                )}
              >
                <span
                  className={cn(
                    "size-1.5",
                    status === "signed" ? "bg-paper" : "bg-ink",
                  )}
                  aria-hidden="true"
                />
                {STATUS_LABELS[status]}
              </span>
            </header>

            <div className="space-y-4 p-4">
              <div>
                <p className="truncate text-sm font-medium">
                  {info.document_filename}
                </p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ash">
                  {info.page_count} páginas · {info.placements.length} firma
                  {info.placements.length === 1 ? "" : "s"}
                </p>
              </div>

              <dl className="space-y-2 border-t border-line pt-3 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-ash">Firmante</dt>
                  <dd className="truncate text-right font-medium">
                    {info.recipient_name ?? info.recipient_email}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ash">Vence</dt>
                  <dd className="text-right">{formatDate(info.expires_at)}</dd>
                </div>
              </dl>

              {ACTIVE.includes(status) && (
                <form onSubmit={handleAccept} className="space-y-3 border-t border-line pt-4">
                  <label className="block font-mono text-[9px] uppercase tracking-[0.14em] text-ash">
                    Nombre completo
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    className="w-full border border-line bg-paper px-3 py-2 text-xs outline-none focus:border-ink"
                    placeholder="Su nombre"
                  />
                  <button
                    type="submit"
                    disabled={busy || !fullName.trim()}
                    className={buttonClasses({
                      className:
                        "h-10 w-full px-3 text-xs disabled:pointer-events-none disabled:opacity-40",
                    })}
                  >
                    {busy ? "Firmando…" : "Firmar documento"}
                  </button>
                  <p className="text-[11px] leading-relaxed text-ash">
                    Al firmar se estampan las firmas preparadas y se agrega una
                    constancia con los hashes. El enlace deja de ser válido.
                  </p>

                  {rejecting ? (
                    <div className="space-y-2 border-t border-line pt-3">
                      <textarea
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        placeholder="Motivo del rechazo (opcional)"
                        rows={2}
                        className="w-full border border-line bg-paper px-3 py-2 text-xs outline-none focus:border-ink"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReject()}
                          disabled={busy}
                          className={buttonClasses({
                            variant: "secondary",
                            className:
                              "h-9 flex-1 px-3 text-xs disabled:pointer-events-none disabled:opacity-40",
                          })}
                        >
                          Confirmar rechazo
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejecting(false)}
                          className={buttonClasses({
                            variant: "secondary",
                            className: "h-9 px-3 text-xs",
                          })}
                        >
                          Volver
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRejecting(true)}
                      className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.14em] text-ash underline underline-offset-4 hover:text-ink"
                    >
                      Rechazar documento
                    </button>
                  )}
                </form>
              )}

              {processing && (
                <div className="border-t border-line pt-4">
                  <span className="grid size-9 place-items-center border border-line bg-mist">
                    <RefreshIcon className="size-4 animate-spin text-ash" />
                  </span>
                  <p className="mt-3 text-xs leading-relaxed text-ash">
                    Estamos firmando el documento. Esta página se actualizará sola
                    en unos segundos.
                  </p>
                </div>
              )}

              {status === "signed" && (
                <div className="space-y-3 border-t border-line pt-4">
                  <p className="text-xs leading-relaxed text-ash">
                    El documento quedó firmado. Descargue la versión firmada; incluye
                    la hoja de constancia.
                  </p>
                  <a
                    href={publicSignedUrl(token)}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonClasses({
                      className: "h-10 w-full px-3 text-xs",
                    })}
                  >
                    Descargar firmado
                    <ArrowRight className="size-3.5" />
                  </a>
                </div>
              )}

              {status === "rejected" && (
                <div className="border-t border-line pt-4">
                  <p className="text-xs leading-relaxed text-ash">
                    El documento fue rechazado y el enlace ya no se puede usar.
                  </p>
                  {info.rejection_reason ? (
                    <p className="mt-2 border border-line bg-mist px-3 py-2 text-[11px] leading-relaxed text-ink">
                      {info.rejection_reason}
                    </p>
                  ) : null}
                </div>
              )}

              {(status === "cancelled" ||
                status === "expired" ||
                status === "failed") && (
                <div className="border-t border-line pt-4">
                  <p className="text-xs leading-relaxed text-ash">
                    {status === "cancelled"
                      ? "Quien envió el documento canceló esta solicitud."
                      : status === "expired"
                        ? "Este enlace expiró. Solicite uno nuevo."
                        : "No se pudo completar la firma del documento."}
                  </p>
                </div>
              )}

              {actionError && (
                <p className="border border-line bg-mist px-3 py-2 text-[11px] leading-relaxed text-ink">
                  {actionError}
                </p>
              )}
            </div>
          </section>

          <section className="border border-line bg-mist/40 p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ash">
              Verifique el enlace
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-ash">
              Este enlace es personal y de un solo uso. No lo comparta. Si no
              esperaba esta invitación, rechácela o ignore el mensaje.
            </p>
          </section>
        </aside>
      </main>
    </PublicShell>
  );
}
