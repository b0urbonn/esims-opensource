import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  UserRound,
  UsersRound,
} from '../icons';
import { useData } from '../context/DataContext';
import { computeFinalGrade, resolveStudentRemark, getRemarkToneStyle } from '../utils/gradeComputation';
import { EmptyState, Reveal } from '../components/ui/DesignPrimitives';

const valueOrDash = (value) => value || 'Not provided';

function SectionHeading({ eyebrow, title, icon, tone = 'brand' }) {
  const HeadingIcon = icon;
  const colorStyle = tone === 'amber' ? { color: 'var(--amber)' } : { color: 'var(--brand)' };

  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div>
        <p className="eyebrow" style={colorStyle}>{eyebrow}</p>
        <h2 className="mt-1 text-[19px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>{title}</h2>
      </div>
      <HeadingIcon className="h-5 w-5" style={colorStyle} aria-hidden="true" />
    </div>
  );
}

function DetailRow({ icon, label, value, className = '' }) {
  const RowIcon = icon;
  return (
    <div className={`flex min-w-0 gap-3 rounded-[16px] p-4 ${className}`} style={{ backgroundColor: 'var(--tint-soft)' }}>
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
        style={{ backgroundColor: 'var(--surface)', color: 'var(--muted)', boxShadow: 'var(--shadow-card)' }}
      >
        <RowIcon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <dt className="eyebrow">{label}</dt>
        <dd className="mt-1 break-words whitespace-pre-line text-sm font-medium leading-6" style={{ color: 'var(--ink)' }}>{valueOrDash(value)}</dd>
      </div>
    </div>
  );
}

export default function StudentProfile() {
  const { studentId } = useParams();
  const { data, isSectionArchived, getGradeSettingsForCourse } = useData();
  const student = data.students.find((item) => item.id === studentId);

  if (!student) {
    return (
      <div className="workspace-page">
        <EmptyState
          icon={UserRound}
          title="Student not found"
          description="This student record may have been removed or is no longer available."
          action={
            <Link to="/students" className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to students
            </Link>
          }
        />
      </div>
    );
  }

  const section = data.sections.find((item) => item.id === student.sectionId);
  const course = section ? data.courses.find((item) => item.id === section.courseId) : null;
  const semester = course?.semesterId ? data.semesters?.find((item) => item.id === course.semesterId) : null;
  const academicYear = semester?.academicYearId
    ? data.academicYears?.find((item) => item.id === semester.academicYearId)
    : null;
  const computeEnrollmentRemark = (enrollmentStudent, enrollmentCourse) => {
    const gradeSettings = getGradeSettingsForCourse(enrollmentCourse?.id);
    const grade = computeFinalGrade(enrollmentStudent.id, {
      writtenAssessments: (data.writtenAssessments || []).filter((w) => w.sectionId === enrollmentStudent.sectionId),
      performanceActivities: (data.performanceActivities || []).filter((p) => p.sectionId === enrollmentStudent.sectionId),
      attendanceRecords: (data.attendanceRecords || []).filter((a) => a.sectionId === enrollmentStudent.sectionId),
      majorExams: (data.majorExams || []).filter((m) => m.sectionId === enrollmentStudent.sectionId),
      customAssessments: (data.customAssessments || []).filter((c) => c.sectionId === enrollmentStudent.sectionId),
    }, gradeSettings);
    return resolveStudentRemark(enrollmentStudent, grade);
  };

  const enrollmentDetails = data.students
    .filter((item) => student.studentNumber?.trim()
      ? item.studentNumber?.trim().toLowerCase() === student.studentNumber.trim().toLowerCase()
      : item.id === student.id)
    .map((item) => {
      const enrollmentSection = data.sections.find((sectionItem) => sectionItem.id === item.sectionId);
      const enrollmentCourse = enrollmentSection ? data.courses.find((courseItem) => courseItem.id === enrollmentSection.courseId) : null;
      const enrollmentSemester = enrollmentCourse?.semesterId ? data.semesters?.find((semesterItem) => semesterItem.id === enrollmentCourse.semesterId) : null;
      const isArchived = enrollmentSection ? isSectionArchived(enrollmentSection.id) : false;
      const resolved = computeEnrollmentRemark(item, enrollmentCourse);
      return { student: item, section: enrollmentSection, course: enrollmentCourse, semester: enrollmentSemester, isArchived, resolved };
    })
    .filter((item, index, items) => item.section?.id && items.findIndex((candidate) => candidate.section?.id === item.section.id) === index);
  const resolvedRemark = computeEnrollmentRemark(student, course);
  const fullName = [
    student.lastName ? `${student.lastName},` : '',
    student.firstName,
    student.middleName,
  ].filter(Boolean).join(' ') || 'Unnamed student';
  const initials = `${student.firstName?.charAt(0) || ''}${student.lastName?.charAt(0) || ''}`.toUpperCase() || 'S';

  return (
    <div className="workspace-page space-y-6">
      <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/students" className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold transition" style={{ color: 'var(--muted)' }}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Students
          </Link>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Learner Profile</p>
          <h1 className="mt-1.5 text-[30px] font-bold tracking-[-0.032em] sm:text-[36px]" style={{ color: 'var(--ink)' }}>{fullName}</h1>
          <p className="mt-1 text-sm font-mono" style={{ color: 'var(--muted)' }}>Student ID: {valueOrDash(student.studentNumber)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/student-grades/${student.id}`} className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            View grades
          </Link>
          {section && (
            <Link to={`/sections/${section.id}/students`} className="btn-secondary !rounded-full inline-flex items-center gap-2 text-xs">
              <UserRound className="h-4 w-4" aria-hidden="true" />
              Manage record
            </Link>
          )}
        </div>
      </Reveal>

      <Reveal
        delay={40}
        className="relative overflow-hidden rounded-[24px] p-6 sm:p-7 text-white"
        style={{ background: 'linear-gradient(135deg, #0AA64F 0%, #077D3C 55%, #0B3B22 100%)', boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] text-xl font-bold text-white sm:h-20 sm:w-20 sm:text-2xl"
              style={{ backgroundColor: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.2)' }}
              aria-hidden="true"
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={getRemarkToneStyle(resolvedRemark.tone)}
                  title={resolvedRemark.reason}
                >
                  {resolvedRemark.fullLabel} ({resolvedRemark.shortLabel})
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  {student.gender || 'Gender not set'}
                </span>
              </div>
              <p className="mt-3 truncate text-lg font-bold text-white">
                {enrollmentDetails.length ? `${enrollmentDetails.length} course enrollment${enrollmentDetails.length === 1 ? '' : 's'}` : 'No course assigned'}
              </p>
              <p className="mt-0.5 truncate text-sm text-emerald-100/90">{course?.name || 'No section assigned'}</p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:min-w-[390px]">
            <div className="rounded-[14px] bg-black/20 p-3.5 backdrop-blur-sm">
              <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-100/80">Semester</dt>
              <dd className="mt-1 text-sm font-semibold text-white">{valueOrDash(semester?.name || course?.semester)}</dd>
            </div>
            <div className="rounded-[14px] bg-black/20 p-3.5 backdrop-blur-sm">
              <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-100/80">Academic Year</dt>
              <dd className="mt-1 text-sm font-semibold text-white">{valueOrDash(academicYear?.name)}</dd>
            </div>
            <div className="rounded-[14px] bg-black/20 p-3.5 backdrop-blur-sm">
              <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-100/80">Record Type</dt>
              <dd className="mt-1 text-sm font-semibold text-white">Learner</dd>
            </div>
          </dl>
        </div>
      </Reveal>

      <div className="grid gap-5 xl:grid-cols-2">
        <Reveal delay={80} className="rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <SectionHeading eyebrow="Personal details" title="Contact information" icon={UserRound} />
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailRow icon={Mail} label="Email" value={student.email} />
            <DetailRow icon={Phone} label="Contact number" value={student.contact} />
            <DetailRow icon={MapPin} label="Home address" value={student.address} className="sm:col-span-2" />
          </dl>
        </Reveal>

        <Reveal delay={110} className="rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <SectionHeading eyebrow="Emergency contact" title="Parent / Guardian" icon={UsersRound} tone="amber" />
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailRow icon={UserRound} label="Name" value={student.parentName} />
            <DetailRow icon={UsersRound} label="Relationship" value={student.parentRelationship} />
            <DetailRow icon={Phone} label="Contact number" value={student.parentContact} />
            <DetailRow icon={Mail} label="Email" value={student.parentEmail} />
            <DetailRow icon={MapPin} label="Address" value={student.parentAddress} className="sm:col-span-2" />
          </dl>
        </Reveal>
      </div>

      <Reveal delay={140} className="rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
        <SectionHeading eyebrow="Academic placement" title="Course Enrollments" icon={BookOpen} />
        {enrollmentDetails.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {enrollmentDetails.map(({ student: enrollmentStudent, section: enrollmentSection, course: enrollmentCourse, semester: enrollmentSemester, isArchived, resolved }) => (
              <div key={enrollmentSection.id} className="rounded-[16px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
                <div className="flex items-center justify-between gap-2">
                  <p className="eyebrow" style={{ color: 'var(--brand)' }}>Course enrollment</p>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={getRemarkToneStyle(resolved.tone)}
                      title={resolved.reason}
                    >
                      {resolved.shortLabel}
                    </span>
                    {isArchived && (
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber-ink)' }}>
                        Archived
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-2 font-bold" style={{ color: 'var(--ink)' }}>{enrollmentCourse?.name || 'Course not assigned'}</p>
                <p className="mt-0.5 text-sm" style={{ color: 'var(--muted)' }}>{enrollmentSection.name}</p>
                <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                  {enrollmentSemester?.name || enrollmentCourse?.semester || 'Semester not set'}
                  {enrollmentCourse?.code ? ` · ${enrollmentCourse.code}` : ''}
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <Link to={`/student-grades/${enrollmentStudent.id}`} className="text-xs font-semibold hover:underline" style={{ color: 'var(--brand)' }}>View grades</Link>
                  <Link to={`/grading/${enrollmentSection.id}`} className="text-xs font-semibold hover:underline" style={{ color: 'var(--muted)' }}>Class grading</Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm" style={{ color: 'var(--muted)' }}>No course enrollments are assigned.</p>
        )}
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 pt-1">
          <Link to={`/student-grades/${student.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold transition" style={{ color: 'var(--brand)' }}>
            Open grade report <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          {section && (
            <Link to={`/grading/${section.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold transition" style={{ color: 'var(--muted)' }}>
              Open class grading <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </Reveal>
    </div>
  );
}