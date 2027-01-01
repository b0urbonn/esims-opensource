// Starting points for a new grading system. Everything stays editable after picking one.
// No CHED order fixing these weights was found: schools and instructors set their own.
import { DEFAULT_GRADING_CATEGORIES } from './gradeComputation.js';

const category = (id, name, source, weight, subcategories) => ({
  id, name, source, weight, type: source === 'attendance' ? 'attendance' : 'score', ...(subcategories && { subcategories }),
});

export const GRADING_TEMPLATES = [
  {
    id: 'standard',
    name: '30-30-40',
    summary: 'Written 30 · Class Performance 30 (Activities 25 + Attendance 5) · Exams 40',
    categories: DEFAULT_GRADING_CATEGORIES,
  },
  {
    id: 'quizAttendance',
    name: '30-30-40, quiz + attendance',
    summary: 'Written 30 (Quiz 25 + Attendance 5) · Performance 30 · Exams 40',
    categories: [
      category('writtenWorks', 'Written Works', 'custom', 30, [
        category('written', 'Quiz', 'written', 25),
        category('attendance', 'Attendance', 'attendance', 5),
      ]),
      category('activities', 'Performance', 'activities', 30),
      category('majorExams', 'Major Examinations', 'majorExams', 40),
    ],
  },
  {
    id: 'recitation',
    name: '30-30-40, with recitation',
    summary: 'Quizzes 30 · Class Participation 30 (Projects, Recitation, Attendance) · Exams 40',
    categories: [
      category('written', 'Quizzes', 'written', 30),
      category('participation', 'Class Participation', 'custom', 30, [
        category('activities', 'Projects & Assignments', 'activities', 15),
        category('recitation', 'Recitation', 'custom', 10),
        category('attendance', 'Attendance', 'attendance', 5),
      ]),
      category('majorExams', 'Major Examinations', 'majorExams', 40),
    ],
  },
  { id: 'blank', name: 'Blank', summary: 'Add your own categories', categories: [] },
];
