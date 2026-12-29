import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUsers, faGear, faRightFromBracket, faBars, faChevronLeft, faBullhorn, faBookOpen, faClock, faHouse, faShieldHalved } from '@fortawesome/free-solid-svg-icons';
import logoUrl from '../../../assets/logo.webp';
import logo160Url from '../../../assets/logo-160.webp';
import logo320Url from '../../../assets/logo-320.webp';
import FloatingMenuPanel from '../../../common/components/FloatingMenu/FloatingMenuPanel';
import { useAppNavigation } from './useAppNavigation';
import './AppNavigation.css';

/**
 * Displays the sidebar and mobile menu with the pages the user may open.
 * Requires auth and router providers. The logo opens the public homepage; Login/Logout appear in the footer.
 * @param props.canOpen - Reports whether the user may open a page path.
 * @example A user who can open /programming/sessions sees Programming → Sessions on desktop and mobile.
 */
export default function AppNavigation({ canOpen }: { canOpen: (path: string) => boolean }) {
  const navigation = useAppNavigation(canOpen);
  const {
    isAuthenticated, signOut, logoutFailed, mobileOpen, setMobileOpen, refs, menus,
    permissions, active, go, isActive, toggleMenu,
  } = navigation;
  const {
    canManageHomepage, canViewYouth, canViewLeads,
    canViewProgramming, canViewPrograms, canViewSessions, canManageUsers,
    canViewTasks, canViewHours, canViewStaff,
  } = permissions;

  return (
    <>
      {/* Mobile top bar */}
      <div className="mobile-topbar">
        <button
          type="button"
          className="header-logo-button mobile-topbar-logo-button"
          onClick={() => go('/')}
          aria-label="Go to homepage"
        >
          <img
            src={logo160Url}
            srcSet={`${logo160Url} 160w, ${logo320Url} 320w, ${logoUrl} 512w`}
            sizes="134px"
            width="160"
            height="101"
            alt=""
            className="mobile-topbar-logo"
          />
        </button>
        <button
          className="mobile-topbar-toggle"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(open => !open)}
        >
          <FontAwesomeIcon icon={mobileOpen ? faChevronLeft : faBars} />
        </button>
      </div>

      {/* Backdrop */}
      {mobileOpen && (
        <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />
      )}

      <aside className={`sidebar${mobileOpen ? ' open' : ''}`}>
        <div className="sidebar-brand">
          <button
            type="button"
            className="header-logo-button"
            onClick={() => go('/')}
            aria-label="Go to homepage"
          >
            <img
              src={logo160Url}
              srcSet={`${logo160Url} 160w, ${logo320Url} 320w, ${logoUrl} 512w`}
              sizes="134px"
              width="160"
              height="101"
              alt=""
              className="sidebar-logo"
            />
          </button>
        </div>
        <nav className="sidebar-nav">
          {isAuthenticated && (
            <>
              {canViewStaff && (
                <button
                  ref={refs.staff}
                  onClick={() => toggleMenu('staff')}
                  aria-haspopup="menu"
                  aria-expanded={menus.staff.isOpen}
                  className={`sidebar-link${active.staff || menus.staff.isOpen ? ' active' : ''}`}
                >
                  <span className="sidebar-link-icon"><FontAwesomeIcon icon={faClock} /></span>
                  <span>Staff</span>
                </button>
              )}

              {canViewYouth && (
                <button
                  onClick={() => go('/youth/profiles')}
                  className={`sidebar-link${active.youth ? ' active' : ''}`}
                >
                  <span className="sidebar-link-icon"><FontAwesomeIcon icon={faUsers} /></span>
                  <span>Youth</span>
                </button>
              )}

              {canViewProgramming && (
                <button
                  ref={refs.programming}
                  onClick={() => toggleMenu('programming')}
                  aria-haspopup="menu"
                  aria-expanded={menus.programming.isOpen}
                  className={`sidebar-link${active.programming || menus.programming.isOpen ? ' active' : ''}`}
                >
                  <span className="sidebar-link-icon"><FontAwesomeIcon icon={faBookOpen} /></span>
                  <span>Programming</span>
                </button>
              )}

              {canViewLeads && (
                <button
                  ref={refs.leads}
                  onClick={() => toggleMenu('leads')}
                  aria-haspopup="menu"
                  aria-expanded={menus.leads.isOpen}
                  className={`sidebar-link${active.leads || menus.leads.isOpen ? ' active' : ''}`}
                >
                  <span className="sidebar-link-icon"><FontAwesomeIcon icon={faBullhorn} /></span>
                  <span>Leads</span>
                </button>
              )}

              {canManageHomepage && (
                <button
                  onClick={() => go('/homepage/images')}
                  className={`sidebar-link${active.homepage ? ' active' : ''}`}
                >
                  <span className="sidebar-link-icon"><FontAwesomeIcon icon={faHouse} /></span>
                  <span>Homepage</span>
                </button>
              )}

              <button
                onClick={() => go('/settings/account')}
                className={`sidebar-link${active.settings ? ' active' : ''}`}
              >
                <span className="sidebar-link-icon"><FontAwesomeIcon icon={faGear} /></span>
                <span className="sidebar-link-label">Settings</span>
              </button>

              {canManageUsers && (
                <button
                  ref={refs.admin}
                  onClick={() => toggleMenu('admin')}
                  aria-haspopup="menu"
                  aria-expanded={menus.admin.isOpen}
                  className={`sidebar-link${active.admin || menus.admin.isOpen ? ' active' : ''}`}
                >
                  <span className="sidebar-link-icon"><FontAwesomeIcon icon={faShieldHalved} /></span>
                  <span>Admin</span>
                </button>
              )}
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          {isAuthenticated ? (
            <button onClick={signOut} className="sidebar-logout">
              <FontAwesomeIcon icon={faRightFromBracket} />
              <span role={logoutFailed ? 'alert' : undefined}>{logoutFailed ? 'Logout failed. Try again' : 'Logout'}</span>
            </button>
          ) : (
            <button onClick={() => go('/login')} className="sidebar-link">
              Login
            </button>
          )}
        </div>
      </aside>

      {canViewLeads && menus.leads.position && (
        <FloatingMenuPanel
          menuRef={menus.leads.menuRef}
          position={menus.leads.position}
          onClose={menus.leads.close}
          className="settings-flyout"
        >
          <button
            role="menuitem"
            onClick={() => go('/leads/external')}
            className={`settings-flyout-item${isActive('/leads/external') ? ' active' : ''}`}
          >
            External Leads
          </button>
          <button
            role="menuitem"
            onClick={() => go('/leads/internal')}
            className={`settings-flyout-item${isActive('/leads/internal') ? ' active' : ''}`}
          >
            Internal Leads
          </button>
        </FloatingMenuPanel>
      )}

      {canViewStaff && menus.staff.position && (
        <FloatingMenuPanel
          menuRef={menus.staff.menuRef}
          position={menus.staff.position}
          onClose={menus.staff.close}
          className="settings-flyout"
        >
          {canViewHours && (
            <button
              role="menuitem"
              onClick={() => go('/staff/hours')}
              className={`settings-flyout-item${isActive('/staff/hours') ? ' active' : ''}`}
            >
              Hours
            </button>
          )}
          {canViewTasks && (
            <button
              role="menuitem"
              onClick={() => go('/staff/tasks')}
              className={`settings-flyout-item${isActive('/staff/tasks') ? ' active' : ''}`}
            >
              Tasks
            </button>
          )}
        </FloatingMenuPanel>
      )}

      {canViewProgramming && menus.programming.position && (
        <FloatingMenuPanel
          menuRef={menus.programming.menuRef}
          position={menus.programming.position}
          onClose={menus.programming.close}
          className="settings-flyout"
        >
          {canViewPrograms && (
            <button
              role="menuitem"
              onClick={() => go('/programming/programs')}
              className={`settings-flyout-item${isActive('/programming/programs') ? ' active' : ''}`}
            >
              Programs
            </button>
          )}
          {canViewSessions && (
            <button
              role="menuitem"
              onClick={() => go('/programming/sessions')}
              className={`settings-flyout-item${isActive('/programming/sessions') ? ' active' : ''}`}
            >
              Sessions
            </button>
          )}
        </FloatingMenuPanel>
      )}

      {/* Admin flyout — portalled via FloatingMenuPanel */}
      {canManageUsers && menus.admin.position && (
        <FloatingMenuPanel
          menuRef={menus.admin.menuRef}
          position={menus.admin.position}
          onClose={menus.admin.close}
          className="settings-flyout"
        >
          <button
            role="menuitem"
            onClick={() => go('/admin/users')}
            className={`settings-flyout-item${isActive('/admin/users') ? ' active' : ''}`}
          >
            Users
          </button>
        </FloatingMenuPanel>
      )}
    </>
  );
}
