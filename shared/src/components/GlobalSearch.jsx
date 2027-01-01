import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { Search, BookOpen, Users, FolderOpen, ArrowRight, Command } from '../icons';

export default function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);
  const previousFocusRef = useRef(null);
  const navigate = useNavigate();
  const { data, getActiveCourses, getActiveSections } = useData();

  // Ctrl+K to toggle
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        if (!open) previousFocusRef.current = document.activeElement;
        setOpen(o => !o);
        setQuery('');
        setSelectedIndex(0);
      }
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open]);

  // Custom event for button trigger
  useEffect(() => {
    const handler = () => {
      previousFocusRef.current = document.activeElement;
      setOpen(true);
      setQuery('');
      setSelectedIndex(0);
    };
    document.addEventListener('open-global-search', handler);
    return () => document.removeEventListener('open-global-search', handler);
  }, []);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
    if (previousFocusRef.current instanceof HTMLElement && document.contains(previousFocusRef.current)) {
      previousFocusRef.current.focus();
    }
  }, [open]);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.trim().toLowerCase();
    const items = [];

    // Pages
    const pages = [
      { label: 'Dashboard', path: '/dashboard', sub: 'Home page' },
      { label: 'Courses', path: '/courses', sub: 'Manage courses' },
      { label: 'Students', path: '/students', sub: 'All students' },
      { label: 'Grading', path: '/grading', sub: 'Grade management' },
      { label: 'Academic Years', path: '/academic-years', sub: 'Semesters and dates' },
      { label: 'Student Grades', path: '/student-grades', sub: 'View grades' },
      { label: 'Analytics', path: '/student-analytics', sub: 'Student monitoring' },
      { label: 'Class Record', path: '/class-record', sub: 'Class record export' },
      { label: 'Compare Sections', path: '/section-comparison', sub: 'Compare performance' },
      { label: 'My Schedule', path: '/my-schedule', sub: 'Teaching schedule' },
      { label: 'Activity Log', path: '/activity-log', sub: 'Account activity' },
      { label: 'Recycle Bin', path: '/recycle-bin', sub: 'Restore deleted items (30 days)' },
      { label: 'View Profile', path: '/profile', sub: 'Account & interactive faculty badge' },
      { label: 'Grading Setup', path: '/grading-settings', sub: 'Grading systems' },
      { label: 'Authorized Users', path: '/allowed-users', sub: 'Account access' },
      { label: 'Import / Export', path: '/import-export', sub: 'Backup data' },
    ];
    pages.filter(p => p.label.toLowerCase().includes(q)).forEach(p => {
      items.push({ type: 'page', icon: Search, ...p });
    });

    // Active Courses only
    const activeCourses = getActiveCourses();
    const activeSections = getActiveSections();
    const activeSectionIds = new Set(activeSections.map((sec) => sec.id));

    activeCourses.filter(c => `${c.name || ''} ${c.code || ''}`.toLowerCase().includes(q)).slice(0, 5).forEach(c => {
      items.push({ type: 'course', icon: BookOpen, label: c.name, sub: c.description || 'Course', path: `/courses/${c.id}/sections` });
    });

    // Active Sections only
    activeSections.filter(s => `${s.name || ''}`.toLowerCase().includes(q)).slice(0, 5).forEach(s => {
      const course = activeCourses.find(c => c.id === s.courseId) || data.courses.find(c => c.id === s.courseId);
      items.push({ type: 'section', icon: FolderOpen, label: s.name, sub: course?.name || 'Section', path: `/grading/${s.id}` });
    });

    // Students in active sections only
    data.students.filter(s =>
      activeSectionIds.has(s.sectionId) &&
      `${s.firstName || ''} ${s.lastName || ''} ${s.studentNumber || ''} ${s.email || ''}`.toLowerCase().includes(q)
    ).slice(0, 10).forEach(s => {
      const section = activeSections.find(sec => sec.id === s.sectionId);
      items.push({ type: 'student', icon: Users, label: `${s.lastName}, ${s.firstName}`, sub: section?.name || 'Student', path: `/student-grades/${s.id}` });
    });

    return items.slice(0, 20);
  }, [query, data, getActiveCourses, getActiveSections]);

  const handleSelect = (result) => {
    if (!result?.path) return;
    // Close first so the overlay cannot consume or visually hide the route change.
    setOpen(false);
    setQuery('');
    setSelectedIndex(0);
    navigate(result.path);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(i => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      handleSelect(results[selectedIndex]);
    } else if (e.key === 'Home' && results.length > 0) {
      e.preventDefault();
      setSelectedIndex(0);
    } else if (e.key === 'End' && results.length > 0) {
      e.preventDefault();
      setSelectedIndex(results.length - 1);
    }
  };

  const TYPE_LABELS = {
    page: 'Page',
    course: 'Course',
    section: 'Section',
    student: 'Student',
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[115] flex items-start justify-center px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Global search"
    >
      <div
        className="modal-backdrop fixed inset-0 animate-backdrop-in"
        onClick={() => setOpen(false)}
      />
      <div
        className="modal-surface relative z-10 w-full max-w-xl overflow-hidden rounded-[20px] animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--line)' }}>
          <Search className="h-5 w-5 shrink-0" style={{ color: 'var(--brand)' }} />
          <input
            ref={inputRef}
            type="text"
            role="searchbox"
            aria-label="Search students, courses, sections, and pages"
            className="flex-1 bg-transparent text-[15px] outline-none"
            style={{ color: 'var(--ink)' }}
            placeholder="Search students, courses, sections, pages..."
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
            onKeyDown={handleKeyDown}
          />
          <kbd
            className="hidden items-center rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline-flex"
            style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
          >
            ESC
          </kbd>
        </div>

        {/* Results */}
        {query.trim() ? (
          <div className="max-h-80 overflow-y-auto p-2" role="listbox" aria-label="Search results">
            {results.length === 0 ? (
              <div className="py-12 text-center">
                <div
                  className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full"
                  style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
                >
                  <Search className="h-5 w-5" />
                </div>
                <p className="text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>
                  No matches for &ldquo;{query}&rdquo;
                </p>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--muted)' }}>
                  Try searching by student last name, course name, or page.
                </p>
              </div>
            ) : (
              results.map((result, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    type="button"
                    key={idx}
                    className="group flex w-full items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-left transition-colors duration-150"
                    style={{
                      backgroundColor: isSelected ? 'var(--brand-tint)' : 'transparent',
                    }}
                    onClick={() => handleSelect(result)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                      style={{
                        backgroundColor: isSelected ? 'var(--surface)' : 'var(--tint-soft)',
                        color: isSelected ? 'var(--brand)' : 'var(--muted)',
                      }}
                    >
                      <result.icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-[14px] font-semibold"
                        style={{ color: isSelected ? 'var(--brand-ink)' : 'var(--ink)' }}
                      >
                        {result.label}
                      </p>
                      <p className="truncate text-[12px]" style={{ color: 'var(--muted)' }}>
                        {result.sub}
                      </p>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                      style={{
                        backgroundColor: isSelected ? 'var(--surface)' : 'var(--tint-soft)',
                        color: isSelected ? 'var(--brand-ink)' : 'var(--muted)',
                      }}
                    >
                      {TYPE_LABELS[result.type] || result.type}
                    </span>
                    {isSelected && <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--brand)' }} />}
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="p-8 text-center">
            <div
              className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
            >
              <Command className="h-6 w-6" />
            </div>
            <p className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
              Quick Search
            </p>
            <p className="mt-1 text-[13px]" style={{ color: 'var(--muted)' }}>
              Jump straight to any course, section, student, or page
            </p>
            <div className="mt-6 flex justify-center gap-5 text-[12px]" style={{ color: 'var(--muted)' }}>
              <span className="flex items-center gap-1.5">
                <kbd className="rounded-full px-2 py-0.5 text-[11px]" style={{ backgroundColor: 'var(--tint-soft)' }}>↑↓</kbd>
                Navigate
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="rounded-full px-2 py-0.5 text-[11px]" style={{ backgroundColor: 'var(--tint-soft)' }}>↵</kbd>
                Open
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="rounded-full px-2 py-0.5 text-[11px]" style={{ backgroundColor: 'var(--tint-soft)' }}>Esc</kbd>
                Close
              </span>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

