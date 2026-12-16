/**
 * BharatLingo curriculum spine.
 *
 * Durable instructional contract spanning Script Foundation -> Beginner (A0-A1)
 * -> Intermediate (A2-B1) -> Advanced (B2-C1):
 *   - Indic script languages (hi, mr, ta, te, bn, pa, gu): 21 structured units
 *     starting with 4 Script Foundation stages (Vowels -> Consonants -> Matras -> Small Words).
 *   - English (en): 17 structured units starting directly at Beginner Foundations.
 */

import { isScriptLanguage } from './scriptLessons.js'

export const CURRICULUM_STAGES = Object.freeze([
  { id: 'script',           order: 0, objectiveRange: 'Script A0', tier: 'script' },
  { id: 'foundations',      order: 1, objectiveRange: 'A0–A1',     tier: 'beginner' },
  { id: 'everyday',         order: 2, objectiveRange: 'A1–A2',     tier: 'beginner' },
  { id: 'independent',      order: 3, objectiveRange: 'B1',        tier: 'intermediate' },
  { id: 'advanced',         order: 4, objectiveRange: 'B2',        tier: 'advanced' },
  { id: 'cultural-fluency', order: 5, objectiveRange: 'B2–C1',     tier: 'advanced' },
])

const scriptObjectiveTemplates = [
  {
    topicId: 'script_vowels',
    stageId: 'script',
    difficultyTier: 'script',
    level: 'Script 1',
    prerequisiteIds: [],
    skillIds: ['reading', 'listening', 'speaking'],
    surfaceIds: ['lesson', 'writing'],
    culturalContext: 'recognizing and pronouncing core vowels of the script before reading words',
    isScriptObjective: true,
  },
  {
    topicId: 'script_consonants',
    stageId: 'script',
    difficultyTier: 'script',
    level: 'Script 2',
    prerequisiteIds: ['script_vowels'],
    skillIds: ['reading', 'listening', 'speaking'],
    surfaceIds: ['lesson', 'writing'],
    culturalContext: 'learning high-frequency consonants that build everyday Indian words',
    isScriptObjective: true,
  },
  {
    topicId: 'script_matras',
    stageId: 'script',
    difficultyTier: 'script',
    level: 'Script 3',
    prerequisiteIds: ['script_consonants'],
    skillIds: ['reading', 'listening', 'speaking'],
    surfaceIds: ['lesson', 'writing'],
    culturalContext: 'blending consonants with vowel signs (matras) to read full syllables',
    isScriptObjective: true,
  },
  {
    topicId: 'script_words',
    stageId: 'script',
    difficultyTier: 'script',
    level: 'Script 4',
    prerequisiteIds: ['script_matras'],
    skillIds: ['reading', 'listening', 'speaking', 'vocabulary'],
    surfaceIds: ['lesson', 'writing', 'game'],
    culturalContext: 'reading 2–3 character decodable words and answering beginner questions on them',
    isScriptObjective: true,
  },
]

const standardObjectiveTemplates = [
  // Beginner (A0–A1)
  { topicId: 'greetings',       stageId: 'foundations',      difficultyTier: 'beginner',     level: 'A0', prerequisiteIds: ['script_words'],             skillIds: ['listening', 'speaking', 'reading'],      surfaceIds: ['lesson', 'speaking', 'story'],             culturalContext: 'respectful greetings and introductions' },
  { topicId: 'everyday',        stageId: 'foundations',      difficultyTier: 'beginner',     level: 'A1', prerequisiteIds: ['greetings'],                skillIds: ['vocabulary', 'listening', 'speaking'],   surfaceIds: ['lesson', 'game', 'tutor'],                 culturalContext: 'daily exchanges with neighbours and shopkeepers' },
  { topicId: 'numbers',         stageId: 'foundations',      difficultyTier: 'beginner',     level: 'A1', prerequisiteIds: ['greetings'],                skillIds: ['reading', 'listening', 'speaking'],      surfaceIds: ['lesson', 'writing', 'game'],               culturalContext: 'prices, quantities, addresses, and time' },
  { topicId: 'family',          stageId: 'foundations',      difficultyTier: 'beginner',     level: 'A1', prerequisiteIds: ['greetings', 'everyday'],    skillIds: ['vocabulary', 'speaking', 'reading'],     surfaceIds: ['lesson', 'story', 'game'],                 culturalContext: 'family relationships and respectful address' },
  { topicId: 'food',            stageId: 'everyday',         difficultyTier: 'beginner',     level: 'A1', prerequisiteIds: ['everyday', 'numbers'],      skillIds: ['listening', 'speaking', 'vocabulary'],   surfaceIds: ['lesson', 'tutor', 'story', 'game'],        culturalContext: 'ordering at a chai stall, café, or local restaurant' },
  { topicId: 'travel',          stageId: 'everyday',         difficultyTier: 'beginner',     level: 'A1', prerequisiteIds: ['everyday', 'numbers'],      skillIds: ['listening', 'speaking', 'reading'],      surfaceIds: ['lesson', 'tutor', 'story'],                culturalContext: 'directions and public transport' },
  { topicId: 'market',          stageId: 'everyday',         difficultyTier: 'beginner',     level: 'A2', prerequisiteIds: ['food', 'numbers'],          skillIds: ['speaking', 'listening', 'vocabulary'],   surfaceIds: ['lesson', 'tutor', 'game'],                 culturalContext: 'markets, prices, and polite bargaining' },
  // Intermediate (A2–B1)
  { topicId: 'grammar',         stageId: 'independent',      difficultyTier: 'intermediate', level: 'A2', prerequisiteIds: ['everyday', 'family'],       skillIds: ['grammar', 'writing', 'speaking'],        surfaceIds: ['lesson', 'writing', 'review'],             culturalContext: 'forming clear everyday sentences and verb patterns' },
  { topicId: 'weather',         stageId: 'independent',      difficultyTier: 'intermediate', level: 'A2', prerequisiteIds: ['grammar'],                  skillIds: ['listening', 'speaking', 'reading'],      surfaceIds: ['lesson', 'story', 'game'],                 culturalContext: 'seasons, monsoons, and plans' },
  { topicId: 'emotions',        stageId: 'independent',      difficultyTier: 'intermediate', level: 'B1', prerequisiteIds: ['grammar', 'family'],        skillIds: ['speaking', 'listening', 'vocabulary'],   surfaceIds: ['lesson', 'tutor', 'story'],                culturalContext: 'feelings, preferences, and relationships' },
  { topicId: 'work_routine',    stageId: 'independent',      difficultyTier: 'intermediate', level: 'B1', prerequisiteIds: ['grammar', 'everyday'],      skillIds: ['vocabulary', 'reading', 'speaking'],     surfaceIds: ['lesson', 'tutor', 'writing'],              culturalContext: 'daily schedules, meetings, colleagues, and responsibilities' },
  { topicId: 'health',          stageId: 'independent',      difficultyTier: 'intermediate', level: 'B1', prerequisiteIds: ['grammar', 'emotions'],      skillIds: ['speaking', 'listening', 'reading'],      surfaceIds: ['lesson', 'tutor', 'story'],                culturalContext: 'describing symptoms, clinics, medicine, and wellness' },
  { topicId: 'hobbies_tech',    stageId: 'independent',      difficultyTier: 'intermediate', level: 'B1', prerequisiteIds: ['work_routine'],             skillIds: ['vocabulary', 'reading', 'listening'],    surfaceIds: ['lesson', 'story', 'game'],                 culturalContext: 'music, books, sports, messaging, and modern technology' },
  // Advanced (B2–C1)
  { topicId: 'culture',         stageId: 'advanced',         difficultyTier: 'advanced',     level: 'B2', prerequisiteIds: ['grammar', 'food', 'travel'], skillIds: ['reading', 'listening', 'speaking'],     surfaceIds: ['lesson', 'story', 'tutor', 'writing'],     culturalContext: 'festivals, etiquette, and regional traditions' },
  { topicId: 'opinions',        stageId: 'advanced',         difficultyTier: 'advanced',     level: 'B2', prerequisiteIds: ['work_routine', 'emotions'], skillIds: ['speaking', 'reading', 'writing'],        surfaceIds: ['lesson', 'tutor', 'writing'],              culturalContext: 'expressing viewpoints, reasoning, debate, and consensus' },
  { topicId: 'idioms_proverbs', stageId: 'advanced',         difficultyTier: 'advanced',     level: 'B2', prerequisiteIds: ['culture', 'opinions'],      skillIds: ['reading', 'vocabulary', 'speaking'],     surfaceIds: ['lesson', 'story', 'tutor'],                culturalContext: 'authentic regional idioms, proverbs, and figurative fluency' },
  { topicId: 'formal_business', stageId: 'cultural-fluency', difficultyTier: 'advanced',     level: 'C1', prerequisiteIds: ['opinions', 'work_routine'], skillIds: ['writing', 'reading', 'speaking'],        surfaceIds: ['lesson', 'tutor', 'writing'],              culturalContext: 'formal requests, proposals, agreements, and leadership language' },
]

const objectiveTemplates = [
  ...scriptObjectiveTemplates,
  ...standardObjectiveTemplates,
]

export const CURRICULUM_OBJECTIVES = Object.freeze(objectiveTemplates.map((objective, index) => Object.freeze({
  ...objective,
  id: `objective-${objective.topicId}`,
  conceptId: `concept-${objective.topicId}`,
  prerequisiteConcepts: objective.prerequisiteIds.map((topicId) => `concept-${topicId}`),
  order: index + 1,
  lessonIdFor: (languageId) => `${languageId}-adaptive-${objective.topicId}`,
})))

export const LEARNING_CONCEPTS = Object.freeze(CURRICULUM_OBJECTIVES.map((objective) => Object.freeze({
  id: objective.conceptId,
  learningObjectiveId: objective.id,
  topicId: objective.topicId,
  prerequisiteConcepts: objective.prerequisiteConcepts,
  skillIds: objective.skillIds,
  culturalContext: objective.culturalContext,
  difficultyTier: objective.difficultyTier,
  isScriptConcept: Boolean(objective.isScriptObjective),
})))

export function getCurriculumObjectiveByTopic(topicId) {
  return CURRICULUM_OBJECTIVES.find((objective) => objective.topicId === topicId) || null
}

export function getLearningConceptById(conceptId) {
  return LEARNING_CONCEPTS.find((concept) => concept.id === conceptId) || null
}

export function getConceptForTopic(topicId, languageId = null) {
  const objective = getCurriculumObjectiveByTopic(topicId)
  if (!objective) return null
  const concept = getLearningConceptById(objective.conceptId)
  if (!concept) return null

  if (languageId && !isScriptLanguage(languageId) && topicId === 'greetings') {
    return {
      ...concept,
      prerequisiteConcepts: [],
    }
  }
  return concept
}

export function getCurriculumPath(languageId) {
  const requiresScript = isScriptLanguage(languageId)
  const filtered = requiresScript
    ? CURRICULUM_OBJECTIVES
    : CURRICULUM_OBJECTIVES.filter((objective) => !objective.isScriptObjective)

  return filtered.map((objective, idx) => {
    const prerequisiteIds = (!requiresScript && objective.topicId === 'greetings')
      ? []
      : objective.prerequisiteIds
    return {
      ...objective,
      order: idx + 1,
      prerequisiteIds,
      prerequisiteConcepts: prerequisiteIds.map((topicId) => `concept-${topicId}`),
      lessonId: objective.lessonIdFor(languageId),
    }
  })
}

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

export function getScriptFoundationStatus(languageId, completedLessonIds = [], learnerProfile = null) {
  const requiresScript = isScriptLanguage(languageId)
  if (!requiresScript) {
    return {
      requiresScript: false,
      isComplete: true,
      completedSteps: 0,
      totalSteps: 0,
      steps: [],
    }
  }

  const completed = new Set(Array.isArray(completedLessonIds) ? completedLessonIds : [])
  const concepts = learnerProfile?.concepts || {}
  const scriptObjectives = getCurriculumPath(languageId).filter((obj) => obj.isScriptObjective)

  const steps = scriptObjectives.map((obj) => {
    const isCompleted = completed.has(obj.lessonId) || Boolean(concepts[obj.conceptId]?.isMastered)
    return {
      ...obj,
      isCompleted,
    }
  })

  const completedSteps = steps.filter((s) => s.isCompleted).length
  const nextStep = steps.find((s) => !s.isCompleted) || null

  return {
    requiresScript: true,
    isComplete: completedSteps === steps.length,
    completedSteps,
    totalSteps: steps.length,
    nextStep,
    steps,
  }
}
