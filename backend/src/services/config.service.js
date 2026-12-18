import prisma from '../lib/prisma.js';

export const DEFAULT_CONFIGS = {
  mastery_thresholds: {
    minAttempts: 5,
    weakMax: 40,
    needsImprovementMax: 60,
    improvingMax: 75,
    strongMin: 75,
  },
  recommendation_thresholds: {
    foundationalMax: 40,
    conceptualMax: 60,
    applicationMax: 75,
    advancedMax: 90,
  },
  gamification_settings: {
    xpCorrectMcq: 10,
    xpCorrectTf: 8,
    xpShortAnswerReview: 12,
    xpExamCompletionBonus: 25,
    xpDailyChallengeBonus: 30,
    xpStreakDailyBonus: 15,
    xpPerLevel: 250,
  },
};

export async function getConfig(key) {
  const row = await prisma.platformConfig.findUnique({ where: { key } });
  if (!row) return DEFAULT_CONFIGS[key] || null;
  return { ...(DEFAULT_CONFIGS[key] || {}), ...(row.value || {}) };
}

export async function getAllConfigs() {
  const rows = await prisma.platformConfig.findMany();
  const result = { ...DEFAULT_CONFIGS };
  for (const row of rows) {
    result[row.key] = { ...(DEFAULT_CONFIGS[row.key] || {}), ...(row.value || {}) };
  }
  return result;
}

export async function updateConfig(key, value, description) {
  const merged = { ...(DEFAULT_CONFIGS[key] || {}), ...value };
  return prisma.platformConfig.upsert({
    where: { key },
    create: { key, value: merged, description: description || key },
    update: { value: merged, ...(description ? { description } : {}) },
  });
}
