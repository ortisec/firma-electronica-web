export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;

  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = units[0];

  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }

  return `${value.toLocaleString("es", { maximumFractionDigits: 1 })} ${unit}`;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("es", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function statusLabel(status: string): string {
  switch (status) {
    case "uploaded":
      return "Cargado";
    case "processing":
      return "Firmando";
    case "signed":
      return "Firmado";
    case "failed":
      return "Error";
    default:
      return status;
  }
}
