import { ArrowRight, FileIcon } from "@/components/icons";
import { documentFileUrl, signedDocumentFileUrl } from "@/features/documents/api";
import type { DocumentRead } from "@/features/documents/types";
import { formatBytes, formatDate, statusLabel } from "@/lib/format";

type DocumentTableProps = {
  documents: DocumentRead[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 border border-line bg-mist px-2 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ink">
      <span className="size-1.5 bg-ink" aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <span className="grid size-11 place-items-center border border-line bg-mist">
        <FileIcon className="size-5 text-ash" />
      </span>
      <p className="mt-5 text-sm font-medium">Aún no hay documentos</p>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-ash">
        Suba un PDF en el área superior para preparar su primera firma.
      </p>
    </div>
  );
}

function LoadingRows() {
  return (
    <div className="divide-y divide-line" aria-label="Cargando documentos">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-4 px-5 py-5">
          <div className="size-8 animate-pulse bg-mist" />
          <div className="flex-1 space-y-2">
            <div className="h-2.5 w-1/3 animate-pulse bg-mist" />
            <div className="h-2 w-1/5 animate-pulse bg-mist" />
          </div>
          <div className="h-2.5 w-16 animate-pulse bg-mist" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 px-5 py-8">
      <p className="text-sm">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.18em] text-ash underline underline-offset-4 hover:text-ink"
      >
        Reintentar
      </button>
    </div>
  );
}

export function DocumentTable({ documents, loading, error, onRetry }: DocumentTableProps) {
  return (
    <div className="border border-line">
      <div className="hidden grid-cols-[minmax(0,1fr)_80px_100px_120px_130px_128px] items-center gap-4 border-b border-line bg-mist px-5 py-3 font-mono text-[9px] uppercase tracking-[0.18em] text-ash md:grid">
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
          {documents.map((document) => (
            <li
              key={document.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 transition-colors hover:bg-mist/50 md:grid-cols-[minmax(0,1fr)_80px_100px_120px_130px_128px]"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center border border-line bg-paper">
                  <FileIcon className="size-4 text-ash" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{document.original_filename}</p>
                  <p className="mt-1 truncate font-mono text-[10px] text-ash">
                    SHA-256 {document.sha256.slice(0, 16)}…
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 md:hidden">
                    <StatusBadge status={document.status} />
                    <span className="font-mono text-[10px] text-ash">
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
              <span className="hidden font-mono text-[11px] text-ash md:block">
                {formatDate(document.created_at)}
              </span>
              <div className="flex items-center justify-end gap-3">
                <a
                  href={documentFileUrl(document.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[10px] uppercase tracking-[0.14em] text-ash transition-colors hover:text-ink"
                >
                  PDF
                </a>
                <a
                  href={
                    document.status === "signed"
                      ? signedDocumentFileUrl(document.id)
                      : `/documents/${document.id}/editor`
                  }
                  target={document.status === "signed" ? "_blank" : undefined}
                  rel={document.status === "signed" ? "noreferrer" : undefined}
                  className="group inline-flex items-center gap-1.5 border border-ink px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink transition-colors hover:bg-ink hover:text-paper"
                >
                  {document.status === "signed" ? "Firmado" : "Firmar"}
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
