// Learning Outcomes & Measurement for BharatLingo.
//
// Measures genuine learning ability (not activity counts) using the existing
// learner model (concept mastery, skill proficiencies, SM-2 retention).
//
// All functions are pure where possible and read/write localStorage only through
// explicit helpers, so they are testable in Node.

const OUTCOMES_KEY = 'bharatlingo_outcomes'
const ASSESSMENTS_KEY = 'bharatlingo_assessments'
const RETENTION_KEY = 'bharatlingo_retention'
const EXPERIMENTS_KEY = 'bharatlingo_experiments'
const ABANDONMENT_KEY = 'bharatlingo_lesson_abandonment'

function readStore(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore quota errors
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Compute measurable outcome metrics from a learner profile.
 * Distinguishes demonstrated ability from activity counts.
 *
 * @param {Object} profile - learner profile from learnerModel.getLearnerProfile
 * @returns {Object} metrics
 */
export function computeOutcomeMetrics(profile) {
  const skills = profile?.skills || {}
  const concepts = profile?.concepts || {}
  const topics = profile?.topics || {}

  const skillScore = (name) => {
    const s = skills[name]
    if (!s || !s.attempts) return null
    return Math.max(0, Math.min(100, s.score))
  }

  // Vocabulary retention: average mastery of concepts that have been attempted
  const attemptedConcepts = Object.values(concepts).filter((c) => (c.attempts || 0) > 0)
  const vocabularyRetention = attemptedConcepts.length
    ? Math.round(attemptedConcepts.reduce((sum, c) => sum + (c.masteryScore || 0), 0) / attemptedConcepts.length)
    : null

  // Delayed recall: concepts both mastered and retained (masteryScore >= 80)
  const retainedConcepts = attemptedConcepts.filter((c) => c.isMastered && (c.masteryScore || 0) >= 80)
  const delayedRecall = attemptedConcepts.length
    ? Math.round((retainedConcepts.length / attemptedConcepts.length) * 100)
    : null

  // Scenario communication: average accuracy across everyday/cultural topics
  const scenarioTopicIds = ['food', 'travel', 'market', 'culture', 'everyday', 'family']
  const scenarioTopics = Object.values(topics).filter((t) => scenarioTopicIds.includes(t.id) && (t.attempts || 0) > 0)
  const scenarioCommunication = scenarioTopics.length
    ? Math.round(scenarioTopics.reduce((sum, t) => sum + (t.accuracy || 0), 0) / scenarioTopics.length)
    : null

  return {
    vocabularyRetention,
    listeningComprehension: skillScore('listening'),
    readingComprehension: skillScore('reading'),
    writingAccuracy: skillScore('writing') ?? skillScore('grammar'),
    // Speaking is transcription-based only; never claim true pronunciation proficiency.
    speakingPerformance: skillScore('speaking'),
    speakingAssessmentLimited: true,
    scenarioCommunication,
    delayedRecall,
    totalAttempts: profile?.totalAttempts || 0,
  }
}

/**
 * Record a baseline or end-of-unit assessment.
 * Stores per-objective results so improvement can be measured honestly.
 *
 * @param {Object} params
 * @param {string} params.languageId
 * @param {string} params.unitId
 * @param {'baseline'|'end'} params.phase
 * @param {Array<{objectiveId: string, correct: boolean}>} params.objectiveResults
 * @param {Array<string>} [params.questionIds] - question ids used (for integrity)
 * @returns {Object} stored assessment
 */
export function recordAssessment({ languageId, unitId, phase, objectiveResults, questionIds = [] }) {
  if (!languageId || !unitId || !phase || !Array.isArray(objectiveResults)) {
    return { ok: false, error: 'invalid-assessment' }
  }
  const store = readStore(ASSESSMENTS_KEY)
  const langStore = store[languageId] || {}
  const unitStore = langStore[unitId] || { baseline: null, end: null, history: [] }

  const perObjective = {}
  for (const r of objectiveResults) {
    perObjective[r.objectiveId] = Boolean(r.correct)
  }
  const correctCount = objectiveResults.filter((r) => r.correct).length
  const score = objectiveResults.length ? Math.round((correctCount / objectiveResults.length) * 100) : 0

  const entry = {
    phase,
    score,
    perObjective,
    questionIds,
    recordedAt: new Date().toISOString(),
  }

  if (phase === 'baseline') unitStore.baseline = entry
  else if (phase === 'end') unitStore.end = entry
  unitStore.history = [...(unitStore.history || []), entry]

  langStore[unitId] = unitStore
  store[languageId] = langStore
  writeStore(ASSESSMENTS_KEY, store)
  return { ok: true, entry }
}

/**
 * Compute improvement between baseline and end assessment for a unit.
 * Returns null when either assessment is missing (no fabricated improvement).
 */
export function computeUnitImprovement({ languageId, unitId }) {
  const store = readStore(ASSESSMENTS_KEY)
  const unit = store[languageId]?.[unitId]
  if (!unit?.baseline || !unit?.end) {
    return { ok: false, error: 'incomplete-assessment', baseline: unit?.baseline || null, end: unit?.end || null }
  }
  const objectiveIds = new Set([
    ...Object.keys(unit.baseline.perObjective || {}),
    ...Object.keys(unit.end.perObjective || {}),
  ])
  const perObjective = {}
  let improved = 0
  let total = 0
  for (const id of objectiveIds) {
    const b = unit.baseline.perObjective[id]
    const e = unit.end.perObjective[id]
    if (b === undefined || e === undefined) continue
    total += 1
    const delta = (e ? 1 : 0) - (b ? 1 : 0)
    perObjective[id] = { baseline: b, end: e, delta }
    if (delta > 0) improved += 1
  }
  return {
    ok: true,
    baselineScore: unit.baseline.score,
    endScore: unit.end.score,
    scoreDelta: unit.end.score - unit.baseline.score,
    perObjective,
    improvedObjectives: improved,
    totalObjectives: total,
  }
}

/**
 * Schedule a delayed retention check for a concept.
 */
export function scheduleRetentionCheck({ languageId, conceptId, completedAt = new Date().toISOString(), intervalDays = 7 }) {
  const store = readStore(RETENTION_KEY)
  const langStore = store[languageId] || {}
  const id = `${conceptId}:${intervalDays}`
  const dueAt = new Date(new Date(completedAt).getTime() + intervalDays * DAY_MS).toISOString()
  langStore[id] = {
    id,
    conceptId,
    intervalDays,
    completedAt,
    dueAt,
    status: 'pending',
    result: null,
  }
  store[languageId] = langStore
  writeStore(RETENTION_KEY, store)
  return langStore[id]
}

/**
 * Get retention status for a check relative to now.
 * Handles pending, due, overdue, completed, missed.
 */
export function getRetentionStatus(check, now = new Date()) {
  if (!check) return 'missing'
  if (check.result !== null && check.result !== undefined) return 'completed'
  const due = new Date(check.dueAt).getTime()
  const nowMs = now.getTime()
  if (nowMs < due) return 'pending'
  // Overdue beyond 2x interval is considered missed (no fabricated result)
  const graceMs = check.intervalDays * DAY_MS
  if (nowMs > due + graceMs) return 'missed'
  return 'due'
}

/**
 * Record an actual retention response.
 */
export function recordRetentionResult({ languageId, conceptId, intervalDays = 7, correct, now = new Date() }) {
  const store = readStore(RETENTION_KEY)
  const langStore = store[languageId] || {}
  const id = `${conceptId}:${intervalDays}`
  const check = langStore[id]
  if (!check) return { ok: false, error: 'no-scheduled-check' }
  const status = getRetentionStatus(check, now)
  if (status === 'completed') return { ok: false, error: 'already-completed' }
  check.result = Boolean(correct)
  check.respondedAt = now.toISOString()
  check.status = 'completed'
  langStore[id] = check
  store[languageId] = langStore
  writeStore(RETENTION_KEY, store)
  return { ok: true, status: 'completed', previousStatus: status, result: check.result }
}

/**
 * Compute learner-friendly outcome analytics.
 * Clearly flags insufficient evidence instead of fabricating.
 */
export function computeOutcomeAnalytics({ languageId, profile, baselineSnapshot = null, now = new Date() }) {
  const metrics = computeOutcomeMetrics(profile)
  const retentionStore = readStore(RETENTION_KEY)[languageId] || {}
  const retentionChecks = Object.values(retentionStore)
  const completedChecks = retentionChecks.filter((c) => c.result !== null && c.result !== undefined)
  const retentionRate = completedChecks.length
    ? Math.round((completedChecks.filter((c) => c.result).length / completedChecks.length) * 100)
    : null

  const weakConcepts = Object.values(profile?.concepts || {})
    .filter((c) => (c.attempts || 0) > 0 && !c.isMastered)
    .sort((a, b) => (b.consecutiveMistakes || 0) - (a.consecutiveMistakes || 0))
    .slice(0, 5)
    .map((c) => c.id)

  const improvingConcepts = Object.values(profile?.concepts || {})
    .filter((c) => (c.attempts || 0) > 0 && (c.masteryScore || 0) >= 60 && !c.isMastered)
    .slice(0, 5)
    .map((c) => c.id)

  const initialMastery = baselineSnapshot?.vocabularyRetention ?? null
  const currentMastery = metrics.vocabularyRetention
  const masteryDelta = initialMastery !== null && currentMastery !== null ? currentMastery - initialMastery : null

  const limitations = []
  if (metrics.speakingPerformance === null) limitations.push('No speaking evidence yet')
  if (metrics.writingAccuracy === null) limitations.push('No writing evidence yet')
  if (retentionRate === null) limitations.push('No completed retention checks yet')
  if (initialMastery === null) limitations.push('No baseline snapshot recorded')

  return {
    metrics,
    retentionRate,
    completedRetentionChecks: completedChecks.length,
    weakConcepts,
    improvingConcepts,
    initialMastery,
    currentMastery,
    masteryDelta,
    limitations,
    generatedAt: now.toISOString(),
  }
}

/**
 * Deterministic experiment assignment (privacy-conscious: uses a hash of learnerId).
 * Does not expose personal information.
 */
export function assignExperiment({ learnerId, experimentId, variants }) {
  if (!learnerId || !experimentId || !Array.isArray(variants) || variants.length === 0) {
    return { ok: false, error: 'invalid-experiment' }
  }
  let hash = 0
  const input = `${experimentId}:${learnerId}`
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0
  }
  const variant = variants[hash % variants.length]
  const store = readStore(EXPERIMENTS_KEY)
  const exp = store[experimentId] || { assignments: {}, outcomes: [] }
  if (!exp.assignments[learnerId]) {
    exp.assignments[learnerId] = { variant, assignedAt: new Date().toISOString() }
    store[experimentId] = exp
    writeStore(EXPERIMENTS_KEY, store)
  }
  return { ok: true, variant: exp.assignments[learnerId].variant }
}

/**
 * Record an experiment outcome (no personal info).
 */
export function recordExperimentOutcome({ experimentId, learnerId, variant, outcome }) {
  const store = readStore(EXPERIMENTS_KEY)
  const exp = store[experimentId]
  if (!exp) return { ok: false, error: 'unknown-experiment' }
  exp.outcomes.push({ learnerId, variant, outcome, recordedAt: new Date().toISOString() })
  store[experimentId] = exp
  writeStore(EXPERIMENTS_KEY, store)
  return { ok: true }
}

/**
 * Aggregate experiment outcomes without exposing personal data.
 * Does not claim causal improvement.
 */
export function summarizeExperiment(experimentId) {
  const exp = readStore(EXPERIMENTS_KEY)[experimentId]
  if (!exp) return { ok: false, error: 'unknown-experiment' }
  const byVariant = {}
  for (const o of exp.outcomes) {
    if (!byVariant[o.variant]) byVariant[o.variant] = { count: 0, sum: 0 }
    byVariant[o.variant].count += 1
    byVariant[o.variant].sum += Number(o.outcome) || 0
  }
  const summary = {}
  for (const [variant, data] of Object.entries(byVariant)) {
    summary[variant] = { count: data.count, mean: data.count ? data.sum / data.count : 0 }
  }
  return {
    ok: true,
    assignments: Object.keys(exp.assignments).length,
    outcomes: exp.outcomes.length,
    byVariant: summary,
    note: 'Observational only; no causal claim without control group and sufficient data.',
  }
}

/**
 * Record when a learner exits a lesson before completing it (quit-rate learning signal).
 * Used to identify curriculum friction points and high drop-off exercises.
 */
export function recordLessonAbandonment({
  languageId,
  lessonId,
  topicId,
  completedSteps = 0,
  totalSteps = 0,
  durationMs = 0,
  exitedDuringIntro = false,
}) {
  if (!languageId || !lessonId) return { ok: false, error: 'invalid-abandonment' }
  const store = readStore(ABANDONMENT_KEY)
  if (!Array.isArray(store[languageId])) store[languageId] = []
  const entry = {
    lessonId,
    topicId: topicId || 'unknown',
    completedSteps: Math.max(0, Number(completedSteps) || 0),
    totalSteps: Math.max(0, Number(totalSteps) || 0),
    durationMs: Math.max(0, Number(durationMs) || 0),
    exitedDuringIntro: Boolean(exitedDuringIntro),
    recordedAt: new Date().toISOString(),
  }
  store[languageId].push(entry)
  // Cap history at last 100 events per language
  if (store[languageId].length > 100) {
    store[languageId] = store[languageId].slice(-100)
  }
  writeStore(ABANDONMENT_KEY, store)
  return { ok: true, entry }
}

/**
 * Summarize lesson quit / drop-off signals for a language.
 */
export function getAbandonmentStats(languageId) {
  const store = readStore(ABANDONMENT_KEY)
  const events = Array.isArray(store[languageId]) ? store[languageId] : []
  const byTopic = {}
  for (const ev of events) {
    byTopic[ev.topicId] = (byTopic[ev.topicId] || 0) + 1
  }
  const avgProgressAtQuit = events.length
    ? Math.round(
        events.reduce((sum, ev) => sum + (ev.totalSteps > 0 ? (ev.completedSteps / ev.totalSteps) * 100 : 0), 0) /
          events.length
      )
    : 0
  return {
    totalQuits: events.length,
    avgProgressAtQuit,
    byTopic,
    recent: events.slice(-10),
  }
}
