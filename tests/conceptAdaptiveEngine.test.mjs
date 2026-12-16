import test from 'node:test'
import assert from 'node:assert/strict'

const memory = {}
globalThis.localStorage = {
  getItem: (key) => memory[key] || null,
  setItem: (key, value) => { memory[key] = String(value) },
  removeItem: (key) => { delete memory[key] },
}

const { CURRICULUM_OBJECTIVES } = await import('../src/data/curriculum.js')
const { isScriptLanguage } = await import('../src/data/scriptLessons.js')
const { generateAdaptiveLesson, selectAdaptiveConceptPlan } = await import('../src/services/lessonEngine.js')
const { getLearnerProfile, recordExerciseAttempt } = await import('../src/services/learnerModel.js')
const { getLessonsForLanguage } = await import('../src/data/lessons/index.js')

const LANGUAGES = ['en', 'hi', 'mr', 'ta', 'te', 'bn', 'pa', 'gu']
const mastered = (id) => ({ id, attempts: 4, correct: 4, accuracy: 100, masteryScore: 100, isMastered: true, consecutiveMistakes: 0 })
const scriptMastered = () => ({
  'concept-script_vowels': mastered('concept-script_vowels'),
  'concept-script_consonants': mastered('concept-script_consonants'),
  'concept-script_matras': mastered('concept-script_matras'),
  'concept-script_words': mastered('concept-script_words'),
})

function reset() {
  for (const key of Object.keys(memory)) delete memory[key]
}

test('all eight language lessons carry first-class concept metadata and modality quotas', () => {
  for (const languageId of LANGUAGES) {
    reset()
    const lesson = generateAdaptiveLesson({ languageId, preferredLang: 'en', topicId: 'travel' })
    const expectedFirst = isScriptLanguage(languageId) ? 'script_vowels' : 'greetings'
    assert.equal(lesson.topicId, expectedFirst, `${languageId} must start with its prerequisite concept`)
    assert.equal(lesson.exercises.length, 15)
    assert.ok(lesson.exercises.some((exercise) => exercise.languageSkill === 'speaking'))
    assert.ok(lesson.exercises.some((exercise) => exercise.scriptPractice && exercise.modality === 'script-reading'))
    lesson.exercises.forEach((exercise) => {
      assert.ok(exercise.learningObjectiveId)
      assert.ok(Array.isArray(exercise.conceptsTaught))
      assert.ok(Array.isArray(exercise.conceptsAssessed) && exercise.conceptsAssessed.length > 0)
      assert.ok(Array.isArray(exercise.prerequisiteConcepts))
      assert.ok(exercise.languageSkill)
      assert.ok(exercise.difficulty >= 1)
      assert.ok(exercise.expectedResponseTime > 0)
      assert.ok(exercise.modality)
      assert.ok(Array.isArray(exercise.acceptableAnswerVariants))
    })
  }
})

test('pre-authored curriculum exercises also expose concept metadata in all languages', () => {
  for (const languageId of LANGUAGES) {
    const lessons = getLessonsForLanguage(languageId, 'en')
    assert.ok(lessons.length > 0)
    lessons.flatMap((lesson) => lesson.exercises).forEach((exercise) => {
      assert.ok(exercise.learningObjectiveId)
      assert.ok(exercise.conceptsTaught.length > 0)
      assert.ok(exercise.conceptsAssessed.length > 0)
      assert.ok(exercise.languageSkill)
      assert.ok(exercise.expectedResponseTime > 0)
      assert.ok(exercise.modality)
      assert.ok(Array.isArray(exercise.acceptableAnswerVariants))
    })
  }
})

test('prerequisites block an explicit advanced request until dependent concepts are mastered', () => {
  const fresh = { languageId: 'hi', concepts: {} }
  assert.deepEqual(selectAdaptiveConceptPlan(fresh, 'travel'), {
    topicId: 'script_vowels', reason: 'required-prerequisite', requestedTopicId: 'travel',
  })

  const afterScript = { languageId: 'hi', concepts: scriptMastered() }
  assert.deepEqual(selectAdaptiveConceptPlan(afterScript, 'travel'), {
    topicId: 'greetings', reason: 'required-prerequisite', requestedTopicId: 'travel',
  })

  const ready = {
    languageId: 'hi',
    concepts: {
      ...scriptMastered(),
      'concept-greetings': mastered('concept-greetings'),
      'concept-everyday': mastered('concept-everyday'),
      'concept-numbers': mastered('concept-numbers'),
    },
  }
  assert.equal(selectAdaptiveConceptPlan(ready, 'travel').topicId, 'travel')
  assert.equal(selectAdaptiveConceptPlan(ready, 'travel').reason, 'requested-eligible')
})

test('attempts update durable concept mastery and survive a refresh', () => {
  reset()
  const exercise = {
    type: 'multiple-choice', category: 'greetings', correctAnswer: 'hello',
    learningObjectiveId: 'objective-greetings', conceptsTaught: ['concept-greetings'], conceptsAssessed: ['concept-greetings'],
  }
  recordExerciseAttempt('hi', exercise, true, { timeSpentMs: 2500 })
  const afterSecond = recordExerciseAttempt('hi', exercise, true, { timeSpentMs: 2500 })
  assert.equal(afterSecond.concepts['concept-greetings'].isMastered, true)

  const refreshed = getLearnerProfile('hi')
  assert.equal(refreshed.concepts['concept-greetings'].attempts, 2)
  assert.equal(refreshed.concepts['concept-greetings'].isMastered, true)
})

test('a repeated weak concept is selected before later eligible concepts', () => {
  const profile = {
    languageId: 'hi',
    concepts: {
      ...scriptMastered(),
      'concept-greetings': mastered('concept-greetings'),
      'concept-everyday': mastered('concept-everyday'),
      'concept-numbers': mastered('concept-numbers'),
      'concept-family': mastered('concept-family'),
      'concept-food': { id: 'concept-food', attempts: 4, correct: 1, accuracy: 25, masteryScore: 20, isMastered: false, consecutiveMistakes: 3 },
    },
  }
  const plan = selectAdaptiveConceptPlan(profile)
  assert.equal(plan.topicId, 'food')
  assert.equal(plan.reason, 'weak-concept')
})

test('due reviews take medium lesson slots and preserve their concept metadata', () => {
  reset()
  memory.bharatlingo_learner_stats_v2 = JSON.stringify({
    hi: {
      totalAttempts: 6,
      totalCorrect: 6,
      concepts: scriptMastered(),
    },
  })
  memory.bharatlingo_sm2_items = JSON.stringify({
    hi: [{ word: 'नमस्ते', translation: 'Hello', languageId: 'hi', nextReviewAt: '2000-01-01T00:00:00.000Z', retentionScore: 20, category: 'greetings' }],
  })
  const lesson = generateAdaptiveLesson({ languageId: 'hi', preferredLang: 'en', topicId: 'greetings' })
  const dueReview = lesson.exercises.find((exercise) => exercise.isReview && exercise.reviewReason === 'Spaced Review Due')
  assert.ok(dueReview)
  assert.equal(dueReview.difficulty, 2)
  assert.ok(dueReview.conceptsAssessed.includes('concept-greetings'))
})

test('mixed retrieval revisits a mastered concept without reteaching it', () => {
  reset()
  memory.bharatlingo_learner_stats_v2 = JSON.stringify({
    hi: {
      totalAttempts: 6,
      totalCorrect: 6,
      concepts: {
        ...scriptMastered(),
        'concept-greetings': mastered('concept-greetings'),
      },
    },
  })
  const lesson = generateAdaptiveLesson({ languageId: 'hi', preferredLang: 'en', topicId: 'everyday' })
  const mixed = lesson.exercises.find((exercise) => exercise.isMixedRetrieval)
  assert.ok(mixed)
  assert.deepEqual(mixed.conceptsTaught, [])
  assert.ok(mixed.conceptsAssessed.includes('concept-greetings'))
})

test('different learner concept profiles receive different eligible activities', () => {
  const learnerA = { languageId: 'hi', concepts: {} }
  const learnerB = {
    languageId: 'hi',
    concepts: {
      ...scriptMastered(),
      'concept-greetings': mastered('concept-greetings'),
      'concept-everyday': mastered('concept-everyday'),
      'concept-numbers': mastered('concept-numbers'),
    },
  }
  assert.equal(selectAdaptiveConceptPlan(learnerA, 'travel').topicId, 'script_vowels')
  assert.equal(selectAdaptiveConceptPlan(learnerB, 'travel').topicId, 'travel')
})

test('every declared curriculum objective has one concept and stable prerequisite links', () => {
  for (const objective of CURRICULUM_OBJECTIVES) {
    assert.ok(objective.conceptId)
    objective.prerequisiteConcepts.forEach((conceptId) => {
      assert.ok(CURRICULUM_OBJECTIVES.some((candidate) => candidate.conceptId === conceptId))
    })
  }
})
