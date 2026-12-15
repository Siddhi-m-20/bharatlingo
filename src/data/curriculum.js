/**
 * BharatLingo curriculum spine.
 *
 * This is deliberately separate from exercise generation: it is the durable
 * instructional contract that says what a learner is meant to communicate,
 * what must come first, and which learning surfaces reinforce that objective.
 */

export const CURRICULUM_STAGES = Object.freeze([
  { id: 'foundations', order: 1, objectiveRange: 'A0–A1' },
  { id: 'everyday', order: 2, objectiveRange: 'A1' },
  { id: 'independent', order: 3, objectiveRange: 'A2' },
  { id: 'cultural-fluency', order: 4, objectiveRange: 'A2–B1' },
])

const objectiveTemplates = [
  { topicId: 'greetings', stageId: 'foundations', level: 'A0', prerequisiteIds: [], skillIds: ['listening', 'speaking', 'reading'], surfaceIds: ['lesson', 'speaking', 'story'], culturalContext: 'respectful greetings and introductions' },
  { topicId: 'everyday', stageId: 'foundations', level: 'A1', prerequisiteIds: ['greetings'], skillIds: ['vocabulary', 'listening', 'speaking'], surfaceIds: ['lesson', 'game', 'tutor'], culturalContext: 'daily exchanges with neighbours and shopkeepers' },
  { topicId: 'numbers', stageId: 'foundations', level: 'A1', prerequisiteIds: ['greetings'], skillIds: ['reading', 'listening', 'speaking'], surfaceIds: ['lesson', 'writing', 'game'], culturalContext: 'prices, quantities, addresses, and time' },
  { topicId: 'family', stageId: 'foundations', level: 'A1', prerequisiteIds: ['greetings', 'everyday'], skillIds: ['vocabulary', 'speaking', 'reading'], surfaceIds: ['lesson', 'story', 'game'], culturalContext: 'family relationships and respectful address' },
  { topicId: 'food', stageId: 'everyday', level: 'A1', prerequisiteIds: ['everyday', 'numbers'], skillIds: ['listening', 'speaking', 'vocabulary'], surfaceIds: ['lesson', 'tutor', 'story', 'game'], culturalContext: 'ordering at a chai stall, café, or local restaurant' },
  { topicId: 'travel', stageId: 'everyday', level: 'A1', prerequisiteIds: ['everyday', 'numbers'], skillIds: ['listening', 'speaking', 'reading'], surfaceIds: ['lesson', 'tutor', 'story'], culturalContext: 'directions and public transport' },
  { topicId: 'market', stageId: 'everyday', level: 'A1', prerequisiteIds: ['food', 'numbers'], skillIds: ['speaking', 'listening', 'vocabulary'], surfaceIds: ['lesson', 'tutor', 'game'], culturalContext: 'markets, prices, and polite bargaining' },
  { topicId: 'grammar', stageId: 'independent', level: 'A2', prerequisiteIds: ['everyday', 'family'], skillIds: ['grammar', 'writing', 'speaking'], surfaceIds: ['lesson', 'writing', 'review'], culturalContext: 'forming clear everyday sentences' },
  { topicId: 'weather', stageId: 'independent', level: 'A2', prerequisiteIds: ['grammar'], skillIds: ['listening', 'speaking', 'reading'], surfaceIds: ['lesson', 'story', 'game'], culturalContext: 'seasons, monsoons, and plans' },
  { topicId: 'emotions', stageId: 'independent', level: 'A2', prerequisiteIds: ['grammar', 'family'], skillIds: ['speaking', 'listening', 'vocabulary'], surfaceIds: ['lesson', 'tutor', 'story'], culturalContext: 'feelings, preferences, and relationships' },
  { topicId: 'culture', stageId: 'cultural-fluency', level: 'A2', prerequisiteIds: ['grammar', 'food', 'travel'], skillIds: ['reading', 'listening', 'speaking'], surfaceIds: ['lesson', 'story', 'tutor', 'writing'], culturalContext: 'festivals, etiquette, and regional traditions' },
]

export const CURRICULUM_OBJECTIVES = Object.freeze(objectiveTemplates.map((objective, index) => Object.freeze({
  ...objective,
  id: `objective-${objective.topicId}`,
  conceptId: `concept-${objective.topicId}`,
  prerequisiteConcepts: objective.prerequisiteIds.map((topicId) => `concept-${topicId}`),
  order: index + 1,
  lessonIdFor: (languageId) => `${languageId}-adaptive-${objective.topicId}`,
})))

// Concepts are intentionally language-neutral identifiers. Their mastery is
// stored separately for every target language, while the authored words,
// script, and acceptable answers remain language-specific in each exercise.
export const LEARNING_CONCEPTS = Object.freeze(CURRICULUM_OBJECTIVES.map((objective) => Object.freeze({
  id: objective.conceptId,
  learningObjectiveId: objective.id,
  topicId: objective.topicId,
  prerequisiteConcepts: objective.prerequisiteConcepts,
  skillIds: objective.skillIds,
  culturalContext: objective.culturalContext,
})))

export function getCurriculumObjectiveByTopic(topicId) {
  return CURRICULUM_OBJECTIVES.find((objective) => objective.topicId === topicId) || null
}

export function getLearningConceptById(conceptId) {
  return LEARNING_CONCEPTS.find((concept) => concept.id === conceptId) || null
}

export function getConceptForTopic(topicId) {
  const objective = getCurriculumObjectiveByTopic(topicId)
  return objective ? getLearningConceptById(objective.conceptId) : null
}

export function getCurriculumPath(languageId) {
  return CURRICULUM_OBJECTIVES.map((objective) => ({
    ...objective,
    lessonId: objective.lessonIdFor(languageId),
  }))
}

/**
 * Returns the first unfinished objective. Completion is evaluated against
 * stable adaptive lesson IDs, so it survives exercise regeneration.
 */
export function getCurrentCurriculumObjective(languageId, completedLessonIds = []) {
  const completed = new Set(Array.isArray(completedLessonIds) ? completedLessonIds : [])
  const path = getCurriculumPath(languageId)
  const currentIndex = path.findIndex((objective) => !completed.has(objective.lessonId))
  const index = currentIndex === -1 ? path.length - 1 : currentIndex
  const current = path[index] || null
  return {
    current,
    next: path[index + 1] || null,
    completedCount: currentIndex === -1 ? path.length : Math.max(0, index),
    totalCount: path.length,
  }
}
