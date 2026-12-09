"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";

import type { Placement } from "@/features/editor/types";
import {
  clampInsidePage,
  fitInsidePage,
  type OrientedBox,
} from "@/features/editor/geometry";
import type { SignatureRead } from "@/features/signatures/types";

const MIN_SIZE = 0.03;
const MOVE_THRESHOLD = 3;

type Session = {
  mode: "move" | "resize";
  pointerId: number;
  startX: number;
  startY: number;
  origin: Placement;
  rect: DOMRect;
  moved: boolean;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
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

export function PlacementBox({
  placement,
  signature,
  imageUrl,
  selected,
  locked = false,
  onSelect,
  onBegin,
  onDraft,
  onCommit,
}: {
  placement: Placement;
  signature: SignatureRead;
  imageUrl: string;
  selected: boolean;
  locked?: boolean;
  onSelect: () => void;
  onBegin: () => void;
  onDraft: (next: Placement) => void;
  onCommit: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const session = useRef<Session | null>(null);

  function begin(event: ReactPointerEvent, mode: "move" | "resize") {
    if (event.button !== 0) return;

    const box = boxRef.current;
    const surface = box?.closest("[data-page-surface]");
    if (!box || !surface) return;

    event.preventDefault();
    event.stopPropagation();
    box.setPointerCapture(event.pointerId);

    session.current = {
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: placement,
      rect: surface.getBoundingClientRect(),
      moved: false,
    };
    onSelect();
  }

  function handleMove(event: ReactPointerEvent<HTMLDivElement>) {
    const current = session.current;
    if (!current || current.pointerId !== event.pointerId) return;

    const travelled = Math.hypot(
      event.clientX - current.startX,
      event.clientY - current.startY,
    );
    if (!current.moved && travelled < MOVE_THRESHOLD) return;
    if (!current.moved) {
      current.moved = true;
      onBegin();
    }

    const dx = (event.clientX - current.startX) / current.rect.width;
    const dy = (event.clientY - current.startY) / current.rect.height;
    const origin = current.origin;

    if (current.mode === "move") {
      onDraft({
        ...origin,
        ...clampInsidePage({
          ...toBox(origin),
          x: origin.x + dx,
          y: origin.y + dy,
        }),
      });
      return;
    }

    const aspect = signature.width / signature.height;
    const width = clamp(origin.width + dx, MIN_SIZE, 1 - origin.x);
    const height = (width * current.rect.width) / (aspect * current.rect.height);
    const fitted = fitInsidePage(toBox(origin), width, height);

    onDraft({
      ...origin,
      width: Math.max(fitted.width, MIN_SIZE),
      height: Math.max(fitted.height, MIN_SIZE),
    });
  }

  function handleUp(event: ReactPointerEvent<HTMLDivElement>) {
    const current = session.current;
    if (!current || current.pointerId !== event.pointerId) return;

    if (boxRef.current?.hasPointerCapture(event.pointerId)) {
      boxRef.current.releasePointerCapture(event.pointerId);
    }
    session.current = null;

    if (current.moved) onCommit();
  }

  return (
    <div
      ref={boxRef}
      role={locked ? undefined : "group"}
      tabIndex={locked ? undefined : 0}
      aria-label={
        locked
          ? undefined
          : `Firma ${signature.name} en la página ${placement.page_number}`
      }
      onFocus={locked ? undefined : onSelect}
      onPointerDown={locked ? undefined : (event) => begin(event, "move")}
      onPointerMove={locked ? undefined : handleMove}
      onPointerUp={locked ? undefined : handleUp}
      onPointerCancel={locked ? undefined : handleUp}
      className={
        "absolute select-none rounded-[1px] outline-none " +
        (locked
          ? "cursor-default"
          : "cursor-move touch-none transition-shadow " +
            (selected
              ? "ring-2 ring-seal"
              : "ring-1 ring-ink/20 hover:ring-ink/50 focus-visible:ring-2 focus-visible:ring-seal"))
      }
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
        src={imageUrl}
        alt=""
        draggable={false}
        className="pointer-events-none h-full w-full object-contain"
      />

      {selected && !locked && (
        <span
          aria-hidden="true"
          onPointerDown={(event) => begin(event, "resize")}
          className="absolute -bottom-2 -right-2 size-3.5 cursor-nwse-resize rounded-[1px] border-2 border-seal bg-paper shadow-[0_1px_2px_rgba(22,36,44,0.25)]"
        />
      )}
    </div>
  );
}
