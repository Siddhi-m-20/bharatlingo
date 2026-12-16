/**
 * Duolingo-Style Lesson Queue & Mistake Review Engine — BharatLingo
 *
 * Enforces two core pedagogical rules:
 * 1. During the initial lesson pass (Q1..QN), ZERO repetition is allowed.
 * 2. Any exercise answered incorrectly (and not skipped) is queued into an
 *    in-lesson Mistake Review Round at the end of the lesson so the learner
 *    actively corrects every mistake before completing the lesson.
 */

export const MAX_MISTAKE_RETRIES = 2

export function createLessonQueueState(exercises = []) {
  const list = Array.isArray(exercises) ? [...exercises] : []
  return {
    baseExercises: list,
    baseCount: list.length,
    currentIndex: 0,
    isMistakeReviewMode: false,
    activeMistake: null,
    mistakeQueue: [],
    totalMistakesQueued: 0,
    mistakesFixed: 0,
    firstAttemptResults: [],
    stepCounter: 0,
    isFinished: list.length === 0,
  }
}

export function getActiveExercise(state) {
  if (!state || state.isFinished) return null
  if (state.isMistakeReviewMode) {
    return state.activeMistake?.exercise || null
  }
  return state.baseExercises[state.currentIndex] || null
}

/**
 * Record the result of answering the active exercise.
 * Returns { nextState, queuedForMistakeReview, reQueuedAgain, mistakeFixed }.
 */
export function recordLessonQueueAnswer(state, { isCorrect, skipped = false, xp = 0 }) {
  if (!state || state.isFinished) {
    return {
      nextState: state,
      queuedForMistakeReview: false,
      reQueuedAgain: false,
      mistakeFixed: false,
    }
  }

  // Normal pass (Q1..QN)
  if (!state.isMistakeReviewMode) {
    const activeEx = state.baseExercises[state.currentIndex]
    const nextFirstAttempts = [
      ...state.firstAttemptResults,
      { index: state.currentIndex, isCorrect, skipped, xp },
    ]

    if (!isCorrect && !skipped && activeEx) {
      const nextQueue = [
        ...state.mistakeQueue,
        {
          exercise: activeEx,
          originalIndex: state.currentIndex,
          retries: 0,
        },
      ]
      return {
        nextState: {
          ...state,
          firstAttemptResults: nextFirstAttempts,
          mistakeQueue: nextQueue,
          totalMistakesQueued: state.totalMistakesQueued + 1,
        },
        queuedForMistakeReview: true,
        reQueuedAgain: false,
        mistakeFixed: false,
      }
    }

    return {
      nextState: {
        ...state,
        firstAttemptResults: nextFirstAttempts,
      },
      queuedForMistakeReview: false,
      reQueuedAgain: false,
      mistakeFixed: false,
    }
  }

  // Mistake Review Round
  if (isCorrect) {
    return {
      nextState: {
        ...state,
        mistakesFixed: state.mistakesFixed + 1,
      },
      queuedForMistakeReview: false,
      reQueuedAgain: false,
      mistakeFixed: true,
    }
  }

  // Still incorrect during mistake review: re-queue to end up to MAX_MISTAKE_RETRIES
  if (!skipped && state.activeMistake && state.activeMistake.retries < MAX_MISTAKE_RETRIES) {
    const reQueuedItem = {
      ...state.activeMistake,
      retries: state.activeMistake.retries + 1,
    }
    return {
      nextState: {
        ...state,
        mistakeQueue: [...state.mistakeQueue, reQueuedItem],
      },
      queuedForMistakeReview: false,
      reQueuedAgain: true,
      mistakeFixed: false,
    }
  }

  return {
    nextState: state,
    queuedForMistakeReview: false,
    reQueuedAgain: false,
    mistakeFixed: false,
  }
}

/**
 * Advance to the next exercise, entering the Mistake Review Round once
 * the initial pass finishes if any mistakes were queued.
 */
export function advanceLessonQueue(state) {
  if (!state || state.isFinished) return state

  const nextStep = state.stepCounter + 1

  if (!state.isMistakeReviewMode) {
    if (state.currentIndex < state.baseCount - 1) {
      return {
        ...state,
        currentIndex: state.currentIndex + 1,
        stepCounter: nextStep,
      }
    }

    // Finished initial non-repeating pass -> enter Mistake Review if any mistakes exist!
    if (state.mistakeQueue.length > 0) {
      const [firstMistake, ...rest] = state.mistakeQueue
      return {
        ...state,
        isMistakeReviewMode: true,
        activeMistake: firstMistake,
        mistakeQueue: rest,
        stepCounter: nextStep,
      }
    }

    return {
      ...state,
      isFinished: true,
      stepCounter: nextStep,
    }
  }

  // Advancing within Mistake Review Round
  if (state.mistakeQueue.length > 0) {
    const [nextMistake, ...rest] = state.mistakeQueue
    return {
      ...state,
      activeMistake: nextMistake,
      mistakeQueue: rest,
      stepCounter: nextStep,
    }
  }

  return {
    ...state,
    activeMistake: null,
    isFinished: true,
    stepCounter: nextStep,
  }
}

export function getLessonProgressPercent(state) {
  if (!state || state.baseCount === 0) return 0
  if (state.isFinished) return 100
  if (!state.isMistakeReviewMode) {
    const totalExpected = state.baseCount + state.mistakeQueue.length
    return Math.min(95, Math.round(((state.currentIndex + 1) / Math.max(1, totalExpected)) * 100))
  }
  const remaining = 1 + state.mistakeQueue.length
  const total = state.baseCount + Math.max(1, state.totalMistakesQueued)
  return Math.min(98, Math.round(((total - remaining + 1) / total) * 100))
}
