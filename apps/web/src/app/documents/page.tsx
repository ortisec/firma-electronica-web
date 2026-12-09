import type { Metadata } from "next";

import { DocumentsView } from "@/features/documents/documents-view";

export const metadata: Metadata = {
  title: "Documentos",
  description: "Cargue y consulte los documentos PDF disponibles para firmar.",
};

export default function DocumentsPage() {
  return <DocumentsView />;
}
