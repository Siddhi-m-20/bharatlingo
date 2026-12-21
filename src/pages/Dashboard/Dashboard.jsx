/**
 * Dashboard — BharatLingo
 *
 * Truly Adaptive Learning Hub (Duolingo / Bhasha-inspired)
 * Powered strictly by authentic persisted user data, SM-2 retention metrics,
 * real learning activity history, and dynamic adaptive lesson sequencing.
 *
 * Milestone 3B Additions:
 * 1. Learning progress overview (completed lessons, exercises, accuracy/attempts, streaks, SM-2).
 * 2. Activity visualization (14-day daily exercise volume, XP earned, time spent).
 * 3. Language-scoped skill & topic mastery (vocabulary, listening, speaking, grammar, reading).
 * 4. Expanded Streak drawer with 28-day monthly activity consistency matrix & milestones.
 * 5. Transparent empty states without mock numbers.
 */

import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useAuth, hasUserCompletedOnboarding, hasUserCompletedAssessment } from '../../services/auth'
import { useProgress } from '../../services/progress'
import { fetchNextAdaptiveLesson, getLessonLibrary } from '../../services/dynamicLessonService'
import { fetchLearningAnalytics, persistLearnerStats } from '../../services/dbService'
import { getLanguageById } from '../../data/languages'
import { translateMeaning } from '../../data/lessons/index'
import {
  getCurrentCurriculumObjective,
  getCurriculumObjectiveByTopic,
  getScriptFoundationStatus,
} from '../../data/curriculum'
import { getScriptFamilyInfo, sharesScriptFamily } from '../../data/scriptLessons'
import {
  getLearnerProfile,
  getSkillProficiencies,
  getWeakAreas,
  getReviewCandidates,
  getTopicCategoriesForLanguage,
  skipScriptFoundation,
  TOPIC_CATEGORIES,
} from '../../services/learnerModel'
import { getSM2Stats } from '../../services/spacedRepetition'
import { useTheme } from '../../services/themeContext'
import AppSidebar from '../../components/Navigation/AppSidebar'
import TopNavbar from '../../components/Navigation/TopNavbar'
import RightSidebar from '../../components/RightSidebar/RightSidebar'
import LanguageFlag from '../../components/LanguageFlag/LanguageFlag'
import ActivityChart from '../../components/ActivityChart/ActivityChart'
import {
  Play,
  Sparkles,
  Flame,
  ArrowRight,
  RefreshCw,
  Zap,
  Compass,
  AlertTriangle,
  Brain,
  ShieldCheck,
  CheckCircle2,
  BookOpen,
  X,
  BarChart3,
  Clock,
  Layers,
  Award,
  Bell,
  BellRing,
  BellOff,
} from 'lucide-react'
import {
  isPushSupported,
  getNotificationPermission,
  subscribeToPush,
  unsubscribeFromPush,
  sendPushNotificationTest,
} from '../../services/notificationService.js'

function getDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { user, updateUser } = useAuth()
  const { streak, gems } = useProgress()
  const { t, siteLanguage } = useTheme()

  const [nextLesson, setNextLesson] = useState(null)
  const [loading, setLoading] = useState(true)
  const [lessonError, setLessonError] = useState(null)
  const [skillStats, setSkillStats] = useState(() => getSkillProficiencies(user?.learningLanguage || 'hi'))
  const [weakAreas, setWeakAreas] = useState({ topics: [], skills: [], hasWeaknesses: false })
  const [dueReviews, setDueReviews] = useState([])
  const [sm2Stats, setSm2Stats] = useState(() => getSM2Stats(user?.learningLanguage || 'hi', user?.id))
  const [showPlanBanner, setShowPlanBanner] = useState(false)
  const [analytics, setAnalytics] = useState({ activity: [], lessonAttempts: [], longestStreak: 0 })
  const [showStreakDetails, setShowStreakDetails] = useState(false)
  const [analyticsTab, setAnalyticsTab] = useState('activity') // 'activity' | 'skills' | 'memory'
  const [notificationState, setNotificationState] = useState(() => getNotificationPermission())
  const [notificationMsg, setNotificationMsg] = useState(null)
  const [isUpdatingNotif, setIsUpdatingNotif] = useState(false)

  const learningLang = getLanguageById(user?.learningLanguage) || { name: 'Hindi', nativeName: 'हिन्दी', id: 'hi' }
  const preferredLang = getLanguageById(user?.preferredLanguage || 'en') || { name: 'English', id: 'en' }

  const getLocalizedRationale = useCallback((rationale) => {
    if (!rationale) return t('lesson_rationale_general') || 'Personalized exercise sequence aligned with your goals.'
    const norm = String(rationale).toLowerCase()
    if (norm.includes('script-to-word')) return t('lesson_rationale_script_words') || rationale
    if (norm.includes('script foundation')) return t('lesson_rationale_script_letters') || rationale
    if (norm.includes('spaced review')) return t('lesson_rationale_spaced_review') || rationale
    if (norm.includes('targeted practice')) return t('lesson_rationale_targeted_practice') || rationale
    if (norm.includes('mastery path') || norm.includes('mastery')) return t('lesson_rationale_mastery') || rationale
    if (norm.includes('travel')) return t('lesson_rationale_travel') || rationale
    return t('lesson_rationale_general') || rationale
  }, [t])

  // ── 1. Fetch & Hydrate Dashboard Data ───────────────────────────────────────
  const hasLoadedOnceRef = useRef(false)
  const loadAdaptiveDashboard = useCallback(async () => {
    if (!user?.learningLanguage) return
    if (!hasLoadedOnceRef.current) {
      setLoading(true)
    }
    setLessonError(null)

    const langId = user.learningLanguage || 'hi'
    const preferredId = user.preferredLanguage || 'en'

    // Fetch real learner proficiencies, weak areas, spaced reviews, and SM-2 stats
    const skills = getSkillProficiencies(langId)
    const weak = getWeakAreas(langId)
    const reviews = getReviewCandidates(langId, 4)
    const sm2 = getSM2Stats(langId, user.id)

    setSkillStats(skills)
    setWeakAreas(weak)
    setDueReviews(reviews)
    setSm2Stats(sm2)

    // Fetch real analytics from Supabase if connected
    if (user.id) {
      try {
        const analyticsData = await fetchLearningAnalytics(user.id, langId)
        if (analyticsData) setAnalytics(analyticsData)
      } catch (err) {
        console.warn('[Dashboard] Analytics fetch non-fatal error:', err)
      }
    }

    // Fetch personalized next adaptive lesson
    try {
      const adaptiveLesson = await fetchNextAdaptiveLesson({
        languageId: langId,
        preferredLang: preferredId,
        level: user.level || 'beginner',
        goal: user.goal || 'conversation',
      })
      setNextLesson(adaptiveLesson)
    } catch (err) {
      console.warn('[Dashboard] Failed to load adaptive lesson:', err)
      setLessonError(err?.message || 'Unable to generate personalized lesson')
    } finally {
      hasLoadedOnceRef.current = true
      setLoading(false)
    }
  }, [user?.learningLanguage, user?.preferredLanguage, user?.level, user?.goal, user?.id])

  const onboardingDone = hasUserCompletedOnboarding(user)
  const assessmentDone = hasUserCompletedAssessment(user)

  useEffect(() => {
    if (!user) return

    if (!onboardingDone) {
      navigate('/onboarding', { replace: true })
      return
    }

    if (!assessmentDone) {
      navigate('/assessment', { replace: true })
      return
    }

    // Check if user just completed level check
    const justAssessed = sessionStorage.getItem('bharatlingo_just_assessed')
    if (justAssessed && user.learningPlan) {
      setShowPlanBanner(true)
      sessionStorage.removeItem('bharatlingo_just_assessed')
    }

    loadAdaptiveDashboard()
  }, [user?.id, onboardingDone, assessmentDone, navigate, loadAdaptiveDashboard])

  // ── 2. Real Metrics Aggregation ───────────────────────────────────────────
  // Completed lessons count (language-specific if available, fallback to total array)
  const completedLessonsList = user?.languageProgress?.[learningLang.id]?.completedLessons || user?.completedLessons || []
  const completedLessonsCount = Array.isArray(completedLessonsList) ? completedLessonsList.length : 0

  // Real exercises completed: sum of activity log + local learner profile attempts
  const exercisesFromActivity = (analytics.activity || []).reduce(
    (sum, item) => sum + (Number(item.exercises_completed) || 0),
    0
  )
  const persistedLearnerStats = user?.learnerStats?.[learningLang.id]
  const totalExercisesCount = Math.max(
    exercisesFromActivity,
    Number(persistedLearnerStats?.totalAttempts) || 0,
    Number(skillStats?.totalAttempts) || 0
  )

  // Real Accuracy: reflect genuine attempts or indicate starting level
  const totalAttempts = Number(persistedLearnerStats?.totalAttempts) || Number(skillStats?.totalAttempts) || (analytics.lessonAttempts || []).length
  const hasAccuracyData = totalAttempts > 0
  const realAccuracy = persistedLearnerStats?.overallAccuracy !== undefined
    ? Math.round(Number(persistedLearnerStats.overallAccuracy))
    : Math.round(Number(skillStats?.overall) || 0)

  // Words learned in memory (SM-2 tracked or user vocabulary cache)
  const vocabularyWordsCount = sm2Stats.totalTracked > 0
    ? sm2Stats.totalTracked
    : (user?.vocabulary && typeof user.vocabulary === 'object' ? Object.keys(user.vocabulary).length : 0)

  // Difficulty badge
  const currentDifficulty = Number(persistedLearnerStats?.currentDifficultyLevel) || Number(skillStats?.difficulty) || 1
  const getDifficultyBadge = (level = 1) => {
    switch (level) {
      case 5: return { label: 'Mastery', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' }
      case 4: return { label: 'Advanced', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' }
      case 3: return { label: 'Intermediate', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' }
      case 2: return { label: 'Elementary', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' }
      default: return { label: 'Beginner', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' }
    }
  }
  const diffBadge = getDifficultyBadge(currentDifficulty)

  // ── 3. Streak & Calendar Calculations ─────────────────────────────────────
  const persistedStreak = Number(user?.streak) || Number(streak) || 0
  const longestStreak = Math.max(Number(analytics.longestStreak) || 0, persistedStreak)
  const todayKey = getDateKey(new Date())

  const activityByDate = useMemo(() => {
    return (analytics.activity || []).reduce((result, item) => {
      const current = result[item.activity_date] || {
        activity_date: item.activity_date,
        exercises_completed: 0,
        xp_earned: 0,
        session_duration_seconds: 0,
      }
      result[item.activity_date] = {
        ...current,
        exercises_completed: current.exercises_completed + (Number(item.exercises_completed) || 0),
        xp_earned: current.xp_earned + (Number(item.xp_earned) || 0),
        session_duration_seconds: current.session_duration_seconds + (Number(item.session_duration_seconds) || 0),
      }
      return result
    }, {})
  }, [analytics.activity])

  const practicedDates = useMemo(() => {
    const set = new Set([
      ...Object.entries(activityByDate)
        .filter(([, act]) => (Number(act.exercises_completed) || 0) > 0 || (Number(act.session_duration_seconds) || 0) > 0 || (Number(act.xp_earned) || 0) > 0)
        .map(([dateKey]) => dateKey),
      ...(analytics.lessonAttempts || []).map((attempt) => attempt.completed_at?.slice(0, 10)).filter(Boolean),
    ])

    if (user?.lastActiveDate && persistedStreak > 0) {
      const lastActiveDate = new Date(`${user.lastActiveDate}T12:00:00`)
      for (let offset = 0; offset < persistedStreak; offset += 1) {
        const streakDate = new Date(lastActiveDate)
        streakDate.setDate(streakDate.getDate() - offset)
        set.add(getDateKey(streakDate))
      }
    }
    return set
  }, [activityByDate, analytics.lessonAttempts, user?.lastActiveDate, persistedStreak])

  // Current week (Monday to Sunday)
  const currentWeek = useMemo(() => {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date()
      date.setHours(12, 0, 0, 0)
      const mondayOffset = (date.getDay() + 6) % 7
      date.setDate(date.getDate() - mondayOffset + index)
      return { date, dateKey: getDateKey(date) }
    })
  }, [])

  const daysActiveThisWeek = currentWeek.filter((day) => practicedDates.has(day.dateKey)).length
  const exercisesThisWeek = currentWeek.reduce((sum, day) => {
    return sum + (activityByDate[day.dateKey]?.exercises_completed || 0)
  }, 0)

  // 14-day Daily Activity Trend for visualization
  const past14Days = useMemo(() => {
    return Array.from({ length: 14 }, (_, index) => {
      const d = new Date()
      d.setHours(12, 0, 0, 0)
      d.setDate(d.getDate() - (13 - index))
      const key = getDateKey(d)
      const act = activityByDate[key] || { exercises_completed: 0, xp_earned: 0, session_duration_seconds: 0 }
      return {
        date: d,
        dateKey: key,
        dayName: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2),
        dayNum: d.getDate(),
        exercises: Number(act.exercises_completed) || 0,
        xp: Number(act.xp_earned) || 0,
        seconds: Number(act.session_duration_seconds) || 0,
        isToday: key === todayKey,
      }
    })
  }, [activityByDate, todayKey])

  const totalExercises14 = past14Days.reduce((sum, d) => sum + d.exercises, 0)
  const totalXP14 = past14Days.reduce((sum, d) => sum + d.xp, 0)
  const totalSeconds14 = past14Days.reduce((sum, d) => sum + d.seconds, 0)
  const maxExercises14 = Math.max(...past14Days.map((d) => d.exercises), 1)

  // 28-day Monthly Heat Matrix for Streak modal
  const past28Days = useMemo(() => {
    return Array.from({ length: 28 }, (_, index) => {
      const d = new Date()
      d.setHours(12, 0, 0, 0)
      d.setDate(d.getDate() - (27 - index))
      const key = getDateKey(d)
      return {
        date: d,
        dateKey: key,
        dayNum: d.getDate(),
        isPracticed: practicedDates.has(key),
        isToday: key === todayKey,
      }
    })
  }, [practicedDates, todayKey])

  const activeDays28 = past28Days.filter((d) => d.isPracticed).length

  // Streak Milestones
  const streakMilestones = [3, 7, 14, 30, 50, 100, 365]
  const nextMilestone = streakMilestones.find((m) => m > persistedStreak) || (persistedStreak + 50)

  // ── 4. Language-Scoped Skill Progress ──────────────────────────────────────
  const persistedSkills = persistedLearnerStats?.skills || {}
  const skillsList = [
    {
      key: 'vocabulary',
      label: 'Vocabulary',
      icon: '📖',
      score: Number(persistedSkills.vocabulary?.score) || Number(skillStats?.vocabulary) || 0,
      attempts: Number(persistedSkills.vocabulary?.attempts) || 0,
      correct: Number(persistedSkills.vocabulary?.correct) || 0,
    },
    {
      key: 'listening',
      label: 'Listening',
      icon: '🎧',
      score: Number(persistedSkills.listening?.score) || Number(skillStats?.listening) || 0,
      attempts: Number(persistedSkills.listening?.attempts) || 0,
      correct: Number(persistedSkills.listening?.correct) || 0,
    },
    {
      key: 'speaking',
      label: 'Speaking',
      icon: '🎙️',
      score: Number(persistedSkills.speaking?.score) || Number(skillStats?.speaking) || 0,
      attempts: Number(persistedSkills.speaking?.attempts) || 0,
      correct: Number(persistedSkills.speaking?.correct) || 0,
    },
    {
      key: 'grammar',
      label: 'Grammar',
      icon: '📝',
      score: Number(persistedSkills.grammar?.score) || Number(skillStats?.grammar) || 0,
      attempts: Number(persistedSkills.grammar?.attempts) || 0,
      correct: Number(persistedSkills.grammar?.correct) || 0,
    },
    {
      key: 'reading',
      label: 'Reading',
      icon: '📜',
      score: Number(persistedSkills.reading?.score) || Number(skillStats?.reading) || 0,
      attempts: Number(persistedSkills.reading?.attempts) || 0,
      correct: Number(persistedSkills.reading?.correct) || 0,
    },
  ]

  const persistedTopics = persistedLearnerStats?.topics || {}
  const practicedTopicsList = Object.values(persistedTopics).filter((t) => (t.attempts || 0) > 0)

  const [showAllLessons, setShowAllLessons] = useState(false)
  const [libraryTierFilter, setLibraryTierFilter] = useState('all') // 'all' | 'script' | 'beginner' | 'intermediate' | 'advanced'

  const languageTopics = useMemo(() => (
    getTopicCategoriesForLanguage(learningLang.id)
  ), [learningLang.id])

  // Stable library index for the current adaptive lesson (1-based position of
  // its topic in the language's lesson library).
  const lessonIndex = useMemo(() => {
    const idx = languageTopics.findIndex((t) => t.id === nextLesson?.topicId)
    return idx >= 0 ? idx + 1 : 1
  }, [languageTopics, nextLesson?.topicId])

  const scriptStatus = useMemo(() => {
    const profile = getLearnerProfile(learningLang.id)
    return getScriptFoundationStatus(learningLang.id, completedLessonsList, profile)
  }, [learningLang.id, completedLessonsList, nextLesson?.topicId])

  const scriptFamily = useMemo(() => getScriptFamilyInfo(learningLang.id), [learningLang.id])
  const alreadySharesScript = sharesScriptFamily(user?.preferredLanguage, learningLang.id)

  const [isSkippingScript, setIsSkippingScript] = useState(false)

  const handleSkipScriptFoundation = async () => {
    if (isSkippingScript || !scriptStatus.requiresScript) return
    setIsSkippingScript(true)
    try {
      const updatedStats = skipScriptFoundation(learningLang.id)
      if (user?.id && updatedStats) {
        await persistLearnerStats(user.id, updatedStats)
      }

      const scriptLessonIds = scriptStatus.steps.map((s) => s.lessonId)
      const currentLangProgress = user?.languageProgress?.[learningLang.id] || {}
      const mergedLangCompleted = Array.from(new Set([
        ...(Array.isArray(currentLangProgress.completedLessons) ? currentLangProgress.completedLessons : []),
        ...scriptLessonIds,
      ]))
      const mergedAllCompleted = Array.from(new Set([
        ...(Array.isArray(user?.completedLessons) ? user.completedLessons : []),
        ...scriptLessonIds,
      ]))

      if (typeof updateUser === 'function') {
        await updateUser({
          completedLessons: mergedAllCompleted,
          languageProgress: {
            ...(user?.languageProgress || {}),
            [learningLang.id]: {
              ...currentLangProgress,
              completedLessons: mergedLangCompleted,
            },
          },
          ...(updatedStats ? { learnerStats: updatedStats } : {}),
        })
      }

      await loadAdaptiveDashboard()
    } catch (err) {
      console.warn('[Dashboard] Skip script foundation error:', err)
    } finally {
      setIsSkippingScript(false)
    }
  }

  // ── 5. Continue Learning Navigation ───────────────────────────────────────
  const handleStartLesson = (topicId = null, lessonId = null) => {
    if (lessonId) {
      navigate(`/lesson/${lessonId}`)
    } else if (topicId) {
      navigate(`/lesson/${learningLang.id}-adaptive-${topicId}`)
    } else if (nextLesson?.id) {
      navigate(`/lesson/${nextLesson.id}`)
    } else {
      const targetGoal = user?.goal || 'greetings'
      navigate(`/lesson/${learningLang.id}-adaptive-${targetGoal}`)
    }
  }

  // Stable adaptive lessons for the current target language. Site language only
  // localizes this library's UI; target language determines lesson content.
  const allCurriculumLessons = useMemo(() => {
    return getLessonLibrary({ languageId: learningLang.id, siteLanguage })
  }, [learningLang.id, siteLanguage])

  const filteredCurriculumLessons = useMemo(() => {
    if (libraryTierFilter === 'all') return allCurriculumLessons
    return allCurriculumLessons.filter((l) => l.difficultyTier === libraryTierFilter)
  }, [allCurriculumLessons, libraryTierFilter])

  const completedLessonsSet = useMemo(() => {
    return new Set(completedLessonsList)
  }, [completedLessonsList])

  const curriculumState = useMemo(() => (
    getCurrentCurriculumObjective(learningLang.id, completedLessonsList)
  ), [learningLang.id, completedLessonsList])
  const activeCurriculumObjective = curriculumState.current
  const activeObjectiveTopic = activeCurriculumObjective
    ? TOPIC_CATEGORIES.find((topic) => topic.id === activeCurriculumObjective.topicId)
    : null
  const nextObjectiveTopic = curriculumState.next
    ? TOPIC_CATEGORIES.find((topic) => topic.id === curriculumState.next.topicId)
    : null
  const recommendedCurriculumObjective = getCurriculumObjectiveByTopic(nextLesson?.topicId)

  // Dynamic exercise count & duration
  const exerciseCount = nextLesson?.exercises?.length || 10
  const estimatedMinutes = Math.max(3, Math.ceil(exerciseCount * 0.45))

  const handleToggleNotifications = async () => {
    setIsUpdatingNotif(true)
    setNotificationMsg(null)
    if (notificationState === 'granted') {
      const res = await unsubscribeFromPush(user)
      if (res.success) {
        setNotificationState('default')
        setNotificationMsg('Streak reminders turned off.')
      }
    } else {
      const res = await subscribeToPush(user)
      if (res.success) {
        setNotificationState('granted')
        setNotificationMsg(res.message || 'Streak reminders enabled!')
      } else {
        setNotificationState(getNotificationPermission())
        setNotificationMsg(res.message || 'Could not enable notifications.')
      }
    }
    setIsUpdatingNotif(false)
  }

  const handleSendTestAlert = async () => {
    const res = await sendPushNotificationTest(user, {
      title: `${learningLang.name} Streak Safe! 🔥`,
      body: `Keep up the great work learning ${learningLang.name}!`,
    })
    setNotificationMsg(res.message)
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] dark:bg-slate-950 flex flex-col md:flex-row pb-20 md:pb-6">
      {/* 1. LEFT SIDEBAR NAVIGATION */}
      <AppSidebar />

      {/* 2. CENTER CONTENT WITH TOP STICKY NAVBAR */}
      <main className="flex-1 min-w-0 md:ml-72 flex flex-col min-h-screen">
        <TopNavbar onStreakClick={() => setShowStreakDetails(true)} />

        <div className="p-4 sm:p-6 lg:p-8 space-y-6 w-full max-w-full flex-1">

          {/* ── Placement Plan Welcome Banner (Dismissible) ───────────────── */}
          <AnimatePresence>
            {showPlanBanner && user.learningPlan && (
              <motion.div
                initial={{ opacity: 0, y: -15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="bg-gradient-to-r from-[#0B8F62] via-[#0ea5e9] to-[#3B82F6] rounded-2xl p-4 text-white relative overflow-hidden shadow-sm"
              >
                <button
                  onClick={() => setShowPlanBanner(false)}
                  className="absolute top-2.5 right-3 text-white/70 hover:text-white text-lg font-bold"
                  aria-label={t('dismiss')}
                >
                  ×
                </button>
                <div className="flex items-start gap-3">
                  <div className="text-2xl">🎯</div>
                  <div className="flex-1">
                    <p className="font-extrabold text-xs uppercase tracking-wider text-white/80 mb-0.5">
                      {t('personalized_path') || 'Your Personalized Path'}
                    </p>
                    <p className="font-bold text-sm">
                      {user.learningPlan.startingLevel} · {user.learningPlan.goal}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {(user.learningPlan.focusAreas || []).slice(0, 3).map((area, i) => (
                        <span key={i} className="text-[11px] font-semibold bg-white/20 px-2 py-0.5 rounded-full">
                          {area}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── DASHBOARD GRID: Two-column top, full-width bottom ─────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full">
            
            {/* ── PRIMARY COLUMN: Next Lesson + Due Reviews (Left 8/12) ───── */}
            <div className="lg:col-span-8 space-y-6">

              {/* 1. Next Lesson Hero Card */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-[#E8E6E0] dark:border-slate-800 p-5 md:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[#0B8F62] dark:text-[#34D399] uppercase tracking-wider">
                    <Sparkles size={15} />
                    <span>{t('continue_lesson') || 'Your Next Lesson'}</span>
                  </div>
                  <span className="text-[11px] font-bold text-[#77736B] dark:text-slate-400">
                    {exerciseCount} {t('exercises') || 'exercises'} · ~{estimatedMinutes} mins
                  </span>
                </div>

                {loading ? (
                  <div className="bg-[#F7F5EF]/80 dark:bg-slate-800/60 rounded-2xl p-6 flex flex-col items-center justify-center gap-2 border border-[#E8E6E0] dark:border-slate-700">
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                      className="w-6 h-6 border-2 border-[#0B8F62] border-t-transparent rounded-full"
                    />
                    <p className="text-xs text-[#77736B] dark:text-slate-400 font-bold">
                      {t('selecting_personalized_exercises') || 'Selecting personalized exercises for'} {learningLang.name}...
                    </p>
                  </div>
                ) : lessonError ? (
                  <div className="bg-rose-50 dark:bg-rose-950/40 rounded-2xl p-5 border border-rose-200 dark:border-rose-900/60 space-y-3">
                    <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 text-xs font-bold">
                      <AlertTriangle size={16} />
                      <span>{t('unable_assemble_adaptive_lesson') || 'Unable to assemble adaptive lesson'}</span>
                    </div>
                    <p className="text-[11px] text-rose-600 dark:text-rose-300">
                      {lessonError}
                    </p>
                    <button
                      type="button"
                      onClick={loadAdaptiveDashboard}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      <span>{t('retry') || 'Retry'}</span>
                    </button>
                  </div>
                ) : !nextLesson ? (
                  <div className="bg-[#F7F5EF] dark:bg-slate-800/60 rounded-2xl p-6 text-center border border-[#E8E6E0] dark:border-slate-700 space-y-3">
                    <div className="text-3xl">🌱</div>
                    <div>
                      <h4 className="font-black text-sm text-[#25231F] dark:text-white">
                        {t('ready_to_start_learning') || 'Ready to start learning'} {learningLang.name}?
                      </h4>
                      <p className="text-xs text-[#77736B] dark:text-slate-400 mt-1">
                        {t('begin_foundational') || 'Begin with foundational greetings and core everyday vocabulary.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartLesson('greetings')}
                      className="py-2.5 px-4 bg-[#0B8F62] hover:bg-[#097b54] text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <Play size={14} className="fill-white" />
                      <span>{t('start_greetings') || 'Start Greetings'}</span>
                    </button>
                  </div>
) : (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0B8F62] to-[#10B981] flex items-center justify-center text-white text-xl font-black shadow-md shadow-[#0B8F62]/20 shrink-0">
                          {lessonIndex}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#0B8F62] dark:text-[#34D399] bg-[#0B8F62]/10 px-2 py-0.5 rounded-full">
                              {t('adaptive_lesson') || 'Adaptive Lesson'}
                            </span>
                            {nextLesson?.difficultyLabel && (
                              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                                {nextLesson.difficultyLabel}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base md:text-lg font-black text-[#25231F] dark:text-white truncate mt-0.5">
                            {nextLesson?.name || 'Everyday Essentials'}
                          </h3>
                          <p className="text-xs text-[#77736B] dark:text-slate-400 font-medium">
                            {nextLesson?.nameNative || learningLang.nativeName}
                          </p>
                        </div>
                      </div>

                    <div className="bg-white/80 dark:bg-slate-800/80 rounded-xl p-2.5 border border-[#E8E6E0] dark:border-slate-700 flex items-start gap-2 text-xs">
                      <Brain size={16} className="text-[#0B8F62] shrink-0 mt-0.5" />
                      <p className="text-[#25231F] dark:text-slate-200 font-semibold leading-relaxed">
                        <span className="font-black text-[#0B8F62]">{t('adapts_dynamically') || 'Adapts to you'}: </span>
                        {getLocalizedRationale(nextLesson?.rationale || nextLesson?.description)}
                      </p>
                    </div>

                    <motion.button
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => handleStartLesson()}
                      className="w-full py-3.5 px-4 bg-gradient-to-r from-[#0B8F62] to-[#10B981] hover:from-[#097b54] hover:to-[#059669] text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 shadow-md shadow-[#0B8F62]/20 hover:shadow-lg transition-all cursor-pointer"
                    >
                      <Play size={16} className="fill-white" />
                      <span>{t('start_lesson') || 'Continue Learning'}</span>
                    </motion.button>
                  </div>
                )}
              </div>

              {/* 1.25 Duolingo-Style Script-First Roadmap for Non-Latin Indic Scripts */}
              {scriptStatus.requiresScript && !scriptStatus.isComplete && (
                <section
                  aria-label={t('script_path_title')}
                  className="bg-gradient-to-br from-amber-50 via-white to-emerald-50/40 dark:from-amber-950/30 dark:via-slate-900 dark:to-emerald-950/20 rounded-3xl shadow-sm border border-amber-200/80 dark:border-amber-900/50 p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        <Sparkles size={13} />
                        <span>{t('script_path_badge')} · {scriptFamily.name} ({scriptFamily.nativeName})</span>
                      </div>
                      <h2 className="font-black text-base text-[#25231F] dark:text-white">
                        {t('script_path_title')}
                      </h2>
                      <p className="text-xs text-[#77736B] dark:text-slate-400 leading-relaxed">
                        {alreadySharesScript
                          ? t('script_path_shared_hint')
                          : t('script_path_subtitle')}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                      {scriptStatus.completedSteps}/{scriptStatus.totalSteps} {t('completed_tag')}
                    </span>
                  </div>

                  {/* 5-Stage Visual Progression: Vowels -> Consonants -> Matras -> Small Words -> Greetings */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {scriptStatus.steps.map((step, idx) => {
                      const isCurrent = scriptStatus.nextStep?.topicId === step.topicId
                      const isLocked = !step.isCompleted && !isCurrent
                      const stepTopic = TOPIC_CATEGORIES.find((c) => c.id === step.topicId)
                      return (
                        <button
                          key={step.topicId}
                          type="button"
                          onClick={() => handleStartLesson(step.topicId, step.lessonId)}
                          className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                            step.isCompleted
                              ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                              : isCurrent
                                ? 'bg-white dark:bg-slate-800 border-[#0B8F62] ring-2 ring-[#0B8F62]/25 shadow-sm'
                                : 'bg-white/60 dark:bg-slate-800/40 border-[#E8E6E0] dark:border-slate-700/70 opacity-80 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-lg">{stepTopic?.icon || '🔤'}</span>
                            {step.isCompleted ? (
                              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                            ) : isCurrent ? (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-[#0B8F62] text-white">
                                {t('script_step_now')}
                              </span>
                            ) : (
                              <span className="text-[10px] font-black text-slate-400">
                                {idx + 1}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="font-black text-xs text-[#25231F] dark:text-white leading-snug">
                              {t(`topic_${step.topicId}`)}
                            </p>
                            <p className="text-[10px] text-[#77736B] dark:text-slate-400 mt-0.5">
                              {isLocked ? t('script_step_up_next') : step.isCompleted ? t('lesson_status_complete') : t('open_lesson')}
                            </p>
                          </div>
                        </button>
                      )
                    })}

                    {/* Stage 4 Preview: Conversations & Questions unlocked after Small Words */}
                    <div className="p-3 rounded-2xl border border-dashed border-[#E8E6E0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 flex flex-col justify-between gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-lg">🙏</span>
                        <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {t('script_step_unlocks')}
                        </span>
                      </div>
                      <div>
                        <p className="font-black text-xs text-[#25231F] dark:text-slate-200 leading-snug">
                          {t('topic_greetings')}
                        </p>
                        <p className="text-[10px] text-[#77736B] dark:text-slate-400 mt-0.5">
                          {t('script_then_questions')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1 flex-wrap border-t border-amber-200/60 dark:border-amber-900/40">
                    <button
                      type="button"
                      onClick={() => navigate('/letters')}
                      className="text-xs font-bold text-[#0B8F62] dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {t('script_open_chart_link')} →
                    </button>
                    <button
                      type="button"
                      disabled={isSkippingScript}
                      onClick={handleSkipScriptFoundation}
                      className="text-xs font-bold text-[#77736B] dark:text-slate-400 hover:text-[#25231F] dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {t('script_already_know_skip')} →
                    </button>
                  </div>
                </section>
              )}

              {activeCurriculumObjective && activeObjectiveTopic && (
                <section className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-[#E8E6E0] dark:border-slate-800 p-5 space-y-3" aria-label={t('curriculum_current_objective')}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-black text-[#0B8F62] dark:text-[#34D399] uppercase tracking-wider">
                        <Compass size={14} />
                        <span>{t('curriculum_current_objective')}</span>
                      </div>
                      <h2 className="font-black text-base text-[#25231F] dark:text-white mt-1">
                        {activeObjectiveTopic.icon} {t(`topic_${activeCurriculumObjective.topicId}`)}
                      </h2>
                    </div>
                    <span className="shrink-0 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#0B8F62]/10 text-[#0B8F62] dark:text-[#34D399]">
                      {curriculumState.completedCount + 1}/{curriculumState.totalCount} · {activeCurriculumObjective.level}
                    </span>
                  </div>
                  <p className="text-xs text-[#77736B] dark:text-slate-400 leading-relaxed">
                    <span className="font-black text-[#25231F] dark:text-slate-200">{t('curriculum_why_label')} </span>
                    {t('curriculum_why_template').replace('{topic}', t(`topic_${activeCurriculumObjective.topicId}`))}
                  </p>
                  <p className="text-xs text-[#77736B] dark:text-slate-400 leading-relaxed">
                    <span className="font-black text-[#25231F] dark:text-slate-200">{t('curriculum_unlocks_label')} </span>
                    {nextObjectiveTopic
                      ? t('curriculum_unlock_template').replace('{topic}', t(`topic_${nextObjectiveTopic.id}`))
                      : t('curriculum_path_complete')}
                  </p>
                  {recommendedCurriculumObjective && recommendedCurriculumObjective.id !== activeCurriculumObjective.id && (
                    <p className="text-[11px] text-[#0B8F62] dark:text-[#34D399] font-bold">
                      {t('curriculum_adaptive_note')}
                    </p>
                  )}
                </section>
              )}

              {/* 1.5 Shared 14-Day Activity Chart */}
              <ActivityChart activity={analytics.activity} />

              {/* 2. Spaced Repetition Due Reviews Card */}
              {dueReviews.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-[#E8E6E0] dark:border-slate-800 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[#D84B42] dark:text-[#F87171] uppercase tracking-wider">
                      <RefreshCw size={14} className="animate-spin" style={{ animationDuration: '8s' }} />
                      <span>{t('review_candidates') || 'Spaced Review Ready'}</span>
                    </div>
                    <span className="text-[11px] font-bold text-[#77736B] dark:text-slate-400">
                      {dueReviews.length} {t('words_due') || 'words due'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {dueReviews.map((item, idx) => {
                      const translatedMeaning = item.translation
                        ? translateMeaning(item.translation, user?.preferredLanguage || siteLanguage || 'en')
                        : ''
                      return (
                        <div
                          key={idx}
                          className="px-3 py-1.5 bg-[#F7F5EF] dark:bg-slate-800 rounded-xl border border-[#E8E6E0] dark:border-slate-700 text-xs font-bold text-[#25231F] dark:text-slate-200 flex items-center gap-1.5"
                        >
                          <span>{item.word}</span>
                          {translatedMeaning && (
                            <span className="text-[10px] text-[#77736B] dark:text-slate-400 font-normal">
                              ({translatedMeaning})
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  <button
                    onClick={() => navigate('/practice')}
                    className="w-full py-2.5 bg-[#D84B42]/10 hover:bg-[#D84B42]/20 text-[#D84B42] dark:text-[#F87171] rounded-xl text-xs font-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>{t('need_review') || 'Practice Due Reviews'}</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}

              {/* 3. Topic Discovery Hub (Explore Topics Adaptively) */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-[#E8E6E0] dark:border-slate-800 p-5 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#E8E6E0]/70 dark:border-slate-800">
                  <div>
                    <h2 className="font-black text-sm text-[#25231F] dark:text-white flex items-center gap-1.5">
                      <Compass size={16} className="text-[#0B8F62]" />
                      {t('explore_topics') || 'Explore Topics'}
                    </h2>
                    <p className="text-[11px] text-[#77736B] dark:text-slate-400 font-medium">
                      {t('explore_topics_subtitle') || 'Tap any topic — the engine constructs an adaptive exercise set'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  {languageTopics.slice(0, 6).map((topic) => {
                    const isWeak = weakAreas.topics.some((w) => w.id === topic.id)
                    const topicLabel = t(`topic_${topic.id}`) || topic.name
                    return (
                      <motion.button
                        key={topic.id}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleStartLesson(topic.id)}
                        className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between h-24 cursor-pointer ${
                          isWeak
                            ? 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60'
                            : 'bg-[#F7F5EF]/60 dark:bg-slate-800/60 border-[#E8E6E0] dark:border-slate-700/60 hover:border-[#0B8F62]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-2xl">{topic.icon}</span>
                          {isWeak && (
                            <span className="px-1.5 py-0.5 bg-rose-500 text-white text-[9px] font-black rounded-md">
                              {t('needs_focus') || 'Needs Focus'}
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="font-black text-xs text-[#25231F] dark:text-white leading-tight">
                            {topicLabel}
                          </p>
                          <span className="text-[10px] text-[#0B8F62] font-bold flex items-center gap-0.5 mt-0.5">
                            <span>{t('practice') || 'Practice'}</span>
                            <ArrowRight size={10} />
                          </span>
                        </div>
                      </motion.button>
                    )
                  })}
                </div>
              </div>

              {/* 3.5 Endless Infinite Fluency Mode (Beginner / Intermediate / Advanced) */}
              <div className="bg-gradient-to-br from-emerald-50 via-white to-sky-50/60 dark:from-emerald-950/30 dark:via-slate-900 dark:to-sky-950/20 rounded-3xl shadow-sm border border-emerald-200/80 dark:border-emerald-900/50 p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#0B8F62] dark:text-[#34D399]">
                      <Zap size={14} />
                      <span>{t('infinite_mode_badge')}</span>
                    </div>
                    <h2 className="font-black text-base text-[#25231F] dark:text-white mt-0.5">
                      {t('infinite_mode_title')}
                    </h2>
                    <p className="text-xs text-[#77736B] dark:text-slate-400 mt-0.5 leading-relaxed">
                      {t('infinite_mode_subtitle')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      tier: 'beginner',
                      badge: 'A0–A1',
                      label: t('level_beginner'),
                      desc: t('infinite_beginner_desc'),
                      style: 'border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-800/80 hover:border-emerald-500',
                      pill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
                    },
                    {
                      tier: 'intermediate',
                      badge: 'A2–B1',
                      label: t('level_intermediate'),
                      desc: t('infinite_intermediate_desc'),
                      style: 'border-sky-200 dark:border-sky-800/70 bg-white dark:bg-slate-800/80 hover:border-sky-500',
                      pill: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
                    },
                    {
                      tier: 'advanced',
                      badge: 'B2–C1',
                      label: t('level_advanced'),
                      desc: t('infinite_advanced_desc'),
                      style: 'border-purple-200 dark:border-purple-800/70 bg-white dark:bg-slate-800/80 hover:border-purple-500',
                      pill: 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300',
                    },
                  ].map((item) => (
                    <motion.button
                      key={item.tier}
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleStartLesson(null, `${learningLang.id}-adaptive-infinite_${item.tier}-${Date.now()}`)}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-2 cursor-pointer ${item.style}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${item.pill}`}>
                          {item.badge}
                        </span>
                        <Play size={13} className="text-[#0B8F62] dark:text-[#34D399] fill-current" />
                      </div>
                      <div>
                        <p className="font-black text-xs text-[#25231F] dark:text-white">
                          {item.label}
                        </p>
                        <p className="text-[10px] text-[#77736B] dark:text-slate-400 mt-0.5 leading-snug">
                          {item.desc}
                        </p>
                      </div>
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* 4. Authentic Lessons Library */}
              {allCurriculumLessons.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-[#E8E6E0] dark:border-slate-800 p-5 space-y-3.5">
                    <div className="flex items-center justify-between pb-2 border-b border-[#E8E6E0]/70 dark:border-slate-800 flex-wrap gap-2">
                      <div>
                        <h2 className="font-black text-sm text-[#25231F] dark:text-white flex items-center gap-1.5">
                          <BookOpen size={16} className="text-[#0B8F62]" />
                          <span>{learningLang.name} {t('lessons_library_title') || 'Lessons Library'}</span>
                        </h2>
                        <p className="text-[11px] text-[#77736B] dark:text-slate-400 font-medium">
                          {t('lessons_library_subtitle')}
                        </p>
                      </div>
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0B8F62]/10 text-[#0B8F62] dark:text-[#34D399]">
                        {allCurriculumLessons.filter((l) => completedLessonsSet.has(l.id)).length}/{allCurriculumLessons.length} {t('completed_tag') || 'Completed'}
                      </span>
                    </div>

                    {/* Level Track Filter Pills */}
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: t('filter_all_levels') },
                        ...(scriptStatus.requiresScript ? [{ id: 'script', label: t('script_foundation_tag') }] : []),
                        { id: 'beginner', label: t('level_beginner') },
                        { id: 'intermediate', label: t('level_intermediate') },
                        { id: 'advanced', label: t('level_advanced') },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => { setLibraryTierFilter(tab.id); setShowAllLessons(true) }}
                          className={`px-3 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer ${
                            libraryTierFilter === tab.id
                              ? 'bg-[#0B8F62] text-white shadow-xs'
                              : 'bg-[#F7F5EF] dark:bg-slate-800 text-[#77736B] dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(showAllLessons ? filteredCurriculumLessons : filteredCurriculumLessons.slice(0, 6)).map((lesson) => {
                        const isCompleted = completedLessonsSet.has(lesson.id)
                        const tierBadgeClass = lesson.difficultyTier === 'advanced'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                          : lesson.difficultyTier === 'intermediate'
                            ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                            : lesson.difficultyTier === 'script'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                        const tierLabel = lesson.difficultyTier === 'advanced'
                          ? t('level_advanced')
                          : lesson.difficultyTier === 'intermediate'
                            ? t('level_intermediate')
                            : lesson.difficultyTier === 'script'
                              ? t('script_foundation_tag')
                              : t('level_beginner')
                        return (
                          <div
                            key={lesson.id}
                            className="p-3.5 rounded-2xl border border-[#E8E6E0] dark:border-slate-800 bg-[#F7F5EF]/50 dark:bg-slate-800/40 flex flex-col justify-between space-y-2.5 hover:border-[#0B8F62]/60 transition-all"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${tierBadgeClass}`}>
                                    {tierLabel} · {lesson.level}
                                  </span>
                                </div>
                                <h3 className="font-black text-xs text-[#25231F] dark:text-white truncate mt-1">
                                  {lesson.icon} {lesson.title}
                                </h3>
                              </div>
                              {isCompleted ? (
                                <span className="shrink-0 flex items-center gap-1 text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md">
                                  <CheckCircle2 size={12} />
                                  <span>{t('lesson_status_complete')}</span>
                                </span>
                              ) : (
                                <span className="shrink-0 text-[10px] text-slate-400 font-bold bg-white dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                                  {t('lesson_status_not_started')}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                              <span className="text-[10px] text-[#77736B] dark:text-slate-400">
                                {lesson.questionCount} {t('questions')} · {isCompleted ? `${lesson.questionCount}/${lesson.questionCount}` : `0/${lesson.questionCount}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleStartLesson(null, lesson.id)}
                                className={`px-3 py-1 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                                  isCompleted
                                    ? 'bg-slate-200/70 hover:bg-slate-300 text-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 dark:text-slate-200'
                                    : 'bg-[#0B8F62] hover:bg-[#097b54] text-white shadow-xs'
                                }`}
                              >
                                <span>{isCompleted ? t('replay') : t('open_lesson')}</span>
                                <Play size={10} className="fill-current" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {filteredCurriculumLessons.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setShowAllLessons((prev) => !prev)}
                        className="w-full py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-black transition-colors cursor-pointer text-center"
                      >
                        {showAllLessons ? (t('show_fewer_lessons') || 'Show Fewer Lessons') : `${t('view_all_lessons') || 'View All Lessons'} (${filteredCurriculumLessons.length}) →`}
                      </button>
                    )}
                  </div>
              )}

              {/* 5. Subordinated Quick Tools */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/practice')}
                  className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E6E0] dark:border-slate-800 text-left hover:border-[#0B8F62] transition-colors cursor-pointer flex flex-col gap-1 shadow-xs"
                >
                  <span className="text-xl">🎯</span>
                  <span className="font-black text-xs text-[#25231F] dark:text-white">{t('practice') || 'Practice'}</span>
                  <span className="text-[10px] text-[#77736B] dark:text-slate-400">{t('targeted_drills') || 'Targeted drills'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/speaking')}
                  className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E6E0] dark:border-slate-800 text-left hover:border-[#0B8F62] transition-colors cursor-pointer flex flex-col gap-1 shadow-xs"
                >
                  <span className="text-xl">🎙️</span>
                  <span className="font-black text-xs text-[#25231F] dark:text-white">{t('speaking') || 'Speaking'}</span>
                  <span className="text-[10px] text-[#77736B] dark:text-slate-400">{t('voice_tutor') || 'Voice tutor'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/letters')}
                  className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E6E0] dark:border-slate-800 text-left hover:border-[#0B8F62] transition-colors cursor-pointer flex flex-col gap-1 shadow-xs"
                >
                  <span className="text-xl">🔤</span>
                  <span className="font-black text-xs text-[#25231F] dark:text-white">{t('letters') || 'Letters / Script'}</span>
                  <span className="text-[10px] text-[#77736B] dark:text-slate-400">{t('script_chart') || 'Script chart'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/review')}
                  className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E6E0] dark:border-slate-800 text-left hover:border-[#0B8F62] transition-colors cursor-pointer flex flex-col gap-1 shadow-xs"
                >
                  <span className="text-xl">🔄</span>
                  <span className="font-black text-xs text-[#25231F] dark:text-white">{t('review') || 'Review'}</span>
                  <span className="text-[10px] text-[#77736B] dark:text-slate-400">{t('past_lessons') || 'Past lessons'}</span>
                </button>
              </div>

            </div>

            {/* ── SECONDARY COLUMN: Sticky Sidebar Tools (Right 4/12) ────────────── */}
            <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24 self-start">
              {/* Live Translator, Quests & Leaderboard Sidebar Widgets */}
              <RightSidebar onStreakClick={() => setShowStreakDetails(true)} />
            </div>

          </div>
        </div>
      </main>

      {/* ── 4. STREAK DETAIL DRAWER / MODAL (Milestone 3B Enhanced) ────── */}
      <AnimatePresence>
        {showStreakDetails && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#25231F]/50 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowStreakDetails(false)}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="streak-details-title"
              className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:rounded-3xl border border-[#E8E6E0] dark:border-slate-800 space-y-4"
              initial={{ y: 32 }}
              animate={{ y: 0 }}
              exit={{ y: 32 }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-[#D84B42]">
                    <Flame size={22} fill="currentColor" />
                    <h2 id="streak-details-title" className="text-lg font-black text-[#25231F] dark:text-white">
                      {t('streak_details') || 'Streak Details'}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#77736B] dark:text-slate-400">
                    Keep your daily momentum alive across all your Indian language sessions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStreakDetails(false)}
                  className="rounded-lg p-1.5 text-[#77736B] hover:bg-[#F7F5EF] dark:hover:bg-slate-800 cursor-pointer"
                  aria-label={t('close')}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Current & Longest Streak Counters */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#D84B42]/10 p-3.5 border border-[#D84B42]/20">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#D84B42]">
                    {t('current_streak') || 'Current Streak'}
                  </p>
                  <p className="mt-1 text-2xl font-black text-[#25231F] dark:text-white">
                    {persistedStreak} <span className="text-sm font-bold text-[#77736B]">{t('days') || 'days'}</span>
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F7F5EF] dark:bg-slate-800 p-3.5 border border-[#E8E6E0] dark:border-slate-700">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#77736B] dark:text-slate-400">
                    {t('longest_streak') || 'Longest Streak'}
                  </p>
                  <p className="mt-1 text-2xl font-black text-[#25231F] dark:text-white">
                    {longestStreak} <span className="text-sm font-bold text-[#77736B]">{t('days') || 'days'}</span>
                  </p>
                </div>
              </div>

              {/* Today Status Pill */}
              <div className="p-3 rounded-2xl border border-[#E8E6E0] dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-[#25231F] dark:text-white block">{t('todays_practice') || "Today's Practice"}</span>
                  <span className="text-[11px] text-[#77736B] dark:text-slate-400">
                    {practicedDates.has(todayKey)
                      ? (t('streak_preserved_today') || 'Goal accomplished! Streak preserved for today.')
                      : (t('complete_lesson_to_keep_streak') || 'Complete any lesson or review to keep your streak.')}
                  </span>
                </div>
                <span
                  className={`text-[11px] font-black px-2.5 py-1 rounded-full shrink-0 ${
                    practicedDates.has(todayKey)
                      ? 'bg-[#0B8F62]/10 text-[#0B8F62] dark:text-[#34D399]'
                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {practicedDates.has(todayKey) ? `✓ ${t('completed_status') || 'Completed'}` : (t('pending_status') || 'Pending')}
                </span>
              </div>

              {/* Monthly Consistency Heat Grid (28 days) */}
              <div className="rounded-2xl border border-[#E8E6E0] dark:border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black uppercase tracking-wider text-[#25231F] dark:text-white">{t('monthly_consistency') || 'Monthly Consistency'}</span>
                  <span className="text-[11px] font-bold text-[#0B8F62]">
                    {activeDays28} of 28 active days ({Math.round((activeDays28 / 28) * 100)}%)
                  </span>
                </div>

                {/* 4x7 circular dot matrix */}
                <div className="grid grid-cols-7 gap-1.5 pt-1">
                  {past28Days.map((d) => (
                    <div
                      key={d.dateKey}
                      className="flex flex-col items-center justify-center p-1 rounded-lg"
                      title={`${d.dateKey}: ${d.isPracticed ? 'Practiced' : 'No practice'}`}
                    >
                      <div
                        className={`w-4 h-4 rounded-full transition-all ${
                          d.isPracticed
                            ? 'bg-[#0B8F62] shadow-xs'
                            : d.isToday
                            ? 'border-2 border-dashed border-[#D84B42] bg-rose-50 dark:bg-rose-950/40'
                            : 'bg-slate-200 dark:bg-slate-700/60'
                        }`}
                      />
                      <span className="text-[8px] font-bold text-slate-400 mt-0.5">{d.dayNum}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Weekly Calendar Row */}
              <div className="rounded-2xl border border-[#E8E6E0] dark:border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <h3 className="font-black uppercase tracking-wider text-[#25231F] dark:text-white">{t('this_week') || 'This Week'}</h3>
                  <span className="text-[11px] font-bold text-[#77736B] dark:text-slate-400">
                    {daysActiveThisWeek} of 7 active
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {currentWeek.map(({ date, dateKey }) => {
                    const isPracticed = practicedDates.has(dateKey)
                    const isToday = dateKey === todayKey
                    return (
                      <div key={dateKey} className="flex flex-col items-center">
                        <span className="text-[9px] font-bold text-[#77736B] dark:text-slate-400">
                          {date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}
                        </span>
                        <div
                          className={`mt-1 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-black transition-colors ${
                            isPracticed
                              ? 'bg-[#0B8F62] text-white shadow-xs'
                              : isToday
                              ? 'border-2 border-dashed border-[#D84B42] text-[#D84B42]'
                              : 'bg-[#E8E6E0] dark:bg-slate-700 text-[#77736B] dark:text-slate-400'
                          }`}
                        >
                          {date.getDate()}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Milestone Tracker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <h3 className="font-black uppercase tracking-wider text-[#25231F] dark:text-white">{t('milestone_targets') || 'Milestone Targets'}</h3>
                  <span className="text-[10px] font-bold text-[#0B8F62]">
                    {nextMilestone - persistedStreak} {nextMilestone - persistedStreak === 1 ? 'day' : 'days'} to next goal
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[3, 7, 30, 100].map((milestone) => (
                    <div
                      key={milestone}
                      className={`rounded-xl p-2 text-center border ${
                        persistedStreak >= milestone
                          ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-400 dark:border-emerald-500 text-emerald-900 dark:text-emerald-100 font-black shadow-xs'
                          : 'bg-[#F7F5EF] dark:bg-slate-800 border-[#E8E6E0] dark:border-slate-700 text-[#77736B] dark:text-slate-400'
                      }`}
                    >
                      <Flame
                        size={14}
                        className="mx-auto"
                        fill={persistedStreak >= milestone ? 'currentColor' : 'none'}
                      />
                      <p className="mt-1 text-[10px] font-black">{milestone} days</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={() => {
                  setShowStreakDetails(false)
                  handleStartLesson()
                }}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-black text-white cursor-pointer transition-all shadow-md ${
                  practicedDates.has(todayKey)
                    ? 'bg-[#0B8F62] hover:bg-[#097b54] shadow-[#0B8F62]/20'
                    : 'bg-[#D84B42] hover:bg-[#c0392b] shadow-[#D84B42]/20'
                }`}
              >
                <Flame size={15} fill="currentColor" />
                <span>
                  {practicedDates.has(todayKey)
                    ? 'Streak safe today! Practice more'
                    : 'Practice now to keep your streak'}
                </span>
              </button>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
