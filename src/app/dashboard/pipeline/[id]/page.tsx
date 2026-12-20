import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Section, Field, Badge } from "@/components/ui";
import { Submit } from "@/components/submit";
import { addCallNote, saveLead } from "../../actions";
import { CheckoutLinkForm } from "./checkout-form";
import { date, LEAD_STAGES, PACKAGES } from "@/lib/format";

export default async function LeadPage({ params }: PageProps<"/dashboard/pipeline/[id]">) {
  await requireOwner();
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: lead }, { data: notes }, { data: client }] = await Promise.all([
    supabase.from("leads").select("*").eq("id", id).maybeSingle(),
    supabase.from("call_notes").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
    supabase.from("clients").select("id").eq("lead_id", id).maybeSingle(),
  ]);
  if (!lead) notFound();

  const save = saveLead.bind(null, id);
  const toLocal = (d: string | null) => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

  return (
    <>
      <PageHeader
        title={lead.business_name ?? lead.name ?? "Lead"}
        sub={<>{[lead.name, lead.trade, lead.city].filter(Boolean).join(" · ")} · came in {date(lead.created_at, true)} from {lead.source}</>}
        actions={
          <>
            {lead.phone ? <a className="btn-ghost" href={`tel:${lead.phone}`}><Phone size={16} /> {lead.phone}</a> : null}
            {lead.email ? <a className="btn-ghost" href={`mailto:${lead.email}`}><Mail size={16} /> Email</a> : null}
            {client ? <Link className="btn-primary" href={`/dashboard/clients/${client.id}`}>Open client</Link> : (
              <Link className="btn-primary" href={`/dashboard/clients/new?lead=${lead.id}`}>Make them a client</Link>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          {lead.message || lead.topic ? (
            <Section title="What they said">
              <div className="card space-y-2 p-4 text-sm">
                {lead.topic ? <div><Badge tone="amb">{lead.topic}</Badge></div> : null}
                {lead.message ? <p className="whitespace-pre-line">{lead.message}</p> : null}
                {lead.package_interest ? <p className="text-mute">Interested in {PACKAGES[lead.package_interest]?.name}</p> : null}
              </div>
            </Section>
          ) : null}

          <Section title="Follow-up">
            <form action={save} className="card grid gap-3 p-4 sm:grid-cols-2">
              <Field label="Stage">
                <select name="status" defaultValue={lead.status} className="input">
                  {LEAD_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </Field>
              <Field label="Next step due">
                <input type="datetime-local" name="next_step_at" defaultValue={toLocal(lead.next_step_at)} className="input" />
              </Field>
              <div className="sm:col-span-2"><Field label="Next step"><input name="next_step" defaultValue={lead.next_step ?? ""} className="input" placeholder="Call back Tuesday about Get Leads" /></Field></div>
              <div className="sm:col-span-2"><Field label="Notes"><textarea name="notes" rows={4} defaultValue={lead.notes ?? ""} className="input" /></Field></div>
              <div><Submit>Save</Submit></div>
            </form>
          </Section>

          <Section title="Call notes">
            <form action={addCallNote} className="card mb-3 grid gap-3 p-4">
              <input type="hidden" name="lead_id" value={lead.id} />
              <Field label="Title"><input name="title" className="input" placeholder="Discovery call" /></Field>
              <Field label="What was said"><textarea name="summary" rows={3} className="input" /></Field>
              <Field label="Action items"><input name="action_items" className="input" /></Field>
              <div><Submit>Add note</Submit></div>
            </form>
            <ul className="space-y-2">
              {(notes ?? []).map((n) => (
                <li key={n.id} className="card p-4 text-sm">
                  <div className="flex justify-between gap-2"><span className="font-medium">{n.title}</span><span className="text-xs text-mute">{date(n.meeting_at ?? n.created_at, true)} · {n.source}</span></div>
                  {n.summary ? <p className="mt-1 whitespace-pre-line">{n.summary}</p> : null}
                  {n.action_items ? <p className="mt-1 text-ambink">To do: {n.action_items}</p> : null}
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <aside>
          <Section title="Win this client">
            <div className="card p-4">
              <p className="mb-3 text-sm text-mute">Emails a secure Stripe sign-up link. When they pay, the client and their login are created for you.</p>
              <CheckoutLinkForm leadId={lead.id} defaultPackage={lead.package_interest ?? "leads"} hasEmail={Boolean(lead.email)} />
            </div>
          </Section>
        </aside>
      </div>
    </>
  );
}
