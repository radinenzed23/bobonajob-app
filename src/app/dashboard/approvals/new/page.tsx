import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Field } from "@/components/ui";
import { Submit } from "@/components/submit";
import { createDraft } from "../../actions";

export const metadata = { title: "New draft" };

export default async function NewDraft({ searchParams }: PageProps<"/dashboard/approvals/new">) {
  await requireOwner();
  const { client } = await searchParams;
  const supabase = await createClient();
  const { data: clients } = await supabase.from("clients").select("id, business_name, name").neq("status", "cancelled").order("business_name");

  return (
    <>
      <PageHeader title="New draft" sub="Write it the way the client will see it. They approve, ask for changes or reject." />
      <form action={createDraft} className="card grid max-w-3xl gap-4 p-5 sm:grid-cols-2">
        <Field label="Client">
          <select name="client_id" required defaultValue={typeof client === "string" ? client : ""} className="input">
            <option value="" disabled>Pick a client</option>
            {(clients ?? []).map((c) => <option key={c.id} value={c.id}>{c.business_name ?? c.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <select name="kind" className="input"><option value="ad">Ad</option><option value="post">Post</option><option value="change">Change to ads</option></select>
          </Field>
          <Field label="Where">
            <select name="platform" className="input"><option value="meta">Facebook + Instagram ads</option><option value="google">Google ads</option><option value="facebook">Facebook page</option><option value="instagram">Instagram</option></select>
          </Field>
        </div>
        <div className="sm:col-span-2"><Field label="Headline"><input name="title" required className="input" placeholder="Furnace acting up? Same-day repair in Etobicoke" /></Field></div>
        <div className="sm:col-span-2"><Field label="Text"><textarea name="body" rows={5} className="input" /></Field></div>
        <Field label="Who sees it"><input name="audience" className="input" placeholder="Homeowners 30+, 15 km around Etobicoke" /></Field>
        <Field label="Budget (CAD)"><input name="budget" inputMode="numeric" className="input" placeholder="20 a day" /></Field>
        <div className="sm:col-span-2"><Field label="Images or video"><input name="media" type="file" multiple accept="image/*,video/*" className="input" /></Field></div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="send_now" defaultChecked /> Send to the client for approval now</label>
        <div className="sm:col-span-2"><Submit pendingText="Uploading…">Save draft</Submit></div>
      </form>
    </>
  );
}
