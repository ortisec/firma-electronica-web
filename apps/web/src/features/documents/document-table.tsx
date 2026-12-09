import { ArrowRight, DownloadIcon, FileIcon } from "@/components/icons";
import { documentFileUrl, signedDocumentFileUrl } from "@/features/documents/api";
import type { DocumentRead } from "@/features/documents/types";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatBytes, formatDate, statusLabel } from "@/lib/format";

type DocumentTableProps = {
  documents: DocumentRead[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
};

function StatusBadge({ status }: { status: string }) {
  const signed = status === "signed";
  const failed = status === "failed";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1 text-[11px] font-medium",
        signed && "border-seal bg-seal text-paper",
        failed && "border-seal/35 bg-seal-wash text-seal-deep",
        !signed && !failed && "border-line bg-wash text-ink",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          signed ? "bg-paper" : failed ? "bg-seal" : "bg-ink",
        )}
      />
      {statusLabel(status)}
    </span>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-[3px] border border-line bg-wash text-ash">
        <FileIcon className="size-5" />
      </span>
      <p className="mt-5 font-display text-lg font-medium">Aún no hay documentos</p>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-ash">
        Suba un PDF en el área superior para preparar su primera firma.
      </p>
      <div aria-hidden="true" className="mt-6 flex w-full max-w-[220px] items-center gap-2">
        <span className="text-xs text-seal">×</span>
        <span className="h-px flex-1 bg-line-strong" />
      </div>
    </div>
  );
}

function LoadingRows() {
  return (
    <div className="divide-y divide-line" aria-label="Cargando documentos">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-4 px-5 py-5">
          <div className="size-9 animate-pulse rounded-[3px] bg-wash" />
          <div className="flex-1 space-y-2">
            <div className="h-2.5 w-1/3 animate-pulse rounded bg-wash" />
            <div className="h-2 w-1/5 animate-pulse rounded bg-wash" />
          </div>
          <div className="h-2.5 w-16 animate-pulse rounded bg-wash" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 border-l-2 border-seal px-5 py-8">
      <p className="text-sm">{message}</p>
      <button type="button" onClick={onRetry} className="link-quiet cursor-pointer text-xs">
        Reintentar
      </button>
    </div>
  );
}

export function DocumentTable({ documents, loading, error, onRetry }: DocumentTableProps) {
  return (
    <div className="overflow-hidden rounded-[4px] border border-line bg-paper">
      <div className="hidden grid-cols-[minmax(0,1fr)_72px_96px_112px_124px_180px] items-center gap-4 border-b border-line bg-wash/60 px-5 py-3 text-xs text-ash md:grid">
        <span>Documento</span>
        <span className="text-right">Páginas</span>
        <span className="text-right">Tamaño</span>
        <span>Estado</span>
        <span>Fecha</span>
        <span className="text-right">Acciones</span>
      </div>

      {loading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : documents.length === 0 ? (
        <EmptyState />
      ) : (
        <ul className="divide-y divide-line">
          {documents.map((document) => {
            const signed = document.status === "signed";

            return (
              <li
                key={document.id}
                className="grid grid-cols-1 gap-3 px-4 py-4 transition-colors hover:bg-wash/50 md:grid-cols-[minmax(0,1fr)_72px_96px_112px_124px_180px] md:items-center md:gap-4 md:px-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-[3px] border border-line bg-paper text-ash">
                    <FileIcon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {document.original_filename}
                    </p>
                    <p className="mt-1 truncate font-mono text-[10px] text-ash">
                      SHA-256 {document.sha256.slice(0, 16)}…
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2.5 md:hidden">
                      <StatusBadge status={document.status} />
                      <span className="text-[11px] text-ash">
                        {document.page_count} pág. · {formatBytes(document.size_bytes)}
                      </span>
                    </div>
                  </div>
                </div>

                <span className="hidden text-right font-mono text-xs tabular-nums md:block">
                  {document.page_count}
                </span>
                <span className="hidden text-right font-mono text-xs tabular-nums md:block">
                  {formatBytes(document.size_bytes)}
                </span>
                <span className="hidden md:block">
                  <StatusBadge status={document.status} />
                </span>
                <span className="hidden text-xs text-ash md:block">
                  {formatDate(document.created_at)}
                </span>

                <div className="flex items-center justify-between gap-3 border-t border-line/70 pt-3 md:justify-end md:border-0 md:pt-0">
                  <a
                    href={documentFileUrl(document.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="whitespace-nowrap text-xs text-ash transition-colors hover:text-ink"
                  >
                    Ver PDF
                  </a>
                  <a
                    href={
                      signed
                        ? signedDocumentFileUrl(document.id)
                        : `/documents/${document.id}/editor`
                    }
                    target={signed ? "_blank" : undefined}
                    rel={signed ? "noreferrer" : undefined}
                    className={buttonClasses({
                      variant: signed ? "secondary" : "primary",
                      size: "sm",
                      className: "h-8 gap-1.5 whitespace-nowrap px-3 text-[11px]",
                    })}
                  >
                    {signed ? "Descargar" : "Firmar"}
                    {signed ? (
                      <DownloadIcon className="size-3.5" />
                    ) : (
                      <ArrowRight className="size-3.5" />
                    )}
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
