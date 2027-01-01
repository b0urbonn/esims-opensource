import { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { computeFinalGrade, resolveStudentRemark } from '../utils/gradeComputation';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, CartesianGrid } from 'recharts';
import { GitCompareArrows, Users, TrendingUp, Award, AlertTriangle } from '../icons';
import { EmptyState, Reveal, SegmentedProgress } from '../components/ui/DesignPrimitives';

const PIE_COLORS = ['#0AA64F', '#DC2626', '#F59E0B'];
const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#101613',
  border: 'none',
  borderRadius: '14px',
  color: '#f2f6f3',
  fontSize: 12,
  padding: '10px 14px',
  boxShadow: '0 12px 32px rgba(16, 22, 19, 0.25)',
};

function computeSectionStats(sectionId, data, gradeSettings) {
  const students = (data.students || []).filter(
    (s) => s.sectionId === sectionId && !['dropped', 'unofficially_dropped'].includes(s.remark)
  );
  const written = (data.writtenAssessments || []).filter((w) => w.sectionId === sectionId);
  const activities = (data.performanceActivities || []).filter((p) => p.sectionId === sectionId);
  const attendance = (data.attendanceRecords || []).filter((a) => a.sectionId === sectionId);
  const exams = (data.majorExams || []).filter((m) => m.sectionId === sectionId);
  const customAssessments = (data.customAssessments || []).filter((a) => a.sectionId === sectionId);

  const grades = students.map((s) => {
    const g = computeFinalGrade(s.id, {
      writtenAssessments: written,
      performanceActivities: activities,
      attendanceRecords: attendance,
      majorExams: exams,
      customAssessments,
    }, gradeSettings);
    return { student: s, ...g, resolved: resolveStudentRemark(s, g) };
  });

  const withGrades = grades.filter((g) => g.gradePoint != null);
  const completedGrades = grades.filter((g) => g.resolved.isComplete);
  const passed = completedGrades.filter((g) => g.resolved.code === 'PASSED').length;
  const failed = completedGrades.filter((g) => g.resolved.code === 'FAILED').length;
  const incomplete = grades.filter((g) => g.resolved.code === 'INC').length;
  const avg = withGrades.length ? withGrades.reduce((s, g) => s + g.gradePoint, 0) / withGrades.length : null;
  const avgPct = withGrades.length ? withGrades.reduce((s, g) => s + (g.percentage || 0), 0) / withGrades.length : null;
  const passRate = completedGrades.length ? Math.round((passed / completedGrades.length) * 100) : null;

  const dist = [
    { range: '1.0–1.5', count: 0 },
    { range: '1.6–2.0', count: 0 },
    { range: '2.1–2.5', count: 0 },
    { range: '2.6–3.0', count: 0 },
    { range: '3.1–5.0', count: 0 },
  ];
  withGrades.forEach((g) => {
    if (g.gradePoint <= 1.5) dist[0].count += 1;
    else if (g.gradePoint <= 2.0) dist[1].count += 1;
    else if (g.gradePoint <= 2.5) dist[2].count += 1;
    else if (g.gradePoint <= 3.0) dist[3].count += 1;
    else dist[4].count += 1;
  });

  const best = withGrades.length ? Math.min(...withGrades.map((g) => g.gradePoint)) : null;
  const worst = withGrades.length ? Math.max(...withGrades.map((g) => g.gradePoint)) : null;

  return {
    total: students.length,
    graded: completedGrades.length,
    passed,
    failed,
    incomplete,
    avg,
    avgPct,
    passRate,
    best,
    worst,
    distribution: dist,
    assessmentCount: written.length + activities.length + exams.length + customAssessments.length,
    attendanceCount: attendance.length,
  };
}

function Metric({ icon, label, value, tone = 'default' }) {
  const MetricIcon = icon;
  return (
    <div className="rounded-[14px] p-3.5" style={{ backgroundColor: 'var(--tint-soft)' }}>
      <div className="flex items-center gap-1.5">
        <MetricIcon className="h-3.5 w-3.5" style={{ color: 'var(--muted)' }} />
        <span className="eyebrow">{label}</span>
      </div>
      <p
        className="font-mono-num mt-1.5 text-[22px] font-bold leading-none"
        style={{
          color: tone === 'good' ? 'var(--brand-ink)' : tone === 'bad' ? 'var(--danger)' : 'var(--ink)',
        }}
      >
        {value}
      </p>
    </div>
  );
}

export default function SectionComparison() {
  const { data, getActiveSections, getGradeSettingsForCourse } = useData();
  const activeSections = getActiveSections();
  const [sectionA, setSectionA] = useState('');
  const [sectionB, setSectionB] = useState('');

  const sectionOptions = useMemo(() => activeSections.map((s) => {
    const course = data.courses.find((c) => c.id === s.courseId);
    return { id: s.id, label: `${course?.name || '?'} — ${s.name}` };
  }), [activeSections, data.courses]);

  const validA = sectionOptions.some((o) => o.id === sectionA) ? sectionA : '';
  const validB = sectionOptions.some((o) => o.id === sectionB) ? sectionB : '';

  const statsA = useMemo(() => {
    const section = activeSections.find((item) => item.id === validA);
    return validA ? computeSectionStats(validA, data, getGradeSettingsForCourse(section?.courseId)) : null;
  }, [validA, activeSections, data, getGradeSettingsForCourse]);

  const statsB = useMemo(() => {
    const section = activeSections.find((item) => item.id === validB);
    return validB ? computeSectionStats(validB, data, getGradeSettingsForCourse(section?.courseId)) : null;
  }, [validB, activeSections, data, getGradeSettingsForCourse]);

  const labelA = sectionOptions.find((o) => o.id === validA)?.label || 'Section A';
  const labelB = sectionOptions.find((o) => o.id === validB)?.label || 'Section B';

  const comparisonChart = (statsA && statsB) ? [
    { metric: 'Avg GP', A: statsA.avg ? +statsA.avg.toFixed(2) : 0, B: statsB.avg ? +statsB.avg.toFixed(2) : 0 },
    { metric: 'Pass Rate %', A: statsA.passRate || 0, B: statsB.passRate || 0 },
    { metric: 'Learners', A: statsA.total, B: statsB.total },
    { metric: 'Assessments', A: statsA.assessmentCount, B: statsB.assessmentCount },
  ] : [];

  const distChart = (statsA && statsB) ? statsA.distribution.map((d, i) => ({
    range: d.range,
    A: d.count,
    B: statsB.distribution[i].count,
  })) : [];

  return (
    <div className="workspace-page">
      <Reveal delay={0} immediate>
        <p className="eyebrow" style={{ color: 'var(--brand)' }}>Benchmark</p>
        <h1 className="mt-2 text-[34px] font-bold tracking-[-0.032em] sm:text-[40px]" style={{ color: 'var(--ink)' }}>
          Section comparison
        </h1>
        <p className="mt-1.5 max-w-2xl text-[15px]" style={{ color: 'var(--muted)' }}>
          Compare pass rates, grade distribution, and assessment progress between any two active sections.
        </p>
      </Reveal>

      {/* Section Selectors */}
      <Reveal delay={60} immediate>
        <section className="workspace-panel grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="compare-section-a" className="label flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: '#101613' }} />
              <span>Section A</span>
            </label>
            <select
              id="compare-section-a"
              className="select-field"
              value={validA}
              onChange={(e) => setSectionA(e.target.value)}
            >
              <option value="">Select first section...</option>
              {sectionOptions.filter((o) => o.id !== validB).map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="compare-section-b" className="label flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--brand)' }} />
              <span>Section B</span>
            </label>
            <select
              id="compare-section-b"
              className="select-field"
              value={validB}
              onChange={(e) => setSectionB(e.target.value)}
            >
              <option value="">Select second section...</option>
              {sectionOptions.filter((o) => o.id !== validA).map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
        </section>
      </Reveal>

      {statsA && statsB ? (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {[
              { stats: statsA, label: labelA, dot: '#101613' },
              { stats: statsB, label: labelB, dot: 'var(--brand)' },
            ].map(({ stats, label, dot }, idx) => (
              <Reveal key={label} delay={idx * 70}>
                <div className="workspace-panel space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: dot }} />
                    <h3 className="truncate text-[16px] font-bold" style={{ color: 'var(--ink)' }}>{label}</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <Metric icon={Users} label="Learners" value={stats.total} />
                    <Metric icon={TrendingUp} label="Avg Grade" value={stats.avg?.toFixed(2) || '—'} />
                    <Metric icon={Award} label="Pass Rate" value={stats.passRate != null ? `${stats.passRate}%` : '—'} tone={stats.passRate >= 75 ? 'good' : 'default'} />
                    <Metric icon={AlertTriangle} label="Failed" value={stats.failed} tone={stats.failed > 0 ? 'bad' : 'default'} />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="eyebrow">Pass rate</span>
                      <span className="font-mono-num font-semibold" style={{ color: 'var(--brand-ink)' }}>
                        {stats.passRate != null ? `${stats.passRate}%` : '—'}
                      </span>
                    </div>
                    <SegmentedProgress value={stats.passRate || 0} segments={10} />
                  </div>

                  <div
                    className="font-mono-num flex flex-wrap justify-between gap-2 pt-3 text-[11px]"
                    style={{ borderTop: '1px solid var(--line)', color: 'var(--muted)' }}
                  >
                    <span>Best {stats.best?.toFixed(2) || '—'} · Low {stats.worst?.toFixed(2) || '—'}</span>
                    <span>{stats.graded}/{stats.total} complete{stats.incomplete > 0 ? ` · ${stats.incomplete} INC` : ''} · {stats.assessmentCount} items</span>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delay={70}>
            <div className="workspace-panel">
              <p className="eyebrow" style={{ color: 'var(--brand)' }}>Overview</p>
              <h3 className="mt-1 mb-4 text-[19px] font-bold" style={{ color: 'var(--ink)' }}>Side-by-side metrics</h3>
              <ResponsiveContainer width="100%" height={290}>
                <BarChart data={comparisonChart} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="metric" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(value, name) => [value, name === 'A' ? labelA : labelB]} />
                  <Legend formatter={(v) => (v === 'A' ? labelA : labelB)} />
                  <Bar dataKey="A" name="A" fill="#101613" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="B" name="B" fill="#0AA64F" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Reveal>

          <Reveal delay={110}>
            <div className="workspace-panel">
              <p className="eyebrow" style={{ color: 'var(--brand)' }}>Spread</p>
              <h3 className="mt-1 mb-4 text-[19px] font-bold" style={{ color: 'var(--ink)' }}>Grade distribution</h3>
              <ResponsiveContainer width="100%" height={290}>
                <BarChart data={distChart} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="range" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(value, name) => [value, name === 'A' ? labelA : labelB]} />
                  <Legend formatter={(v) => (v === 'A' ? labelA : labelB)} />
                  <Bar dataKey="A" name="A" fill="#101613" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="B" name="B" fill="#0AA64F" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Reveal>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {[{ stats: statsA, label: labelA }, { stats: statsB, label: labelB }].map(({ stats, label }, idx) => (
              <Reveal key={label} delay={idx * 70}>
                <div className="workspace-panel">
                  <h3 className="mb-2 text-center text-[15px] font-bold" style={{ color: 'var(--ink)' }}>{label}</h3>
                  {stats.total > 0 ? (
                    <ResponsiveContainer width="100%" height={210}>
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Passed', value: stats.passed, color: PIE_COLORS[0] },
                            { name: 'Failed', value: stats.failed, color: PIE_COLORS[1] },
                            { name: 'INC', value: stats.incomplete, color: PIE_COLORS[2] },
                          ].filter((entry) => entry.value > 0)}
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={80}
                          paddingAngle={4}
                          dataKey="value"
                          label={({ name, value }) => `${name}: ${value}`}
                        >
                          {[
                            { name: 'Passed', value: stats.passed, color: PIE_COLORS[0] },
                            { name: 'Failed', value: stats.failed, color: PIE_COLORS[1] },
                            { name: 'INC', value: stats.incomplete, color: PIE_COLORS[2] },
                          ].filter((entry) => entry.value > 0).map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyState icon={Award} title="No enrolled learners" description="Add learners and assessment scores to see status breakdown." />
                  )}
                </div>
              </Reveal>
            ))}
          </div>
        </>
      ) : (
        <Reveal delay={110}>
          <div className="workspace-panel">
            <EmptyState
              icon={GitCompareArrows}
              title="Select two sections to compare"
              description="Pick Section A and Section B above to visualize side-by-side pass rates, averages, and grade spread."
              ghostGrid
            />
          </div>
        </Reveal>
      )}
    </div>
  );
}
