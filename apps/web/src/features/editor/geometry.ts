export type OrientedBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type Size = { width: number; height: number };

const EPSILON = 1e-6;

export function rotatedExtents(
  width: number,
  height: number,
  rotation: number,
): Size {
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));

  return {
    width: width * cos + height * sin,
    height: width * sin + height * cos,
  };
}

function clamp(value: number, min: number, max: number) {
  if (min > max) return (min + max) / 2;
  return Math.min(Math.max(value, min), max);
}

/** Mantiene la caja girada dentro de la página moviendo su centro. */
export function clampInsidePage(box: OrientedBox): OrientedBox {
  const extents = rotatedExtents(box.width, box.height, box.rotation);
  // El giro va centrado: el sobrante visual se reparte a ambos lados.
  const offsetX = (extents.width - box.width) / 2;
  const offsetY = (extents.height - box.height) / 2;

  return {
    ...box,
    x: clamp(box.x, offsetX, 1 - box.width - offsetX),
    y: clamp(box.y, offsetY, 1 - box.height - offsetY),
  };
}

function fitsInsidePage(
  box: OrientedBox,
  width: number,
  height: number,
): boolean {
  const extents = rotatedExtents(width, height, box.rotation);
  const left = box.x + width / 2 - extents.width / 2;
  const top = box.y + height / 2 - extents.height / 2;

  return (
    left >= -EPSILON &&
    top >= -EPSILON &&
    left + extents.width <= 1 + EPSILON &&
    top + extents.height <= 1 + EPSILON
  );
}

/**
 * Reduce el tamaño justo lo necesario para que la caja girada quepa en la
 * página, conservando la esquina superior izquierda y la proporción.
 */
export function fitInsidePage(
  box: OrientedBox,
  width: number,
  height: number,
): Size {
  if (fitsInsidePage(box, width, height)) return { width, height };

  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    if (fitsInsidePage(box, width * middle, height * middle)) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return { width: width * low, height: height * low };
}
