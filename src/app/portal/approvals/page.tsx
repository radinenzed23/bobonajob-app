import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Empty, Badge } from "@/components/ui";
import { ago, DRAFT_STATUS } from "@/lib/format";

export const metadata = { title: "Approve" };

export default async function PortalApprovals() {
  const me = await requireMember();
  const supabase = await createClient();
  const { data: drafts } = await supabase.from("drafts").select("id, title, kind, status, sent_at, decided_at").eq("client_id", me.clientId).order("sent_at", { ascending: false }).limit(100);
  const waiting = (drafts ?? []).filter((d) => d.status === "pending");
  const done = (drafts ?? []).filter((d) => d.status !== "pending");

  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Approve</h1>
      <p className="mb-6 text-sm text-mute">Nothing goes live until you say yes.</p>
      <h2 className="mb-3 text-lg font-semibold">Waiting for you</h2>
      {!waiting.length ? <Empty>You're all caught up.</Empty> : (
        <ul className="card mb-8 divide-y divide-rule">
          {waiting.map((d) => (
            <li key={d.id}><Link href={`/portal/approvals/${d.id}`} className="flex items-center gap-3 px-4 py-4 hover:bg-soft">
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{d.title}</div><div className="text-xs text-mute">{d.kind} · sent {ago(d.sent_at)}</div></div>
              <span className="btn-amber py-1.5 text-xs">Review</span>
            </Link></li>
          ))}
        </ul>
      )}
      {done.length ? (
        <>
          <h2 className="mb-3 mt-8 text-lg font-semibold">Earlier</h2>
          <ul className="card divide-y divide-rule">
            {done.map((d) => (
              <li key={d.id}><Link href={`/portal/approvals/${d.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-soft">
                <span className="truncate">{d.title}</span><Badge tone={DRAFT_STATUS[d.status]?.tone}>{DRAFT_STATUS[d.status]?.label}</Badge>
              </Link></li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}
