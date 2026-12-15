import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CURRICULUM_OBJECTIVES,
  CURRICULUM_STAGES,
  getCurrentCurriculumObjective,
  getCurriculumObjectiveByTopic,
  getCurriculumPath,
} from '../src/data/curriculum.js'

const LANGUAGES = ['en', 'hi', 'mr', 'ta', 'te', 'bn', 'pa', 'gu']

test('curriculum spine has ordered, prerequisite-aware objectives', () => {
  assert.equal(CURRICULUM_STAGES.length, 4)
  assert.ok(CURRICULUM_OBJECTIVES.length >= 11)

  for (const objective of CURRICULUM_OBJECTIVES) {
    assert.ok(objective.id)
    assert.ok(objective.topicId)
    assert.ok(objective.stageId)
    assert.ok(objective.level)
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

test('each supported language receives stable, complete objective IDs', () => {
  for (const languageId of LANGUAGES) {
    const path = getCurriculumPath(languageId)
    assert.equal(path.length, CURRICULUM_OBJECTIVES.length)
    assert.equal(new Set(path.map((objective) => objective.lessonId)).size, path.length)
    assert.ok(path.every((objective) => objective.lessonId.startsWith(`${languageId}-adaptive-`)))
  }
})

test('current objective advances only when its stable lesson is completed', () => {
  const initial = getCurrentCurriculumObjective('hi', [])
  assert.equal(initial.current.topicId, 'greetings')
  assert.equal(initial.completedCount, 0)

  const afterGreeting = getCurrentCurriculumObjective('hi', ['hi-adaptive-greetings'])
  assert.equal(afterGreeting.current.topicId, 'everyday')
  assert.equal(afterGreeting.completedCount, 1)

  const allCompleted = getCurrentCurriculumObjective(
    'hi',
    getCurriculumPath('hi').map((objective) => objective.lessonId)
  )
  assert.equal(allCompleted.completedCount, CURRICULUM_OBJECTIVES.length)
  assert.equal(allCompleted.next, null)
})
