import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";

// Gives someone access to a client's app. If they already have a login it links
// them right away; otherwise the link happens on their first sign-in (database trigger).
export async function inviteToClient(clientId: string, email: string, role: "client_owner" | "client_staff" | "team", name?: string | null) {
  const admin = createAdminClient();
  const clean = email.trim().toLowerCase();
  await admin.from("invitations").upsert({ email: clean, client_id: clientId, role }, { onConflict: "email,client_id" });

  const { data: profile } = await admin.from("profiles").select("id").eq("email", clean).maybeSingle();
  if (profile) {
    await admin.from("memberships").upsert({ user_id: profile.id, client_id: clientId, role }, { onConflict: "user_id,client_id" });
    await admin.from("invitations").update({ accepted_at: new Date().toISOString() }).eq("email", clean).eq("client_id", clientId);
  }

  await sendEmail({
    to: clean,
    subject: "Your Bob app is ready",
    text: `Hi ${name ?? "there"},\n\nYour BOBonajob app is set up. It's where you'll see your new leads, approve ads before they go live, and get your monthly report.\n\nSign in with this email address. We'll send you a 6-digit code, no password needed. On your phone, open it in Safari or Chrome, tap Share, then "Add to Home Screen" to keep Bob one tap away.\n\nRadin`,
    cta: { label: "Open Bob", path: "/login" },
  });
}
