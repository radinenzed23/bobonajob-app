import { BarChart3, CheckSquare, Home, Settings, Users } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { BottomNav, SideNav, type NavItem } from "@/components/nav";
import { createClient } from "@/lib/supabase/server";

const items: NavItem[] = [
  { href: "/portal", label: "Home", icon: Home, exact: true },
  { href: "/portal/leads", label: "Leads", icon: Users },
  { href: "/portal/approvals", label: "Approve", icon: CheckSquare },
  { href: "/portal/reports", label: "Reports", icon: BarChart3 },
  { href: "/portal/account", label: "Account", icon: Settings },
];

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const me = await requireMember();
  const supabase = await createClient();
  const { data: c } = await supabase.from("clients").select("business_name").eq("id", me.clientId).maybeSingle();
  return (
    <div className="min-h-screen pb-20 md:grid md:grid-cols-[220px_1fr] md:pb-0">
      <aside className="hidden border-r border-rule bg-card p-4 md:sticky md:top-0 md:flex md:h-screen md:flex-col">
        <img src="/logo.svg" alt="BOBonajob" className="mb-6 h-7 self-start" />
        <SideNav items={items} />
      </aside>
      <header className="flex items-center justify-between border-b border-rule bg-card px-4 py-3 md:hidden">
        <img src="/icon.svg" alt="" className="h-7 w-7" />
        <span className="truncate text-sm font-medium">{c?.business_name}</span>
        <a href="tel:+14376020069" className="text-sm text-ind">Call Radin</a>
      </header>
      <main className="mx-auto w-full max-w-3xl p-4 md:p-8">{children}</main>
      <BottomNav items={items} />
    </div>
  );
}
