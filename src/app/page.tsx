import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";

// Sends each person to their side of the app.
export default async function Home() {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.isOwner) redirect("/dashboard");
  if (me.memberships.length) redirect("/portal");
  redirect("/no-access");
}
