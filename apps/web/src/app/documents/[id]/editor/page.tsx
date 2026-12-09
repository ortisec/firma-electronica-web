import type { Metadata } from "next";

import { EditorView } from "@/features/editor/editor-view";

export const metadata: Metadata = {
  title: "Editor de firma",
  description: "Coloque y ajuste las firmas sobre el documento.",
};

export default async function EditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditorView documentId={id} />;
}
