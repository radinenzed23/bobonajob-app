import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Submit } from "@/components/submit";
import { createClientRecord } from "../../actions";
import { ClientFields } from "../client-fields";

export const metadata = { title: "New client" };

export default async function NewClient({ searchParams }: PageProps<"/dashboard/clients/new">) {
  await requireOwner();
  const { lead: leadId } = await searchParams;
  const supabase = await createClient();
  const { data: lead } = typeof leadId === "string"
    ? await supabase.from("leads").select("id, name, email, phone, business_name, trade, city, package_interest").eq("id", leadId).maybeSingle()
    : { data: null };

  return (
    <>
      <PageHeader title="New client" sub="Usually Stripe creates clients for you when they pay. Use this for pilots or clients who pay another way." />
      <form action={createClientRecord} className="card grid max-w-3xl gap-3 p-5 sm:grid-cols-2">
        {lead ? <input type="hidden" name="lead_id" value={lead.id} /> : null}
        <ClientFields c={lead ? { ...lead, area: lead.city, package: lead.package_interest } : {}} />
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="invite" defaultChecked /> Email them an invite to the Bob app now
        </label>
        <div className="sm:col-span-2"><Submit>Create client</Submit></div>
      </form>
    </>
  );
}
