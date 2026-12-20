import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckSquare, CreditCard, UserPlus, Moon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Stat, Empty } from "@/components/ui";
import { ago, date, money, moneyCents, PACKAGES } from "@/lib/format";

export const metadata = { title: "Today" };

type Item = { key: string; icon: typeof UserPlus; tone: string; title: string; sub: string; href: string; when?: string | null };

export default async function Today() {
  const me = await requireOwner();
  const supabase = await createClient();
  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const weekAgo = new Date(now.getTime() - 7 * 86400e3).toISOString();
  const monthAgo = new Date(now.getTime() - 30 * 86400e3).toISOString();

  const [newLeads, dueLeads, answeredDrafts, pendingDrafts, failed, clients, recentActivity, subs, weekLeads] = await Promise.all([
    supabase.from("leads").select("id, name, business_name, trade, created_at, package_interest").eq("status", "new").order("created_at", { ascending: false }).limit(20),
    supabase.from("leads").select("id, name, business_name, next_step, next_step_at").not("status", "in", "(won,lost)").lte("next_step_at", endOfToday.toISOString()).order("next_step_at").limit(20),
    supabase.from("drafts").select("id, title, status, decided_at, client_note, clients(business_name)").in("status", ["changes_requested", "rejected", "approved"]).order("decided_at", { ascending: false }).limit(20),
    supabase.from("drafts").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("payments").select("id, amount_cents, created_at, description, clients(id, business_name)").eq("status", "failed").gte("created_at", monthAgo).order("created_at", { ascending: false }),
    supabase.from("clients").select("id, business_name, status, package, monthly_fee_cad").in("status", ["onboarding", "active"]),
    supabase.from("activity_log").select("client_id, created_at").gte("created_at", weekAgo),
    supabase.from("subscriptions").select("amount_cad, status").in("status", ["active", "trialing", "past_due"]),
    supabase.from("leads").select("id", { count: "exact", head: true }).gte("created_at", weekAgo),
  ]);

  const activeIds = new Set((recentActivity.data ?? []).map((a) => a.client_id));
  const quiet = (clients.data ?? []).filter((c) => c.status === "active" && !activeIds.has(c.id));
  const mrrFromSubs = (subs.data ?? []).reduce((s, x) => s + (x.amount_cad ?? 0), 0);
  const mrr = mrrFromSubs || (clients.data ?? []).reduce((s, c) => s + (c.monthly_fee_cad ?? (c.package ? PACKAGES[c.package]?.fee ?? 0 : 0)), 0);

  const items: Item[] = [
    ...(failed.data ?? []).map((p) => {
      const c = p.clients as unknown as { id: string; business_name: string | null } | null;
      return { key: `pay-${p.id}`, icon: CreditCard, tone: "text-err", title: `Payment failed: ${c?.business_name ?? "Unknown client"}`, sub: `${moneyCents(p.amount_cents)} · ${p.description ?? "invoice"}`, href: c ? `/dashboard/clients/${c.id}` : "/dashboard/money", when: p.created_at };
    }),
    ...(answeredDrafts.data ?? []).filter((d) => d.status !== "approved").map((d) => ({
      key: `draft-${d.id}`, icon: AlertTriangle, tone: "text-err",
      title: `${(d.clients as unknown as { business_name: string | null })?.business_name ?? "Client"} ${d.status === "rejected" ? "rejected" : "wants changes to"} "${d.title}"`,
      sub: d.client_note ?? "No note left", href: `/dashboard/approvals/${d.id}`, when: d.decided_at,
    })),
    ...(answeredDrafts.data ?? []).filter((d) => d.status === "approved").map((d) => ({
      key: `ok-${d.id}`, icon: CheckSquare, tone: "text-ok",
      title: `Approved, ready to post: "${d.title}"`,
      sub: (d.clients as unknown as { business_name: string | null })?.business_name ?? "", href: `/dashboard/approvals/${d.id}`, when: d.decided_at,
    })),
    ...(dueLeads.data ?? []).map((l) => ({
      key: `due-${l.id}`, icon: CalendarClock, tone: "text-ambink",
      title: `${l.next_step ?? "Follow up"}: ${l.business_name ?? l.name ?? "lead"}`,
      sub: `Due ${date(l.next_step_at, true)}`, href: `/dashboard/pipeline/${l.id}`, when: l.next_step_at,
    })),
    ...(newLeads.data ?? []).map((l) => ({
      key: `lead-${l.id}`, icon: UserPlus, tone: "text-ind",
      title: `New lead: ${l.business_name ?? l.name ?? "Unnamed"}`,
      sub: [l.trade, l.package_interest ? PACKAGES[l.package_interest]?.name : null].filter(Boolean).join(" · ") || "From the website",
      href: `/dashboard/pipeline/${l.id}`, when: l.created_at,
    })),
    ...quiet.map((c) => ({
      key: `quiet-${c.id}`, icon: Moon, tone: "text-mute",
      title: `Nothing happened for ${c.business_name ?? "a client"} in 7 days`,
      sub: "Send a draft, a note or a quick check-in", href: `/dashboard/clients/${c.id}`,
    })),
  ];

  const hello = now.toLocaleString("en-CA", { timeZone: "America/Toronto", hour: "numeric", hour12: false });
  const h = Number(hello);
  const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader title={`${greet}${me.name ? `, ${me.name.split(" ")[0]}` : ""}`} sub={`${items.length} thing${items.length === 1 ? "" : "s"} need you today`} />

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Monthly recurring revenue" value={money(mrr)} hint={mrrFromSubs ? "From Stripe" : "From client fees"} />
        <Stat label="Active clients" value={(clients.data ?? []).length} hint={`${(clients.data ?? []).filter((c) => c.status === "onboarding").length} onboarding`} />
        <Stat label="New sales leads, 7 days" value={weekLeads.count ?? 0} />
        <Stat label="Waiting on clients" value={pendingDrafts.count ?? 0} hint="Drafts sent, not answered" />
      </div>

      {items.length === 0 ? (
        <Empty>All clear. Nothing needs you right now.</Empty>
      ) : (
        <ul className="card divide-y divide-rule">
          {items.map(({ key, icon: Icon, tone, title, sub, href, when }) => (
            <li key={key}>
              <Link href={href} className="flex items-start gap-3 px-4 py-3 hover:bg-soft">
                <Icon size={18} className={`mt-0.5 shrink-0 ${tone}`} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{title}</div>
                  <div className="truncate text-xs text-mute">{sub}</div>
                </div>
                {when ? <span className="shrink-0 text-xs text-mute">{ago(when)}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
