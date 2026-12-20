"use server";
// What a client can do in their app. Every action re-checks who is asking.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { stripe } from "@/lib/stripe";
import { env, serverEnv } from "@/lib/env";
import { CLIENT_LEAD_STATUSES } from "@/lib/format";

export async function decideDraft(draftId: string, decision: "approved" | "changes_requested" | "rejected", fd?: FormData) {
  const me = await requireMember();
  const supabase = await createClient();
  // Reading through the client's own login proves they may see this draft.
  const { data: d } = await supabase.from("drafts").select("id, title, client_id, status").eq("id", draftId).maybeSingle();
  if (!d || !me.memberships.some((m) => m.client_id === d.client_id)) throw new Error("Not found");
  if (d.status !== "pending") throw new Error("This draft was already answered");

  const note = (fd?.get("note") as string | null)?.trim() || null;
  if (decision !== "approved" && !note) throw new Error("Tell us what to change");

  const admin = createAdminClient();
  await admin.from("drafts").update({ status: decision, client_note: note, decided_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", draftId);
  await admin.from("draft_events").insert({ draft_id: draftId, user_id: me.id, action: decision, note });
  await admin.from("activity_log").insert({ client_id: d.client_id, user_id: me.id, action: `draft_${decision}`, detail: { draftId } });

  const owner = serverEnv().ownerEmail;
  if (owner) {
    const verb = decision === "approved" ? "approved" : decision === "rejected" ? "rejected" : "asked for changes to";
    await sendEmail({ to: owner, subject: `${me.memberships.find((m) => m.client_id === d.client_id)?.business_name ?? "A client"} ${verb} "${d.title}"`, text: note ? `Their note: ${note}` : "No note.", cta: { label: "Open the draft", path: `/dashboard/approvals/${draftId}` } });
  }
  revalidatePath("/portal", "layout");
  redirect("/portal/approvals");
}

export async function updateLead(leadId: string, fd: FormData) {
  await requireMember();
  const supabase = await createClient();
  const status = fd.get("status");
  const rating = fd.get("rating");
  const value = fd.get("job_value");
  const patch: Record<string, unknown> = {};
  if (typeof status === "string" && (CLIENT_LEAD_STATUSES as readonly string[]).includes(status)) patch.status = status;
  if (rating === "good" || rating === "junk") patch.rating = rating;
  if (typeof value === "string" && value.trim()) patch.job_value_cad = Math.round(Number(value.replace(/[$,\s]/g, ""))) || null;
  // Database rules make sure this only touches the client's own leads.
  const { error } = await supabase.from("client_leads").update(patch).eq("id", leadId);
  if (error) throw new Error(error.message);
  // The first time a lead moves past "new", remember when (the speed-to-lead timer).
  if (patch.status && patch.status !== "new")
    await supabase.from("client_leads").update({ first_contact_at: new Date().toISOString() }).eq("id", leadId).is("first_contact_at", null);
  revalidatePath("/portal", "layout");
}

export async function updateSettings(fd: FormData) {
  const me = await requireMember();
  const m = me.memberships.find((x) => x.client_id === me.clientId);
  if (m?.role !== "client_owner") throw new Error("Only the business owner can change this");
  const mode = fd.get("approval_mode") === "auto" ? "auto" : "manual";
  const capRaw = String(fd.get("budget_cap") ?? "").replace(/[$,\s]/g, "");
  const cap = capRaw ? Math.max(0, Math.round(Number(capRaw))) : null;
  const admin = createAdminClient();
  await admin.from("clients").update({ approval_mode: mode, budget_cap_cad: Number.isFinite(cap) ? cap : null }).eq("id", me.clientId);
  await admin.from("activity_log").insert({ client_id: me.clientId, user_id: me.id, action: "settings_changed", detail: { approval_mode: mode, budget_cap_cad: cap } });
  revalidatePath("/portal", "layout");
}

export async function openBillingPortal() {
  const me = await requireMember();
  const m = me.memberships.find((x) => x.client_id === me.clientId);
  if (m?.role !== "client_owner") throw new Error("Only the business owner can open billing");
  const admin = createAdminClient();
  const { data: c } = await admin.from("clients").select("stripe_customer_id").eq("id", me.clientId).single();
  if (!c?.stripe_customer_id) throw new Error("Billing isn't set up yet. Call Radin at 437-602-0069.");
  const session = await stripe().billingPortal.sessions.create({ customer: c.stripe_customer_id, return_url: `${env.siteUrl}/portal/account` });
  redirect(session.url);
}
