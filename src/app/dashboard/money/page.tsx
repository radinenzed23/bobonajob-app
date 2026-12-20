import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Section, Stat, Badge, Empty } from "@/components/ui";
import { date, money, moneyCents, PACKAGES } from "@/lib/format";

export const metadata = { title: "Money" };

export default async function Money() {
  await requireOwner();
  const supabase = await createClient();
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);

  const [{ data: subs }, { data: payments }] = await Promise.all([
    supabase.from("subscriptions").select("*, clients(id, business_name)").order("created_at", { ascending: false }),
    supabase.from("payments").select("*, clients(id, business_name)").order("created_at", { ascending: false }).limit(100),
  ]);

  const live = (subs ?? []).filter((s) => ["active", "trialing", "past_due"].includes(s.status));
  const mrr = live.reduce((s, x) => s + (x.amount_cad ?? 0), 0);
  const paidThisMonth = (payments ?? []).filter((p) => p.status === "paid" && new Date(p.created_at) >= start).reduce((s, p) => s + p.amount_cents, 0);
  const failed = (payments ?? []).filter((p) => p.status === "failed");
  const cancelling = live.filter((s) => s.cancel_at_period_end);

  return (
    <>
      <PageHeader title="Money" sub="From Stripe, updated by the webhook every time something changes." />
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Monthly recurring revenue" value={money(mrr)} hint={`${live.length} live subscriptions`} />
        <Stat label="Collected this month" value={moneyCents(paidThisMonth)} />
        <Stat label="Failed payments" value={failed.length} />
        <Stat label="Cancelling at period end" value={cancelling.length} />
      </div>

      <Section title="Subscriptions">
        {!subs?.length ? <Empty>No subscriptions yet. They appear here when a client pays through Stripe Checkout.</Empty> : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead><tr><th className="th">Client</th><th className="th">Package</th><th className="th">Amount</th><th className="th">Status</th><th className="th">Renews</th></tr></thead>
              <tbody>{subs.map((s) => {
                const c = s.clients as unknown as { id: string; business_name: string | null };
                return (
                  <tr key={s.id}>
                    <td className="td"><Link className="font-medium hover:underline" href={`/dashboard/clients/${c?.id}`}>{c?.business_name}</Link></td>
                    <td className="td">{PACKAGES[s.package]?.name}</td>
                    <td className="td">{money(s.amount_cad)}/mo</td>
                    <td className="td"><Badge tone={s.status === "active" ? "ok" : s.status === "past_due" ? "err" : "mute"}>{s.status}</Badge>{s.cancel_at_period_end ? <span className="ml-1 text-xs text-err">cancelling</span> : null}</td>
                    <td className="td text-xs">{date(s.current_period_end)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Payments">
        {!payments?.length ? <Empty>No payments yet.</Empty> : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead><tr><th className="th">Date</th><th className="th">Client</th><th className="th">What</th><th className="th">Amount</th></tr></thead>
              <tbody>{payments.map((p) => (
                <tr key={p.id}>
                  <td className="td text-xs">{date(p.created_at)}</td>
                  <td className="td">{(p.clients as unknown as { business_name: string | null })?.business_name ?? "–"}</td>
                  <td className="td text-xs text-mute">{p.description}</td>
                  <td className={`td ${p.status === "failed" ? "text-err" : ""}`}>{moneyCents(p.amount_cents)} {p.status === "failed" ? "failed" : ""}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
