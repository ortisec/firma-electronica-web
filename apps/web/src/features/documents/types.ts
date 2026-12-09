export type DocumentStatus = "uploaded" | "signed" | "failed";

export type PageMeta = {
  number: number;
  width: number;
  height: number;
  rotation: number;
};

export type DocumentRead = {
  id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  page_count: number;
  page_meta: PageMeta[];
  status: DocumentStatus;
  created_at: string;
};

export type DocumentList = {
  items: DocumentRead[];
  total: number;
};
