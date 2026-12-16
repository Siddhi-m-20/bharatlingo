import test from 'node:test'
import assert from 'node:assert/strict'

const memory = {}
globalThis.localStorage = {
  getItem: (key) => memory[key] || null,
  setItem: (key, value) => { memory[key] = String(value) },
  removeItem: (key) => { delete memory[key] },
}

const {
  createLessonQueueState,
  getActiveExercise,
  recordLessonQueueAnswer,
  advanceLessonQueue,
  MAX_MISTAKE_RETRIES,
} = await import('../src/services/lessonQueue.js')
const { generateAdaptiveLesson } = await import('../src/services/lessonEngine.js')

const ALL_LANGS = ['hi', 'mr', 'ta', 'te', 'bn', 'pa', 'gu', 'en']

function reset() {
  for (const key of Object.keys(memory)) delete memory[key]
}

test('Duolingo Mistake Queue: perfect run has zero repetition and completes cleanly', () => {
  const exercises = [
    { id: 'q1', correctAnswer: 'a' },
    { id: 'q2', correctAnswer: 'b' },
    { id: 'q3', correctAnswer: 'c' },
  ]
  let state = createLessonQueueState(exercises)
  const seenIds = []

  while (!state.isFinished) {
    const ex = getActiveExercise(state)
    seenIds.push(ex.id)
    const { nextState, queuedForMistakeReview } = recordLessonQueueAnswer(state, { isCorrect: true, xp: 10 })
    assert.equal(queuedForMistakeReview, false)
    state = advanceLessonQueue(nextState)
  }

  assert.deepEqual(seenIds, ['q1', 'q2', 'q3'])
  assert.equal(state.isMistakeReviewMode, false)
  assert.equal(state.firstAttemptResults.length, 3)
  assert.ok(state.firstAttemptResults.every((r) => r.isCorrect))
})

test('Duolingo Mistake Queue: wrong answers are NOT repeated mid-lesson, but return in Mistake Review round', () => {
  const exercises = [
    { id: 'q1', correctAnswer: 'a' },
    { id: 'q2', correctAnswer: 'b' },
    { id: 'q3', correctAnswer: 'c' },
  ]
  let state = createLessonQueueState(exercises)

  // Q1 correct
  assert.equal(getActiveExercise(state).id, 'q1')
  state = advanceLessonQueue(recordLessonQueueAnswer(state, { isCorrect: true, xp: 10 }).nextState)

  // Q2 wrong -> queued for end, NOT repeated immediately!
  assert.equal(getActiveExercise(state).id, 'q2')
  const q2Outcome = recordLessonQueueAnswer(state, { isCorrect: false, xp: 0 })
  assert.equal(q2Outcome.queuedForMistakeReview, true)
  state = advanceLessonQueue(q2Outcome.nextState)

  // Q3 comes next (zero immediate repetition)
  assert.equal(getActiveExercise(state).id, 'q3')
  assert.equal(state.isMistakeReviewMode, false)
  state = advanceLessonQueue(recordLessonQueueAnswer(state, { isCorrect: true, xp: 10 }).nextState)

  // Now enters Mistake Review round with Q2!
  assert.equal(state.isFinished, false)
  assert.equal(state.isMistakeReviewMode, true)
  assert.equal(getActiveExercise(state).id, 'q2')

  // Fix Q2 -> lesson finishes!
  const fixOutcome = recordLessonQueueAnswer(state, { isCorrect: true, xp: 5 })
  assert.equal(fixOutcome.mistakeFixed, true)
  state = advanceLessonQueue(fixOutcome.nextState)
  assert.equal(state.isFinished, true)
  assert.equal(state.mistakesFixed, 1)
  // Honest first-attempt scoring remains 2/3
  assert.equal(state.firstAttemptResults.length, 3)
  assert.equal(state.firstAttemptResults.filter((r) => r.isCorrect).length, 2)
})

test('Duolingo Mistake Queue: repeated failures re-queue up to MAX_MISTAKE_RETRIES without infinite trap', () => {
  const exercises = [{ id: 'q1', correctAnswer: 'a' }]
  let state = createLessonQueueState(exercises)

  // Miss on normal pass
  state = advanceLessonQueue(recordLessonQueueAnswer(state, { isCorrect: false }).nextState)
  assert.equal(state.isMistakeReviewMode, true)

  let reviewAttempts = 0
  while (!state.isFinished) {
    reviewAttempts++
    const res = recordLessonQueueAnswer(state, { isCorrect: false })
    state = advanceLessonQueue(res.nextState)
    assert.ok(reviewAttempts <= MAX_MISTAKE_RETRIES + 2, 'Must never trap learner in an infinite loop')
  }
  assert.equal(reviewAttempts, MAX_MISTAKE_RETRIES + 1)
})

test('Zero repetition across ALL 8 languages for Beginner, Intermediate, and Advanced Infinite Fluency lessons', () => {
  const tiers = ['infinite_beginner', 'infinite_intermediate', 'infinite_advanced']
  for (const langId of ALL_LANGS) {
    for (const topicId of tiers) {
      reset()
      const lesson = generateAdaptiveLesson({ langId, preferredLang: 'en', topicId })
      assert.equal(lesson.exercises.length, 15, `${langId}/${topicId} must generate 15 exercises`)
      assert.equal(lesson.isInfinite, true)

      const seenWords = new Set()
      for (const ex of lesson.exercises) {
        if (ex.type === 'matching' && Array.isArray(ex.pairs)) {
          for (const p of ex.pairs) {
            assert.equal(seenWords.has(p.word), false, `Repeated word "${p.word}" in matching of ${langId}/${topicId}`)
            seenWords.add(p.word)
          }
        } else if (ex.type !== 'reading') {
          const w = ex.targetWord || ex.word
          if (w) {
            assert.equal(seenWords.has(w), false, `Repeated target word "${w}" in ${langId}/${topicId}`)
            seenWords.add(w)
          }
        }
      }
    }
  }
})

test('Randomization + anti-recent memory produces varied consecutive Infinite lessons', () => {
  reset()
  const sessionA = generateAdaptiveLesson({ langId: 'hi', preferredLang: 'en', topicId: 'infinite_intermediate' })
  const sessionB = generateAdaptiveLesson({ langId: 'hi', preferredLang: 'en', topicId: 'infinite_intermediate' })

  const wordsA = sessionA.exercises.map((e) => e.targetWord || e.word || e.id).join('|')
  const wordsB = sessionB.exercises.map((e) => e.targetWord || e.word || e.id).join('|')
  assert.notEqual(wordsA, wordsB, 'Consecutive infinite sessions must be freshly randomized and non-identical')
})
