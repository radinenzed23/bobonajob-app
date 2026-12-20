import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Field, Section } from "@/components/ui";
import { Submit } from "@/components/submit";
import { SignOutButton } from "@/components/sign-out";
import { openBillingPortal, updateSettings } from "../actions";
import { money, PACKAGES } from "@/lib/format";

export const metadata = { title: "Account" };

export default async function Account() {
  const me = await requireMember();
  const isOwner = me.memberships.find((m) => m.client_id === me.clientId)?.role === "client_owner";
  const supabase = await createClient();
  const { data: c } = await supabase.from("clients").select("business_name, package, monthly_fee_cad, approval_mode, budget_cap_cad").eq("id", me.clientId).single();

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Account</h1>

      <Section title="How Bob works for you">
        <form action={updateSettings} className="card space-y-4 p-4">
          <fieldset disabled={!isOwner} className="space-y-3">
            <label className="flex gap-3 rounded-lg border border-rule p-3">
              <input type="radio" name="approval_mode" value="manual" defaultChecked={c?.approval_mode !== "auto"} />
              <span><span className="font-medium">Manual</span><span className="block text-sm text-mute">You approve every change with one tap.</span></span>
            </label>
            <label className="flex gap-3 rounded-lg border border-rule p-3">
              <input type="radio" name="approval_mode" value="auto" defaultChecked={c?.approval_mode === "auto"} />
              <span><span className="font-medium">Auto</span><span className="block text-sm text-mute">Bob makes small fixes on his own, always inside your budget cap, and tells you after. New ads still need your OK.</span></span>
            </label>
            <Field label="Monthly ad budget cap (CAD)"><input name="budget_cap" inputMode="numeric" defaultValue={c?.budget_cap_cad ?? ""} className="input" /></Field>
          </fieldset>
          {isOwner ? <Submit>Save</Submit> : <p className="text-xs text-mute">Only the business owner can change these.</p>}
        </form>
      </Section>

      <Section title="Plan and billing">
        <div className="card space-y-3 p-4 text-sm">
          <p>{c?.package ? PACKAGES[c.package]?.name : "No package yet"}{c?.monthly_fee_cad ? ` · ${money(c.monthly_fee_cad)} a month` : ""}. Month to month, cancel anytime.</p>
          {isOwner ? <form action={openBillingPortal}><Submit className="btn-ghost" pendingText="Opening…">Invoices, card and cancel</Submit></form> : null}
        </div>
      </Section>

      <Section title="Put Bob on your home screen">
        <div className="card p-4 text-sm text-mute">
          <p><span className="font-medium text-ink">iPhone:</span> open this page in Safari, tap Share, then "Add to Home Screen".</p>
          <p className="mt-2"><span className="font-medium text-ink">Android:</span> open it in Chrome, tap the ⋮ menu, then "Install app".</p>
        </div>
      </Section>

      <div className="flex items-center justify-between text-sm text-mute">
        <span>Signed in as {me.email}</span>
        <SignOutButton compact />
      </div>
    </>
  );
}
