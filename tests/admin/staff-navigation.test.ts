import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  isStaffNavItemActive,
  REVIEW_INBOX_HREF,
  STAFF_DASHBOARD_HREF,
  STAFF_NAV_GROUPS,
  staffHomeFor,
  staffNavFor,
} from '../../shared/components/layout/adminNavigation.ts';
import { getRequiredRoleForPath } from '../../features/auth/rbac.ts';

// Operator 2026-12-19: the staff menu is grouped, says what each page holds,
// repeats nothing, lists every admin page, and opens on a dashboard.

const items = STAFF_NAV_GROUPS.flatMap((group) => group.items);

test('every item has its own address and its own label, and a hint saying what it is for', () => {
  assert.equal(new Set(items.map((item) => item.href)).size, items.length);
  assert.equal(new Set(items.map((item) => item.label.toLowerCase())).size, items.length);
  for (const item of items) {
    assert.ok(item.hint.length > 15, `${item.label} has no hint`);
    // No label says only 'Admin' or names the portal instead of the page.
    assert.doesNotMatch(item.label, /^admin\b/i, item.label);
  }
});

test('every admin page in the app is in the menu, and every menu address is a page', () => {
  const adminRoot = new URL('../../app/(app)/admin/', import.meta.url);
  const pages = readdirSync(adminRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(new URL(`${entry.name}/page.tsx`, adminRoot)))
    .map((entry) => `/admin/${entry.name}`)
    // Run detail pages are reached from a run, not from the menu.
    .filter((href) => href !== '/admin/runs');
  const listed = new Set(items.map((item) => item.href));
  for (const page of pages) assert.ok(listed.has(page), `${page} is not in the menu`);
  for (const item of items) {
    const path = item.href.startsWith('/admin')
      ? `../../app/(app)${item.href === '/admin' ? '/admin' : item.href}/page.tsx`
      : `../../app/(app)${item.href}/page.tsx`;
    assert.ok(existsSync(new URL(path, import.meta.url)), `${item.href} has no page`);
  }
});

test('an administrator sees every group; a reviewer sees only the review inbox; a client sees nothing', () => {
  assert.equal(staffNavFor('ADMIN').length, STAFF_NAV_GROUPS.length);
  const reviewer = staffNavFor('REVIEWER').flatMap((group) => group.items.map((item) => item.href));
  assert.deepEqual(reviewer, [REVIEW_INBOX_HREF]);
  assert.deepEqual(staffNavFor('CLIENT'), []);
  assert.deepEqual(staffNavFor(null), []);
});

test('the logo goes to the dashboard for an administrator, the inbox for a reviewer', () => {
  assert.equal(staffHomeFor('ADMIN'), STAFF_DASHBOARD_HREF);
  assert.equal(staffHomeFor('REVIEWER'), REVIEW_INBOX_HREF);
});

test('property: exactly one item is open on any staff page', () => {
  const paths = [
    '/admin',
    '/admin/',
    '/app/admin',
    ...items.map((item) => item.href),
    ...items.filter((item) => item.href !== STAFF_DASHBOARD_HREF).map((item) => `${item.href}/some-id`),
    '/app/admin/health',
    '/admin/campaigns/abc123',
    '/admin/campaigns/abc123/review',
    '/admin/runs/run_v2_1',
    '/app/reviewer/section-reviews/task1',
    '/app/reviewer/tasks/t1',
    '/admin/ai/call-9',
    '/admin/costs/campaign-1',
  ];
  for (const path of paths) {
    const open = items.filter((item) => isStaffNavItemActive(item, path)).map((item) => item.label);
    assert.equal(open.length, 1, `${path}: ${open.join(', ') || 'none'}`);
  }
  assert.ok(isStaffNavItemActive(items.find((item) => item.href === '/admin/campaigns')!, '/admin/campaigns/abc'));
  assert.ok(isStaffNavItemActive(items.find((item) => item.href === REVIEW_INBOX_HREF)!, '/admin/campaigns/abc/review'));
});

test('an administrator lands on the dashboard after signing in', () => {
  const login = readFileSync(new URL('../../app/(public)/auth/login/page.tsx', import.meta.url), 'utf8');
  assert.match(login, /isAdminLoginFlow \? '\/admin'/);
});

test('every menu address is guarded for the role that sees it', () => {
  for (const item of items) {
    const required = getRequiredRoleForPath(item.href);
    const lowest = item.roles.includes('REVIEWER') ? 'REVIEWER' : 'ADMIN';
    assert.equal(required, lowest, `${item.href} requires ${required}`);
  }
});
