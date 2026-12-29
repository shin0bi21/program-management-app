import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppNavigation } from './useAppNavigation';

const floatingMenus = vi.hoisted(() => Array.from({ length: 4 }, () => ({
  isOpen: false,
  toggle: vi.fn(),
  close: vi.fn(),
  position: null,
  menuRef: { current: null },
})));
let floatingMenuCall = 0;

const auth = vi.hoisted(() => ({
  isAuthenticated: true,
  logout: vi.fn(),
}));

vi.mock('../../../auth/session', () => ({
  useAuth: () => auth,
}));
vi.mock('../../../common/components/FloatingMenu/hooks/useFloatingMenu', () => ({
  useFloatingMenu: () => floatingMenus[(floatingMenuCall++) % floatingMenus.length],
}));

let openPaths: string[];
let navigateFromRouter: ReturnType<typeof useNavigate>;

describe('useAppNavigation', () => {
  beforeEach(() => {
    openPaths = [];
    floatingMenuCall = 0;
    floatingMenus.forEach(menu => {
      menu.toggle.mockReset();
      menu.close.mockReset();
    });
  });

  it('derives Hours and Staff visibility from access to the Hours page', () => {
    openPaths = ['/staff/hours'];

    const { result } = renderHook(() => useAppNavigation(path => openPaths.includes(path)), { wrapper });

    expect(result.current.permissions.canViewHours).toBe(true);
    expect(result.current.permissions.canViewTasks).toBe(false);
    expect(result.current.permissions.canViewStaff).toBe(true);
    expect(result.current.active.staff).toBe(true);
    expect(result.current.isActive('/staff/hours')).toBe(true);
  });

  it('keeps Staff visible for task-only users without granting Hours access', () => {
    openPaths = ['/staff/tasks'];

    const { result } = renderHook(() => useAppNavigation(path => openPaths.includes(path)), { wrapper });

    expect(result.current.permissions.canViewHours).toBe(false);
    expect(result.current.permissions.canViewTasks).toBe(true);
    expect(result.current.permissions.canViewStaff).toBe(true);
  });

  it.each([
    [['/programming/sessions'], true],
    [['/programming/programs'], true],
    [[], false],
  ] as const)('derives Programming access from its child pages: %j', (paths, visible) => {
    openPaths = [...paths];

    const { result } = renderHook(() => useAppNavigation(path => openPaths.includes(path)), { wrapper });

    expect(result.current.permissions.canViewProgramming).toBe(visible);
  });

  it('keeps Programming active across its pages and marks only the current page', async () => {
    const { result } = renderHook(() => useAppNavigation(path => openPaths.includes(path)), { wrapper });

    act(() => navigateFromRouter('/programming/sessions?sessionId=42'));

    await waitFor(() => expect(result.current.active.programming).toBe(true));
    expect(result.current.isActive('/programming/sessions')).toBe(true);
    expect(result.current.isActive('/programming/programs')).toBe(false);

    act(() => navigateFromRouter('/programming/programs'));

    await waitFor(() => expect(result.current.isActive('/programming/programs')).toBe(true));
    expect(result.current.active.programming).toBe(true);
  });

  it('keeps menus mutually exclusive and closes navigation state after routing', async () => {
    const { result } = renderHook(() => useAppNavigation(path => openPaths.includes(path)), { wrapper });
    floatingMenus.forEach(menu => menu.close.mockClear());

    act(() => result.current.toggleMenu('staff'));
    expect(floatingMenus[1].toggle).toHaveBeenCalledOnce();
    expect(floatingMenus[1].close).not.toHaveBeenCalled();
    [0, 2, 3].forEach(index => expect(floatingMenus[index].close).toHaveBeenCalledOnce());

    floatingMenus.forEach(menu => menu.close.mockClear());
    act(() => result.current.setMobileOpen(true));
    act(() => result.current.go('/homepage/images'));

    await waitFor(() => expect(result.current.isActive('/homepage/images')).toBe(true));
    expect(result.current.active.homepage).toBe(true);
    expect(result.current.active.settings).toBe(false);
    expect(result.current.mobileOpen).toBe(false);
    floatingMenus.forEach(menu => expect(menu.close).toHaveBeenCalled());
  });

  it('closes stale menus when routing happens outside the navigation hook', async () => {
    const { result } = renderHook(() => useAppNavigation(path => openPaths.includes(path)), { wrapper });
    floatingMenus.forEach(menu => menu.close.mockClear());

    act(() => navigateFromRouter('/settings/account'));

    await waitFor(() => expect(result.current.isActive('/settings/account')).toBe(true));
    floatingMenus.forEach(menu => expect(menu.close).toHaveBeenCalledOnce());
  });
});

function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter initialEntries={['/staff/hours']}>
      <NavigationDriver>
        {children}
      </NavigationDriver>
    </MemoryRouter>
  );
}

function NavigationDriver({ children }: { children: ReactNode }) {
  navigateFromRouter = useNavigate();
  return children;
}
