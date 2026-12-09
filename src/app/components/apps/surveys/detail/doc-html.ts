// Survey documents as printable pages (shown in an iframe, so the page styles do not mix with the app's theme):
// Photo Survey Report (cover, summary, a page per area with a card per element) and Priced SOW (codes, rates, totals).
// The data is the snapshot saved when the version was issued, or the current data for a preview.

export type DocKind = "report" | "sow" | "vo";
export type DocMeta = { version: number; issued_at: string | null; superseded: boolean };

type Work = { name: string; qty: number | null; uom: string; note: string };
type ReportItem = { el: string; grp: string; state: "" | "work" | "none" | "na"; reason: string; note: string; photos: (string | null)[]; works: Work[] };
type Base = { company: string; ref: string; title: string; address: string; project: string; date: string | null; surveyor: string };
export type ReportSnap = Base & { rooms: { name: string; items: ReportItem[] }[]; pd: string };
export type SowLine = { room: string; el: string; name: string; code: string; desc: string; qty: number | null; uom: string; rate: number | null; amount: number | null };
export type SowSnap = Base & { uplift: number; vat: boolean; lines: SowLine[]; net: number; uplift_amount: number; total: number; vat_amount: number; inc: number };

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const money = (n?: number | null) =>
  n === null || n === undefined ? "–" : (n < 0 ? "−£" : "£") + Math.abs(Number(n)).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const longDate = (d: string | null) => {
  const t = d ? new Date(`${d.slice(0, 10)}T12:00:00`) : null;
  return t && !Number.isNaN(t.getTime()) ? t.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "–";
};
const shortDate = (d: string | null) => {
  const t = d ? new Date(`${d.slice(0, 10)}T12:00:00`) : null;
  return t && !Number.isNaN(t.getTime()) ? t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–";
};
const issuedAt = (d: string | null) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const stampText = (m: DocMeta) => (m.version ? `${m.superseded ? "Superseded" : "Issued"} · v${m.version} · ${issuedAt(m.issued_at)}` : "Draft preview · not issued");

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#1a2233;background:#e9edf3;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.doc-a4{background:#fff;max-width:900px;margin:18px auto;padding:28px 30px;box-shadow:0 6px 24px rgba(15,29,68,.08);font-size:12.5px;border-radius:6px}
.doc-top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1e3a8a;padding-bottom:10px;margin-bottom:12px}
.doc-brand{font-weight:900;letter-spacing:.12em;color:#1e3a8a;font-size:13px;text-transform:uppercase}
.doc-top h2{font-size:20px;margin-top:2px}
.doc-stamp{font-size:11px;font-weight:800;padding:4px 10px;border-radius:6px;background:#dcfce7;color:#166534;white-space:nowrap}
.doc-stamp.old{background:#f1f5f9;color:#475569}
.doc-stamp.draft{background:#fff7e6;color:#92400e;border:1px dashed #f0b45a}
.doc-meta{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:14px}
.doc-meta small{display:block;font-size:10px;color:#6b7280;text-transform:uppercase;letter-spacing:.05em}
.doc-meta b{font-size:12px}
.doc-t{width:100%;border-collapse:collapse}
.doc-t th{text-align:left;font-size:10.5px;text-transform:uppercase;color:#6b7280;border-bottom:1px solid #cbd5e1;padding:6px}
.doc-t td{padding:6px;border-bottom:1px solid #eef1f6;vertical-align:top}
.doc-t .r{text-align:right;white-space:nowrap}
.doc-room td{background:#f1f5fb;font-weight:800;color:#1e3a8a}
.doc-s{font-size:11px;color:#6b7280}
.doc-tot{margin:12px 0 0 auto;width:280px}
.doc-tot div{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #eef1f6}
.doc-tot .g{border-top:2px solid #1e3a8a;font-size:14px;font-weight:800}
.doc-tot.wide{width:380px}
.doc-h{font-size:14px;margin:20px 0 6px;color:#1e3a8a}
.doc-om td{color:#b42318}
.doc-p{font-size:11.5px;color:#6b7280;margin:2px 0 8px}
.rp{display:flex;flex-direction:column;gap:18px;padding:18px}
.rp-page{background:#fff;color:#0f1d33;width:100%;max-width:820px;margin:0 auto;min-height:1160px;padding:46px 46px 78px;position:relative;box-shadow:0 4px 18px rgba(15,29,68,.12);font-size:13px;line-height:1.4}
.rp-co{font-weight:800;font-size:17px;letter-spacing:-.01em}
.rp-cover{padding-top:70px}
.rp-cover .rp-kick{margin-top:110px;font-size:12px;font-weight:800;letter-spacing:.14em;color:#1d4ed8}
.rp-cover h1{font-size:40px;line-height:1.12;margin:14px 0 10px;letter-spacing:-.02em;overflow-wrap:anywhere}
.rp-cover h1.long{font-size:30px}
.rp-sub{color:#4b5563;font-size:15px}
.rp-bar{display:block;width:64px;height:5px;border-radius:9px;background:#1d4ed8;margin:26px 0 30px}
.rp-cards{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.rp-cards div{background:#f4f6fa;border-left:5px solid #1d4ed8;border-radius:10px;padding:16px 18px}
.rp-cards small{display:block;font-size:11px;font-weight:700;letter-spacing:.08em;color:#6b7280;margin-bottom:8px}
.rp-cards b{font-size:16px}
.rp-cards b span{font-size:14px;color:#6b7280;font-weight:500}
.rp-note{margin-top:18px;color:#6b7280;font-size:12px}
.rp-foot{position:absolute;left:46px;right:46px;bottom:26px;border-top:1px solid #e5e9f0;padding-top:10px;display:flex;justify-content:space-between;font-size:11px;color:#6b7280}
.rp-hd{display:flex;justify-content:space-between;gap:10px;font-size:10.5px;border-bottom:1px solid #e5e9f0;padding-bottom:10px;margin-bottom:26px}
.rp-hd b{color:#0f1d33;letter-spacing:.02em}
.rp-hd span{color:#6b7280;white-space:nowrap}
.rp-page h2{font-size:28px;letter-spacing:-.02em}
.rp-lead{color:#4b5563;margin:6px 0 20px}
.rp-stats{display:grid;grid-template-columns:repeat(4,1fr);background:#f4f6fa;border-radius:12px;margin-bottom:22px}
.rp-stats div{padding:16px 18px;border-left:1px solid #e2e7f0}
.rp-stats div:first-child{border-left:0}
.rp-stats b{display:block;font-size:28px;line-height:1.1}
.rp-stats span{color:#6b7280;font-size:12.5px}
.rp-t{width:100%;border-collapse:collapse}
.rp-t th{background:#0f2342;color:#fff;text-align:left;font-size:12px;padding:11px 12px}
.rp-t td{padding:12px;border-bottom:1px solid #e5e9f0}
.rp-t .r{text-align:right}
.rp-t td.m{color:#6b7280;font-size:11.5px}
.rp-t td:nth-child(2){min-width:120px;overflow-wrap:anywhere}
.rp-t tbody tr:nth-child(even) td{background:#f8fafc}
.rp-t tr.t td{background:#e8edf6 !important;font-weight:800}
.rp-page h4{margin:24px 0 10px;font-size:14px}
.rp-key{display:flex;gap:8px;flex-wrap:wrap}
.rp-ch{display:inline-block;white-space:nowrap;font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:4px 9px;border-radius:5px}
.rp-ch.ok{background:#e3f5ec;color:#157347}
.rp-ch.bad{background:#fde8e8;color:#b42318}
.rp-ch.na{background:#eef1f5;color:#475569}
.rp-ch.pend{background:#fff1e0;color:#c2410c}
.rp-rh{display:flex;align-items:stretch;background:#f4f6fa;border-radius:10px;overflow:hidden;margin-bottom:18px}
.rp-n{background:#1d4ed8;color:#fff;font-size:24px;font-weight:800;width:62px;display:grid;place-items:center;flex:none}
.rp-rh>div{padding:14px 18px}
.rp-rh>div:nth-child(2){flex:1}
.rp-rh b{font-size:20px}
.rp-rh small{display:block;color:#6b7280;font-size:12.5px}
.rp-rc{align-self:center;font-size:13px;white-space:nowrap}
.rp-rc b{font-size:13px}
.rp-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.rp-card{border:1px solid #e2e7f0;border-radius:8px;padding:10px 10px 12px;break-inside:avoid}
.rp-ph{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}
.rp-ph img{width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;border-radius:4px;display:block;background:#eef2f7;border:1px solid #e2e7f0}
.rp-img.none{height:32px;border-radius:4px;display:flex;align-items:center;justify-content:center;background:#f4f6fa;color:#9aa4b2;font-size:11.5px}
.rp-ct{margin:10px 0 6px;font-size:14px;overflow-wrap:anywhere}
.rp-ct b{color:#1d4ed8}
.rp-g{color:#6b7280}
.rp-card p{color:#4b5563;font-size:12px;margin-top:6px;overflow-wrap:anywhere}
@page{size:A4;margin:0}
@media print{
  body{background:#fff}
  .doc-a4{box-shadow:none;margin:0;max-width:none;border-radius:0;padding:14mm 12mm}
  .rp{padding:0;gap:0}
  .rp-page{max-width:none;width:auto;min-height:0;padding:0 .6mm;box-shadow:none;margin:0;break-after:page}
  .rp-page:last-child{break-after:auto}
  .rp-hd,.rp-foot{display:none}
  .rp-cover{padding-top:8mm}
  .rp-cover .rp-kick{margin-top:70px}
  .rp-rh,.rp-page h4{break-inside:avoid;break-after:avoid}
  .rp-t tr,.rp-stats,.rp-cards>div{break-inside:avoid}
  .doc-t tr{break-inside:avoid}
}
@media (max-width:700px){.doc-meta{grid-template-columns:repeat(2,1fr)}.rp-grid,.rp-cards{grid-template-columns:1fr}}
`;

const page = (title: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;

// ---------- Photo Survey Report ----------
const RP_ST: Record<string, [string, string]> = { work: ["Work required", "bad"], none: ["No works", "ok"], na: ["Not accessible", "na"], "": ["Not inspected", "pend"] };

function reportBody(x: ReportSnap, meta: DocMeta) {
  const day = longDate(x.date).replace(/^\w+, /, "");
  const rooms = x.rooms.map((r) => ({
    ...r,
    photos: r.items.reduce((a, i) => a + i.photos.length, 0),
    issues: r.items.filter((i) => i.state === "work").length,
    done: r.items.filter((i) => i.state).length,
  }));
  const tot = rooms.reduce((a, r) => ({ issues: a.issues + r.issues, photos: a.photos + r.photos, done: a.done + r.done, els: a.els + r.items.length }), { issues: 0, photos: 0, done: 0, els: 0 });
  const N = 2 + rooms.length;
  const co = esc(x.company || "Belcka");
  const hd = `<div class="rp-hd"><b>${esc((x.address || "").toUpperCase())}</b><span>Photo survey report &nbsp;|&nbsp; ${esc(day)}</span></div>`;
  const ft = (n: number) => `<div class="rp-foot"><span>${co}</span><span>${n === 1 ? esc(stampText(meta)) : `Page ${n} of ${N}`}</span></div>`;
  const chip = (st: string) => `<span class="rp-ch ${RP_ST[st][1]}">${RP_ST[st][0]}</span>`;
  const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  // first few element names, each kept short, so a big area stays one or two lines
  const list = (r: { items: ReportItem[] }) => {
    const u = r.items.map((i) => i.el);
    return esc(u.slice(0, 3).map((e) => cut(e, 28)).join(", ") + (u.length > 3 ? ` +${u.length - 3} more` : ""));
  };
  // Printed (PDF): the header and footer sit in the page margins, so every sheet gets them, even when an area runs over
  // several sheets, and "Page X of Y" counts real sheets. Area sheets name their area in the header.
  const cs = (v: string) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/</g, "\\3C ").replace(/[\r\n]+/g, " ")}"`;
  const mb = 'font-family:"Plus Jakarta Sans",-apple-system,"Segoe UI",Roboto,Arial,sans-serif;font-size:8pt;color:#6b7280';
  const pageCss = `<style>
@page{margin:18mm 12mm 17mm;
  @top-left{content:${cs(cut((x.address || x.title || "").toUpperCase(), 80))};${mb};font-weight:700;color:#0f1d33;vertical-align:bottom;padding-bottom:2.5mm;margin-bottom:5mm;border-bottom:.3mm solid #e5e9f0}
  @top-right{content:${cs(`Photo survey report  |  ${day}`)};${mb};text-align:right;white-space:nowrap;vertical-align:bottom;padding-bottom:2.5mm;margin-bottom:5mm;border-bottom:.3mm solid #e5e9f0}
  @bottom-left{content:${cs(x.company || "Belcka")};${mb};vertical-align:top;padding-top:2.5mm;margin-top:5mm;border-top:.3mm solid #e5e9f0}
  @bottom-right{content:"Page " counter(page) " of " counter(pages);${mb};text-align:right;white-space:nowrap;vertical-align:top;padding-top:2.5mm;margin-top:5mm;border-top:.3mm solid #e5e9f0}}
@page:first{@top-left{content:none;border:0}@top-right{content:none;border:0}@bottom-right{content:${cs(stampText(meta))}}}
${rooms.map((r, n) => `@page a${n + 1}{@top-right{content:${cs(`${n + 1}. ${cut(r.name, 40)}  |  Photo survey report`)}}}\n.rp-a${n + 1}{page:a${n + 1}}`).join("\n")}
</style>`;
  const areaSt = (r: (typeof rooms)[number]) =>
    r.issues ? `<span class="rp-ch bad">${r.issues} ${r.issues === 1 ? "work" : "works"}</span>` : r.done < r.items.length ? '<span class="rp-ch pend">Not complete</span>' : '<span class="rp-ch ok">No works</span>';
  const cover = `<div class="rp-page rp-cover"><div class="rp-co">${co}</div>
    <div class="rp-kick">PHOTO SURVEY REPORT · ${esc(x.ref)}</div><h1${(x.address || "").length > 70 ? ' class="long"' : ""}>${esc(x.address || x.title)}</h1><div class="rp-sub">${x.address ? esc(x.title) : ""}${x.project ? `${x.address ? " · " : ""}${esc(x.project)}` : ""}</div><i class="rp-bar"></i>
    <div class="rp-cards"><div><small>PROPERTY</small><b>${esc(x.address || "–")}</b></div><div><small>SURVEY DATE</small><b>${esc(longDate(x.date))}</b></div>
      <div><small>SURVEYED BY</small><b>${esc(x.surveyor || "–")}</b></div><div><small>WORKS REQUIRED</small><b>${tot.issues} <span>across ${rooms.filter((r) => r.issues).length} area(s)</span></b></div></div>
    ${x.pd ? `<p class="rp-note">Property detail: ${esc(x.pd)}</p>` : ""}${ft(1)}</div>`;
  const summary = `<div class="rp-page">${hd}<h2>Survey summary</h2><p class="rp-lead">Every area surveyed, with the photos taken and the works recorded in each. This report has no prices.</p>
    <div class="rp-stats"><div><b>${tot.issues}</b><span>Works required</span></div><div><b>${rooms.length}</b><span>Areas surveyed</span></div><div><b>${tot.done}/${tot.els}</b><span>Elements inspected</span></div><div><b>${tot.photos}</b><span>Photos recorded</span></div></div>
    <table class="rp-t"><thead><tr><th>#</th><th>Area</th><th>Elements</th><th class="r">Photos</th><th class="r">Works</th><th>Status</th></tr></thead><tbody>
      ${rooms.length ? "" : '<tr><td></td><td colspan="5" class="m">No areas surveyed yet.</td></tr>'}${rooms.map((r, n) => `<tr><td>${n + 1}</td><td><b>${esc(r.name)}</b></td><td class="m">${list(r)}</td><td class="r">${r.photos}</td><td class="r">${r.issues}</td><td>${areaSt(r)}</td></tr>`).join("")}
      <tr class="t"><td></td><td>Total</td><td></td><td class="r">${tot.photos}</td><td class="r">${tot.issues}</td><td></td></tr></tbody></table>
    <h4>Condition key</h4><div class="rp-key">${Object.keys(RP_ST).map(chip).join("")}</div>${ft(2)}</div>`;
  const card = (i: ReportItem, no: string) => {
    const ph = i.photos.filter(Boolean) as string[];
    const desc =
      i.state === "work"
        ? i.works.map((w) => `${esc(w.name)} · ${esc(w.qty ?? "–")} ${esc(w.uom)}${w.note ? ` · ${esc(w.note)}` : ""}`).join("<br>")
        : i.state === "na"
          ? `Reason: ${esc(i.reason || "–")}${i.note ? ` · ${esc(i.note)}` : ""}`
          : i.state === "none"
            ? `No works required${i.note ? ` · ${esc(i.note)}` : ""}`
            : "Not inspected yet";
    return `<div class="rp-card">${
      ph.length
        ? `<div class="rp-ph">${ph.map((p) => `<img src="${esc(p)}" alt="">`).join("")}</div>`
        : '<div class="rp-img none">No photo</div>'
    }
      <div class="rp-ct"><b>${no}</b> ${i.grp ? `<span class="rp-g">${esc(i.grp)} › </span>` : ""}${esc(i.el)}</div>${chip(i.state)}<p>${desc}</p></div>`;
  };
  const areas = rooms
    .map(
      (r, n) => `<div class="rp-page rp-a${n + 1}">${hd}<div class="rp-rh"><span class="rp-n">${n + 1}</span><div><b>${esc(r.name)}</b><small>${list(r)}</small></div><div class="rp-rc"><b>${r.issues} ${r.issues === 1 ? "work" : "works"}</b> | ${r.photos} ${r.photos === 1 ? "photo" : "photos"}</div></div>
    <div class="rp-grid">${r.items.map((i, k) => card(i, `${n + 1}.${k + 1}`)).join("") || '<p class="rp-lead">No elements in this area.</p>'}</div>${ft(n + 3)}</div>`,
    )
    .join("");
  return `${pageCss}<div class="rp">${cover}${summary}${areas}</div>`;
}

// ---------- Priced SOW ----------
function sowBody(x: SowSnap, meta: DocMeta) {
  const stamp = `<div class="doc-stamp ${meta.version ? (meta.superseded ? "old" : "") : "draft"}">${esc(stampText(meta))}</div>`;
  const rooms = [...new Set(x.lines.map((l) => l.room))];
  const rate = (l: SowLine) => (l.rate === null ? null : round2(l.rate * (1 + (x.uplift ?? 0) / 100)));
  return `<div class="doc-a4"><div class="doc-top"><div><div class="doc-brand">${esc(x.company || "Belcka")}</div><h2>Priced SOW</h2></div>${stamp}</div>
    <div class="doc-meta"><div><small>Reference</small><b>${esc(x.ref)}</b></div><div><small>Property</small><b>${esc(x.address || "–")}</b></div><div><small>Project</small><b>${esc(x.project || "–")}</b></div><div><small>Survey date</small><b>${esc(shortDate(x.date))}</b></div><div><small>Surveyor</small><b>${esc(x.surveyor || "–")}</b></div></div>
    <table class="doc-t"><thead><tr><th>Code</th><th>Description</th><th class="r">Qty</th><th>UOM</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>
      ${
        rooms
          .map(
            (r) =>
              `<tr class="doc-room"><td colspan="6">${esc(r)}</td></tr>${x.lines
                .filter((l) => l.room === r)
                .map(
                  (l) =>
                    `<tr><td>${esc(l.code || "–")}</td><td><b>${esc(l.name)}</b><div class="doc-s">${esc(l.desc || l.el)}</div></td><td class="r">${esc(l.qty ?? "–")}</td><td>${esc(l.uom)}</td><td class="r">${money(rate(l))}</td><td class="r">${money(l.amount)}</td></tr>`,
                )
                .join("")}`,
          )
          .join("") || '<tr><td colspan="6">No priced lines.</td></tr>'
      }</tbody></table>
    <div class="doc-tot"><div><span>Net</span><b>${money(x.net)}</b></div><div><span>Uplift ${esc(x.uplift)}%</span><b>${money(x.uplift_amount)}</b></div>${
      x.vat
        ? `<div><span>Total ex VAT</span><b>${money(x.total)}</b></div><div><span>VAT 20%</span><b>${money(x.vat_amount)}</b></div><div class="g"><span>Total inc VAT</span><b>${money(x.inc)}</b></div>`
        : `<div class="g"><span>Total ex VAT</span><b>${money(x.total)}</b></div>`
    }</div>
    <p class="doc-s" style="margin-top:14px">Rates include the ${esc(x.uplift)}% project uplift. Each line amount is rounded to 2 decimals.</p></div>`;
}

// ---------- Variation document: summary, Initial Scope and every approved variation (plus this one) ----------
type VoLine = { code: string; omit: boolean; name: string; where: string; extra: string; qty: number | null; uom: string; rate: number | null; amount: number | null };
export type VoSnap = {
  company: string;
  ref: string;
  title: string;
  address: string;
  project: string;
  uplift: number;
  current: { label: string; status: string; approved: boolean };
  initial: { total: number; sow_version: number | null; lines: { room: string; code: string; name: string; qty: number | null; uom: string; amount: number | null }[] };
  summary: { label: string; title: string; status: string; amount: number }[];
  current_total: number;
  proposed: number | null;
  sections: {
    label: string;
    title: string;
    status: string;
    date: string;
    target: string | null;
    surveyor: string;
    description: string;
    rooms: { room: string; items: VoLine[] }[];
    no_works: string[];
    add: number;
    om: number;
    total: number;
    files?: string[];
  }[];
};

function voBody(x: VoSnap, meta: DocMeta) {
  const stamp = meta.version
    ? `<div class="doc-stamp ${meta.superseded ? "old" : ""}">${esc(stampText(meta))}</div>`
    : `<div class="doc-stamp ${x.current.approved ? "" : "draft"}">${esc(`${x.current.label} · ${x.current.status}`)} · not issued</div>`;
  const rooms = [...new Set(x.initial.lines.map((l) => l.room))];
  const letter = (i: number) => String.fromCharCode(66 + i);
  return `<div class="doc-a4"><div class="doc-top"><div><div class="doc-brand">${esc(x.company || "Belcka")}</div><h2>Scope of Works · Variations</h2></div>${stamp}</div>
    <div class="doc-meta"><div><small>Reference</small><b>${esc(x.ref)}</b></div><div><small>Property</small><b>${esc(x.address || "–")}</b></div><div><small>Project</small><b>${esc(x.project || "–")}</b></div><div><small>Survey</small><b>${esc(x.title)}</b></div><div><small>Uplift</small><b>${esc(x.uplift)}%</b></div></div>
    <h3 class="doc-h">Summary</h3><table class="doc-t"><thead><tr><th>Part</th><th>Status</th><th class="r">Amount</th></tr></thead><tbody>
      <tr><td><b>Initial Scope</b>${x.initial.sow_version ? ` · Priced SOW v${x.initial.sow_version}` : ""}</td><td>Approved</td><td class="r">${money(x.initial.total)}</td></tr>
      ${x.summary.map((v) => `<tr><td><b>${esc(v.label)}</b> · ${esc(v.title)}</td><td>${esc(v.status)}</td><td class="r">${money(v.amount)}</td></tr>`).join("")}</tbody></table>
    <div class="doc-tot wide"><div><span>Current total (Initial + approved variations)</span><b>${money(x.current_total)}</b></div>${x.proposed !== null ? `<div class="g"><span>Proposed revised total with ${esc(x.current.label)}</span><b>${money(x.proposed)}</b></div>` : ""}</div>
    <h3 class="doc-h">A · Initial Scope</h3><table class="doc-t"><thead><tr><th>Code</th><th>Description</th><th class="r">Qty</th><th>UOM</th><th class="r">Amount</th></tr></thead><tbody>
      ${
        rooms
          .map(
            (r) =>
              `<tr class="doc-room"><td colspan="5">${esc(r)}</td></tr>${x.initial.lines
                .filter((l) => l.room === r)
                .map((l) => `<tr><td>${esc(l.code || "–")}</td><td>${esc(l.name)}</td><td class="r">${esc(l.qty ?? "–")}</td><td>${esc(l.uom)}</td><td class="r">${money(l.amount)}</td></tr>`)
                .join("")}`,
          )
          .join("") || '<tr><td colspan="5">The Priced SOW is not issued yet.</td></tr>'
      }</tbody></table>
    ${x.sections
      .map(
        (v, i) => `<h3 class="doc-h">${letter(i)} · ${esc(v.label)} · ${esc(v.title)}</h3>
      <p class="doc-p">${esc(shortDate(v.date))} · ${esc(v.status)}${v.target ? ` · target ${esc(shortDate(v.target))}` : ""}${v.surveyor ? ` · checked by ${esc(v.surveyor)}` : ""}${v.description ? ` · ${esc(v.description)}` : ""}</p>
      <table class="doc-t"><thead><tr><th>Code</th><th>Description</th><th class="r">Qty</th><th>UOM</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>
        ${
          v.rooms
            .map(
              (g) =>
                `<tr class="doc-room"><td colspan="6">${esc(g.room)}</td></tr>${g.items
                  .map(
                    (it) =>
                      `<tr class="${it.omit ? "doc-om" : ""}"><td>${esc(it.code || "–")}</td><td>${it.omit ? "<b>Omit:</b> " : ""}${esc(it.name)}<div class="doc-s">${esc(it.where)}${it.extra ? ` · ${esc(it.extra)}` : ""}</div></td><td class="r">${it.omit ? "−" : ""}${esc(it.qty ?? "–")}</td><td>${esc(it.uom)}</td><td class="r">${money(it.rate)}</td><td class="r">${money(it.amount)}</td></tr>`,
                  )
                  .join("")}`,
            )
            .join("") || '<tr><td colspan="6">No priced items yet.</td></tr>'
        }</tbody></table>
      ${v.no_works.length ? `<p class="doc-s" style="margin-top:6px">Checked with no works: ${esc(v.no_works.join(", "))}.</p>` : ""}
      <div class="doc-tot"><div><span>Added</span><b>${money(v.add)}</b></div><div><span>Omitted</span><b>${money(-v.om)}</b></div><div class="g"><span>${esc(v.label)} total</span><b>${money(v.total)}</b></div></div>
      ${v.files?.length ? `<p class="doc-s" style="margin-top:6px">Attached: ${esc(v.files.join(", "))}</p>` : ""}`,
      )
      .join("")}
    <p class="doc-s" style="margin-top:16px">Rates include the ${esc(x.uplift)}% project uplift. The Initial Scope is never changed; reductions are shown as negative lines in a variation.</p></div>`;
}

/** The whole printable page of a document. */
export function docPage(kind: DocKind, snap: ReportSnap | SowSnap | VoSnap, meta: DocMeta) {
  const name = kind === "sow" ? "Priced SOW" : kind === "vo" ? `${(snap as VoSnap).current.label} document` : "Photo Survey Report";
  const title = `${snap.ref} · ${name}${meta.version ? ` v${meta.version}` : " (preview)"}`;
  return page(title, kind === "sow" ? sowBody(snap as SowSnap, meta) : kind === "vo" ? voBody(snap as VoSnap, meta) : reportBody(snap as ReportSnap, meta));
}

/** Priced SOW as CSV (opens in Excel). */
export function sowCsv(x: SowSnap) {
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows: unknown[][] = [
    ["Area", "Code", "Work", "Description", "Qty", "UOM", "Rate", "Amount"],
    ...x.lines.map((l) => [l.room, l.code, l.name, l.desc, l.qty, l.uom, l.rate === null ? "" : round2(l.rate * (1 + (x.uplift ?? 0) / 100)), l.amount]),
    [],
    ["", "", "", "Net", "", "", "", x.net],
    ["", "", "", `Uplift ${x.uplift}%`, "", "", "", x.uplift_amount],
    ["", "", "", "Total ex VAT", "", "", "", x.total],
  ];
  if (x.vat) rows.push(["", "", "", "VAT 20%", "", "", "", x.vat_amount], ["", "", "", "Total inc VAT", "", "", "", x.inc]);
  return "﻿" + rows.map((r) => r.map(q).join(",")).join("\r\n");
}
