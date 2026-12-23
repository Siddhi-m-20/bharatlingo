import { useState, useEffect, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth, hasUserCompletedOnboarding } from '../../services/auth'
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
import SyllableAssemblyExercise from '../../components/SyllableAssemblyExercise/SyllableAssemblyExercise'
import LetterWritingCanvas from '../../components/WritingPad/LetterWritingCanvas'
import { digitToLanguageWord, sanitizeLanguageOptions, getPromptText, getLocalizedTopicName } from '../../data/translations.js'
import { localizeLesson, translateMeaning } from '../../data/lessons/index'
import { Sparkles, Crown, Brain, Lightbulb, RotateCcw, BookOpen, ArrowRight, Eye, PenTool } from 'lucide-react'
import { triggerConfetti } from '../../utils/confetti'
import { ttsService } from '../../services/audio/AudioService'
import { useTheme } from '../../services/themeContext'
import { recordCharacterAttempt } from '../../services/scriptMasteryService'
import { recordLessonAbandonment } from '../../services/learningOutcomes'
import {
  buildVocabPronunciationMap,
  getPronunciationForText,
  hasIndicScript,
} from '../../utils/indicTransliterator'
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
  const { user, loading: authLoading } = useAuth()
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
  const [streakResult, setStreakResult] = useState({ increased: false, newStreak: 1, freezeConsumed: false })
  const [totalXPEarned, setTotalXPEarned] = useState(0)
  const [comboStreak, setComboStreak] = useState(0)
  const [bestCombo, setBestCombo] = useState(0)
  const [lastComboBonus, setLastComboBonus] = useState(0)
  const [showPronunciation, setShowPronunciation] = useState(true)
  const [showWordIntro, setShowWordIntro] = useState(false)

  const vocabPronMap = useMemo(() => buildVocabPronunciationMap(lesson), [lesson])
  const introWords = useMemo(() => {
    if (!lesson || lesson.isScriptLesson) return []
    const seen = new Set()
    const list = []
    for (const v of lesson.vocabulary || []) {
      if (v?.word && !seen.has(v.word)) {
        seen.add(v.word)
        list.push(v)
      }
      if (list.length >= 5) break
    }
    return list
  }, [lesson])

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
    if (authLoading || !user) return
    const activeLearningLang = user.learningLanguage || Object.keys(user.languageProgress || {})[0] || null
    if (!activeLearningLang) {
      if (!hasUserCompletedOnboarding(user)) {
        navigate('/onboarding', { replace: true })
      }
      return
    }

    let cancelled = false
    const preferredLang = user.preferredLanguage || 'en'

    async function loadLesson() {
      // Fetch lesson — supports adaptive session IDs, topic IDs, and static IDs
      let loadedLesson = await fetchLessonById({
        languageId: activeLearningLang,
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
      setShowWordIntro(Boolean(!finalLesson?.isScriptLesson && Array.isArray(finalLesson?.vocabulary) && finalLesson.vocabulary.length > 0))
      // Mastery-aware transliteration scaffolding: ON by default in Script & Beginner lessons,
      // auto-fades OFF in Intermediate/Advanced so learners transition to native script (1-tap Aa toggle remains available).
      const shouldShowPronByDefault =
        Boolean(finalLesson?.isScriptLesson) ||
        finalLesson?.difficultyTier === 'beginner' ||
        finalLesson?.level === 'beginner' ||
        (!finalLesson?.difficultyTier && !finalLesson?.level)
      setShowPronunciation(shouldShowPronByDefault)
      setAnswers([])
      setSelectedAnswer('')
      setCurrentExplanation(null)
      setShowResult(false)
      setHintVisible(false)
      setLessonComplete(false)
      setPerfectLesson(true)
      setTotalXPEarned(0)
      setComboStreak(0)
      setBestCombo(0)
      setLastComboBonus(0)
      exerciseStartTimeRef.current = Date.now()
      lessonStartTimeRef.current = Date.now()
      ttsService.stop()

      // Pre-fetch a following adaptive lesson
      try {
        const following = await fetchNextAdaptiveLesson({
          languageId: activeLearningLang,
          preferredLang,
          level: user.level || 'beginner',
          goal: user.goal || 'conversation',
        })
        if (!cancelled) setNextLesson(following)
      } catch {}
    }

    loadLesson()
    return () => { cancelled = true }
  }, [lessonId, authLoading, user?.learningLanguage, user?.preferredLanguage, user?.goal, navigate])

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

    // Track per-character mastery for Script Foundation exercises so the Alphabet reference grid shows live progress
    if (currentExerciseData?.isScriptExercise && !skipped && user?.learningLanguage) {
      const charTarget = currentExerciseData.word || currentExerciseData.targetWord
      if (charTarget && charTarget.length <= 4) {
        recordCharacterAttempt(user.learningLanguage, charTarget, {
          isCorrect,
          traced: currentExerciseData.type === 'stroke-tracing' && isCorrect,
        })
      }
    }

    setCurrentExplanation(explanation)

    let comboBonusXP = 0
    if (!isCorrect) {
      if (!skipped) audioFX.playWrong()
      setPerfectLesson(false)
      setComboStreak(0)
      setLastComboBonus(0)
    } else {
      audioFX.playCorrect()
      const nextCombo = comboStreak + 1
      setComboStreak(nextCombo)
      setBestCombo((prev) => Math.max(prev, nextCombo))
      // Duolingo flow-state micro-rewards at 3, 5, 8, 10+ consecutive correct answers
      if (nextCombo === 3 || nextCombo === 5 || nextCombo === 8 || nextCombo === 10 || nextCombo === 15) {
        comboBonusXP = nextCombo >= 8 ? 10 : 5
      }
      setLastComboBonus(comboBonusXP)
    }

    const baseXp = isCorrect ? (isMistakeReviewMode ? 5 : (reward?.xp ?? (currentExerciseData.xp || 10))) + comboBonusXP : 0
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
    setHintVisible((prev) => !prev)
  }

  const handleSkipSpeaking = () => handleAnswer('', { skipped: true })

  const getCorrectAnswerLabel = (exercise) => {
    if (!exercise) return ''
    if (exercise.type === 'matching') {
      const pairs = Array.isArray(exercise.pairs) ? exercise.pairs : []
      if (pairs.length > 0) {
        const langCode = user?.learningLanguage || 'hi'
        const prefCode = user?.preferredLanguage || 'en'
        return pairs
          .map((p) => {
            const word = p.word || p.left || ''
            const rawMeaning = p.meaning || p.right || ''
            const meaning = !exercise.isScriptExercise && prefCode !== 'en'
              ? translateMeaning(rawMeaning, prefCode)
              : rawMeaning
            const pron = hasIndicScript(word) ? getPronunciationForText(word, langCode, vocabPronMap) : ''
            return pron ? `${word} (${pron}) = ${meaning}` : `${word} = ${meaning}`
          })
          .join('  •  ')
      }
      return t('match_words_meanings') || 'Match every word with its meaning'
    }
    if (exercise.isScriptExercise) return exercise.correctAnswer || exercise.targetWord || ''
    const prefCode = user?.preferredLanguage || 'en'
    const isTarget = exercise.type === 'fill-blank' || (exercise.word && exercise.correctAnswer === exercise.word)
    if (!isTarget && prefCode !== 'en') {
      const cleanAns = digitToLanguageWord(exercise.correctAnswer, prefCode)
      return translateMeaning(cleanAns, prefCode)
    }
    return exercise.correctAnswer || exercise.targetWord || ''
  }

  const getHintPronunciation = (exercise, answerLabel) => {
    if (!exercise || exercise.type === 'matching') return ''
    const langCode = user?.learningLanguage || 'hi'
    const fromAnswer = getPronunciationForText(answerLabel, langCode, vocabPronMap)
    if (fromAnswer) return fromAnswer
    if (exercise.pronunciation && exercise.pronunciation !== answerLabel) {
      return exercise.pronunciation
    }
    const targetWord = exercise.targetWord || exercise.word || ''
    if (targetWord && hasIndicScript(targetWord)) {
      return getPronunciationForText(targetWord, langCode, vocabPronMap)
    }
    return ''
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
            showPronunciation={showPronunciation}
            vocabPronMap={vocabPronMap}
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
            showPronunciation={showPronunciation}
            vocabPronMap={vocabPronMap}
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
          const scriptHintAnswer = exercise.correctAnswer || exercise.targetWord || ''
          const scriptHintPron = getHintPronunciation(exercise, scriptHintAnswer)
          const scriptHintClue = exercise.hint && exercise.hint !== scriptHintAnswer ? exercise.hint : ''

          return (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <Sparkles size={12} />
                  <span>{t('script_foundation_tag') || 'Script Foundation'}</span>
                </span>
                {!showResult && (
                  <button
                    type="button"
                    onClick={() => setHintVisible((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Lightbulb size={13} />
                    <span>{hintVisible ? (t('duolingo_hide_hint') || 'Hide Hint') : (t('duolingo_tap_for_hint') || 'Hint & Pronunciation')}</span>
                  </button>
                )}
              </div>

              <h3 className="text-xl md:text-2xl font-bold text-[#25231F] dark:text-white">
                {exercise.prompt}
              </h3>

              {/* Inline Duolingo Hint Popover for Script Foundation MCQs */}
              <AnimatePresence>
                {hintVisible && !showResult && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-700/70 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        💡 {t('answer_label') || 'Answer:'}
                      </span>
                      <span className="font-extrabold text-sm text-[#25231F] dark:text-white">
                        {scriptHintAnswer}
                      </span>
                      {scriptHintPron && (
                        <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 font-bold text-[#0B8F62] dark:text-emerald-300">
                          {scriptHintPron}
                        </span>
                      )}
                      {scriptHintClue && (
                        <span className="text-amber-900/85 dark:text-amber-200/90 font-semibold">
                          • {scriptHintClue}
                        </span>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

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
                      {card.isVisualDiscrimination && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          <Eye size={12} />
                          <span>{t('visual_discrimination_badge') || 'Visual Discrimination'}</span>
                        </span>
                      )}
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
                      {showPronunciation &&
                        card.pronunciation &&
                        exercise.correctAnswer !== card.pronunciation &&
                        !(exercise.options || []).includes(card.pronunciation) && (
                          <div className="text-sm font-bold text-[#0B8F62] dark:text-emerald-300">
                            {card.pronunciation}
                          </div>
                        )}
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
                  const showScriptOptionPron =
                    showPronunciation &&
                    card?.mode === 'meaning-prompt' &&
                    hasIndicScript(option)
                  const scriptOptPron = showScriptOptionPron
                    ? getPronunciationForText(option, langCode, vocabPronMap)
                    : ''
                  return (
                    <motion.button
                      key={index}
                      type="button"
                      className={`
                        ${isLargeScriptOptions ? 'py-5 px-4 text-center text-2xl md:text-3xl font-black' : 'p-4 text-center text-lg font-bold'}
                        rounded-2xl border-2 transition-all flex flex-col items-center justify-center gap-0.5
                        ${showResult && isMatch
                          ? 'border-[#2F9E69] bg-emerald-100 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400'
                          : selectedAnswer === option
                            ? showResult
                              ? 'border-[#D84B42] bg-rose-100 text-rose-950 dark:bg-rose-950/70 dark:text-rose-100 dark:border-rose-400'
                              : 'border-[#0B8F62] bg-emerald-50 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 ring-2 ring-emerald-500/40 shadow-sm'
                          : 'border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62] dark:hover:border-emerald-400/70 text-[#25231F] dark:text-slate-100 shadow-2xs'
                        }
                        ${showResult ? 'cursor-not-allowed' : 'cursor-pointer'}
                      `}
                      onClick={() => !showResult && handleAnswer(option)}
                      disabled={showResult}
                      whileHover={!showResult ? { scale: 1.02 } : {}}
                      whileTap={!showResult ? { scale: 0.98 } : {}}
                    >
                      <span>{option}</span>
                      {scriptOptPron && (
                        <span className="text-xs font-semibold text-[#0B8F62] dark:text-emerald-300/90">
                          {scriptOptPron}
                        </span>
                      )}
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

        const quotedMatch = (exercise.prompt || '').match(/["'](.*?)["']/)
        const extractedWord = quotedMatch ? quotedMatch[1] : (exercise.targetWord || exercise.word || exercise.translation || '')

        // Determine prompt headline, hero word, pronunciation underneath, audio text, and inline Duolingo hint
        let actionHeadline = ''
        let heroWord = ''
        let heroPronunciation = ''
        let heroAudioText = ''
        let inlineHintAnswer = ''
        let inlineHintPron = ''

        if (isTarget) {
          // Preferred language meaning -> pick Target Script word
          const rawMeaning = exercise.translation || extractedWord
          const translatedSource = prefCode !== 'en' ? translateMeaning(rawMeaning, prefCode) : rawMeaning
          actionHeadline = t('duolingo_pick_translation') || `Select the ${targetLangName} translation`
          heroWord = translatedSource
          heroPronunciation = ''
          heroAudioText = exercise.correctAnswer || exercise.targetWord || ''
          inlineHintAnswer = exercise.correctAnswer || exercise.targetWord || ''
          inlineHintPron = exercise.pronunciation || getPronunciationForText(inlineHintAnswer, langCode, vocabPronMap)
        } else {
          // Target Script word -> pick Meaning in preferred language
          const targetWord = exercise.targetWord || exercise.word || extractedWord
          actionHeadline = t('duolingo_pick_meaning') || 'Select the correct meaning'
          heroWord = targetWord
          heroPronunciation = exercise.pronunciation || getPronunciationForText(targetWord, langCode, vocabPronMap)
          heroAudioText = targetWord
          inlineHintAnswer = translatedCorrect
          inlineHintPron = heroPronunciation
        }

        const isNewWordCard = Boolean(exercise.isNewWord || (!isMistakeReviewMode && queueState.currentIndex < 3))

        return (
          <div className="space-y-5">
            {/* Duolingo Top Tag + Clean Action Prompt */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {isNewWordCard ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                  <Sparkles size={12} />
                  <span>{t('duolingo_new_word_badge') || 'New Word'}</span>
                </span>
              ) : (
                <span className="text-[11px] font-black uppercase tracking-wider text-[#0B8F62] dark:text-emerald-400">
                  {targetLangName}
                </span>
              )}

              {!showResult && (
                <button
                  type="button"
                  onClick={() => setHintVisible((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Lightbulb size={13} />
                  <span>{hintVisible ? (t('duolingo_hide_hint') || 'Hide Hint') : (t('duolingo_tap_for_hint') || 'Hint & Pronunciation')}</span>
                </button>
              )}
            </div>

            <h3 className="text-lg md:text-xl font-extrabold text-[#25231F] dark:text-white">
              {actionHeadline}
            </h3>

            {/* Duolingo Speech-Bubble Hero Word Card with Pronunciation Underneath & Tap-to-Peek Hint */}
            {heroWord && (
              <div className="p-4 md:p-5 rounded-2xl bg-gradient-to-br from-[#F7F5EF] via-white to-emerald-50/40 dark:from-slate-800/80 dark:via-slate-900 dark:to-emerald-950/20 border-2 border-[#E8E6E0] dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3.5">
                    {heroAudioText && (
                      <AudioButton text={heroAudioText} languageId={langCode} />
                    )}
                    <button
                      type="button"
                      onClick={() => !showResult && setHintVisible((prev) => !prev)}
                      title={t('duolingo_tap_word_hint') || 'Tap word to peek at hint'}
                      className="text-left group cursor-pointer focus:outline-none"
                    >
                      <span className="block text-2xl md:text-3xl font-black text-[#25231F] dark:text-white border-b-2 border-dotted border-[#0B8F62]/70 group-hover:border-[#0B8F62] pb-0.5 leading-snug">
                        {heroWord}
                      </span>
                      {showPronunciation && heroPronunciation && (
                        <span className="block text-sm font-bold text-[#0B8F62] dark:text-emerald-300 mt-1">
                          {heroPronunciation}
                        </span>
                      )}
                    </button>
                  </div>
                  {!showResult && !hintVisible && (
                    <span className="text-[11px] font-semibold text-[#77736B] dark:text-slate-400">
                      {t('duolingo_tap_word_hint') || 'Tap word for hint'}
                    </span>
                  )}
                </div>

                {/* Inline Duolingo Hint Popover right alongside the question */}
                <AnimatePresence>
                  {hintVisible && !showResult && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-700/70 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          💡 {t('answer_label') || 'Answer:'}
                        </span>
                        <span className="font-extrabold text-sm text-[#25231F] dark:text-white">
                          {inlineHintAnswer}
                        </span>
                        {inlineHintPron && (
                          <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 font-bold text-[#0B8F62] dark:text-emerald-300">
                            {inlineHintPron}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-amber-800/80 dark:text-amber-200/80 font-medium">
                        {t('try_it_now') || 'Select it below to practice!'}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Fallback Inline Hint Popover if an MCQ has no heroWord */}
            {!heroWord && hintVisible && !showResult && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-700/70 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  💡 {t('answer_label') || 'Answer:'}
                </span>
                <span className="font-extrabold text-sm text-[#25231F] dark:text-white">
                  {inlineHintAnswer}
                </span>
                {inlineHintPron && (
                  <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 font-bold text-[#0B8F62] dark:text-emerald-300">
                    {inlineHintPron}
                  </span>
                )}
              </div>
            )}

            {/* Answer Options — every Indic option shows English pronunciation underneath */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sanitizedOptions.map((option, index) => {
                const isMatch = option === translatedCorrect || option === cleanCorrect || option === exercise.correctAnswer
                const optionPron = (showPronunciation && optionLang === langCode && hasIndicScript(option))
                  ? getPronunciationForText(option, optionLang, vocabPronMap)
                  : ''
                return (
                  <motion.button
                    key={index}
                    type="button"
                    className={`
                      p-4 rounded-xl border-2 text-left transition-all flex flex-col justify-center gap-0.5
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
                    <span className="font-bold text-base">{option}</span>
                    {optionPron && (
                      <span className="text-xs font-semibold text-[#0B8F62] dark:text-emerald-300/90">
                        {optionPron}
                      </span>
                    )}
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
              languageId={user?.learningLanguage || 'hi'}
              showPronunciation={showPronunciation}
              vocabPronMap={vocabPronMap}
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

      case 'listening': {
        const isPureLetterListening = exercise.isScriptExercise && ['script_vowels', 'script_consonants', 'script_matras'].includes(lesson?.topicId)
        return (
          <ListeningExercise
            prompt={exercise.prompt}
            audioText={exercise.audioText || exercise.audioTarget || exercise.correctAnswer}
            options={exercise.options || [exercise.correctAnswer]}
            correctAnswer={exercise.correctAnswer}
            languageId={user?.learningLanguage || 'hi'}
            showPronunciation={showPronunciation && !isPureLetterListening}
            vocabPronMap={vocabPronMap}
            selectedAnswer={selectedAnswer}
            onSelectAnswer={handleAnswer}
            showResult={showResult}
            disabled={showResult}
          />
        )
      }

      case 'speaking':
        return (
          <SpeakingExercise
            prompt={exercise.prompt}
            targetWord={exercise.targetWord || exercise.correctAnswer}
            pronunciation={exercise.pronunciation || getPronunciationForText(exercise.targetWord || exercise.correctAnswer, user?.learningLanguage || 'hi', vocabPronMap)}
            languageId={user?.learningLanguage || 'hi'}
            onSubmit={handleAnswer}
            onSkip={handleSkipSpeaking}
            disabled={showResult}
            showResult={showResult}
          />
        )

      case 'matching': {
        const isPureLetterMatching = exercise.isScriptExercise && ['script_vowels', 'script_consonants', 'script_matras'].includes(lesson?.topicId)
        return (
          <MatchingExercise
            prompt={exercise.prompt}
            pairs={exercise.pairs}
            languageId={user?.learningLanguage || 'hi'}
            showPronunciation={showPronunciation && !isPureLetterMatching}
            vocabPronMap={vocabPronMap}
            onSubmit={handleAnswer}
            disabled={showResult}
            showResult={showResult}
          />
        )
      }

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
              {showPronunciation && getPronunciationForText(sentenceWithBlank.replace(/___/g, ' ... '), user?.learningLanguage || 'hi', vocabPronMap) && (
                <p className="text-xs md:text-sm font-semibold text-[#0B8F62] dark:text-emerald-300 mt-2">
                  {getPronunciationForText(sentenceWithBlank.replace(/___/g, ' ___ '), user?.learningLanguage || 'hi', vocabPronMap)}
                </p>
              )}
              {exercise.audioText && (
                <div className="mt-4 flex justify-center">
                  <AudioButton text={exercise.audioText} languageId={user?.learningLanguage || 'hi'} />
                </div>
              )}
            </div>

            {exercise.options && exercise.options.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {exercise.options.map((option, index) => {
                  const optionPron = showPronunciation
                    ? getPronunciationForText(option, user?.learningLanguage || 'hi', vocabPronMap)
                    : ''
                  return (
                    <motion.button
                      key={index}
                      type="button"
                      className={`
                        p-4 rounded-xl border-2 text-left transition-all flex flex-col gap-0.5
                        ${showResult && option === exercise.correctAnswer
                          ? 'border-[#2F9E69] bg-emerald-100 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-bold'
                          : selectedAnswer === option
                            ? showResult
                              ? 'border-[#D84B42] bg-rose-100 text-rose-950 dark:bg-rose-950/70 dark:text-rose-100 dark:border-rose-400 font-bold'
                              : 'border-[#0B8F62] bg-emerald-50 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-bold ring-2 ring-emerald-500/40 shadow-sm'
                          : 'border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62] dark:hover:border-emerald-400/70 text-[#25231F] dark:text-slate-100 shadow-2xs'
                        }
                        ${showResult ? 'cursor-not-allowed' : 'cursor-pointer'}
                      `}
                      onClick={() => !showResult && handleAnswer(option)}
                      disabled={showResult}
                      whileHover={!showResult ? { scale: 1.02 } : {}}
                      whileTap={!showResult ? { scale: 0.98 } : {}}
                    >
                      <span className="font-semibold">{option}</span>
                      {optionPron && (
                        <span className="text-xs font-semibold text-[#0B8F62] dark:text-emerald-300/90">
                          {optionPron}
                        </span>
                      )}
                    </motion.button>
                  )
                })}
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

      case 'syllable-assembly': {
        return (
          <SyllableAssemblyExercise
            exercise={exercise}
            languageId={user?.learningLanguage || 'hi'}
            showPronunciation={showPronunciation}
            onSubmit={handleAnswer}
            disabled={showResult}
            showResult={showResult}
          />
        )
      }

      case 'stroke-tracing': {
        const langId = user?.learningLanguage || 'hi'
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <PenTool size={12} />
                <span>{t('guided_tracing_badge') || 'Guided Stroke Tracing'}</span>
              </span>
              {!showResult && (
                <button
                  type="button"
                  onClick={() => handleAnswer('', { skipped: true })}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  {t('skip') || 'Skip'} →
                </button>
              )}
            </div>
            <h3 className="text-lg md:text-xl font-extrabold text-[#25231F] dark:text-white">
              {exercise.prompt}
            </h3>
            <LetterWritingCanvas
              key={`${exercise.id}-${exercise.word}`}
              character={exercise.word || exercise.correctAnswer}
              roman={exercise.pronunciation || ''}
              example={exercise.example || ''}
              languageId={langId}
              showTopBar={false}
              onMastered={(char) => {
                try {
                  const key = `bl_writing_mastered_${langId}`
                  const prev = JSON.parse(localStorage.getItem(key) || '[]')
                  if (Array.isArray(prev) && !prev.includes(char)) {
                    localStorage.setItem(key, JSON.stringify([...prev, char]))
                  }
                } catch {}
                if (!showResult) {
                  handleAnswer(char || exercise.correctAnswer)
                }
              }}
            />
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
              ? (exercise?.type === 'stroke-tracing'
                  ? (t('tracing_skipped') || 'Tracing skipped')
                  : (t('speaking_skipped') || 'Speaking skipped'))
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
            {t('correct_answer_is') || 'Correct answer:'}{' '}
            <span className="font-bold text-[#25231F] dark:text-white">{getCorrectAnswerLabel(exercise)}</span>
            {getPronunciationForText(getCorrectAnswerLabel(exercise), user?.learningLanguage || 'hi', vocabPronMap) && (
              <span className="ml-1.5 font-bold text-[#0B8F62] dark:text-emerald-300">
                ({getPronunciationForText(getCorrectAnswerLabel(exercise), user?.learningLanguage || 'hi', vocabPronMap)})
              </span>
            )}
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
            className="text-[#F39A45] font-bold text-sm mt-1 flex items-center justify-center gap-2 flex-wrap"
          >
            <span>+{lastAnswer?.xp || exercise?.xp || 10} XP</span>
            {comboStreak >= 3 && (
              <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-xs font-black">
                🔥 {comboStreak} {t('combo_in_a_row') || 'in a row!'}{lastComboBonus > 0 ? ` (+${lastComboBonus} XP)` : ''}
              </span>
            )}
          </motion.div>
        )}

        {currentExplanation?.text && !/^(correct|incorrect)\.?$/i.test(String(currentExplanation.text).trim()) && (
          <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">
            <strong>{t('explanation') || 'Note:'} </strong>{currentExplanation.text}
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

  const handleExitLesson = () => {
    if (lesson && !lessonComplete) {
      recordLessonAbandonment({
        languageId: user?.learningLanguage || lesson.langId || 'hi',
        lessonId: lesson.id,
        topicId: lesson.topicId || lesson.topic || 'unknown',
        completedSteps: answers.length,
        totalSteps: queueState?.baseCount || lesson.exercises?.length || 0,
        durationMs: Date.now() - lessonStartTimeRef.current,
        exitedDuringIntro: showWordIntro,
      })
    }
    navigate('/dashboard')
  }

  // Duolingo Teach-First Intro Deck: Learn key words WITH English pronunciation + audio BEFORE testing
  if (showWordIntro && introWords.length > 0 && !lessonComplete) {
    const langId = user?.learningLanguage || 'hi'
    const prefId = user?.preferredLanguage || 'en'
    const targetLangMeta = getLanguageById(langId) || { name: langId, nativeName: langId }

    return (
      <div className="min-h-screen bg-[#F7F5EF] dark:bg-slate-950 flex flex-col justify-between p-4 md:p-6">
        <div className="w-full max-w-2xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={handleExitLesson}
            className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {t('exit') || '✕ Exit'}
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
            <Sparkles size={13} />
            <span>{t('duolingo_new_words_intro_badge') || 'Learn Before You Practice'}</span>
          </span>
          <span className="text-xs font-bold text-[#77736B] dark:text-slate-400">
            {targetLangMeta.nativeName}
          </span>
        </div>

        <div className="w-full max-w-2xl mx-auto my-6 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-2xl md:text-3xl font-black text-[#25231F] dark:text-white">
              {t('duolingo_intro_title') || 'Meet the Words in This Lesson'}
            </h2>
            <p className="text-xs md:text-sm text-[#77736B] dark:text-slate-400 font-medium">
              {t('duolingo_intro_subtitle') || 'Listen to the pronunciation and read the English guide underneath before starting the quiz.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {introWords.map((item, idx) => {
              const pron = item.pronunciation || getPronunciationForText(item.word, langId, vocabPronMap)
              const meaning = prefId !== 'en'
                ? translateMeaning(item.originalEnglish || item.translation, prefId)
                : (item.translation || item.originalEnglish)
              const examplePron = item.example ? getPronunciationForText(item.example, langId, vocabPronMap) : ''
              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.06 }}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#E8E6E0] dark:border-slate-800 shadow-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-lg md:text-xl font-black text-[#25231F] dark:text-white leading-snug break-words">
                        {item.word}
                      </p>
                      {pron && (
                        <p className="text-sm font-bold text-[#0B8F62] dark:text-emerald-300 break-words">
                          {pron}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0">
                      <AudioButton text={item.word} languageId={langId} size="small" />
                    </div>
                  </div>
                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200">
                      {meaning}
                    </span>
                  </div>
                  {item.example && (
                    <div className="pt-1 text-[11px] text-[#77736B] dark:text-slate-400">
                      <p className="font-semibold text-[#25231F] dark:text-slate-200">{item.example}</p>
                      {examplePron && <p className="italic text-[#0B8F62] dark:text-emerald-400">{examplePron}</p>}
                    </div>
                  )}
                </motion.div>
              )
            })}
          </div>
        </div>

        <div className="w-full max-w-2xl mx-auto flex justify-end pt-2">
          <Button
            size="large"
            onClick={() => {
              setShowWordIntro(false)
              exerciseStartTimeRef.current = Date.now()
            }}
          >
            <span className="inline-flex items-center gap-2">
              <span>{t('duolingo_start_practice') || 'Got it! Start Practice'}</span>
              <ArrowRight size={16} />
            </span>
          </Button>
        </div>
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
              freezeConsumed={Boolean(streakResult?.freezeConsumed)}
              bestCombo={bestCombo}
              languageName={getLanguageById(user?.learningLanguage)?.name || 'Indian Languages'}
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
            onClick={handleExitLesson}
            className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {t('exit') || '✕ Exit'}
          </button>
          
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-gray-600 dark:text-gray-300">
              {getExerciseHeader()}
            </span>
            {comboStreak >= 3 && (
              <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[11px] font-black">
                🔥 {comboStreak}×
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {user?.learningLanguage !== 'en' && (
              <button
                type="button"
                onClick={() => setShowPronunciation((prev) => !prev)}
                title={t('duolingo_toggle_pronunciation') || 'Toggle English pronunciation underneath'}
                className={`px-2.5 py-1 rounded-xl border text-xs font-black transition-all cursor-pointer ${
                  showPronunciation
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-[#0B8F62] text-[#0B8F62] dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-900 border-[#E8E6E0] dark:border-slate-700 text-slate-400'
                }`}
              >
                Aa {showPronunciation ? 'ON' : 'OFF'}
              </button>
            )}
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-slate-900 rounded-xl border border-[#E8E6E0] dark:border-slate-800 text-xs font-black text-cyan-600 dark:text-cyan-400 shadow-xs">
              <span>💎</span>
              <span>{user?.gems !== undefined ? Number(user.gems) : gems}</span>
            </div>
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
      {hintVisible &&
        !showResult &&
        !['multiple-choice', 'picture-choice', 'picture_choice', 'visual-match', 'visual_match'].includes(activeExercise?.type) && (() => {
          const answerLabel = getCorrectAnswerLabel(activeExercise)
          const hintPron = getHintPronunciation(activeExercise, answerLabel)
          const extraClue = activeExercise?.hint && activeExercise.hint !== answerLabel ? activeExercise.hint : ''
          return (
            <div className="w-full max-w-2xl mx-auto mt-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100 flex flex-wrap items-center gap-2">
              <span className="font-bold">💡 {t('answer_label') || 'Answer:'} </span>
              <span className="font-extrabold">{answerLabel}</span>
              {hintPron && (
                <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 text-xs font-bold text-[#0B8F62] dark:text-emerald-300">
                  {hintPron}
                </span>
              )}
              {extraClue && (
                <span className="text-xs font-semibold text-amber-900/85 dark:text-amber-200/90">
                  • {extraClue}
                </span>
              )}
              <span className="text-xs opacity-75">{t('try_it_now') || 'Try it now to earn the exercise XP.'}</span>
            </div>
          )
        })()}
    </div>
  )
}
