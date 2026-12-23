/**
 * Streak Freeze & Calendar Streak Calculator — BharatLingo
 *
 * Implements Duolingo's "Science of Slack" retention rule:
 *   - Completing 1 lesson a day extends your streak.
 *   - Missing 1 calendar day automatically consumes 1 equipped Streak Freeze
 *     instead of wiping out a multi-day streak.
 *   - Learners can equip up to MAX_STREAK_FREEZES (2) using earned Gems.
 */

export const STREAK_FREEZE_COST_GEMS = 30
export const MAX_STREAK_FREEZES = 2

export function formatLocalDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Compute exact whole-calendar-day difference between two YYYY-MM-DD strings.
 */
export function diffCalendarDays(earlierDateStr, laterDateStr) {
  if (!earlierDateStr || !laterDateStr) return null
  const [y1, m1, d1] = String(earlierDateStr).split('-').map(Number)
  const [y2, m2, d2] = String(laterDateStr).split('-').map(Number)
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return null
  const utc1 = Date.UTC(y1, m1 - 1, d1)
  const utc2 = Date.UTC(y2, m2 - 1, d2)
  return Math.round((utc2 - utc1) / (24 * 60 * 60 * 1000))
}

/**
 * Pure ACID streak evaluation with automatic Streak Freeze consumption.
 */
export function evaluateDailyStreakWithFreeze({
  currentStreak = 0,
  lastActiveDate = null,
  streakFreezes = 0,
  todayStr = formatLocalDate(new Date()),
}) {
  const safeStreak = Math.max(0, Number(currentStreak) || 0)
  const safeFreezes = Math.max(0, Math.min(MAX_STREAK_FREEZES, Number(streakFreezes) || 0))

  if (!lastActiveDate) {
    return {
      newStreak: 1,
      increased: true,
      freezeConsumed: false,
      remainingFreezes: safeFreezes,
      streakReset: false,
    }
  }

  const gap = diffCalendarDays(lastActiveDate, todayStr)

  // Same day or clock skew in the past: keep current streak (>= 1); if starting from 0, count as increased!
  if (gap === null || gap <= 0) {
    return {
      newStreak: Math.max(1, safeStreak),
      increased: safeStreak === 0,
      freezeConsumed: false,
      remainingFreezes: safeFreezes,
      streakReset: false,
    }
  }

  // Consecutive day!
  if (gap === 1) {
    return {
      newStreak: safeStreak + 1,
      increased: true,
      freezeConsumed: false,
      remainingFreezes: safeFreezes,
      streakReset: false,
    }
  }

  // Missed days = gap - 1. If the learner has enough equipped Streak Freezes, consume them and save the streak!
  const missedDays = gap - 1
  if (safeStreak > 0 && missedDays <= safeFreezes) {
    return {
      newStreak: safeStreak + 1,
      increased: true,
      freezeConsumed: true,
      freezesUsed: missedDays,
      remainingFreezes: safeFreezes - missedDays,
      streakReset: false,
    }
  }

  // Otherwise, streak resets to 1
  return {
    newStreak: 1,
    increased: true,
    freezeConsumed: false,
    remainingFreezes: safeFreezes,
    streakReset: safeStreak > 0,
  }
}

/**
 * Compute the live display streak & status before the user has practiced today.
 * Prevents showing a stale expired streak after missing more days than equipped freezes.
 */
export function getEffectiveDisplayStreak({
  currentStreak = 0,
  lastActiveDate = null,
  streakFreezes = 0,
  todayStr = formatLocalDate(new Date()),
}) {
  const safeStreak = Math.max(0, Number(currentStreak) || 0)
  const safeFreezes = Math.max(0, Math.min(MAX_STREAK_FREEZES, Number(streakFreezes) || 0))

  if (safeStreak === 0 || !lastActiveDate) {
    return { displayStreak: safeStreak, status: 'new', missedDays: 0 }
  }

  const gap = diffCalendarDays(lastActiveDate, todayStr)
  if (gap === null || gap <= 0) {
    return { displayStreak: safeStreak, status: 'active_today', missedDays: 0 }
  }
  if (gap === 1) {
    return { displayStreak: safeStreak, status: 'at_risk', missedDays: 0 }
  }

  const missedDays = gap - 1
  if (missedDays <= safeFreezes) {
    return { displayStreak: safeStreak, status: 'protected', missedDays }
  }

  return { displayStreak: 0, status: 'expired', missedDays }
}
