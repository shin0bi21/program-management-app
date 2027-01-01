import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../../auth/session';
import { useFloatingMenu } from '../../../common/components/FloatingMenu/hooks/useFloatingMenu';

type MenuName = 'staff' | 'youth' | 'programming' | 'admin';

/**
 * Supplies the user's visible sidebar groups, active destinations, and menu controls.
 * Requires auth/router providers; App.tsx's route guard decides which pages are visible.
 * Navigating through go closes mobile and flyout menus; pathname changes also close flyouts.
 * @param canOpen - Reports whether the user may open a page path.
 * @returns Page-access and active-route flags, trigger refs, flyout controls, and mobile sidebar state.
 * @example When only /staff/hours can open, Staff is visible with Hours and without Tasks.
 */
export function useAppNavigation(canOpen: (path: string) => boolean) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const staffRef = useRef<HTMLButtonElement>(null);
  const youthRef = useRef<HTMLButtonElement>(null);
  const programmingRef = useRef<HTMLButtonElement>(null);
  const adminRef = useRef<HTMLButtonElement>(null);

  const staff = useFloatingMenu(staffRef, { side: 'right', align: 'start' }, { widthEstimate: 160, heightEstimate: 100 });
  const youth = useFloatingMenu(youthRef, { side: 'right', align: 'start' }, { widthEstimate: 160, heightEstimate: 100 });
  const admin = useFloatingMenu(
    adminRef,
    { side: 'right', align: 'start' },
    { widthEstimate: 160, heightEstimate: 100 },
  );
  const programming = useFloatingMenu(programmingRef, { side: 'right', align: 'start' }, { widthEstimate: 160, heightEstimate: 100 });
  const closeProgramming = programming.close;
  const closeStaff = staff.close;
  const closeYouth = youth.close;
  const closeAdmin = admin.close;

  /**
   * Closes every flyout except an optional menu about to be toggled.
   * @param except - Flyout to leave unchanged; omit to close all flyouts.
   * @example closeAllMenus('staff') dismisses Youth, Programming, and Admin.
   */
  const closeAllMenus = useCallback((except?: MenuName) => {
    if (except !== 'staff') closeStaff();
    if (except !== 'youth') closeYouth();
    if (except !== 'admin') closeAdmin();
    if (except !== 'programming') closeProgramming();
  }, [closeAdmin, closeStaff, closeYouth, closeProgramming]);

  /**
   * Toggles one flyout after dismissing all siblings.
   * @param menu - Sidebar group whose flyout should open or close.
   * @example Opening Programming while Staff is open closes Staff.
   */
  const toggleMenu = (menu: MenuName) => {
    closeAllMenus(menu);
    ({ staff, youth, admin, programming })[menu].toggle();
  };

  /**
   * Navigates to a caller-supplied canonical path and closes all navigation surfaces.
   * @param path - Application destination, such as '/staff/tasks'.
   * @example go('/staff/tasks') closes the mobile sidebar and open flyouts.
   */
  const go = (path: string) => {
    navigate(path);
    setMobileOpen(false);
    closeAllMenus();
  };

  /** Logs out, reporting a failure because the user is then still signed in. @example await signOut() */
  const signOut = async () => {
    setLogoutFailed(false);
    try {
      await logout();
    } catch {
      setLogoutFailed(true);
    }
  };

  useEffect(() => {
    closeAllMenus();
  }, [closeAllMenus, location.pathname]);

  const canViewSessions = canOpen('/programming/sessions');
  const canViewPrograms = canOpen('/programming/programs');
  const canViewProfiles = canOpen('/youth/profiles');
  const canViewLeads = canOpen('/youth/leads');
  const canViewTasks = canOpen('/staff/tasks');
  const canViewHours = canOpen('/staff/hours');

  return {
    isAuthenticated,
    signOut,
    logoutFailed,
    mobileOpen,
    setMobileOpen,
    refs: { staff: staffRef, youth: youthRef, admin: adminRef, programming: programmingRef },
    menus: { staff, youth, admin, programming },
    access: {
      canManageHomepage: canOpen('/homepage/images'),
      canViewProfiles,
      canViewLeads,
      canViewYouth: canViewProfiles || canViewLeads,
      canViewProgramming: canViewSessions || canViewPrograms,
      canViewSessions,
      canViewPrograms,
      canManageUsers: canOpen('/admin/users'),
      canViewTasks,
      canViewHours,
      canViewStaff: canViewTasks || canViewHours,
    },
    active: {
      homepage: location.pathname.startsWith('/homepage/'),
      settings: location.pathname.startsWith('/settings'),
      admin: location.pathname.startsWith('/admin'),
      youth: location.pathname.startsWith('/youth'),
      programming: location.pathname.startsWith('/programming'),
      staff: location.pathname.startsWith('/staff'),
    },
    /**
     * Checks whether the current pathname exactly matches a destination, ignoring search and hash.
     * @param path - Destination pathname without a query string or fragment.
     * @example At /staff/hours?year=2026, isActive('/staff/hours') returns true.
     */
    isActive: (path: string) => location.pathname === path,
    go,
    toggleMenu,
  };
}
