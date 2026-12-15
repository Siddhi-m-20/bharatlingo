/**
 * Dynamic Lesson Service — BharatLingo Frontend
 *
 * Fetches personalized adaptive lessons, learning plans, and assessment questions.
 * Directs to the unified Adaptive Lesson Engine.
 */

import { getLessonsForLanguage, getLessonById as getStaticLessonById } from '../data/lessons/index.js'
import { getAssessmentQuestions as getStaticAssessmentQuestions } from '../data/questions/index.js'
import {
  generateAdaptiveLesson,
  generateNextLesson,
  generateLessonSequence,
} from './lessonEngine.js'
import { getLearnerProfile, getSkillProficiencies, TOPIC_CATEGORIES } from './learnerModel.js'
import { generateAssessmentSuite } from './exercisePool.js'
import { getLocalizedTopicName } from '../data/translations.js'
import { getCurriculumObjectiveByTopic, getCurriculumPath } from '../data/curriculum.js'


const API_BASE = '/api'

/**
 * Stable, replayable entries for the lesson library. The IDs deliberately map
 * to fetchLessonById's adaptive route so each entry always opens a full lesson,
 * not a shortened static seed lesson.
 */
export function getLessonLibrary({ languageId, siteLanguage = 'en' }) {
  const totalObjectives = getCurriculumPath(languageId).length
  return TOPIC_CATEGORIES.map((topic) => {
    const objective = getCurriculumObjectiveByTopic(topic.id)
    return {
      id: `${languageId}-adaptive-${topic.id}`,
      topicId: topic.id,
      title: getLocalizedTopicName(topic.id, siteLanguage) || topic.name,
      targetLanguageId: languageId,
      questionCount: 15,
      difficulty: 3,
      curriculumObjective: objective,
      curriculumPosition: objective?.order || null,
      curriculumTotal: totalObjectives,
    }
  })
}

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error || `Request failed: ${res.status}`)
  }
  return res.json()
}

/**
 * Fetch the learner's next personalized adaptive lesson
 */
export async function fetchNextAdaptiveLesson({
  languageId,
  topicId = null,
  preferredLang = 'en',
  level = 'beginner',
  goal = 'conversation',
}) {
  // 1. Try server
  try {
    const params = new URLSearchParams({
      languageId,
      goal,
      level,
      preferredLanguage: preferredLang,
      preferredLang,
      ...(topicId ? { topicId } : {}),
    })
    const data = await apiFetch(`/lessons/adaptive?${params}`)
    if (data && data.exercises && data.exercises.length > 0) return data
  } catch {
    // fall through
  }

  // 2. Client-side Adaptive Engine (Authoritative offline/local)
  return generateAdaptiveLesson({
    langId: languageId,
    preferredLang,
    topicId,
    level,
    goal,
  })
}

/**
 * Fetch dynamic lessons for continuous stream
 */
export async function fetchDynamicLessons({
  languageId,
  goal = 'conversation',
  level = 'beginner',
  count = 6,
  preferredLang = 'en',
}) {
  try {
    return generateLessonSequence({
      langId: languageId,
      preferredLang,
      level,
      goal,
      count,
    })
  } catch {
    return getLessonsForLanguage(languageId, preferredLang)
  }
}

/**
 * Fetch a lesson by ID (handles adaptive sessions, topic IDs, and legacy IDs)
 */
export async function fetchLessonById({
  languageId,
  lessonId,
  preferredLangId = 'en',
  level = 'beginner',
  goal = 'conversation',
}) {
  if (!lessonId) {
    return fetchNextAdaptiveLesson({ languageId, preferredLang: preferredLangId, level, goal })
  }

  // Match adaptive session pattern: {lang}-adaptive-{topic}(?:-{timestamp})?
  const adaptiveMatch = lessonId.match(/^(\w+)-adaptive-([a-zA-Z0-9_]+)(?:-(.+))?$/)
  if (adaptiveMatch) {
    const topicId = adaptiveMatch[2]
    return generateAdaptiveLesson({
      langId: languageId,
      preferredLang: preferredLangId,
      topicId,
      level,
      goal,
    })
  }

  // Match topic-based dynamic pattern: {lang}-gen-{topic}-{index}
  const genMatch = lessonId.match(/^(\w+)-gen-(\w+)-(\d+)$/)
  if (genMatch) {
    const topicId = genMatch[2]
    return generateAdaptiveLesson({
      langId: languageId,
      preferredLang: preferredLangId,
      topicId,
      level,
      goal,
    })
  }

  // Check static lesson fallback
  const staticLesson = getStaticLessonById(languageId, lessonId, preferredLangId)
  if (staticLesson && staticLesson.exercises) return staticLesson

  // Fallback: Generate adaptive lesson for this topic
  return generateAdaptiveLesson({
    langId: languageId,
    preferredLang: preferredLangId,
    topicId: lessonId.replace(`${languageId}-`, ''),
    level,
    goal,
  })
}

/**
 * Generate a personalized learning plan
 */
export async function generatePersonalizedPlan({
  languageId,
  ageRange,
  goal,
  level,
  assessmentScore,
  dailyGoal,
}) {
  try {
    const data = await apiFetch('/learning-plan', {
      method: 'POST',
      body: JSON.stringify({ languageId, ageRange, goal, level, assessmentScore, dailyGoal }),
    })
    if (data && data.focusAreas) return data
  } catch {}

  return generateLocalPlan({ goal, assessmentScore, dailyGoal })
}

/**
 * Fetch assessment questions for initial placement
 */
export async function fetchAssessmentQuestions(
  optionsOrLangId,
  preferredLanguage = 'en',
  limit = 15
) {
  const isObject = typeof optionsOrLangId === 'object' && optionsOrLangId !== null
  const languageId = isObject ? optionsOrLangId.languageId : optionsOrLangId
  const prefLang = isObject
    ? (optionsOrLangId.preferredLanguage || optionsOrLangId.preferredLang || preferredLanguage)
    : preferredLanguage
  const ageRange = isObject ? (optionsOrLangId.ageRange || 'adult') : 'adult'
  const goal = isObject ? (optionsOrLangId.goal || 'conversation') : 'conversation'
  const count = isObject ? (optionsOrLangId.count || limit) : limit

  try {
    const params = new URLSearchParams({ languageId, preferredLanguage: prefLang, ageRange, goal, count })
    const data = await apiFetch(`/assessment/questions?${params}`)
    if (data.questions && data.questions.length >= count) return data.questions
  } catch {}

  // Fallback to client-side progressive 15-question assessment suite
  return generateAssessmentSuite(languageId, prefLang, { ageRange, goal, count })
}

// ── Local plan fallback ────────────────────────────────────────────────────────
function generateLocalPlan({ goal, assessmentScore, dailyGoal }) {
  const focusMap = {
    travel:       ['Travel phrases', 'Directions & Transport', 'Restaurants', 'Accommodation'],
    conversation: ['Everyday conversation', 'Essential vocabulary', 'Listening & Speaking'],
    work:         ['Professional vocabulary', 'Formal greetings', 'Numbers & Finance'],
    study:        ['Grammar fundamentals', 'Reading & Writing', 'Vocabulary building'],
    family:       ['Family terms & relations', 'Everyday conversation', 'Expressing emotions'],
    culture:      ['Cultural phrases', 'Festivals & traditions', 'Food & music'],
    fun:          ['Popular expressions', 'Entertainment & media', 'Games & sports'],
  }

  const startingLevel =
    assessmentScore == null
      ? 'Beginner'
      : assessmentScore <= 30
      ? 'Beginner'
      : assessmentScore <= 60
      ? 'Elementary'
      : assessmentScore <= 80
      ? 'Intermediate'
      : 'Advanced'

  return {
    startingLevel,
    goal: goal ? goal.charAt(0).toUpperCase() + goal.slice(1) : 'Conversation',
    dailyPractice: `${dailyGoal || 10} min`,
    focusAreas: focusMap[goal] || focusMap.conversation,
    recommendedFirstLesson: 'Greetings & Introductions',
    generatedAt: new Date().toISOString(),
  }
}
