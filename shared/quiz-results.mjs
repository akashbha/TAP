// A learner contributes once per assessment, even after several retakes.
export function assessmentResults(attempts) {
  const byLearner = new Map();
  for (const attempt of attempts) {
    if (!byLearner.has(attempt.userId)) byLearner.set(attempt.userId, new Map());
    const results = byLearner.get(attempt.userId);
    const previous = results.get(attempt.assessmentId);
    if (!previous) {
      results.set(attempt.assessmentId, { first: attempt, latest: attempt });
      continue;
    }
    if (attempt.submittedAt < previous.first.submittedAt) previous.first = attempt;
    if (attempt.submittedAt >= previous.latest.submittedAt) previous.latest = attempt;
  }
  return byLearner;
}

export function unresolvedAssessments(results) {
  return Array.from(results?.values() ?? [], result => result.latest)
    .filter(attempt => attempt.score < attempt.passScore)
    .sort((a, b) => b.submittedAt - a.submittedAt);
}

export function learnerPassRates(byLearner) {
  let first = 0;
  let latest = 0;
  for (const results of byLearner.values()) {
    const passedAll = position => Array.from(results.values()).every(result => {
      const attempt = result[position];
      return attempt.score >= attempt.passScore;
    });
    if (passedAll('first')) first++;
    if (passedAll('latest')) latest++;
  }
  return { first, latest, learners: byLearner.size };
}
