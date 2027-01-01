/**
 * Grade Computation System
 * 
 * The default is 30-30-40: Written 30%, Class Performance 30% (Activities 25% + Attendance 5%),
 * and Major Examinations 40%; accounts may replace it with any structure.
 * 
 * Attendance scoring: Present=1, Excuse=0.5, Absent=0
 * 
 * Rating Formula: Rating = 5 - 4 × (Score ÷ MaxScore)
 * Per-component: Rating = 5 - 4 × (ComponentScore ÷ ComponentMax)
 * Final: Rating = 5 - 4 × ((Written + ClassPerf + Exam) ÷ 100)
 * 
 * 1.00-3.00 = PASSED
 * 3.01-5.00 = FAILED
 */

export const DEFAULT_GRADING_CATEGORIES = Object.freeze([
  { id: 'written', name: 'Written Assessments', type: 'score', source: 'written', weight: 30 },
  {
    id: 'classPerformance',
    name: 'Class Performance',
    type: 'score',
    source: 'custom',
    weight: 30,
    subcategories: [
      { id: 'activities', name: 'Performance Activities', type: 'score', source: 'activities', weight: 25 },
      { id: 'attendance', name: 'Attendance', type: 'attendance', source: 'attendance', weight: 5 },
    ],
  },
  { id: 'majorExams', name: 'Major Examinations', type: 'score', source: 'majorExams', weight: 40 },
]);

// The built-in default used to be saved as four flat categories. An untouched one is the same
// grade arranged as 30-30-40, so it is regrouped; anything the teacher changed is left alone.
const FLAT_DEFAULT = [
  ['written', 'Written Assessments', 30],
  ['activities', 'Performance Activities', 25],
  ['attendance', 'Attendance', 5],
  ['majorExams', 'Major Examinations', 40],
];

export function upgradeDefaultCategories(categories) {
  const untouched = categories?.length === FLAT_DEFAULT.length && FLAT_DEFAULT.every(([id, name, weight], index) => {
    const category = categories[index];
    return category.id === id && category.name === name && Number(category.weight) === weight && !category.subcategories?.length;
  });
  if (!untouched) return categories;
  const scale = categories.find((category) => category.scale)?.scale;
  return DEFAULT_GRADING_CATEGORIES.map((category) => ({ ...category, scale }));
}

export const DEFAULT_GRADE_WEIGHTS = Object.freeze({
  written: 30,
  activities: 25,
  attendance: 5,
  majorExams: 40,
});

export const DEFAULT_GRADING_SCALE = 'rating';

export function normalizeGradingScale(scale) {
  return scale === 'percentage' ? 'percentage' : DEFAULT_GRADING_SCALE;
}

export function getGradingScale(weights = {}) {
  const categories = Array.isArray(weights) ? weights : weights.categories;
  return normalizeGradingScale(weights.scale || weights.gradingScale || categories?.find((category) => category.scale)?.scale);
}

export function normalizeGradingCategories(categories) {
  const source = Array.isArray(categories) && categories.length > 0
    ? categories
    : DEFAULT_GRADING_CATEGORIES;

  return source.map((category, index) => ({
    id: String(category.id || `category_${index + 1}`),
    name: String(category.name || `Category ${index + 1}`),
    type: category.type === 'attendance' ? 'attendance' : 'score',
    source: category.source || 'custom',
    weight: Number(category.weight) || 0,
    color: category.color || 'indigo',
    scale: normalizeGradingScale(category.scale),
    subcategories: Array.isArray(category.subcategories) && category.subcategories.length > 0
      ? category.subcategories.map((sub, sIdx) => ({
          id: String(sub.id || `sub_${category.id || index + 1}_${sIdx + 1}`),
          name: String(sub.name || `Subtask ${sIdx + 1}`),
          weight: Number(sub.weight) || 0,
          source: sub.source || 'custom',
          type: sub.type === 'attendance' ? 'attendance' : 'score',
        }))
        // Two parts sharing an id would count the same scores twice.
        .map((sub, sIdx, all) => (all.findIndex((other) => other.id === sub.id) < sIdx ? { ...sub, id: `${sub.id}-${sIdx + 1}` } : sub))
      : undefined,
  }));
}

export function getSubcategoryTotal(category) {
  if (!category?.subcategories || !Array.isArray(category.subcategories)) return 0;
  return category.subcategories.reduce((sum, sub) => sum + (Number(sub.weight) || 0), 0);
}

export function validateCategorySubcategories(category) {
  if (!category?.subcategories || !Array.isArray(category.subcategories) || category.subcategories.length === 0) return true;
  const subSum = getSubcategoryTotal(category);
  return Math.abs(subSum - (Number(category.weight) || 0)) < 0.01;
}

export function getGradingCategoryTotal(categories) {
  return normalizeGradingCategories(categories).reduce((sum, category) => sum + category.weight, 0);
}

// The parts that actually hold records: a split category's parts, otherwise the category itself.
export function leafCategories(categories) {
  return (categories || []).flatMap((category) => (
    category.subcategories?.length ? category.subcategories : [category]
  ));
}

export function normalizeGradeWeights(weights = {}) {
  const categories = normalizeGradingCategories(weights.categories);
  const bySource = (source, fallback) => {
    const category = leafCategories(categories).find(item => item.source === source);
    return category ? category.weight : fallback;
  };

  return {
    written: Number(weights.written ?? bySource('written', DEFAULT_GRADE_WEIGHTS.written)),
    activities: Number(weights.activities ?? bySource('activities', DEFAULT_GRADE_WEIGHTS.activities)),
    attendance: Number(weights.attendance ?? bySource('attendance', DEFAULT_GRADE_WEIGHTS.attendance)),
    majorExams: Number(weights.majorExams ?? bySource('majorExams', DEFAULT_GRADE_WEIGHTS.majorExams)),
    itemWeighting: weights.itemWeighting === 'points' ? 'points' : 'equal',
    categories,
  };
}

function hasValidScore(record, studentId) {
  const entry = record?.scores?.find((item) => item.studentId === studentId);
  if (!entry || entry.score == null || entry.score === '') return false;
  return !Number.isNaN(Number(entry.score));
}

// An item marked not required, left blank: it is not counted and does not make the student INC.
const isSkipped = (record, studentId) => Boolean(record.optional) && !hasValidScore(record, studentId);

// A part made only of not-required items, with none of them scored, is left out of the grade
// and the other weights make up the whole of it.
function isExcused(studentId, category, gradeData) {
  if (category.source === 'attendance' || category.type === 'attendance') return false;
  if (category.subcategories?.length) {
    return category.subcategories.every((sub) => Number(sub.weight) <= 0 || isExcused(studentId, sub, gradeData));
  }
  const records = getCategoryRecords(category, gradeData);
  return records.length > 0 && records.every((record) => isSkipped(record, studentId));
}

function computeScoreCollectionGrade(studentId, records, weight, itemWeighting = 'equal') {
  if (!records || records.length === 0) return null;

  const scoredRecords = records.filter((record) => hasValidScore(record, studentId) && Number(record.maxScore) > 0);
  if (scoredRecords.length === 0) return null;

  if (itemWeighting === 'points') {
    const totalEarned = scoredRecords.reduce((sum, record) => sum + Number(record.scores.find((entry) => entry.studentId === studentId).score), 0);
    const totalMax = scoredRecords.reduce((sum, record) => sum + Number(record.maxScore), 0);
    return (totalEarned / totalMax) * weight;
  }

  const averagePercentage = scoredRecords.reduce((sum, record) => {
    const score = record.scores.find((entry) => entry.studentId === studentId).score;
    return sum + (Number(score) / Number(record.maxScore));
  }, 0) / scoredRecords.length;
  return averagePercentage * weight;
}

/**
 * Compute rating using formula: Rating = 5 - 4 × (score / maxScore)
 * Clamps result between 1.00 and 5.00
 */
export function computeRating(score, maxScore) {
  if (score == null || maxScore == null || maxScore === 0 || isNaN(score)) return null;
  const rating = 5 - 4 * (score / maxScore);
  // Clamp between 1.00 and 5.00
  const clamped = Math.max(1.0, Math.min(5.0, rating));
  return Math.round(clamped * 10) / 10;
}

export function getGradePointStatus(gradePoint) {
  if (gradePoint == null) return 'N/A';
  if (gradePoint >= 1.0 && gradePoint <= 3.0) return 'PASSED';
  return 'FAILED';
}

export function computeWrittenAssessmentGrade(studentId, writtenAssessments, weights) {
  const gradeWeights = normalizeGradeWeights(weights);
  return computeScoreCollectionGrade(studentId, writtenAssessments, gradeWeights.written, gradeWeights.itemWeighting);
}

export function computeAttendancePercentage(studentId, attendanceRecords) {
  if (!attendanceRecords || attendanceRecords.length === 0) return null;

  let totalPoints = 0;
  let totalDates = 0;

  for (const record of attendanceRecords) {
    const status = record?.records?.[studentId]
      || record?.entries?.find(e => e.studentId === studentId)?.status
      || '';

    // Skip unrecorded/future dates and "no class" days
    if (!status || status === 'no_class' || record?.status === 'no_class') continue;

    totalDates++;
    if (status === 'present') totalPoints += 1;
    else if (status === 'excuse') totalPoints += 0.5;
    // status === 'absent' adds 0 points
  }

  if (totalDates === 0) return null;
  return Math.round((totalPoints / totalDates) * 10000) / 100;
}

export function computeAttendanceGrade(studentId, attendanceRecords, weights) {
  if (!attendanceRecords || attendanceRecords.length === 0) return null;

  let totalPoints = 0;
  let totalDates = 0;

  for (const record of attendanceRecords) {
    const status = record?.records?.[studentId]
      || record?.entries?.find(e => e.studentId === studentId)?.status
      || '';

    // Skip unrecorded/future dates and "no class" days
    if (!status || status === 'no_class' || record?.status === 'no_class') continue;

    totalDates++;
    if (status === 'present') totalPoints += 1;
    else if (status === 'excuse') totalPoints += 0.5;
    // status === 'absent' adds 0 points
  }

  if (totalDates === 0) return null;
  return (totalPoints / totalDates) * normalizeGradeWeights(weights).attendance;
}

export function computeClassPerformanceActivityGrade(studentId, performanceActivities, weights) {
  const gradeWeights = normalizeGradeWeights(weights);
  return computeScoreCollectionGrade(studentId, performanceActivities, gradeWeights.activities, gradeWeights.itemWeighting);
}

export function computeClassPerformanceGrade(studentId, performanceActivities, attendanceRecords, weights) {
  const activityGrade = computeClassPerformanceActivityGrade(studentId, performanceActivities, weights);
  const attendanceGrade = computeAttendanceGrade(studentId, attendanceRecords, weights);

  if (activityGrade == null && attendanceGrade == null) return null;
  // Total out of 30
  return (activityGrade || 0) + (attendanceGrade || 0);
}

export function computeMajorExamGrade(studentId, majorExams, weights) {
  const gradeWeights = normalizeGradeWeights(weights);
  return computeScoreCollectionGrade(studentId, majorExams, gradeWeights.majorExams, gradeWeights.itemWeighting);
}

function computeScoreCategoryGrade(studentId, records, weight, itemWeighting) {
  return computeScoreCollectionGrade(studentId, records, weight, itemWeighting);
}

function getCategoryRecords(category, gradeData) {
  if (category.source === 'written') return gradeData.writtenAssessments || [];
  if (category.source === 'activities') return gradeData.performanceActivities || [];
  if (category.source === 'attendance') return gradeData.attendanceRecords || [];
  if (category.source === 'majorExams') return gradeData.majorExams || [];
  return (gradeData.customAssessments || []).filter(assessment => assessment.categoryId === category.id);
}

function computeCategoryGrade(studentId, category, gradeData) {
  if (category.subcategories && category.subcategories.length > 0) {
    let totalSubScore = 0;
    let anySubScored = false;
    let allWeight = 0;
    let excusedWeight = 0;
    for (const sub of category.subcategories) {
      allWeight += Number(sub.weight) || 0;
      if (isExcused(studentId, sub, gradeData)) excusedWeight += Number(sub.weight) || 0;
      const subScore = computeCategoryGrade(studentId, sub, gradeData);
      if (subScore != null) {
        totalSubScore += subScore;
        anySubScored = true;
      }
    }
    return anySubScored ? totalSubScore * (allWeight / (allWeight - excusedWeight)) : null;
  }

  const records = getCategoryRecords(category, gradeData);
  if (category.source === 'attendance' || category.type === 'attendance') {
    return computeAttendanceGrade(studentId, records, { attendance: category.weight });
  }
  if (category.source === 'written') {
    return computeWrittenAssessmentGrade(studentId, records, { written: category.weight, itemWeighting: gradeData.itemWeighting });
  }
  if (category.source === 'activities') {
    return computeClassPerformanceActivityGrade(studentId, records, { activities: category.weight, itemWeighting: gradeData.itemWeighting });
  }
  if (category.source === 'majorExams') {
    return computeMajorExamGrade(studentId, records, { majorExams: category.weight, itemWeighting: gradeData.itemWeighting });
  }
  return computeScoreCategoryGrade(studentId, records, category.weight, gradeData.itemWeighting);
}

export function computeFinalGrade(studentId, gradeData, weights) {
  const { writtenAssessments, performanceActivities, attendanceRecords, majorExams, customAssessments } = gradeData;
  const categories = normalizeGradingCategories(weights?.categories || weights);
  const gradingScale = getGradingScale(weights);
  const gradeWeights = normalizeGradeWeights(weights);
  const categoryResults = categories.map((category) => {
    let subcategoriesWithScores = undefined;
    if (category.subcategories && category.subcategories.length > 0) {
      subcategoriesWithScores = category.subcategories.map((sub) => {
        const subWeighted = computeCategoryGrade(studentId, sub, {
          writtenAssessments,
          performanceActivities,
          attendanceRecords,
          majorExams,
          customAssessments,
          itemWeighting: gradeWeights.itemWeighting,
        });
        return {
          ...sub,
          weightedScore: subWeighted == null ? null : Math.round(subWeighted * 100) / 100,
          percentageScore: subWeighted == null ? null : sub.weight === 0 ? 0 : Math.round((subWeighted / sub.weight) * 10000) / 100,
          rating: subWeighted == null ? null : computeRating(subWeighted, sub.weight),
        };
      });
    }

    const weightedScore = computeCategoryGrade(studentId, category, {
      writtenAssessments,
      performanceActivities,
      attendanceRecords,
      majorExams,
      customAssessments,
      itemWeighting: gradeWeights.itemWeighting,
    });
    return {
      ...category,
      excused: isExcused(studentId, category, { writtenAssessments, performanceActivities, attendanceRecords, majorExams, customAssessments }),
      subcategories: subcategoriesWithScores || category.subcategories,
      weightedScore: weightedScore == null ? null : Math.round(weightedScore * 100) / 100,
      percentageScore: weightedScore == null ? null : category.weight === 0 ? 0 : Math.round((weightedScore / category.weight) * 10000) / 100,
      rating: weightedScore == null ? null : computeRating(weightedScore, category.weight),
    };
  });

  const leaves = leafCategories(categoryResults);
  const written = leaves.find(category => category.source === 'written')?.weightedScore ?? null;
  const activities = leaves.find(category => category.source === 'activities')?.weightedScore ?? null;
  const attendance = leaves.find(category => category.source === 'attendance')?.weightedScore ?? null;
  const majorExam = leaves.find(category => category.source === 'majorExams')?.weightedScore ?? null;
  const classPerf = activities == null && attendance == null ? null : (activities || 0) + (attendance || 0);

  // Completeness audit: a student is ONLY complete (eligible for PASSED / FAILED)
  // when every active weighted category is graded AND every created activity/assessment
  // in those categories has a recorded score (0 counts as graded; blank/null = missing -> INC).
  let totalAssessments = 0;
  const missingItems = [];
  const ungradedCategories = [];
  const normalizedData = {
    writtenAssessments,
    performanceActivities,
    attendanceRecords,
    majorExams,
    customAssessments,
  };

  categoryResults.forEach((category) => {
    if ((Number(category.weight) || 0) <= 0) return;

    if (category.subcategories && category.subcategories.length > 0) {
      category.subcategories.forEach((sub) => {
        if ((Number(sub.weight) || 0) <= 0) return;
        if (sub.source === 'attendance' || sub.type === 'attendance') {
          if (sub.weightedScore == null) ungradedCategories.push(`${category.name} (${sub.name})`);
          return;
        }
        const subRecords = getCategoryRecords(sub, normalizedData);
        if (subRecords.length === 0) {
          ungradedCategories.push(`${category.name} (${sub.name})`);
          return;
        }
        const missingBefore = missingItems.length;
        subRecords.forEach((record, index) => {
          if (isSkipped(record, studentId)) return;
          totalAssessments += 1;
          if (!hasValidScore(record, studentId)) {
            missingItems.push(record.title || record.name || `${sub.name} ${index + 1}`);
          }
        });
        if (sub.weightedScore == null && missingItems.length === missingBefore && !isExcused(studentId, sub, normalizedData)) {
          ungradedCategories.push(`${category.name} (${sub.name})`);
        }
      });
      return;
    }

    if (category.source === 'attendance' || category.type === 'attendance') {
      if (category.weightedScore == null) {
        ungradedCategories.push(category.name);
      }
      return;
    }

    const records = getCategoryRecords(category, normalizedData);
    if (records.length === 0) {
      ungradedCategories.push(category.name);
      return;
    }

    const missingBefore = missingItems.length;
    records.forEach((record, index) => {
      if (isSkipped(record, studentId)) return;
      totalAssessments += 1;
      if (!hasValidScore(record, studentId)) {
        missingItems.push(record.title || record.name || `${category.name} ${index + 1}`);
      }
    });
    if (category.weightedScore == null && missingItems.length === missingBefore && !category.excused) {
      ungradedCategories.push(category.name);
    }
  });

  const missingCount = missingItems.length;
  const gradedAssessments = Math.max(0, totalAssessments - missingCount);
  const hasAny = categoryResults.some(category => category.weightedScore != null);
  const isComplete = hasAny && missingCount === 0 && ungradedCategories.length === 0;

  if (!hasAny) {
    return {
      percentage: null,
      gradePoint: null,
      gradingScale,
      displayValue: null,
      status: 'INC',
      rawStatus: 'N/A',
      isComplete: false,
      missingCount,
      totalAssessments,
      gradedAssessments,
      missingItems,
      ungradedCategories,
      components: {
        categories: categoryResults,
      },
    };
  }

  // Sum every configured category's weighted score (out of 100).
  const weightSum = (list) => list.reduce((sum, category) => sum + (Number(category.weight) || 0), 0);
  const countedWeight = weightSum(categoryResults.filter((category) => !category.excused));
  const totalWeighted = categoryResults.reduce(
    (sum, category) => sum + (category.weightedScore || 0),
    0
  ) * (countedWeight > 0 ? weightSum(categoryResults) / countedWeight : 1);

  // Final Rating = 5 - 4 × ((Written + ClassPerf + Exam) ÷ 100)
  const gradePoint = computeRating(totalWeighted, 100);
  const rawStatus = getGradePointStatus(gradePoint);
  const status = isComplete ? rawStatus : 'INC';

  // Component ratings using same formula
  // Rate against each category's own weight: the aggregate weights can be padded for custom categories.
  const weightOf = (source) => {
    const leaf = leaves.find(category => category.source === source);
    return !leaf || isExcused(studentId, leaf, normalizedData) ? 0 : leaf.weight;
  };
  const writtenRating = written != null ? computeRating(written, weightOf('written')) : null;
  const attendanceRating = attendance != null ? computeRating(attendance, weightOf('attendance')) : null;
  const classPerfRating = classPerf != null ? computeRating(classPerf, weightOf('activities') + weightOf('attendance')) : null;
  const majorExamRating = majorExam != null ? computeRating(majorExam, weightOf('majorExams')) : null;

  const attCategoryResult = leaves.find(category => category.source === 'attendance' || category.type === 'attendance');
  const attendancePercentage = attCategoryResult?.percentageScore ?? computeAttendancePercentage(studentId, attendanceRecords);

  return {
    percentage: Math.round(totalWeighted * 100) / 100,
    gradePoint,
    gradingScale,
    displayValue: gradingScale === 'rating' ? gradePoint : Math.round(totalWeighted * 100) / 100,
    status,
    rawStatus,
    isComplete,
    missingCount,
    totalAssessments,
    gradedAssessments,
    missingItems,
    ungradedCategories,
    components: {
      categories: categoryResults,
      written: written != null ? Math.round(written * 100) / 100 : null,
      writtenRating,
      attendance,
      attendancePercentage,
      attendanceRating,
      activities,
      classPerformance: classPerf != null ? Math.round(classPerf * 100) / 100 : null,
      classPerfRating,
      majorExam: majorExam != null ? Math.round(majorExam * 100) / 100 : null,
      majorExamRating,
    }
  };
}

export const STUDENT_REMARK_OPTIONS = Object.freeze([
  { value: 'active', label: 'Auto (Active)', shortLabel: 'AUTO', tone: 'brand' },
  { value: 'passed', label: 'Passed', shortLabel: 'PASSED', tone: 'brand' },
  { value: 'failed', label: 'Failed', shortLabel: 'FAILED', tone: 'danger' },
  { value: 'incomplete', label: 'Incomplete (INC)', shortLabel: 'INC', tone: 'amber' },
  { value: 'unofficially_dropped', label: 'Unoff. Dropped (UD)', shortLabel: 'UD', tone: 'orange' },
  { value: 'dropped', label: 'Dropped (DRP)', shortLabel: 'DRP', tone: 'muted' },
]);

export function isDroppedRemark(remark) {
  return remark === 'dropped' || remark === 'unofficially_dropped';
}

function buildIncompleteReason(gradeResult, isManual) {
  const missingCount = gradeResult?.missingCount || 0;
  const totalAssessments = gradeResult?.totalAssessments || 0;
  const missingItems = gradeResult?.missingItems || [];
  const ungradedCategories = gradeResult?.ungradedCategories || [];

  const parts = [];
  if (missingCount > 0) {
    const preview = missingItems.slice(0, 3).join(', ');
    const more = missingItems.length > 3 ? ` +${missingItems.length - 3} more` : '';
    parts.push(`Missing ${missingCount} of ${totalAssessments} output${totalAssessments === 1 ? '' : 's'} (${preview}${more})`);
  }
  if (ungradedCategories.length > 0) {
    if (gradeResult?.gradePoint == null && totalAssessments === 0) {
      return isManual ? 'Marked incomplete · No recorded grades yet' : 'No recorded grades yet';
    }
    parts.push(`Pending: ${ungradedCategories.join(', ')}`);
  }

  if (parts.length > 0) {
    return isManual ? `Marked INC · ${parts.join(' · ')}` : parts.join(' · ');
  }
  return isManual ? 'Marked incomplete by instructor' : 'Grading in progress';
}

/**
 * Single source of truth for student status / remark labeling across eSIMS.
 *
 * Priority:
 *  1. dropped -> DRP (Dropped)
 *  2. unofficially_dropped -> UD (Unofficially Dropped)
 *  3. incomplete (manual) -> INC (Incomplete)
 *  4. Missing any activity score or ungraded weighted category -> INC (Incomplete)
 *  5. All activities & categories graded: <= 3.0 -> PASSED, > 3.0 -> FAILED
 */
export function resolveStudentRemark(student, gradeResult) {
  const rawRemark = student?.remark || 'active';

  if (rawRemark === 'dropped') {
    return {
      code: 'DRP',
      key: 'dropped',
      label: 'Dropped',
      fullLabel: 'Dropped',
      shortLabel: 'DRP',
      tone: 'muted',
      reason: 'Officially dropped',
      isManual: true,
      isDropped: true,
      isComplete: false,
    };
  }

  if (rawRemark === 'unofficially_dropped') {
    return {
      code: 'UD',
      key: 'unofficially_dropped',
      label: 'Unoff. Dropped',
      fullLabel: 'Unofficially Dropped',
      shortLabel: 'UD',
      tone: 'orange',
      reason: 'Unofficially dropped',
      isManual: true,
      isDropped: true,
      isComplete: false,
    };
  }

  if (rawRemark === 'incomplete') {
    return {
      code: 'INC',
      key: 'incomplete',
      label: 'Incomplete',
      fullLabel: 'Incomplete',
      shortLabel: 'INC',
      tone: 'amber',
      reason: buildIncompleteReason(gradeResult, true),
      isManual: true,
      isDropped: false,
      isComplete: Boolean(gradeResult?.isComplete),
    };
  }

  if (!gradeResult || !gradeResult.isComplete || gradeResult.gradePoint == null) {
    return {
      code: 'INC',
      key: 'incomplete',
      label: 'Incomplete',
      fullLabel: 'Incomplete',
      shortLabel: 'INC',
      tone: 'amber',
      reason: buildIncompleteReason(gradeResult, false),
      isManual: false,
      isDropped: false,
      isComplete: false,
    };
  }

  if (gradeResult.gradePoint <= 3.0) {
    return {
      code: 'PASSED',
      key: 'passed',
      label: 'Passed',
      fullLabel: 'Passed',
      shortLabel: 'PASSED',
      tone: 'brand',
      reason: `All graded (${gradeResult.gradePoint.toFixed(2)} rating ≤ 3.00)`,
      isManual: false,
      isDropped: false,
      isComplete: true,
    };
  }

  return {
    code: 'FAILED',
    key: 'failed',
    label: 'Failed',
    fullLabel: 'Failed',
    shortLabel: 'FAILED',
    tone: 'danger',
    reason: `All graded (${gradeResult.gradePoint.toFixed(2)} rating > 3.00)`,
    isManual: false,
    isDropped: false,
    isComplete: true,
  };
}

export function getRemarkToneStyle(tone) {
  switch (tone) {
    case 'brand':
      return { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' };
    case 'danger':
      return { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' };
    case 'orange':
      return { backgroundColor: 'var(--orange-tint)', color: 'var(--orange-ink)' };
    case 'amber':
      return { backgroundColor: 'var(--amber-tint)', color: 'var(--amber-ink)' };
    default:
      return { backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' };
  }
}

/**
 * Compute student rankings with standard competition ranking (tied ranks share position, next rank skips).
 * Dropped/UD students and students without grades are excluded from rank.
 * @param {Array<{ student: { id: string, remark?: string }, percentage: number|null }>} gradeList
 * @returns {Map<string, number>} Map of studentId -> rank number
 */
export function computeStudentRanks(gradeList = []) {
  const eligible = gradeList
    .filter(item => {
      const isDropped = ['dropped', 'unofficially_dropped'].includes(item.student?.remark);
      return !isDropped && item.percentage != null;
    })
    .sort((a, b) => b.percentage - a.percentage);

  const rankMap = new Map();
  for (let i = 0; i < eligible.length; i++) {
    if (i > 0 && eligible[i].percentage === eligible[i - 1].percentage) {
      rankMap.set(eligible[i].student.id, rankMap.get(eligible[i - 1].student.id));
    } else {
      rankMap.set(eligible[i].student.id, i + 1);
    }
  }

  return rankMap;
}

