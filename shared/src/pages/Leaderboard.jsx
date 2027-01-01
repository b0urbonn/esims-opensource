import React, { useMemo, useState, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Download,
  Sparkles,
  Medal,
  Share2,
  Copy,
  Check,
  X,
  ShieldCheck,
  Eye,
  Camera,
  FileSpreadsheet,
  Search,
  Award,
} from '../icons';
import { toPng, toBlob } from 'html-to-image';
import { useData } from '../context/DataContext';
import { useToast } from '../components/Toast';
import { EmptyState, SegmentedProgress, WorkspaceSkeleton } from '../components/ui/DesignPrimitives';
import {
  computeFinalGrade,
  computeRating,
  computeAttendancePercentage,
  computeAttendanceGrade,
} from '../utils/gradeComputation';

// ── Verified Rosette Badge Component (Clean, Smooth & Symmetrical) ─
export function VerifiedBadge({ className = 'w-4 h-4', title = 'Verified Academic Record' }) {
  return (
    <span className="inline-flex items-center align-middle" title={title}>
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0 drop-shadow-sm`}
        fill="none"
      >
        <circle cx="12" cy="12" r="10" className="fill-[#0AA64F]" />
        <path
          d="M7.75 12.25L10.5 15L16.25 9.25"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function getStudentInitials(student) {
  const first = student?.firstName?.charAt(0) || '';
  const last = student?.lastName?.charAt(0) || '';
  return `${first}${last}`.toUpperCase() || 'ST';
}

function getOrdinalRank(rank) {
  if (rank === 1) return '1st Place';
  if (rank === 2) return '2nd Place';
  if (rank === 3) return '3rd Place';
  return `${rank}th Place`;
}

// ── Sample Demo Students (Strictly Showing Ratings, No Points) ──
const SAMPLE_DEMO_RANKINGS = [
  {
    student: { id: 'demo-1', firstName: 'Shubham', lastName: 'Nigam', studentNumber: '2026-10001' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 98.5,
    sortKey: 1.0,
    sortOrder: 'asc',
    displayPoints: '1.00 Rating',
    detailText: '1.00 Rating · 98.5%',
    ratingValue: '1.00',
    percentageValue: '98.5%',
    progressPercent: 98.5,
    rank: 1,
  },
  {
    student: { id: 'demo-2', firstName: 'Jeffery', lastName: 'Bezos', studentNumber: '2026-10002' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 95.0,
    sortKey: 1.25,
    sortOrder: 'asc',
    displayPoints: '1.25 Rating',
    detailText: '1.25 Rating · 95.0%',
    ratingValue: '1.25',
    percentageValue: '95.0%',
    progressPercent: 95.0,
    rank: 2,
  },
  {
    student: { id: 'demo-3', firstName: 'Cristiano', lastName: 'Ronaldo', studentNumber: '2026-10003' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 93.8,
    sortKey: 1.35,
    sortOrder: 'asc',
    displayPoints: '1.35 Rating',
    detailText: '1.35 Rating · 93.8%',
    ratingValue: '1.35',
    percentageValue: '93.8%',
    progressPercent: 93.8,
    rank: 3,
  },
  {
    student: { id: 'demo-4', firstName: 'Mark', lastName: 'Zuckerburg', studentNumber: '2026-10004' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 91.2,
    sortKey: 1.5,
    sortOrder: 'asc',
    displayPoints: '1.50 Rating',
    detailText: '1.50 Rating · 91.2%',
    ratingValue: '1.50',
    percentageValue: '91.2%',
    progressPercent: 91.2,
    rank: 4,
  },
  {
    student: { id: 'demo-5', firstName: 'Jeff', lastName: 'Bezos Copt.', studentNumber: '2026-10005' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 88.0,
    sortKey: 1.75,
    sortOrder: 'asc',
    displayPoints: '1.75 Rating',
    detailText: '1.75 Rating · 88.0%',
    ratingValue: '1.75',
    percentageValue: '88.0%',
    progressPercent: 88.0,
    rank: 5,
  },
  {
    student: { id: 'demo-6', firstName: 'Frank', lastName: 'Muller', studentNumber: '2026-10006' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 86.4,
    sortKey: 1.85,
    sortOrder: 'asc',
    displayPoints: '1.85 Rating',
    detailText: '1.85 Rating · 86.4%',
    ratingValue: '1.85',
    percentageValue: '86.4%',
    progressPercent: 86.4,
    rank: 6,
  },
  {
    student: { id: 'demo-7', firstName: 'Fernandez', lastName: 'Lewis', studentNumber: '2026-10007' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 84.0,
    sortKey: 2.0,
    sortOrder: 'asc',
    displayPoints: '2.00 Rating',
    detailText: '2.00 Rating · 84.0%',
    ratingValue: '2.00',
    percentageValue: '84.0%',
    progressPercent: 84.0,
    rank: 7,
  },
  {
    student: { id: 'demo-8', firstName: 'Bill', lastName: 'Gates', studentNumber: '2026-10008' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 82.5,
    sortKey: 2.1,
    sortOrder: 'asc',
    displayPoints: '2.10 Rating',
    detailText: '2.10 Rating · 82.5%',
    ratingValue: '2.10',
    percentageValue: '82.5%',
    progressPercent: 82.5,
    rank: 8,
  },
  {
    student: { id: 'demo-9', firstName: 'Satya', lastName: 'Nadella', studentNumber: '2026-10009' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 81.0,
    sortKey: 2.2,
    sortOrder: 'asc',
    displayPoints: '2.20 Rating',
    detailText: '2.20 Rating · 81.0%',
    ratingValue: '2.20',
    percentageValue: '81.0%',
    progressPercent: 81.0,
    rank: 9,
  },
  {
    student: { id: 'demo-10', firstName: 'Tim', lastName: 'Cook', studentNumber: '2026-10010' },
    section: { id: 'demo-sec-1', name: 'BSCS 3A' },
    course: { id: 'demo-c-1', name: 'Data Structures & Algorithms' },
    scoreValue: 80.0,
    sortKey: 2.25,
    sortOrder: 'asc',
    displayPoints: '2.25 Rating',
    detailText: '2.25 Rating · 80.0%',
    ratingValue: '2.25',
    percentageValue: '80.0%',
    progressPercent: 80.0,
    rank: 10,
  },
];

export default function Leaderboard() {
  const { data, serverDataLoaded, getActiveSections, getActiveStudents, getGradeSettingsForCourse } = useData();
  const { addToast } = useToast();

  const [courseId, setCourseId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [limit, setLimit] = useState('10');

  // Category & Assessment Filter States
  const [categoryScope, setCategoryScope] = useState('overall');
  const [specificItemId, setSpecificItemId] = useState('all');

  // Export Loading States
  const [isExportingFull, setIsExportingFull] = useState(false);
  const [isExportingStage, setIsExportingStage] = useState(false);
  const [isExportingList, setIsExportingList] = useState(false);
  const [showDemoPreview, setShowDemoPreview] = useState(false);

  // Badge Modal State + Standings Search
  const [selectedBadgeStudent, setSelectedBadgeStudent] = useState(null);
  const [badgeTheme, setBadgeTheme] = useState('editorial'); // 'editorial' | 'glass' | 'obsidian'
  const [isDownloadingBadge, setIsDownloadingBadge] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [listSearch, setListSearch] = useState('');

  const cardRef = useRef(null);
  const stageRef = useRef(null);
  const listRef = useRef(null);
  const badgeRef = useRef(null);

  useEffect(() => {
    if (!selectedBadgeStudent) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedBadgeStudent(null);
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedBadgeStudent]);

  const activeSections = getActiveSections();
  const activeStudents = getActiveStudents();

  // Courses with active sections
  const courses = useMemo(() => (data.courses || [])
    .filter((course) => activeSections.some((section) => section.courseId === course.id))
    .sort((a, b) => a.name.localeCompare(b.name)), [activeSections, data.courses]);

  const effectiveCourseId = courses.some((c) => c.id === courseId) ? courseId : '';

  // Sections matching course filter
  const sections = useMemo(() => activeSections
    .filter((section) => !effectiveCourseId || section.courseId === effectiveCourseId)
    .sort((a, b) => a.name.localeCompare(b.name)), [activeSections, effectiveCourseId]);

  const effectiveSectionId = sections.some((s) => s.id === sectionId) ? sectionId : '';

  // Selected section object
  const currentSection = useMemo(() => activeSections.find(s => s.id === effectiveSectionId), [activeSections, effectiveSectionId]);
  const currentCourse = useMemo(() => (data.courses || []).find(c => c.id === (currentSection?.courseId || effectiveCourseId)), [data.courses, currentSection, effectiveCourseId]);

  const activeSectionIds = useMemo(() => new Set(activeSections.map((s) => s.id)), [activeSections]);
  const sectionCourseMap = useMemo(() => new Map(activeSections.map((s) => [s.id, s.courseId])), [activeSections]);

  // Available assessments scoped strictly to active sections + selected course/section
  const matchesAssessmentScope = useCallback((item) => {
    if (!activeSectionIds.has(item.sectionId)) return false;
    if (effectiveSectionId) return item.sectionId === effectiveSectionId;
    if (effectiveCourseId) return sectionCourseMap.get(item.sectionId) === effectiveCourseId;
    return true;
  }, [activeSectionIds, effectiveCourseId, sectionCourseMap, effectiveSectionId]);

  const availableWritten = useMemo(() => {
    return (data.writtenAssessments || [])
      .filter(matchesAssessmentScope)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [data.writtenAssessments, matchesAssessmentScope]);

  const availableActivities = useMemo(() => {
    return (data.performanceActivities || [])
      .filter(matchesAssessmentScope)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [data.performanceActivities, matchesAssessmentScope]);

  const availableExams = useMemo(() => {
    return (data.majorExams || [])
      .filter(matchesAssessmentScope)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [data.majorExams, matchesAssessmentScope]);

  const availableCustom = useMemo(() => {
    return (data.customAssessments || [])
      .filter(matchesAssessmentScope)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [data.customAssessments, matchesAssessmentScope]);

  // ── Active Criteria Label ──────────────────────────────────────
  const activeFilterLabel = useMemo(() => {
    if (categoryScope === 'overall') return 'Overall Final Grade';
    if (categoryScope === 'attendance') return 'Attendance';

    if (categoryScope === 'written') {
      if (specificItemId === 'all') return 'All Written Assessments';
      const item = availableWritten.find((w) => w.id === specificItemId);
      return item?.title || item?.name || 'Written Assessment';
    }

    if (categoryScope === 'activities') {
      if (specificItemId === 'all') return 'All Performance Activities';
      const item = availableActivities.find((p) => p.id === specificItemId);
      return item?.title || item?.name || 'Performance Activity';
    }

    if (categoryScope === 'majorExams') {
      if (specificItemId === 'all') return 'All Major Examinations';
      const item = availableExams.find((m) => m.id === specificItemId);
      return item?.title || item?.name || 'Major Examination';
    }

    if (categoryScope === 'custom') {
      if (specificItemId === 'all') return 'All Custom Assessments';
      const item = availableCustom.find((c) => c.id === specificItemId);
      return item?.title || item?.name || 'Custom Assessment';
    }

    return 'Academic Leaderboard';
  }, [categoryScope, specificItemId, availableWritten, availableActivities, availableExams, availableCustom]);

  // ── Compute Rankings based on Category & Assessment Filter ────
  const rawRankings = useMemo(() => {
    const studentsToRank = activeStudents.filter((student) => {
      if (effectiveSectionId && student.sectionId !== effectiveSectionId) return false;
      if (effectiveCourseId) {
        const sec = activeSections.find((s) => s.id === student.sectionId);
        if (!sec || sec.courseId !== effectiveCourseId) return false;
      }
      return true;
    });

    const evaluated = studentsToRank.map((student) => {
      const section = activeSections.find((item) => item.id === student.sectionId);
      const course = section ? (data.courses || []).find((item) => item.id === section.courseId) : null;
      const gradeSettings = getGradeSettingsForCourse(course?.id);

      // 1. Overall Final Grade
      if (categoryScope === 'overall') {
        const grade = computeFinalGrade(student.id, {
          writtenAssessments: (data.writtenAssessments || []).filter((w) => w.sectionId === student.sectionId),
          performanceActivities: (data.performanceActivities || []).filter((p) => p.sectionId === student.sectionId),
          attendanceRecords: (data.attendanceRecords || []).filter((a) => a.sectionId === student.sectionId),
          majorExams: (data.majorExams || []).filter((m) => m.sectionId === student.sectionId),
          customAssessments: (data.customAssessments || []).filter((c) => c.sectionId === student.sectionId),
        }, gradeSettings);

        if (grade.gradePoint == null) return null;

        const percentage = grade.percentage != null ? grade.percentage : Math.max(0, (5 - grade.gradePoint) / 4 * 100);

        return {
          student,
          section,
          course,
          scoreValue: percentage,
          sortKey: grade.gradePoint,
          sortOrder: 'asc', // 1.00 is highest
          displayPoints: `${grade.gradePoint.toFixed(2)} Rating`,
          detailText: `${grade.gradePoint.toFixed(2)} Rating · ${percentage.toFixed(1)}%`,
          ratingValue: grade.gradePoint.toFixed(2),
          percentageValue: `${percentage.toFixed(1)}%`,
          progressPercent: Math.min(100, Math.max(5, percentage)),
        };
      }

      // 2. Attendance Category
      if (categoryScope === 'attendance') {
        const attRecords = (data.attendanceRecords || []).filter((a) => a.sectionId === student.sectionId);
        const attPercentage = computeAttendancePercentage(student.id, attRecords);
        const attGrade = computeAttendanceGrade(student.id, attRecords);

        if (attPercentage == null) return null;

        const ratingVal = attGrade != null ? attGrade : computeRating(attPercentage, 100);

        return {
          student,
          section,
          course,
          scoreValue: attPercentage,
          sortKey: ratingVal,
          sortOrder: 'asc',
          displayPoints: `${ratingVal.toFixed(2)} Rating`,
          detailText: `${ratingVal.toFixed(2)} Rating · ${attPercentage.toFixed(0)}% Attend`,
          ratingValue: ratingVal.toFixed(2),
          percentageValue: `${attPercentage.toFixed(0)}%`,
          progressPercent: Math.min(100, Math.max(5, attPercentage)),
        };
      }

      // 3. Written Assessments (All or Specific)
      if (categoryScope === 'written') {
        if (specificItemId === 'all') {
          const items = (data.writtenAssessments || []).filter((w) => w.sectionId === student.sectionId);
          if (items.length === 0) return null;

          let totalScore = 0;
          let totalMax = 0;
          items.forEach((item) => {
            const sc = item.scores?.find((s) => s.studentId === student.id)?.score;
            if (sc != null) {
              totalScore += Number(sc);
              totalMax += Number(item.maxScore || 100);
            }
          });

          if (totalMax === 0) return null;
          const pct = (totalScore / totalMax) * 100;
          const rating = computeRating(totalScore, totalMax);

          return {
            student,
            section,
            course,
            scoreValue: totalScore,
            sortKey: rating,
            sortOrder: 'asc',
            displayPoints: `${rating.toFixed(2)} Rating`,
            detailText: `${rating.toFixed(2)} Rating · ${pct.toFixed(1)}%`,
            ratingValue: rating.toFixed(2),
            percentageValue: `${pct.toFixed(1)}%`,
            progressPercent: Math.min(100, Math.max(5, pct)),
          };
        } else {
          const targetItem = (data.writtenAssessments || []).find((w) => w.id === specificItemId);
          if (!targetItem) return null;
          const entry = targetItem.scores?.find((s) => s.studentId === student.id);
          if (entry?.score == null) return null;

          const score = Number(entry.score);
          const maxScore = Number(targetItem.maxScore) || 100;
          const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
          const rating = computeRating(score, maxScore);

          return {
            student,
            section,
            course,
            scoreValue: score,
            sortKey: rating,
            sortOrder: 'asc',
            displayPoints: `${rating.toFixed(2)} Rating`,
            detailText: `${rating.toFixed(2)} Rating · ${pct.toFixed(1)}% (${score}/${maxScore})`,
            ratingValue: rating.toFixed(2),
            percentageValue: `${pct.toFixed(1)}%`,
            progressPercent: Math.min(100, Math.max(5, pct)),
          };
        }
      }

      // 4. Performance Activities (All or Specific)
      if (categoryScope === 'activities') {
        if (specificItemId === 'all') {
          const items = (data.performanceActivities || []).filter((p) => p.sectionId === student.sectionId);
          if (items.length === 0) return null;

          let totalScore = 0;
          let totalMax = 0;
          items.forEach((item) => {
            const sc = item.scores?.find((s) => s.studentId === student.id)?.score;
            if (sc != null) {
              totalScore += Number(sc);
              totalMax += Number(item.maxScore || 100);
            }
          });

          if (totalMax === 0) return null;
          const pct = (totalScore / totalMax) * 100;
          const rating = computeRating(totalScore, totalMax);

          return {
            student,
            section,
            course,
            scoreValue: totalScore,
            sortKey: rating,
            sortOrder: 'asc',
            displayPoints: `${rating.toFixed(2)} Rating`,
            detailText: `${rating.toFixed(2)} Rating · ${pct.toFixed(1)}%`,
            ratingValue: rating.toFixed(2),
            percentageValue: `${pct.toFixed(1)}%`,
            progressPercent: Math.min(100, Math.max(5, pct)),
          };
        } else {
          const targetItem = (data.performanceActivities || []).find((p) => p.id === specificItemId);
          if (!targetItem) return null;
          const entry = targetItem.scores?.find((s) => s.studentId === student.id);
          if (entry?.score == null) return null;

          const score = Number(entry.score);
          const maxScore = Number(targetItem.maxScore) || 100;
          const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
          const rating = computeRating(score, maxScore);

          return {
            student,
            section,
            course,
            scoreValue: score,
            sortKey: rating,
            sortOrder: 'asc',
            displayPoints: `${rating.toFixed(2)} Rating`,
            detailText: `${rating.toFixed(2)} Rating · ${pct.toFixed(1)}% (${score}/${maxScore})`,
            ratingValue: rating.toFixed(2),
            percentageValue: `${pct.toFixed(1)}%`,
            progressPercent: Math.min(100, Math.max(5, pct)),
          };
        }
      }

      // 5. Major Examinations (All or Specific)
      if (categoryScope === 'majorExams') {
        if (specificItemId === 'all') {
          const items = (data.majorExams || []).filter((m) => m.sectionId === student.sectionId);
          if (items.length === 0) return null;

          let totalScore = 0;
          let totalMax = 0;
          items.forEach((item) => {
            const sc = item.scores?.find((s) => s.studentId === student.id)?.score;
            if (sc != null) {
              totalScore += Number(sc);
              totalMax += Number(item.maxScore || 100);
            }
          });

          if (totalMax === 0) return null;
          const pct = (totalScore / totalMax) * 100;
          const rating = computeRating(totalScore, totalMax);

          return {
            student,
            section,
            course,
            scoreValue: totalScore,
            sortKey: rating,
            sortOrder: 'asc',
            displayPoints: `${rating.toFixed(2)} Rating`,
            detailText: `${rating.toFixed(2)} Rating · ${pct.toFixed(1)}%`,
            ratingValue: rating.toFixed(2),
            percentageValue: `${pct.toFixed(1)}%`,
            progressPercent: Math.min(100, Math.max(5, pct)),
          };
        } else {
          const targetItem = (data.majorExams || []).find((m) => m.id === specificItemId);
          if (!targetItem) return null;
          const entry = targetItem.scores?.find((s) => s.studentId === student.id);
          if (entry?.score == null) return null;

          const score = Number(entry.score);
          const maxScore = Number(targetItem.maxScore) || 100;
          const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
          const rating = computeRating(score, maxScore);

          return {
            student,
            section,
            course,
            scoreValue: score,
            sortKey: rating,
            sortOrder: 'asc',
            displayPoints: `${rating.toFixed(2)} Rating`,
            detailText: `${rating.toFixed(2)} Rating · ${pct.toFixed(1)}% (${score}/${maxScore})`,
            ratingValue: rating.toFixed(2),
            percentageValue: `${pct.toFixed(1)}%`,
            progressPercent: Math.min(100, Math.max(5, pct)),
          };
        }
      }

      // 6. Custom Assessments (All or Specific)
      if (categoryScope === 'custom') {
        if (specificItemId === 'all') {
          const items = (data.customAssessments || []).filter((c) => c.sectionId === student.sectionId);
          if (items.length === 0) return null;

          let totalScore = 0;
          let totalMax = 0;
          items.forEach((item) => {
            const sc = item.scores?.find((s) => s.studentId === student.id)?.score;
            if (sc != null) {
              totalScore += Number(sc);
              totalMax += Number(item.maxScore || 100);
            }
          });

          if (totalMax === 0) return null;
          const pct = (totalScore / totalMax) * 100;
          const rating = computeRating(totalScore, totalMax);

          return {
            student,
            section,
            course,
            scoreValue: totalScore,
            sortKey: rating,
            sortOrder: 'asc',
            displayPoints: `${rating.toFixed(2)} Rating`,
            detailText: `${rating.toFixed(2)} Rating · ${pct.toFixed(1)}%`,
            ratingValue: rating.toFixed(2),
            percentageValue: `${pct.toFixed(1)}%`,
            progressPercent: Math.min(100, Math.max(5, pct)),
          };
        } else {
          const targetItem = (data.customAssessments || []).find((c) => c.id === specificItemId);
          if (!targetItem) return null;
          const entry = targetItem.scores?.find((s) => s.studentId === student.id);
          if (entry?.score == null) return null;

          const score = Number(entry.score);
          const maxScore = Number(targetItem.maxScore) || 100;
          const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
          const rating = computeRating(score, maxScore);

          return {
            student,
            section,
            course,
            scoreValue: score,
            sortKey: rating,
            sortOrder: 'asc',
            displayPoints: `${rating.toFixed(2)} Rating`,
            detailText: `${rating.toFixed(2)} Rating · ${pct.toFixed(1)}% (${score}/${maxScore})`,
            ratingValue: rating.toFixed(2),
            percentageValue: `${pct.toFixed(1)}%`,
            progressPercent: Math.min(100, Math.max(5, pct)),
          };
        }
      }

      return null;
    }).filter(Boolean);

    // Sort evaluated students (1.00 is highest/best, ascending numerical sort)
    evaluated.sort((a, b) => {
      if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
      return (a.student.lastName || '').localeCompare(b.student.lastName || '');
    });

    const parsedLimit = limit === 'all' ? evaluated.length : Number(limit);
    return evaluated.slice(0, parsedLimit).map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [
    activeSections,
    activeStudents,
    categoryScope,
    specificItemId,
    effectiveCourseId,
    data.attendanceRecords,
    data.courses,
    data.customAssessments,
    data.majorExams,
    data.performanceActivities,
    data.writtenAssessments,
    getGradeSettingsForCourse,
    limit,
    effectiveSectionId,
  ]);

  // Use real rankings or sample demo rankings if requested or if zero data
  const rankings = useMemo(() => {
    if (rawRankings.length > 0) return rawRankings;
    if (showDemoPreview) {
      const parsedLimit = limit === 'all' ? SAMPLE_DEMO_RANKINGS.length : Number(limit);
      return SAMPLE_DEMO_RANKINGS.slice(0, parsedLimit);
    }
    return [];
  }, [rawRankings, showDemoPreview, limit]);

  // Podium (Top 3) & Standings list (always searchable)
  const podium = rankings.slice(0, 3);
  const filteredListStudents = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return rankings;
    return rankings.filter((item) =>
      `${item.student.firstName || ''} ${item.student.lastName || ''} ${item.student.studentNumber || ''} ${item.section?.name || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [rankings, listSearch]);

  // Honors KPI snapshot
  const honorsSummary = useMemo(() => {
    if (rankings.length === 0) return null;
    const avgPct = Math.round(
      rankings.reduce((sum, item) => sum + (Number(item.progressPercent) || 0), 0) / rankings.length
    );
    const honorRoll = rankings.filter((item) => Number(item.sortKey) <= 1.75).length;
    return {
      total: rankings.length,
      leaderRating: rankings[0]?.ratingValue || rankings[0]?.displayPoints || '—',
      leaderName: rankings[0] ? `${rankings[0].student.firstName} ${rankings[0].student.lastName}` : '—',
      avgPct,
      honorRoll,
    };
  }, [rankings]);

  // ── Helper to trigger file downloads safely across browsers ────
  const triggerDownload = (dataUrl, filename) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
    }, 500);
  };

  // ── Export Full Panoramic Leaderboard Poster ───────────────────
  const handleExportFullImage = async () => {
    if (!cardRef.current) return;
    setIsExportingFull(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 150));

      const cleanScope = (currentSection?.name || currentCourse?.name || 'Class').replace(/[^a-zA-Z0-9]/g, '_');
      const cleanFilter = activeFilterLabel.replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `Leaderboard_TopPerformers_${cleanScope}_${cleanFilter}_Top${limit}.png`;

      const canvasBg = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() || '#F3F5F3';
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: canvasBg,
      });

      triggerDownload(dataUrl, filename);
      addToast('Top Performers poster exported successfully!', 'success');
    } catch (err) {
      console.error('Failed to export leaderboard image:', err);
      addToast('Failed to export leaderboard poster.', 'error');
    } finally {
      setIsExportingFull(false);
    }
  };

  // ── Export Top 3 Stage Only ────────────────────────────────────
  const handleExportStageOnly = async () => {
    if (!stageRef.current) return;
    setIsExportingStage(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 150));

      const cleanScope = (currentSection?.name || currentCourse?.name || 'Class').replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `Leaderboard_Top3_Performers_${cleanScope}.png`;

      const dataUrl = await toPng(stageRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: null, // Transparent outer background for clean exports!
      });

      triggerDownload(dataUrl, filename);
      addToast('Top Performers Stage exported successfully!', 'success');
    } catch (err) {
      console.error('Failed to export stage image:', err);
      addToast('Failed to export stage image.', 'error');
    } finally {
      setIsExportingStage(false);
    }
  };

  // ── Export Standings List Only (PNG Image) ─────────────────────
  const handleExportListOnly = async () => {
    if (!listRef.current) return;
    setIsExportingList(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 150));

      const cleanScope = (currentSection?.name || currentCourse?.name || 'Class').replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `Leaderboard_Standings_List_${cleanScope}_Top${limit}.png`;

      const dataUrl = await toPng(listRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: null,
      });

      triggerDownload(dataUrl, filename);
      addToast('Standings list exported as image!', 'success');
    } catch (err) {
      console.error('Failed to export list image:', err);
      addToast('Failed to export standings list image.', 'error');
    } finally {
      setIsExportingList(false);
    }
  };

  // ── Export Standings List as CSV / Spreadsheet ─────────────────
  const handleExportListCSV = () => {
    if (rankings.length === 0) return;
    const cleanScope = (currentSection?.name || currentCourse?.name || 'Class').replace(/[^a-zA-Z0-9]/g, '_');
    const headers = ['Rank', 'Last Name', 'First Name', 'Student ID', 'Rating', 'Percentage', 'Section', 'Course', 'Assessment Criteria'];
    const rows = rankings.map((item) => [
      item.rank,
      `"${item.student.lastName || ''}"`,
      `"${item.student.firstName || ''}"`,
      `"${item.student.studentNumber || ''}"`,
      `"${item.ratingValue || ''}"`,
      `"${item.percentageValue || ''}"`,
      `"${item.section?.name || ''}"`,
      `"${item.course?.name || ''}"`,
      `"${activeFilterLabel}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.href = encodedUri;
    link.download = `Standings_List_${cleanScope}_Top${limit}.csv`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
    }, 500);
    addToast('Standings list exported as CSV!', 'success');
  };

  // ── Export Transparent Shareable Badge Handler ─────────────────
  const handleDownloadBadge = async () => {
    if (!badgeRef.current || !selectedBadgeStudent) return;
    setIsDownloadingBadge(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 150));

      const studentName = `${selectedBadgeStudent.student.firstName}_${selectedBadgeStudent.student.lastName}`.replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `eSIMS_Verified_Badge_Rank${selectedBadgeStudent.rank}_${studentName}.png`;

      const dataUrl = await toPng(badgeRef.current, {
        pixelRatio: 3, // 3x ultra-sharp resolution
        cacheBust: true,
        backgroundColor: null, // CRITICAL: Transparent PNG!
      });

      triggerDownload(dataUrl, filename);
      addToast('Transparent student badge downloaded!', 'success');
    } catch (err) {
      console.error('Failed to download badge:', err);
      addToast('Failed to download transparent badge.', 'error');
    } finally {
      setIsDownloadingBadge(false);
    }
  };

  // Copy Badge Image directly to Clipboard
  const handleCopyBadge = async () => {
    if (!badgeRef.current || !selectedBadgeStudent) return;
    try {
      const blob = await toBlob(badgeRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: null,
      });
      if (blob && navigator.clipboard && window.ClipboardItem) {
        try {
          await navigator.clipboard.write([
            new window.ClipboardItem({ 'image/png': blob }),
          ]);
          setIsCopied(true);
          setTimeout(() => setIsCopied(false), 2500);
          addToast('Transparent badge copied to clipboard!', 'success');
        } catch (e) {
          console.warn('Clipboard write failed, downloading instead:', e);
          handleDownloadBadge();
        }
      } else {
        handleDownloadBadge();
      }
    } catch (err) {
      console.error('Copy badge failed:', err);
      handleDownloadBadge();
    }
  };

  if (!serverDataLoaded) {
    return <WorkspaceSkeleton rows={2} />;
  }

  return (
    <div className="workspace-page animate-fade-in space-y-5 pb-10">
      {/* Compact Header Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Academic Honors</p>
          <h1 className="mt-1.5 text-[28px] font-bold tracking-[-0.03em] sm:text-[34px]" style={{ color: 'var(--ink)' }}>
            Leaderboard
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            Top-performing learners across active courses, sections, and grading criteria.
          </p>
        </div>

        {/* Compact Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportListCSV}
            disabled={rankings.length === 0}
            className="btn-secondary h-8 px-2.5 text-xs cursor-pointer"
            title="Download standings as CSV"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportStageOnly}
            disabled={isExportingStage || rankings.length === 0}
            className="btn-secondary h-8 px-2.5 text-xs cursor-pointer"
            title="Export Top 3 Podium PNG"
          >
            <Camera className={`h-3.5 w-3.5 ${isExportingStage ? 'animate-pulse' : ''}`} />
            <span>{isExportingStage ? 'Saving...' : 'Top 3 PNG'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportListOnly}
            disabled={isExportingList || rankings.length === 0}
            className="btn-secondary h-8 px-2.5 text-xs cursor-pointer"
            title="Export Standings Table PNG"
          >
            <Download className={`h-3.5 w-3.5 ${isExportingList ? 'animate-pulse' : ''}`} />
            <span>{isExportingList ? 'Saving...' : 'List PNG'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportFullImage}
            disabled={isExportingFull || rankings.length === 0}
            className="btn-primary h-8 px-3 text-xs cursor-pointer"
            title="Export complete leaderboard poster PNG"
          >
            <Download className={`h-3.5 w-3.5 ${isExportingFull ? 'animate-pulse' : ''}`} />
            <span>{isExportingFull ? 'Exporting...' : 'Export Poster'}</span>
          </button>
        </div>
      </div>

      {/* Aligned 5-Column Compact Filter Grid */}
      <section
        className="rounded-[16px] p-3.5"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)', border: '1px solid var(--line)' }}
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="min-w-0">
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
              Course
            </label>
            <select
              aria-label="Course filter"
              value={effectiveCourseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setSectionId('');
                setSpecificItemId('all');
              }}
              className="select-field h-9 text-xs font-medium"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
              Section
            </label>
            <select
              aria-label="Section filter"
              value={effectiveSectionId}
              onChange={(e) => {
                setSectionId(e.target.value);
                setSpecificItemId('all');
              }}
              className="select-field h-9 text-xs font-medium"
            >
              <option value="">All Sections</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
              Criteria
            </label>
            <select
              aria-label="Category or Scope filter"
              value={categoryScope}
              onChange={(e) => {
                setCategoryScope(e.target.value);
                setSpecificItemId('all');
              }}
              className="select-field h-9 text-xs font-semibold"
              style={{ color: 'var(--brand-ink)' }}
            >
              <option value="overall">Overall Grade</option>
              <option value="attendance">Attendance</option>
              <option value="written">Written</option>
              <option value="activities">Activities</option>
              <option value="majorExams">Major Exams</option>
              <option value="custom">Custom</option>
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
              Assessment
            </label>
            <select
              aria-label="Specific Assessment Item filter"
              value={specificItemId}
              onChange={(e) => setSpecificItemId(e.target.value)}
              disabled={categoryScope === 'overall' || categoryScope === 'attendance'}
              className="select-field h-9 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-55"
            >
              {categoryScope === 'overall' && <option value="all">Weighted Total</option>}
              {categoryScope === 'attendance' && <option value="all">All Records</option>}

              {categoryScope === 'written' && (
                <>
                  <option value="all">All Written</option>
                  {availableWritten.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title || item.name} ({item.maxScore || 100} pts)
                    </option>
                  ))}
                </>
              )}

              {categoryScope === 'activities' && (
                <>
                  <option value="all">All Activities</option>
                  {availableActivities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title || item.name} ({item.maxScore || 100} pts)
                    </option>
                  ))}
                </>
              )}

              {categoryScope === 'majorExams' && (
                <>
                  <option value="all">All Major Exams</option>
                  {availableExams.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title || item.name} ({item.maxScore || 100} pts)
                    </option>
                  ))}
                </>
              )}

              {categoryScope === 'custom' && (
                <>
                  <option value="all">All Custom</option>
                  {availableCustom.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title || item.name} ({item.maxScore || 100} pts)
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
              Show
            </label>
            <select
              aria-label="Leaderboard size limit"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              className="select-field h-9 text-xs font-medium"
            >
              <option value="5">Top 5</option>
              <option value="10">Top 10</option>
              <option value="15">Top 15</option>
              <option value="20">Top 20</option>
              <option value="all">All Ranked</option>
            </select>
          </div>
        </div>

        {rawRankings.length === 0 && (
          <div className="mt-3 flex items-center justify-between border-t pt-2.5" style={{ borderColor: 'var(--line)' }}>
            <span className="text-xs" style={{ color: 'var(--muted)' }}>
              {showDemoPreview ? 'Previewing sample leaderboard data.' : 'No recorded grades in this filter yet.'}
            </span>
            <button
              type="button"
              onClick={() => setShowDemoPreview(!showDemoPreview)}
              className="btn-secondary h-7 px-2.5 text-[11px] cursor-pointer"
              style={showDemoPreview ? { backgroundColor: 'var(--amber-tint)', color: 'var(--amber)', borderColor: 'transparent' } : undefined}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showDemoPreview ? 'Exit Sample Preview' : 'Preview Sample'}</span>
            </button>
          </div>
        )}
      </section>

      {/* ══════════════════════════════════════════════════════════════
          CLEAN COMPACT LEADERBOARD: TOP 3 STRIP + STANDINGS TABLE
          ══════════════════════════════════════════════════════════════ */}
      <div>
        {rankings.length > 0 ? (
          <div
            ref={cardRef}
            className="space-y-4 rounded-[20px]"
            style={{ backgroundColor: 'var(--canvas)' }}
          >
            {/* ── COMPACT TOP 3 PODIUM CARD ── */}
            <section
              ref={stageRef}
              className="rounded-[18px] p-4 sm:p-5"
              style={{
                backgroundColor: 'var(--surface)',
                boxShadow: 'var(--shadow-card)',
                border: '1px solid var(--line)',
              }}
            >
              {/* Slim Context + Inline Metrics Header */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 pb-3.5"
                style={{ borderBottom: '1px solid var(--line)' }}
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded-lg"
                    style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                  </span>
                  <h2 className="text-sm font-bold tracking-[-0.01em]" style={{ color: 'var(--ink)' }}>
                    Top Performers
                  </h2>
                  <span className="text-xs truncate" style={{ color: 'var(--muted)' }}>
                    · {currentCourse?.name || (showDemoPreview ? 'Data Structures' : 'All Courses')}
                    {' · '}
                    {currentSection?.name || (showDemoPreview ? 'BSCS 3A' : 'All Sections')}
                    {' · '}
                    {activeFilterLabel}
                  </span>
                </div>

                {honorsSummary && (
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
                    <span>
                      <strong style={{ color: 'var(--ink)' }}>{honorsSummary.total}</strong> ranked
                    </span>
                    <span>
                      Avg <strong style={{ color: 'var(--ink)' }}>{honorsSummary.avgPct}%</strong>
                    </span>
                    <span>
                      <strong style={{ color: 'var(--brand)' }}>{honorsSummary.honorRoll}</strong> honor roll
                    </span>
                  </div>
                )}
              </div>

              {/* 3 Clean Compact Podium Cards (1st · 2nd · 3rd) */}
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                {[0, 1, 2].map((slot) => {
                  const item = podium[slot];
                  const rank = slot + 1;
                  const meta =
                    rank === 1
                      ? {
                          label: '1st Place',
                          accent: '#D97706',
                          pillBg: '#FEF3C7',
                          pillColor: '#92400E',
                          ring: '2px solid #F59E0B',
                          cardBg: 'color-mix(in srgb, #FEF3C7 22%, var(--surface))',
                          topBorder: '#F59E0B',
                        }
                      : rank === 2
                        ? {
                            label: '2nd Place',
                            accent: 'var(--muted)',
                            pillBg: 'var(--tint)',
                            pillColor: 'var(--ink)',
                            ring: '2px solid var(--muted)',
                            cardBg: 'var(--tint-soft)',
                            topBorder: 'var(--line)',
                          }
                        : {
                            label: '3rd Place',
                            accent: '#C2410C',
                            pillBg: '#FFEDD5',
                            pillColor: '#9A3412',
                            ring: '2px solid #FB923C',
                            cardBg: 'var(--tint-soft)',
                            topBorder: '#FDBA74',
                          };

                  if (!item) {
                    return (
                      <div
                        key={slot}
                        className="flex min-h-[136px] items-center justify-center rounded-[14px] border border-dashed text-xs"
                        style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
                      >
                        {meta.label} open
                      </div>
                    );
                  }

                  const isRealStudent = !showDemoPreview && !String(item.student.id || '').startsWith('demo-');

                  return (
                    <div
                      key={item.student.id}
                      className="flex flex-col justify-between rounded-[14px] p-3.5 transition-colors"
                      style={{
                        backgroundColor: meta.cardBg,
                        border: '1px solid var(--line)',
                        borderTopWidth: rank === 1 ? '2.5px' : '1px',
                        borderTopColor: rank === 1 ? meta.topBorder : 'var(--line)',
                      }}
                    >
                      {/* Top row: Rank pill + Badge button */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
                          style={{ backgroundColor: meta.pillBg, color: meta.pillColor }}
                        >
                          {rank === 1 ? <Trophy className="h-3 w-3" /> : <Medal className="h-3 w-3" />}
                          {meta.label}
                        </span>

                        <button
                          type="button"
                          onClick={() => setSelectedBadgeStudent({ ...item, rank })}
                          className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors hover:opacity-80 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)' }}
                          title="Generate shareable badge"
                        >
                          <Sparkles className="h-3 w-3" style={{ color: 'var(--brand)' }} />
                          <span>Badge</span>
                        </button>
                      </div>

                      {/* Middle row: Avatar + Name */}
                      <div className="mt-3 flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold"
                          style={{
                            backgroundColor: 'var(--surface)',
                            color: 'var(--ink)',
                            border: meta.ring,
                          }}
                        >
                          {item.student.avatar ? (
                            <img src={item.student.avatar} alt="" className="h-full w-full object-cover" />
                          ) : (
                            getStudentInitials(item.student)
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          {isRealStudent ? (
                            <Link
                              to={`/student-grades/${item.student.id}`}
                              className="block truncate text-sm font-bold hover:underline"
                              style={{ color: 'var(--ink)' }}
                              title={`${item.student.firstName} ${item.student.lastName}`}
                            >
                              {item.student.firstName} {item.student.lastName}
                            </Link>
                          ) : (
                            <p
                              className="truncate text-sm font-bold"
                              style={{ color: 'var(--ink)' }}
                              title={`${item.student.firstName} ${item.student.lastName}`}
                            >
                              {item.student.firstName} {item.student.lastName}
                            </p>
                          )}
                          <p className="truncate text-[11px]" style={{ color: 'var(--muted)' }}>
                            {item.section?.name || item.student.studentNumber || 'Verified Learner'}
                          </p>
                        </div>
                      </div>

                      {/* Bottom row: Rating + Score */}
                      <div
                        className="mt-3 flex items-center justify-between gap-2 pt-2.5"
                        style={{ borderTop: '1px solid var(--line)' }}
                      >
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono text-base font-bold leading-none" style={{ color: 'var(--ink)' }}>
                            {item.ratingValue || item.displayPoints}
                          </span>
                          <span className="text-[10px] font-medium uppercase" style={{ color: 'var(--muted)' }}>
                            Rating
                          </span>
                        </div>
                        {item.percentageValue && (
                          <span
                            className="rounded-md px-2 py-0.5 font-mono text-[11px] font-bold"
                            style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                          >
                            {item.percentageValue}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ── CLEAN COMPACT STANDINGS TABLE ── */}
            <section
              ref={listRef}
              className="overflow-hidden rounded-[18px]"
              style={{
                backgroundColor: 'var(--surface)',
                boxShadow: 'var(--shadow-card)',
                border: '1px solid var(--line)',
              }}
            >
              {/* Table Header + Search */}
              <div
                className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                style={{ borderBottom: '1px solid var(--line)' }}
              >
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                    Standings
                  </h3>
                  <span
                    className="rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold"
                    style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
                  >
                    {listSearch.trim()
                      ? `${filteredListStudents.length} / ${rankings.length}`
                      : rankings.length}
                  </span>
                </div>

                <div className="relative w-full sm:w-56">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                    style={{ color: 'var(--muted)' }}
                  />
                  <input
                    type="text"
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                    placeholder="Filter learner..."
                    aria-label="Filter standings list"
                    className="input-field h-8 pl-8 pr-7 text-xs"
                  />
                  {listSearch && (
                    <button
                      type="button"
                      onClick={() => setListSearch('')}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer"
                      style={{ color: 'var(--muted)' }}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {filteredListStudents.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-left">
                    <thead>
                      <tr style={{ backgroundColor: 'var(--tint-soft)' }}>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider w-14" style={{ color: 'var(--muted)' }}>
                          Rank
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                          Learner
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider hidden sm:table-cell" style={{ color: 'var(--muted)' }}>
                          Section
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider hidden md:table-cell w-36" style={{ color: 'var(--muted)' }}>
                          Progress
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-right" style={{ color: 'var(--muted)' }}>
                          Rating
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-right" style={{ color: 'var(--muted)' }}>
                          Score
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-right w-24" style={{ color: 'var(--muted)' }}>
                          Badge
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredListStudents.map((item, idx) => {
                        const rankNum = item.rank || idx + 1;
                        const isRealStudent = !showDemoPreview && !String(item.student.id || '').startsWith('demo-');
                        const rankStyle =
                          rankNum === 1
                            ? { backgroundColor: '#FEF3C7', color: '#92400E' }
                            : rankNum === 2
                              ? { backgroundColor: 'var(--tint)', color: 'var(--ink)' }
                              : rankNum === 3
                                ? { backgroundColor: '#FFEDD5', color: '#9A3412' }
                                : { backgroundColor: 'transparent', color: 'var(--muted)' };

                        return (
                          <tr
                            key={item.student.id}
                            className="table-row-hover"
                            style={{ borderTop: '1px solid var(--line)' }}
                          >
                            <td className="px-4 py-2.5">
                              <span
                                className="inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 font-mono text-xs font-bold"
                                style={rankStyle}
                              >
                                {rankNum}
                              </span>
                            </td>

                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-bold"
                                  style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                                >
                                  {item.student.avatar ? (
                                    <img src={item.student.avatar} alt="" className="h-full w-full object-cover" />
                                  ) : (
                                    getStudentInitials(item.student)
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1">
                                    {isRealStudent ? (
                                      <Link
                                        to={`/student-grades/${item.student.id}`}
                                        className="truncate text-[13px] font-semibold hover:underline"
                                        style={{ color: 'var(--ink)' }}
                                      >
                                        {item.student.lastName}, {item.student.firstName}
                                      </Link>
                                    ) : (
                                      <span className="truncate text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
                                        {item.student.lastName}, {item.student.firstName}
                                      </span>
                                    )}
                                    {rankNum <= 3 && <VerifiedBadge className="h-3 w-3" />}
                                  </div>
                                  {item.student.studentNumber && (
                                    <p className="font-mono text-[10px]" style={{ color: 'var(--muted)' }}>
                                      {item.student.studentNumber}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-2.5 text-xs hidden sm:table-cell" style={{ color: 'var(--muted)' }}>
                              {item.section?.name || '—'}
                            </td>

                            <td className="px-4 py-2.5 hidden md:table-cell">
                              <SegmentedProgress
                                value={item.progressPercent}
                                segments={8}
                                tone={rankNum === 1 ? 'amber' : 'brand'}
                                className="w-24"
                                label={`${item.student.firstName} score`}
                              />
                            </td>

                            <td className="px-4 py-2.5 text-right font-mono text-xs font-bold" style={{ color: 'var(--ink)' }}>
                              {item.ratingValue || item.displayPoints}
                            </td>

                            <td className="px-4 py-2.5 text-right">
                              {item.percentageValue ? (
                                <span
                                  className="inline-block rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold"
                                  style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                                >
                                  {item.percentageValue}
                                </span>
                              ) : (
                                <span className="text-xs" style={{ color: 'var(--muted)' }}>—</span>
                              )}
                            </td>

                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedBadgeStudent({ ...item, rank: rankNum })}
                                className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium transition-colors hover:bg-[var(--tint)] cursor-pointer"
                                style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                                title="Open honor badge"
                              >
                                <Share2 className="h-3 w-3" style={{ color: 'var(--brand)' }} />
                                <span>Badge</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="px-6 py-10 text-center">
                  <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                    No learners matched &ldquo;{listSearch}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => setListSearch('')}
                    className="btn-secondary mt-3 h-8 px-3 text-xs cursor-pointer"
                  >
                    Clear Search
                  </button>
                </div>
              )}

              {/* Compact Footer */}
              <div
                className="flex items-center justify-between px-4 py-2.5 text-[11px]"
                style={{ borderTop: '1px solid var(--line)', color: 'var(--muted)' }}
              >
                <span className="font-mono">
                  Showing {filteredListStudents.length} of {rankings.length}
                </span>
                <span>eSIMS Academic Standings</span>
              </div>
            </section>
          </div>
        ) : (
          <div className="workspace-panel">
            <EmptyState
              icon={Medal}
              title="No ranked students yet"
              description="No recorded scores matched your active filter. Adjust the filters above or preview sample rankings."
              ghostGrid
              action={
                <button
                  type="button"
                  onClick={() => setShowDemoPreview(true)}
                  className="btn-primary h-9 px-3.5 text-xs cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Preview Sample Leaderboard</span>
                </button>
              }
            />
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
          CLEAN COMPACT SHAREABLE BADGE MODAL (3 THEMES)
          ══════════════════════════════════════════════════════════════ */}
      {selectedBadgeStudent && (() => {
        const rank = selectedBadgeStudent.rank || 1;
        const isLightTheme = badgeTheme === 'editorial';
        const isGlassTheme = badgeTheme === 'glass';

        const rankAccentColor =
          rank === 1 ? '#D97706' : rank === 2 ? '#0AA64F' : rank === 3 ? '#EA580C' : '#0AA64F';
        const rankBorderStyle =
          rank === 1
            ? '2.5px solid #F59E0B'
            : rank === 2
              ? isLightTheme ? '2.5px solid #64748B' : '2.5px solid #A7F3D0'
              : rank === 3
                ? '2.5px solid #F97316'
                : isLightTheme ? '2px solid #0AA64F' : '2px solid rgba(110, 231, 183, 0.55)';

        const badgeCardStyle = isLightTheme
          ? {
              background: '#FFFFFF',
              border: '1px solid #D9E5DD',
              boxShadow: '0 16px 38px -16px rgba(6, 26, 17, 0.22)',
            }
          : isGlassTheme
            ? {
                background: 'rgba(7, 26, 17, 0.84)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                border: '1px solid rgba(110, 231, 183, 0.28)',
                boxShadow: '0 20px 44px -16px rgba(0, 0, 0, 0.65)',
              }
            : {
                background: 'linear-gradient(155deg, #071910 0%, #0E3120 100%)',
                border: '1px solid rgba(251, 191, 36, 0.35)',
                boxShadow: '0 20px 44px -16px rgba(0, 0, 0, 0.72)',
              };

        const rankPillStyle = isLightTheme
          ? rank === 1
            ? { backgroundColor: '#FEF3C7', color: '#92400E' }
            : rank === 2
              ? { backgroundColor: '#E2E8F0', color: '#1E293B' }
              : rank === 3
                ? { backgroundColor: '#FFEDD5', color: '#9A3412' }
                : { backgroundColor: '#DFF5E6', color: '#076E34' }
          : rank === 1
            ? { backgroundColor: 'rgba(245, 158, 11, 0.2)', color: '#FDE68A' }
            : rank === 2
              ? { backgroundColor: 'rgba(167, 243, 208, 0.16)', color: '#D1FAE5' }
              : rank === 3
                ? { backgroundColor: 'rgba(249, 115, 22, 0.2)', color: '#FDBA74' }
                : { backgroundColor: 'rgba(16, 185, 129, 0.18)', color: '#A7F3D0' };

        return createPortal(
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Shareable honor badge"
          >
            <div
              className="modal-backdrop fixed inset-0 animate-backdrop-in"
              onClick={() => setSelectedBadgeStudent(null)}
            />
            <div
              className="modal-surface relative z-10 w-full max-w-[400px] rounded-[20px] p-5 animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow" style={{ color: 'var(--brand)' }}>Honor Badge</p>
                  <h3 className="mt-0.5 text-base font-bold" style={{ color: 'var(--ink)' }}>
                    Shareable Student Card
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBadgeStudent(null)}
                  className="rounded-lg p-1.5 transition-colors hover:bg-[var(--tint-soft)] cursor-pointer"
                  style={{ color: 'var(--muted)' }}
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 3-Way Theme Switcher */}
              <div
                className="mt-3.5 grid grid-cols-3 gap-1 rounded-xl p-1"
                style={{ backgroundColor: 'var(--tint-soft)' }}
              >
                {[
                  { id: 'editorial', label: 'Editorial' },
                  { id: 'glass', label: 'Glass PNG' },
                  { id: 'obsidian', label: 'Dark Gold' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBadgeTheme(opt.id)}
                    className="h-7 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                    style={
                      badgeTheme === opt.id
                        ? { backgroundColor: 'var(--surface)', color: 'var(--ink)', boxShadow: 'var(--shadow-card)' }
                        : { color: 'var(--muted)' }
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Preview Stage */}
              <div
                className="mt-3.5 flex items-center justify-center overflow-hidden rounded-[16px] p-5"
                style={{
                  border: '1px solid var(--line)',
                  backgroundImage: isGlassTheme
                    ? `
                      linear-gradient(45deg, rgba(128,128,128,0.12) 25%, transparent 25%),
                      linear-gradient(-45deg, rgba(128,128,128,0.12) 25%, transparent 25%),
                      linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.12) 75%),
                      linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.12) 75%)
                    `
                    : 'none',
                  backgroundSize: '14px 14px',
                  backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
                  backgroundColor: isGlassTheme ? '#111915' : 'var(--tint-soft)',
                }}
              >
                {/* ── EXPORTABLE BADGE CARD ── */}
                <div
                  ref={badgeRef}
                  className="relative w-[292px] shrink-0 select-none overflow-hidden rounded-[22px] transition-all duration-200"
                  style={badgeCardStyle}
                >
                  {/* Subtle Top Accent Bar */}
                  <div
                    className="h-1 w-full"
                    style={{ background: `linear-gradient(90deg, #0AA64F 0%, ${rankAccentColor} 100%)` }}
                  />

                  {/* Top Row */}
                  <div
                    className="flex items-center justify-between px-4 py-3"
                    style={{
                      borderBottom: isLightTheme ? '1px solid #E5EFE8' : '1px solid rgba(255, 255, 255, 0.08)',
                    }}
                  >
                    <span
                      className="font-mono text-[10px] font-bold uppercase tracking-[0.12em]"
                      style={{ color: isLightTheme ? '#5A6660' : 'rgba(209, 250, 229, 0.72)' }}
                    >
                      eSIMS Honors
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                      style={
                        isLightTheme
                          ? { backgroundColor: '#DFF5E6', color: '#076E34' }
                          : { backgroundColor: 'rgba(10, 166, 79, 0.2)', color: '#6EE7B7' }
                      }
                    >
                      <VerifiedBadge className="h-3 w-3" />
                      <span>Verified</span>
                    </span>
                  </div>

                  {/* Body */}
                  <div className="px-4 py-4 text-center">
                    <div
                      className="inline-flex items-center gap-1 rounded-full px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
                      style={rankPillStyle}
                    >
                      {rank === 1 ? (
                        <Trophy className="h-3 w-3" />
                      ) : rank <= 3 ? (
                        <Medal className="h-3 w-3" />
                      ) : (
                        <Award className="h-3 w-3" />
                      )}
                      <span>{getOrdinalRank(rank)}</span>
                    </div>

                    <div
                      className="mx-auto mt-3 mb-2.5 flex h-16 w-16 items-center justify-center overflow-hidden rounded-full text-lg font-bold"
                      style={{
                        backgroundColor: isLightTheme ? '#ECF6EF' : '#0B281A',
                        color: isLightTheme ? '#0E1712' : '#FFFFFF',
                        border: rankBorderStyle,
                      }}
                    >
                      {selectedBadgeStudent.student.avatar ? (
                        <img src={selectedBadgeStudent.student.avatar} alt="" className="h-full w-full object-cover" />
                      ) : (
                        getStudentInitials(selectedBadgeStudent.student)
                      )}
                    </div>

                    <h4
                      className="truncate text-[17px] font-bold tracking-[-0.02em]"
                      style={{ color: isLightTheme ? '#0E1712' : '#FFFFFF' }}
                    >
                      {selectedBadgeStudent.student.firstName} {selectedBadgeStudent.student.lastName}
                    </h4>

                    {selectedBadgeStudent.student.studentNumber && (
                      <p
                        className="mt-0.5 font-mono text-[10px]"
                        style={{ color: isLightTheme ? '#6B7872' : 'rgba(209, 250, 229, 0.65)' }}
                      >
                        {selectedBadgeStudent.student.studentNumber}
                      </p>
                    )}

                    {/* 2-Col Metrics */}
                    <div
                      className="mt-3.5 grid grid-cols-2 gap-2 rounded-xl p-2"
                      style={
                        isLightTheme
                          ? { backgroundColor: '#F3F8F5', border: '1px solid #E1ECE5' }
                          : { backgroundColor: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(255, 255, 255, 0.1)' }
                      }
                    >
                      <div>
                        <p
                          className="font-mono text-base font-bold"
                          style={{ color: isLightTheme ? '#0E1712' : '#FFFFFF' }}
                        >
                          {selectedBadgeStudent.ratingValue || selectedBadgeStudent.displayPoints}
                        </p>
                        <p
                          className="text-[9px] font-semibold uppercase tracking-wider"
                          style={{ color: isLightTheme ? '#6B7872' : 'rgba(209, 250, 229, 0.6)' }}
                        >
                          Rating
                        </p>
                      </div>
                      <div
                        style={{ borderLeft: isLightTheme ? '1px solid #E1ECE5' : '1px solid rgba(255, 255, 255, 0.1)' }}
                      >
                        <p
                          className="font-mono text-base font-bold"
                          style={{ color: isLightTheme ? '#0AA64F' : '#34D399' }}
                        >
                          {selectedBadgeStudent.percentageValue || '—'}
                        </p>
                        <p
                          className="text-[9px] font-semibold uppercase tracking-wider"
                          style={{ color: isLightTheme ? '#6B7872' : 'rgba(209, 250, 229, 0.6)' }}
                        >
                          Score
                        </p>
                      </div>
                    </div>

                    <p
                      className="mt-2.5 truncate text-[11px]"
                      style={{ color: isLightTheme ? '#5A6660' : 'rgba(209, 250, 229, 0.7)' }}
                    >
                      {selectedBadgeStudent.section?.name || currentSection?.name || 'All Sections'} · {activeFilterLabel}
                    </p>
                  </div>

                  {/* Footer */}
                  <div
                    className="flex items-center justify-between px-4 py-2 text-[9px]"
                    style={{
                      borderTop: isLightTheme ? '1px solid #E5EFE8' : '1px solid rgba(255, 255, 255, 0.08)',
                      color: isLightTheme ? '#6B7872' : 'rgba(209, 250, 229, 0.5)',
                    }}
                  >
                    <span className="font-mono">
                      eSIMS-{String(selectedBadgeStudent.student.id || 'DEMO').slice(0, 6).toUpperCase()}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-[#0AA64F]" />
                      {new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCopyBadge}
                  className="btn-secondary h-8 px-3 text-xs cursor-pointer"
                >
                  {isCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBadge}
                  disabled={isDownloadingBadge}
                  className="btn-primary h-8 px-3.5 text-xs cursor-pointer"
                >
                  <Download className={`h-3.5 w-3.5 ${isDownloadingBadge ? 'animate-pulse' : ''}`} />
                  <span>{isDownloadingBadge ? 'Saving...' : 'Download PNG'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}
    </div>
  );
}
