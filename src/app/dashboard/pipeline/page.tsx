import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth";
import { PageHeader, Field } from "@/components/ui";
import { StatusSelect } from "@/components/status-select";
import { Submit } from "@/components/submit";
import { addLead, setLeadStatus } from "../actions";
import { ago, LEAD_STAGES, PACKAGES } from "@/lib/format";

export const metadata = { title: "Sales pipeline" };

export default async function Pipeline() {
  await requireOwner();
  const supabase = await createClient();
  const { data: leads } = await supabase
    .from("leads")
    .select("id, name, business_name, trade, city, package_interest, status, source, created_at, next_step, next_step_at")
    .order("created_at", { ascending: false })
    .limit(500);

  const byStage = Object.fromEntries(LEAD_STAGES.map((s) => [s.key, (leads ?? []).filter((l) => l.status === s.key)]));

  return (
    <>
      <PageHeader title="Sales pipeline" sub="Trades owners who asked about BOBonajob. Move them along as you talk." />

      <details className="card mb-6 p-4">
        <summary className="cursor-pointer text-sm font-medium">+ Add a lead by hand (phone call, referral, event)</summary>
        <form action={addLead} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name"><input name="name" className="input" /></Field>
          <Field label="Business"><input name="business" className="input" /></Field>
          <Field label="Trade"><input name="trade" className="input" placeholder="HVAC, plumbing…" /></Field>
          <Field label="Phone"><input name="phone" className="input" /></Field>
          <Field label="Email"><input name="email" type="email" className="input" /></Field>
          <Field label="Package interest">
            <select name="package" className="input">
              <option value="">Not sure yet</option>
              {Object.entries(PACKAGES).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Source">
            <select name="source" className="input">
              <option value="manual">Phone or in person</option>
              <option value="referral">Referral</option>
              <option value="phone_agent">AI phone agent</option>
            </select>
          </Field>
          <div className="sm:col-span-2"><Field label="Notes"><input name="message" className="input" /></Field></div>
          <div className="sm:col-span-2 lg:col-span-3"><Submit>Add lead</Submit></div>
        </form>
      </details>

      <div className="grid gap-4 overflow-x-auto pb-4 md:grid-cols-5">
        {LEAD_STAGES.map((stage) => (
          <div key={stage.key} className="min-w-[220px]">
            <div className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">
              {stage.label} <span className="text-xs font-normal text-mute">{byStage[stage.key].length}</span>
            </div>
            <div className="space-y-2">
              {byStage[stage.key].map((l) => (
                <div key={l.id} className="card p-3">
                  <Link href={`/dashboard/pipeline/${l.id}`} className="block text-sm font-medium hover:underline">
                    {l.business_name ?? l.name ?? "Unnamed lead"}
                  </Link>
                  <div className="mt-0.5 text-xs text-mute">
                    {[l.trade, l.city, l.package_interest ? PACKAGES[l.package_interest]?.name : null].filter(Boolean).join(" · ") || l.source}
                  </div>
                  {l.next_step ? <div className="mt-1 text-xs text-ambink">{l.next_step}</div> : null}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <StatusSelect
                      value={l.status}
                      options={LEAD_STAGES}
                      onChange={async (v) => {
                        "use server";
                        await setLeadStatus(l.id, v);
                      }}
                    />
                    <span className="shrink-0 text-[11px] text-mute">{ago(l.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
