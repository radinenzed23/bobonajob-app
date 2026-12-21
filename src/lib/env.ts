// Every setting the app needs, in one place. Values come from Netlify environment variables.
// Pasted values often carry spaces, quotes or backticks; strip them so a small slip doesn't take the site down.
function clean(v: string | undefined) {
  const t = (v ?? "").trim().replace(/^[`'"<\s]+|[`'">\s/]+$/g, "");
  return t || undefined;
}
function url(v: string | undefined) {
  const t = clean(v);
  return t && /^https?:\/\/[^\s]+$/.test(t) ? t : undefined;
}

export const env = {
  supabaseUrl: url(process.env.NEXT_PUBLIC_SUPABASE_URL) ?? "https://utnssdpbswuouhkkupoh.supabase.co",
  // The publishable key is safe in the browser: access rules in the database decide what it can see.
  supabasePublishableKey:
    clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ?? "sb_publishable_PJBr3pdyG6ET4acKBjbhdg_oaEXp0V9",
  siteUrl: url(process.env.NEXT_PUBLIC_SITE_URL) ?? url(process.env.URL) ?? "http://localhost:3000",
};

export function serverEnv() {
  return {
    supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
    stripePrices: {
      found: process.env.STRIPE_PRICE_FOUND ?? "",
      leads: process.env.STRIPE_PRICE_LEADS ?? "",
      bob: process.env.STRIPE_PRICE_BOB ?? "",
    } as Record<string, string>,
    stripeSetupPrice: process.env.STRIPE_PRICE_SETUP ?? "",
    stripeAutomaticTax: process.env.STRIPE_AUTOMATIC_TAX === "true",
    resendApiKey: process.env.RESEND_API_KEY ?? "",
    emailFrom: process.env.EMAIL_FROM ?? "Bob at BOBonajob <bob@bobonajob.com>",
    ownerEmail: process.env.OWNER_EMAIL ?? "",
  };
}
