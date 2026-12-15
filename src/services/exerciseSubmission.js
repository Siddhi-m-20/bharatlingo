import { validateAnswer } from './answerValidation.js'
import { getLocalizedExplanation } from './explanationService.js'
import { recordMistake, resolveMistake } from './mistakeService.js'
import { recordExerciseAttempt } from './learnerModel.js'
import { computeExerciseReward, isEventProcessed } from './rewardEngine.js'

export function submitExerciseAnswer({ languageId, exercise, input, interfaceLang = 'en', conceptId = null, eventId = null, isMastered = false }) {
  if (!languageId || !exercise) {
    return { ok: false, error: 'missing-args' }
  }

  // Idempotency: skip reward/mistake/mastery for duplicate events
  const eventProcessed = eventId ? isEventProcessed(eventId) : false

  const accepted = exercise.acceptableAnswerVariants || exercise.acceptedAnswers || []
  const validation = validateAnswer(input, accepted)
  const isCorrect = validation.correct

  const originalResponse = input

  const explanationKey = exercise.explanationKey || (isCorrect ? 'correct' : 'incorrect')
  const explanation = getLocalizedExplanation(explanationKey, interfaceLang)
  const explanationText = explanation.text || (isCorrect ? 'Correct.' : 'Incorrect.')

  const reward = eventProcessed
    ? { xp: 0, gems: 0, dedupeKey: eventId, eligibleForMasteryBonus: false, eventProcessed: true }
    : computeExerciseReward({
        languageId,
        exerciseType: exercise.type || 'exercise',
        isCorrect,
        isMastered,
        answer: input,
        eventId,
      })

  if (eventProcessed) {
    // Duplicate event: no further state mutation
    return {
      ok: true,
      validation,
      isCorrect,
      explanation: { text: explanationText, fallback: explanation.fallback },
      originalResponse,
      reward,
      eventProcessed: true,
    }
  }

  if (!isCorrect) {
    recordMistake({ word: exercise.targetWord || exercise.correctAnswer, translation: exercise.meaning }, languageId)
  } else {
    if (exercise.targetWord) resolveMistake(exercise.targetWord, languageId)
  }

  try {
    recordExerciseAttempt(languageId, exercise, isCorrect, { conceptId })
  } catch (e) {
    return {
      ok: false,
      error: 'mastery-update-failed',
      validation,
      isCorrect,
      explanation: { text: explanationText, fallback: explanation.fallback },
      originalResponse,
      reward,
    }
  }

  return {
    ok: true,
    validation,
    isCorrect,
    explanation: { text: explanationText, fallback: explanation.fallback },
    originalResponse,
    reward,
  }
}
