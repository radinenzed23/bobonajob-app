import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Empty } from "@/components/ui";
import { money, moneyCents } from "@/lib/format";

export const metadata = { title: "Reports" };

export default async function PortalReports() {
  const me = await requireMember();
  const supabase = await createClient();
  const { data: reports } = await supabase.from("reports").select("*").eq("client_id", me.clientId).eq("status", "sent").order("month", { ascending: false });
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Monthly reports</h1>
      {!reports?.length ? <Empty>Your first report arrives on day 30.</Empty> : (
        <div className="space-y-4">
          {reports.map((r) => (
            <article key={r.id} className="card p-5">
              <h2 className="text-lg font-semibold">{new Date(r.month + "T12:00:00").toLocaleString("en-CA", { month: "long", year: "numeric" })}</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div><dt className="text-xs text-mute">Leads</dt><dd className="text-xl font-semibold">{r.leads ?? "–"}</dd></div>
                <div><dt className="text-xs text-mute">Cost per lead</dt><dd className="text-xl font-semibold">{r.leads && r.spend_cents != null ? moneyCents(r.spend_cents / r.leads) : "–"}</dd></div>
                <div><dt className="text-xs text-mute">Booked jobs</dt><dd className="text-xl font-semibold">{r.booked_jobs ?? "–"}</dd></div>
                <div><dt className="text-xs text-mute">Ad spend</dt><dd className="text-xl font-semibold">{moneyCents(r.spend_cents)}</dd></div>
              </dl>
              {r.revenue_cad ? <p className="mt-2 text-sm text-mute">Booked jobs worth {money(r.revenue_cad)}</p> : null}
              {r.note ? <p className="mt-4 whitespace-pre-line border-t border-rule pt-4 text-sm">{r.note}<span className="mt-2 block text-mute">Radin</span></p> : null}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
