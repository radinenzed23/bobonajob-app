import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { ago, DRAFT_STATUS } from "@/lib/format";

export const metadata = { title: "Approvals" };

const GROUPS = [
  { title: "Needs you", statuses: ["changes_requested", "rejected", "approved", "draft"] },
  { title: "Waiting for the client", statuses: ["pending"] },
  { title: "Live", statuses: ["posted"] },
];

export default async function Approvals() {
  await requireOwner();
  const supabase = await createClient();
  const { data: drafts } = await supabase
    .from("drafts")
    .select("id, title, kind, status, created_at, sent_at, decided_at, clients(business_name)")
    .order("updated_at", { ascending: false })
    .limit(200);

  return (
    <>
      <PageHeader title="Approvals" sub="Ads and posts go to the client for a yes before anything goes live." actions={<Link href="/dashboard/approvals/new" className="btn-primary">+ New draft</Link>} />
      {GROUPS.map((g) => {
        const rows = (drafts ?? []).filter((d) => g.statuses.includes(d.status));
        return (
          <section key={g.title} className="mb-8">
            <h2 className="mb-3 text-lg font-semibold">{g.title} <span className="text-sm font-normal text-mute">{rows.length}</span></h2>
            {!rows.length ? <Empty>Nothing here.</Empty> : (
              <ul className="card divide-y divide-rule">
                {rows.map((d) => (
                  <li key={d.id}>
                    <Link href={`/dashboard/approvals/${d.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-soft">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{d.title}</div>
                        <div className="text-xs text-mute">{(d.clients as unknown as { business_name: string | null })?.business_name} · {d.kind} · {ago(d.decided_at ?? d.sent_at ?? d.created_at)}</div>
                      </div>
                      <Badge tone={DRAFT_STATUS[d.status]?.tone}>{DRAFT_STATUS[d.status]?.label}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
