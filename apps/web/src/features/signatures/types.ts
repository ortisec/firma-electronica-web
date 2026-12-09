export type SignatureKind = "drawn" | "image";

export type SignatureRead = {
  id: string;
  name: string;
  kind: SignatureKind;
  mime_type: string;
  size_bytes: number;
  width: number;
  height: number;
  sha256: string;
  created_at: string;
};

export type SignatureList = {
  items: SignatureRead[];
  total: number;
};
