"use client";

import { useCallback, useEffect, useState } from "react";

import { SignatureIcon, TrashIcon } from "@/components/icons";
import { SectionMark } from "@/components/rule";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { deleteSignature, listSignatures, signatureFileUrl } from "@/features/signatures/api";
import { SignatureForm } from "@/features/signatures/signature-form";
import type { SignatureRead } from "@/features/signatures/types";
import { formatDate } from "@/lib/format";

function DeleteButton({
  signature,
  onDeleted,
}: {
  signature: SignatureRead;
  onDeleted: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function remove() {
    setBusy(true);
    setError(false);

    try {
      await deleteSignature(signature.id);
      onDeleted(signature.id);
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        aria-label={`Eliminar ${signature.name}`}
        className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-[3px] border border-transparent text-ash transition-colors hover:border-line hover:bg-wash hover:text-ink"
      >
        <TrashIcon className="size-4" />
      </button>
    );
  }

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          className="cursor-pointer text-xs font-medium text-seal underline underline-offset-4 disabled:opacity-40"
        >
          {busy ? "Eliminando…" : "Confirmar"}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={busy}
          className="cursor-pointer text-xs text-ash underline underline-offset-4 hover:text-ink disabled:opacity-40"
        >
          Cancelar
        </button>
      </div>
      {error && (
        <span className="text-[10px] text-seal-deep">No se pudo eliminar. Reintente.</span>
      )}
    </div>
  );
}

function SignatureCard({
  signature,
  onDeleted,
}: {
  signature: SignatureRead;
  onDeleted: (id: string) => void;
}) {
  return (
    <li className="flex flex-col overflow-hidden rounded-[4px] border border-line bg-paper">
      <div className="relative flex h-36 items-center justify-center bg-white p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={signatureFileUrl(signature.id)}
          alt={`Firma ${signature.name}`}
          className="max-h-full max-w-full object-contain"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-6 bottom-5 flex items-center gap-2"
        >
          <span className="text-[10px] leading-none text-seal/60">×</span>
          <span className="h-px flex-1 bg-line" />
        </span>
      </div>
      <div className="flex flex-1 items-start justify-between gap-3 border-t border-line p-4">
        <div className="min-w-0">
          <p className="truncate font-display text-base font-medium">{signature.name}</p>
          <p className="mt-1 text-xs text-ash">
            {signature.kind === "drawn" ? "Dibujada" : "Imagen"} ·{" "}
            {signature.width}×{signature.height}
          </p>
          <p className="mt-0.5 text-xs text-ash">{formatDate(signature.created_at)}</p>
        </div>
        <DeleteButton signature={signature} onDeleted={onDeleted} />
      </div>
    </li>
  );
}

function LibrarySkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((item) => (
        <div key={item} className="overflow-hidden rounded-[4px] border border-line bg-paper">
          <div className="h-36 animate-pulse bg-wash" />
          <div className="space-y-2 border-t border-line p-4">
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-wash" />
            <div className="h-2 w-1/3 animate-pulse rounded bg-wash" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-[4px] border border-line px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-[3px] border border-line bg-wash text-ash">
        <SignatureIcon className="size-5" />
      </span>
      <p className="mt-5 font-display text-lg font-medium">Su biblioteca está vacía</p>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ash">
        Dibuje una firma o suba una imagen para reutilizarla en sus documentos.
      </p>
      <div aria-hidden="true" className="mt-6 flex w-full max-w-[220px] items-center gap-2">
        <span className="text-xs text-seal">×</span>
        <span className="h-px flex-1 bg-line-strong" />
      </div>
    </div>
  );
}

export function SignaturesView() {
  const [signatures, setSignatures] = useState<SignatureRead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await listSignatures();
      setSignatures(data.items);
      setTotal(data.total);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "No fue posible obtener las firmas.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function handleCreated(signature: SignatureRead) {
    setSignatures((current) => [
      signature,
      ...current.filter((item) => item.id !== signature.id),
    ]);
    setTotal((current) => current + 1);
  }

  function handleDeleted(id: string) {
    setSignatures((current) => current.filter((item) => item.id !== id));
    setTotal((current) => Math.max(current - 1, 0));
  }

  const drawn = signatures.filter((signature) => signature.kind === "drawn").length;
  const images = signatures.filter((signature) => signature.kind === "image").length;

  const stats = [
    { label: "Firmas", value: loading ? "—" : total.toLocaleString("es") },
    { label: "Dibujadas", value: loading ? "—" : drawn.toLocaleString("es") },
    { label: "Imágenes", value: loading ? "—" : images.toLocaleString("es") },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader active="signatures" />

      <main id="contenido" tabIndex={-1} className="flex-1">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6 lg:py-16">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <SectionMark>Biblioteca</SectionMark>
              <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">Firmas</h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ash">
                Dibuje su firma con el puntero o cargue una imagen. Se guarda en PNG con
                fondo transparente para colocarla sobre cualquier documento.
              </p>
            </div>
          </div>

          <div className="mt-9 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <SignatureForm total={total} onCreated={handleCreated} />

            <div className="flex flex-col justify-between rounded-[4px] border border-line bg-wash/45 p-6">
              <div>
                <h2 className="text-lg font-medium">Cómo se prepara</h2>
                <ol className="mt-5 space-y-4 text-sm leading-relaxed text-ash">
                  {[
                    "Dibuje la firma o suba una foto con fondo claro.",
                    "El servidor recorta el trazo y elimina el fondo.",
                    "Reutilícela en cualquier documento cuando la necesite.",
                  ].map((text, index) => (
                    <li key={text} className="flex gap-3">
                      <span className="font-display text-sm text-seal/85">0{index + 1}</span>
                      <span>{text}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <p className="mt-6 rounded-[3px] border border-dashed border-line-strong bg-paper/70 px-3 py-2.5 text-xs leading-relaxed text-ash">
                El fondo transparente permite estampar la firma sobre la página sin
                tapar el texto.
              </p>
              <dl className="mt-6 grid grid-cols-3 divide-x divide-line border-y border-line">
                {stats.map((stat) => (
                  <div key={stat.label} className="px-3 py-3 first:pl-0 last:pr-0">
                    <dt className="text-[11px] text-ash">{stat.label}</dt>
                    <dd className="mt-1 font-mono text-lg tabular-nums">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <section className="mt-10" aria-labelledby="signatures-heading">
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 id="signatures-heading" className="text-lg font-medium">
                Todas las firmas
              </h2>
              <span className="text-xs text-ash">
                {total} {total === 1 ? "firma" : "firmas"}
              </span>
            </div>

            {loading ? (
              <LibrarySkeleton />
            ) : error ? (
              <div className="flex flex-col items-start gap-3 rounded-[4px] border border-line border-l-2 border-l-seal px-5 py-8">
                <p className="text-sm">{error}</p>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="link-quiet cursor-pointer text-xs"
                >
                  Reintentar
                </button>
              </div>
            ) : signatures.length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {signatures.map((signature) => (
                  <SignatureCard
                    key={signature.id}
                    signature={signature}
                    onDeleted={handleDeleted}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
