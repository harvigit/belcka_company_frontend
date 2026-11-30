// Variations (VO-001 …): data of the variation popups.

export type VoStatus = "draft" | "surveyor" | "review" | "approved";

export type VoArea = { node_id: number; name: string; groups: { node_id: number; path: string; elements: string[] }[] };

export type OmitLine = {
  item_id: number;
  room: string;
  path: string[];
  element: string;
  work_name: string;
  code: string | null;
  qty: number | null;
  unit: string | null;
  rate: number | null;
  amount: number | null;
  /** quantity not omitted yet by any variation */
  left: number;
};

export type VoSetup = {
  areas: VoArea[];
  omit_lines: OmitLine[];
  omit_block: string;
  uplift: number;
  next_label: string;
  survey_surveyor_id: number | null;
};

export type VoItem = {
  id: number;
  kind: "add" | "omit";
  node_id: number | null;
  room: string;
  group: string;
  element: string;
  new_element: boolean;
  work_name: string;
  code: string | null;
  nhf: { short_name: string | null; sheet: string; uom: string | null; rate: number | null } | null;
  ask: string | null;
  result: "pending" | "work" | "none" | "na";
  na_reason: string | null;
  qty: number | null;
  unit: string | null;
  note: string | null;
  rate: number | null;
  rate_source: "manual" | "nhf" | "initial" | "none";
  amount: number | null;
  is_work: boolean;
  priced: boolean;
  price_only: boolean;
  omit_item_id: number | null;
  omit_reason: string | null;
  added_by: "web" | "app";
  ai_suggested: boolean;
  photos: { id: number; url: string | null }[];
  inspected_at: string | null;
};

export type ApprovalRecord =
  | { approved: false }
  | {
      approved: true;
      approved_on: string | null;
      approved_by_name: string | null;
      note: string | null;
      file_name: string | null;
      file_url: string | null;
      document_version: number | null;
      recorded_by: string | null;
      recorded_at: string;
    };

export type VoDetail = {
  survey: { id: number; reference: string; title: string; status: string; address: string | null; project: string | null; surveyor_id: number | null; surveyor: string | null };
  variation: {
    id: number;
    number: number;
    label: string;
    title: string;
    description: string;
    status: VoStatus;
    status_label: string;
    surveyor: { id: number; name: string | null } | null;
    target_date: string | null;
    rework_note: string | null;
    sent_at: string | null;
    submitted_at: string | null;
    approved_at: string | null;
    approved_by: string | null;
    created_by: string | null;
    created_at: string;
    files: { id: number; name: string | null; size: number | null; url: string | null }[];
  };
  items: VoItem[];
  totals: { add: number; om: number; total: number; open: number; todo: number; checks: number };
  uplift: number;
  summary: { initial: number; approved_others: number; this: number; revised: number };
  omit_block: string;
  can: {
    edit_details: boolean;
    change_surveyor_in_details: boolean;
    edit_elements: boolean;
    omit: boolean;
    price: boolean;
    send: boolean;
    recall: boolean;
    change_surveyor: boolean;
    rework: boolean;
    approve: boolean;
    delete: boolean;
    files: boolean;
    client_approval: boolean;
  };
  client_approval: ApprovalRecord | null;
  documents: { version: number; issued_at: string; issued_by: string | null; summary: string | null }[];
};

/** What the ⋮ menu of a variation row asks the popup to open first. */
export type VoAction = "elements" | "omit" | "send" | "surveyor" | "recall" | "priced" | "confirm_all" | "rework" | "approve" | "client" | "client_undo" | "pdf" | "delete";

export const VO_STATUS: Record<VoStatus, { label: string; color: "default" | "primary" | "secondary" | "success" | "warning" }> = {
  draft: { label: "Draft", color: "default" },
  surveyor: { label: "With surveyor", color: "primary" },
  review: { label: "QS review", color: "secondary" },
  approved: { label: "Approved", color: "success" },
};

export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
