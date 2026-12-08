import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { featuresFromHistory, independent, practiceFeatures, predictPractice } from '../server/practice-model.mjs';

const seed = 482937;
const day = 86400000;

function seededRandom(initial) {
  let state = initial;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Scenarios and performance are simulated. Each learner has a starting
// proficiency, a learning rate and variation between attempts. A helper
// increases the chance of a correct step but counts as assisted practice.
export function syntheticCohorts() {
  const random = seededRandom(seed);
  const rows = [];
  for (let cohort = 0; cohort < 10; cohort++) {
    const entry = Date.UTC(2025, 0, 1) + cohort * 28 * day;
    for (let learner = 0; learner < 75; learner++) {
      const ability = 0.22 + 0.66 * random();
      const growth = 0.01 + 0.065 * random();
      const history = [];
      for (let attempt = 0; attempt < 8; attempt++) {
        const proficiency = Math.min(0.975, ability + attempt * growth + (random() - 0.5) * 0.22);
        let correctSteps = 0;
        let hintedSteps = 0;
        for (let step = 0; step < 4; step++) {
          const hint = random() < (1 - proficiency) * 0.55;
          hintedSteps += Number(hint);
          correctSteps += Number(random() < proficiency + (hint ? (1 - proficiency) * 0.55 : 0));
        }
        const run = { correctSteps, hintedSteps };
        const features = featuresFromHistory(history);
        if (features) rows.push({
          cohort, learner: cohort * 75 + learner, timestamp: entry + attempt * day,
          features, label: independent(run), previousPass: independent(history.at(-1)),
        });
        history.push(run);
      }
    }
  }
  return rows;
}

function train(rows) {
  const model = { intercept: 0, weights: practiceFeatures.map(() => 0) };
  for (let iteration = 0; iteration < 500; iteration++) {
    let interceptGradient = 0;
    const gradient = model.weights.map(() => 0);
    for (const row of rows) {
      const residual = predictPractice(model, row.features) - row.label;
      interceptGradient += residual;
      row.features.forEach((feature, index) => { gradient[index] += residual * feature; });
    }
    model.intercept -= 0.7 * interceptGradient / rows.length;
    model.weights = model.weights.map((weight, i) => weight - 0.7 * (gradient[i] / rows.length + 0.001 * weight));
  }
  return model;
}

function metrics(rows, predict) {
  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  let squaredError = 0;
  const bins = Array.from({ length: 5 }, () => ({ count: 0, probabilitySum: 0, successes: 0 }));
  for (const row of rows) {
    const probability = predict(row);
    const positive = probability >= 0.5;
    truePositive += Number(positive && row.label);
    falsePositive += Number(positive && !row.label);
    falseNegative += Number(!positive && row.label);
    squaredError += (probability - row.label) ** 2;
    const bin = bins[Math.min(4, Math.floor(probability * 5))];
    bin.count++;
    bin.probabilitySum += probability;
    bin.successes += row.label;
  }
  return {
    precision: truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : null,
    recall: truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : null,
    brier: squaredError / rows.length,
    calibration: bins.map((bin, i) => ({
      from: i / 5, to: (i + 1) / 5, count: bin.count,
      predicted: bin.count ? bin.probabilitySum / bin.count : null,
      observed: bin.count ? bin.successes / bin.count : null,
    })),
  };
}

export function trainSyntheticPracticeModel(rows = syntheticCohorts()) {
  const training = rows.filter(row => row.cohort < 8);
  const evaluation = rows.filter(row => row.cohort >= 8);
  const model = train(training);
  // Baseline: training-set pass rate conditional only on the last attempt.
  const priorRates = [0, 1].map(previous => {
    const group = training.filter(row => row.previousPass === previous);
    return (group.reduce((sum, row) => sum + row.label, 0) + 1) / (group.length + 2);
  });
  return {
    version: 'fff-synthetic-v1', source: 'Synthetic FFF practice sequences', seed,
    featureNames: practiceFeatures, ...model, threshold: 0.5,
    trainingLearners: new Set(training.map(row => row.learner)).size,
    testLearners: new Set(evaluation.map(row => row.learner)).size,
    trainingExamples: training.length, testExamples: evaluation.length,
    testPasses: evaluation.reduce((sum, row) => sum + row.label, 0),
    baseline: metrics(evaluation, row => priorRates[row.previousPass]),
    evaluation: metrics(evaluation, row => predictPractice(model, row.features)),
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const output = fileURLToPath(new URL('../server/practice-model.json', import.meta.url));
  const artifact = trainSyntheticPracticeModel();
  writeFileSync(output, JSON.stringify(artifact, null, 2) + '\n');
  console.log('Wrote reproducible synthetic benchmark to', output);
  console.log(JSON.stringify({ examples: artifact.testExamples, modelBrier: artifact.evaluation.brier, baselineBrier: artifact.baseline.brier }));
}
