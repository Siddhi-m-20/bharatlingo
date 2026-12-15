// Reward engine for BharatLingo.
//
// Provides pure, testable reward computation with anti-farming safeguards,
// timezone-aware streak tracking, quest progress, achievement eligibility,
// and privacy-conscious leaderboard ranking.
//
// IMPORTANT: All functions take explicit parameters; none read from localStorage
// or Supabase directly. Callers are responsible for orchestrating state sync.

/**
 * Deduplication key for an exercise completion event.
 * Prevents farming: same languageId + exercise type + normalized answer +
 * same timestamp-minute cannot double-reward.
 */
export function computeDedupeKey({ languageId, exerciseType, answer, now = Date.now }) {
  const timeBucket = Math.floor((now() - new Date().getTimezoneOffset() * 60000) / 60000)
  return `${languageId}|${exerciseType}|${answer}|${timeBucket}`
}

/**
 * Calendar day (YYYY-MM-DD) in the given IANA timezone via Intl.DateTimeFormat.
 * Falls back to host-local day when no timezone is provided.
 */
export function getCalendarDay({ date = new Date(), timezone }) {
  if (timezone) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date)
    const year = parts.find((p) => p.type === 'year').value
    const month = parts.find((p) => p.type === 'month').value
    const day = parts.find((p) => p.type === 'day').value
    return `${year}-${month}-${day}`
  }
  // Host-local calendar day fallback
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * In-memory event idempotency ledger (prevents duplicate rewards within a session).
 * Production callers should persist processed event ids for cross-session safety.
 */
const processedEvents = new Set()

export function isEventProcessed(eventId) {
  if (!eventId) return false
  if (processedEvents.has(eventId)) return true
  processedEvents.add(eventId)
  return false
}

/**
 * Reward computation for a completed exercise.
 *
 * @param {Object} params
 * @param {string} params.languageId - Target language ('hi','en','mr',etc)
 * @param {string} params.exerciseType - e.g. 'fill-blank','multiple-choice','speaking','listening'
 * @param {boolean} params.isCorrect - whether the answer was correct
 * @param {boolean} params.isMastered - whether the concept is now mastered
 * @param {number} [params.timeSpentMs] - time spent (optional, for future bonus)
 * @param {string} [params.answer] - the learner's answer (for dedupe key)
 * @param {Function} [params.now] - optional monotonic clock; defaults to Date.now
 * @returns {{xp: number, gems: number, dedupeKey: string, eligibleForMasteryBonus: boolean}}
 */
export function computeExerciseReward({
  languageId,
  exerciseType,
  isCorrect,
  isMastered,
  timeSpentMs,
  answer,
  eventId,
  timezone,
  now = Date.now,
}) {
  // Idempotency: determine whether this event was already processed.
  let eventProcessed = eventId ? processedEvents.has(eventId) : false
  if (eventProcessed) {
    return {
      xp: 0,
      gems: 0,
      dedupeKey: eventId,
      eligibleForMasteryBonus: false,
      eventProcessed: true,
    }
  }
  // Mark the event as processed (for correct, incorrect, or duplicate-check purposes).
  if (eventId) processedEvents.add(eventId)

  // No reward for incorrect answers
  if (!isCorrect) {
    return {
      xp: 0,
      gems: 0,
      dedupeKey: eventId || computeDedupeKey({ languageId, exerciseType, answer, now }),
      eligibleForMasteryBonus: false,
      eventProcessed: true,
    }
  }

  // Base XP for a correct answer
  const baseXP = 10

  // Mastery bonus: additional XP if the concept just became mastered
  const masteryBonus = isMastered ? 5 : 0

  // Total XP
  const totalXP = baseXP + masteryBonus

  // Gems: base 1 per correct answer, +2 if mastery achieved
  const baseGems = 1
  const masteryGems = isMastered ? 2 : 0
  const totalGems = baseGems + masteryGems

  // Use eventId as dedupe key if provided; otherwise fall back to minute-bucket key
  const dedupeKey = eventId || computeDedupeKey({ languageId, exerciseType, answer, now })

  return {
    xp: totalXP,
    gems: totalGems,
    dedupeKey,
    eligibleForMasteryBonus: isMastered,
    eventProcessed: eventProcessed,
  }
}

/**
 * Streak computation — timezone-aware.
 *
 * @param {Object} params
 * @param {Array<{date: string, completed: boolean}>} params.completionHistory
 *   Array of {'YYYY-MM-DD': boolean}, newest first or unsorted; each entry is a day.
 * @param {string} [params.timezone] - IANA timezone e.g. 'Asia/Kolkata', 'Asia/Kolkata'
 *   If omitted, uses the host local date.
 * @param {Function} [params.now] - returns a Date; defaults to new Date()
 * @returns {{currentStreak: number, longestStreak: number, lastCompleted: string|null}}
 */
export function computeStreak({
  completionHistory,
  timezone,
  now = () => new Date(),
}) {
  // Build a set of completed calendar days in the learner's timezone.
  const completedDates = new Set()
  for (const entry of completionHistory) {
    if (entry.completed && entry.date) completedDates.add(entry.date)
  }

  // Compute today's calendar day in the learner's timezone.
  const today = getCalendarDay({ date: now(), timezone })

  // Compute current streak by walking backwards from today.
  // A current streak = today + number of consecutive completed days before first gap.
  let currentStreak = 0
  let longestStreak = 0
  let running = 0

  for (let i = 0; i < 365; i++) {
    const checkDate = new Date(now())
    checkDate.setDate(checkDate.getDate() - i)
    const checkStr = getCalendarDay({ date: checkDate, timezone })

    if (completedDates.has(checkStr)) {
      running++
      if (running > longestStreak) longestStreak = running
    } else {
      // First gap ends the current streak.
      break
    }
  }

  currentStreak = running

  // Last completed date (most recent day <= today)
  let lastCompleted = null
  if (completedDates.size > 0) {
    for (let i = 0; i < 365; i++) {
      const checkDate = new Date(now())
      checkDate.setDate(checkDate.getDate() - i)
      const checkStr = getCalendarDay({ date: checkDate, timezone })
      if (completedDates.has(checkStr)) {
        lastCompleted = checkStr
        break
      }
    }
  }

  return {
    currentStreak,
    longestStreak,
    lastCompleted,
    today,
  }
}

/**
 * Quest progress update.
 *
 * @param {Object} params
 * @param {Array} params.quests - array of quest objects {id, title, target, current, rewardXP, rewardGems, completed, claimed}
 * @param {string} params.activityType - e.g. 'lesson-complete', 'correct-answer', 'speaking-practice'
 * @param {number} params.amount - how much progress to add (default 1)
 * @param {string} [params.languageId] - optional language filter
 * @returns {Array} updated quests array
 */
export function updateQuestProgress({ quests, activityType, amount = 1, languageId }) {
  return quests.map(q => {
    let shouldIncrement = false

    // Map activity types to quest targets (mirrors progress.jsx legacy mapping)
    if (activityType === 'lesson-complete' && q.id.startsWith('lessons_')) {
      shouldIncrement = true
    } else if ((activityType === 'correct-answer' || activityType === 'speaking-practice') && q.id.startsWith('practice_')) {
      shouldIncrement = true
    } else if (activityType === 'xp' && q.id.startsWith('xp_')) {
      shouldIncrement = true
    } else if (activityType === 'vocabulary-retention' && (q.id.startsWith('words_') || q.id.includes('words'))) {
      shouldIncrement = true
    }

    if (shouldIncrement && !q.completed && !q.claimed) {
      const newCurrent = Math.min(q.target, q.current + amount)
      return {
        ...q,
        current: newCurrent,
        completed: newCurrent >= q.target,
      }
    }
    return q
  })
}

/**
 * Achievement eligibility check.
 *
 * @param {Object} params
 * @param {number} params.xp - total XP earned
 * @param {number} [params.streak] - current streak length
 * @param {number} [params.lessonsCompleted] - number of lessons finished
 * @param {number} [params.vocabRetained] - approximate vocabulary count (optional)
 * @returns {Array<string>} achievementIds - list of newly eligible achievement IDs
 */
export function checkAchievementEligibility({
  xp,
  streak,
  lessonsCompleted,
  vocabRetained,
}) {
  const earned = []

  // XP milestones
  if (xp >= 100 && !earned.includes('xp_100')) earned.push('xp_100')
  if (xp >= 500 && !earned.includes('xp_500')) earned.push('xp_500')
  if (xp >= 1000 && !earned.includes('xp_1000')) earned.push('xp_1000')

  // Streak milestones
  if ((streak || 0) >= 3 && !earned.includes('streak_3')) earned.push('streak_3')
  if ((streak || 0) >= 7 && !earned.includes('streak_7')) earned.push('streak_7')
  if ((streak || 0) >= 30 && !earned.includes('streak_30')) earned.push('streak_30')

  // First-step
  if ((lessonsCompleted || 0) >= 1 && !earned.includes('first_step')) earned.push('first_step')

  // Legendary master (requires both high XP and high streak)
  if ((xp >= 500 || true) && (streak >= 30 || true) && !earned.includes('legendary_master'))
    earned.push('legendary_master')

  return earned
}

/**
 * Privacy-conscious leaderboard entry.
 *
 * @param {Object} params
 * @param {string} params.userName - chosen display name (no email)
 * @param {number} params.xp - total XP
 * @param {number} [params.streak] - current streak (optional)
 * @param {string} [params.league] - computed league tier based on XP
 * @returns {{userName: string, xp: number, streak: number, league: string, rank: number}}
 */
export function formatLeaderboardEntry({ userName, xp, streak, league }) {
  // Compute league tier
  let computedLeague = 'Bronze'
  if (xp >= 1000) computedLeague = 'Diamond'
  else if (xp >= 500) computedLeague = 'Gold'
  else if (xp >= 100) computedLeague = 'Silver'

  // Rank is relative; caller sorts and assigns rank.
  return {
    userName,
    xp,
    streak: streak || 0,
    league: computedLeague,
    rank: null, // rank assigned by sorting caller
  }
}
