"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";

import {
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
  const [error, setError] = useState<string | null>(null);

  function selectMode(next: Mode) {
    setMode(next);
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
      setName("");
      setFile(null);
      if (mode === "draw") resetDraw();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "No se pudo guardar la firma.",
      );
    } finally {
      setSaving(false);
    }
  }

  const canSave = mode === "draw" ? hasInk : Boolean(file);

  return (
    <div className="border border-line">
      <div className="flex border-b border-line">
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
                "flex flex-1 cursor-pointer items-center justify-center gap-2 border-r border-line px-4 py-3 text-xs font-medium transition-colors last:border-r-0",
                active ? "bg-ink text-paper" : "bg-paper text-ash hover:bg-mist hover:text-ink",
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
            <div className="relative border border-line bg-paper">
              <DrawPad canvasRef={canvasRef} onInk={setHasInk} />
              {!hasInk && (
                <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-ash">
                  Firme dentro del recuadro
                </p>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                Trazo negro · fondo transparente
              </p>
              <button
                type="button"
                onClick={resetDraw}
                disabled={!hasInk}
                className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ash underline underline-offset-4 hover:text-ink disabled:cursor-default disabled:opacity-40 disabled:no-underline"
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
                "flex h-56 cursor-pointer flex-col items-center justify-center gap-4 border border-dashed px-6 text-center transition-colors",
                dragging
                  ? "border-ink bg-mist"
                  : "border-ink/30 bg-paper hover:border-ink hover:bg-mist/60",
              )}
            >
              <input
                id="signature-file"
                type="file"
                accept={ACCEPTED_TYPES.join(",")}
                className="sr-only"
                onChange={onFileChange}
              />
              <span className="grid size-11 place-items-center border border-line bg-paper">
                {file ? (
                  <CheckIcon className="size-5 text-ink" />
                ) : (
                  <UploadIcon className="size-5 text-ash" />
                )}
              </span>
              {file ? (
                <div>
                  <p className="max-w-64 truncate text-sm font-medium">{file.name}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                    {formatBytes(file.size)} · listo para guardar
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-medium">
                    Arrastre una imagen o haga clic para elegirla
                  </p>
                  <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                    PNG · JPG · WebP · Máximo {MAX_UPLOAD_MB} MB
                  </p>
                </div>
              )}
            </label>

            <label className="mt-4 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={removeBackground}
                onChange={(event) => setRemoveBackground(event.target.checked)}
                className="mt-0.5 size-4 cursor-pointer accent-ink"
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
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
              Nombre (opcional)
            </span>
            <input
              type="text"
              value={name}
              maxLength={160}
              onChange={(event) => setName(event.target.value)}
              placeholder={`Firma ${total + 1}`}
              className="mt-1.5 h-10 w-full border border-line bg-paper px-3 text-sm outline-none transition-colors focus:border-ink"
            />
          </label>
          <Button onClick={handleSave} disabled={saving || !canSave} className="h-10">
            <SignatureIcon className="size-4" />
            {saving ? "Guardando…" : "Guardar firma"}
          </Button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 border border-ink bg-mist px-4 py-3 text-sm"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
