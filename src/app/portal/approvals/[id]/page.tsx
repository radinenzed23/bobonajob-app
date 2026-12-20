import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DraftPreview } from "@/components/draft-preview";
import { Badge } from "@/components/ui";
import { Submit } from "@/components/submit";
import { signedMedia } from "@/lib/media";
import { decideDraft } from "../../actions";
import { DRAFT_STATUS } from "@/lib/format";

export default async function PortalDraft({ params }: PageProps<"/portal/approvals/[id]">) {
  await requireMember();
  const { id } = await params;
  const supabase = await createClient();
  const { data: d } = await supabase.from("drafts").select("*").eq("id", id).maybeSingle();
  if (!d) notFound();
  const media = await signedMedia(supabase, d.media_paths);
  const approve = decideDraft.bind(null, id, "approved");
  const change = decideDraft.bind(null, id, "changes_requested");
  const reject = decideDraft.bind(null, id, "rejected");

  return (
    <div className="mx-auto max-w-lg">
      <DraftPreview
        d={d}
        media={media}
        footer={
          d.status === "pending" ? (
            <div className="space-y-3 border-t border-rule pt-4">
              <form action={approve}><Submit className="btn-primary w-full py-3 text-base" pendingText="Approving…">Approve</Submit></form>
              <details>
                <summary className="btn-ghost w-full cursor-pointer list-none">Ask for a change</summary>
                <form action={change} className="mt-3 space-y-2">
                  <textarea name="note" required rows={3} className="input" placeholder="What should we change?" />
                  <Submit className="btn-ghost w-full">Send to Radin</Submit>
                </form>
              </details>
              <details>
                <summary className="cursor-pointer text-center text-sm text-mute underline">Don't run this at all</summary>
                <form action={reject} className="mt-3 space-y-2">
                  <textarea name="note" required rows={2} className="input" placeholder="Why not? (helps us get the next one right)" />
                  <Submit className="btn-danger w-full">Reject</Submit>
                </form>
              </details>
            </div>
          ) : (
            <div className="border-t border-rule pt-4"><Badge tone={DRAFT_STATUS[d.status]?.tone}>{DRAFT_STATUS[d.status]?.label}</Badge>{d.client_note ? <p className="mt-2 text-sm text-mute">Your note: {d.client_note}</p> : null}</div>
          )
        }
      />
    </div>
  );
}
