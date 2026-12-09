"use client";

import { useEffect, useRef, type PointerEvent, type RefObject } from "react";

const INK = "#16242c";
const LINE_WIDTH = 2.4;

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

    let ready = false;

    function configure() {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const ratio = window.devicePixelRatio || 1;
      const nextWidth = Math.round(rect.width * ratio);
      const nextHeight = Math.round(rect.height * ratio);
      if (element.width === nextWidth && element.height === nextHeight) return;

      // Conservamos el trazo al cambiar el tamaño de la ventana.
      let snapshot: HTMLCanvasElement | null = null;
      if (ready && element.width > 0 && element.height > 0) {
        snapshot = document.createElement("canvas");
        snapshot.width = element.width;
        snapshot.height = element.height;
        snapshot.getContext("2d")?.drawImage(element, 0, 0);
      }

      element.width = nextWidth;
      element.height = nextHeight;

      const context = element.getContext("2d");
      if (!context) return;

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.lineWidth = LINE_WIDTH;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.strokeStyle = INK;
      context.fillStyle = INK;

      if (snapshot) {
        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.drawImage(snapshot, 0, 0, nextWidth, nextHeight);
        context.restore();
      }

      ready = true;
    }

    configure();
    const observer = new ResizeObserver(configure);
    observer.observe(canvas);
    return () => observer.disconnect();  }, [canvasRef]);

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
    context.fillStyle = INK;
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
    context.strokeStyle = INK;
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
      className="h-56 w-full cursor-crosshair touch-none bg-white"
      aria-label="Lienzo para dibujar la firma"
    />
  );
}
