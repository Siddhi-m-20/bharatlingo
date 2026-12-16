import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../services/auth'
import { useProgress } from '../../services/progress'
import { fetchLessonById, fetchNextAdaptiveLesson } from '../../services/dynamicLessonService'
import { getLanguageById } from '../../data/languages'
import { recordExerciseAttempt } from '../../services/learnerModel'
import { submitExerciseAnswer } from '../../services/exerciseSubmission'
import { persistLearnerStats } from '../../services/dbService'
import QuestionCard from '../../components/QuestionCard'
import Button from '../../components/Button'
import ProgressBar from '../../components/ProgressBar'
import AudioButton from '../../components/AudioButton'
import WordBank from '../../components/WordBank/WordBank'
import SpeakingExercise from '../../components/SpeakingExercise/SpeakingExercise'
import MatchingExercise from '../../components/MatchingExercise/MatchingExercise'
import ListeningExercise from '../../components/ListeningExercise/ListeningExercise'
import CelebrationModal from '../../components/CelebrationModal/CelebrationModal'
import { audioFX } from '../../utils/audioFX'
import SentenceOrderExercise from '../../components/SentenceOrderExercise/SentenceOrderExercise'
import ReadingExercise from '../../components/ReadingExercise/ReadingExercise'
import { digitToLanguageWord, sanitizeLanguageOptions, getPromptText, getLocalizedTopicName } from '../../data/translations.js'
import { localizeLesson, translateMeaning } from '../../data/lessons/index'
import { Sparkles, Crown, Brain, Lightbulb, RotateCcw } from 'lucide-react'
import { triggerConfetti } from '../../utils/confetti'
import { ttsService } from '../../services/audio/AudioService'
import { useTheme } from '../../services/themeContext'
import {
  createLessonQueueState,
  getActiveExercise,
  recordLessonQueueAnswer,
  advanceLessonQueue,
  getLessonProgressPercent,
} from '../../services/lessonQueue'

export default function Lesson() {
  const { lessonId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = useTheme()
  const {
    gems,
    spendGems,
    addXP,
    updateStreak,
    completeLesson,
    completeLegendaryLesson,
    unlockAchievement,
  } = useProgress()

  const isLegendary = new URLSearchParams(window.location.search).get('mode') === 'legendary'

  const [lesson, setLesson] = useState(null)
  const [nextLesson, setNextLesson] = useState(null)
  const [queueState, setQueueState] = useState(() => createLessonQueueState([]))
  const [lastQueueOutcome, setLastQueueOutcome] = useState({ queuedForMistakeReview: false, reQueuedAgain: false, mistakeFixed: false })
  const [answers, setAnswers] = useState([])
  const [showResult, setShowResult] = useState(false)
  const [selectedAnswer, setSelectedAnswer] = useState('')
  const [hintVisible, setHintVisible] = useState(false)
  const [currentExplanation, setCurrentExplanation] = useState(null)
  const [lessonComplete, setLessonComplete] = useState(false)
  const [perfectLesson, setPerfectLesson] = useState(true)
  const [streakResult, setStreakResult] = useState({ increased: false, newStreak: 1 })
  const [totalXPEarned, setTotalXPEarned] = useState(0)

  const activeExercise = getActiveExercise(queueState)
  const isMistakeReviewMode = Boolean(queueState?.isMistakeReviewMode)
  const remainingMistakesCount = isMistakeReviewMode
    ? 1 + (queueState?.mistakeQueue?.length || 0)
    : (queueState?.mistakeQueue?.length || 0)
  const progressPercent = getLessonProgressPercent(queueState)
  const isFinalStep = isMistakeReviewMode
    ? (queueState?.mistakeQueue?.length || 0) === 0
    : (queueState?.currentIndex >= Math.max(0, (queueState?.baseCount || 1) - 1) && (queueState?.mistakeQueue?.length || 0) === 0)

  const exerciseStartTimeRef = useRef(Date.now())
  const lessonStartTimeRef = useRef(Date.now())

  // Stop audio when leaving lesson
  useEffect(() => {
    return () => {
      ttsService.stop()
    }
  }, [])

  useEffect(() => {
    if (!user?.learningLanguage) {
      navigate('/onboarding')
      return
    }

    let cancelled = false
    const preferredLang = user.preferredLanguage || 'en'

    async function loadLesson() {
      // Fetch lesson — supports adaptive session IDs, topic IDs, and static IDs
      let loadedLesson = await fetchLessonById({
        languageId: user.learningLanguage,
        lessonId,
        preferredLangId: preferredLang,
        level: user.level || 'beginner',
        goal: user.goal || 'conversation',
      })

      if (!loadedLesson) {
        navigate('/dashboard')
        return
      }

if (cancelled) return

      // Ensure all exercises, prompts, options, and word meanings are 100% localized to preferred language
      const localizedLesson = localizeLesson(loadedLesson, user.learningLanguage, preferredLang)
      const finalLesson = localizedLesson || loadedLesson
      setLesson(finalLesson)
      setQueueState(createLessonQueueState(finalLesson?.exercises || []))
      setLastQueueOutcome({ queuedForMistakeReview: false, reQueuedAgain: false, mistakeFixed: false })
      setAnswers([])
      setSelectedAnswer('')
      setCurrentExplanation(null)
      setShowResult(false)
      setHintVisible(false)
      setLessonComplete(false)
      setPerfectLesson(true)
      setTotalXPEarned(0)
      exerciseStartTimeRef.current = Date.now()
      lessonStartTimeRef.current = Date.now()
      ttsService.stop()

      // Pre-fetch a following adaptive lesson
      try {
        const following = await fetchNextAdaptiveLesson({
          languageId: user.learningLanguage,
          preferredLang,
          level: user.level || 'beginner',
          goal: user.goal || 'conversation',
        })
        if (!cancelled) setNextLesson(following)
      } catch {}
    }

    loadLesson()
    return () => { cancelled = true }
  }, [lessonId, user?.learningLanguage, user?.preferredLanguage, user?.goal, navigate])

  const handleAnswer = (answer, { skipped = false } = {}) => {
    if (showResult || !lesson || !activeExercise) return

    const timeSpentMs = Date.now() - exerciseStartTimeRef.current
    setSelectedAnswer(answer)
    const currentExerciseData = activeExercise

    // Grade through the submission pipeline (validation -> explanation -> mistake -> mastery)
    let isCorrect = false
    let explanation = null
    let submissionHandled = false
    let reward = null

    if (skipped) {
      isCorrect = false
    } else if (currentExerciseData.type === 'matching' || answer === 'matched_all') {
      isCorrect = true
    } else {
      const eventId = `${lessonId}:${queueState.stepCounter}:${answers.length}`
      const submission = submitExerciseAnswer({
        languageId: user?.learningLanguage || 'hi',
        exercise: currentExerciseData,
        input: answer,
        interfaceLang: user?.preferredLanguage || 'en',
        eventId,
      })
      if (submission.ok) {
        isCorrect = submission.isCorrect
        explanation = submission.explanation
        submissionHandled = true
        reward = submission.reward
      }
    }

    if (!submissionHandled) {
      const learnerStats = recordExerciseAttempt(user.learningLanguage, currentExerciseData, isCorrect, { timeSpentMs })
      if (user?.id && learnerStats) persistLearnerStats(user.id, learnerStats)
    }

    setCurrentExplanation(explanation)

    if (!isCorrect) {
      if (!skipped) audioFX.playWrong()
      setPerfectLesson(false)
    } else {
      audioFX.playCorrect()
    }

    const baseXp = isCorrect ? (isMistakeReviewMode ? 5 : (reward?.xp ?? (currentExerciseData.xp || 10))) : 0
    const {
      nextState,
      queuedForMistakeReview,
      reQueuedAgain,
      mistakeFixed,
    } = recordLessonQueueAnswer(queueState, { isCorrect, skipped, xp: baseXp })

    setQueueState(nextState)
    setLastQueueOutcome({ queuedForMistakeReview, reQueuedAgain, mistakeFixed })
    setAnswers((prev) => [
      ...prev,
      {
        step: queueState.stepCounter,
        answer,
        isCorrect,
        skipped,
        xp: baseXp,
        isMistakeReview: isMistakeReviewMode,
      },
    ])
    setShowResult(true)

    if (isCorrect && baseXp > 0) {
      addXP(baseXp)
      setTotalXPEarned((prev) => prev + baseXp)
    }
  }

  const handleNext = () => {
    if (!lesson) return
    const nextQueue = advanceLessonQueue(queueState)
    if (nextQueue.isFinished) {
      setQueueState(nextQueue)
      // Use honest first-attempt results for lesson accuracy & mastery analytics
      completeLessonFlow(nextQueue.firstAttemptResults.length > 0 ? nextQueue.firstAttemptResults : answers)
      return
    }

    setQueueState(nextQueue)
    setLastQueueOutcome({ queuedForMistakeReview: false, reQueuedAgain: false, mistakeFixed: false })
    setShowResult(false)
    setSelectedAnswer('')
    setHintVisible(false)
    setCurrentExplanation(null)
    exerciseStartTimeRef.current = Date.now()
  }

  const completeLessonFlow = async (latestAnswers = answers) => {
    try {
      audioFX.playVictory()
      triggerConfetti()
    } catch {}

    try {
      const finalStreak = updateStreak()
      if (finalStreak) setStreakResult(finalStreak)
    } catch (err) {
      console.error('Error updating streak:', err)
    }

    const correctCount = latestAnswers.filter((a) => a.isCorrect).length
    const accuracy = Math.round((correctCount / Math.max(1, lesson?.exercises?.length || 1)) * 100)
    const baseBonus = isLegendary ? 40 : 15
    const earnedXP = latestAnswers.reduce((sum, answer) => sum + (answer.xp || 0), 0) + baseBonus
    const isPerfect = latestAnswers.length > 0 && latestAnswers.every((answer) => answer.isCorrect)

    try {
      addXP(baseBonus)
      setTotalXPEarned((prev) => prev + baseBonus)
    } catch {}

    const stableLessonId = lesson?.topicId
      ? `${user.learningLanguage}-adaptive-${lesson.topicId}`
      : lessonId

    try {
      if (isLegendary) {
        if (completeLegendaryLesson) {
          await completeLegendaryLesson(stableLessonId)
        }
      } else {
        await completeLesson(stableLessonId, {
          xpEarned: earnedXP,
          accuracy,
          isPerfect,
          exercisesCompleted: latestAnswers.length,
          durationSeconds: Math.max(1, Math.round((Date.now() - lessonStartTimeRef.current) / 1000)),
        })
      }
    } catch (err) {
      console.error('Error saving lesson completion:', err)
    }

    try {
      if (perfectLesson) {
        unlockAchievement('perfect_lesson')
      }
    } catch {}

    // Refresh next adaptive recommendation based on completed performance
    try {
      const refreshedNext = await fetchNextAdaptiveLesson({
        languageId: user.learningLanguage,
        preferredLang: user.preferredLanguage || 'en',
        level: user.level || 'beginner',
        goal: user.goal || 'conversation',
      })
      if (refreshedNext) setNextLesson(refreshedNext)
    } catch {}

    setLessonComplete(true)
  }

  const handleContinueNextLesson = async () => {
    if (nextLesson?.id) {
      navigate(`/lesson/${nextLesson.id}`)
    } else {
      try {
        const following = await fetchNextAdaptiveLesson({
          languageId: user.learningLanguage,
          preferredLang: user.preferredLanguage || 'en',
          level: user.level || 'beginner',
          goal: user.goal || 'conversation',
        })
        if (following?.id) {
          navigate(`/lesson/${following.id}`)
          return
        }
      } catch {}
      navigate('/dashboard')
    }
  }

  const handleReplayTopic = () => {
    const topicId = lesson?.topicId || lesson?.id || 'greetings'
    const newSessionId = `adaptive_${user.learningLanguage}_${topicId}_${Date.now()}`
    navigate(`/lesson/${newSessionId}`)
  }

  const handlePracticeWeak = () => {
    navigate('/practice')
  }

  const handleShowHint = () => {
    if (showResult || !lesson) return
    setHintVisible(true)
  }

  const handleSkipSpeaking = () => handleAnswer('', { skipped: true })

  const getCorrectAnswerLabel = (exercise) => {
    if (!exercise) return ''
    if (exercise.type === 'matching') return t('match_words_meanings') || 'Match every word with its meaning'
    if (exercise.isScriptExercise) return exercise.correctAnswer || exercise.targetWord || ''
    const prefCode = user?.preferredLanguage || 'en'
    const isTarget = exercise.type === 'fill-blank' || (exercise.word && exercise.correctAnswer === exercise.word)
    if (!isTarget && prefCode !== 'en') {
      const cleanAns = digitToLanguageWord(exercise.correctAnswer, prefCode)
      return translateMeaning(cleanAns, prefCode)
    }
    return exercise.correctAnswer || exercise.targetWord || ''
  }

  const getExerciseHeader = () => {
    const curEx = activeExercise
    const prefLang = user?.preferredLanguage || 'en'

    // Skill / Category detection
    const cat = (curEx?.category || curEx?.skill || curEx?.type || '').toLowerCase()
    let categoryKey = 'vocabulary'
    if (cat.startsWith('script_') || curEx?.isScriptExercise) {
      categoryKey = 'script_foundation_tag'
    } else if (cat === 'grammar' || cat === 'sentence-order' || cat === 'fill-blank') {
      categoryKey = 'grammar'
    } else if (cat === 'listening') {
      categoryKey = 'listening_practice'
    } else if (cat === 'speaking') {
      categoryKey = 'speaking_practice'
    } else if (cat === 'reading') {
      categoryKey = 'reading_practice'
    } else {
      categoryKey = 'vocabulary'
    }

    const localizedCategory = t(categoryKey) || (categoryKey === 'script_foundation_tag' ? 'Script Foundation' : categoryKey === 'vocabulary' ? 'Vocabulary' : 'Grammar & Syntax')

    // Localized topic if available
    let localizedTopic = ''
    if (lesson?.topicId || lesson?.topic) {
      localizedTopic = getLocalizedTopicName(lesson.topicId || lesson.topic, prefLang)
    }

    if (localizedTopic && localizedTopic.toLowerCase() !== localizedCategory.toLowerCase()) {
      return `${localizedTopic} • ${localizedCategory}`
    }
    return localizedCategory
  }

  const renderExercise = () => {
    if (!lesson || !activeExercise) return null
    const exercise = activeExercise

    switch (exercise.type) {
      case 'sentence-order':
        return (
          <SentenceOrderExercise
            prompt={exercise.prompt}
            words={exercise.words}
            sentence={exercise.sentence}
            correctAnswer={exercise.correctAnswer}
            languageId={user?.learningLanguage || 'hi'}
            onSubmit={handleAnswer}
            disabled={showResult}
            showResult={showResult}
          />
        )


      case 'reading':
        return (
          <ReadingExercise
            prompt={exercise.prompt}
            passage={exercise.passage}
            question={exercise.question}
            options={exercise.options}
            correctAnswer={exercise.correctAnswer}
            languageId={user?.learningLanguage || 'hi'}
            onSubmit={handleAnswer}
            disabled={showResult}
            showResult={showResult}
          />
        )

      case 'picture-choice':
      case 'picture_choice':
      case 'visual-match':
      case 'visual_match':
      case 'multiple-choice': {
        const langCode = user?.learningLanguage || 'hi'
        const prefCode = user?.preferredLanguage || 'en'

        // Specialized Duolingo-style Script Foundation Card (Vowels, Consonants, Small Words)
        if (exercise.isScriptExercise) {
          const card = exercise.scriptCard || null
          const isLargeScriptOptions = card?.optionStyle === 'large-script'
          const scriptOptions = Array.isArray(exercise.options) ? exercise.options : []

          return (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <Sparkles size={12} />
                  <span>{t('script_foundation_tag') || 'Script Foundation'}</span>
                </span>
              </div>

              <h3 className="text-xl md:text-2xl font-bold text-[#25231F] dark:text-white">
                {exercise.prompt}
              </h3>

              {/* Visual Script Character / Word Breakdown Hero Card */}
              {card && (
                <div className="p-5 md:p-6 rounded-2xl bg-gradient-to-br from-[#F7F5EF] via-white to-emerald-50/50 dark:from-slate-800/80 dark:via-slate-900 dark:to-emerald-950/20 border-2 border-[#E8E6E0] dark:border-slate-700 flex flex-col items-center text-center gap-3">
                  {card.mode === 'letter-intro' && (
                    <>
                      <div className="text-6xl md:text-7xl font-black text-[#25231F] dark:text-white tracking-wide leading-tight select-none">
                        {card.char}
                      </div>
                      <div className="flex items-center gap-2">
                        <AudioButton text={card.audioText || card.char} languageId={langCode} />
                        {card.exampleWord && (
                          <span className="text-xs font-bold px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-[#E8E6E0] dark:border-slate-700 text-[#77736B] dark:text-slate-300">
                            {t('script_example_in') || 'In word'}: <strong className="text-[#25231F] dark:text-white">{card.exampleWord}</strong> ({card.exampleMeaning})
                          </span>
                        )}
                      </div>
                    </>
                  )}

                  {card.mode === 'sound-prompt' && (
                    <>
                      <div className="px-5 py-2.5 rounded-2xl bg-[#0B8F62]/10 dark:bg-emerald-950/50 border border-[#0B8F62]/25 text-3xl md:text-4xl font-black text-[#0B8F62] dark:text-emerald-300">
                        “{card.sound}”
                      </div>
                      {card.cue && (
                        <p className="text-xs font-semibold text-[#77736B] dark:text-slate-400">
                          {card.cue}
                        </p>
                      )}
                      <AudioButton text={card.audioText} languageId={langCode} />
                    </>
                  )}

                  {card.mode === 'word-anchor' && (
                    <>
                      <div className="text-4xl md:text-5xl font-black text-[#25231F] dark:text-white">
                        {card.char}
                      </div>
                      {card.subLabel && (
                        <span className="text-xs font-bold text-[#0B8F62] dark:text-emerald-400">
                          {card.subLabel}
                        </span>
                      )}
                      <AudioButton text={card.audioText || card.char} languageId={langCode} />
                    </>
                  )}

                  {card.mode === 'word-breakdown' && (
                    <>
                      <div className="text-4xl md:text-5xl font-black text-[#25231F] dark:text-white tracking-wide">
                        {card.word}
                      </div>
                      {Array.isArray(card.parts) && card.parts.length > 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          {card.parts.map((part, pIdx) => (
                            <div key={pIdx} className="flex items-center gap-2">
                              <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-[#E8E6E0] dark:border-slate-700 shadow-xs flex flex-col items-center min-w-[54px]">
                                <span className="text-xl font-black text-[#25231F] dark:text-white leading-none">
                                  {part.char}
                                </span>
                                <span className="text-[11px] font-bold text-[#0B8F62] dark:text-emerald-400 mt-1">
                                  {part.roman}
                                </span>
                              </div>
                              {pIdx < card.parts.length - 1 && (
                                <span className="text-sm font-black text-[#77736B] dark:text-slate-500">+</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <AudioButton text={card.audioText || card.word} languageId={langCode} />
                    </>
                  )}

                  {card.mode === 'meaning-prompt' && (
                    <>
                      <div className="text-2xl md:text-3xl font-black text-[#25231F] dark:text-white">
                        {card.meaning}
                      </div>
                      <AudioButton text={card.audioText} languageId={langCode} />
                    </>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {scriptOptions.map((option, index) => {
                  const isMatch = option === exercise.correctAnswer
                  return (
                    <motion.button
                      key={index}
                      type="button"
                      className={`
                        ${isLargeScriptOptions ? 'py-5 px-4 text-center text-2xl md:text-3xl font-black' : 'p-4 text-center text-lg font-bold'}
                        rounded-2xl border-2 transition-all
                        ${showResult && isMatch
                          ? 'border-[#2F9E69] bg-emerald-100 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400'
                          : selectedAnswer === option
                            ? showResult
                              ? 'border-[#D84B42] bg-rose-100 text-rose-950 dark:bg-rose-950/70 dark:text-rose-100 dark:border-rose-400'
                              : 'border-[#0B8F62] bg-emerald-50 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 ring-2 ring-emerald-500/40 shadow-sm'
                          : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62]/50 dark:hover:border-emerald-400/70 text-[#25231F] dark:text-slate-100'
                        }
                        ${showResult ? 'cursor-not-allowed' : 'cursor-pointer'}
                      `}
                      onClick={() => !showResult && handleAnswer(option)}
                      disabled={showResult}
                      whileHover={!showResult ? { scale: 1.02 } : {}}
                      whileTap={!showResult ? { scale: 0.98 } : {}}
                    >
                      <span>{option}</span>
                    </motion.button>
                  )
                })}
              </div>
            </div>
          )
        }

        const isTarget = exercise.type === 'fill-blank' || (exercise.word && exercise.correctAnswer === exercise.word)
        const optionLang = isTarget ? langCode : prefCode
        const cleanCorrect = digitToLanguageWord(exercise.correctAnswer, optionLang)
        const rawOptions = (exercise.options && exercise.options.length > 0)
          ? exercise.options.map((opt) => {
              const optStr = typeof opt === 'string' ? opt : opt?.word || opt?.text || opt?.label || ''
              return (optionLang !== 'en' && !isTarget) ? translateMeaning(optStr, optionLang) : optStr
            })
          : []
        const translatedCorrect = (!isTarget && optionLang !== 'en')
          ? translateMeaning(cleanCorrect, optionLang)
          : cleanCorrect
        const sanitizedOptions = sanitizeLanguageOptions(rawOptions, translatedCorrect, optionLang)

        const targetLangObj = getLanguageById(langCode)
        const targetLangName = targetLangObj?.nativeName || targetLangObj?.name || 'target language'

        let displayPrompt = exercise.prompt || ''
        const quotedMatch = displayPrompt.match(/["'](.*?)["']/)
        const extractedWord = quotedMatch ? quotedMatch[1] : (exercise.targetWord || exercise.word || exercise.translation || '')

        if (isTarget) {
          // Meaning -> Target Word question: prompt word MUST be in learner's preferred language (e.g. "बहीण", never English "Sister")
          const rawMeaning = exercise.translation || extractedWord
          const translatedSource = prefCode !== 'en' ? translateMeaning(rawMeaning, prefCode) : rawMeaning
          displayPrompt = getPromptText('translate_to_target', prefCode, targetLangName, translatedSource)
        } else {
          // Target Word -> Meaning question: prompt word is target script (e.g. "બહેન")
          const targetWord = exercise.targetWord || exercise.word || extractedWord
          displayPrompt = getPromptText('meaning', prefCode, targetLangName, targetWord)
        }

        return (
          <div className="space-y-4">
            <h3 className="text-xl md:text-2xl font-semibold text-[#25231F] dark:text-white mb-6">
              {displayPrompt}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sanitizedOptions.map((option, index) => {
                const isMatch = option === translatedCorrect || option === cleanCorrect || option === exercise.correctAnswer
                return (
                  <motion.button
                    key={index}
                    type="button"
                    className={`
                      p-4 rounded-xl border-2 text-left transition-all
                      ${showResult && isMatch
                        ? 'border-[#2F9E69] bg-emerald-100 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-bold'
                        : selectedAnswer === option
                          ? showResult
                            ? 'border-[#D84B42] bg-rose-100 text-rose-950 dark:bg-rose-950/70 dark:text-rose-100 dark:border-rose-400 font-bold'
                            : 'border-[#0B8F62] bg-emerald-50 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-bold ring-2 ring-emerald-500/40 shadow-sm'
                        : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62]/50 dark:hover:border-emerald-400/70 text-[#25231F] dark:text-slate-100'
                      }
                      ${showResult ? 'cursor-not-allowed' : 'cursor-pointer'}
                    `}
                    onClick={() => !showResult && handleAnswer(option)}
                    disabled={showResult}
                    whileHover={!showResult ? { scale: 1.02 } : {}}
                    whileTap={!showResult ? { scale: 0.98 } : {}}
                  >
                    <span className="font-semibold">{option}</span>
                  </motion.button>
                )
              })}
            </div>
          </div>
        )
      }

      case 'translation':
        if (exercise.wordBank && exercise.wordBank.length > 0) {
          return (
            <WordBank
              prompt={exercise.prompt}
              wordBank={exercise.wordBank}
              correctAnswer={exercise.correctAnswer}
              onSubmit={handleAnswer}
              disabled={showResult}
              showResult={showResult}
              isCorrect={answers[answers.length - 1]?.isCorrect}
            />
          )
        }
        return (
          <div className="space-y-4">
            <h3 className="text-xl md:text-2xl font-semibold text-[#25231F] dark:text-white mb-6">
              {exercise.prompt}
            </h3>
            <input
              type="text"
              value={selectedAnswer}
              onChange={(e) => setSelectedAnswer(e.target.value)}
              className="w-full px-4 py-3 border-2 border-[#E8E6E0] dark:border-slate-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B8F62] focus:border-[#0B8F62] bg-white dark:bg-slate-800 text-[#25231F] dark:text-white placeholder:text-[#77736B] dark:placeholder:text-slate-400"
              placeholder={t('type_answer_placeholder') || 'Type your answer...'}
              disabled={showResult}
            />
            {!showResult && (
              <div className="flex justify-end pt-2">
                <Button
                  onClick={() => handleAnswer(selectedAnswer)}
                  disabled={!selectedAnswer.trim() || showResult}
                >
                  {t('check_answer') || 'Check Answer'}
                </Button>
              </div>
            )}
          </div>
        )

      case 'listening':
        return (
          <ListeningExercise
            prompt={exercise.prompt}
            audioText={exercise.audioText || exercise.audioTarget || exercise.correctAnswer}
            options={exercise.options || [exercise.correctAnswer]}
            correctAnswer={exercise.correctAnswer}
            languageId={user?.learningLanguage || 'hi'}
            selectedAnswer={selectedAnswer}
            onSelectAnswer={handleAnswer}
            showResult={showResult}
            disabled={showResult}
          />
        )

      case 'speaking':
        return (
          <SpeakingExercise
            prompt={exercise.prompt}
            targetWord={exercise.targetWord || exercise.correctAnswer}
            pronunciation={exercise.pronunciation}
            languageId={user?.learningLanguage || 'hi'}
            onSubmit={handleAnswer}
            onSkip={handleSkipSpeaking}
            disabled={showResult}
            showResult={showResult}
          />
        )

      case 'matching':
        return (
          <MatchingExercise
            prompt={exercise.prompt}
            pairs={exercise.pairs}
            onSubmit={handleAnswer}
            disabled={showResult}
            showResult={showResult}
          />
        )

      case 'fill-blank': {
        const instructionText = exercise.instruction || exercise.prompt || t('fill_blank') || 'Fill in the blank with the correct word'

        let sentenceWithBlank = exercise.blankedSentence || exercise.sentence || ''
        if (!sentenceWithBlank && exercise.sentenceContext && (exercise.word || exercise.correctAnswer)) {
          const w = exercise.word || exercise.correctAnswer
          sentenceWithBlank = exercise.sentenceContext.replace(w, '___')
        }
        if (!sentenceWithBlank && exercise.example && (exercise.word || exercise.correctAnswer)) {
          const w = exercise.word || exercise.correctAnswer
          sentenceWithBlank = exercise.example.replace(w, '___')
        }
        if (!sentenceWithBlank && exercise.prompt && exercise.prompt.includes('___')) {
          sentenceWithBlank = exercise.prompt.includes(':')
            ? exercise.prompt.split(':').slice(1).join(':').trim()
            : exercise.prompt
        }
        if (!sentenceWithBlank) {
          sentenceWithBlank = `... ___ ...`
        }

        const segments = sentenceWithBlank.split('___')

        return (
          <div className="space-y-6">
            <h3 className="text-xl md:text-2xl font-semibold text-[#25231F] dark:text-white">
              {instructionText}
            </h3>

            {/* Sentence Callout Card with Interactive Blank */}
            <div className="p-6 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-center my-4">
              <p className="text-2xl md:text-3xl font-bold tracking-wide text-slate-900 dark:text-white leading-relaxed">
                {segments.map((segment, idx) => (
                  <span key={idx}>
                    {segment}
                    {idx < segments.length - 1 && (
                      <span className={`inline-block min-w-[90px] px-3 py-1 mx-2 border-b-4 text-center font-black transition-all ${
                        showResult
                          ? selectedAnswer === exercise.correctAnswer
                            ? 'border-[#2F9E69] text-emerald-900 bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-100 rounded-lg'
                            : 'border-[#D84B42] text-rose-900 bg-rose-100 dark:bg-rose-950/70 dark:text-rose-100 rounded-lg'
                          : selectedAnswer
                            ? 'border-[#0B8F62] text-emerald-950 bg-emerald-50 dark:bg-emerald-950/70 dark:text-emerald-100 rounded-lg'
                            : 'border-amber-400 text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 rounded-lg animate-pulse'
                      }`}>
                        {selectedAnswer || '______'}
                      </span>
                    )}
                  </span>
                ))}
              </p>
              {exercise.audioText && (
                <div className="mt-4 flex justify-center">
                  <AudioButton text={exercise.audioText} languageId={user?.learningLanguage || 'hi'} />
                </div>
              )}
            </div>

            {exercise.options && exercise.options.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {exercise.options.map((option, index) => (
                  <motion.button
                    key={index}
                    type="button"
                    className={`
                      p-4 rounded-xl border-2 text-left transition-all
                      ${showResult && option === exercise.correctAnswer
                        ? 'border-[#2F9E69] bg-emerald-100 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-bold'
                        : selectedAnswer === option
                          ? showResult
                            ? 'border-[#D84B42] bg-rose-100 text-rose-950 dark:bg-rose-950/70 dark:text-rose-100 dark:border-rose-400 font-bold'
                            : 'border-[#0B8F62] bg-emerald-50 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-bold ring-2 ring-emerald-500/40 shadow-sm'
                        : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62]/50 dark:hover:border-emerald-400/70 text-[#25231F] dark:text-slate-100'
                      }
                      ${showResult ? 'cursor-not-allowed' : 'cursor-pointer'}
                    `}
                    onClick={() => !showResult && handleAnswer(option)}
                    disabled={showResult}
                    whileHover={!showResult ? { scale: 1.02 } : {}}
                    whileTap={!showResult ? { scale: 0.98 } : {}}
                  >
                    <span className="font-semibold">{option}</span>
                  </motion.button>
                ))}
              </div>
            ) : (
              <div>
                <input
                  type="text"
                  value={selectedAnswer}
                  onChange={(e) => setSelectedAnswer(e.target.value)}
                  className="w-full px-4 py-3 border-2 border-[#E8E6E0] dark:border-slate-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B8F62] bg-white dark:bg-slate-800 text-[#25231F] dark:text-white placeholder:text-[#77736B] dark:placeholder:text-slate-400"
                  placeholder={t('type_answer_placeholder') || 'Type your answer...'}
                  disabled={showResult}
                />
                {!showResult && (
                  <div className="flex justify-end pt-2">
                    <Button
                      onClick={() => handleAnswer(selectedAnswer)}
                      disabled={!selectedAnswer.trim() || showResult}
                    >
                      {t('check_answer') || 'Check Answer'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      }

      default: {
        return (
          <div className="text-center py-8 space-y-3">
            <p className="text-[#D84B42] font-semibold">{t('unknown_exercise_type') || 'Unknown exercise type'}: {exercise.type || 'undefined'}</p>
            <Button onClick={() => handleAnswer(exercise.correctAnswer || 'skip')}>
              {t('skip') || 'Skip'}
            </Button>
          </div>
        )
      }
    }
  }

  const renderResult = () => {
    const lastAnswer = answers[answers.length - 1]
    const isCorrect = lastAnswer?.isCorrect || false
    const wasSkipped = lastAnswer?.skipped || false
    const exercise = activeExercise

    return (
      <div className="text-center py-4 border-t border-[#E8E6E0] dark:border-slate-800 mt-6">
        <div className="flex items-center justify-center gap-2 mb-1">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className={`text-2xl font-bold ${wasSkipped ? 'text-gray-600 dark:text-gray-300' : isCorrect ? 'text-[#2F9E69]' : 'text-[#D84B42]'}`}
          >
            {wasSkipped
              ? (t('speaking_skipped') || 'Speaking skipped')
              : lastQueueOutcome.mistakeFixed
                ? (t('mistake_fixed_title') || '✓ Mistake Fixed!')
                : isCorrect
                  ? (t('excellent') || '✓ Excellent!')
                  : (t('not_quite') || '✗ Not quite right')}
          </motion.div>
        </div>

        {wasSkipped && (
          <p className="text-sm font-medium text-gray-600 dark:text-gray-300 mt-1">
            {t('no_xp_skipped_speaking') || 'No XP earned for this skipped speaking exercise.'}
          </p>
        )}

        {!isCorrect && !wasSkipped && (
          <p className="text-sm font-medium text-gray-600 dark:text-gray-300 mt-1">
            {t('correct_answer_is') || 'Correct answer:'} <span className="font-bold text-[#25231F] dark:text-white">{getCorrectAnswerLabel(exercise)}</span>
          </p>
        )}

        {(lastQueueOutcome.queuedForMistakeReview || lastQueueOutcome.reQueuedAgain) && (
          <div className="inline-flex items-center gap-1.5 mt-2.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-bold">
            <RotateCcw size={12} />
            <span>{t('mistake_queued_notice') || 'You will retry this mistake at the end of the lesson'}</span>
          </div>
        )}

        {isCorrect && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-[#F39A45] font-bold text-sm mt-1"
          >
            +{lastAnswer?.xp || exercise?.xp || 10} XP
          </motion.div>
        )}

        {currentExplanation?.text && (
          <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">
            <strong>{t('explanation') || 'Explanation:'} </strong>{currentExplanation.text}
          </p>
        )}

        {currentExplanation?.fallback && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            {t('interface_fallback') || '(shown in interface language)'}
          </p>
        )}
      </div>
    )
  }

  if (!lesson) {
    return (
      <div className="min-h-screen bg-[#F7F5EF] dark:bg-slate-950 flex items-center justify-center">
        <p className="text-gray-600 dark:text-gray-300 font-medium">{t('generating_personalized_lesson') || 'Generating your personalized lesson...'}</p>
      </div>
    )
  }


  if (lessonComplete) {
    const scoredList = queueState.firstAttemptResults.length > 0 ? queueState.firstAttemptResults : answers
    const correctCount = scoredList.filter((a) => a.isCorrect).length
    const accuracy = Math.round((correctCount / Math.max(1, lesson?.exercises?.length || 1)) * 100)

    return (
      <div className="min-h-screen bg-[#F7F5EF] dark:bg-slate-950 flex items-center justify-center p-4 py-8 overflow-y-auto">
        <div className="w-full max-w-md my-auto">
          <QuestionCard className="dark:bg-slate-900 dark:border-slate-800">
            <CelebrationModal
              totalXP={totalXPEarned}
              streak={streakResult?.newStreak || 1}
              streakIncreased={streakResult?.increased ?? false}
              isPerfect={perfectLesson}
              accuracy={accuracy}
              nextLesson={nextLesson}
              onContinueNext={handleContinueNextLesson}
              onReplayTopic={handleReplayTopic}
              onPracticeWeak={handlePracticeWeak}
              onGoDashboard={() => navigate('/dashboard')}
            />
          </QuestionCard>
        </div>
      </div>
    )
  }

  return (
    <div className={`min-h-screen ${isLegendary ? 'bg-amber-950/20 dark:bg-amber-950/40' : 'bg-[#F7F5EF] dark:bg-slate-950'} flex flex-col justify-between p-4 md:p-6`}>
      {/* Top Navigation */}
      <div className="w-full max-w-2xl mx-auto space-y-2">
        {isLegendary && (
          <div className="mb-3 px-4 py-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white font-bold text-xs flex items-center justify-between shadow-lg shadow-amber-500/20 animate-pulse">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 fill-current" />
              <span>{t('legendary_challenge_mode') || 'LEGENDARY CHALLENGE MODE'}</span>
            </div>
            <span className="bg-white/20 px-2 py-0.5 rounded-full text-[11px]">+40 XP & +20 💎</span>
          </div>
        )}

        {isMistakeReviewMode && (
          <div className="mb-3 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-amber-500 to-orange-500 text-white font-bold text-xs flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4" />
              <span>{t('mistake_review_banner') || 'MISTAKE REVIEW — Let’s fix what you missed!'}</span>
            </div>
            <span className="bg-white/20 px-2.5 py-0.5 rounded-full text-[11px]">
              {remainingMistakesCount} {t('left_label') || 'left'}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between mb-2">
          <button
            onClick={() => navigate('/dashboard')}
            className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {t('exit') || '✕ Exit'}
          </button>
          
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-gray-600 dark:text-gray-300">
              {getExerciseHeader()}
            </span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-slate-900 rounded-xl border border-[#E8E6E0] dark:border-slate-800 text-xs font-black text-cyan-600 dark:text-cyan-400 shadow-xs">
            <span>💎</span>
            <span>{user?.gems !== undefined ? Number(user.gems) : gems}</span>
          </div>
        </div>

        <ProgressBar
          progress={progressPercent}
          showLabel={false}
        />
      </div>

      {/* Main Question Card */}
      <div className="w-full max-w-2xl mx-auto my-6">
        <QuestionCard showResult={showResult} isCorrect={answers[answers.length - 1]?.isCorrect}>
          <AnimatePresence mode="wait">
            <motion.div
              key={`${lesson.id}-${queueState.stepCounter}`}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.25 }}
            >
              {renderExercise()}
              {showResult && renderResult()}
            </motion.div>
          </AnimatePresence>
        </QuestionCard>
      </div>

      {/* Bottom Footer Controls */}
      <div className="w-full max-w-2xl mx-auto flex justify-between items-center pt-2">
        <div className="flex items-center gap-3">
          <div className="text-xs text-gray-600 dark:text-gray-300 font-bold">
            {isMistakeReviewMode
              ? `${t('mistake_review_short') || 'Mistake Review'} (${remainingMistakesCount} ${t('left_label') || 'left'})`
              : `${t('exercise_counter') || 'Exercise'} ${queueState.currentIndex + 1} ${t('of_word') || 'of'} ${queueState.baseCount}`}
          </div>
          {!showResult && (
            <button
              type="button"
              onClick={handleShowHint}
              className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
            >
              <Lightbulb className="w-3.5 h-3.5" /> {hintVisible ? (t('answer_shown') || 'Answer shown') : (t('need_hint') || 'Need a hint?')}
            </button>
          )}
        </div>
        {showResult && (
          <Button onClick={handleNext} size="large">
            {isFinalStep ? (t('complete_lesson') || 'Complete Lesson') : (t('continue') || 'Continue')}
          </Button>
        )}
      </div>
      {hintVisible && !showResult && (
        <div className="w-full max-w-2xl mx-auto mt-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
          <span className="font-bold">{t('answer_label') || 'Answer:'} </span>{getCorrectAnswerLabel(activeExercise)}
          <span className="ml-2 text-xs opacity-75">{t('try_it_now') || 'Try it now to earn the exercise XP.'}</span>
        </div>
      )}
    </div>
  )
}
