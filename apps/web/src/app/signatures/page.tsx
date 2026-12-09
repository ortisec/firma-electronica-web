import type { Metadata } from "next";

import { SignaturesView } from "@/features/signatures/signatures-view";

export const metadata: Metadata = {
  title: "Firmas",
  description: "Dibuje, guarde y reutilice sus firmas electrónicas.",
};

export default function SignaturesPage() {
  return <SignaturesView />;
}
