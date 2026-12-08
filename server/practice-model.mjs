// A run contains the first submitted choice and hint use for each scored step.
export const practiceFeatures = [
  'Accuracy on the latest run',
  'Share of steps with hints on the latest run',
  'Accuracy across the previous three runs',
  'Independent passes across the previous three runs',
  'Completed runs, capped at six',
];

export function independent(run) {
  return Number(run.correctSteps === 4 && run.hintedSteps === 0);
}

export function featuresFromHistory(history) {
  if (history.length < 2) return null;
  const recent = history.slice(-3);
  const latest = recent.at(-1);
  return [
    latest.correctSteps / 4,
    latest.hintedSteps / 4,
    recent.reduce((sum, run) => sum + run.correctSteps / 4, 0) / recent.length,
    recent.reduce((sum, run) => sum + independent(run), 0) / recent.length,
    Math.min(history.length, 6) / 6,
  ];
}

export function predictPractice(model, features) {
  const logOdds = features.reduce((sum, feature, i) => sum + feature * model.weights[i], model.intercept);
  return 1 / (1 + Math.exp(-logOdds));
}
