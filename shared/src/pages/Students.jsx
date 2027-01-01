import { useState, useRef, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useData } from '../context/DataContext';
import {
  computeFinalGrade,
  resolveStudentRemark,
  getRemarkToneStyle,
  STUDENT_REMARK_OPTIONS,
} from '../utils/gradeComputation';
import { Plus, Edit2, Trash2, ArrowLeft, Search, FileSpreadsheet, Download, X, CheckCircle2, Users } from '../icons';
import * as XLSX from 'xlsx';
import { useToast } from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import Modal from '../components/Modal';
import DataTable from '../components/DataTable';
import StudentProfileConflictModal from '../components/StudentProfileConflictModal';
import { EmptyState, Reveal } from '../components/ui/DesignPrimitives';
import { mergeImportedProfile, normalizeRemark, parseFullName } from '../utils/studentImport';

const REMARK_OPTIONS = STUDENT_REMARK_OPTIONS;

const SHARED_PROFILE_FIELDS = [
  { key: 'firstName', label: 'First name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'middleName', label: 'Middle name' },
  { key: 'gender', label: 'Gender' },
  { key: 'email', label: 'Student email' },
  { key: 'contact', label: 'Student contact' },
  { key: 'address', label: 'Home address' },
  { key: 'parentName', label: 'Parent / guardian' },
  { key: 'parentRelationship', label: 'Relationship' },
  { key: 'parentContact', label: 'Parent contact' },
  { key: 'parentEmail', label: 'Parent email' },
  { key: 'parentAddress', label: 'Parent address' },
];

const normalizeProfileValue = (value) => String(value ?? '').trim().toLowerCase();

const getSharedProfile = (student) => Object.fromEntries(
  SHARED_PROFILE_FIELDS.map(({ key }) => [key, student[key] || ''])
);

const getProfileChanges = (existingStudent, incomingStudent) => SHARED_PROFILE_FIELDS
  .filter(({ key }) => normalizeProfileValue(existingStudent[key]) !== normalizeProfileValue(incomingStudent[key]))
  .map(({ key, label }) => ({
    key,
    label,
    existing: existingStudent[key],
    incoming: incomingStudent[key],
  }));

export default function Students() {
  const { sectionId } = useParams();
  const { data, addStudent, updateStudent, updateStudentsByNumber, deleteStudent, isSectionArchived, getGradeSettingsForCourse } = useData();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({
    studentNumber: '', firstName: '', lastName: '', middleName: '', email: '', contact: '', address: '',
    parentName: '', parentRelationship: '', parentContact: '', parentEmail: '', parentAddress: '',
    gender: '', remark: 'active'
  });
  const [showBulk, setShowBulk] = useState(false);
  const [csvPreview, setCsvPreview] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [profileConflict, setProfileConflict] = useState(null);
  const csvFileRef = useRef(null);
  const { addToast } = useToast();

  const section = data.sections.find(s => s.id === sectionId);
  const course = section ? data.courses.find(c => c.id === section.courseId) : null;
  const gradeSettings = getGradeSettingsForCourse(course?.id);
  const archived = isSectionArchived(sectionId);
  const students = data.students
    .filter(s => s.sectionId === sectionId)
    .filter(s => {
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return `${s.firstName || ''} ${s.lastName || ''} ${s.middleName || ''} ${s.studentNumber || ''} ${s.email || ''}`.toLowerCase().includes(q);
    })
    .sort((a, b) => (a.lastName || '').localeCompare(b.lastName || ''));

  const resolvedByStudentId = useMemo(() => {
    const map = new Map();
    const written = (data.writtenAssessments || []).filter((w) => w.sectionId === sectionId);
    const activities = (data.performanceActivities || []).filter((p) => p.sectionId === sectionId);
    const attendance = (data.attendanceRecords || []).filter((a) => a.sectionId === sectionId);
    const exams = (data.majorExams || []).filter((m) => m.sectionId === sectionId);
    const custom = (data.customAssessments || []).filter((c) => c.sectionId === sectionId);
    data.students
      .filter((s) => s.sectionId === sectionId)
      .forEach((student) => {
        const grade = computeFinalGrade(student.id, {
          writtenAssessments: written,
          performanceActivities: activities,
          attendanceRecords: attendance,
          majorExams: exams,
          customAssessments: custom,
        }, gradeSettings);
        map.set(student.id, resolveStudentRemark(student, grade));
      });
    return map;
  }, [data, gradeSettings, sectionId]);

  if (!section) {
    return (
      <div className="workspace-page">
        <EmptyState
          icon={Users}
          title="Section not found"
          description="This section could not be located. Return to Courses to browse active sections."
          action={
            <Link to="/courses" className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              <ArrowLeft className="w-4 h-4" /> Back to Courses
            </Link>
          }
        />
      </div>
    );
  }

  const isDuplicateInCourse = (studentNumber, excludeId = null) => {
    if (!studentNumber || !studentNumber.trim()) return false;
    return data.students.some(s =>
      s.studentNumber?.trim().toLowerCase() === studentNumber.trim().toLowerCase() &&
      s.sectionId === sectionId &&
      s.id !== excludeId
    );
  };

  const completeStudentSave = (studentForm, studentId = editingId) => {
    if (studentId) {
      updateStudent(studentId, studentForm);
      addToast('Student updated successfully.', 'success');
    } else {
      addStudent({ ...studentForm, sectionId });
      addToast('Student added successfully.', 'success');
    }
    resetForm();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) return;

    if (form.studentNumber?.trim()) {
      if (isDuplicateInCourse(form.studentNumber, editingId)) {
        addToast(`Student ID "${form.studentNumber.trim()}" already exists in this section.`, 'error');
        return;
      }
    }

    const normalizedNumber = form.studentNumber?.trim().toLowerCase();
    const existingStudents = normalizedNumber
      ? data.students.filter((student) => (
        student.id !== editingId && student.studentNumber?.trim().toLowerCase() === normalizedNumber
      ))
      : [];
    const changes = existingStudents.length > 0
      ? getProfileChanges(existingStudents[0], form)
      : [];

    if (changes.length > 0) {
      setProfileConflict({
        existingStudent: existingStudents[0],
        form: { ...form },
        editingId,
        changes,
      });
      return;
    }

    completeStudentSave(form);
  };

  const handleKeepExistingProfile = () => {
    if (!profileConflict) return;
    completeStudentSave(
      { ...profileConflict.form, ...getSharedProfile(profileConflict.existingStudent) },
      profileConflict.editingId
    );
    setProfileConflict(null);
  };

  const handleReplaceSharedProfile = () => {
    if (!profileConflict) return;

    const { form: incomingForm, editingId } = profileConflict;
    const sharedProfile = getSharedProfile(incomingForm);

    if (editingId) {
      updateStudent(editingId, incomingForm);
      updateStudentsByNumber(incomingForm.studentNumber, sharedProfile, editingId);
      addToast('Student information replaced across matching records.', 'success');
      resetForm();
    } else {
      updateStudentsByNumber(incomingForm.studentNumber, sharedProfile);
      completeStudentSave(incomingForm, null);
    }
    setProfileConflict(null);
  };

  const handleEdit = (student) => {
    setForm({
      studentNumber: student.studentNumber || '',
      firstName: student.firstName,
      lastName: student.lastName,
      middleName: student.middleName || '',
      email: student.email || '',
      contact: student.contact || '',
      address: student.address || '',
      parentName: student.parentName || '',
      parentRelationship: student.parentRelationship || '',
      parentContact: student.parentContact || '',
      parentEmail: student.parentEmail || '',
      parentAddress: student.parentAddress || '',
      gender: student.gender || '',
      remark: student.remark || 'active',
    });
    setEditingId(student.id);
    setShowForm(true);
  };

  const handleDelete = (id) => {
    setConfirmDelete(id);
  };

  const confirmDeleteStudent = () => {
    if (confirmDelete) {
      deleteStudent(confirmDelete);
      addToast('Student deleted successfully.', 'success');
    }
    setConfirmDelete(null);
  };

  // ===== SMART CSV FILE IMPORT =====
  const parseCSVLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const findColumnIndex = (headers, ...keywords) => {
    for (const kw of keywords) {
      const idx = headers.findIndex(h =>
        h.toLowerCase().replace(/[^a-z0-9]/g, '').includes(kw.toLowerCase().replace(/[^a-z0-9]/g, ''))
      );
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const downloadStudentTemplate = () => {
    const headers = [
      'Student ID',
      'Full Name',
      'Gender',
      'Email',
      'Contact',
      'Student Address',
      'Parent Name',
      'Parent Relationship',
      'Parent Contact',
      'Parent Email',
      'Parent Address',
    ];
    const instructions = [
      ['eSIMS Student Import Template'],
      ['Fill in the Students sheet, then upload it with Import Excel / CSV.'],
      ['Full Name format: Last Name, First Name M.I.'],
      ['Gender values: Male or Female'],
      ['Student ID is used to detect existing students and shared profile changes.'],
    ];
    const workbook = XLSX.utils.book_new();
    const studentsSheet = XLSX.utils.aoa_to_sheet([headers]);
    studentsSheet['!cols'] = headers.map((header) => ({ wch: Math.max(header.length + 3, 18) }));
    const instructionsSheet = XLSX.utils.aoa_to_sheet(instructions);
    instructionsSheet['!cols'] = [{ wch: 90 }];
    XLSX.utils.book_append_sheet(workbook, studentsSheet, 'Students');
    XLSX.utils.book_append_sheet(workbook, instructionsSheet, 'Instructions');
    XLSX.writeFile(workbook, 'eSIMS_Student_Import_Template.xlsx');
    addToast('Excel student template downloaded.', 'success');
  };

  const exportStudentProfiles = () => {
    if (students.length === 0) {
      addToast('There are no students in this section to export.', 'warning');
      return;
    }

    const rows = students.map((student) => ({
      'Section ID': section.id,
      Course: course?.code ? `${course.code} - ${course.name || ''}`.trim() : course?.name || '',
      'Student ID': student.studentNumber || '',
      'Full Name': `${student.lastName || ''}, ${student.firstName || ''}${student.middleName ? ` ${student.middleName}.` : ''}`.trim(),
      Gender: student.gender || '',
      Email: student.email || '',
      Contact: student.contact || '',
      'Student Address': student.address || '',
      'Parent Name': student.parentName || '',
      'Parent Relationship': student.parentRelationship || '',
      'Parent Contact': student.parentContact || '',
      'Parent Email': student.parentEmail || '',
      'Parent Address': student.parentAddress || '',
      Remark: student.remark || 'active',
    }));
    const workbook = XLSX.utils.book_new();
    const studentsSheet = XLSX.utils.json_to_sheet(rows);
    studentsSheet['!cols'] = Object.keys(rows[0]).map((header) => ({ wch: Math.max(header.length + 3, 18) }));
    const instructionsSheet = XLSX.utils.aoa_to_sheet([
      ['eSIMS Student Profile Update'],
      ['Edit the profile fields in the Students sheet, then import this file back into the same section.'],
      ['Keep Student ID unchanged so eSIMS updates the matching student instead of creating a duplicate.'],
      ['Do not change Section ID. Importing this file into a different section will reject the rows.'],
      ['You may fill in student and parent/guardian contact details.'],
    ]);
    instructionsSheet['!cols'] = [{ wch: 110 }];
    XLSX.utils.book_append_sheet(workbook, studentsSheet, 'Students');
    XLSX.utils.book_append_sheet(workbook, instructionsSheet, 'Instructions');
    const fileName = `eSIMS_${section.name.replace(/\s+/g, '_')}_Student_Profiles.xlsx`;
    XLSX.writeFile(workbook, fileName);
    addToast(`Student profiles exported: ${fileName}`, 'success');
  };

  const handleCSVFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const isExcel = /\.xlsx?$/i.test(file.name);
        const workbook = isExcel ? XLSX.read(evt.target.result, { type: 'array' }) : null;
        const text = isExcel
          ? XLSX.utils.sheet_to_csv(workbook.Sheets[workbook.SheetNames[0]])
          : evt.target.result;
        const lines = text.split(/\r?\n/).map(l => parseCSVLine(l));

        let headerRowIdx = -1;
        for (let i = 0; i < Math.min(lines.length, 25); i++) {
          const joined = lines[i].join(' ').toLowerCase();
          if (
            (joined.includes('student') && (joined.includes('name') || joined.includes('full'))) ||
            (joined.includes('#') && joined.includes('name') && joined.includes('email'))
          ) {
            headerRowIdx = i;
            break;
          }
        }

        if (headerRowIdx === -1) {
          addToast('Could not find a header row with Student ID / Name columns. Please check the CSV format.', 'error');
          return;
        }

        const headers = lines[headerRowIdx];

        const idCol = findColumnIndex(headers, 'Student I', 'Student No', 'StudentID', 'Student Number', 'ID No');
        const nameCol = findColumnIndex(headers, 'Full Name', 'Name', 'Student Name');
        const emailCol = findColumnIndex(headers, 'Email', 'E-mail', 'Email Address');
        const contactCol = findColumnIndex(headers, 'Contact', 'Phone', 'Mobile', 'Contact No', 'Tel');
        const addressCol = findColumnIndex(headers, 'Student Address', 'Home Address', 'Address');
        const parentNameCol = findColumnIndex(headers, 'Parent Name', 'Guardian Name', 'Parent Guardian');
        const parentRelationshipCol = findColumnIndex(headers, 'Parent Relationship', 'Guardian Relationship', 'Relationship');
        const parentContactCol = findColumnIndex(headers, 'Parent Contact', 'Guardian Contact', 'Parent Phone', 'Guardian Phone');
        const parentEmailCol = findColumnIndex(headers, 'Parent Email', 'Guardian Email');
        const parentAddressCol = findColumnIndex(headers, 'Parent Address', 'Guardian Address');
        const genderCol = findColumnIndex(headers, 'Gender', 'Sex');
        const sectionIdCol = findColumnIndex(headers, 'Section ID', 'SectionID');

        if (nameCol === -1) {
          addToast('Could not find a "Name" or "Full Name" column in the CSV header row.', 'error');
          return;
        }

        const parsedStudents = [];
        for (let i = headerRowIdx + 1; i < lines.length; i++) {
          const row = lines[i];
          if (!row || row.length < 2) continue;

          while (row.length < headers.length) row.push('');

          const rawName = nameCol !== -1 ? (row[nameCol] || '') : '';
          const rawId = idCol !== -1 ? (row[idCol] || '') : '';
          const rawEmail = emailCol !== -1 ? (row[emailCol] || '') : '';
          const rawContact = contactCol !== -1 ? (row[contactCol] || '') : '';
          const rawAddress = addressCol !== -1 ? (row[addressCol] || '') : '';
          const rawParentName = parentNameCol !== -1 ? (row[parentNameCol] || '') : '';
          const rawParentRelationship = parentRelationshipCol !== -1 ? (row[parentRelationshipCol] || '') : '';
          const rawParentContact = parentContactCol !== -1 ? (row[parentContactCol] || '') : '';
          const rawParentEmail = parentEmailCol !== -1 ? (row[parentEmailCol] || '') : '';
          const rawParentAddress = parentAddressCol !== -1 ? (row[parentAddressCol] || '') : '';
          const rawGender = genderCol !== -1 ? (row[genderCol] || '') : '';
          const rawSectionId = sectionIdCol !== -1 ? (row[sectionIdCol] || '').trim() : '';

          if (!rawName || rawName.length < 3) continue;
          if (['name', 'full name', 'student name', 'f', 'm'].includes(rawName.toLowerCase())) continue;

          const { lastName, firstName, middleName } = parseFullName(rawName);
          if (!lastName && !firstName) continue;

          const gender = rawGender.toLowerCase().startsWith('m') ? 'Male' : rawGender.toLowerCase().startsWith('f') ? 'Female' : '';
          const sectionMismatch = Boolean(rawSectionId && rawSectionId !== sectionId);

          const existingStudent = rawId
            ? data.students.find((student) => student.sectionId === sectionId && student.studentNumber?.trim().toLowerCase() === rawId.trim().toLowerCase())
            : null;
          const isDupe = Boolean(existingStudent);
          const isBatchDupe = rawId && parsedStudents.some(p => p.studentNumber?.trim().toLowerCase() === rawId.trim().toLowerCase());

          parsedStudents.push({
            studentNumber: rawId,
            lastName,
            firstName,
            middleName,
            email: rawEmail,
            contact: rawContact,
            address: rawAddress,
            parentName: rawParentName,
            parentRelationship: rawParentRelationship,
            parentContact: rawParentContact,
            parentEmail: rawParentEmail,
            parentAddress: rawParentAddress,
            gender,
            remark: normalizeRemark(row[findColumnIndex(headers, 'Remark', 'Status')], existingStudent?.remark),
            existingStudentId: existingStudent?.id || null,
            updateExisting: Boolean(existingStudent),
            sectionMismatch,
            duplicate: isDupe || isBatchDupe,
            selected: !isBatchDupe && !sectionMismatch,
          });
        }

        if (parsedStudents.length === 0) {
          addToast('No student data found in the CSV file. Please check the format.', 'warning');
          return;
        }

        setCsvPreview({ rows: parsedStudents, fileName: file.name, idCol: idCol !== -1, emailCol: emailCol !== -1, contactCol: contactCol !== -1, genderCol: genderCol !== -1, sectionIdCol: sectionIdCol !== -1 });
        setShowBulk(true);
        addToast(`Found ${parsedStudents.length} student(s) in "${file.name}".`, 'info');
      } catch (err) {
        addToast(`Failed to parse ${/\.xlsx?$/i.test(file.name) ? 'Excel' : 'CSV'} file: ${err.message}`, 'error');
      }
    };
    reader.onerror = () => addToast('Failed to read file.', 'error');
    if (/\.xlsx?$/i.test(file.name)) reader.readAsArrayBuffer(file);
    else reader.readAsText(file);

    if (csvFileRef.current) csvFileRef.current.value = '';
  };

  const handleToggleStudent = (idx) => {
    setCsvPreview(prev => {
      const rows = [...prev.rows];
      rows[idx] = { ...rows[idx], selected: !rows[idx].selected };
      return { ...prev, rows };
    });
  };

  const handleToggleAll = () => {
    setCsvPreview(prev => {
      const allSelected = prev.rows.every(r => r.selected);
      return { ...prev, rows: prev.rows.map(r => ({ ...r, selected: !allSelected })) };
    });
  };

  const handleImportSelected = () => {
    if (!csvPreview) return;
    const toImport = csvPreview.rows.filter(r => r.selected);
    if (toImport.length === 0) {
      const wrongSectionCount = csvPreview.rows.filter((row) => row.sectionMismatch).length;
      addToast(
        wrongSectionCount > 0
          ? 'This file belongs to a different section. Open that section before importing it.'
          : 'No students selected for import.',
        'warning'
      );
      return;
    }
    let added = 0;
    let skipped = 0;
    let updated = 0;
    let rejected = 0;
    const importedIds = new Set();
    for (const s of toImport) {
      if (s.sectionMismatch) {
        rejected++;
        continue;
      }
      if (s.lastName || s.firstName) {
        const sid = (s.studentNumber || '').trim().toLowerCase();
        if (sid && importedIds.has(sid)) {
          skipped++;
          continue;
        }
        const profile = {
          studentNumber: s.studentNumber || '',
          lastName: s.lastName || '',
          firstName: s.firstName || '',
          middleName: s.middleName || '',
          email: s.email || '',
          contact: s.contact || '',
          address: s.address || '',
          parentName: s.parentName || '',
          parentRelationship: s.parentRelationship || '',
          parentContact: s.parentContact || '',
          parentEmail: s.parentEmail || '',
          parentAddress: s.parentAddress || '',
          gender: s.gender || '',
          sectionId,
          remark: s.remark || 'active',
        };
        if (s.existingStudentId) {
          const current = data.students.find((item) => item.id === s.existingStudentId);
          updateStudent(s.existingStudentId, mergeImportedProfile(current, profile));
          updated++;
        } else {
          addStudent(profile);
          added++;
        }
        if (sid) importedIds.add(sid);
      }
    }
    const summary = [`${updated} updated`, `${added} added`];
    if (skipped > 0) summary.push(`${skipped} skipped duplicate${skipped === 1 ? '' : 's'}`);
    if (rejected > 0) summary.push(`${rejected} rejected from another section`);
    addToast(`Student profiles imported: ${summary.join(', ')}.`, skipped > 0 || rejected > 0 ? 'warning' : 'success');
    setCsvPreview(null);
    setShowBulk(false);
  };

  const handleCloseBulk = () => {
    setCsvPreview(null);
    setShowBulk(false);
  };

  const resetForm = () => {
    setForm({
      studentNumber: '', firstName: '', lastName: '', middleName: '', email: '', contact: '', address: '',
      parentName: '', parentRelationship: '', parentContact: '', parentEmail: '', parentAddress: '',
      gender: '', remark: 'active',
    });
    setShowForm(false);
    setEditingId(null);
    setProfileConflict(null);
  };

  const handleRemarkChange = (studentId, remark) => {
    if (['dropped', 'unofficially_dropped'].includes(remark)) {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      updateStudent(studentId, { remark, dropDate: today });
      addToast('Student marked as dropped. Future grading records are locked; past records retained.', 'info');
    } else {
      updateStudent(studentId, { remark, dropDate: null });
    }
  };

  const openAddForm = () => {
    setForm({
      studentNumber: '', firstName: '', lastName: '', middleName: '', email: '', contact: '', address: '',
      parentName: '', parentRelationship: '', parentContact: '', parentEmail: '', parentAddress: '',
      gender: '', remark: 'active',
    });
    setEditingId(null);
    setShowForm(true);
  };

  // Table columns for DataTable
  const columns = [
    { key: 'index', header: '#', width: '40px', render: (_, idx) => <span className="text-slate-400">{idx + 1}</span> },
    { key: 'studentNumber', header: 'Student No.', render: (row) => row.studentNumber || '—' },
    {
      key: 'name', header: 'Name', render: (row) => (
        <span className="font-medium">{row.lastName}, {row.firstName} {row.middleName ? row.middleName.charAt(0) + '.' : ''}</span>
      )
    },
    { key: 'gender', header: 'Gender', render: (row) => row.gender || '—' },
    { key: 'email', header: 'Email', render: (row) => row.email ? <span className="text-blue-600 dark:text-blue-400">{row.email}</span> : '—' },
    { key: 'contact', header: 'Contact', render: (row) => row.contact || '—' },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const resolved = resolvedByStudentId.get(row.id) || resolveStudentRemark(row, null);
        return (
          <span
            className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={getRemarkToneStyle(resolved.tone)}
            title={resolved.reason}
          >
            {resolved.shortLabel}
          </span>
        );
      },
    },
    {
      key: 'remark', header: 'Override', render: (row) => (
        <select
          className="text-xs border rounded-full px-2.5 py-1 bg-white dark:bg-slate-800 dark:border-slate-600 dark:text-slate-200 cursor-pointer"
          value={row.remark || 'active'}
          onChange={e => handleRemarkChange(row.id, e.target.value)}
          disabled={archived}
          onClick={e => e.stopPropagation()}
        >
          {REMARK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )
    },
    {
      key: 'actions', header: 'Actions', className: 'text-right', cellClassName: 'text-right', render: (row) => (
        <div className="flex justify-end gap-1">
          <Link to={`/students/${row.id}`} className="px-1.5 py-1 text-xs text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/30 rounded" onClick={(e) => e.stopPropagation()}>
            Profile
          </Link>
          {!archived && <>
          <button onClick={(e) => { e.stopPropagation(); handleEdit(row); }} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded">
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={(e) => { e.stopPropagation(); handleDelete(row.id); }} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          </>}
        </div>
      )
    },
  ];

  return (
    <div className="workspace-page space-y-5">
      <Reveal>
        <Link to={course ? `/courses/${course.id}/sections` : '/courses'} className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2.5 transition" style={{ color: 'var(--muted)' }}>
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sections
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow" style={{ color: 'var(--brand)' }}>Section Roster</p>
            <div className="mt-1.5 flex items-center gap-3 flex-wrap">
              <h1 className="text-[30px] font-bold tracking-[-0.032em] sm:text-[36px]" style={{ color: 'var(--ink)' }}>{section.name}</h1>
              {archived && (
                <span className="px-3 py-1 text-[11px] font-semibold rounded-full" style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}>
                  ARCHIVED — READ ONLY
                </span>
              )}
            </div>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
              {course?.name} {course?.semester ? `· ${course.semester}` : ''} ·{' '}
              <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{students.length}</span> shown
            </p>
          </div>
          {!archived && (
            <div className="flex flex-wrap gap-2">
              <input ref={csvFileRef} type="file" accept=".csv,.txt,.xlsx,.xls" className="hidden" onChange={handleCSVFileSelect} />
              <button type="button" onClick={downloadStudentTemplate} className="btn-secondary !rounded-full flex items-center gap-1.5 text-xs">
                <Download className="w-4 h-4" /> Template
              </button>
              <button type="button" onClick={exportStudentProfiles} className="btn-secondary !rounded-full flex items-center gap-1.5 text-xs">
                <Download className="w-4 h-4" /> Export
              </button>
              <button onClick={() => csvFileRef.current?.click()} className="btn-secondary !rounded-full flex items-center gap-1.5 text-xs">
                <FileSpreadsheet className="w-4 h-4" /> Import Excel / CSV
              </button>
              <button onClick={openAddForm} className="btn-primary !rounded-full flex items-center gap-1.5 text-xs">
                <Plus className="w-4 h-4" /> Add Student
              </button>
            </div>
          )}
        </div>
      </Reveal>

      {/* Add/Edit Student Modal */}
      <Modal
        open={showForm && !archived}
        onClose={resetForm}
        title={editingId ? 'Edit Student' : 'Add New Student'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Student Number</label>
              <input type="text" className="input-field" placeholder="e.g., 2025-00001" value={form.studentNumber} onChange={e => setForm(f => ({ ...f, studentNumber: e.target.value }))} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Gender</label>
              <select className="select-field" value={form.gender} onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}>
                <option value="">—</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Last Name *</label>
              <input type="text" className="input-field" value={form.lastName} onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">First Name *</label>
              <input type="text" className="input-field" value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">M.I.</label>
              <input type="text" className="input-field" placeholder="e.g., M" maxLength={2} value={form.middleName} onChange={e => setForm(f => ({ ...f, middleName: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <input type="email" className="input-field" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Contact Number</label>
              <input type="text" className="input-field" placeholder="e.g., +63 912 345 6789" value={form.contact} onChange={e => setForm(f => ({ ...f, contact: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Home Address</label>
            <textarea
              className="input-field min-h-20 resize-y"
              rows="2"
              placeholder="Street, barangay, city / municipality, province"
              value={form.address}
              onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
            />
          </div>
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Parent / Guardian Information</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Optional contact details for emergency communication and records.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Name</label>
                <input type="text" className="input-field" placeholder="Parent or guardian name" value={form.parentName} onChange={e => setForm(f => ({ ...f, parentName: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Relationship</label>
                <select className="select-field" value={form.parentRelationship} onChange={e => setForm(f => ({ ...f, parentRelationship: e.target.value }))}>
                  <option value="">Select relationship</option>
                  <option value="Parent">Parent</option>
                  <option value="Guardian">Guardian</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Contact Number</label>
                <input type="text" className="input-field" placeholder="e.g., +63 912 345 6789" value={form.parentContact} onChange={e => setForm(f => ({ ...f, parentContact: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
                <input type="email" className="input-field" placeholder="parent@example.com" value={form.parentEmail} onChange={e => setForm(f => ({ ...f, parentEmail: e.target.value }))} />
              </div>
            </div>
            <div className="mt-4">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Address</label>
              <textarea
                className="input-field min-h-20 resize-y"
                rows="2"
                placeholder="Parent or guardian address"
                value={form.parentAddress}
                onChange={e => setForm(f => ({ ...f, parentAddress: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Remark</label>
            <select className="select-field" value={form.remark} onChange={e => setForm(f => ({ ...f, remark: e.target.value }))}>
              {REMARK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={resetForm} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editingId ? 'Update' : 'Add'} Student</button>
          </div>
        </form>
      </Modal>

      <StudentProfileConflictModal
        open={!!profileConflict}
        studentName={profileConflict ? `${profileConflict.form.lastName}, ${profileConflict.form.firstName}` : ''}
        changes={profileConflict?.changes || []}
        onKeepExisting={handleKeepExistingProfile}
        onReplace={handleReplaceSharedProfile}
        onCancel={() => setProfileConflict(null)}
      />

      {/* CSV Import Preview Modal */}
      <Modal
        open={showBulk && csvPreview}
        onClose={handleCloseBulk}
        title="Import Students from CSV"
        size="4xl"
        footer={
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {csvPreview?.rows.filter(r => r.selected).length} of {csvPreview?.rows.length} selected
              {csvPreview?.rows.some(r => r.duplicate) && (
                <span className="ml-2 text-red-500 dark:text-red-400">· {csvPreview.rows.filter(r => r.duplicate).length} duplicate(s)</span>
              )}
            </p>
            <div className="flex gap-3">
              <button onClick={handleCloseBulk} className="btn-secondary">Cancel</button>
              <button
                onClick={handleImportSelected}
                className="btn-success flex items-center gap-2"
                disabled={!csvPreview || csvPreview.rows.filter(r => r.selected).length === 0}
              >
                <CheckCircle2 className="w-4 h-4" /> Import {csvPreview?.rows.filter(r => r.selected).length} Student(s)
              </button>
            </div>
          </div>
        }
      >
        {csvPreview && (
          <>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
              File: <span className="font-medium">{csvPreview.fileName}</span> · Found {csvPreview.rows.length} student(s)
              {csvPreview.idCol && <span className="ml-2 text-green-600">✓ Student ID</span>}
              {csvPreview.emailCol && <span className="ml-2 text-green-600">✓ Email</span>}
              {csvPreview.contactCol && <span className="ml-2 text-green-600">✓ Contact</span>}
              {csvPreview.genderCol && <span className="ml-2 text-green-600">✓ Gender</span>}
              {csvPreview.sectionIdCol && <span className="ml-2 text-green-600">✓ Section ID</span>}
            </p>
            <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0">
                  <tr>
                    <th className="table-header text-center w-10">
                      <input type="checkbox" checked={csvPreview.rows.every(r => r.selected)} onChange={handleToggleAll} className="rounded" />
                    </th>
                    <th className="table-header">#</th>
                    <th className="table-header">Student No.</th>
                    <th className="table-header">Last Name</th>
                    <th className="table-header">First Name</th>
                    <th className="table-header">M.I.</th>
                    <th className="table-header">Gender</th>
                    <th className="table-header">Email</th>
                    <th className="table-header">Contact</th>
                  </tr>
                </thead>
                <tbody>
                  {csvPreview.rows.map((row, idx) => (
                    <tr key={idx} className={`transition-colors ${row.selected ? 'hover:bg-slate-50 dark:hover:bg-slate-700/50' : 'opacity-40 bg-slate-50 dark:bg-slate-800'}`}>
                      <td className="table-cell text-center">
                        <input type="checkbox" checked={row.selected} onChange={() => handleToggleStudent(idx)} className="rounded" />
                      </td>
                      <td className="table-cell text-slate-400 text-xs">{idx + 1}</td>
                      <td className="table-cell text-sm font-mono">
                        {row.studentNumber || <span className="text-slate-400">—</span>}
                        {row.duplicate && <span className="ml-1.5 px-1.5 py-0.5 bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400 rounded text-[10px] font-semibold">DUPLICATE</span>}
                        {row.sectionMismatch && <span className="ml-1.5 px-1.5 py-0.5 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 rounded text-[10px] font-semibold">WRONG SECTION</span>}
                      </td>
                      <td className="table-cell text-sm font-medium">{row.lastName || <span className="text-slate-400">—</span>}</td>
                      <td className="table-cell text-sm">{row.firstName || <span className="text-slate-400">—</span>}</td>
                      <td className="table-cell text-sm">{row.middleName || <span className="text-slate-400">—</span>}</td>
                      <td className="table-cell text-sm">{row.gender || <span className="text-slate-400">—</span>}</td>
                      <td className="table-cell text-sm text-blue-600 dark:text-blue-400">{row.email || <span className="text-slate-400">—</span>}</td>
                      <td className="table-cell text-sm">{row.contact || <span className="text-slate-400">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Modal>

      <ConfirmModal
        open={!!confirmDelete}
        title="Delete Student"
        message="Delete this student and all associated records? This action cannot be undone."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteStudent}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* Search */}
      {data.students.filter(s => s.sectionId === sectionId).length > 0 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input type="text" className="input-field pl-10" placeholder="Search students..." aria-label="Search students" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      )}

      {/* Student List with Pagination */}
      {students.length === 0 && !showForm && !showBulk ? (
        <div className="card text-center py-12">
          <Users className="w-14 h-14 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-600 dark:text-slate-300">No students yet</h3>
          <p className="text-slate-500 dark:text-slate-400 mt-1 mb-6">Get started by importing from a CSV file or adding students manually.</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button onClick={() => csvFileRef.current?.click()} className="btn-success flex items-center gap-2 px-6 py-3 text-base">
              <FileSpreadsheet className="w-5 h-5" /> Import from CSV File
            </button>
            <span className="text-slate-400 text-sm">or</span>
            <button onClick={openAddForm} className="btn-primary flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add Student Manually
            </button>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-4">Supports official class list CSV files — Student ID, Name, Gender, Email, and Contact are auto-detected.</p>
        </div>
      ) : students.length > 0 && (
        <div className="card p-0">
          <DataTable columns={columns} data={students} defaultPageSize={25} rowKey="id" />
        </div>
      )}
    </div>
  );
}

