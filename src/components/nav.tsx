"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, CheckSquare, Home, Kanban, Settings, Users, Wallet } from "lucide-react";

// Icons are picked by name: server layouts can't pass components to client components.
const icons = { home: Home, pipeline: Kanban, users: Users, approvals: CheckSquare, reports: BarChart3, money: Wallet, settings: Settings };

export type NavItem = { href: string; label: string; icon: keyof typeof icons; exact?: boolean };

export function SideNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {items.map(({ href, label, icon, exact }) => {
        const Icon = icons[icon];
        const active = exact ? path === href : path === href || path.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
              active ? "bg-indbg text-white" : "text-mute hover:bg-soft hover:text-ink"
            }`}
          >
            <Icon size={17} /> {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 grid border-t border-rule bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(({ href, label, icon, exact }) => {
        const Icon = icons[icon];
        const active = exact ? path === href : path === href || path.startsWith(href + "/");
        return (
          <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "text-ind" : "text-mute"}`}>
            <Icon size={20} /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
