'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, CircleUserRound, CreditCard, LogOut, Menu, ShieldCheck, ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ThemeToggle } from './ThemeToggle';
import { clearAuth, getUser } from '@/features/auth/auth';
import type { AuthUser } from '@/features/auth/types';
import { authRepository } from '@/shared/api/repositories';
import { BrandLogo } from '@/shared/components/BrandLogo';
import { cn } from '@/lib/utils';
import { isStaffNavItemActive, staffHomeFor, staffNavFor, type StaffNavGroup } from './adminNavigation';

/**
 * The staff menu, grouped (shared/components/layout/adminNavigation.ts). One
 * renderer for the side panel and the phone sheet.
 */
function StaffNav({
  groups,
  pathname,
  onNavigate,
}: {
  groups: readonly StaffNavGroup[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Staff portal" className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
      {groups.map((group) => (
        <div key={group.title ?? 'top'} className="space-y-1">
          {group.title ? (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {group.title}
            </p>
          ) : null}
          {group.items.map((item) => {
            const active = isStaffNavItemActive(item, pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.hint}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                data-testid={`staff-nav-${item.href.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-primary/10 font-semibold text-foreground ring-1 ring-inset ring-primary/30'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : '')} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(() => getUser());
  const isClientShell = user?.role === 'CLIENT';

  useEffect(() => {
    const syncUser = () => {
      setUser(getUser());
    };

    syncUser();
    window.addEventListener('auth-change', syncUser);
    window.addEventListener('storage', syncUser);

    return () => {
      window.removeEventListener('auth-change', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  const navGroups = useMemo(() => staffNavFor(user?.role), [user]);
  const homeHref = staffHomeFor(user?.role);

  const handleLogout = async () => {
    try {
      await authRepository.logout();
    } catch {
      // Local session should still be cleared if the backend logout call fails.
    }

    clearAuth();
    router.push('/auth/login');
  };

  const handleLogoutAll = async () => {
    try {
      await authRepository.logoutAll();
    } catch {
      // The local session must still be discarded if the request fails.
    }

    clearAuth();
    router.push('/auth/login');
  };

  if (isClientShell) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <header className="border-b border-border bg-card/95">
          <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-6">
            <div className="flex items-center gap-3">
              <Link
                href="/app/campaigns"
                className="inline-flex items-center"
              >
                <BrandLogo height={46} />
              </Link>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" aria-label="Account menu" data-testid="account-menu">
                    <CircleUserRound className="h-5 w-5" />
                    <span className="hidden max-w-[220px] truncate sm:inline">{user?.email}</span>
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuItem asChild>
                    <Link href="/app/account/profile">
                      <CircleUserRound className="h-4 w-4" />
                      Profile &amp; invoices
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/app/checkout">
                      <CreditCard className="h-4 w-4" />
                      Billing
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/app/account/privacy-consents">
                      <ShieldCheck className="h-4 w-4" />
                      Privacy &amp; Consents
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => void handleLogout()}>
                    <LogOut className="h-4 w-4" />
                    Logout
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => void handleLogoutAll()}>
                    <ShieldOff className="h-4 w-4" />
                    Sign out everywhere
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto bg-background">{children}</main>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background">
      <aside className="hidden w-64 flex-col border-r border-border bg-card md:flex">
        <div className="flex items-center gap-2 border-b border-border px-6 py-4">
          <Link href={homeHref} aria-label="Go to the dashboard" className="inline-flex items-center">
            <BrandLogo height={44} />
          </Link>
        </div>
        <StaffNav groups={navGroups} pathname={pathname} />
        <div className="space-y-3 border-t border-border px-4 py-4">
          <div className="flex items-start justify-between gap-2 px-2">
            <div className="text-xs text-muted-foreground">
              <p className="font-semibold">{user?.email}</p>
              <p className="text-xs">{user?.role === 'ADMIN' ? 'Administrator' : user?.role === 'REVIEWER' ? 'Reviewer' : user?.role}</p>
            </div>
            <ThemeToggle />
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start text-destructive hover:text-destructive"
            onClick={handleLogout}
            size="sm"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
          <Button
            variant="ghost"
            className="w-full justify-start text-destructive hover:text-destructive"
            onClick={handleLogoutAll}
            size="sm"
          >
            <ShieldOff className="mr-2 h-4 w-4" />
            Sign out everywhere
          </Button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3 md:hidden">
          <div className="flex flex-1 items-center gap-2">
            <Link href={homeHref} aria-label="Go to the dashboard" className="inline-flex items-center">
              <BrandLogo height={40} />
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Menu className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 p-0">
                <div className="flex items-center gap-2 border-b border-border px-6 py-4">
                  <Link href={homeHref} aria-label="Go to the dashboard" onClick={() => setSidebarOpen(false)}>
                    <BrandLogo height={44} />
                  </Link>
                </div>
                <div className="pb-40">
                  <StaffNav groups={navGroups} pathname={pathname} onNavigate={() => setSidebarOpen(false)} />
                </div>
                <div className="absolute bottom-0 left-0 right-0 space-y-3 border-t border-border bg-background px-4 py-4">
                  <div className="px-2 text-xs text-muted-foreground">
                    <p className="font-semibold">{user?.email}</p>
                    <p className="text-xs">{user?.role}</p>
                  </div>
                  <Button
                    variant="ghost"
                    className="w-full justify-start text-destructive hover:text-destructive"
                    onClick={handleLogout}
                    size="sm"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Logout
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full justify-start text-destructive hover:text-destructive"
                    onClick={handleLogoutAll}
                    size="sm"
                  >
                    <ShieldOff className="mr-2 h-4 w-4" />
                    Sign out everywhere
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 overflow-auto bg-background">{children}</main>
      </div>
    </div>
  );
}
