import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { money, moneyCents, PACKAGES } from "@/lib/format";

export const metadata = { title: "Clients" };

const statusTone = { onboarding: "amb", active: "ok", paused: "mute", cancelled: "err" } as const;

export default async function Clients() {
  await requireOwner();
  const supabase = await createClient();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const iso = monthStart.toISOString();

  const [{ data: clients }, { data: leads }, { data: metrics }, { data: drafts }] = await Promise.all([
    supabase.from("clients").select("id, business_name, name, trade, status, package, monthly_fee_cad, budget_cap_cad, approval_mode").order("created_at", { ascending: false }),
    supabase.from("client_leads").select("client_id, rating").gte("created_at", iso),
    supabase.from("metrics_daily").select("client_id, spend_cents").gte("day", iso.slice(0, 10)),
    supabase.from("drafts").select("client_id, status").in("status", ["changes_requested", "rejected"]),
  ]);

  const sum = <T,>(rows: T[] | null, id: string, f: (r: T) => number, key: (r: T) => string) =>
    (rows ?? []).filter((r) => key(r) === id).reduce((s, r) => s + f(r), 0);

  return (
    <>
      <PageHeader title="Clients" sub="Numbers are for this month so far." actions={<Link href="/dashboard/clients/new" className="btn-primary">+ New client</Link>} />
      {!clients?.length ? (
        <Empty>No clients yet. Win one from the <Link className="underline" href="/dashboard/pipeline">sales pipeline</Link>, or add one by hand.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead><tr><th className="th">Business</th><th className="th">Package</th><th className="th">Status</th><th className="th">Leads</th><th className="th">Ad spend</th><th className="th">Cost per lead</th><th className="th">Health</th></tr></thead>
            <tbody>
              {clients.map((c) => {
                const n = sum(leads, c.id, () => 1, (r) => r.client_id);
                const junk = (leads ?? []).filter((r) => r.client_id === c.id && r.rating === "junk").length;
                const spend = sum(metrics, c.id, (r) => r.spend_cents, (r) => r.client_id);
                const cpl = n ? spend / n : null;
                const unhappy = (drafts ?? []).some((d) => d.client_id === c.id);
                const health = c.status !== "active" ? null : unhappy || (n === 0 && new Date().getDate() > 10) ? "red" : junk > n / 3 ? "amber" : "green";
                return (
                  <tr key={c.id} className="hover:bg-soft">
                    <td className="td"><Link href={`/dashboard/clients/${c.id}`} className="font-medium hover:underline">{c.business_name ?? c.name}</Link><div className="text-xs text-mute">{c.trade}</div></td>
                    <td className="td">{c.package ? PACKAGES[c.package]?.name : "–"}<div className="text-xs text-mute">{money(c.monthly_fee_cad)}/mo · {c.approval_mode}</div></td>
                    <td className="td"><Badge tone={statusTone[c.status as keyof typeof statusTone] ?? "mute"}>{c.status}</Badge></td>
                    <td className="td">{n}</td>
                    <td className="td">{moneyCents(spend)}{c.budget_cap_cad ? <div className="text-xs text-mute">cap {money(c.budget_cap_cad)}</div> : null}</td>
                    <td className="td">{cpl == null ? "–" : moneyCents(cpl)}</td>
                    <td className="td">{health ? <span title={health} className={`inline-block h-2.5 w-2.5 rounded-full ${health === "green" ? "bg-ok" : health === "amber" ? "bg-amb" : "bg-err"}`} /> : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
