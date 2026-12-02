// Surveys (web): shared types and helpers.

export type SurveyStatus = "draft" | "assigned" | "in_progress" | "submitted" | "qs_review" | "completed";

export type SurveyRow = {
  id: number;
  reference: string;
  title: string;
  project: { id: number; name: string } | null;
  address: { id: number; name: string } | null;
  surveyor: { id: number; name: string; image: string | null } | null;
  survey_date: string | null;
  template_name: string | null;
  status: SurveyStatus;
  status_label: string;
  /** short lines under the status: what needs doing (todo, orange) or done (ok, green) */
  sub: { kind: "todo" | "ok"; text: string }[];
  /** the office's next step for this survey (first item of the ⋮ menu) */
  next_step: { kind: "start_review" | "continue_review" | "price_vo" | "client_approval"; label: string; variation_id?: number } | null;
  editable: boolean;
  has_property_detail: boolean;
  pd_shared: boolean;
  created_at: string;
};

export type PdSection = { section: string; items: { label: string; value: string }[] };
export type PdAiStatus = "none" | "done" | "failed" | "no_key";

export type PropertyDetail = {
  file_name: string | null;
  file_size: number | null;
  url: string | null;
  details: PdSection[] | null;
  ai_status: PdAiStatus;
  shared: boolean;
  uploaded_by?: string | null;
  uploaded_at?: string | null;
};

/** One variation in the Scope of Works (office). */
export type ScopeVariation = {
  id: number;
  number: number;
  label: string;
  title: string;
  description: string;
  status: "draft" | "surveyor" | "review" | "approved";
  status_label: string;
  surveyor: string;
  items: number;
  /** priced once the QS reviews it */
  priced: boolean;
  total: number;
  checked: { done: number; total: number };
  to_price: number;
  can_recall: boolean;
  /** approved only: whether the client's approval is recorded */
  client_approved: boolean | null;
  at: string;
  areas: { room: string; summary: string; items: number; value: number }[];
};

export type ScopeOfWorks = {
  initial: {
    total: number;
    items: number;
    areas: { room: string; summary: string; items: number; value: number }[];
    sow: { version: number; issued_at: string } | null;
    report: { version: number; issued_at: string } | null;
  };
  variations: ScopeVariation[];
  totals: { vos_total: number; vos_approved: number; current: number };
};

export type SurveyDetail = {
  id: number;
  reference: string;
  title: string;
  project: { id: number; name: string; code: string | null; uplift_percent: number | null } | null; // uplift: null for a surveyor (no prices)
  address: { id: number; name: string } | null;
  template_id: number | null;
  template_name: string | null;
  surveyor: { id: number; name: string; image: string | null } | null;
  assigned_by: string | null;
  assigned_at: string | null;
  survey_date: string | null;
  notes: string | null;
  rework_notes: string | null;
  started_at: string | null;
  submitted_at: string | null;
  qs_started_at?: string | null;
  qs_completed_at?: string | null;
  status: SurveyStatus;
  status_label: string;
  editable: boolean;
  /** true for the office (admin or Surveys "Web"); a surveyor on the web only views */
  access: { manage: boolean };
  /** only once the survey is completed */
  client_approval:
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
      }
    | null;
  open_variation: { id: number; label: string; status: string } | null;
  /** office only: Initial Scope and variations with their values */
  scope: ScopeOfWorks | null;
  rooms: string[];
  counts: { rooms: number; groups: number; elements: number };
  property_detail: PropertyDetail | null;
  created_by: string | null;
  created_at: string;
  history: { id: number; category: string; variation_id: number | null; action: string; message: string; user: string | null; source: string; created_at: string }[];
};

export type SurveyOptions = {
  projects: { id: number; name: string; code: string | null; uplift_percent: number }[];
  templates: { id: number; name: string; rooms: string[]; elements: number }[];
  surveyors: { id: number; name: string; image: string | null; open_surveys: number }[];
  next_reference: string;
  ai_enabled: boolean;
};

// Upload made by "surveys/property-detail/read": saved with the survey through its upload_id.
export type PdUpload = {
  upload_id: number;
  file_name: string;
  file_size: number;
  url: string | null;
  ai_status: PdAiStatus;
  details: PdSection[] | null;
};

type ChipColor = "default" | "primary" | "secondary" | "success" | "warning" | "error" | "info";
export const STATUS_META: Record<SurveyStatus, { label: string; color: ChipColor; hint: string }> = {
  draft: { label: "Draft", color: "default", hint: "Created, no surveyor yet" },
  assigned: { label: "Assigned", color: "primary", hint: "Surveyor assigned, not started" },
  in_progress: { label: "In Progress", color: "warning", hint: "Surveyor is on site" },
  submitted: { label: "Submitted", color: "secondary", hint: "Sent to the QS" },
  qs_review: { label: "QS Review", color: "secondary", hint: "QS is pricing" },
  completed: { label: "Completed", color: "success", hint: "Approved and finished" },
};

export const fileSize = (b?: number | null) =>
  !b ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

export const longDate = (d?: string | null) =>
  d
    ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "–";

export const dateTime = (d?: string | null) =>
  d
    ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "–";

export const countItems = (d?: PdSection[] | null) => (d ?? []).reduce((n, s) => n + s.items.length, 0);

// ---------- survey page: what the surveyor recorded in the app ----------
export type ItemResult = "pending" | "work" | "none" | "na";
export type SurveyPhoto = { id: number; kind: "work" | "element"; url: string | null; file_name: string | null; created_at: string };
export type InsItem = {
  id: number;
  node_id: number;
  name: string;
  code: string | null;
  uom: string | null;
  description: string | null;
  added_on_site: boolean;
  ai_suggested: boolean;
  result: ItemResult;
  result_label: string;
  na_reason: string | null;
  note: string | null;
  work: {
    name: string | null;
    qty: number | null;
    unit: string | null;
    note: string | null;
    also_rooms: string[];
  } | null;
  photos: SurveyPhoto[];
  inspected_at: string | null;
};
export type InsNode = {
  id: number;
  kind: "room" | "group";
  name: string;
  added_on_site: boolean;
  inspected: number;
  total: number;
  elements: InsItem[];
  groups: InsNode[];
};
export type InsWork = {
  item_id: number;
  room: string;
  path: string[];
  element: string;
  code: string | null;
  in_nhf: boolean | null;
  work_name: string | null;
  qty: number | null;
  unit: string | null;
  note: string | null;
  also_rooms: string[];
  added_on_site: boolean;
  ai_suggested: boolean;
  photos: SurveyPhoto[];
};
export type InspectionData = {
  progress: { inspected: number; total: number };
  summary: { work: number; none: number; na: number; pending: number; added_on_site: number; ai_suggested: number };
  photos: number;
  rooms: { id: number; name: string; added_on_site: boolean; inspected: number; total: number }[];
  tree: InsNode[];
  works: InsWork[];
  not_accessible: { item_id: number; room: string; path: string[]; element: string; reason: string | null; note: string | null; photos: SurveyPhoto[] }[];
};

export const RESULT_META: Record<ItemResult, { label: string; color: "default" | "primary" | "success" | "warning" | "error" | "info" | "secondary" }> = {
  pending: { label: "Not inspected", color: "default" },
  work: { label: "Work needed", color: "primary" },
  none: { label: "No works", color: "success" },
  na: { label: "Not accessible", color: "warning" },
};

// Shown when a surveyor picker is empty: only users with the Surveys permission "App" or "Web + App" can be surveyors.
export const NO_SURVEYORS_TEXT = "No surveyors yet. Give a user the Surveys permission “App” or “Web + App” (Admin Panel › Users Permissions).";
export const NO_OTHER_SURVEYOR_TEXT = "No other surveyor. Give another user the Surveys permission “App” or “Web + App” (Admin Panel › Users Permissions).";
