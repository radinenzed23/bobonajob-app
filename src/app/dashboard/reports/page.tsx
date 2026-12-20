import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Section, Field, Badge, Empty } from "@/components/ui";
import { Submit } from "@/components/submit";
import { saveReport, sendReport } from "../actions";
import { date, money, moneyCents } from "@/lib/format";

export const metadata = { title: "Reports" };

export default async function Reports({ searchParams }: PageProps<"/dashboard/reports">) {
  await requireOwner();
  const { client: preClient } = await searchParams;
  const supabase = await createClient();
  const lastMonth = new Date();
  lastMonth.setDate(1);
  lastMonth.setMonth(lastMonth.getMonth() - 1);
  const defaultMonth = lastMonth.toISOString().slice(0, 7);

  const [{ data: clients }, { data: reports }] = await Promise.all([
    supabase.from("clients").select("id, business_name, name").neq("status", "cancelled").order("business_name"),
    supabase.from("reports").select("*, clients(business_name)").order("month", { ascending: false }).limit(100),
  ]);

  return (
    <>
      <PageHeader title="Reports" sub="One plain-numbers report per client per month. Saving the same client and month again updates it." />
      <Section title="Write a report">
        <form action={saveReport} className="card grid max-w-3xl gap-3 p-5 sm:grid-cols-2">
          <Field label="Client">
            <select name="client_id" required defaultValue={typeof preClient === "string" ? preClient : ""} className="input">
              <option value="" disabled>Pick a client</option>
              {(clients ?? []).map((c) => <option key={c.id} value={c.id}>{c.business_name ?? c.name}</option>)}
            </select>
          </Field>
          <Field label="Month"><input type="month" name="month" required defaultValue={defaultMonth} className="input" /></Field>
          <Field label="Leads"><input name="leads" inputMode="numeric" className="input" /></Field>
          <Field label="Ad spend (CAD)"><input name="spend" inputMode="numeric" className="input" /></Field>
          <Field label="Booked jobs"><input name="booked_jobs" inputMode="numeric" className="input" /></Field>
          <Field label="Value of booked jobs (CAD)"><input name="revenue" inputMode="numeric" className="input" /></Field>
          <div className="sm:col-span-2"><Field label="Note from Radin"><textarea name="note" rows={5} className="input" placeholder="What worked, what we're changing next month, in plain words." /></Field></div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="send_now" /> Send it to the client now</label>
          <div className="sm:col-span-2"><Submit>Save report</Submit></div>
        </form>
      </Section>

      <Section title="All reports">
        {!reports?.length ? <Empty>No reports yet.</Empty> : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead><tr><th className="th">Client</th><th className="th">Month</th><th className="th">Leads</th><th className="th">Spend</th><th className="th">Cost per lead</th><th className="th">Booked</th><th className="th">Status</th></tr></thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td className="td font-medium">{(r.clients as unknown as { business_name: string | null })?.business_name}</td>
                    <td className="td">{new Date(r.month + "T12:00:00").toLocaleString("en-CA", { month: "short", year: "numeric" })}</td>
                    <td className="td">{r.leads ?? "–"}</td>
                    <td className="td">{moneyCents(r.spend_cents)}</td>
                    <td className="td">{r.leads && r.spend_cents != null ? moneyCents(r.spend_cents / r.leads) : "–"}</td>
                    <td className="td">{r.booked_jobs ?? "–"}{r.revenue_cad ? <div className="text-xs text-mute">{money(r.revenue_cad)}</div> : null}</td>
                    <td className="td">
                      {r.status === "sent" ? <Badge tone="ok">Sent {date(r.sent_at)}</Badge> : (
                        <form action={async () => { "use server"; await sendReport(r.id); }}>
                          <Submit className="btn-ghost py-1 text-xs" pendingText="Sending…">Send</Submit>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
