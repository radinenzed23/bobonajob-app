import "server-only";
import Stripe from "stripe";
import { env, serverEnv } from "@/lib/env";

export function stripe() {
  const key = serverEnv().stripeSecretKey;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key);
}

// A Stripe Checkout link for a package plus the optional setup fee.
export async function createCheckoutSession(opts: { pkg: string; email?: string | null; leadId?: string | null; clientId?: string | null; returnBase?: string }) {
  const cfg = serverEnv();
  const price = cfg.stripePrices[opts.pkg];
  if (!price) throw new Error(`No Stripe price set for package "${opts.pkg}"`);
  const line_items: Stripe.Checkout.SessionCreateParams.LineItem[] = [{ price, quantity: 1 }];
  if (cfg.stripeSetupPrice) line_items.push({ price: cfg.stripeSetupPrice, quantity: 1 });

  const metadata = { package: opts.pkg, lead_id: opts.leadId ?? "", client_id: opts.clientId ?? "" };
  const base = opts.returnBase ?? "https://bobonajob.com";
  return stripe().checkout.sessions.create({
    mode: "subscription",
    line_items,
    customer_email: opts.email ?? undefined,
    billing_address_collection: "required",
    automatic_tax: { enabled: cfg.stripeAutomaticTax },
    allow_promotion_codes: true,
    metadata,
    subscription_data: { metadata },
    success_url: `${base}/thanks.html?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/#pricing`,
  });
}

export { env };
