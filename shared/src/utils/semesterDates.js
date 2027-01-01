// A class has no more meetings once its semester's end date has passed. Dates are 'YYYY-MM-DD'.

export function semesterEndOf(data, sectionId) {
  const section = (data.sections || []).find((item) => item.id === sectionId);
  const course = (data.courses || []).find((item) => item.id === section?.courseId);
  return (data.semesters || []).find((item) => item.id === course?.semesterId)?.endDate || '';
}

export function isAfterSemester(data, sectionId, date) {
  const end = semesterEndOf(data, sectionId);
  return Boolean(end && date > end);
}
