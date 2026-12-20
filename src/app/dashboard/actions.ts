"use server";
// Everything Radin can change from the dashboard. Each action checks that the
// caller is an owner, then writes with their own login, so database rules apply too.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { createCheckoutSession } from "@/lib/stripe";
import { inviteToClient } from "@/lib/invite";
import { PACKAGES } from "@/lib/format";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};
const int = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (v == null) return null;
  const n = Math.round(Number(v.replace(/[$,\s]/g, "")));
  return Number.isFinite(n) ? n : null;
};

async function log(clientId: string | null, action: string, detail?: Record<string, unknown>) {
  const supabase = await createClient();
  const me = await requireOwner();
  await supabase.from("activity_log").insert({ client_id: clientId, user_id: me.id, action, detail: detail ?? null });
}

// ---------------------------------------------------------------- Sales leads

const LEAD_STATUSES = ["new", "contacted", "call_booked", "won", "lost"];

export async function setLeadStatus(leadId: string, status: string) {
  await requireOwner();
  if (!LEAD_STATUSES.includes(status)) throw new Error("Unknown status");
  const supabase = await createClient();
  const { error } = await supabase.from("leads").update({ status }).eq("id", leadId);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard", "layout");
}

export async function addLead(fd: FormData) {
  await requireOwner();
  const supabase = await createClient();
  const pkg = str(fd, "package");
  const { error } = await supabase.from("leads").insert({
    name: str(fd, "name"),
    email: str(fd, "email"),
    phone: str(fd, "phone"),
    business_name: str(fd, "business"),
    trade: str(fd, "trade"),
    package_interest: pkg && PACKAGES[pkg] ? pkg : null,
    message: str(fd, "message"),
    source: str(fd, "source") ?? "manual",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard", "layout");
}

export async function saveLead(leadId: string, fd: FormData) {
  await requireOwner();
  const supabase = await createClient();
  const nextAt = str(fd, "next_step_at");
  const { error } = await supabase
    .from("leads")
    .update({
      notes: str(fd, "notes"),
      next_step: str(fd, "next_step"),
      next_step_at: nextAt ? new Date(nextAt).toISOString() : null,
      status: str(fd, "status") ?? undefined,
    })
    .eq("id", leadId);
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/pipeline/${leadId}`);
}

export async function addCallNote(fd: FormData) {
  await requireOwner();
  const supabase = await createClient();
  const { error } = await supabase.from("call_notes").insert({
    lead_id: str(fd, "lead_id"),
    client_id: str(fd, "client_id"),
    source: "manual",
    title: str(fd, "title") ?? "Call",
    summary: str(fd, "summary"),
    action_items: str(fd, "action_items"),
    meeting_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard", "layout");
}

// "Win a client": make a Stripe checkout link for this lead and email it.
export async function sendCheckoutLink(leadId: string, fd: FormData) {
  await requireOwner();
  const pkg = str(fd, "package");
  if (!pkg || !PACKAGES[pkg]) throw new Error("Pick a package");
  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads").select("id, name, email").eq("id", leadId).single();
  if (!lead?.email) throw new Error("This lead has no email");

  const session = await createCheckoutSession({ pkg, email: lead.email, leadId: lead.id });
  await sendEmail({
    to: lead.email,
    subject: `Your BOBonajob ${PACKAGES[pkg].name} sign-up link`,
    text: `Hi ${lead.name ?? "there"},\n\nGreat talking with you. Here's your secure sign-up link for ${PACKAGES[pkg].name} ($${PACKAGES[pkg].fee} CAD a month, cancel anytime). Once it's done you'll get a login to your Bob app and we'll book the kickoff call.\n\nRadin`,
    cta: { label: "Start with Bob", path: session.url! },
  }).catch(() => null);
  await supabase.from("leads").update({ next_step: `Checkout link sent (${PACKAGES[pkg].name})`, next_step_at: new Date().toISOString() }).eq("id", leadId);
  revalidatePath(`/dashboard/pipeline/${leadId}`);
  return { url: session.url };
}

// ---------------------------------------------------------------- Clients

export async function createClientRecord(fd: FormData) {
  await requireOwner();
  const supabase = await createClient();
  const pkg = str(fd, "package");
  const email = str(fd, "email");
  if (!email) throw new Error("Email is required");
  const { data, error } = await supabase
    .from("clients")
    .insert({
      lead_id: str(fd, "lead_id"),
      name: str(fd, "name"),
      email,
      phone: str(fd, "phone"),
      business_name: str(fd, "business"),
      trade: str(fd, "trade"),
      area: str(fd, "area"),
      package: pkg && PACKAGES[pkg] ? pkg : null,
      monthly_fee_cad: int(fd, "monthly_fee") ?? (pkg && PACKAGES[pkg] ? PACKAGES[pkg].fee : null),
      budget_cap_cad: int(fd, "budget_cap"),
      status: "onboarding",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (str(fd, "lead_id")) await supabase.from("leads").update({ status: "won" }).eq("id", str(fd, "lead_id")!);
  await log(data.id, "client_created");
  if (fd.get("invite") === "on") await inviteToClient(data.id, email, "client_owner", str(fd, "name"));
  redirect(`/dashboard/clients/${data.id}`);
}

export async function updateClient(clientId: string, fd: FormData) {
  await requireOwner();
  const supabase = await createClient();
  const pkg = str(fd, "package");
  const mode = str(fd, "approval_mode");
  const status = str(fd, "status");
  const { error } = await supabase
    .from("clients")
    .update({
      name: str(fd, "name"),
      email: str(fd, "email") ?? undefined,
      phone: str(fd, "phone"),
      business_name: str(fd, "business"),
      trade: str(fd, "trade"),
      area: str(fd, "area"),
      package: pkg && PACKAGES[pkg] ? pkg : null,
      monthly_fee_cad: int(fd, "monthly_fee"),
      budget_cap_cad: int(fd, "budget_cap"),
      approval_mode: mode === "auto" ? "auto" : "manual",
      status: status && ["onboarding", "active", "paused", "cancelled"].includes(status) ? status : undefined,
      notes: str(fd, "notes"),
    })
    .eq("id", clientId);
  if (error) throw new Error(error.message);
  await log(clientId, "client_updated");
  revalidatePath(`/dashboard/clients/${clientId}`);
}

export async function inviteContact(clientId: string, fd: FormData) {
  await requireOwner();
  const email = str(fd, "email");
  const role = str(fd, "role") === "client_staff" ? "client_staff" : "client_owner";
  if (!email) throw new Error("Email is required");
  await inviteToClient(clientId, email, role, str(fd, "name"));
  await log(clientId, "contact_invited", { email, role });
  revalidatePath(`/dashboard/clients/${clientId}`);
}

export async function removeMember(clientId: string, membershipId: string) {
  await requireOwner();
  const supabase = await createClient();
  await supabase.from("memberships").delete().eq("id", membershipId).eq("client_id", clientId);
  await log(clientId, "member_removed", { membershipId });
  revalidatePath(`/dashboard/clients/${clientId}`);
}

export async function addClientLead(clientId: string, fd: FormData) {
  await requireOwner();
  const supabase = await createClient();
  const { error } = await supabase.from("client_leads").insert({
    client_id: clientId,
    name: str(fd, "name"),
    phone: str(fd, "phone"),
    email: str(fd, "email"),
    source: str(fd, "source") ?? "manual",
    campaign: str(fd, "campaign"),
    message: str(fd, "message"),
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/clients/${clientId}`);
}

// ---------------------------------------------------------------- Drafts and approvals

export async function createDraft(fd: FormData) {
  const me = await requireOwner();
  const supabase = await createClient();
  const clientId = str(fd, "client_id");
  if (!clientId) throw new Error("Pick a client");

  const paths: string[] = [];
  for (const f of fd.getAll("media")) {
    if (!(f instanceof File) || f.size === 0) continue;
    const safe = f.name.replace(/[^\w.\-]+/g, "_").slice(-80);
    const path = `${clientId}/${crypto.randomUUID()}-${safe}`;
    const { error } = await supabase.storage.from("drafts").upload(path, f, { contentType: f.type || undefined });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    paths.push(path);
  }

  const { data, error } = await supabase
    .from("drafts")
    .insert({
      client_id: clientId,
      created_by: me.id,
      kind: str(fd, "kind") ?? "ad",
      platform: str(fd, "platform"),
      title: str(fd, "title") ?? "Untitled draft",
      body: str(fd, "body"),
      audience: str(fd, "audience"),
      budget_cad: int(fd, "budget"),
      media_paths: paths,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await supabase.from("draft_events").insert({ draft_id: data.id, user_id: me.id, action: "created" });
  if (fd.get("send_now") === "on") await sendDraft(data.id);
  redirect(`/dashboard/approvals/${data.id}`);
}

export async function sendDraft(draftId: string) {
  const me = await requireOwner();
  const supabase = await createClient();
  const { data: d, error } = await supabase
    .from("drafts")
    .update({ status: "pending", sent_at: new Date().toISOString() })
    .eq("id", draftId)
    .select("id, title, client_id")
    .single();
  if (error) throw new Error(error.message);
  await supabase.from("draft_events").insert({ draft_id: draftId, user_id: me.id, action: "sent" });
  await log(d.client_id, "draft_sent", { draftId, title: d.title });

  const admin = createAdminClient();
  const { data: members } = await admin.from("memberships").select("profiles!inner(email)").eq("client_id", d.client_id);
  const emails = (members ?? []).map((m) => (m.profiles as unknown as { email: string }).email);
  await sendEmail({
    to: emails,
    subject: `Bob needs your OK: ${d.title}`,
    text: `There's a new draft waiting for you: "${d.title}".\n\nTake a look and tap Approve, or tell us what to change. Nothing goes live until you say so.`,
    cta: { label: "Review it", path: `/portal/approvals/${d.id}` },
  });
  revalidatePath("/dashboard", "layout");
}

export async function markPosted(draftId: string, fd: FormData) {
  const me = await requireOwner();
  const supabase = await createClient();
  const { data: d, error } = await supabase
    .from("drafts")
    .update({ status: "posted", posted_url: str(fd, "posted_url") })
    .eq("id", draftId)
    .select("client_id")
    .single();
  if (error) throw new Error(error.message);
  await supabase.from("draft_events").insert({ draft_id: draftId, user_id: me.id, action: "posted" });
  await log(d.client_id, "draft_posted", { draftId });
  revalidatePath("/dashboard", "layout");
}

export async function deleteDraft(draftId: string) {
  await requireOwner();
  const supabase = await createClient();
  const { data: d } = await supabase.from("drafts").select("media_paths, status").eq("id", draftId).single();
  if (d && d.status !== "draft") throw new Error("Only unsent drafts can be deleted");
  if (d?.media_paths?.length) await supabase.storage.from("drafts").remove(d.media_paths);
  await supabase.from("drafts").delete().eq("id", draftId);
  redirect("/dashboard/approvals");
}

// ---------------------------------------------------------------- Reports

export async function saveReport(fd: FormData) {
  await requireOwner();
  const supabase = await createClient();
  const clientId = str(fd, "client_id");
  const month = str(fd, "month"); // yyyy-mm
  if (!clientId || !month) throw new Error("Pick a client and a month");
  const spend = int(fd, "spend");
  const { data, error } = await supabase
    .from("reports")
    .upsert(
      {
        client_id: clientId,
        month: `${month}-01`,
        leads: int(fd, "leads"),
        spend_cents: spend == null ? null : spend * 100,
        booked_jobs: int(fd, "booked_jobs"),
        revenue_cad: int(fd, "revenue"),
        note: str(fd, "note"),
      },
      { onConflict: "client_id,month" },
    )
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (fd.get("send_now") === "on") await sendReport(data.id);
  redirect(`/dashboard/reports?saved=${data.id}`);
}

export async function sendReport(reportId: string) {
  await requireOwner();
  const supabase = await createClient();
  const { data: r, error } = await supabase
    .from("reports")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("id", reportId)
    .select("id, client_id, month")
    .single();
  if (error) throw new Error(error.message);
  await log(r.client_id, "report_sent", { month: r.month });

  const admin = createAdminClient();
  const { data: members } = await admin.from("memberships").select("profiles!inner(email)").eq("client_id", r.client_id);
  const monthName = new Date(r.month + "T12:00:00").toLocaleString("en-CA", { month: "long", year: "numeric" });
  await sendEmail({
    to: (members ?? []).map((m) => (m.profiles as unknown as { email: string }).email),
    subject: `Your ${monthName} report from Bob`,
    text: `Your ${monthName} numbers are in: leads, cost per lead, booked jobs and money spent, in plain words.`,
    cta: { label: "See the report", path: "/portal/reports" },
  });
  revalidatePath("/dashboard/reports");
}
