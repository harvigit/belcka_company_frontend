// PayPilot shared types and helpers. Money is integer pence everywhere.

export type Access = {
    company_id: number;
    is_admin: boolean;
    approval_route: 'none' | 'single';
    permissions: {
        view: boolean;
        customers: boolean;
        create: boolean;
        send: boolean;
        record_payment: boolean;
        answer_queries: boolean;
        settings: boolean;
        approve: boolean;
    };
};

export type Customer = {
    id: number;
    name: string;
    billing_address: string | null;
    invoice_email: string | null;
    finance_contact_name: string | null;
    finance_contact_email: string | null;
    vat_number: string | null;
    reference: string | null;
    payment_terms_days: number;
    requires_po: boolean;
    status: 'active' | 'archived';
    projects: {id: number; name: string}[];
    outstanding_pence: number;
    overdue_pence: number;
};

export type ReadyRow = {
    key: string;
    source_type: 'survey' | 'variation';
    source_id: number;
    survey_id: number;
    survey_reference: string;
    project_id: number;
    project_name: string;
    address_id: number;
    address_name: string;
    description: string;
    net_pence: number;
    ready_at: string | null;
    customers: {id: number; name: string}[];
};

export type InvoiceRow = {
    id: number;
    invoice_no: string | null;
    draft_ref: string | null;
    customer: {id: number; name: string};
    status: string;
    display_status: string;
    overdue: boolean;
    is_historical: boolean;
    issue_date: string | null;
    due_date: string | null;
    po_number: string | null;
    net_pence: number;
    vat_pence: number;
    gross_pence: number;
    allocated_pence: number;
    balance_pence: number;
    lines_count?: number;
    last_send: {status: string; at: string} | null;
    sent_at: string | null;
    paid_at: string | null;
    pdf_url: string | null;
    created_at: string;
};

export type PaymentRow = {
    id: number;
    customer: {id: number; name: string};
    amount_pence: number;
    allocated_pence: number;
    unallocated_pence: number;
    received_on: string;
    method: string;
    bank_reference: string | null;
    quickbooks_id: string | null;
    note: string | null;
    allocation_status: 'unallocated' | 'partial' | 'allocated';
    recorded_by_name: string | null;
    open_queries?: number;
    answered_queries?: number;
};

export type Pagination = {page: number; limit: number; total: number};

export const money = (pence: number | null | undefined) =>
    `£${((pence ?? 0) / 100).toLocaleString('en-GB', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

// "1,234.56" or "1234.5" → pence; null when it is not a valid amount.
export const toPence = (text: string): number | null => {
    const clean = String(text ?? '').replace(/[£,\s]/g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
    return Math.round(Number(clean) * 100);
};

export const penceInput = (pence: number) => (pence / 100).toFixed(2);

export const ukDate = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');

export const todayIso = () => {
    const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value;
    return `${get('year')}-${get('month')}-${get('day')}`;
};

// One key per action intent (a dialog), so a double click or retry of the same request is not saved twice.
export const newKey = () =>
    (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '');

export const invoiceLabel = (i: {invoice_no: string | null; draft_ref?: string | null; id: number}) => i.invoice_no ?? i.draft_ref ?? `Draft #${i.id}`;

export const PAYMENT_METHODS: {value: string; label: string}[] = [
    {value: 'bank_transfer', label: 'Bank transfer'},
    {value: 'cheque', label: 'Cheque'},
    {value: 'card', label: 'Card'},
    {value: 'other', label: 'Other'},
];

export const methodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;

export const PAYPILOT_SLUGS = [
    'paypilot_view',
    'customers_manage',
    'client_invoice_create',
    'client_invoice_send',
    'paypilot_record_payment',
    'paypilot_answer_queries',
    'paypilot_settings',
    'client_invoice_approve',
];
