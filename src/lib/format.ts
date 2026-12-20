const cad = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const cad2 = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

export const money = (dollars: number | null | undefined) => (dollars == null ? "–" : cad.format(dollars));
export const moneyCents = (cents: number | null | undefined) => (cents == null ? "–" : cad2.format(cents / 100));

export function date(d: string | Date | null | undefined, withTime = false) {
  if (!d) return "–";
  return new Date(d).toLocaleString("en-CA", {
    timeZone: "America/Toronto",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : { year: "numeric" }),
  });
}

export function ago(d: string | Date | null | undefined) {
  if (!d) return "–";
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export const PACKAGES: Record<string, { name: string; fee: number }> = {
  found: { name: "Get Found", fee: 500 },
  leads: { name: "Get Leads", fee: 1000 },
  bob: { name: "Bob Does the Job", fee: 1800 },
};

export const LEAD_STAGES = [
  { key: "new", label: "New" },
  { key: "contacted", label: "Contacted" },
  { key: "call_booked", label: "Call booked" },
  { key: "won", label: "Won" },
  { key: "lost", label: "Lost" },
] as const;

export const CLIENT_LEAD_STATUSES = ["new", "contacted", "booked", "quoted", "won", "lost"] as const;

export const DRAFT_STATUS: Record<string, { label: string; tone: "mute" | "amb" | "ok" | "err" | "ind" }> = {
  draft: { label: "Not sent", tone: "mute" },
  pending: { label: "Waiting for client", tone: "amb" },
  approved: { label: "Approved", tone: "ok" },
  changes_requested: { label: "Changes asked", tone: "err" },
  rejected: { label: "Rejected", tone: "err" },
  posted: { label: "Live", tone: "ind" },
};
