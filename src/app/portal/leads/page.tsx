import { MessageSquare, Phone } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Empty, Badge } from "@/components/ui";
import { Submit } from "@/components/submit";
import { updateLead } from "../actions";
import { ago, CLIENT_LEAD_STATUSES, date } from "@/lib/format";

export const metadata = { title: "Leads" };

export default async function PortalLeads() {
  const me = await requireMember();
  const supabase = await createClient();
  const { data: leads } = await supabase.from("client_leads").select("*").eq("client_id", me.clientId).order("created_at", { ascending: false }).limit(200);

  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Your leads</h1>
      <p className="mb-6 text-sm text-mute">Call new leads fast: the first 5 minutes win most jobs. Mark each one so Bob learns which ads bring real work.</p>
      {!leads?.length ? <Empty>No leads yet.</Empty> : (
        <ul className="space-y-3">
          {leads.map((l) => {
            const save = updateLead.bind(null, l.id);
            const speed = l.first_contact_at ? Math.round((new Date(l.first_contact_at).getTime() - new Date(l.created_at).getTime()) / 60000) : null;
            return (
              <li key={l.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{l.name ?? "New lead"} {l.status === "new" ? <Badge tone="amb">new</Badge> : null}</div>
                    <div className="text-xs text-mute">{l.source.replace("_", " ")}{l.campaign ? ` · ${l.campaign}` : ""} · {date(l.created_at, true)} ({ago(l.created_at)})</div>
                    {l.message ? <p className="mt-2 text-sm">{l.message}</p> : null}
                    {speed != null ? <p className="mt-1 text-xs text-mute">Called back in {speed < 60 ? `${speed} min` : `${Math.round(speed / 60)} h`}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    {l.phone ? <a href={`sms:${l.phone}`} className="btn-ghost px-3" aria-label="Text"><MessageSquare size={16} /></a> : null}
                    {l.phone ? <a href={`tel:${l.phone}`} className="btn-primary px-3" aria-label="Call"><Phone size={16} /></a> : null}
                  </div>
                </div>
                <form action={save} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <select name="status" defaultValue={l.status} className="input py-1.5 text-xs">
                    {CLIENT_LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select name="rating" defaultValue={l.rating ?? ""} className="input py-1.5 text-xs">
                    <option value="">Rate this lead</option><option value="good">Good lead</option><option value="junk">Junk</option>
                  </select>
                  <input name="job_value" inputMode="numeric" defaultValue={l.job_value_cad ?? ""} placeholder="Job value $" className="input py-1.5 text-xs" />
                  <Submit className="btn-ghost py-1.5 text-xs">Save</Submit>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
