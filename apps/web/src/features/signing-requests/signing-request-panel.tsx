"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { CopyIcon, RefreshIcon, TrashIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/button";
import { getDocument } from "@/features/documents/api";
import type { DocumentRead } from "@/features/documents/types";
import {
  cancelSigningRequest,
  createSigningRequest,
  listSigningRequests,
  resendSigningRequest,
  type SigningRequest,
  type SigningRequestStatus,
} from "@/features/signing-requests/api";
import { cn } from "@/lib/cn";

const STATUS_LABELS: Record<SigningRequestStatus, string> = {
  invited: "Enviado",
  viewed: "Visto",
  processing: "Firmando",
  signed: "Firmado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
  expired: "Expirado",
  failed: "Error",
};

const ACTIVE: SigningRequestStatus[] = ["invited", "viewed", "processing"];

function formatMoment(iso: string): string {
  return new Intl.DateTimeFormat("es", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function StatusChip({ status }: { status: SigningRequestStatus }) {
  const filled = status === "signed";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]",
        filled
          ? "border-ink bg-ink text-paper"
          : status === "rejected" || status === "failed"
            ? "border-line bg-mist text-ash"
            : "border-line bg-paper text-ink",
      )}
    >
      <span
        className={cn("size-1.5", filled ? "bg-paper" : "bg-ink")}
        aria-hidden="true"
      />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function SigningRequestPanel({
  documentId,
  onSigned,
}: {
  documentId: string;
  onSigned: (document: DocumentRead) => void;
}) {
  const [items, setItems] = useState<SigningRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [days, setDays] = useState(7);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [linkEmail, setLinkEmail] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    const list = await listSigningRequests(documentId);
    setItems(list.items);
    return list.items;
  }, [documentId]);

  useEffect(() => {
    let cancelled = false;

    refresh()
      .catch((cause) => {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : "No fue posible cargar las solicitudes",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const hasActive = items.some((item) => ACTIVE.includes(item.status));

  useEffect(() => {
    if (!hasActive) return;

    let cancelled = false;
    const timer = setInterval(() => {
      refresh()
        .then(async () => {
          const document = await getDocument(documentId);
          if (!cancelled && document.status === "signed") onSigned(document);
        })
        .catch(() => undefined);
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [documentId, hasActive, onSigned, refresh]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;

    setSending(true);
    setError(null);
    setCopied(false);

    try {
      const created = await createSigningRequest(documentId, {
        recipient_email: email.trim(),
        recipient_name: name.trim() || null,
        expires_in_days: days,
      });
      setItems((current) => [created, ...current]);
      setLink(created.signer_url);
      setLinkEmail(created.recipient_email);
      setEmail("");
      setName("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible crear la solicitud",
      );
    } finally {
      setSending(false);
    }
  }

  async function handleResend(request: SigningRequest) {
    setError(null);
    try {
      const updated = await resendSigningRequest(documentId, request.id);
      setItems((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setLink(updated.signer_url);
      setLinkEmail(updated.recipient_email);
      setCopied(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible reenviar la solicitud",
      );
    }
  }

  async function handleCancel(request: SigningRequest) {
    if (
      !window.confirm(
        `¿Cancelar la solicitud enviada a ${request.recipient_email}?`,
      )
    ) {
      return;
    }

    setError(null);
    try {
      const updated = await cancelSigningRequest(documentId, request.id);
      setItems((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      if (linkEmail === updated.recipient_email) {
        setLink(null);
        setLinkEmail(null);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible cancelar la solicitud",
      );
    }
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="border border-line bg-paper">
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-medium">Solicitudes de firma</h2>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ash">
          {items.length} enviada{items.length === 1 ? "" : "s"}
        </span>
      </header>

      {loading ? (
        <p className="p-4 text-xs text-ash">Cargando solicitudes…</p>
      ) : (
        <div className="divide-y divide-line">
          {items.length === 0 ? (
            <p className="p-4 text-xs leading-relaxed text-ash">
              Aún no envió este documento a ningún firmante.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <li key={item.id} className="space-y-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">
                        {item.recipient_name ?? item.recipient_email}
                      </p>
                      {item.recipient_name && (
                        <p className="truncate font-mono text-[10px] text-ash">
                          {item.recipient_email}
                        </p>
                      )}
                      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ash">
                        {item.responded_at
                          ? `Respondió ${formatMoment(item.responded_at)}`
                          : `Vence ${formatMoment(item.expires_at)}`}
                      </p>
                    </div>
                    <StatusChip status={item.status} />
                  </div>

                  {item.rejection_reason && (
                    <p className="border border-line bg-mist px-2 py-1.5 text-[11px] leading-relaxed text-ink">
                      {item.rejection_reason}
                    </p>
                  )}

                  {ACTIVE.includes(item.status) && (
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleResend(item)}
                        className="inline-flex cursor-pointer items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ash underline underline-offset-4 hover:text-ink"
                      >
                        <RefreshIcon className="size-3" />
                        Reenviar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCancel(item)}
                        className="inline-flex cursor-pointer items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ash underline underline-offset-4 hover:text-ink"
                      >
                        <TrashIcon className="size-3" />
                        Cancelar
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {link && (
            <div className="space-y-2 border-t border-line bg-mist/50 p-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ash">
                Enlace para {linkEmail}
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={link}
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-w-0 flex-1 border border-line bg-paper px-2 py-1.5 font-mono text-[10px] text-ink"
                />
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className={buttonClasses({
                    variant: "secondary",
                    className: "h-8 shrink-0 px-2 text-[10px]",
                  })}
                >
                  <CopyIcon className="size-3.5" />
                  {copied ? "Copiado" : "Copiar"}
                </button>
              </div>
              <p className="text-[10px] leading-relaxed text-ash">
                También enviamos este enlace por correo. Es de un solo uso.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-2 p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ash">
              Enviar a un firmante
            </p>
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="correo@ejemplo.com"
              className="w-full border border-line bg-paper px-3 py-2 text-xs outline-none focus:border-ink"
            />
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nombre del firmante (opcional)"
              className="w-full border border-line bg-paper px-3 py-2 text-xs outline-none focus:border-ink"
            />
            <div className="flex items-center gap-2">
              <select
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
                className="h-9 flex-1 cursor-pointer border border-line bg-paper px-2 text-xs outline-none focus:border-ink"
              >
                <option value={3}>Vence en 3 días</option>
                <option value={7}>Vence en 7 días</option>
                <option value={15}>Vence en 15 días</option>
                <option value={30}>Vence en 30 días</option>
              </select>
              <button
                type="submit"
                disabled={sending || hasActive}
                className={buttonClasses({
                  className:
                    "h-9 shrink-0 px-3 text-xs disabled:pointer-events-none disabled:opacity-40",
                })}
              >
                {sending ? "Enviando…" : "Enviar enlace"}
              </button>
            </div>
            {hasActive && (
              <p className="text-[10px] leading-relaxed text-ash">
                Hay una solicitud activa. Cancele o espere su respuesta para
                enviar otra.
              </p>
            )}
            {error && (
              <p className="border border-line bg-mist px-2 py-1.5 text-[11px] leading-relaxed text-ink">
                {error}
              </p>
            )}
          </form>
        </div>
      )}
    </section>
  );
}
