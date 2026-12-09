"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";

import {
  AlertIcon,
  CheckIcon,
  ImageIcon,
  PenIcon,
  RefreshIcon,
  SignatureIcon,
  UploadIcon,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { createSignature } from "@/features/signatures/api";
import { DrawPad, clearDrawPad } from "@/features/signatures/draw-pad";
import type { SignatureRead } from "@/features/signatures/types";
import { cn } from "@/lib/cn";
import { MAX_UPLOAD_MB } from "@/lib/api";
import { formatBytes } from "@/lib/format";

type Mode = "draw" | "upload";

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"];

export function SignatureForm({
  total,
  onCreated,
}: {
  total: number;
  onCreated: (signature: SignatureRead) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("draw");
  const [name, setName] = useState("");
  const [hasInk, setHasInk] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function selectMode(next: Mode) {
    setMode(next);
    setSavedName(null);
    setError(null);
  }

  function validateFile(candidate: File): string | null {
    if (!ACCEPTED_TYPES.includes(candidate.type)) {
      return "Use una imagen PNG, JPG o WebP.";
    }
    if (candidate.size > MAX_UPLOAD_MB * 1024 * 1024) {
      return `La imagen supera el límite de ${MAX_UPLOAD_MB} MB.`;
    }
    return null;
  }

  function acceptFile(candidate: File | undefined) {
    if (!candidate) return;

    const message = validateFile(candidate);
    if (message) {
      setError(message);
      return;
    }

    setError(null);
    setFile(candidate);
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    acceptFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    acceptFile(event.dataTransfer.files?.[0]);
  }

  function resetDraw() {
    const canvas = canvasRef.current;
    if (canvas) clearDrawPad(canvas);
    setHasInk(false);
  }

  function canvasToFile(): Promise<File> {
    return new Promise((resolve, reject) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        reject(new Error("No se encontró el lienzo de la firma."));
        return;
      }

      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("No se pudo generar la imagen de la firma."));
          return;
        }
        resolve(new File([blob], "firma-dibujada.png", { type: "image/png" }));
      }, "image/png");
    });
  }

  async function handleSave() {
    setError(null);
    setSavedName(null);

    if (mode === "draw" && !hasInk) {
      setError("Dibuje su firma antes de guardarla.");
      return;
    }
    if (mode === "upload" && !file) {
      setError("Seleccione una imagen de su firma.");
      return;
    }

    setSaving(true);

    try {
      const upload = mode === "draw" ? await canvasToFile() : (file as File);
      const signature = await createSignature({
        file: upload,
        name: name.trim() || `Firma ${total + 1}`,
        kind: mode === "draw" ? "drawn" : "image",
        removeBackground: mode === "upload" && removeBackground,
      });

      onCreated(signature);
      setSavedName(signature.name);
      setName("");
      setFile(null);
      if (mode === "draw") resetDraw();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "No se pudo guardar la firma.",
      );
    } finally {
      setSaving(false);
    }
  }

  const canSave = mode === "draw" ? hasInk : Boolean(file);

  return (
    <div className="overflow-hidden rounded-[4px] border border-line bg-paper">
      <div className="flex border-b border-line bg-wash/40">
        {(
          [
            { value: "draw", label: "Dibujar", icon: PenIcon },
            { value: "upload", label: "Subir imagen", icon: ImageIcon },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => selectMode(tab.value)}
              aria-pressed={active}
              className={cn(
                "flex flex-1 cursor-pointer items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors",
                active
                  ? "bg-paper text-ink shadow-[inset_0_-2px_0_0_var(--color-seal)]"
                  : "text-ash hover:bg-paper/60 hover:text-ink",
              )}
            >
              <Icon className="size-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="p-5 sm:p-6">
        {mode === "draw" ? (
          <>
            <div className="relative overflow-hidden rounded-[3px] border border-line bg-white">
              <DrawPad canvasRef={canvasRef} onInk={setHasInk} />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 bottom-10 flex items-center gap-3"
              >
                <span className="text-sm leading-none text-seal/70">×</span>
                <span className="h-px flex-1 bg-line-strong" />
              </div>
              {!hasInk && (
                <p className="pointer-events-none absolute inset-x-0 bottom-14 text-center font-display text-lg italic text-ash/45">
                  Firme aquí
                </p>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-ash">Trazo de tinta sobre fondo transparente</p>
              <button
                type="button"
                onClick={resetDraw}
                disabled={!hasInk}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ash transition-colors hover:text-ink disabled:cursor-default disabled:opacity-40"
              >
                <RefreshIcon className="size-3.5" />
                Limpiar
              </button>
            </div>
          </>
        ) : (
          <>
            <label
              htmlFor="signature-file"
              onDragEnter={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => {
                event.preventDefault();
                setDragging(false);
              }}
              onDrop={onDrop}
              className={cn(
                "flex h-56 cursor-pointer flex-col items-center justify-center gap-4 rounded-[3px] border border-dashed px-6 text-center transition-colors",
                dragging
                  ? "border-seal bg-seal-wash/60"
                  : "border-line-strong bg-paper hover:border-ink hover:bg-wash/40",
              )}
            >
              <input
                id="signature-file"
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                className="sr-only"
                onChange={onFileChange}
              />
              <span
                className={cn(
                  "grid size-12 place-items-center rounded-[3px]",
                  dragging
                    ? "bg-seal text-paper"
                    : file
                      ? "border border-seal/40 bg-seal-wash text-seal"
                      : "border border-line bg-wash text-ink",
                )}
              >
                {file ? (
                  <CheckIcon className="size-5" />
                ) : (
                  <UploadIcon className="size-5" />
                )}
              </span>
              {file ? (
                <div>
                  <p className="max-w-64 truncate text-sm font-medium">{file.name}</p>
                  <p className="mt-1 text-xs text-ash">
                    {formatBytes(file.size)} · listo para guardar
                  </p>
                </div>
              ) : (
                <div>
                  <p className="font-display text-lg font-medium">
                    Arrastre una imagen de su firma
                  </p>
                  <p className="mt-1 text-xs text-ash">
                    PNG, JPG o WebP · hasta {MAX_UPLOAD_MB} MB
                  </p>
                </div>
              )}
            </label>

            <label className="mt-4 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={removeBackground}
                onChange={(event) => setRemoveBackground(event.target.checked)}
                className="mt-0.5 size-4 cursor-pointer accent-seal"
              />
              <span>
                <span className="block text-sm font-medium">Quitar el fondo claro</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ash">
                  Recomendado para fotos o escaneos de una firma sobre papel blanco.
                </span>
              </span>
            </label>
          </>
        )}

        <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-end">
          <label className="flex-1">
            <span className="text-xs font-medium text-ash">Nombre (opcional)</span>
            <input
              type="text"
              value={name}
              maxLength={160}
              onChange={(event) => setName(event.target.value)}
              placeholder={`Firma ${total + 1}`}
              className="field mt-1.5"
            />
          </label>
          <Button onClick={handleSave} disabled={saving || !canSave}>
            <SignatureIcon className="size-4" />
            {saving ? "Guardando…" : "Guardar firma"}
          </Button>
        </div>

        <div aria-live="polite">
          {savedName && (
            <p className="mt-4 flex items-start gap-2.5 rounded-[3px] border border-seal/25 bg-seal-wash/50 px-4 py-3 text-sm text-seal-deep">
              <CheckIcon className="mt-0.5 size-4 shrink-0" />
              Firma guardada: {savedName}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-[3px] border border-seal/35 bg-seal-wash/70 px-4 py-3 text-sm text-seal-deep"
            >
              <AlertIcon className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
