import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  LayoutDashboard, BookOpen, Users, ClipboardList,
  Download, GraduationCap, Menu, X, Moon, Sun, Search, FileSpreadsheet, Calendar, CalendarClock,
  PanelLeftClose, PanelLeft, History, GitCompareArrows, TrendingUp, ChevronDown, Trophy,
  RefreshCw, RotateCcw, Settings, SlidersHorizontal, CircleHelp, Trash2, User, Laptop2, Sparkles,
} from '../icons';
import { isDesktopApp } from '../utils/desktopStorage';
import { useState, useEffect, useRef } from 'react';
import GlobalSearch from './GlobalSearch';
import Chatbot from './Chatbot';
import KeyboardShortcuts from './KeyboardShortcuts';
import RefreshDataButton from './RefreshDataButton';
import LegalNotices from './LegalNotices';
import OnboardingWalkthrough from './OnboardingWalkthrough';
import PixelStyleSwitcher from './PixelStyleSwitcher';
import { computerName, isWindows } from '../utils/platform';

const navGroups = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    ],
  },
  {
    label: 'Plan',
    items: [
      { to: '/academic-years', icon: Calendar, label: 'Academic Years' },
      { to: '/courses', icon: BookOpen, label: 'Courses' },
      { to: '/students', icon: Users, label: 'Students' },
    ],
  },
  {
    label: 'Teach',
    items: [
      { to: '/grading', icon: ClipboardList, label: 'Grading' },
      { to: '/student-grades', icon: GraduationCap, label: 'Student Grades' },
    ],
  },
  {
    label: 'Review',
    items: [
      { to: '/student-analytics', icon: TrendingUp, label: 'Analytics' },
      { to: '/leaderboard', icon: Trophy, label: 'Leaderboard' },
      { to: '/class-record', icon: FileSpreadsheet, label: 'Class Record' },
      { to: '/section-comparison', icon: GitCompareArrows, label: 'Compare Sections' },
    ],
  },
  {
    label: 'Tools',
    items: [
      { to: '/my-schedule', icon: CalendarClock, label: 'My Schedule' },
      { to: '/activity-log', icon: History, label: 'Activity Log' },
      { to: '/recycle-bin', icon: Trash2, label: 'Recycle Bin', showTrashBadge: true },
      { to: '/import-export', icon: Download, label: 'Import / Export' },
    ],
  },
  {
    label: 'Settings',
    items: [
      { to: '/profile', icon: User, label: 'My Profile' },
      { to: '/grading-settings', icon: SlidersHorizontal, label: 'Grading Setup' },
    ],
  },
];

const mobilePillItems = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Home' },
  { to: '/courses', icon: BookOpen, label: 'Courses' },
  { to: '/grading', icon: ClipboardList, label: 'Grading' },
  { to: '/my-schedule', icon: CalendarClock, label: 'Schedule' },
];

function LocalSaveIndicator({ syncStatus }) {
  const isBusy = syncStatus === 'saving';
  if (syncStatus === 'error') {
    return (
      <div className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-100" role="alert" title="The last change could not be saved to disk.">
        <span className="h-2 w-2 rounded-full bg-red-600" />
        <span>Not saved</span>
      </div>
    );
  }
  return (
    <div
      className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
      style={{
        backgroundColor: isBusy ? 'var(--brand-tint)' : 'var(--surface)',
        color: isBusy ? 'var(--brand-ink)' : 'var(--muted)',
        boxShadow: 'var(--shadow-card)',
      }}
      role="status"
      aria-live="polite"
      aria-label={isBusy ? `Saving to ${computerName}` : `Saved on ${computerName}`}
      title={`100% Offline-First: Saved automatically on your ${computerName}`}
    >
      {isBusy ? (
        <>
          <RefreshCw className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--brand)' }} />
          <span className="hidden sm:inline">Saving</span>
        </>
      ) : (
        <>
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--brand)' }} />
          <span className="hidden sm:inline">Saved on {computerName}</span>
        </>
      )}
    </div>
  );
}

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const [profileOverride, setProfileOverride] = useState(null);
  const {
    syncStatus,
    getActiveCourses,
    getActiveSections,
    getActiveStudents,
    undo,
    redo,
    canUndo,
    canRedo,
    lastUndoLabel,
    lastRedoLabel,
    recycleBin,
  } = useData();
  const { user, isMasterAdmin } = useAuth();
  const isMacDesktop = isDesktopApp() && window.esimsDesktop?.platform === 'darwin';
  const { dark, toggle } = useTheme();
  const location = useLocation();
  const profileRef = useRef(null);

  const activeCoursesCount = getActiveCourses().length;
  const activeSectionsCount = getActiveSections().length;
  const activeStudentsCount = getActiveStudents().length;
  const trashCount = (recycleBin || []).length;

  useEffect(() => {
    const syncPrefs = () => {
      if (!user?.id) {
        setProfileOverride(null);
        return;
      }
      try {
        const raw = localStorage.getItem(`esims_profile_prefs_${user.id}`);
        setProfileOverride(raw ? JSON.parse(raw) : null);
      } catch {
        setProfileOverride(null);
      }
    };
    syncPrefs();
    window.addEventListener('esims-profile-updated', syncPrefs);
    return () => window.removeEventListener('esims-profile-updated', syncPrefs);
  }, [user?.id]);

  const effectiveAvatarUrl = profileOverride?.customAvatar || user?.avatar || null;
  const effectiveDisplayName = profileOverride?.displayName || user?.name || 'User';
  const showUserAvatar = Boolean(effectiveAvatarUrl) && failedAvatarUrl !== effectiveAvatarUrl;

  useEffect(() => {
    const handleClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Global Undo (Ctrl/⌘+Z) and Redo (Ctrl/⌘+Shift+Z or Ctrl+Y) shortcuts
  useEffect(() => {
    const handleUndoRedoKeys = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const target = e.target;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (!canUndo) return;
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) {
        if (!canRedo) return;
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleUndoRedoKeys);
    return () => window.removeEventListener('keydown', handleUndoRedoKeys);
  }, [canUndo, canRedo, undo, redo]);

  const openSearch = () => {
    document.dispatchEvent(new CustomEvent('open-global-search'));
  };

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: 'var(--canvas)', color: 'var(--ink)' }}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-[12px] focus:px-4 focus:py-3 focus:text-sm focus:font-semibold"
        style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)', boxShadow: 'var(--shadow-float)' }}
      >
        Skip to main content
      </a>

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-40 lg:hidden animate-backdrop-in"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Persistent Desktop / Drawer Sidebar (248px) */}
      <aside
        id="application-sidebar"
        aria-label="Application sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex h-screen flex-col transition-all duration-300 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } w-[264px] ${collapsed ? 'lg:w-[76px]' : 'lg:w-[248px]'}`}
        style={{
          backgroundColor: 'var(--surface)',
          borderRight: '1px solid var(--line)',
        }}
      >
        {/* macOS traffic lights drag strip */}
        {isMacDesktop && <div className="macos-drag h-8 shrink-0" />}

        {/* Brand Header */}
        <div
          className={`flex h-16 shrink-0 items-center ${collapsed ? 'justify-center px-3' : 'justify-between px-4'}`}
          style={{ borderBottom: '1px solid var(--line)' }}
        >
          <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : ''}`}>
            {collapsed ? (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="group flex h-10 w-10 items-center justify-center rounded-[12px] transition-transform active:scale-95"
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <img
                  src="/esims-icon.png?v=4"
                  alt="eSIMS"
                  className="h-8 w-8 rounded-[10px] object-contain transition-transform group-hover:scale-105"
                />
              </button>
            ) : (
              <>
                <div className="h-9 w-9 overflow-hidden rounded-[12px]" style={{ boxShadow: 'var(--shadow-card)' }}>
                  <img src="/esims-icon.png?v=4" alt="eSIMS Logo" className="h-full w-full object-contain" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-[16px] font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
                    eSIMS
                  </h1>
                  <p className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
                    Academic Workspace
                  </p>
                </div>
              </>
            )}
          </div>

          {!collapsed && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="hidden h-8 w-8 items-center justify-center rounded-[10px] transition-colors lg:flex"
                style={{ color: 'var(--muted)' }}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-[10px] lg:hidden"
                style={{ color: 'var(--muted)' }}
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Navigation Groups */}
        <nav
          aria-label="Primary navigation"
          className={`sidebar-scroll min-h-0 flex-1 space-y-5 overflow-y-auto py-4 ${collapsed ? 'px-2.5' : 'px-3'}`}
        >
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((item) => !item.adminOnly || isMasterAdmin);
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.label}>
                {!collapsed ? (
                  <p className="eyebrow mb-1.5 px-2.5">{group.label}</p>
                ) : (
                  <div className="mx-2 mb-2.5" style={{ borderTop: '1px solid var(--line)' }} />
                )}
                <div className="space-y-0.5">
                  {visibleItems.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `group flex h-10 items-center ${collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'} rounded-[12px] text-[14px] transition-colors duration-150 ${
                          isActive ? 'font-semibold' : 'font-medium'
                        }`
                      }
                      style={({ isActive }) => ({
                        backgroundColor: isActive ? 'var(--brand-tint)' : 'transparent',
                        color: isActive ? 'var(--brand-ink)' : 'var(--muted)',
                      })}
                      end={item.to === '/'}
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon
                            className="h-[18px] w-[18px] shrink-0 transition-transform duration-150"
                            style={{ color: isActive ? 'var(--brand)' : 'currentColor' }}
                          />
                          {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                          {!collapsed && item.showTrashBadge && trashCount > 0 && (
                            <span
                              className="rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none"
                              style={{
                                backgroundColor: isActive ? 'var(--surface)' : 'var(--tint-soft)',
                                color: isActive ? 'var(--brand-ink)' : 'var(--muted)',
                              }}
                            >
                              {trashCount}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Pinned Access-Card Footer */}
        <div className={`shrink-0 ${collapsed ? 'p-2.5' : 'p-3'}`} style={{ borderTop: '1px solid var(--line)' }}>
          {!collapsed && (
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-[14px] px-2.5 py-2 md:hidden" style={{ backgroundColor: 'var(--tint-soft)' }}>
              <span className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                Icons &amp; Refresh
              </span>
              <div className="flex items-center gap-1.5">
                <RefreshDataButton />
                <PixelStyleSwitcher />
              </div>
            </div>
          )}
          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex h-10 w-full items-center justify-center rounded-[12px] transition-colors"
              style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          ) : (
            <div className="rounded-[16px] p-3" style={{ backgroundColor: 'var(--tint-soft)' }}>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-[10px] py-1.5" style={{ backgroundColor: 'var(--surface)' }}>
                  <p className="font-mono-num text-[13px] font-bold leading-none" style={{ color: 'var(--ink)' }}>
                    {activeCoursesCount}
                  </p>
                  <p className="mt-1 text-[10px] font-medium" style={{ color: 'var(--muted)' }}>
                    Courses
                  </p>
                </div>
                <div className="rounded-[10px] py-1.5" style={{ backgroundColor: 'var(--surface)' }}>
                  <p className="font-mono-num text-[13px] font-bold leading-none" style={{ color: 'var(--ink)' }}>
                    {activeSectionsCount}
                  </p>
                  <p className="mt-1 text-[10px] font-medium" style={{ color: 'var(--muted)' }}>
                    Active
                  </p>
                </div>
                <div className="rounded-[10px] py-1.5" style={{ backgroundColor: 'var(--surface)' }}>
                  <p className="font-mono-num text-[13px] font-bold leading-none" style={{ color: 'var(--ink)' }}>
                    {activeStudentsCount}
                  </p>
                  <p className="mt-1 text-[10px] font-medium" style={{ color: 'var(--muted)' }}>
                    Learners
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className={`flex min-w-0 flex-1 flex-col lg:min-h-screen ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[248px]'}`}>
        {/* Sticky Tinted Topbar */}
        <header
          className={`sticky top-0 z-30 backdrop-blur-md ${isMacDesktop ? 'macos-drag' : ''}`}
          style={{
            backgroundColor: 'color-mix(in srgb, var(--canvas) 84%, transparent)',
            borderBottom: '1px solid var(--line)',
          }}
        >
          <div className="mx-auto flex h-14 sm:h-16 max-w-[1360px] items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 lg:px-6">
            {/* Left: Mobile brand + Search button/pill */}
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <div className="flex shrink-0 items-center gap-2 lg:hidden">
                <img src="/esims-icon.png?v=4" alt="eSIMS" className="h-7 w-7 sm:h-8 sm:w-8 rounded-[9px] object-contain" />
                <span className="text-[15px] sm:text-base font-bold tracking-tight" style={{ fontFamily: "'Inter Tight', sans-serif", color: 'var(--ink)' }}>
                  eSIMS
                </span>
              </div>

              {/* Compact icon button on phones, full search pill on sm+ */}
              <button
                type="button"
                onClick={openSearch}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] transition-shadow hover:shadow-md sm:h-10 sm:w-auto sm:max-w-sm sm:flex-1 sm:justify-start sm:gap-2.5 sm:px-3.5 sm:text-left cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  color: 'var(--muted)',
                  boxShadow: 'var(--shadow-card)',
                }}
                aria-label="Search the workspace"
                title={`Search workspace (${isWindows ? 'Ctrl+K' : '⌘K'})`}
              >
                <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--muted)' }} />
                <span className="hidden truncate sm:inline">Search students, sections...</span>
                <kbd
                  className="ml-auto hidden rounded-full px-2 py-0.5 text-[10px] font-semibold md:inline-flex"
                  style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
                >
                  {isWindows ? 'Ctrl K' : '⌘K'}
                </kbd>
              </button>
            </div>

            {/* Right controls */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 md:gap-2">
              {/* Compact Undo / Redo Pill */}
              <div
                className="flex h-9 sm:h-10 items-center rounded-full p-0.5"
                style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                role="group"
                aria-label="Undo and redo"
              >
                <button
                  type="button"
                  onClick={() => undo()}
                  disabled={!canUndo}
                  className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--tint-soft)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                  title={canUndo ? `Undo: ${lastUndoLabel} (${isWindows ? 'Ctrl+Z' : '⌘Z'})` : `Nothing to undo (${isWindows ? 'Ctrl+Z' : '⌘Z'})`}
                  aria-label={canUndo ? `Undo ${lastUndoLabel}` : 'Undo'}
                >
                  <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </button>
                <span className="h-3.5 sm:h-4 w-px" style={{ backgroundColor: 'var(--line)' }} />
                <button
                  type="button"
                  onClick={() => redo()}
                  disabled={!canRedo}
                  className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--tint-soft)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                  title={canRedo ? `Redo: ${lastRedoLabel} (${isWindows ? 'Ctrl+Y' : '⌘⇧Z'})` : `Nothing to redo (${isWindows ? 'Ctrl+Y' : '⌘⇧Z'})`}
                  aria-label={canRedo ? `Redo ${lastRedoLabel}` : 'Redo'}
                >
                  <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4 scale-x-[-1]" />
                </button>
              </div>

              <div className="hidden xs:flex sm:flex">
                <LocalSaveIndicator syncStatus={syncStatus} />
              </div>

              <div className="hidden md:flex items-center gap-1.5">
                <RefreshDataButton />
                <PixelStyleSwitcher />
              </div>

              <button
                type="button"
                onClick={() => document.dispatchEvent(new CustomEvent('open-onboarding'))}
                className="hidden h-10 w-10 items-center justify-center rounded-full transition-colors lg:flex cursor-pointer"
                style={{ backgroundColor: 'var(--surface)', color: 'var(--muted)', boxShadow: 'var(--shadow-card)' }}
                title="Open setup guide"
                aria-label="Open setup guide"
              >
                <CircleHelp className="h-4 w-4" />
              </button>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggle}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full transition-colors cursor-pointer"
                style={{ backgroundColor: 'var(--surface)', color: 'var(--muted)', boxShadow: 'var(--shadow-card)' }}
                title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {/* Profile Pill & Dropdown */}
              {user && (
                <div className="relative" ref={profileRef}>
                  <button
                    type="button"
                    onClick={() => setProfileOpen((prev) => !prev)}
                    className="flex h-9 sm:h-10 items-center gap-1.5 sm:gap-2 rounded-full pl-1 pr-2 sm:pr-2.5 transition-shadow hover:shadow-md cursor-pointer"
                    style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                    aria-label="User menu"
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                  >
                    {showUserAvatar ? (
                      <img
                        src={effectiveAvatarUrl}
                        alt={effectiveDisplayName}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedAvatarUrl(effectiveAvatarUrl)}
                        className="h-7 w-7 sm:h-8 sm:w-8 rounded-full object-cover object-center"
                      />
                    ) : (
                      <div
                        className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: 'var(--brand)' }}
                      >
                        {effectiveDisplayName?.charAt(0).toUpperCase() || 'U'}
                      </div>
                    )}
                    <div className="hidden text-left md:block">
                      <p className="max-w-[110px] truncate text-[12px] font-semibold leading-tight" style={{ color: 'var(--ink)' }}>
                        {effectiveDisplayName}
                      </p>
                      <p className="text-[10px] font-medium leading-tight" style={{ color: 'var(--muted)' }}>
                        Offline Local
                      </p>
                    </div>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${profileOpen ? 'rotate-180' : ''}`}
                      style={{ color: 'var(--muted)' }}
                    />
                  </button>

                  {profileOpen && (
                    <div
                      role="menu"
                      className="modal-surface animate-dropdown-in absolute right-0 z-50 mt-2 w-[min(18rem,calc(100vw-1.5rem))] origin-top-right rounded-[16px] p-1.5"
                    >
                      {/* Access-card identity header */}
                      <div className="rounded-[12px] px-3 py-3" style={{ backgroundColor: 'var(--tint-soft)' }}>
                        <div className="flex items-center gap-2.5">
                          {showUserAvatar ? (
                            <img
                              src={effectiveAvatarUrl}
                              alt={effectiveDisplayName}
                              referrerPolicy="no-referrer"
                              onError={() => setFailedAvatarUrl(effectiveAvatarUrl)}
                              className="h-10 w-10 rounded-full object-cover object-center"
                            />
                          ) : (
                            <div
                              className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
                              style={{ backgroundColor: 'var(--brand)' }}
                            >
                              {effectiveDisplayName?.charAt(0).toUpperCase() || 'U'}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>
                              {effectiveDisplayName}
                            </p>
                            <p className="truncate text-[12px]" style={{ color: 'var(--muted)' }}>
                              {user.email}
                            </p>
                          </div>
                        </div>
                        <span
                          className="mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                          style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                        >
                          <Laptop2 className="h-3 w-3" /> 100% Offline Local Workspace
                        </span>
                      </div>

                      <div className="mt-1 space-y-0.5 py-1">
                        <NavLink
                          to="/profile"
                          className="flex items-center gap-2.5 rounded-[12px] px-3 py-2 text-[13px] font-semibold transition-colors hover:bg-[var(--brand-tint)]"
                          style={{ color: 'var(--ink)' }}
                          onClick={() => setProfileOpen(false)}
                        >
                          <User className="h-4 w-4" style={{ color: 'var(--brand)' }} />
                          <span>View Profile</span>
                        </NavLink>
                        <NavLink
                          to="/import-export"
                          className="flex items-center gap-2.5 rounded-[12px] px-3 py-2 text-[13px] font-medium transition-colors hover:bg-[var(--tint-soft)]"
                          style={{ color: 'var(--ink)' }}
                          onClick={() => setProfileOpen(false)}
                        >
                          <Settings className="h-4 w-4" style={{ color: 'var(--muted)' }} />
                          <span>Storage &amp; Backups</span>
                        </NavLink>
                        <NavLink
                          to="/activity-log"
                          className="flex items-center gap-2.5 rounded-[12px] px-3 py-2 text-[13px] font-medium transition-colors hover:bg-[var(--tint-soft)]"
                          style={{ color: 'var(--ink)' }}
                          onClick={() => setProfileOpen(false)}
                        >
                          <History className="h-4 w-4" style={{ color: 'var(--muted)' }} />
                          <span>Activity Log</span>
                        </NavLink>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content — persists shell, transitions only inner content */}
        <main id="main-content" className="min-h-0 flex-1 overflow-x-hidden px-3.5 py-4 pb-28 sm:px-5 sm:py-6 lg:px-7 lg:py-7 lg:pb-10">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>

        {/* Subtle Editorial Footer */}
        <footer
          className="hidden shrink-0 px-6 py-4 lg:block"
          style={{ borderTop: '1px solid var(--line)' }}
        >
          <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-3 text-[12px] sm:flex-row" style={{ color: 'var(--muted)' }}>
            <p>
              © {new Date().getFullYear()} eSIMS · Built by{' '}
              <a
                href="https://b0urbonn.github.io"
                target="_blank"
                rel="noreferrer"
                className="font-semibold hover:underline"
                style={{ color: 'var(--ink)' }}
              >
                Raphael Dale Ogbac
              </a>
            </p>
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <LegalNotices compact />
              <p className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--brand)' }}>
                  <Laptop2 className="h-3.5 w-3.5" />
                  100% Local-First · Offline on {computerName}
                </span>
              </p>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Floating Bottom Pill Nav (active = black pill, safe-area aware) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-0.5 sm:gap-1 rounded-full p-1.5 backdrop-blur-xl lg:hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)',
          boxShadow: 'var(--shadow-float)',
          border: '1px solid var(--line)',
        }}
      >
        {mobilePillItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex min-h-[42px] items-center gap-1.5 rounded-full px-3 sm:px-3.5 text-[12px] font-semibold transition-all duration-150 whitespace-nowrap ${
                isActive
                  ? 'bg-[#101613] text-white dark:bg-[#22C55E] dark:text-[#07140c]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className="h-4 w-4 shrink-0" />
                <span className={isActive ? 'inline' : 'hidden sm:inline'}>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="flex min-h-[42px] items-center gap-1.5 rounded-full px-3 sm:px-3.5 text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
          style={{ color: 'var(--muted)' }}
          aria-label="Open full menu"
          aria-expanded={sidebarOpen}
          aria-controls="application-sidebar"
        >
          <Menu className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">More</span>
        </button>
      </nav>

      <GlobalSearch />
      {/* The assistant runs on Apple Intelligence, which Windows does not have. */}
      {!isWindows && <Chatbot />}
      <KeyboardShortcuts />
      <OnboardingWalkthrough user={user} />
    </div>
  );
}
