"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { UploadIcon } from "@/components/icons";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { listDocuments } from "@/features/documents/api";
import { DocumentTable } from "@/features/documents/document-table";
import type { DocumentRead } from "@/features/documents/types";
import { UploadDropzone } from "@/features/documents/upload-dropzone";
import { formatBytes } from "@/lib/format";

export function DocumentsView() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<DocumentRead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await listDocuments();
      setDocuments(data.items);
      setTotal(data.total);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "No fue posible obtener los documentos.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function handleUploaded(document: DocumentRead) {
    setDocuments((current) => [document, ...current.filter((item) => item.id !== document.id)]);
    setTotal((current) => current + 1);
  }

  const pages = documents.reduce((sum, document) => sum + document.page_count, 0);
  const bytes = documents.reduce((sum, document) => sum + document.size_bytes, 0);

  const stats = [
    { label: "Documentos", value: loading ? "—" : total.toLocaleString("es") },
    { label: "Páginas", value: loading ? "—" : pages.toLocaleString("es") },
    { label: "Almacenado", value: loading ? "—" : formatBytes(bytes) },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader active="documents" />

      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-ash">
                Panel
              </p>
              <h1 className="mt-3 text-4xl font-semibold tracking-tight">Documentos</h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-ash">
                Suba un PDF para preparar la firma. El original se conserva intacto y cada
                archivo queda identificado con su huella SHA-256.
              </p>
            </div>
            <Button onClick={() => inputRef.current?.click()}>
              <UploadIcon className="size-4" />
              Nuevo documento
            </Button>
          </div>

          <div className="mt-9">
            <UploadDropzone inputRef={inputRef} onUploaded={handleUploaded} />
          </div>

          <dl className="mt-8 grid gap-px border border-line bg-line sm:grid-cols-3">
            {stats.map((stat) => (
              <div key={stat.label} className="bg-paper px-5 py-4">
                <dt className="font-mono text-[9px] uppercase tracking-[0.18em] text-ash">
                  {stat.label}
                </dt>
                <dd className="mt-1.5 font-mono text-xl tabular-nums">{stat.value}</dd>
              </div>
            ))}
          </dl>

          <section className="mt-10" aria-labelledby="documents-heading">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 id="documents-heading" className="text-sm font-medium">
                Todos los documentos
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                {total} {total === 1 ? "archivo" : "archivos"}
              </span>
            </div>

            <DocumentTable
              documents={documents}
              loading={loading}
              error={error}
              onRetry={() => void load()}
            />
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
