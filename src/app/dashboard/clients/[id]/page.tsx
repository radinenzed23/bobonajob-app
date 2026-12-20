import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Section, Field, Badge, Stat, Empty } from "@/components/ui";
import { Submit } from "@/components/submit";
import { addClientLead, inviteContact, removeMember, updateClient } from "../../actions";
import { ClientFields } from "../client-fields";
import { ago, date, DRAFT_STATUS, money, moneyCents, PACKAGES } from "@/lib/format";

export default async function ClientPage({ params }: PageProps<"/dashboard/clients/[id]">) {
  await requireOwner();
  const { id } = await params;
  const supabase = await createClient();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [{ data: c }, members, invites, leads, drafts, reports, subs, payments, activity, metrics, notes] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).maybeSingle(),
    supabase.from("memberships").select("id, role, profiles!inner(email, full_name)").eq("client_id", id),
    supabase.from("invitations").select("id, email, role, created_at").eq("client_id", id).is("accepted_at", null),
    supabase.from("client_leads").select("*").eq("client_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("drafts").select("id, title, kind, status, created_at").eq("client_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("reports").select("id, month, status, leads").eq("client_id", id).order("month", { ascending: false }),
    supabase.from("subscriptions").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    supabase.from("payments").select("*").eq("client_id", id).order("created_at", { ascending: false }).limit(12),
    supabase.from("activity_log").select("id, action, detail, created_at").eq("client_id", id).order("created_at", { ascending: false }).limit(15),
    supabase.from("metrics_daily").select("spend_cents, leads").eq("client_id", id).gte("day", monthStart.toISOString().slice(0, 10)),
    supabase.from("call_notes").select("id, title, summary, created_at").eq("client_id", id).order("created_at", { ascending: false }).limit(10),
  ]);
  if (!c) notFound();

  const monthLeads = (leads.data ?? []).filter((l) => new Date(l.created_at) >= monthStart);
  const spend = (metrics.data ?? []).reduce((s, m) => s + m.spend_cents, 0);
  const won = monthLeads.filter((l) => l.status === "won");
  const save = updateClient.bind(null, id);
  const invite = inviteContact.bind(null, id);
  const addLead = addClientLead.bind(null, id);

  return (
    <>
      <PageHeader
        title={c.business_name ?? c.name ?? "Client"}
        sub={<>{[c.trade, c.area, c.package ? PACKAGES[c.package]?.name : null].filter(Boolean).join(" · ")} · client since {date(c.created_at)}</>}
        actions={
          <>
            {c.phone ? <a className="btn-ghost" href={`tel:${c.phone}`}><Phone size={16} /> Call</a> : null}
            <a className="btn-ghost" href={`mailto:${c.email}`}><Mail size={16} /> Email</a>
            <Link className="btn-primary" href={`/dashboard/approvals/new?client=${c.id}`}>+ New draft</Link>
          </>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Leads this month" value={monthLeads.length} />
        <Stat label="Ad spend this month" value={moneyCents(spend)} hint={c.budget_cap_cad ? `Cap ${money(c.budget_cap_cad)}` : "No cap set"} />
        <Stat label="Cost per lead" value={monthLeads.length ? moneyCents(spend / monthLeads.length) : "–"} />
        <Stat label="Jobs won" value={won.length} hint={won.length ? money(won.reduce((s, l) => s + (l.job_value_cad ?? 0), 0)) + " in jobs" : undefined} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div>
          <Section title="Their leads">
            <details className="card mb-3 p-4">
              <summary className="cursor-pointer text-sm font-medium">+ Add a lead (until Meta and Google sync is on)</summary>
              <form action={addLead} className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Name"><input name="name" className="input" /></Field>
                <Field label="Phone"><input name="phone" className="input" /></Field>
                <Field label="Email"><input name="email" className="input" /></Field>
                <Field label="Source">
                  <select name="source" className="input">
                    <option value="meta_form">Meta lead form</option><option value="google">Google ad</option>
                    <option value="call">Phone call</option><option value="website">Website form</option><option value="manual">Other</option>
                  </select>
                </Field>
                <Field label="Campaign"><input name="campaign" className="input" /></Field>
                <Field label="Message"><input name="message" className="input" /></Field>
                <div><Submit>Add lead</Submit></div>
              </form>
            </details>
            {!leads.data?.length ? <Empty>No leads yet.</Empty> : (
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[560px]">
                  <thead><tr><th className="th">Lead</th><th className="th">Source</th><th className="th">Status</th><th className="th">Job value</th><th className="th">When</th></tr></thead>
                  <tbody>
                    {leads.data.map((l) => (
                      <tr key={l.id}>
                        <td className="td"><div className="font-medium">{l.name ?? "Unnamed"}</div><div className="text-xs text-mute">{l.phone ?? l.email}</div></td>
                        <td className="td text-xs">{l.source}{l.campaign ? ` · ${l.campaign}` : ""}</td>
                        <td className="td"><Badge tone={l.status === "won" ? "ok" : l.status === "lost" ? "err" : l.status === "new" ? "amb" : "mute"}>{l.status}</Badge>{l.rating === "junk" ? <span className="ml-1 text-xs text-err">junk</span> : null}</td>
                        <td className="td">{money(l.job_value_cad)}</td>
                        <td className="td text-xs text-mute">{ago(l.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="Drafts" actions={<Link href={`/dashboard/approvals/new?client=${c.id}`} className="text-sm text-ind underline">New draft</Link>}>
            {!drafts.data?.length ? <Empty>No drafts yet.</Empty> : (
              <ul className="card divide-y divide-rule">
                {drafts.data.map((d) => (
                  <li key={d.id}><Link href={`/dashboard/approvals/${d.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-soft">
                    <span className="truncate">{d.title} <span className="text-xs text-mute">· {d.kind}</span></span>
                    <Badge tone={DRAFT_STATUS[d.status]?.tone}>{DRAFT_STATUS[d.status]?.label}</Badge>
                  </Link></li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Reports" actions={<Link href={`/dashboard/reports?client=${c.id}`} className="text-sm text-ind underline">Write a report</Link>}>
            {!reports.data?.length ? <Empty>No reports yet. The first one is due on day 30.</Empty> : (
              <ul className="card divide-y divide-rule">
                {reports.data.map((r) => (
                  <li key={r.id} className="flex items-center justify-between px-4 py-3 text-sm">
                    {new Date(r.month + "T12:00:00").toLocaleString("en-CA", { month: "long", year: "numeric" })}
                    <Badge tone={r.status === "sent" ? "ok" : "mute"}>{r.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Call notes">
            {!notes.data?.length ? <Empty>No call notes.</Empty> : (
              <ul className="space-y-2">{notes.data.map((n) => (
                <li key={n.id} className="card p-3 text-sm"><div className="font-medium">{n.title} <span className="text-xs font-normal text-mute">· {date(n.created_at)}</span></div>{n.summary ? <p className="mt-1 text-mute">{n.summary}</p> : null}</li>
              ))}</ul>
            )}
          </Section>
        </div>

        <aside>
          <Section title="Settings">
            <form action={save} className="card grid gap-3 p-4">
              <ClientFields c={c} />
              <Field label="Approval mode">
                <select name="approval_mode" defaultValue={c.approval_mode} className="input">
                  <option value="manual">Manual: client approves every change</option>
                  <option value="auto">Auto: small fixes inside the cap</option>
                </select>
              </Field>
              <Field label="Status">
                <select name="status" defaultValue={c.status} className="input">
                  {["onboarding", "active", "paused", "cancelled"].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Private notes"><textarea name="notes" rows={3} defaultValue={c.notes ?? ""} className="input" /></Field>
              <div><Submit>Save settings</Submit></div>
            </form>
          </Section>

          <Section title="People with access">
            <div className="card p-4">
              <ul className="mb-4 space-y-2 text-sm">
                {(members.data ?? []).map((m) => {
                  const p = m.profiles as unknown as { email: string; full_name: string | null };
                  return (
                    <li key={m.id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate">{p.full_name ?? p.email} <span className="text-xs text-mute">· {m.role === "client_owner" ? "owner" : "staff"}</span></span>
                      <form action={async () => { "use server"; await removeMember(id, m.id); }}>
                        <button className="text-xs text-err underline">Remove</button>
                      </form>
                    </li>
                  );
                })}
                {(invites.data ?? []).map((i) => (
                  <li key={i.id} className="flex justify-between gap-2 text-mute"><span className="truncate">{i.email}</span><span className="text-xs">invited {ago(i.created_at)}</span></li>
                ))}
                {!members.data?.length && !invites.data?.length ? <li className="text-mute">Nobody yet.</li> : null}
              </ul>
              <form action={invite} className="grid gap-2">
                <input name="email" type="email" required placeholder="email@business.ca" className="input" />
                <div className="flex gap-2">
                  <select name="role" className="input"><option value="client_owner">Owner</option><option value="client_staff">Staff</option></select>
                  <Submit className="btn-primary shrink-0" pendingText="Sending…">Invite</Submit>
                </div>
              </form>
            </div>
          </Section>

          <Section title="Billing">
            <div className="card space-y-2 p-4 text-sm">
              {(subs.data ?? []).map((s) => (
                <div key={s.id} className="flex justify-between"><span>{PACKAGES[s.package]?.name} · {money(s.amount_cad)}/mo</span><Badge tone={s.status === "active" ? "ok" : s.status === "past_due" ? "err" : "mute"}>{s.status}</Badge></div>
              ))}
              {!subs.data?.length ? <p className="text-mute">No Stripe subscription linked.</p> : null}
              <ul className="divide-y divide-rule pt-2">
                {(payments.data ?? []).map((p) => (
                  <li key={p.id} className="flex justify-between py-1.5 text-xs"><span>{date(p.created_at)}</span><span className={p.status === "failed" ? "text-err" : ""}>{moneyCents(p.amount_cents)} {p.status}</span></li>
                ))}
              </ul>
            </div>
          </Section>

          <Section title="Activity">
            <ul className="space-y-1.5 text-xs text-mute">
              {(activity.data ?? []).map((a) => <li key={a.id}>{ago(a.created_at)} · {a.action.replaceAll("_", " ")}</li>)}
            </ul>
          </Section>
        </aside>
      </div>
    </>
  );
}
