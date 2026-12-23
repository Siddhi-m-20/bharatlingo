import test from 'node:test'
import assert from 'node:assert/strict'
import {
  diffCalendarDays,
  evaluateDailyStreakWithFreeze,
  getEffectiveDisplayStreak,
} from '../src/services/streakFreezeService.js'

test('diffCalendarDays computes exact whole-day calendar gaps across month boundaries', () => {
  assert.equal(diffCalendarDays('2026-03-31', '2026-04-01'), 1)
  assert.equal(diffCalendarDays('2026-03-31', '2026-04-02'), 2)
  assert.equal(diffCalendarDays('2026-04-01', '2026-04-01'), 0)
})

test('same-day practice preserves streak without consuming freeze', () => {
  const res = evaluateDailyStreakWithFreeze({
    currentStreak: 5,
    lastActiveDate: '2026-04-10',
    streakFreezes: 2,
    todayStr: '2026-04-10',
  })
  assert.equal(res.newStreak, 5)
  assert.equal(res.increased, false)
  assert.equal(res.freezeConsumed, false)
  assert.equal(res.remainingFreezes, 2)
})

test('consecutive day increments streak without consuming freeze', () => {
  const res = evaluateDailyStreakWithFreeze({
    currentStreak: 7,
    lastActiveDate: '2026-04-10',
    streakFreezes: 1,
    todayStr: '2026-04-11',
  })
  assert.equal(res.newStreak, 8)
  assert.equal(res.increased, true)
  assert.equal(res.freezeConsumed, false)
  assert.equal(res.remainingFreezes, 1)
})

test('missing 1 day automatically consumes 1 Streak Freeze and saves the streak', () => {
  const res = evaluateDailyStreakWithFreeze({
    currentStreak: 14,
    lastActiveDate: '2026-04-10',
    streakFreezes: 2,
    todayStr: '2026-04-12',
  })
  assert.equal(res.newStreak, 15)
  assert.equal(res.increased, true)
  assert.equal(res.freezeConsumed, true)
  assert.equal(res.remainingFreezes, 1)
  assert.equal(res.streakReset, false)
})

test('missing 1 day without any Streak Freeze resets streak to 1', () => {
  const res = evaluateDailyStreakWithFreeze({
    currentStreak: 14,
    lastActiveDate: '2026-04-10',
    streakFreezes: 0,
    todayStr: '2026-04-12',
  })
  assert.equal(res.newStreak, 1)
  assert.equal(res.freezeConsumed, false)
  assert.equal(res.streakReset, true)
})

test('missing 2 days with 2 equipped freezes consumes both freezes and saves the streak', () => {
  const res = evaluateDailyStreakWithFreeze({
    currentStreak: 9,
    lastActiveDate: '2026-04-10',
    streakFreezes: 2,
    todayStr: '2026-04-13',
  })
  assert.equal(res.newStreak, 10)
  assert.equal(res.freezeConsumed, true)
  assert.equal(res.remainingFreezes, 0)
})

test('starting from streak 0 on same calendar day properly marks streak increased to 1', () => {
  const res = evaluateDailyStreakWithFreeze({
    currentStreak: 0,
    lastActiveDate: '2026-04-10',
    streakFreezes: 0,
    todayStr: '2026-04-10',
  })
  assert.equal(res.newStreak, 1)
  assert.equal(res.increased, true)
})

test('getEffectiveDisplayStreak reflects active_today, at_risk, protected, and expired states accurately', () => {
  assert.deepEqual(
    getEffectiveDisplayStreak({ currentStreak: 5, lastActiveDate: '2026-04-10', streakFreezes: 0, todayStr: '2026-04-10' }),
    { displayStreak: 5, status: 'active_today', missedDays: 0 }
  )
  assert.deepEqual(
    getEffectiveDisplayStreak({ currentStreak: 5, lastActiveDate: '2026-04-10', streakFreezes: 0, todayStr: '2026-04-11' }),
    { displayStreak: 5, status: 'at_risk', missedDays: 0 }
  )
  assert.deepEqual(
    getEffectiveDisplayStreak({ currentStreak: 5, lastActiveDate: '2026-04-10', streakFreezes: 1, todayStr: '2026-04-12' }),
    { displayStreak: 5, status: 'protected', missedDays: 1 }
  )
  assert.deepEqual(
    getEffectiveDisplayStreak({ currentStreak: 5, lastActiveDate: '2026-04-10', streakFreezes: 0, todayStr: '2026-04-12' }),
    { displayStreak: 0, status: 'expired', missedDays: 1 }
  )
})
