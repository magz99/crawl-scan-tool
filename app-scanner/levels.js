// Maps the scanner's -level flag to the axe-core tags to run.
//
// A level runs the WCAG success criteria up to and including it (aa runs A
// and AA), across every WCAG version axe-core knows (2.0, 2.1, 2.2, ...),
// plus axe's best-practice rules, which aren't WCAG requirements but are
// common, real problems. Tags come from the installed axe-core, so WCAG
// versions a newer axe-core adds are picked up without a change here.

const LEVELS = ['a', 'aa', 'aaa'];
const BEST_PRACTICE = 'best-practice';

const tagsForLevel = (level, availableTags) => {
  const depth = LEVELS.indexOf(level) + 1;
  if (depth === 0) {
    throw new Error(`Unknown level "${level}": use one of ${LEVELS.join(', ')}`);
  }
  // wcag2a, wcag21aa, wcag2aaa ...: the version digits, then 1 to 3 a's.
  const wcagTag = new RegExp(`^wcag\\d+a{1,${depth}}$`);
  const tags = availableTags.filter((tag) => wcagTag.test(tag));
  if (availableTags.includes(BEST_PRACTICE)) tags.push(BEST_PRACTICE);
  return tags;
};

module.exports = { LEVELS, tagsForLevel };
