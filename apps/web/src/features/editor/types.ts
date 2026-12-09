export type Placement = {
  id: string;
  signature_id: string;
  page_number: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type PlacementInput = Omit<Placement, "id">;

export type PlacementList = {
  items: Placement[];
  total: number;
};
