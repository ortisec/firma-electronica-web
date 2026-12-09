"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { AlertIcon, CopyIcon, LinkIcon, MailIcon, RefreshIcon, TrashIcon } from "@/components/icons";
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
  const signed = status === "signed";
  const negative = status === "rejected" || status === "failed";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-[10px] font-medium",
        signed && "border-seal bg-seal text-paper",
        negative && "border-seal/30 bg-seal-wash text-seal-deep",
        !signed && !negative && "border-line bg-wash text-ink",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          signed ? "bg-paper" : negative ? "bg-seal" : "bg-ink",
        )}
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
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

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
        cause instanceof Error ? cause.message : "No fue posible crear la solicitud",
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
        cause instanceof Error ? cause.message : "No fue posible reenviar la solicitud",
      );
    }
  }

  async function handleCancel(request: SigningRequest) {
    setCancellingId(request.id);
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
      setConfirmingId(null);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No fue posible cancelar la solicitud",
      );
    } finally {
      setCancellingId(null);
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
    <section className="overflow-hidden rounded-[4px] border border-line bg-paper">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="font-sans text-sm font-medium">Solicitudes de firma</h2>
        <span className="text-[11px] text-ash">
          {items.length} enviada{items.length === 1 ? "" : "s"}
        </span>
      </header>

      {loading ? (
        <p className="p-4 text-xs text-ash">Cargando solicitudes…</p>
      ) : (
        <div>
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
                        <p className="truncate text-[11px] text-ash">
                          {item.recipient_email}
                        </p>
                      )}
                      <p className="mt-1 text-[10px] text-ash">
                        {item.responded_at
                          ? `Respondió ${formatMoment(item.responded_at)}`
                          : `Vence ${formatMoment(item.expires_at)}`}
                      </p>
                    </div>
                    <StatusChip status={item.status} />
                  </div>

                  {item.rejection_reason && (
                    <p className="rounded-[2px] bg-wash px-2 py-1.5 text-[11px] leading-relaxed text-ink">
                      {item.rejection_reason}
                    </p>
                  )}

                  {ACTIVE.includes(item.status) && (
                    <div className="pt-0.5">
                      {confirmingId === item.id ? (
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void handleCancel(item)}
                            disabled={cancellingId === item.id}
                            className="cursor-pointer text-[10px] font-medium text-seal underline underline-offset-4 disabled:opacity-40"
                          >
                            {cancellingId === item.id
                              ? "Cancelando…"
                              : "Confirmar cancelación"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingId(null)}
                            disabled={cancellingId === item.id}
                            className="cursor-pointer text-[10px] text-ash underline underline-offset-4 hover:text-ink disabled:opacity-40"
                          >
                            Volver
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void handleResend(item)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-ash transition-colors hover:text-ink"
                          >
                            <RefreshIcon className="size-3" />
                            Reenviar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingId(item.id)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-ash transition-colors hover:text-ink"
                          >
                            <TrashIcon className="size-3" />
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {link && (
            <div className="space-y-2 border-t border-line bg-wash/50 p-3">
              <p className="flex items-center gap-1.5 text-[10px] text-ash">
                <LinkIcon className="size-3" />
                Enlace para {linkEmail}
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={link}
                  onFocus={(event) => event.currentTarget.select()}
                  className="field min-w-0 flex-1 px-2 py-1.5 font-mono text-[10px]"
                />
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className={buttonClasses({
                    variant: "secondary",
                    className: "shrink-0 px-2 text-[10px]",
                    size: "sm",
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

          <form onSubmit={handleSubmit} className="space-y-2 border-t border-line p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-ash">
              <MailIcon className="size-3.5" />
              Enviar a un firmante
            </p>
            <input
              type="email"
              required
              aria-label="Correo del firmante"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="correo@ejemplo.com"
              className="field py-2 text-xs"
            />
            <input
              type="text"
              aria-label="Nombre del firmante (opcional)"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nombre del firmante (opcional)"
              className="field py-2 text-xs"
            />
            <div className="flex items-center gap-2">
              <select
                value={days}
                aria-label="Vigencia del enlace"
                onChange={(event) => setDays(Number(event.target.value))}
                className="field flex-1 cursor-pointer py-2 text-xs"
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
                  className: "shrink-0 text-[11px]",
                  size: "sm",
                })}
              >
                {sending ? "Enviando…" : "Enviar enlace"}
              </button>
            </div>
            {hasActive && (
              <p className="text-[10px] leading-relaxed text-ash">
                Hay una solicitud activa. Cancele o espere su respuesta para enviar
                otra.
              </p>
            )}
            <div aria-live="polite">
              {error && (
                <p className="flex items-start gap-2 rounded-[2px] border border-seal/30 bg-seal-wash/70 px-2.5 py-2 text-[11px] leading-relaxed text-seal-deep">
                  <AlertIcon className="mt-0.5 size-3.5 shrink-0" />
                  {error}
                </p>
              )}
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
