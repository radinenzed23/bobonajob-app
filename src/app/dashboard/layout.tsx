import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { SideNav, type NavItem } from "@/components/nav";
import { SignOutButton } from "@/components/sign-out";

const items: NavItem[] = [
  { href: "/dashboard", label: "Today", icon: "home", exact: true },
  { href: "/dashboard/pipeline", label: "Sales pipeline", icon: "pipeline" },
  { href: "/dashboard/clients", label: "Clients", icon: "users" },
  { href: "/dashboard/approvals", label: "Approvals", icon: "approvals" },
  { href: "/dashboard/reports", label: "Reports", icon: "reports" },
  { href: "/dashboard/money", label: "Money", icon: "money" },
];

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const me = await requireOwner();
  return (
    <div className="min-h-screen md:grid md:grid-cols-[232px_1fr]">
      <aside className="border-b border-rule bg-card p-3 md:sticky md:top-0 md:flex md:h-screen md:flex-col md:border-b-0 md:border-r md:p-4">
        <Link href="/dashboard" className="mb-2 flex items-center gap-2 px-2 py-1 md:mb-6">
          <img src="/icon.svg" alt="" className="h-7 w-7" />
          <span className="font-[family-name:var(--font-display)] text-lg font-semibold">Bob HQ</span>
        </Link>
        <SideNav items={items} />
        <div className="mt-auto hidden border-t border-rule pt-4 md:block">
          <div className="mb-2 truncate px-1 text-xs text-mute">{me.email}</div>
          <SignOutButton compact />
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl p-4 md:p-8">{children}</main>
    </div>
  );
}
