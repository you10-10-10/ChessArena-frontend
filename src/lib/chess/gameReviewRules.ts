export type ReviewClassification =
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export const GAME_REVIEW_RULES = {
  excellentMaxLossCp: 20,
  goodMaxLossCp: 50,
  inaccuracyMaxLossCp: 100,
  mistakeMaxLossCp: 300,
  criticalMomentThresholdCp: 175,
  winChanceSlope: 0.00368208,
  moveAccuracyScale: 103.1668,
  moveAccuracyDecay: 0.04354,
  moveAccuracyOffset: 3.1669,
  moveAccuracyUncertaintyBonus: 1,
} as const;

export function classifyReviewMove(
  lossCp: number,
  isEngineBest = false,
): ReviewClassification {
  if (!Number.isFinite(lossCp)) {
    throw new TypeError('Move loss must be a finite centipawn value.');
  }
  if (isEngineBest) return 'best';

  const loss = Math.max(0, lossCp);
  if (loss <= GAME_REVIEW_RULES.excellentMaxLossCp) return 'excellent';
  if (loss <= GAME_REVIEW_RULES.goodMaxLossCp) return 'good';
  if (loss <= GAME_REVIEW_RULES.inaccuracyMaxLossCp) return 'inaccuracy';
  if (loss <= GAME_REVIEW_RULES.mistakeMaxLossCp) return 'mistake';
  return 'blunder';
}

export function winChancePercentFromCp(centipawns: number): number {
  if (!Number.isFinite(centipawns)) {
    throw new TypeError('Evaluation must be a finite centipawn value.');
  }

  const logistic = 2 / (1 + Math.exp(-GAME_REVIEW_RULES.winChanceSlope * centipawns)) - 1;
  return Math.max(0, Math.min(100, 50 + 50 * logistic));
}

export function calculateMoveAccuracy(
  evalBeforeWhiteCp: number,
  evalAfterWhiteCp: number,
  color: 'w' | 'b',
): number {
  const whiteChanceBefore = winChancePercentFromCp(evalBeforeWhiteCp);
  const whiteChanceAfter = winChancePercentFromCp(evalAfterWhiteCp);
  const chanceBefore = color === 'w' ? whiteChanceBefore : 100 - whiteChanceBefore;
  const chanceAfter = color === 'w' ? whiteChanceAfter : 100 - whiteChanceAfter;
  const lostChance = Math.max(0, chanceBefore - chanceAfter);

  if (lostChance === 0) return 100;

  const rawAccuracy = GAME_REVIEW_RULES.moveAccuracyScale
    * Math.exp(-GAME_REVIEW_RULES.moveAccuracyDecay * lostChance)
    - GAME_REVIEW_RULES.moveAccuracyOffset
    + GAME_REVIEW_RULES.moveAccuracyUncertaintyBonus;
  return Math.round(Math.max(0, Math.min(100, rawAccuracy)));
}

export function averageAccuracy(moveAccuracies: readonly number[]): number | null {
  if (moveAccuracies.length === 0) return null;
  if (moveAccuracies.some((accuracy) =>
    !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100,
  )) {
    throw new TypeError('Move accuracy values must be finite percentages from 0 to 100.');
  }

  const average = moveAccuracies.reduce((sum, accuracy) => sum + accuracy, 0)
    / moveAccuracies.length;
  return Math.round(average);
}

export function calculateOverallAccuracy(
  whiteAccuracy: number | null,
  blackAccuracy: number | null,
): number {
  const sideAccuracies = [whiteAccuracy, blackAccuracy]
    .filter((accuracy): accuracy is number => accuracy !== null);
  if (sideAccuracies.length === 0) return 0;
  return Math.round(
    sideAccuracies.reduce((sum, accuracy) => sum + accuracy, 0) / sideAccuracies.length,
  );
}

export function isCriticalReviewMoment(
  evalBeforeCp: number,
  evalAfterCp: number,
): boolean {
  return Math.abs(evalAfterCp - evalBeforeCp)
    >= GAME_REVIEW_RULES.criticalMomentThresholdCp;
}
