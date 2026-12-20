import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Section, Badge } from "@/components/ui";
import { Submit } from "@/components/submit";
import { DraftPreview } from "@/components/draft-preview";
import { signedMedia } from "@/lib/media";
import { deleteDraft, markPosted, sendDraft } from "../../actions";
import { date, DRAFT_STATUS } from "@/lib/format";

export default async function DraftPage({ params }: PageProps<"/dashboard/approvals/[id]">) {
  await requireOwner();
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: d }, { data: events }] = await Promise.all([
    supabase.from("drafts").select("*, clients(id, business_name, approval_mode)").eq("id", id).maybeSingle(),
    supabase.from("draft_events").select("id, action, note, created_at, profiles:user_id(email, full_name)").eq("draft_id", id).order("created_at"),
  ]);
  if (!d) notFound();
  const client = d.clients as unknown as { id: string; business_name: string | null; approval_mode: string };
  const media = await signedMedia(supabase, d.media_paths);
  const posted = markPosted.bind(null, id);

  return (
    <>
      <PageHeader
        title={d.title}
        sub={<><Link className="underline" href={`/dashboard/clients/${client.id}`}>{client.business_name}</Link> · {client.approval_mode} mode · created {date(d.created_at, true)}</>}
        actions={<Badge tone={DRAFT_STATUS[d.status]?.tone}>{DRAFT_STATUS[d.status]?.label}</Badge>}
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,480px)_1fr]">
        <DraftPreview d={d} media={media} />
        <div>
          {d.client_note ? (
            <Section title="Client's note"><div className="card border-amb/40 p-4 text-sm">{d.client_note}</div></Section>
          ) : null}

          <Section title="Next step">
            <div className="card space-y-3 p-4">
              {d.status === "draft" || d.status === "changes_requested" ? (
                <form action={async () => { "use server"; await sendDraft(id); }}>
                  <Submit pendingText="Sending…">{d.status === "draft" ? "Send to client" : "Send again"}</Submit>
                </form>
              ) : null}
              {d.status === "approved" ? (
                <form action={posted} className="space-y-2">
                  <p className="text-sm">Approved. Post it on {d.platform ?? "the platform"}, then mark it live here.</p>
                  <input name="posted_url" className="input" placeholder="Link to the live ad or post (optional)" />
                  <Submit>Mark as live</Submit>
                </form>
              ) : null}
              {d.status === "pending" ? <p className="text-sm text-mute">Waiting for the client since {date(d.sent_at, true)}.</p> : null}
              {d.status === "posted" ? <p className="text-sm">Live{d.posted_url ? <> · <a className="underline" href={d.posted_url} target="_blank" rel="noreferrer">view</a></> : null}</p> : null}
              {d.status === "rejected" ? <p className="text-sm text-err">Rejected. Make a new draft if you want to try again.</p> : null}
              {d.status === "draft" ? (
                <form action={async () => { "use server"; await deleteDraft(id); }}>
                  <button className="text-xs text-err underline">Delete this draft</button>
                </form>
              ) : null}
            </div>
          </Section>

          <Section title="History">
            <ul className="space-y-1.5 text-sm">
              {(events ?? []).map((e) => {
                const who = e.profiles as unknown as { email: string; full_name: string | null } | null;
                return <li key={e.id}><span className="text-mute">{date(e.created_at, true)}</span> · {e.action.replaceAll("_", " ")}{who ? ` by ${who.full_name ?? who.email}` : ""}{e.note ? `: "${e.note}"` : ""}</li>;
              })}
            </ul>
          </Section>
        </div>
      </div>
    </>
  );
}
