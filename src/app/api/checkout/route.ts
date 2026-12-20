// Pricing buttons on bobonajob.com call this: POST { package, email?, leadId? } → { url }
import { createCheckoutSession } from "@/lib/stripe";
import { PACKAGES } from "@/lib/format";

const ALLOWED = ["https://bobonajob.com", "https://www.bobonajob.com"];

function cors(origin: string | null) {
  const allow = origin && (ALLOWED.includes(origin) || origin.endsWith(".netlify.app")) ? origin : ALLOWED[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" };
}

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cors(req.headers.get("origin")) });
}

export async function POST(req: Request) {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  let body: { package?: string; email?: string; leadId?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Bad JSON" }), { status: 400, headers });
  }
  if (!body.package || !PACKAGES[body.package]) return new Response(JSON.stringify({ error: "Unknown package" }), { status: 400, headers });
  try {
    const session = await createCheckoutSession({
      pkg: body.package,
      email: typeof body.email === "string" ? body.email : null,
      leadId: typeof body.leadId === "string" && /^[0-9a-f-]{36}$/i.test(body.leadId) ? body.leadId : null,
    });
    return new Response(JSON.stringify({ url: session.url }), { headers });
  } catch (e) {
    console.error("[checkout]", e);
    return new Response(JSON.stringify({ error: "Checkout is unavailable right now" }), { status: 500, headers });
  }
}
