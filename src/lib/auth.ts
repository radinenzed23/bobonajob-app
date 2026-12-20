import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Me = {
  id: string;
  email: string;
  name: string | null;
  isOwner: boolean;
  memberships: { client_id: string; role: "client_owner" | "client_staff" | "team"; business_name: string | null }[];
};

// The signed-in person, read once per request. Returns null when signed out.
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("email, full_name, is_owner").eq("id", userId).maybeSingle(),
    supabase.from("memberships").select("client_id, role, clients(business_name)").eq("user_id", userId),
  ]);

  return {
    id: userId,
    email: profile?.email ?? String(claims?.claims?.email ?? ""),
    name: profile?.full_name ?? null,
    isOwner: Boolean(profile?.is_owner),
    memberships: (memberships ?? []).map((m) => ({
      client_id: m.client_id,
      role: m.role,
      business_name: (m.clients as unknown as { business_name: string | null } | null)?.business_name ?? null,
    })),
  };
});

export async function requireOwner(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/login");
  if (!me.isOwner) redirect("/portal");
  return me;
}

export async function requireMember(): Promise<Me & { clientId: string }> {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.isOwner && me.memberships.length === 0) redirect("/dashboard");
  const first = me.memberships[0];
  if (!first) redirect("/no-access");
  return { ...me, clientId: first.client_id };
}
