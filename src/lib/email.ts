import "server-only";
import { env, serverEnv } from "@/lib/env";

// Sends an email through Resend. Without RESEND_API_KEY it logs instead,
// so everything still works in development.
export async function sendEmail({ to, subject, text, cta }: { to: string | string[]; subject: string; text: string; cta?: { label: string; path: string } }) {
  const { resendApiKey, emailFrom } = serverEnv();
  const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!recipients.length) return { skipped: true };

  const link = cta ? (cta.path.startsWith("http") ? cta.path : `${env.siteUrl}${cta.path}`) : null;
  const html = `
  <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#070d1f">
    <p style="font-size:15px;line-height:1.55;white-space:pre-line">${escapeHtml(text)}</p>
    ${link ? `<p><a href="${link}" style="display:inline-block;background:#2a1f7f;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(cta!.label)}</a></p>` : ""}
    <p style="font-size:12px;color:#545a6b;margin-top:28px">BOBonajob · Toronto · 437-602-0069</p>
  </div>`;

  if (!resendApiKey) {
    console.log("[email skipped: no RESEND_API_KEY]", { to: recipients, subject });
    return { skipped: true };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: emailFrom, to: recipients, subject, html, text: link ? `${text}\n\n${link}` : text }),
  });
  if (!res.ok) console.error("[email failed]", res.status, await res.text());
  return { ok: res.ok };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
