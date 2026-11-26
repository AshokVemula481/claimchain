"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { NAV_BY_ROLE, isActive } from "@/lib/nav";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function MobileNav() {
  const pathname = usePathname();
  const { role } = useSessionStore();
  const { mobileNavOpen, setMobileNavOpen } = useUIStore();
  const items = NAV_BY_ROLE[role];

  return (
    <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[280px] p-0">
        <SheetHeader className="border-b border-border p-5">
          <SheetTitle asChild>
            <Logo href={`/${role}/dashboard`} />
          </SheetTitle>
        </SheetHeader>
        <nav className="space-y-1 p-3" aria-label={`${role} navigation`}>
          {items.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors",
                  active
                    ? "border border-primary/25 bg-primary/10 text-foreground"
                    : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                )}
                aria-current={active ? "page" : undefined}
              >
                <item.icon className={cn("h-[18px] w-[18px]", active && "text-primary")} />
                <span className="flex-1">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
