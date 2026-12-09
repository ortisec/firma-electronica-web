"use client";

import { useEffect, useRef, type PointerEvent, type RefObject } from "react";

export function clearDrawPad(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) return;

  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.restore();
}

export function DrawPad({
  canvasRef,
  onInk,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onInk: (hasInk: boolean) => void;
}) {
  const drawing = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const element = canvas;

    function prepare() {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const ratio = window.devicePixelRatio || 1;
      element.width = Math.round(rect.width * ratio);
      element.height = Math.round(rect.height * ratio);

      const context = element.getContext("2d");
      if (!context) return;

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.lineWidth = 2.4;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.strokeStyle = "#0a0a0a";
    }

    prepare();
    window.addEventListener("resize", prepare);
    return () => window.removeEventListener("resize", prepare);
  }, [canvasRef]);

  function pointFrom(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function handleDown(event: PointerEvent<HTMLCanvasElement>) {
    const context = event.currentTarget.getContext("2d");
    if (!context) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;

    const point = pointFrom(event);
    lastPoint.current = point;

    context.beginPath();
    context.arc(point.x, point.y, 1.2, 0, Math.PI * 2);
    context.fillStyle = "#0a0a0a";
    context.fill();

    onInk(true);
  }

  function handleMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;

    const context = event.currentTarget.getContext("2d");
    const previous = lastPoint.current;
    if (!context || !previous) return;

    const point = pointFrom(event);
    context.beginPath();
    context.moveTo(previous.x, previous.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    lastPoint.current = point;
  }

  function handleUp(event: PointerEvent<HTMLCanvasElement>) {
    drawing.current = false;
    lastPoint.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      className="h-56 w-full touch-none cursor-crosshair bg-paper"
      aria-label="Lienzo para dibujar la firma"
    />
  );
}
