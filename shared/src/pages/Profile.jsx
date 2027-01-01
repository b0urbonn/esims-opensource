import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../components/Toast';
import Modal from '../components/Modal';
import { BadgeStrap } from '../components/ui/BadgeStrap';
import {
  BookOpen,
  CalendarClock,
  Camera,
  ClipboardList,
  Edit2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  Laptop2,
  Settings,
  TrendingUp,
  Users,
} from '../icons';
import { computerName } from '../utils/platform';

function getInitials(name, email) {
  const source = (name || email || 'ES').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function deriveDefaultBadgeId(user) {
  if (!user?.id) return 'ESM-000042';
  const digits = String(user.id).replace(/[^0-9]/g, '');
  const code = (digits.slice(0, 6) || String(user.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6)).toUpperCase().padStart(6, '0');
  return `ESM-${code}`;
}

function loadProfilePrefs(userId) {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(`esims_profile_prefs_${userId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function toDateKey(dateLike) {
  if (!dateLike) return null;
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const SECTION_PALETTE = [
  { icon: BookOpen, color: '#0AA64F', tint: 'rgba(10, 166, 79, 0.14)' },
  { icon: ClipboardList, color: '#D97706', tint: 'rgba(217, 119, 6, 0.14)' },
  { icon: GraduationCap, color: '#2563EB', tint: 'rgba(37, 99, 235, 0.14)' },
  { icon: Users, color: '#7C3AED', tint: 'rgba(124, 58, 237, 0.14)' },
  { icon: FileSpreadsheet, color: '#0D9488', tint: 'rgba(13, 148, 136, 0.14)' },
  { icon: TrendingUp, color: '#EA580C', tint: 'rgba(234, 88, 12, 0.14)' },
];

export default function Profile() {
  const { user } = useAuth();
  const {
    data,
    getActiveCourses,
    getActiveSections,
    getActiveStudents,
  } = useData();
  const { addToast } = useToast();
  const fileInputRef = useRef(null);

  const savedPrefs = useMemo(() => loadProfilePrefs(user?.id), [user?.id]);

  const defaultRoleLabel = 'Faculty';

  const [prefs, setPrefs] = useState(() => ({
    displayName: savedPrefs.displayName || user?.name || 'Faculty Member',
    roleLabel: savedPrefs.roleLabel || defaultRoleLabel,
    badgeId: savedPrefs.badgeId || deriveDefaultBadgeId(user),
    customAvatar: savedPrefs.customAvatar || null,
  }));

  const [showEmail, setShowEmail] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState(prefs);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);

  const activeCourses = getActiveCourses();
  const activeSections = getActiveSections();
  const activeStudents = getActiveStudents();
  const activeSectionIds = useMemo(() => new Set(activeSections.map((s) => s.id)), [activeSections]);

  // Build real Last 4 Weeks (28 days, 7×4 grid) activity heatmap from workspace records
  const activityGrid = useMemo(() => {
    const countsByDay = new Map();
    const bump = (dateVal) => {
      const key = toDateKey(dateVal);
      if (!key) return;
      countsByDay.set(key, (countsByDay.get(key) || 0) + 1);
    };

    (data.activityLog || []).forEach((entry) => bump(entry.timestamp));
    (data.attendanceRecords || []).forEach((rec) => bump(rec.date));
    (data.writtenAssessments || []).forEach((a) => bump(a.date));
    (data.performanceActivities || []).forEach((a) => bump(a.date));
    (data.majorExams || []).forEach((a) => bump(a.date));
    (data.customAssessments || []).forEach((a) => bump(a.date));

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const days = [];
    for (let i = 27; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = toDateKey(d);
      const count = countsByDay.get(key) || 0;
      days.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        count,
      });
    }

    const activeDays = days.filter((d) => d.count > 0).length;
    return { days, activeDays };
  }, [
    data.activityLog,
    data.attendanceRecords,
    data.writtenAssessments,
    data.performanceActivities,
    data.majorExams,
    data.customAssessments,
  ]);

  // Compute completion % per active section (or fallback workspace categories)
  const progressRows = useMemo(() => {
    if (activeSections.length > 0) {
      return activeSections.slice(0, 8).map((section, index) => {
        const course = activeCourses.find((c) => c.id === section.courseId);
        const students = activeStudents.filter((s) => s.sectionId === section.id);
        const assessments = [
          ...(data.writtenAssessments || []).filter((a) => a.sectionId === section.id),
          ...(data.performanceActivities || []).filter((a) => a.sectionId === section.id),
          ...(data.majorExams || []).filter((a) => a.sectionId === section.id),
          ...(data.customAssessments || []).filter((a) => a.sectionId === section.id),
        ];

        const totalSlots = students.length * assessments.length;
        let filledSlots = 0;
        if (totalSlots > 0) {
          const studentSet = new Set(students.map((s) => s.id));
          assessments.forEach((a) => {
            (a.scores || []).forEach((sc) => {
              if (studentSet.has(sc.studentId) && sc.score != null && sc.score !== '') {
                filledSlots += 1;
              }
            });
          });
        }
        const percent = totalSlots > 0 ? Math.round((filledSlots / totalSlots) * 100) : 0;
        const style = SECTION_PALETTE[index % SECTION_PALETTE.length];

        return {
          id: section.id,
          label: section.name,
          sublabel: course?.code || course?.name || '',
          percent,
          to: `/grading/${section.id}`,
          icon: style.icon,
          color: style.color,
          tint: style.tint,
        };
      });
    }

    const countItems = (arr) => (arr || []).filter((i) => activeSectionIds.has(i.sectionId)).length;
    return [
      { id: 'courses', label: 'Courses', percent: activeCourses.length > 0 ? 100 : 0, to: '/courses', ...SECTION_PALETTE[0] },
      { id: 'students', label: 'Roster', percent: activeStudents.length > 0 ? 100 : 0, to: '/students', ...SECTION_PALETTE[1] },
      { id: 'written', label: 'Written', percent: countItems(data.writtenAssessments) > 0 ? 100 : 0, to: '/grading', ...SECTION_PALETTE[2] },
      { id: 'activities', label: 'Activities', percent: countItems(data.performanceActivities) > 0 ? 100 : 0, to: '/grading', ...SECTION_PALETTE[3] },
      { id: 'exams', label: 'Major Exams', percent: countItems(data.majorExams) > 0 ? 100 : 0, to: '/grading', ...SECTION_PALETTE[4] },
      { id: 'schedule', label: 'Schedule', percent: (data.personalSchedules || []).length > 0 ? 100 : 0, to: '/my-schedule', ...SECTION_PALETTE[5] },
    ];
  }, [
    activeSections,
    activeCourses,
    activeStudents,
    activeSectionIds,
    data.writtenAssessments,
    data.performanceActivities,
    data.majorExams,
    data.customAssessments,
    data.personalSchedules,
  ]);

  const averageProgress = useMemo(() => {
    if (progressRows.length === 0) return 0;
    return Math.round(progressRows.reduce((sum, row) => sum + row.percent, 0) / progressRows.length);
  }, [progressRows]);

  const persistPrefs = (nextPrefs) => {
    setPrefs(nextPrefs);
    if (user?.id) {
      try {
        localStorage.setItem(`esims_profile_prefs_${user.id}`, JSON.stringify(nextPrefs));
        window.dispatchEvent(new CustomEvent('esims-profile-updated', { detail: nextPrefs }));
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  const handleOpenEdit = () => {
    setDraft(prefs);
    setEditOpen(true);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    const cleaned = {
      ...prefs,
      displayName: draft.displayName.trim() || user?.name || 'Faculty Member',
      roleLabel: draft.roleLabel.trim() || defaultRoleLabel,
      badgeId: draft.badgeId.trim().toUpperCase() || deriveDefaultBadgeId(user),
    };
    persistPrefs(cleaned);
    setEditOpen(false);
    addToast('Profile updated.', 'success');
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast('Please select an image file.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      addToast('Image must be under 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        persistPrefs({ ...prefs, customAvatar: reader.result });
        addToast('Profile photo updated.', 'success');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const rawAvatarSrc = prefs.customAvatar || user?.avatar || null;
  const showAvatarImg = Boolean(rawAvatarSrc) && failedAvatarUrl !== rawAvatarSrc;
  const initials = getInitials(prefs.displayName, user?.email);

  return (
    <div className="workspace-page pb-12 animate-fade-in">
      {/* Main Clean White Editorial Sheet */}
      <div
        className="rounded-[24px] px-5 pt-0 pb-8 sm:px-8 sm:pb-10"
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        {/* ── TOP SPLIT: FRAMELESS HANGING ACCESS CARD (LEFT) + PROFILE & 4-WEEK HEATMAP (RIGHT) ── */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Left: Frameless Swinging Access Card hanging straight from the top edge */}
          <div className="lg:col-span-4 relative h-[455px] sm:h-[470px]">
            <BadgeStrap
              brand="eSIMS"
              passLabel="ACCESS CARD"
              name={prefs.displayName}
              badgeId={prefs.badgeId}
              roleLabel={prefs.roleLabel}
              metricLeftLabel="STUDENTS"
              metricLeftValue={String(activeStudents.length)}
              metricRightLabel="ACTIVE"
              metricRightValue={`${activityGrid.activeDays} ${activityGrid.activeDays === 1 ? 'day' : 'days'}`}
              domain="esims.app"
              verified
              strapColor="#0AA64F"
              ropeLength={78}
              badgeWidth={248}
            />
          </div>

          {/* Right: Avatar + Display Name + Masked Email + Compact Actions + Last 4 Weeks Grid */}
          <div className="lg:col-span-8 pt-2 lg:pt-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
              {/* Circular Avatar with Camera Trigger */}
              <div className="relative h-20 w-20 shrink-0">
                <div
                  className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)', border: '1px solid var(--line)' }}
                >
                  {showAvatarImg ? (
                    <img
                      src={rawAvatarSrc}
                      alt={prefs.displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedAvatarUrl(rawAvatarSrc)}
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <span className="text-xl font-bold select-none">{initials}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Change profile photo"
                  aria-label="Change profile photo"
                  className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--ink)',
                    color: 'var(--surface)',
                    borderColor: 'var(--surface)',
                  }}
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="sr-only"
                />
              </div>

              {/* Name + Edit Pencil + Blurred/Toggleable Email */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <h1
                    className="truncate text-[26px] font-bold tracking-[-0.03em] sm:text-[32px]"
                    style={{ color: 'var(--ink)' }}
                  >
                    {prefs.displayName}
                  </h1>
                  <button
                    type="button"
                    onClick={handleOpenEdit}
                    title="Edit profile"
                    aria-label="Edit profile"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--tint-soft)] cursor-pointer"
                    style={{ color: 'var(--muted)' }}
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Email with privacy blur toggle */}
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`text-sm transition-all duration-200 select-all ${showEmail ? '' : 'blur-[4px] select-none'}`}
                    style={{ color: 'var(--muted)' }}
                  >
                    {user?.email || 'instructor@esims.app'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowEmail((prev) => !prev)}
                    title={showEmail ? 'Hide email' : 'Reveal email'}
                    aria-label={showEmail ? 'Hide email' : 'Reveal email'}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--tint-soft)] cursor-pointer"
                    style={{ color: 'var(--muted)' }}
                  >
                    {showEmail ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {/* Local-First Desktop Badge Strip */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                  >
                    <Laptop2 className="h-3.5 w-3.5 shrink-0" />
                    <span>100% Offline Local Workspace</span>
                  </span>
                  <span
                    className="font-mono-num inline-flex items-center rounded-full px-2.5 py-1 text-[11px]"
                    style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
                  >
                    Stored on {computerName} &middot; No Cloud Sync
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Clean Action Buttons */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Link to="/grading" className="btn-primary h-9 px-4 text-xs">
                <ClipboardList className="h-3.5 w-3.5" />
                <span>Grading</span>
              </Link>
              <Link to="/my-schedule" className="btn-secondary h-9 px-3.5 text-xs">
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Schedule</span>
              </Link>
              <Link to="/grading-settings" className="btn-secondary h-9 px-3.5 text-xs">
                <Settings className="h-3.5 w-3.5" />
                <span>Settings</span>
              </Link>
            </div>

            {/* LAST 4 WEEKS — 7×4 Activity Heatmap Grid */}
            <div className="mt-7">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
                  Last 4 Weeks
                </span>
                <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                  {activityGrid.activeDays} active {activityGrid.activeDays === 1 ? 'day' : 'days'}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {activityGrid.days.map((day) => {
                  const tileBg =
                    day.count === 0
                      ? 'var(--tint-soft)'
                      : day.count === 1
                        ? 'color-mix(in srgb, var(--brand) 22%, var(--surface))'
                        : day.count <= 3
                          ? 'color-mix(in srgb, var(--brand) 44%, var(--surface))'
                          : 'color-mix(in srgb, var(--brand) 72%, var(--surface))';

                  return (
                    <div
                      key={day.key}
                      title={`${day.label}: ${day.count} ${day.count === 1 ? 'activity' : 'activities'}`}
                      className="h-11 rounded-[10px] transition-transform duration-150 hover:scale-[1.03] sm:h-13"
                      style={{
                        backgroundColor: tileBg,
                        border: day.count > 0 ? '1px solid color-mix(in srgb, var(--brand) 28%, transparent)' : '1px solid transparent',
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* ── BOTTOM FULL-WIDTH SECTION: 2-COLUMN SEGMENTED PROGRESS BARS ── */}
        <section className="mt-10 pt-8" style={{ borderTop: '1px solid var(--line)' }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
                {activeSections.length > 0 ? 'Section Completion' : 'Workspace Readiness'}
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                {activeSections.length > 0
                  ? 'Recorded score coverage across your active sections'
                  : 'Completion status across your teaching workspace modules'}
              </p>
            </div>

            {/* Avg Indicator Pill */}
            <div
              className="inline-flex items-center gap-2 rounded-full px-3 py-1.5"
              style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
            >
              <span
                className="inline-block h-3.5 w-3.5 rounded-full border-[3px]"
                style={{ borderColor: 'var(--ink)' }}
              />
              <span className="font-mono text-xs font-semibold">
                {averageProgress}% <span className="font-normal" style={{ color: 'var(--muted)' }}>avg</span>
              </span>
            </div>
          </div>

          {/* 2-Column 10-Segment Rows */}
          <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-4 md:grid-cols-2">
            {progressRows.map((row) => {
              const RowIcon = row.icon;
              const filledSegments = Math.round((row.percent / 100) * 10);

              return (
                <Link
                  key={row.id}
                  to={row.to}
                  className="group flex items-center gap-3.5 rounded-xl py-1 transition-opacity hover:opacity-85"
                >
                  <span className="flex w-36 shrink-0 items-center gap-2.5 min-w-0 sm:w-40">
                    <RowIcon className="h-4 w-4 shrink-0" style={{ color: row.color }} />
                    <span className="truncate text-[13px] font-medium" style={{ color: 'var(--ink)' }} title={row.sublabel ? `${row.label} · ${row.sublabel}` : row.label}>
                      {row.label}
                    </span>
                  </span>

                  <span className="flex flex-1 items-center gap-1" aria-hidden="true">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const active = idx < filledSegments;
                      return (
                        <span
                          key={idx}
                          className="h-2 flex-1 rounded-[3px] transition-colors"
                          style={{
                            backgroundColor: active ? row.color : row.tint,
                          }}
                        />
                      );
                    })}
                  </span>

                  <span
                    className="w-10 shrink-0 text-right font-mono text-xs font-bold"
                    style={{ color: 'var(--ink)' }}
                  >
                    {row.percent}%
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      {/* Clean Portaled Edit Profile Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Profile & Access Card"
        size="sm"
      >
        <form onSubmit={handleSaveEdit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--muted)' }}>
              Display Name
            </label>
            <input
              type="text"
              value={draft.displayName}
              onChange={(e) => setDraft((prev) => ({ ...prev, displayName: e.target.value }))}
              className="input-field h-9 text-xs"
              placeholder="Your full name"
              autoFocus
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--muted)' }}>
              Role
            </label>
            <input
              type="text"
              value={draft.roleLabel}
              onChange={(e) => setDraft((prev) => ({ ...prev, roleLabel: e.target.value }))}
              className="input-field h-9 text-xs"
              placeholder="e.g. Faculty, Admin"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--muted)' }}>
              Faculty ID
            </label>
            <input
              type="text"
              value={draft.badgeId}
              onChange={(e) => setDraft((prev) => ({ ...prev, badgeId: e.target.value.toUpperCase() }))}
              maxLength={14}
              className="input-field h-9 font-mono text-xs uppercase"
              placeholder="ESM-000042"
            />
          </div>

          {prefs.customAvatar && (
            <button
              type="button"
              onClick={() => {
                persistPrefs({ ...prefs, customAvatar: null });
                addToast('Reverted to Google account photo.', 'info');
              }}
              className="text-xs font-medium hover:underline cursor-pointer"
              style={{ color: 'var(--danger)' }}
            >
              Remove custom photo
            </button>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="btn-secondary h-8 px-3 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary h-8 px-3.5 text-xs cursor-pointer">
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
