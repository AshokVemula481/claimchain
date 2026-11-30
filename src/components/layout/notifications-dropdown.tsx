"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, CircleAlert, CircleCheck, Info } from "lucide-react";
import type { Notification } from "@/types";
import { notificationService } from "@/services";
import { formatRelativeTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const ICONS = {
  info: { Icon: Info, className: "bg-info/12 text-info" },
  success: { Icon: CircleCheck, className: "bg-success/12 text-success" },
  warning: { Icon: CircleAlert, className: "bg-warning/12 text-warning" },
  error: { Icon: CircleAlert, className: "bg-destructive/12 text-destructive" },
};

export function NotificationsDropdown() {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    notificationService
      .list()
      .then((items) => {
        if (!cancelled) setItems(items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const unread = items?.filter((n) => !n.read).length ?? 0;

  const markRead = async (id: string) => {
    setItems((prev) => prev?.map((n) => (n.id === id ? { ...n, read: true } : n)) ?? prev);
    await notificationService.markRead(id);
  };

  const markAll = async () => {
    setItems((prev) => prev?.map((n) => ({ ...n, read: true })) ?? prev);
    await notificationService.markAllRead();
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell className="h-4.5 w-4.5" />
          {unread > 0 && (
            <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[380px] p-0">
        <div className="flex items-center justify-between border-b border-border p-4">
          <div>
            <p className="font-display text-sm font-semibold">Notifications</p>
            <p className="text-xs text-muted-foreground">{unread} unread</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={markAll}
            disabled={!unread}
            className="text-xs"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all
          </Button>
        </div>
        <ScrollArea className="max-h-[380px]">
          {loading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : items && items.length > 0 ? (
            <div className="divide-y divide-border">
              {items.map((item) => {
                const { Icon, className } = ICONS[item.type];
                const content = (
                  <div
                    className={cn(
                      "flex gap-3 p-4 transition-colors hover:bg-secondary/40",
                      !item.read && "bg-primary/[0.03]",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                        className,
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{item.title}</p>
                        {!item.read && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{item.message}</p>
                      <p className="text-[11px] text-muted-foreground/70">
                        {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                  </div>
                );
                return item.href ? (
                  <Link key={item.id} href={item.href} onClick={() => markRead(item.id)}>
                    {content}
                  </Link>
                ) : (
                  <button
                    key={item.id}
                    onClick={() => markRead(item.id)}
                    className="w-full text-left"
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <Bell className="h-6 w-6 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">All caught up</p>
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
