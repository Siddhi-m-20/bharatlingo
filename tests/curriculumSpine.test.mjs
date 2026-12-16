import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CURRICULUM_OBJECTIVES,
  CURRICULUM_STAGES,
  getCurrentCurriculumObjective,
  getCurriculumObjectiveByTopic,
  getCurriculumPath,
} from '../src/data/curriculum.js'
import { isScriptLanguage } from '../src/data/scriptLessons.js'

const LANGUAGES = ['en', 'hi', 'mr', 'ta', 'te', 'bn', 'pa', 'gu']
const SCRIPT_LANGUAGES = ['hi', 'mr', 'ta', 'te', 'bn', 'pa', 'gu']

test('curriculum spine has ordered, prerequisite-aware objectives spanning script to advanced mastery', () => {
  assert.equal(CURRICULUM_STAGES.length, 6)
  assert.equal(CURRICULUM_STAGES[0].id, 'script')
  assert.equal(CURRICULUM_OBJECTIVES.length, 21)

  for (const objective of CURRICULUM_OBJECTIVES) {
    assert.ok(objective.id)
    assert.ok(objective.topicId)
    assert.ok(objective.stageId)
    assert.ok(objective.level)
    assert.ok(objective.difficultyTier)
    assert.ok(Array.isArray(objective.prerequisiteIds))
    assert.ok(objective.skillIds.length >= 1)
    assert.ok(objective.surfaceIds.includes('lesson'))
    assert.ok(objective.culturalContext)

    for (const prerequisiteId of objective.prerequisiteIds) {
      const prerequisite = getCurriculumObjectiveByTopic(prerequisiteId)
      assert.ok(prerequisite, `${objective.topicId} has an unknown prerequisite: ${prerequisiteId}`)
      assert.ok(prerequisite.order < objective.order, `${objective.topicId} prerequisite must come earlier`)
    }
  }
})

test('each supported language receives stable, complete objective IDs tailored to its script', () => {
  for (const languageId of LANGUAGES) {
    const path = getCurriculumPath(languageId)
    const expectedLen = isScriptLanguage(languageId) ? 21 : 17
    assert.equal(path.length, expectedLen)
    assert.equal(new Set(path.map((objective) => objective.lessonId)).size, path.length)
    assert.ok(path.every((objective) => objective.lessonId.startsWith(`${languageId}-adaptive-`)))
  }

  for (const lang of SCRIPT_LANGUAGES) {
    const path = getCurriculumPath(lang)
    assert.deepEqual(
      path.slice(0, 5).map((o) => o.topicId),
      ['script_vowels', 'script_consonants', 'script_matras', 'script_words', 'greetings']
    )
  }

  assert.equal(getCurriculumPath('en')[0].topicId, 'greetings')
})

test('current objective advances step-by-step through all 4 script stages into standard lessons', () => {
  const initialHi = getCurrentCurriculumObjective('hi', [])
  assert.equal(initialHi.current.topicId, 'script_vowels')
  assert.equal(initialHi.completedCount, 0)

  const afterVowels = getCurrentCurriculumObjective('hi', ['hi-adaptive-script_vowels'])
  assert.equal(afterVowels.current.topicId, 'script_consonants')

  const afterConsonants = getCurrentCurriculumObjective('hi', [
    'hi-adaptive-script_vowels',
    'hi-adaptive-script_consonants',
  ])
  assert.equal(afterConsonants.current.topicId, 'script_matras')

  const afterMatras = getCurrentCurriculumObjective('hi', [
    'hi-adaptive-script_vowels',
    'hi-adaptive-script_consonants',
    'hi-adaptive-script_matras',
  ])
  assert.equal(afterMatras.current.topicId, 'script_words')

  const afterScriptWords = getCurrentCurriculumObjective('hi', [
    'hi-adaptive-script_vowels',
    'hi-adaptive-script_consonants',
    'hi-adaptive-script_matras',
    'hi-adaptive-script_words',
  ])
  assert.equal(afterScriptWords.current.topicId, 'greetings')
  assert.equal(afterScriptWords.completedCount, 4)

  const initialEn = getCurrentCurriculumObjective('en', [])
  assert.equal(initialEn.current.topicId, 'greetings')

  const allCompleted = getCurrentCurriculumObjective(
    'hi',
    getCurriculumPath('hi').map((objective) => objective.lessonId)
  )
  assert.equal(allCompleted.completedCount, CURRICULUM_OBJECTIVES.length)
  assert.equal(allCompleted.next, null)
})
