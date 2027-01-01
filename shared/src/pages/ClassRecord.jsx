import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useData } from '../context/DataContext';
import {
  computeFinalGrade,
  computeAttendancePercentage,
  computeStudentRanks,
  resolveStudentRemark,
  leafCategories,
} from '../utils/gradeComputation';
import { itemCode, itemCodes } from '../utils/itemCodes';
import { displayScore } from '../utils/scoring';
import { fitToPage } from '../utils/printFit';
import { FileSpreadsheet, Download, Printer, ChevronRight, Maximize2, Minimize2, FileText, FileType } from '../icons';
import { useToast } from '../components/Toast';
import { EmptyState, Reveal, SegmentedProgress } from '../components/ui/DesignPrimitives';
import * as XLSX from 'xlsx';
import { Document, Packer, Paragraph, Table as DocxTable, TableRow, TableCell, WidthType } from 'docx';

const CATEGORY_STYLES = [
  { header: 'bg-blue-50 dark:bg-blue-900/20', subHeader: 'bg-blue-50/50', rating: 'bg-blue-100/50', cell: 'bg-blue-50/20', cellRating: 'bg-blue-100/30' },
  { header: 'bg-yellow-50 dark:bg-yellow-900/20', subHeader: 'bg-yellow-50/50', rating: 'bg-yellow-100/50', cell: 'bg-yellow-50/20', cellRating: 'bg-yellow-100/30' },
  { header: 'bg-green-50 dark:bg-green-900/20', subHeader: 'bg-green-50/50', rating: 'bg-green-100/50', cell: 'bg-green-50/20', cellRating: 'bg-green-100/30' },
  { header: 'bg-purple-50 dark:bg-purple-900/20', subHeader: 'bg-purple-50/50', rating: 'bg-purple-100/50', cell: 'bg-purple-50/20', cellRating: 'bg-purple-100/30' },
  { header: 'bg-amber-50 dark:bg-amber-900/20', subHeader: 'bg-amber-50/50', rating: 'bg-amber-100/50', cell: 'bg-amber-50/20', cellRating: 'bg-amber-100/30' },
  { header: 'bg-rose-50 dark:bg-rose-900/20', subHeader: 'bg-rose-50/50', rating: 'bg-rose-100/50', cell: 'bg-rose-50/20', cellRating: 'bg-rose-100/30' },
  { header: 'bg-cyan-50 dark:bg-cyan-900/20', subHeader: 'bg-cyan-50/50', rating: 'bg-cyan-100/50', cell: 'bg-cyan-50/20', cellRating: 'bg-cyan-100/30' },
  { header: 'bg-emerald-50 dark:bg-emerald-900/20', subHeader: 'bg-emerald-50/50', rating: 'bg-emerald-100/50', cell: 'bg-emerald-50/20', cellRating: 'bg-emerald-100/30' },
];

// Rows kept on the same page as the signatures.
const ROWS_WITH_SIGNATURES = 5;

function RecordBody({ rows, columns, footer }) {
  const split = Math.max(0, rows.length - ROWS_WITH_SIGNATURES);
  return (
    <>
      <tbody>{rows.slice(0, split)}</tbody>
      <tbody className="record-tail">
        {rows.slice(split)}
        <tr className="record-sign hidden print:table-row">
          <td colSpan={columns}>
            <div className="record-sign-inner">{footer}</div>
          </td>
        </tr>
      </tbody>
    </>
  );
}

export default function ClassRecord() {
  const { data, getActiveCourses, getActiveSections, getGradeSettingsForCourse } = useData();
  const { addToast } = useToast();
  const [selectedSection, setSelectedSection] = useState('');
  const [isFullView, setIsFullView] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [preview, setPreview] = useState(null); // { url, fileName } of the PDF about to be printed
  const [preparedBy, setPreparedBy] = useState(() => {
    try {
      return localStorage.getItem('sims_print_prepared_by') || '';
    } catch {
      return '';
    }
  });
  const [reviewedBy, setReviewedBy] = useState(() => {
    try {
      return localStorage.getItem('sims_print_reviewed_by') || '';
    } catch {
      return '';
    }
  });
  const [preparedByRole, setPreparedByRole] = useState(() => {
    try {
      return localStorage.getItem('sims_print_prepared_by_role') || '';
    } catch {
      return '';
    }
  });
  const [reviewedByRole, setReviewedByRole] = useState(() => {
    try {
      return localStorage.getItem('sims_print_reviewed_by_role') || '';
    } catch {
      return '';
    }
  });

  const activeSections = getActiveSections();

  const section = activeSections.find(s => s.id === selectedSection);
  const course = section ? data.courses.find(c => c.id === section.courseId) : null;
  const gradeSettings = getGradeSettingsForCourse(course?.id);

  const students = section
    ? data.students.filter(s => s.sectionId === section.id).sort((a, b) => a.lastName.localeCompare(b.lastName))
    : [];

  const writtenAssessments = section ? data.writtenAssessments.filter(w => w.sectionId === section.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')) : [];
  const performanceActivities = section ? data.performanceActivities.filter(p => p.sectionId === section.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')) : [];
  const attendanceRecords = section ? data.attendanceRecords.filter(a => a.sectionId === section.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')) : [];
  const majorExams = section ? data.majorExams.filter(m => m.sectionId === section.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')) : [];
  const customAssessments = section ? (data.customAssessments || []).filter(c => c.sectionId === section.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')) : [];

  const getCategoryAssessments = (cat) => {
    if (cat.source === 'written') return writtenAssessments;
    if (cat.source === 'activities') return performanceActivities;
    if (cat.source === 'attendance') return attendanceRecords;
    if (cat.source === 'majorExams') return majorExams;
    return customAssessments.filter(a => a.categoryId === cat.id);
  };

  const isAttendancePart = (part) => part.source === 'attendance' || part.type === 'attendance';

  const hasParts = gradeSettings.categories.some((cat) => cat.subcategories?.length);

  // Column headers use short codes (Q1, LA2); the key under the table spells them out.
  const codedItems = leafCategories(gradeSettings.categories)
    .filter((part) => !isAttendancePart(part))
    .flatMap((part) => getCategoryAssessments(part).map((item, i) => ({ id: item.id, title: `${item.title || item.name || `${part.name} ${i + 1}`}${item.optional ? ' (optional)' : ''}` })));
  const codes = itemCodes(codedItems);
  const shortDate = (date) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const itemHint = (item) => [item.title || item.name, item.date && shortDate(item.date), `out of ${item.maxScore}`].filter(Boolean).join(' · ');

  // Printed after the last rows, inside the table, so it can never end up alone on a page.
  const signatures = (
      <div className="class-record-print-footer px-4">
        <div className="flex justify-between items-end">
          <div className="text-left min-w-[220px] ml-12">
            <div className="text-xs font-bold uppercase tracking-wider text-black mb-5">
              Prepared by
            </div>
            <div className="font-bold text-xs uppercase tracking-wider text-black border-b border-black pb-0.5 mb-1">
              {preparedBy ? preparedBy.toUpperCase() : '____________________'}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-black">
              {preparedByRole ? preparedByRole.toUpperCase() : '____________________'}
            </div>
          </div>
          <div className="text-left min-w-[220px]">
            <div className="text-xs font-bold uppercase tracking-wider text-black mb-5">
              Reviewed by
            </div>
            <div className="font-bold text-xs uppercase tracking-wider text-black border-b border-black pb-0.5 mb-1">
              {reviewedBy ? reviewedBy.toUpperCase() : '____________________'}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-black">
              {reviewedByRole ? reviewedByRole.toUpperCase() : '____________________'}
            </div>
          </div>
        </div>
        <p className="mt-6 border-t border-slate-300 pt-3 text-center text-[9px] text-slate-500">
          This is a system-generated class record. | Date Generated: {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} | eSIMS
        </p>
      </div>
  );

  const getStudentScore = (item, studentId) => {
    const entry = item?.scores?.find(s => s.studentId === studentId);
    return entry?.score != null ? Number(entry.score) : null;
  };

  const getCategoryColSpan = (cat) => {
    if (cat.subcategories && cat.subcategories.length > 0) {
      let total = 0;
      for (const sub of cat.subcategories) {
        total += isAttendancePart(sub) ? 5 : getCategoryAssessments(sub).length + 1; // items + part rating
      }
      return total + 1; // + 1 for category total rating
    }
    if (cat.source === 'attendance' || cat.type === 'attendance') {
      return 5; // P, E, A, Days, Rating
    }
    const items = getCategoryAssessments(cat);
    return items.length + 1; // items + category rating
  };

  const getCategoryStyle = (cat, index) => {
    if (cat.source === 'attendance' || cat.type === 'attendance') return CATEGORY_STYLES[0];
    if (cat.source === 'written') return CATEGORY_STYLES[1];
    if (cat.source === 'activities') return CATEGORY_STYLES[2];
    if (cat.source === 'majorExams') return CATEGORY_STYLES[3];
    return CATEGORY_STYLES[(index + 4) % CATEGORY_STYLES.length];
  };

  // Build grade data
  const gradeData = students.map(student => {
    const result = computeFinalGrade(student.id, { writtenAssessments, performanceActivities, attendanceRecords, majorExams, customAssessments }, gradeSettings);

    // Attendance summary
    let present = 0, excuse = 0, absent = 0, noClass = 0;
    attendanceRecords.forEach(rec => {
      const status = rec.records?.[student.id]
        || rec.entries?.find(e => e.studentId === student.id)?.status
        || '';
      if (status === 'no_class' || rec.status === 'no_class') noClass++;
      else if (status === 'present') present++;
      else if (status === 'excuse') excuse++;
      else if (status === 'absent') absent++;
    });

    const resolvedRemark = resolveStudentRemark(student, result);
    const remarkLabel = resolvedRemark.shortLabel;

    const attendancePercentage = result.components?.attendancePercentage ?? computeAttendancePercentage(student.id, attendanceRecords);

    return {
      student,
      ...result,
      present, excuse, absent, noClass,
      totalAttendance: present + excuse + absent,
      attendancePercentage,
      resolvedRemark,
      remarkLabel,
      remarkReason: resolvedRemark.reason,
    };
  });

  const rankMap = computeStudentRanks(gradeData);

  // Live summary metrics for the selected section (shown above class record on screen)
  const recordSummary = (() => {
    const activeWithGP = gradeData.filter((g) => g.gradePoint != null && !g.resolvedRemark.isDropped);
    const passed = gradeData.filter((g) => g.remarkLabel === 'PASSED').length;
    const failed = gradeData.filter((g) => g.remarkLabel === 'FAILED').length;
    const incCount = gradeData.filter((g) => g.remarkLabel === 'INC').length;
    const droppedCount = gradeData.filter((g) => g.resolvedRemark.isDropped).length;
    const completed = passed + failed;
    const avgGP = activeWithGP.length ? (activeWithGP.reduce((sum, g) => sum + g.gradePoint, 0) / activeWithGP.length) : null;
    const passRate = completed > 0 ? Math.round((passed / completed) * 100) : null;
    return { total: gradeData.length, completed, passed, failed, incCount, avgGP, passRate, droppedCount };
  })();

  // Sections grouped by course for selection (only active)
  const coursesSections = getActiveCourses().map(c => ({
    ...c,
    sections: activeSections.filter(s => s.courseId === c.id),
  })).filter(c => c.sections.length > 0);

  // ── Export to Excel ──────────────────────────────────────

  // The same rows feed Excel, CSV and Word, with item names in full.
  const buildExportRows = () => {
    // Build header rows
    const row1 = ['CLASS RECORD'];
    const row2 = [`Course: ${course?.name || '—'}`, '', `Section: ${section.name}`, '', `Semester: ${course?.semester || '—'}`];
    const row3 = [];
    const row4 = ['#', 'Student Name'];

    // Dynamic categories in Header Row 4
    gradeSettings.categories.forEach(cat => {
      if (cat.subcategories && cat.subcategories.length > 0) {
        cat.subcategories.forEach(sub => {
          if (isAttendancePart(sub)) {
            row4.push('Present', 'Excuse', 'Absent', 'Total Days', `${sub.name} Rating (${sub.weight}%)`);
            return;
          }
          const items = getCategoryAssessments(sub);
          items.forEach((item, idx) => {
            const label = item.title || item.name || `${sub.name} ${idx + 1}`;
            const date = item.date ? new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
            row4.push(`${label}${date ? ' (' + date + ')' : ''}`);
          });
          row4.push(`${sub.name} Rating (${sub.weight}%)`);
        });
        row4.push(`${cat.name} Total Rating (${cat.weight}%)`);
      } else if (cat.source === 'attendance' || cat.type === 'attendance') {
        row4.push('Present', 'Excuse', 'Absent', 'Total Days', `${cat.name} Rating (${cat.weight}%)`);
      } else {
        const items = getCategoryAssessments(cat);
        items.forEach((item, idx) => {
          const label = item.title || item.name || `${cat.name} ${idx + 1}`;
          const date = item.date ? new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
          row4.push(`${label}${date ? ' (' + date + ')' : ''}`);
        });
        row4.push(`${cat.name} Rating (${cat.weight}%)`);
      }
    });

    // Final summary columns
    row4.push('Rating', 'Remarks', 'Rank');

    // Build data rows
    const dataRows = gradeData.map((g, idx) => {
      const row = [
        idx + 1,
        `${g.student.lastName}, ${g.student.firstName} ${g.student.middleName ? g.student.middleName.charAt(0) + '.' : ''}`.trim(),
      ];

      gradeSettings.categories.forEach(cat => {
        const catResult = g.components?.categories?.find(c => c.id === cat.id);
        if (cat.subcategories && cat.subcategories.length > 0) {
          cat.subcategories.forEach(sub => {
            if (isAttendancePart(sub)) {
              const rating = catResult?.subcategories?.find(s => s.id === sub.id)?.rating;
              row.push(g.present, g.excuse, g.absent, g.totalAttendance, rating != null ? +rating.toFixed(1) : '');
              return;
            }
            const items = getCategoryAssessments(sub);
            items.forEach(item => {
              const score = getStudentScore(item, g.student.id);
              row.push(score != null ? score : '');
            });
            const subResult = catResult?.subcategories?.find(s => s.id === sub.id);
            row.push(subResult?.rating != null ? +subResult.rating.toFixed(1) : '');
          });
          row.push(catResult?.rating != null ? +catResult.rating.toFixed(1) : '');
        } else if (cat.source === 'attendance' || cat.type === 'attendance') {
          row.push(g.present, g.excuse, g.absent, g.totalAttendance);
          const attRating = catResult?.rating != null ? catResult.rating : g.components?.attendanceRating;
          row.push(attRating != null ? +attRating.toFixed(1) : '');
        } else {
          const items = getCategoryAssessments(cat);
          items.forEach(item => {
            const score = getStudentScore(item, g.student.id);
            row.push(score != null ? score : '');
          });
          row.push(catResult?.rating != null ? +catResult.rating.toFixed(1) : '');
        }
      });

      // Final
      row.push(
        g.gradePoint != null ? +g.gradePoint.toFixed(1) : '',
        g.remarkLabel || '',
        rankMap.get(g.student.id) != null ? rankMap.get(g.student.id) : ''
      );

      return row;
    });

    // Max score row
    const maxRow = ['', 'MAX SCORE'];
    gradeSettings.categories.forEach(cat => {
      if (cat.subcategories && cat.subcategories.length > 0) {
        cat.subcategories.forEach(sub => {
          if (isAttendancePart(sub)) {
            maxRow.push('', '', '', '', '1.0-5.0');
            return;
          }
          const items = getCategoryAssessments(sub);
          items.forEach(item => maxRow.push(Number(item.maxScore) || 0));
          maxRow.push('1.0-5.0');
        });
        maxRow.push('1.0-5.0');
      } else if (cat.source === 'attendance' || cat.type === 'attendance') {
        maxRow.push('', '', '', '', '1.0-5.0');
      } else {
        const items = getCategoryAssessments(cat);
        items.forEach(item => maxRow.push(Number(item.maxScore) || 0));
        maxRow.push('1.0-5.0');
      }
    });
    maxRow.push('1.0-5.0', '', '');

    return { row1, row2, row3, row4, maxRow, dataRows };
  };

  const handleExportExcel = () => {
    if (!section || students.length === 0) return;

    const wb = XLSX.utils.book_new();
    const { row1, row2, row3, row4, maxRow, dataRows } = buildExportRows();
    const allRows = [row1, row2, row3, row4, maxRow, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(allRows);

    // Set column widths
    const colWidths = row4.map((h, i) => {
      if (i === 0) return { wch: 4 };
      if (i === 1) return { wch: 28 };
      if (typeof h === 'string' && h.length > 15) return { wch: h.length + 2 };
      return { wch: 12 };
    });
    ws['!cols'] = colWidths;

    // Merge title row across all columns
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: row4.length - 1 } },
    ];

    XLSX.utils.book_append_sheet(wb, ws, 'Class Record');

    // Write with legal landscape page setup
    const fileName = `Class_Record_${section.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
    addToast(`Class record exported: ${fileName}`, 'success');
  };

  // ── Print handler ────────────────────────────────────────

  const handlePrint = () => {
    setShowPrintModal(true);
  };

  const handleConfirmPrint = (e) => {
    e?.preventDefault();
    const cleanPrepared = (preparedBy || '').trim().toUpperCase();
    const cleanReviewed = (reviewedBy || '').trim().toUpperCase();
    const cleanPreparedRole = (preparedByRole || '').trim().toUpperCase();
    const cleanReviewedRole = (reviewedByRole || '').trim().toUpperCase();
    setPreparedBy(cleanPrepared);
    setReviewedBy(cleanReviewed);
    setPreparedByRole(cleanPreparedRole);
    setReviewedByRole(cleanReviewedRole);
    try {
      localStorage.setItem('sims_print_prepared_by', cleanPrepared);
      localStorage.setItem('sims_print_reviewed_by', cleanReviewed);
      localStorage.setItem('sims_print_prepared_by_role', cleanPreparedRole);
      localStorage.setItem('sims_print_reviewed_by_role', cleanReviewedRole);
    } catch {
      // Ignore storage quota / private mode restrictions
    }
    setShowPrintModal(false);
    // Wait for the signatory names to be on the sheet before it is rendered.
    setTimeout(showPreview, 200);
  };

  const fitSheet = () => fitToPage(document.querySelector('.class-record-print-surface'));

  const printNow = () => {
    const undo = fitSheet();
    const done = () => {
      undo();
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 10000);
  };

  const closePreview = () => {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  const showPreview = async () => {
    // Only the desktop app can render the PDF; a browser goes straight to its own print preview.
    if (!window.esimsDesktop?.printToPDF) return printNow();
    const undo = fitSheet();
    try {
      const bytes = await window.esimsDesktop.printToPDF();
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const name = section.name.replace(/\s+/g, '_');
      setPreview({ url, fileName: `Class_Record_${name}_${new Date().toISOString().slice(0, 10)}.pdf` });
    } catch (error) {
      addToast(`Preview failed: ${error.message}`, 'error');
    } finally {
      undo();
    }
  };

  const getExportBaseName = (extension) => `Class_Record_${section?.name?.replace(/\s+/g, '_') || 'Section'}_${new Date().toISOString().slice(0, 10)}.${extension}`;

  const handleExportCsv = () => {
    if (!section || students.length === 0) return;
    const { row4, maxRow, dataRows } = buildExportRows();
    const csv = [row4, maxRow, ...dataRows].map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getExportBaseName('csv');
    link.click();
    URL.revokeObjectURL(url);
    addToast('Class record exported as CSV.', 'success');
  };

  const handleExportDocx = async () => {
    if (!section || students.length === 0) return;
    const { row4, maxRow, dataRows } = buildExportRows();
    const rows = [row4, maxRow, ...dataRows];
    const table = new DocxTable({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: rows.map((row) => new TableRow({
        children: row.map((cell) => new TableCell({ children: [new Paragraph(String(cell === '' || cell == null ? '—' : cell))] })),
      })),
    });
    const documentFile = new Document({
      sections: [{
        children: [
          new Paragraph({ text: 'CLASS RECORD', heading: 'Heading1' }),
          new Paragraph(`${course?.name || 'Course'} — ${section.name}`),
          table,
        ],
      }],
    });
    const blob = await Packer.toBlob(documentFile);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getExportBaseName('docx');
    link.click();
    URL.revokeObjectURL(url);
    addToast('Class record exported as DOCX.', 'success');
  };

  // ── Render ───────────────────────────────────────────────

  return (
    <div
      className={isFullView ? 'fixed inset-0 z-[80] overflow-auto p-4 sm:p-6' : 'workspace-page space-y-5'}
      style={isFullView ? { backgroundColor: 'var(--canvas)' } : undefined}
    >
      <Reveal className="flex flex-col gap-4 pb-1 print:hidden sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Official Grade Sheet</p>
          <h1 className="mt-2 text-[32px] font-bold tracking-[-0.032em] sm:text-[38px]" style={{ color: 'var(--ink)' }}>
            Class Record
          </h1>
          <p className="mt-1.5 text-[15px]" style={{ color: 'var(--muted)' }}>
            Generate, print, and export complete criterion-by-criterion class records per active section.
          </p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm font-medium" style={{ color: 'var(--ink)' }}>
          <span className="sr-only">Select section</span>
          <select
            className="select-field h-10 w-full min-w-0 !rounded-full px-4 sm:w-[290px]"
            value={section ? selectedSection : ''}
            onChange={e => setSelectedSection(e.target.value)}
            aria-label="Select section"
          >
            <option value="">Choose an active section</option>
            {coursesSections.map(c => (
              <optgroup key={c.id} label={c.name}>
                {c.sections.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {data.students.filter(st => st.sectionId === s.id).length} students
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </Reveal>

      {/* No section selected */}
      {(!selectedSection || !section) && (
        <Reveal delay={40} className="print:hidden">
          <EmptyState
            icon={FileSpreadsheet}
            title="Select a section to generate the class record"
            description="Pick any active course section from the selector above to load student scores, weighted ratings, rankings, and export sheets."
            ghostGrid
          />
        </Reveal>
      )}

      {/* Class Record Table */}
      {selectedSection && section && (
        <>
          {/* Actions */}
          <Reveal delay={40} className="flex flex-col gap-3 rounded-[20px] p-4 print:hidden sm:flex-row sm:items-center sm:justify-between" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-[16px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>
                  {course?.name} — {section.name}
                </h2>
                <span className="badge-mono text-[11px]">
                  {students.length} student{students.length !== 1 ? 's' : ''}
                </span>
              </div>
              {course?.semester && (
                <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>{course.semester}</p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-2">
              <button onClick={handlePrint} className="btn-secondary flex items-center gap-2 !rounded-full text-xs" disabled={students.length === 0}>
                <Printer className="w-4 h-4" /> PDF / Print
              </button>
              <button onClick={handleExportExcel} className="btn-success flex items-center gap-2 !rounded-full text-xs" disabled={students.length === 0}>
                <FileSpreadsheet className="w-4 h-4" /> Excel
              </button>
              {isFullView && (
                <>
                  <button onClick={handleExportCsv} className="btn-secondary flex items-center gap-2 !rounded-full text-xs" disabled={students.length === 0}>
                    <FileText className="w-4 h-4" /> CSV
                  </button>
                  <button onClick={handleExportDocx} className="btn-secondary flex items-center gap-2 !rounded-full text-xs" disabled={students.length === 0}>
                    <FileType className="w-4 h-4" /> DOCX
                  </button>
                </>
              )}
              <button onClick={() => setIsFullView((value) => !value)} className="btn-primary flex items-center gap-2 !rounded-full text-xs">
                {isFullView ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                {isFullView ? 'Exit full view' : 'Full view'}
              </button>
            </div>
          </Reveal>

          {/* Live Section Performance Strip (screen only) */}
          {students.length > 0 && (
            <Reveal delay={60} className="grid grid-cols-2 gap-2.5 rounded-[20px] p-2 print:hidden sm:grid-cols-5" style={{ backgroundColor: 'var(--tint-soft)' }}>
              <div className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                <p className="font-mono text-[22px] font-bold leading-none" style={{ color: 'var(--ink)' }}>
                  {recordSummary.avgGP != null ? recordSummary.avgGP.toFixed(2) : '—'}
                </p>
                <p className="eyebrow mt-1.5">Class Avg GP</p>
              </div>
              <div className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                <p className="font-mono text-[22px] font-bold leading-none" style={{ color: 'var(--brand)' }}>{recordSummary.passed}</p>
                <p className="eyebrow mt-1.5">Passed</p>
              </div>
              <div className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                <p className="font-mono text-[22px] font-bold leading-none" style={{ color: 'var(--danger)' }}>{recordSummary.failed}</p>
                <p className="eyebrow mt-1.5">Failed</p>
              </div>
              <div className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                <p className="font-mono text-[22px] font-bold leading-none" style={{ color: recordSummary.incCount > 0 ? 'var(--amber-ink)' : 'var(--muted)' }}>
                  {recordSummary.incCount}
                </p>
                <p className="eyebrow mt-1.5">{recordSummary.droppedCount > 0 ? `INC · ${recordSummary.droppedCount} Drp/UD` : 'Incomplete (INC)'}</p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-[16px] p-3.5 flex flex-col justify-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="eyebrow">Pass Rate</span>
                  <span className="font-mono font-bold" style={{ color: recordSummary.passRate == null ? 'var(--muted)' : recordSummary.passRate >= 75 ? 'var(--brand)' : 'var(--amber-ink)' }}>
                    {recordSummary.passRate != null ? `${recordSummary.passRate}%` : '—'}
                  </span>
                </div>
                <SegmentedProgress value={recordSummary.passRate ?? 0} segments={10} tone={recordSummary.passRate != null && recordSummary.passRate >= 75 ? 'brand' : 'amber'} height={6} />
              </div>
            </Reveal>
          )}

          <div className="class-record-key print:hidden" role="note">
            <strong>How to read this:</strong> Each configured criterion is shown separately. Students stay labeled <strong>INC</strong> until every activity and weighted component has a recorded score (<code>0</code> counts as graded), after which final remarks resolve to <strong>PASSED</strong> (&le; 3.0) or <strong>FAILED</strong> (&gt; 3.0). Manual <strong>UD</strong> / <strong>DRP</strong> statuses always take priority.
          </div>

          {students.length === 0 ? (
            <EmptyState
              icon={FileSpreadsheet}
              title="No students enrolled in this section"
              description="Add learners to this section first before generating or exporting a class record."
            />
          ) : (
            <div className="card class-record-print-surface min-w-0 overflow-x-auto p-0 print:shadow-none print:border-0">
              {/* Print header */}
              <div className="class-record-print-header hidden print:block relative mb-4 pt-1 px-1">
                <div className="text-left max-w-[55%]">
                  <h2 className="text-xl font-bold uppercase tracking-wide text-black">CLASS RECORD</h2>
                  <p className="text-xs font-semibold text-black mt-0.5">{course?.name} — {section.name} {course?.semester ? `(${course.semester})` : ''}</p>
                </div>
                <div className="class-record-print-legend" aria-label="Status legend">
                  <span><b className="legend-passed">PASSED</b></span>
                  <span><b className="legend-failed">FAILED</b></span>
                  <span><b className="legend-inc">INC</b> Incomplete</span>
                  <span><b className="legend-ud">UD</b> Unofficially dropped</span>
                  <span><b className="legend-drp">DRP</b> Dropped</span>
                </div>
              </div>

              <table
                className="class-record-table min-w-full border-collapse text-[10px] sm:text-[11px]"
                // On screen, keep score columns wide enough to read and scroll sideways instead.
                style={{ '--record-min': `${230 + (gradeSettings.categories.reduce((sum, cat) => sum + getCategoryColSpan(cat), 0) + 3) * 46}px` }}
              >
                <thead>
                  {/* Category headers */}
                  <tr className="bg-slate-100 dark:bg-slate-800">
                    <th className="table-header text-center w-10 min-w-[36px] px-1 py-2 whitespace-nowrap" rowSpan={hasParts ? 3 : 2}>#</th>
                    <th className="table-header text-left min-w-[190px] px-3 py-2 whitespace-nowrap" rowSpan={hasParts ? 3 : 2}>Student Name</th>
                    {gradeSettings.categories.map((cat, idx) => {
                      const style = getCategoryStyle(cat, idx);
                      const colSpan = getCategoryColSpan(cat);
                      return (
                        <th
                          key={cat.id}
                          className={`table-header text-center font-bold px-2 py-2 whitespace-nowrap ${style.header}`}
                          colSpan={colSpan}
                          title={`${cat.name} (${cat.weight}%)`}
                        >
                          {cat.name} ({cat.weight}%)
                        </th>
                      );
                    })}
                    <th className="table-header final-col-header text-center font-bold px-2.5 py-2 whitespace-nowrap bg-[#0f172a] text-white" colSpan={3}>Final</th>
                  </tr>
                  {/* Parts inside each category, e.g. Quiz 5% and Attendance 15% inside Written 30% */}
                  {hasParts && (
                    <tr className="record-parts bg-slate-50 dark:bg-slate-800/50">
                      {gradeSettings.categories.map((cat, idx) => {
                        const style = getCategoryStyle(cat, idx);
                        if (!cat.subcategories?.length) {
                          return <th key={cat.id} className={`table-header ${style.subHeader}`} colSpan={getCategoryColSpan(cat)} aria-hidden="true" />;
                        }
                        return (
                          <React.Fragment key={cat.id}>
                            {cat.subcategories.map((sub) => (
                              <th key={sub.id} className={`table-header text-center font-bold border-x border-slate-200 dark:border-slate-700 ${style.subHeader}`} colSpan={isAttendancePart(sub) ? 5 : getCategoryAssessments(sub).length + 1} title={`${sub.name} (${sub.weight}%)`}>
                                {!isAttendancePart(sub) && getCategoryAssessments(sub).length < 2 ? itemCode(sub.name) : sub.name} {sub.weight}%
                              </th>
                            ))}
                            <th className={`table-header text-center font-bold border-r-2 border-slate-300 dark:border-slate-600 ${style.rating}`} rowSpan={2} title={`${cat.name} Total Rating (${cat.weight}%)`}>
                              Total
                            </th>
                          </React.Fragment>
                        );
                      })}
                      <th className="table-header final-col-header bg-[#1e293b]" colSpan={3} aria-hidden="true" />
                    </tr>
                  )}
                  {/* Sub-headers */}
                  <tr className="bg-slate-50 dark:bg-slate-800/50">
                    {gradeSettings.categories.map((cat, idx) => {
                      const style = getCategoryStyle(cat, idx);
                      if (cat.subcategories && cat.subcategories.length > 0) {
                        return (
                          <React.Fragment key={cat.id}>
                            {cat.subcategories.map(sub => {
                              if (isAttendancePart(sub)) {
                                return (
                                  <React.Fragment key={sub.id}>
                                    {['P', 'E', 'A', 'Days', 'Rating'].map((label) => (
                                      <th key={label} className={`table-header text-center text-[10px] min-w-[32px] px-1 py-1.5 ${style.subHeader}`} title={`${sub.name} (${sub.weight}%)`}>{label}</th>
                                    ))}
                                  </React.Fragment>
                                );
                              }
                              const items = getCategoryAssessments(sub);
                              return (
                                <React.Fragment key={sub.id}>
                                  {items.map((item, i) => (
                                    <th key={item.id || `item-${i}`} className={`table-header text-center text-[10px] min-w-[62px] px-1.5 py-1.5 ${style.subHeader}`} title={itemHint(item)}>
                                      <div className="font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">{codes.get(item.id)}</div>
                                      {item.date && <div className="text-[9px] text-slate-400 font-normal whitespace-nowrap">{new Date(item.date).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })}</div>}
                                      <div className="text-[9px] text-slate-400 font-normal whitespace-nowrap">/{item.maxScore}</div>
                                    </th>
                                  ))}
                                  <th className={`table-header text-center text-[10px] min-w-[56px] px-1.5 py-1.5 ${style.rating} font-bold whitespace-nowrap`} title={`${sub.name} Rating (${sub.weight}%)`}>
                                    Rating
                                  </th>
                                </React.Fragment>
                              );
                            })}
                          </React.Fragment>
                        );
                      }
                      if (cat.source === 'attendance' || cat.type === 'attendance') {
                        return (
                          <React.Fragment key={cat.id}>
                            <th className={`table-header text-center text-[10px] min-w-[32px] px-1 py-1.5 ${style.subHeader}`} title="Present">P</th>
                            <th className={`table-header text-center text-[10px] min-w-[32px] px-1 py-1.5 ${style.subHeader}`} title="Excuse">E</th>
                            <th className={`table-header text-center text-[10px] min-w-[32px] px-1 py-1.5 ${style.subHeader}`} title="Absent">A</th>
                            <th className={`table-header text-center text-[10px] min-w-[38px] px-1 py-1.5 ${style.subHeader}`} title="Total Days">Days</th>
                            <th className={`table-header text-center text-[10px] min-w-[56px] px-1.5 py-1.5 ${style.rating} font-bold whitespace-nowrap`} title="Weighted category converted to the 1.0-5.0 scale">Rating</th>
                          </React.Fragment>
                        );
                      }
                      const items = getCategoryAssessments(cat);
                      return (
                        <React.Fragment key={cat.id}>
                          {items.map((item, i) => (
                            <th key={item.id || `item-${i}`} className={`table-header text-center text-[10px] min-w-[62px] px-1.5 py-1.5 ${style.subHeader}`} title={itemHint(item)}>
                              <div className="font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">{codes.get(item.id)}</div>
                              {item.date && <div className="text-[9px] text-slate-400 font-normal whitespace-nowrap">{new Date(item.date).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })}</div>}
                              <div className="text-[9px] text-slate-400 font-normal whitespace-nowrap">/{item.maxScore}</div>
                            </th>
                          ))}
                          <th className={`table-header text-center text-[10px] min-w-[56px] px-1.5 py-1.5 ${style.rating} font-bold whitespace-nowrap`} title="Weighted category converted to the 1.0-5.0 scale">Rating</th>
                        </React.Fragment>
                      );
                    })}

                    {/* Final */}
                    <th className="table-header final-col-header text-center text-[10px] min-w-[64px] px-2.5 py-1.5 bg-[#1e293b] text-white font-bold whitespace-nowrap" title="Final Rating">Rating</th>
                    <th className="table-header final-col-header text-center text-[10px] min-w-[92px] px-3 py-1.5 bg-[#1e293b] text-white font-bold whitespace-nowrap" title="Final Remarks">Remarks</th>
                    <th className="table-header final-col-header text-center text-[10px] min-w-[60px] px-2.5 py-1.5 bg-[#1e293b] text-white font-bold whitespace-nowrap" title="Section Rank">Rank</th>
                  </tr>
                </thead>
                <RecordBody
                  columns={gradeSettings.categories.reduce((sum, cat) => sum + getCategoryColSpan(cat), 0) + 5}
                  footer={(
                    <>
                      {codedItems.length > 0 && (
                        <div className="record-codes">
                          {codedItems.map(({ id, title }) => (
                            <span key={id}><b>{codes.get(id)}</b> {title}</span>
                          ))}
                        </div>
                      )}
                      {signatures}
                    </>
                  )}
                  rows={gradeData.map((g, idx) => {
                    const isDropped = ['dropped', 'unofficially_dropped'].includes(g.student.remark);
                    const rowClass = isDropped ? 'opacity-60 line-through' : '';
                    const statusClass = g.remarkLabel === 'UD'
                      ? 'class-record-status-ud'
                      : g.remarkLabel === 'DRP'
                        ? 'class-record-status-drp'
                        : g.remarkLabel === 'INC'
                          ? 'class-record-status-inc'
                          : g.remarkLabel === 'FAILED'
                            ? 'class-record-status-failed'
                            : g.remarkLabel === 'PASSED'
                              ? 'class-record-status-passed'
                              : '';

                    const isPassed = g.remarkLabel === 'PASSED';
                    const isFailed = g.remarkLabel === 'FAILED';

                    return (
                      <tr key={g.student.id} className={`${rowClass} ${statusClass} hover:bg-slate-50 dark:hover:bg-slate-800/30 ${idx % 2 === 0 ? '' : 'bg-slate-50/50 dark:bg-slate-800/20'}`}>
                        <td className="table-cell text-center text-slate-500 dark:text-slate-400 font-medium px-1 py-1.5 w-10 min-w-[36px]">{idx + 1}</td>
                        <td className={`table-cell font-medium min-w-[190px] px-3 py-1.5 whitespace-nowrap text-left ${rowClass}`}>
                          {g.student.lastName}, {g.student.firstName} {g.student.middleName ? g.student.middleName.charAt(0) + '.' : ''}
                        </td>

                        {gradeSettings.categories.map((cat, cIdx) => {
                          const style = getCategoryStyle(cat, cIdx);
                          const catResult = g.components?.categories?.find(c => c.id === cat.id);

                          if (cat.subcategories && cat.subcategories.length > 0) {
                            return (
                              <React.Fragment key={cat.id}>
                                {cat.subcategories.map(sub => {
                                  const subResult = catResult?.subcategories?.find(s => s.id === sub.id);
                                  if (isAttendancePart(sub)) {
                                    return (
                                      <React.Fragment key={sub.id}>
                                        {[g.present || 0, g.excuse || 0, g.absent || 0, g.totalAttendance].map((value, i) => (
                                          <td key={i} className={`table-cell text-center px-1 py-1.5 min-w-[32px] ${style.cell}`}>{value}</td>
                                        ))}
                                        <td className={`table-cell text-center px-1.5 py-1.5 min-w-[56px] whitespace-nowrap ${style.cellRating} font-bold ${
                                          subResult?.rating != null
                                            ? (subResult.rating <= 3.0 ? 'rating-passed text-green-600 dark:text-green-400' : 'rating-failed text-red-600 dark:text-red-400')
                                            : ''
                                        }`}>
                                          {subResult?.rating != null ? subResult.rating.toFixed(1) : '—'}
                                        </td>
                                      </React.Fragment>
                                    );
                                  }
                                  const items = getCategoryAssessments(sub);
                                  return (
                                    <React.Fragment key={sub.id}>
                                      {items.map((item, i) => {
                                        const score = getStudentScore(item, g.student.id);
                                        return (
                                          <td key={item.id || `sub-item-${i}`} className={`table-cell text-center px-1.5 py-1.5 min-w-[62px] ${style.cell}`}>
                                            {score != null ? displayScore(item, score) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                                          </td>
                                        );
                                      })}
                                      <td className={`table-cell text-center px-1.5 py-1.5 min-w-[56px] whitespace-nowrap ${style.cellRating} font-bold ${
                                        subResult?.rating != null
                                          ? (subResult.rating <= 3.0 ? 'rating-passed text-green-600 dark:text-green-400' : 'rating-failed text-red-600 dark:text-red-400')
                                          : ''
                                      }`}>
                                        {subResult?.rating != null ? subResult.rating.toFixed(1) : '—'}
                                      </td>
                                    </React.Fragment>
                                  );
                                })}
                                <td className={`table-cell text-center px-1.5 py-1.5 min-w-[58px] whitespace-nowrap ${style.cellRating} font-bold border-r-2 border-slate-300 dark:border-slate-600 ${
                                  catResult?.rating != null
                                    ? (catResult.rating <= 3.0 ? 'rating-passed text-green-600 dark:text-green-400' : 'rating-failed text-red-600 dark:text-red-400')
                                    : ''
                                }`}>
                                  {catResult?.rating != null ? catResult.rating.toFixed(1) : '—'}
                                </td>
                              </React.Fragment>
                            );
                          }

                          if (cat.source === 'attendance' || cat.type === 'attendance') {
                            const attRating = catResult?.rating != null ? catResult.rating : g.components?.attendanceRating;
                            return (
                              <React.Fragment key={cat.id}>
                                <td className={`table-cell text-center px-1 py-1.5 min-w-[32px] ${style.cell}`}>{g.present || 0}</td>
                                <td className={`table-cell text-center px-1 py-1.5 min-w-[32px] ${style.cell}`}>{g.excuse || 0}</td>
                                <td className={`table-cell text-center px-1 py-1.5 min-w-[32px] ${style.cell}`}>{g.absent || 0}</td>
                                <td className={`table-cell text-center px-1 py-1.5 min-w-[38px] ${style.cell}`}>{g.totalAttendance}</td>
                                <td className={`table-cell text-center px-1.5 py-1.5 min-w-[56px] whitespace-nowrap ${style.cellRating} font-bold ${
                                  attRating != null
                                    ? (attRating <= 3.0 ? 'rating-passed text-green-600 dark:text-green-400' : 'rating-failed text-red-600 dark:text-red-400')
                                    : ''
                                }`}>
                                  {attRating != null ? attRating.toFixed(1) : '—'}
                                </td>
                              </React.Fragment>
                            );
                          }

                          const items = getCategoryAssessments(cat);
                          return (
                            <React.Fragment key={cat.id}>
                              {items.map((item, i) => {
                                const score = getStudentScore(item, g.student.id);
                                return (
                                  <td key={item.id || `item-${i}`} className={`table-cell text-center px-1.5 py-1.5 min-w-[62px] ${style.cell}`}>
                                    {score != null ? displayScore(item, score) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                                  </td>
                                );
                              })}
                              <td className={`table-cell text-center px-1.5 py-1.5 min-w-[56px] whitespace-nowrap ${style.cellRating} font-bold ${
                                catResult?.rating != null
                                  ? (catResult.rating <= 3.0 ? 'rating-passed text-green-600 dark:text-green-400' : 'rating-failed text-red-600 dark:text-red-400')
                                  : ''
                              }`}>
                                {catResult?.rating != null ? catResult.rating.toFixed(1) : '—'}
                              </td>
                            </React.Fragment>
                          );
                        })}

                        {/* Final Rating (Solid Highlight) */}
                        <td
                          title={g.remarkReason}
                          className={`table-cell text-center font-bold px-2.5 py-1.5 min-w-[64px] whitespace-nowrap ${
                            isPassed
                              ? 'final-grade-passed bg-[#16a34a] text-white'
                              : isFailed
                                ? 'final-grade-failed bg-[#dc2626] text-white'
                                : g.remarkLabel === 'INC'
                                  ? 'final-grade-inc bg-[#f59e0b] text-white'
                                  : g.remarkLabel === 'UD'
                                    ? 'final-grade-ud bg-[#ea580c] text-white'
                                    : g.remarkLabel === 'DRP'
                                      ? 'final-grade-drp bg-[#64748b] text-white'
                                      : 'final-grade-empty bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {g.gradePoint != null ? g.gradePoint.toFixed(1) : '—'}
                        </td>

                        {/* Final Remarks (Solid Highlight) */}
                        <td
                          title={g.remarkReason}
                          className={`table-cell text-center font-bold text-[10px] sm:text-[11px] px-3 py-1.5 min-w-[92px] whitespace-nowrap ${
                            isPassed
                              ? 'cell-remark-passed bg-[#15803d] text-white'
                              : isFailed
                                ? 'cell-remark-failed bg-[#b91c1c] text-white'
                                : g.remarkLabel === 'INC'
                                  ? 'cell-remark-inc bg-[#d97706] text-white'
                                  : g.remarkLabel === 'UD'
                                    ? 'cell-remark-ud bg-[#ea580c] text-white'
                                    : g.remarkLabel === 'DRP'
                                      ? 'cell-remark-drp bg-[#475569] text-white'
                                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {g.remarkLabel || '—'}
                        </td>

                        {/* Final Rank (Solid Highlight — Gold for Top 3, Slate Ink for others) */}
                        {(() => {
                          const rankVal = rankMap.get(g.student.id);
                          const isTop3 = rankVal != null && rankVal <= 3;
                          return (
                            <td className={`table-cell text-center font-bold px-2.5 py-1.5 min-w-[60px] whitespace-nowrap ${
                              rankVal == null
                                ? 'final-rank-empty bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                : isTop3
                                  ? 'final-rank-top bg-[#eab308] text-slate-950'
                                  : 'final-rank-cell bg-[#1e293b] text-white'
                            }`}>
                              {rankVal != null ? `#${rankVal}` : '—'}
                            </td>
                          );
                        })()}
                      </tr>
                    );
                  })}
                />
              </table>
              {codedItems.length > 0 && (
                <div className="record-codes print:hidden" aria-label="What the column codes mean">
                  {codedItems.map(({ id, title }) => (
                    <span key={id}><b>{codes.get(id)}</b> {title}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Print Signatories Prompt Modal */}
      {showPrintModal && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Print class record signatories"
        >
          <div
            className="modal-backdrop fixed inset-0 animate-backdrop-in"
            onClick={() => setShowPrintModal(false)}
          />
          <div
            className="modal-surface relative z-10 w-full max-w-md rounded-[20px] p-6 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-5">
              <div
                className="w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
              >
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-[18px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>
                  Print Class Record
                </h3>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Specify signatory names and roles in CAPSLOCK for the official sheet
                </p>
              </div>
            </div>

            <form onSubmit={handleConfirmPrint} className="space-y-4">
              <div>
                <label className="eyebrow block mb-1.5">
                  Prepared by (CAPSLOCK)
                </label>
                <input
                  type="text"
                  className="input-field font-semibold uppercase tracking-wide"
                  placeholder="E.G., PROF. JUAN DELA CRUZ"
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value.toUpperCase())}
                  autoFocus
                />
              </div>

              <div>
                <label className="eyebrow block mb-1.5">
                  Prepared by — Role (CAPSLOCK)
                </label>
                <input
                  type="text"
                  className="input-field font-semibold uppercase tracking-wide"
                  placeholder="E.G., TEACHER / INSTRUCTOR"
                  value={preparedByRole}
                  onChange={(e) => setPreparedByRole(e.target.value.toUpperCase())}
                />
              </div>

              <div>
                <label className="eyebrow block mb-1.5">
                  Reviewed by (CAPSLOCK)
                </label>
                <input
                  type="text"
                  className="input-field font-semibold uppercase tracking-wide"
                  placeholder="E.G., DR. MARIA SANTOS, DEAN"
                  value={reviewedBy}
                  onChange={(e) => setReviewedBy(e.target.value.toUpperCase())}
                />
              </div>

              <div>
                <label className="eyebrow block mb-1.5">
                  Reviewed by — Role (CAPSLOCK)
                </label>
                <input
                  type="text"
                  className="input-field font-semibold uppercase tracking-wide"
                  placeholder="E.G., DEAN / PRINCIPAL"
                  value={reviewedByRole}
                  onChange={(e) => setReviewedByRole(e.target.value.toUpperCase())}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="btn-secondary h-9 px-3.5 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary h-9 px-4 text-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Preview
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {preview && createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 print:hidden" role="dialog" aria-modal="true" aria-label="Class record preview">
          <div className="modal-backdrop fixed inset-0" onClick={closePreview} />
          <div className="modal-surface relative z-10 flex h-full w-full max-w-6xl flex-col gap-3 rounded-[20px] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-bold" style={{ color: 'var(--ink)' }}>Preview</h3>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>Long paper, 8.5 × 13 in, landscape</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={closePreview} className="btn-secondary h-9 px-3.5 text-xs">Close</button>
                <button type="button" onClick={() => { closePreview(); setShowPrintModal(true); }} className="btn-secondary h-9 px-3.5 text-xs">Edit names</button>
                <a href={preview.url} download={preview.fileName} className="btn-secondary flex h-9 items-center gap-1.5 px-3.5 text-xs"><Download className="h-3.5 w-3.5" /> Save PDF</a>
                <button type="button" onClick={() => { closePreview(); setTimeout(printNow, 150); }} className="btn-primary flex h-9 items-center gap-1.5 px-4 text-xs"><Printer className="h-3.5 w-3.5" /> Print</button>
              </div>
            </div>
            <iframe title="Class record PDF" src={`${preview.url}#navpanes=0&view=FitH`} className="min-h-0 w-full flex-1 rounded-[12px]" style={{ border: '1px solid var(--line)' }} />
          </div>
        </div>,
        document.body
      )}

      {/* Styles — Screen compact & Print rules */}
      <style>{`
        .class-record-table th {
          padding: 6px 8px !important;
          vertical-align: middle !important;
          line-height: 1.25 !important;
        }
        .class-record-table td {
          padding: 5px 8px !important;
          vertical-align: middle !important;
          line-height: 1.25 !important;
        }

        /* Solid FINAL column overrides on screen (prevent .table-header / .table-cell defaults from muting colors) */
        .class-record-table th.final-col-header {
          background-color: #0f172a !important;
          color: #ffffff !important;
        }
        .class-record-table tr:nth-child(2) th.final-col-header {
          background-color: #1e293b !important;
          color: #ffffff !important;
        }
        .class-record-table td.final-grade-passed {
          background-color: #16a34a !important;
          color: #ffffff !important;
        }
        .class-record-table td.final-grade-failed {
          background-color: #dc2626 !important;
          color: #ffffff !important;
        }
        .class-record-table td.final-grade-inc {
          background-color: #f59e0b !important;
          color: #ffffff !important;
        }
        .class-record-table td.final-grade-ud {
          background-color: #ea580c !important;
          color: #ffffff !important;
        }
        .class-record-table td.final-grade-drp {
          background-color: #64748b !important;
          color: #ffffff !important;
        }
        .class-record-table td.cell-remark-passed {
          background-color: #15803d !important;
          color: #ffffff !important;
        }
        .class-record-table td.cell-remark-failed {
          background-color: #b91c1c !important;
          color: #ffffff !important;
        }
        .class-record-table td.cell-remark-inc {
          background-color: #d97706 !important;
          color: #ffffff !important;
        }
        .class-record-table td.cell-remark-ud {
          background-color: #ea580c !important;
          color: #ffffff !important;
        }
        .class-record-table td.cell-remark-drp {
          background-color: #475569 !important;
          color: #ffffff !important;
        }
        .class-record-table td.final-rank-top {
          background-color: #eab308 !important;
          color: #0f172a !important;
        }
        .class-record-table td.final-rank-cell {
          background-color: #1e293b !important;
          color: #ffffff !important;
        }

        /* Screen row highlight tints */
        .class-record-table tr.class-record-status-failed {
          background-color: rgba(254, 226, 226, 0.35);
        }
        .class-record-table tr.class-record-status-ud {
          background-color: rgba(255, 237, 213, 0.35);
        }
        .class-record-table tr.class-record-status-drp {
          background-color: rgba(241, 245, 249, 0.5);
        }
        .class-record-table tr.class-record-status-inc {
          background-color: rgba(254, 243, 199, 0.35);
        }

        @media print {
          @page {
            size: 13in 8.5in;
            margin: 0.35in 0.3in 0.45in;
          }
          /* Hide entire sidebar, header bar, and non-table UI */
          aside, nav, header,
          .print\\:hidden,
          [class*="lg\\:hidden"],
          [class*="sm\\:flex"],
          .fixed.z-50 {
            display: none !important;
          }
          /* Canvas reset */
          body, html {
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            color: #000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          div.min-h-screen { display: block !important; }
          div.min-h-screen > div.flex-1,
          div.min-h-screen > div.flex-1 > main {
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          /* Remove card styling */
          .card {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            border-radius: 0 !important;
            background: transparent !important;
            overflow: visible !important;
          }
          .print\\:block { display: block !important; }
          .print\\:flex { display: flex !important; }

          .class-record-print-footer {
            margin: 10px 0 0 !important;
            page-break-inside: avoid !important;
          }
          .record-codes {
            padding: 4px 0 0 !important;
          }

          /* Print Header & Legend: stay in upper right corner below header */
          .class-record-print-header {
            position: relative !important;
            margin-bottom: 8px !important;
            padding-top: 0 !important;
          }
          .class-record-print-header h2 {
            font-size: 14pt !important;
            font-weight: 900 !important;
            color: #000 !important;
            margin: 0 !important;
          }
          .class-record-print-header p {
            font-size: 8.5pt !important;
            font-weight: 700 !important;
            color: #000 !important;
            margin-top: 2px !important;
          }

          /* Legend in upper right corner */
          .class-record-print-legend {
            position: absolute !important;
            top: 0 !important;
            right: 0 !important;
            display: flex !important;
            flex-wrap: wrap !important;
            justify-content: flex-end !important;
            align-items: center !important;
            gap: 4px 10px !important;
            max-width: 45% !important;
            font-size: 7.5pt !important;
            line-height: 1.3 !important;
            text-align: right !important;
          }
          .class-record-print-legend span {
            color: #000 !important;
            font-weight: 700 !important;
            white-space: nowrap !important;
          }
          .class-record-print-legend b {
            font-weight: 900 !important;
            display: inline-block !important;
            margin-right: 2px !important;
          }
          .legend-passed { color: #15803d !important; }
          .legend-failed { color: #b91c1c !important; }
          .legend-inc { color: #b45309 !important; }
          .legend-ud { color: #c2410c !important; }
          .legend-drp { color: #334155 !important; }

          /* Adaptive table: auto layout sizes columns to content but stays inside page width */
          .class-record-table {
            font-size: 7pt !important;
            width: 100% !important;
            min-width: 100% !important;
            max-width: 100% !important;
            table-layout: auto !important;
            border-collapse: collapse !important;
            background: transparent !important;
          }
          thead { display: table-header-group !important; }
          /* The last rows and the signatures move to the next page together */
          .record-tail {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .class-record-table tr.record-sign td {
            border: 0 !important;
            background: #fff !important;
            padding: 0 !important;
            white-space: normal !important;
          }
          /* Takes the table's width without ever widening it */
          .record-sign-inner {
            width: 0;
            min-width: 100%;
          }
          tr { page-break-inside: avoid !important; }

          /* Single-line cells; the sheet is zoom-scaled to fit the page width before printing */
          .class-record-table th,
          .class-record-table td {
            white-space: nowrap !important;
          }

          /* Undo screen-only shrink/clip hacks that collapse columns in print */
          .class-record-table th,
          .class-record-table td {
            max-width: none !important;
            min-width: 0 !important;
          }
          .class-record-table th:nth-child(2),
          .class-record-table td:nth-child(2) {
            width: auto !important;
            max-width: none !important;
          }
          .class-record-table .table-cell,
          .class-record-table .table-header,
          .class-record-table td > span,
          .class-record-table th > div {
            overflow: visible !important;
            text-overflow: clip !important;
          }

          /* Force background colors to print on every cell */
          .class-record-table,
          .class-record-table th,
          .class-record-table td,
          .class-record-table td * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          /* DARK BLACK TEXT & BORDERS: ultra visible when printed */
          .class-record-table th,
          .class-record-table td {
            border: 1px solid #000 !important;
            padding: 1.5px 4px !important;
            line-height: 1.2 !important;
            color: #000 !important;
            font-weight: 600 !important;
            text-align: center;
            box-shadow: none !important;
          }
          .class-record-table th {
            background-color: #f1f5f9 !important;
            color: #000 !important;
            font-weight: 800 !important;
            letter-spacing: 0.02em !important;
          }
          .class-record-table th * {
            color: #000 !important;
            font-weight: 700 !important;
          }
          .class-record-table th.final-col-header {
            background-color: #0f172a !important;
            color: #ffffff !important;
            padding: 3px 6px !important;
          }
          .class-record-table tr:nth-child(2) th.final-col-header {
            background-color: #1e293b !important;
            color: #ffffff !important;
          }

          /* General cell numbers and text: dark black */
          .class-record-table td {
            color: #000 !important;
            background-color: #f8fafc !important;
          }
          /* Force every nested element dark unless a highlight rule overrides it */
          .class-record-table td span,
          .class-record-table td div,
          .class-record-table td small,
          .class-record-table td b,
          .class-record-table td strong {
            color: #000 !important;
          }
          .class-record-table td:nth-child(2) {
            text-align: left !important;
            white-space: nowrap !important;
            font-weight: 700 !important;
            color: #000 !important;
          }

          /* HIGHLIGHT THE ENTIRE ROW FOR UD, FAILED, DROP (DRP), INC */
          .class-record-table tr.class-record-status-failed td {
            background-color: #fee2e2 !important;
          }
          .class-record-table tr.class-record-status-failed td:first-child {
            border-left: 4px solid #b91c1c !important;
          }

          .class-record-table tr.class-record-status-ud td {
            background-color: #ffedd5 !important;
          }
          .class-record-table tr.class-record-status-ud td:first-child {
            border-left: 4px solid #c2410c !important;
          }

          .class-record-table tr.class-record-status-drp td {
            background-color: #f1f5f9 !important;
          }
          .class-record-table tr.class-record-status-drp td:first-child {
            border-left: 4px solid #475569 !important;
          }

          .class-record-table tr.class-record-status-inc td {
            background-color: #fef3c7 !important;
          }
          .class-record-table tr.class-record-status-inc td:first-child {
            border-left: 4px solid #b45309 !important;
          }

          /* PASSED: Clean transparent/white row background */
          .class-record-table tr.class-record-status-passed td {
            background-color: #ffffff !important;
          }

          /* CATEGORY RATINGS: Clean tinted highlights (higher specificity than row status) */
          .class-record-table tbody tr td.rating-passed,
          .class-record-table tbody tr td.rating-passed * {
            color: #15803d !important;
            font-weight: 900 !important;
            background-color: #bbf7d0 !important;
          }
          .class-record-table tbody tr td.rating-failed,
          .class-record-table tbody tr td.rating-failed * {
            color: #b91c1c !important;
            font-weight: 900 !important;
            background-color: #fecaca !important;
          }

          /* SOLID HIGH-CONTRAST FINAL COLUMNS (RATING, REMARKS, RANK) — always override row tints */
          .class-record-table tbody tr td.final-grade-passed,
          .class-record-table tbody tr td.final-grade-passed * {
            background-color: #16a34a !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.final-grade-failed,
          .class-record-table tbody tr td.final-grade-failed * {
            background-color: #dc2626 !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.final-grade-inc,
          .class-record-table tbody tr td.final-grade-inc * {
            background-color: #f59e0b !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.final-grade-ud,
          .class-record-table tbody tr td.final-grade-ud * {
            background-color: #ea580c !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.final-grade-drp,
          .class-record-table tbody tr td.final-grade-drp * {
            background-color: #64748b !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.final-grade-empty {
            background-color: #e2e8f0 !important;
            color: #334155 !important;
          }

          .class-record-table tbody tr td.cell-remark-passed,
          .class-record-table tbody tr td.cell-remark-passed * {
            background-color: #15803d !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.cell-remark-failed,
          .class-record-table tbody tr td.cell-remark-failed * {
            background-color: #b91c1c !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.cell-remark-inc,
          .class-record-table tbody tr td.cell-remark-inc * {
            background-color: #d97706 !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.cell-remark-ud,
          .class-record-table tbody tr td.cell-remark-ud * {
            background-color: #ea580c !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.cell-remark-drp,
          .class-record-table tbody tr td.cell-remark-drp * {
            background-color: #475569 !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }

          .class-record-table tbody tr td.final-rank-top,
          .class-record-table tbody tr td.final-rank-top * {
            background-color: #eab308 !important;
            color: #000000 !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.final-rank-cell,
          .class-record-table tbody tr td.final-rank-cell * {
            background-color: #1e293b !important;
            color: #ffffff !important;
            font-weight: 900 !important;
          }
          .class-record-table tbody tr td.final-rank-empty {
            background-color: #e2e8f0 !important;
            color: #334155 !important;
          }

          /* Dropped rows text-decoration reset for crisp readability */
          .class-record-table tr.class-record-status-ud,
          .class-record-table tr.class-record-status-drp {
            opacity: 1 !important;
            text-decoration: none !important;
          }
          .class-record-table tr.class-record-status-ud td,
          .class-record-table tr.class-record-status-drp td {
            text-decoration: none !important;
          }

          /* Footer */
          .class-record-print-footer {
            display: block !important;
            page-break-inside: avoid !important;
            color: #000 !important;
            font-weight: 700 !important;
          }
          .class-record-print-footer * {
            color: #000 !important;
          }
          .class-record-print-footer p {
            color: #222 !important;
          }

          /* Hide selector above table in print */
          .space-y-6 > div:first-child,
          .space-y-6 > .card:first-of-type { display: none !important; }
        }
      `}</style>
    </div>
  );
}

