import Link from "next/link";
import { ChevronRight, Phone } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Stat, Empty, Badge } from "@/components/ui";
import { ago, money, moneyCents } from "@/lib/format";

export const metadata = { title: "Home" };

export default async function PortalHome() {
  const me = await requireMember();
  const supabase = await createClient();
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);

  const [{ data: c }, { data: leads }, { data: metrics }, { data: pending }] = await Promise.all([
    supabase.from("clients").select("business_name, budget_cap_cad, approval_mode").eq("id", me.clientId).single(),
    supabase.from("client_leads").select("id, name, phone, status, source, created_at").eq("client_id", me.clientId).gte("created_at", start.toISOString()).order("created_at", { ascending: false }),
    supabase.from("metrics_daily").select("spend_cents").eq("client_id", me.clientId).gte("day", start.toISOString().slice(0, 10)),
    supabase.from("drafts").select("id, title, kind, sent_at").eq("client_id", me.clientId).eq("status", "pending").order("sent_at"),
  ]);
  const spend = (metrics ?? []).reduce((s, m) => s + m.spend_cents, 0);
  const n = leads?.length ?? 0;
  const capPct = c?.budget_cap_cad ? Math.min(100, Math.round((spend / 100 / c.budget_cap_cad) * 100)) : null;
  const month = new Date().toLocaleString("en-CA", { month: "long" });

  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Hi{me.name ? ` ${me.name.split(" ")[0]}` : ""}, here's {month} so far</h1>
      <p className="mb-6 text-sm text-mute">{c?.business_name} · {c?.approval_mode === "auto" ? "Auto mode" : "Manual mode: nothing changes without your OK"}</p>

      {pending?.length ? (
        <Link href="/portal/approvals" className="mb-6 flex items-center gap-3 rounded-xl bg-amb p-4 text-[#070d1f]">
          <div className="flex-1"><div className="font-semibold">{pending.length} thing{pending.length > 1 ? "s" : ""} waiting for your OK</div><div className="text-sm opacity-80">{pending[0].title}</div></div>
          <ChevronRight />
        </Link>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3">
        <Stat label="New leads" value={n} />
        <Stat label="Cost per lead" value={n ? moneyCents(spend / n) : "–"} />
        <div className="card col-span-2 p-4">
          <div className="flex justify-between text-xs font-medium text-mute"><span>Ad spend</span><span>{c?.budget_cap_cad ? `cap ${money(c.budget_cap_cad)}` : "no cap set"}</span></div>
          <div className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold">{moneyCents(spend)}</div>
          {capPct != null ? <div className="mt-2 h-2 overflow-hidden rounded-full bg-soft"><div className={`h-full ${capPct > 90 ? "bg-err" : "bg-ind"}`} style={{ width: `${capPct}%` }} /></div> : null}
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">Newest leads</h2><Link href="/portal/leads" className="text-sm text-ind">See all</Link></div>
      {!n ? <Empty>No leads yet this month. Bob is on it.</Empty> : (
        <ul className="card divide-y divide-rule">
          {leads!.slice(0, 5).map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{l.name ?? "New lead"}</div><div className="text-xs text-mute">{l.source.replace("_", " ")} · {ago(l.created_at)}</div></div>
              {l.status === "new" ? <Badge tone="amb">new</Badge> : null}
              {l.phone ? <a href={`tel:${l.phone}`} className="btn-primary px-3" aria-label={`Call ${l.name ?? "lead"}`}><Phone size={16} /></a> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
