// Each scored part of a grading system reads one set of records (its "source"). The teacher never
// picks this: it is worked out here so scores already entered keep counting after a category is split.

const KEYWORDS = {
  written: /quiz|written|seatwork/i,
  activities: /activit|performance|lab|project/i,
  majorExams: /exam|midterm|major|prelim/i,
};
const BUILT_IN = Object.keys(KEYWORDS);

const leavesOf = (categories) => (categories || []).flatMap((category) => (
  category.subcategories?.length ? category.subcategories : [category]
));

export function assignSources(draft, original = []) {
  const categories = (draft || []).map((category) => ({
    ...category,
    weight: Number(category.weight) || 0,
    subcategories: category.subcategories?.length
      ? category.subcategories.map((sub) => ({ ...sub, weight: Number(sub.weight) || 0 }))
      : undefined,
  }));
  const before = new Map(leavesOf(original).map((leaf) => [leaf.id, leaf]));
  const leaves = leavesOf(categories);
  const taken = new Set();

  // Parts that already existed keep reading the same records.
  leaves.forEach((leaf) => {
    const source = before.get(leaf.id)?.source;
    leaf.source = null;
    if (leaf.type === 'attendance') leaf.source = 'attendance';
    else if (source && source !== 'attendance' && !taken.has(source)) {
      leaf.source = source;
      if (BUILT_IN.includes(source)) taken.add(source);
    }
  });

  // A category that was just split hands its records to one of its parts.
  categories.forEach((category) => {
    const was = before.get(category.id);
    if (!category.subcategories || !was || was.type === 'attendance') return;
    const free = category.subcategories.filter((sub) => sub.type !== 'attendance' && !sub.source);
    if (BUILT_IN.includes(was.source) && !taken.has(was.source)) {
      const heir = free.find((sub) => KEYWORDS[was.source].test(sub.name)) || free[0];
      if (heir) {
        heir.source = was.source;
        taken.add(was.source);
      }
    } else if (was.source === 'custom' && free[0] && !category.subcategories.some((sub) => sub.id === category.id)) {
      // Its records are filed under the category id, so that part takes the id.
      free[0].id = category.id;
      free[0].source = 'custom';
    }
  });

  // New parts: a name such as "Quiz" connects to the quizzes already entered.
  leaves.forEach((leaf) => {
    if (leaf.source) return;
    const match = BUILT_IN.find((source) => !taken.has(source) && KEYWORDS[source].test(leaf.name || ''));
    leaf.source = match || 'custom';
    if (match) taken.add(match);
  });

  // A split category no longer reads records itself.
  categories.forEach((category) => {
    if (category.subcategories) {
      category.type = 'score';
      category.source = 'custom';
    }
  });
  return categories;
}
