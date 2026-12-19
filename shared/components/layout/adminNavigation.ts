import type { LucideIcon } from 'lucide-react';
import {
  Inbox,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  Radar,
  Receipt,
  Settings,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  TicketPercent,
  TrendingUp,
  TriangleAlert,
  Users,
  Workflow,
} from 'lucide-react';
import type { Role } from '@/features/auth/types';

/**
 * The staff portal's menu, grouped by what the work is (operator 2026-12-19:
 * the flat list of fourteen items was vague and repeated itself - 'Admin'
 * beside 'Admin Campaigns', 'AI' beside 'Provider Cost', the problems page
 * not listed at all). Each item says in its label what it holds and, in its
 * hint, what you do there. Pure data: the shell renders it, the test reads it.
 */
export interface StaffNavItem {
  href: string;
  label: string;
  /** One line on what the page is for, shown as the item's tooltip. */
  hint: string;
  icon: LucideIcon;
  /** Who sees it. */
  roles: readonly Role[];
  /** Other paths that count as this item being open. */
  alsoActiveFor?: readonly RegExp[];
  /** Paths under this item that belong to another item. */
  notActiveFor?: readonly RegExp[];
}

export interface StaffNavGroup {
  /** Null for the ungrouped top entry. */
  title: string | null;
  items: readonly StaffNavItem[];
}

const ADMIN = ['ADMIN'] as const;

export const STAFF_DASHBOARD_HREF = '/admin';
export const REVIEW_INBOX_HREF = '/app/reviewer/strategy-reviews';

export const STAFF_NAV_GROUPS: readonly StaffNavGroup[] = [
  {
    title: null,
    items: [
      {
        href: STAFF_DASHBOARD_HREF,
        label: 'Dashboard',
        hint: 'What needs you today, and how the business is doing.',
        icon: LayoutDashboard,
        roles: ADMIN,
      },
    ],
  },
  {
    title: 'Review',
    items: [
      {
        href: REVIEW_INBOX_HREF,
        label: 'Review inbox',
        hint: 'Planned approvals and runs waiting on an answer.',
        icon: Inbox,
        roles: ['REVIEWER', 'ADMIN'],
        alsoActiveFor: [
          /^\/(?:app\/)?reviewer(?:\/|$)/,
          /^\/(?:app\/)?admin\/runs(?:\/|$)/,
          /^\/(?:app\/)?admin\/campaigns\/[^/]+\/review(?:\/|$)/,
        ],
      },
    ],
  },
  {
    title: 'Campaigns',
    items: [
      {
        href: '/admin/campaigns',
        label: 'All campaigns',
        hint: 'Every client campaign, its status and its runs.',
        icon: FolderKanban,
        roles: ADMIN,
        notActiveFor: [/^\/(?:app\/)?admin\/campaigns\/[^/]+\/review(?:\/|$)/],
      },
      {
        href: '/admin/health',
        label: 'Stuck & failing',
        hint: 'Campaigns whose run is stuck or ended in an error.',
        icon: Stethoscope,
        roles: ADMIN,
      },
      {
        href: '/admin/anomalies',
        label: 'Run problems',
        hint: 'Faults no reviewer answer fixes: providers down, checks that stopped a document, workers that died.',
        icon: TriangleAlert,
        roles: ADMIN,
      },
    ],
  },
  {
    title: 'Platform',
    items: [
      {
        href: '/admin/jobs',
        label: 'Background jobs',
        hint: 'Queue throughput, failures and each job run.',
        icon: Workflow,
        roles: ADMIN,
      },
      {
        href: '/admin/ai',
        label: 'AI calls',
        hint: 'Model calls, tokens and cost, call by call.',
        icon: Sparkles,
        roles: ADMIN,
      },
      {
        href: '/admin/costs',
        label: 'Data provider spend',
        hint: 'What each campaign spent on search, crawl and keyword data.',
        icon: Receipt,
        roles: ADMIN,
      },
    ],
  },
  {
    title: 'Sales',
    items: [
      {
        href: '/admin/orders',
        label: 'Orders & refunds',
        hint: 'Every purchase, newest first; refund from here.',
        icon: ShoppingCart,
        roles: ADMIN,
      },
      {
        href: '/admin/revenue',
        label: 'Revenue',
        hint: 'Charged, refunded and kept, by month, market and client.',
        icon: TrendingUp,
        roles: ADMIN,
      },
      {
        href: '/admin/coupons',
        label: 'Coupons',
        hint: 'Discount codes customers enter at checkout.',
        icon: TicketPercent,
        roles: ADMIN,
      },
      {
        href: '/admin/prospect-scans',
        label: 'Prospect scans',
        hint: 'Prospects compared with a competitor, with an outreach email each.',
        icon: Radar,
        roles: ADMIN,
      },
    ],
  },
  {
    title: 'Team & setup',
    items: [
      {
        href: '/admin/reviewers',
        label: 'Reviewers',
        hint: 'Create reviewer accounts and manage their access.',
        icon: Users,
        roles: ADMIN,
      },
      {
        href: '/admin/meta-access',
        label: 'Meta Ad Library access',
        hint: 'The token the competitor research uses to read Meta ads.',
        icon: KeyRound,
        roles: ADMIN,
      },
      {
        href: '/admin/settings',
        label: 'System settings',
        hint: 'How the strategy pipeline and the platform behave.',
        icon: Settings,
        roles: ADMIN,
      },
    ],
  },
];

/** The menu a role sees: its items only, and no empty group. */
export function staffNavFor(role: Role | null | undefined): StaffNavGroup[] {
  if (!role) return [];
  return STAFF_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(role)),
  })).filter((group) => group.items.length > 0);
}

/** Where the logo and a fresh sign-in take a staff member. */
export function staffHomeFor(role: Role | null | undefined): string {
  return role === 'ADMIN' ? STAFF_DASHBOARD_HREF : REVIEW_INBOX_HREF;
}

const withoutAppPrefix = (path: string) => (path.startsWith('/app/admin') ? path.slice(4) : path);

/** Whether an item is the page open now. The dashboard matches only itself. */
export function isStaffNavItemActive(item: StaffNavItem, pathname: string): boolean {
  const current = withoutAppPrefix(pathname.replace(/\/+$/, '') || '/');
  const target = withoutAppPrefix(item.href);
  if (target === STAFF_DASHBOARD_HREF) return current === STAFF_DASHBOARD_HREF;
  if ((item.notActiveFor ?? []).some((pattern) => pattern.test(pathname))) return false;
  if (current === target || current.startsWith(`${target}/`)) return true;
  return (item.alsoActiveFor ?? []).some((pattern) => pattern.test(pathname));
}
