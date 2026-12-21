import test from "node:test"
import assert from "node:assert/strict"

// localStorage mock for Node
const memory = {}
globalThis.localStorage = {
  getItem: (k) => (k in memory ? memory[k] : null),
  setItem: (k, v) => { memory[k] = String(v) },
  removeItem: (k) => { delete memory[k] },
}
function reset() { for (const k of Object.keys(memory)) delete memory[k] }

const {
  computeOutcomeMetrics,
  recordAssessment,
  computeUnitImprovement,
  scheduleRetentionCheck,
  getRetentionStatus,
  recordRetentionResult,
  computeOutcomeAnalytics,
  assignExperiment,
  summarizeExperiment,
  recordLessonAbandonment,
  getAbandonmentStats,
} = await import("../src/services/learningOutcomes.js")

test("computeOutcomeMetrics null profile returns nulls", () => {
  const r = computeOutcomeMetrics({})
  assert.equal(r.vocabularyRetention, null)
  assert.equal(r.listeningComprehension, null)
  assert.equal(r.readingComprehension, null)
  assert.equal(r.writingAccuracy, null)
  assert.equal(r.speakingPerformance, null)
  assert.equal(r.scenarioCommunication, null)
  assert.equal(r.delayedRecall, null)
})

test("computeOutcomeMetrics with profile data", () => {
  const profile = {
    skills: {
      listening: { attempts: 3, score: 80 },
      reading: { attempts: 5, score: 85 },
      writing: { attempts: 2, score: 70 },
      speaking: { attempts: 1, score: 60 },
    },
    concepts: {
      "concept-food": { attempts: 4, isMastered: true, masteryScore: 92 },
      "concept-travel": { attempts: 3, isMastered: false, masteryScore: 65 },
    },
    topics: {
      food: { id: "food", attempts: 3, accuracy: 80 },
    },
    totalAttempts: 10,
  }
  const r = computeOutcomeMetrics(profile)
  assert.equal(r.listeningComprehension, 80)
  assert.equal(r.readingComprehension, 85)
  assert.equal(r.writingAccuracy, 70)
  assert.equal(r.vocabularyRetention, 79) // (92+65)/2 = 78.5 rounds to 79
  assert.equal(r.delayedRecall, 50) // 1 of 2 retained (>=80)
  assert.equal(r.scenarioCommunication, 80)
  assert.equal(r.speakingAssessmentLimited, true)
})

test("baseline + end assessment and improvement", () => {
  reset()
  recordAssessment({
    languageId: "hi", unitId: "unit-food", phase: "baseline",
    objectiveResults: [{ objectiveId: "g", correct: true }, { objectiveId: "t", correct: false }],
  })
  recordAssessment({
    languageId: "hi", unitId: "unit-food", phase: "end",
    objectiveResults: [{ objectiveId: "g", correct: true }, { objectiveId: "t", correct: true }],
  })
  const r = computeUnitImprovement({ languageId: "hi", unitId: "unit-food" })
  assert.equal(r.ok, true)
  assert.equal(r.baselineScore, 50)
  assert.equal(r.endScore, 100)
  assert.equal(r.scoreDelta, 50)
  assert.equal(r.perObjective["t"].delta, 1)
})

test("improvement requires both assessments", () => {
  reset()
  recordAssessment({ languageId: "hi", unitId: "unit-x", phase: "baseline", objectiveResults: [{ objectiveId: "a", correct: true }] })
  const r = computeUnitImprovement({ languageId: "hi", unitId: "unit-x" })
  assert.equal(r.ok, false)
  assert.equal(r.error, "incomplete-assessment")
})

test("scheduleRetentionCheck returns pending check", () => {
  reset()
  const c = scheduleRetentionCheck({ languageId: "hi", conceptId: "food-greetings", intervalDays: 7 })
  assert.equal(c.intervalDays, 7)
  assert.equal(c.conceptId, "food-greetings")
  assert.ok(c.dueAt)
})

test("getRetentionStatus states", () => {
  const now = new Date()
  assert.equal(getRetentionStatus({ dueAt: new Date(now.getTime() + 86400000).toISOString(), intervalDays: 7, result: null }, now), "pending")
  assert.equal(getRetentionStatus({ dueAt: now.toISOString(), intervalDays: 7, result: null }, now), "due")
  assert.equal(getRetentionStatus({ dueAt: new Date(now.getTime() - 10 * 86400000).toISOString(), intervalDays: 7, result: null }, now), "missed")
  assert.equal(getRetentionStatus({ dueAt: now.toISOString(), intervalDays: 7, result: true }, now), "completed")
})

test("recordRetentionResult completes a scheduled check", () => {
  reset()
  scheduleRetentionCheck({ languageId: "hi", conceptId: "food-greetings", intervalDays: 7 })
  const r = recordRetentionResult({ languageId: "hi", conceptId: "food-greetings", intervalDays: 7, correct: true })
  assert.equal(r.ok, true)
  assert.equal(r.status, "completed")
  assert.equal(r.result, true)
})

test("recordRetentionResult rejects unknown check", () => {
  reset()
  const r = recordRetentionResult({ languageId: "hi", conceptId: "nope", intervalDays: 7, correct: true })
  assert.equal(r.ok, false)
})

test("computeOutcomeAnalytics flags insufficient evidence", () => {
  reset()
  const analytics = computeOutcomeAnalytics({
    languageId: "hi",
    profile: { skills: {}, concepts: {}, topics: {} },
    baselineSnapshot: null,
  })
  assert.ok(analytics.limitations.some((l) => l.includes("speaking")))
  assert.ok(analytics.limitations.some((l) => l.includes("baseline")))
  assert.equal(analytics.retentionRate, null)
})

test("experiments: deterministic assignment and privacy summary", () => {
  reset()
  const a = assignExperiment({ learnerId: "learner-1", experimentId: "exp-1", variants: ["A", "B"] })
  assert.equal(a.ok, true)
  assert.ok(a.variant === "A" || a.variant === "B")
  const s = summarizeExperiment("exp-1")
  assert.equal(s.ok, true)
  assert.ok(s.note.toLowerCase().includes("causal"))
})

test("abandonment tracking logs quit signals and summarizes by topic", () => {
  reset()
  const res = recordLessonAbandonment({
    languageId: "ta",
    lessonId: "ta-adaptive-greetings-1",
    topicId: "greetings",
    completedSteps: 3,
    totalSteps: 15,
    durationMs: 42000,
  })
  assert.equal(res.ok, true)
  const stats = getAbandonmentStats("ta")
  assert.equal(stats.totalQuits, 1)
  assert.equal(stats.avgProgressAtQuit, 20)
  assert.equal(stats.byTopic.greetings, 1)
})
