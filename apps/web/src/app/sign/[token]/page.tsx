import type { Metadata } from "next";

import { PublicSignView } from "@/features/public-signing/public-sign-view";

export const metadata: Metadata = {
  title: "Firma del documento",
  description: "Revise el documento y confirme su firma.",
  robots: { index: false, follow: false },
};

export default async function SignPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicSignView token={token} />;
}
