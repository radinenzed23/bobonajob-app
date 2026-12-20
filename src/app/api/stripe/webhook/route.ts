// Stripe → Supabase. In Stripe, point a webhook at https://app.bobonajob.com/api/stripe/webhook with:
// checkout.session.completed, customer.subscription.updated, customer.subscription.deleted,
// invoice.paid, invoice.payment_failed
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { inviteToClient } from "@/lib/invite";
import { sendEmail } from "@/lib/email";
import { PACKAGES } from "@/lib/format";

type Db = ReturnType<typeof createAdminClient>;

export async function POST(req: Request) {
  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(raw, req.headers.get("stripe-signature") ?? "", serverEnv().stripeWebhookSecret);
  } catch (e) {
    return new Response(`Bad signature: ${(e as Error).message}`, { status: 400 });
  }

  const db = createAdminClient();
  // Each event is handled once, even if Stripe sends it again.
  const { error: dup } = await db.from("stripe_events").insert({ id: event.id, type: event.type });
  if (dup) return new Response("Already handled", { status: 200 });

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await onCheckout(db, event.data.object);
        break;
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        const client = await clientFor(db, sub.customer);
        if (client) {
          await saveSub(db, sub, client.id);
          if (event.type === "customer.subscription.deleted") {
            await db.from("clients").update({ status: "cancelled" }).eq("id", client.id);
            await db.from("activity_log").insert({ client_id: client.id, action: "subscription_cancelled" });
          }
        }
        break;
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        const inv = event.data.object;
        const client = await clientFor(db, inv.customer);
        const paid = event.type === "invoice.paid";
        const pi = (inv as unknown as { payment_intent?: string | { id: string } | null }).payment_intent;
        await db.from("payments").upsert(
          {
            client_id: client?.id ?? null,
            stripe_invoice_id: inv.id,
            stripe_payment_intent_id: typeof pi === "string" ? pi : pi?.id ?? null,
            amount_cents: paid ? inv.amount_paid : inv.amount_due,
            currency: inv.currency,
            status: paid ? "paid" : "failed",
            description: inv.lines?.data?.map((l) => l.description).filter(Boolean).join(", ") || null,
          },
          { onConflict: "stripe_invoice_id" },
        );
        if (client && paid) await db.from("clients").update({ status: "active" }).eq("id", client.id).eq("status", "onboarding");
        if (!paid) {
          const owner = serverEnv().ownerEmail;
          if (owner) await sendEmail({ to: owner, subject: "A client payment failed", text: `Stripe could not charge ${inv.customer_email ?? "a client"} for ${(inv.amount_due / 100).toFixed(2)} ${inv.currency.toUpperCase()}.`, cta: { label: "Open Money", path: "/dashboard/money" } });
        }
        break;
      }
    }
  } catch (e) {
    await db.from("stripe_events").delete().eq("id", event.id); // let Stripe retry
    console.error("[stripe webhook]", e);
    return new Response(`Handler error: ${(e as Error).message}`, { status: 500 });
  }
  return new Response("ok", { status: 200 });
}

async function onCheckout(db: Db, s: Stripe.Checkout.Session) {
  const email = (s.customer_details?.email ?? s.customer_email ?? "").toLowerCase();
  const leadId = s.metadata?.lead_id || null;
  const pkg = s.metadata?.package || null;
  const customerId = typeof s.customer === "string" ? s.customer : s.customer?.id ?? null;
  const existingId = s.metadata?.client_id || null;

  let lead: { business_name: string | null; trade: string | null; city: string | null; name: string | null } | null = null;
  if (leadId) {
    const { data } = await db.from("leads").select("business_name, trade, city, name").eq("id", leadId).maybeSingle();
    lead = data;
  }

  const row = {
    email,
    name: s.customer_details?.name ?? lead?.name ?? null,
    phone: s.customer_details?.phone ?? null,
    stripe_customer_id: customerId,
    lead_id: leadId,
    business_name: lead?.business_name ?? null,
    trade: lead?.trade ?? null,
    area: lead?.city ?? null,
    package: pkg && PACKAGES[pkg] ? pkg : null,
    monthly_fee_cad: pkg && PACKAGES[pkg] ? PACKAGES[pkg].fee : null,
  };

  let clientId: string;
  if (existingId) {
    await db.from("clients").update({ stripe_customer_id: customerId, package: row.package, monthly_fee_cad: row.monthly_fee_cad }).eq("id", existingId);
    clientId = existingId;
  } else {
    const { data, error } = await db.from("clients").upsert({ ...row, status: "onboarding" }, { onConflict: "stripe_customer_id" }).select("id").single();
    if (error) throw error;
    clientId = data.id;
  }
  if (leadId) await db.from("leads").update({ status: "won" }).eq("id", leadId);

  if (s.subscription) {
    const subId = typeof s.subscription === "string" ? s.subscription : s.subscription.id;
    await saveSub(db, await stripe().subscriptions.retrieve(subId), clientId);
  }
  await db.from("activity_log").insert({ client_id: clientId, action: "client_signed_up", detail: { package: pkg } });

  // Give the new client their login right away.
  if (email) await inviteToClient(clientId, email, "client_owner", row.name);

  const owner = serverEnv().ownerEmail;
  if (owner) {
    await sendEmail({
      to: owner,
      subject: `New client: ${row.business_name ?? row.name ?? email}`,
      text: `${row.business_name ?? row.name ?? email} just signed up for ${pkg ? PACKAGES[pkg]?.name : "a package"}. Their login invite is on its way. Next: book the kickoff call.`,
      cta: { label: "Open the client", path: `/dashboard/clients/${clientId}` },
    });
  }
}

async function clientFor(db: Db, customer: string | Stripe.Customer | Stripe.DeletedCustomer | null) {
  const id = typeof customer === "string" ? customer : customer?.id;
  if (!id) return null;
  const { data } = await db.from("clients").select("id").eq("stripe_customer_id", id).maybeSingle();
  return data;
}

async function saveSub(db: Db, sub: Stripe.Subscription, clientId: string) {
  const pkg = sub.metadata?.package ?? null;
  const loose = sub as unknown as { current_period_end?: number };
  const end = loose.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  const { error } = await db.from("subscriptions").upsert(
    {
      client_id: clientId,
      stripe_subscription_id: sub.id,
      package: pkg && PACKAGES[pkg] ? pkg : "leads",
      status: sub.status,
      amount_cad: pkg && PACKAGES[pkg] ? PACKAGES[pkg].fee : null,
      current_period_end: end ? new Date(end * 1000).toISOString() : null,
      cancel_at_period_end: sub.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "stripe_subscription_id" },
  );
  if (error) throw error;
}
