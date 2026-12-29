import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../auth/session';
import { useFloatingMenu } from '../../../common/components/FloatingMenu/hooks/useFloatingMenu';

type MenuName = 'staff' | 'leads' | 'admin' | 'programming';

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
  const leadsRef = useRef<HTMLButtonElement>(null);
  const staffRef = useRef<HTMLButtonElement>(null);
  const programmingRef = useRef<HTMLButtonElement>(null);
  const adminRef = useRef<HTMLButtonElement>(null);

  const leads = useFloatingMenu(
    leadsRef,
    { side: 'right', align: 'start' },
    { widthEstimate: 160, heightEstimate: 120 },
  );
  const staff = useFloatingMenu(staffRef, { side: 'right', align: 'start' }, { widthEstimate: 160, heightEstimate: 100 });
  const admin = useFloatingMenu(
    adminRef,
    { side: 'right', align: 'start' },
    { widthEstimate: 160, heightEstimate: 100 },
  );
  const programming = useFloatingMenu(programmingRef, { side: 'right', align: 'start' }, { widthEstimate: 160, heightEstimate: 100 });
  const closeProgramming = programming.close;
  const closeLeads = leads.close;
  const closeStaff = staff.close;
  const closeAdmin = admin.close;

  /**
   * Closes every flyout except an optional menu about to be toggled.
   * @param except - Flyout to leave unchanged; omit to close all flyouts.
   * @example closeAllMenus('staff') dismisses Leads, Programming, and Admin.
   */
  const closeAllMenus = useCallback((except?: MenuName) => {
    if (except !== 'leads') closeLeads();
    if (except !== 'staff') closeStaff();
    if (except !== 'admin') closeAdmin();
    if (except !== 'programming') closeProgramming();
  }, [closeLeads, closeAdmin, closeStaff, closeProgramming]);

  /**
   * Toggles one flyout after dismissing all siblings.
   * @param menu - Sidebar group whose flyout should open or close.
   * @example Opening Programming while Staff is open closes Staff.
   */
  const toggleMenu = (menu: MenuName) => {
    closeAllMenus(menu);
    ({ staff, leads, admin, programming })[menu].toggle();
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
  const canViewTasks = canOpen('/staff/tasks');
  const canViewHours = canOpen('/staff/hours');

  return {
    isAuthenticated,
    signOut,
    logoutFailed,
    mobileOpen,
    setMobileOpen,
    refs: { staff: staffRef, leads: leadsRef, admin: adminRef, programming: programmingRef },
    menus: { staff, leads, admin, programming },
    permissions: {
      canManageHomepage: canOpen('/homepage/images'),
      canViewYouth: canOpen('/youth/profiles'),
      canViewLeads: canOpen('/leads/external'),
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
      leads: location.pathname.startsWith('/leads'),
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
