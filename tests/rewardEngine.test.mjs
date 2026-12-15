import test from "node:test"
import assert from "node:assert/strict"
import {
  computeExerciseReward,
  computeDedupeKey,
  computeStreak,
  updateQuestProgress,
  checkAchievementEligibility,
  formatLeaderboardEntry,
  getCalendarDay,
  isEventProcessed,
} from "../src/services/rewardEngine.js"

test("incorrect answer gives zero reward", () => {
  const r = computeExerciseReward({
    languageId: "hi",
    exerciseType: "fill-blank",
    isCorrect: false,
    isMastered: false,
  })
  assert.equal(r.xp, 0)
  assert.equal(r.gems, 0)
})

test("correct answer gives base XP and gems", () => {
  const r = computeExerciseReward({
    languageId: "en",
    exerciseType: "multiple-choice",
    isCorrect: true,
    isMastered: false,
  })
  assert.equal(r.xp, 10)
  assert.equal(r.gems, 1)
})

test("correct answer with mastery gives bonus", () => {
  const r = computeExerciseReward({
    languageId: "hi",
    exerciseType: "fill-blank",
    isCorrect: true,
    isMastered: true,
  })
  assert.equal(r.xp, 15) // 10 base + 5 mastery
  assert.equal(r.gems, 3) // 1 base + 2 mastery
})

test("dedupe key includes language, type, answer, time-bucket", () => {
  const r = computeDedupeKey({
    languageId: "ta",
    exerciseType: "fill-blank",
    answer: "வணக்கம்",
    now: () => Date.UTC(2026, 10, 15, 10, 30), // fixed for test
  })
  assert.ok(r.includes("ta"))
  assert.ok(r.includes("fill-blank"))
  assert.ok(r.includes("வணக்கம்"))
})

test("streak: all days completed", () => {
  const history = [
    { date: "2026-11-20", completed: true },
    { date: "2026-11-19", completed: true },
    { date: "2026-11-18", completed: true },
  ]
  const { currentStreak, longestStreak } = computeStreak({
    completionHistory: history,
    now: () => new Date("2026-11-20T12:00:00Z"),
  })
  assert.equal(currentStreak, 3)
  assert.equal(longestStreak, 3)
})

test("streak: gap breaks current streak", () => {
  const history = [
    { date: "2026-11-20", completed: true },
    { date: "2026-11-19", completed: false },
    { date: "2026-11-18", completed: true },
  ]
  const { currentStreak } = computeStreak({
    completionHistory: history,
    now: () => new Date("2026-11-20T12:00:00Z"),
  })
  assert.equal(currentStreak, 1)
})

test("streak: empty history", () => {
  const { currentStreak } = computeStreak({ completionHistory: [] })
  assert.equal(currentStreak, 0)
})

test("updateQuestProgress: lesson-complete increments lessons quest", () => {
  const quests = [
    { id: "xp_30", title: "Earn 30 XP", target: 30, current: 0, rewardXP: 15, rewardGems: 10, completed: false, claimed: false },
    { id: "lessons_2", title: "Complete 2 Lessons", target: 2, current: 0, rewardXP: 25, rewardGems: 15, completed: false, claimed: false },
    { id: "practice_5", title: "Review 5 Words in Practice", target: 5, current: 0, rewardXP: 10, rewardGems: 10, completed: false, claimed: false },
  ]
  const updated = updateQuestProgress({
    quests,
    activityType: "lesson-complete",
    amount: 1,
  })
  // lessons_2 should have current=1
  assert.equal(updated[1].current, 1)
  // others unchanged
  assert.equal(updated[0].current, 0)
  assert.equal(updated[2].current, 0)
})

test("updateQuestProgress: completed/claimed exempt", () => {
  const quests = [
    { id: "lessons_2", title: "Complete 2 Lessons", target: 2, current: 1, rewardXP: 25, rewardGems: 15, completed: true, claimed: true },
  ]
  const updated = updateQuestProgress({
    quests,
    activityType: "lesson-complete",
    amount: 1,
  })
  assert.equal(updated[0].current, 1) // should NOT increment because already completed+claimed
})

test("checkAchievementEligibility: XP milestones", () => {
  const earned = checkAchievementEligibility({ xp: 120, streak: 5, lessonsCompleted: 3 })
  assert.ok(earned.includes("xp_100"))
  assert.ok(!earned.includes("xp_500"))
})

test("checkAchievementEligibility: streak milestones", () => {
  const earned = checkAchievementEligibility({ xp: 100, streak: 7, lessonsCompleted: 1 })
  assert.ok(earned.includes("streak_7"))
  assert.ok(!earned.includes("streak_30"))
})

test("checkAchievementEligibility: first_step", () => {
  const earned = checkAchievementEligibility({ xp: 0, streak: 0, lessonsCompleted: 1 })
  assert.ok(earned.includes("first_step"))
})

test("formatLeaderboardEntry: league tiers", () => {
  const e1 = formatLeaderboardEntry({ userName: "Aarav", xp: 50, streak: 3 })
  assert.equal(e1.league, "Bronze")
  const e2 = formatLeaderboardEntry({ userName: "Priya", xp: 800, streak: 10 })
  assert.equal(e2.league, "Gold")
  const e3 = formatLeaderboardEntry({ userName: "Anu", xp: 1500, streak: 20 })
  assert.equal(e3.league, "Diamond")
})

test("eventId idempotency: duplicate event returns zero reward", () => {
  const e1 = computeExerciseReward({ languageId: 'hi', exerciseType: 'fill-blank', isCorrect: true, isMastered: false, eventId: 'evt-idem-unique-1' })
  assert.equal(e1.eventProcessed, false)
  assert.equal(e1.xp, 10)
  const e2 = computeExerciseReward({ languageId: 'hi', exerciseType: 'fill-blank', isCorrect: true, isMastered: false, eventId: 'evt-idem-unique-1' })
  assert.equal(e2.eventProcessed, true)
  assert.equal(e2.xp, 0) // duplicate => no reward
})

test("timezone: calendar day uses IANA timezone via Intl", () => {
  const day = getCalendarDay({ date: new Date(Date.UTC(2026, 10, 25, 23, 30)), timezone: 'Asia/Kolkata' })
  // IST is UTC+5:30, so 23:30 UTC on Nov 25 => Nov 26 05:00 IST
  assert.equal(day, '2026-11-26')
})

test("streak: lastCompleted returns most recent completed day", () => {
  const res = computeStreak({
    completionHistory: [
      { date: "2026-11-20", completed: true },
      { date: "2026-11-19", completed: true },
    ],
    now: () => new Date("2026-11-20T12:00:00Z"),
  })
  assert.equal(res.lastCompleted, "2026-11-20")
  assert.equal(res.currentStreak, 2)
})
