/**
 * Adaptive Multi-Level Lesson Engine — BharatLingo
 *
 * Duolingo-caliber adaptive lesson generator supporting:
 * 1. Script-First Path for Indic scripts (Vowels -> Consonants -> Matras -> Small Words)
 * 2. Full Beginner (A0-A1), Intermediate (A2-B1), and Advanced (B2-C1) curriculum (21 units)
 * 3. Endless Randomized Infinite Fluency Mode (beginner / intermediate / advanced)
 * 4. STRICT ZERO-REPETITION inside every lesson's initial pass
 *    (Every single question tests a unique target word/letter; mistakes re-queue in Lesson.jsx)
 * 5. Anti-recent-session memory so consecutive sessions always deliver fresh content
 */

import { getLessonsForLanguage } from '../data/lessons/index.js'
import { getLanguageById } from '../data/languages.js'
import { getPromptText, getLocalizedTopicName } from '../data/translations.js'
import {
  getLearnerProfile,
  getWeakAreas,
  getReviewCandidates,
  getWeakConcepts,
  isConceptMastered,
  TOPIC_CATEGORIES,
} from './learnerModel.js'
import { getConceptForTopic, getCurriculumObjectiveByTopic, getCurriculumPath } from '../data/curriculum.js'
import {
  SCRIPT_FOUNDATION_PACKS,
  generateScriptFoundationLesson,
  isScriptLanguage,
  isScriptTopic,
} from '../data/scriptLessons.js'
import {
  getExpandedVocabForLanguage,
  getReadingPassagesForLanguage,
} from '../data/expandedCurriculumContent.js'
import {
  createWordToMeaningMCQ,
  createMeaningToWordMCQ,
  createListeningExercise,
  createSpeakingExercise,
  createTranslationExercise,
  createMatchingExercise,
  createFillBlankExercise,
  createSentenceOrderExercise,
  createChallengeExercise,
  pickRandom,
  shuffle,
} from './exercisePool.js'

// ── Precompiled Topic Category Keywords ───────────────────────────────────────
const TOPIC_KEYWORDS = {
  greetings:       /hello|greeting|thank|please|goodbye|morning|night|namaste|namaskar|welcome|sorry|excuse/i,
  everyday:        /water|home|friend|book|yes|no|food|eat|drink|day|time|today|tomorrow/i,
  food:            /food|eat|drink|tea|chai|rice|bread|roti|meal|cook|hunger|sweet|fruit|vegetable/i,
  numbers:         /one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|count/i,
  family:          /mother|father|brother|sister|friend|family|son|daughter|uncle|aunt|grandparent|child/i,
  travel:          /train|bus|car|road|station|direction|left|right|where|go|come|travel|auto/i,
  market:          /buy|sell|money|rupee|cost|price|market|shop|cloth|vegetable/i,
  weather:         /rain|sun|wind|cold|hot|season|cloud|storm|snow|weather/i,
  emotions:        /happy|sad|angry|love|fear|surprise|joy|worry|calm|excited/i,
  culture:         /festival|tradition|dance|music|art|celebration|culture|religion/i,
  grammar:         /verb|sentence|grammar|is|are|am|was|were|will|want|have|need|eat|drink|go|come|speak|read|write|do|make|can|see|i\b|you\b|he\b|she\b|we\b|they\b|this\b|that\b/i,
  work_routine:    /office|meeting|schedule|routine|colleague|responsibility|deadline|commute|holiday|work/i,
  health:          /hospital|medicine|fever|headache|emergency|health|exercise|doctor|symptom|recovery|nutrition/i,
  hobbies_tech:    /music|painting|message|internet|library|sports|technology|podcast|algorithm|photography/i,
  opinions:        /perspective|agree|suggestion|argument|decision|challenge|solution|consensus|compromise|evidence|opinion/i,
  idioms_proverbs: /apple|rarely|brace|ocean|drops|eye|helping|ice|moon|bullet|weather|effort|greatness/i,
  formal_business: /request|cooperation|proposal|agreement|achievement|possibility|collaboration|milestone|stakeholder/i,
}

// ── Anti-Repeat Recent Session Memory ────────────────────────────────────────
function getRecentSessionWords(langId) {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(`bharatlingo_recent_words_${langId}`)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveRecentSessionWords(langId, words, cap = 45) {
  try {
    if (typeof localStorage === 'undefined') return
    const prev = getRecentSessionWords(langId)
    const fresh = words.filter(Boolean)
    const merged = [...fresh, ...prev.filter((w) => !fresh.includes(w))].slice(0, cap)
    localStorage.setItem(`bharatlingo_recent_words_${langId}`, JSON.stringify(merged))
  } catch {}
}

function prioritizeFreshWords(items, recentSet) {
  const unseen = shuffle(items.filter((v) => !recentSet.has(v.word)))
  const seen = shuffle(items.filter((v) => recentSet.has(v.word)))
  return [...unseen, ...seen]
}

// ── Merge Seed + Expanded Multi-Level Vocabulary ─────────────────────────────
function getMergedVocabPool(seedLessons, langId, tier = 'beginner') {
  const expanded = getExpandedVocabForLanguage(langId)
  const seed = seedLessons.flatMap((l) => l.vocabulary || [])
  // Beginner topics should prefer foundational seed vocabulary before Intermediate/Advanced expansions
  const orderedSource = tier === 'beginner' ? [...seed, ...expanded] : [...expanded, ...seed]
  const merged = []
  const seen = new Set()

  for (const item of orderedSource) {
    if (item?.word && item?.translation && !seen.has(item.word)) {
      seen.add(item.word)
      merged.push(item)
    }
  }
  return merged
}

function extractVocabForTopic(seedLessons, topicId, langId = 'hi', tier = 'beginner') {
  const expandedExact = getExpandedVocabForLanguage(langId, { topicId })
  const pattern = TOPIC_KEYWORDS[topicId] || TOPIC_KEYWORDS.everyday
  const exactMatched = []
  const seen = new Set()

  // 1. Seed lessons explicitly matching this topicId (e.g. 'ta-greetings', 'hi-food') come FIRST!
  for (const lesson of seedLessons) {
    if (!lesson.vocabulary) continue
    const lessonMatchesId =
      lesson.id === `${langId}-${topicId}` ||
      String(lesson.id || '').endsWith(`-${topicId}`) ||
      lesson.topicId === topicId
    if (lessonMatchesId) {
      for (const v of lesson.vocabulary) {
        if (v?.word && v?.translation && !seen.has(v.word)) {
          seen.add(v.word)
          exactMatched.push(v)
        }
      }
    }
  }

  // 2. Expanded topic-specific vocabulary
  for (const v of expandedExact) {
    if (v?.word && v?.translation && !seen.has(v.word)) {
      seen.add(v.word)
      exactMatched.push(v)
    }
  }

  // 3. Keyword-matched vocabulary across seed lessons
  for (const lesson of seedLessons) {
    if (!lesson.vocabulary) continue
    for (const v of lesson.vocabulary) {
      const text = `${v.word} ${v.translation} ${v.example || ''}`.toLowerCase()
      if (pattern.test(text) && !seen.has(v.word)) {
        seen.add(v.word)
        exactMatched.push(v)
      }
    }
  }

  // 4. Tier-matched supplemental vocabulary (kept separate so exact topic words stay in Intro + Easy slots!)
  const supplemental = []
  const allMerged = getMergedVocabPool(seedLessons, langId, tier)
  if (tier) {
    for (const v of allMerged) {
      const isMatchingTier = tier === 'beginner' ? (!v.tier || v.tier === 'beginner') : v.tier === tier
      if (isMatchingTier && !seen.has(v.word)) {
        seen.add(v.word)
        supplemental.push(v)
      }
    }
  }
  for (const v of allMerged) {
    if (!seen.has(v.word)) {
      seen.add(v.word)
      supplemental.push(v)
    }
  }

  return { exactMatched, supplemental }
}

// ── Intelligent Concept Prerequisite Selection ───────────────────────────────
function getFirstUnmasteredPrerequisite(topicId, profile, visited = new Set()) {
  if (visited.has(topicId)) return null
  visited.add(topicId)
  const concept = getConceptForTopic(topicId, profile.languageId)
  if (!concept) return null
  for (const prerequisiteConceptId of concept.prerequisiteConcepts) {
    if (!isConceptMastered(profile.languageId, prerequisiteConceptId, profile)) {
      const prerequisite = prerequisiteConceptId.replace(/^concept-/, '')
      return getFirstUnmasteredPrerequisite(prerequisite, profile, visited) || prerequisite
    }
  }
  return null
}

export function selectAdaptiveConceptPlan(profile, requestedTopicId = null) {
  // Infinite Fluency Drills bypass prerequisite locking so learners can practice endlessly at any tier
  if (requestedTopicId && String(requestedTopicId).startsWith('infinite')) {
    return { topicId: requestedTopicId, reason: 'infinite-fluency-drill', requestedTopicId }
  }

  const path = getCurriculumPath(profile.languageId)
  const pathTopicIds = new Set(path.map((objective) => objective.topicId))
  const desiredTopicId = requestedTopicId && pathTopicIds.has(requestedTopicId)
    ? requestedTopicId
    : null

  if (desiredTopicId) {
    const missingPrerequisite = getFirstUnmasteredPrerequisite(desiredTopicId, profile)
    if (missingPrerequisite) {
      return { topicId: missingPrerequisite, reason: 'required-prerequisite', requestedTopicId: desiredTopicId }
    }
    return { topicId: desiredTopicId, reason: 'requested-eligible', requestedTopicId: desiredTopicId }
  }

  const requiredNew = path.find((objective) => (
    !isConceptMastered(profile.languageId, objective.conceptId, profile)
    && objective.prerequisiteConcepts.every((conceptId) => isConceptMastered(profile.languageId, conceptId, profile))
  ))
  if (requiredNew) {
    const existingState = profile.concepts?.[requiredNew.conceptId]
    return {
      topicId: requiredNew.topicId,
      reason: existingState?.attempts > 0 ? 'weak-concept' : 'required-new-concept',
    }
  }

  const weakConcept = getWeakConcepts(profile.languageId, profile)[0]
  if (weakConcept) {
    const topicId = weakConcept.id.replace(/^concept-/, '')
    if (pathTopicIds.has(topicId)) return { topicId, reason: 'weak-concept' }
  }

  return { topicId: path[0]?.topicId || 'greetings', reason: 'mixed-retrieval' }
}

function selectAdaptiveTopic(profile, weakAreas, requestedTopicId = null) {
  if (requestedTopicId && String(requestedTopicId).startsWith('infinite')) {
    const tier = requestedTopicId.replace(/^infinite_?/, '') || 'intermediate'
    return {
      id: requestedTopicId,
      name: `Infinite Fluency (${tier.charAt(0).toUpperCase() + tier.slice(1)})`,
      icon: '♾️',
      tier,
      isInfinite: true,
    }
  }

  const conceptPlan = selectAdaptiveConceptPlan(profile, requestedTopicId)
  const conceptTopic = TOPIC_CATEGORIES.find((topic) => topic.id === conceptPlan.topicId)
  if (conceptTopic) return conceptTopic

  if (weakAreas.topics.length > 0) {
    const weakest = weakAreas.topics[0]
    const matched = TOPIC_CATEGORIES.find((t) => t.id === weakest.id)
    if (matched) return matched
  }

  return TOPIC_CATEGORIES[0]
}

function getExerciseLearningSkill(exercise) {
  if (exercise.type === 'speaking') return 'speaking'
  if (exercise.type === 'listening') return 'listening'
  if (exercise.type === 'reading') return 'reading'
  if (exercise.type === 'sentence-order' || exercise.type === 'fill-blank') return 'grammar'
  if (exercise.type === 'translation') return 'writing'
  return 'vocabulary'
}

function getExerciseModality(exercise) {
  if (exercise.type === 'speaking') return 'spoken-response'
  if (exercise.type === 'listening') return 'audio-response'
  if (exercise.type === 'reading') return 'script-reading'
  if (exercise.type === 'matching' || exercise.type === 'picture-choice') return 'visual-selection'
  if (exercise.type === 'translation' || exercise.type === 'sentence-order' || exercise.type === 'fill-blank') return 'written-production'
  return 'text-selection'
}

function getExpectedResponseTime(exercise) {
  if (exercise.type === 'speaking' || exercise.type === 'reading') return 18000
  if (exercise.type === 'sentence-order' || exercise.type === 'translation') return 14000
  if (exercise.type === 'matching') return 16000
  if (exercise.type === 'listening') return 12000
  return 9000
}

function decorateConceptExercise(exercise, { topicId, langId }) {
  const effectiveTopicId = String(topicId).startsWith('infinite') ? 'everyday' : topicId
  const concept = getConceptForTopic(effectiveTopicId, langId)
  const reviewConcept = exercise.reviewTopicId ? getConceptForTopic(exercise.reviewTopicId, langId) : null
  const assessedConcepts = Array.from(new Set([
    ...(Array.isArray(exercise.conceptsAssessed) ? exercise.conceptsAssessed : []),
    ...(exercise.isReview && reviewConcept
      ? [reviewConcept.id]
      : exercise.isMixedRetrieval
        ? []
        : [concept?.id].filter(Boolean)),
  ]))
  const answer = exercise.correctAnswer || exercise.targetWord || exercise.word
  const variants = Array.from(new Set([
    ...(Array.isArray(exercise.acceptableAnswerVariants) ? exercise.acceptableAnswerVariants : []),
    ...(answer ? [String(answer), String(answer).trim()] : []),
    ...(exercise.targetWord ? [exercise.targetWord] : []),
    ...(exercise.pronunciation ? [exercise.pronunciation] : []),
  ].filter(Boolean)))

  const targetItemKey = exercise.targetItemKey || (
    exercise.type === 'matching'
      ? `match:${(exercise.pairs || []).map((p) => p.word).join(',')}`
      : exercise.type === 'reading'
        ? `reading:${exercise.question || ''}`
        : `word:${exercise.targetWord || exercise.word || exercise.correctAnswer || exercise.id}`
  )

  return {
    ...exercise,
    targetItemKey,
    learningObjectiveId: concept?.learningObjectiveId || `objective-${effectiveTopicId}`,
    conceptsTaught: (exercise.isReview || exercise.isMixedRetrieval) ? [] : [concept?.id].filter(Boolean),
    conceptsAssessed: assessedConcepts,
    prerequisiteConcepts: concept?.prerequisiteConcepts || [],
    languageSkill: getExerciseLearningSkill(exercise),
    expectedResponseTime: getExpectedResponseTime(exercise),
    modality: getExerciseModality(exercise),
    acceptableAnswerVariants: variants,
    targetLanguageId: langId,
    scriptPractice: getExerciseModality(exercise) === 'script-reading',
  }
}

function resolveDifficultyTier(topic, requestedLevel, profile) {
  if (topic?.isInfinite) {
    if (topic.tier === 'advanced' || topic.tier === 'intermediate' || topic.tier === 'beginner') {
      return topic.tier
    }
  }
  const obj = getCurriculumObjectiveByTopic(topic?.id)
  if (obj?.difficultyTier && ['beginner', 'intermediate', 'advanced'].includes(obj.difficultyTier)) {
    return obj.difficultyTier
  }
  const norm = String(requestedLevel || '').toLowerCase()
  if (norm === 'advanced' || norm === 'mastery') return 'advanced'
  if (norm === 'intermediate') return 'intermediate'
  if (norm === 'beginner' || norm === 'elementary') return 'beginner'
  if ((profile?.currentDifficultyLevel || 1) >= 4) return 'advanced'
  if ((profile?.currentDifficultyLevel || 1) >= 3) return 'intermediate'
  return 'beginner'
}

function generatePedagogicalRationale({ topic, weakAreas, reviewCandidates, profile, resolvedTier }) {
  if (topic?.isInfinite) {
    return `Endless ${resolvedTier.charAt(0).toUpperCase() + resolvedTier.slice(1)} Fluency: 15 fresh, non-repeating randomized exercises.`
  }
  if (reviewCandidates.length >= 2) {
    return `Spaced Review: Reinforcing ${reviewCandidates.length} words due today from previous sessions.`
  }
  if (weakAreas.topics.length > 0 && weakAreas.topics[0].id === topic.id) {
    return `Targeted Practice: Strengthening "${topic.name}" where your recent accuracy was ${weakAreas.topics[0].accuracy}%.`
  }
  if (resolvedTier === 'advanced') {
    return `Advanced Fluency (${topic.name}): Idioms, complex syntax, formal register, and inference reading.`
  }
  if (resolvedTier === 'intermediate') {
    return `Intermediate Mastery (${topic.name}): Contextual sentences, listening, speaking, and grammar cloze.`
  }
  if (profile.totalAttempts === 0) {
    return `Starting your journey with foundational ${topic.name} & interactive audio.`
  }
  return `Personalized Practice: Building active fluency in ${topic.name} with zero in-lesson repetition.`
}

/**
 * CORE: Generate a single 15-question adaptive, randomized, ZERO-REPETITION lesson
 */
export function generateAdaptiveLesson({
  langId: propLangId,
  languageId: propLanguageId,
  preferredLang: propPreferredLang,
  preferredLanguage: propPreferredLanguage,
  topicId = null,
  level = 'beginner',
  goal = 'conversation',
}) {
  const langId = propLangId || propLanguageId || 'hi'
  const preferredLang = propPreferredLang || propPreferredLanguage || 'en'
  const targetLangMeta = getLanguageById(langId) || { name: 'Hindi', nativeName: 'हिन्दी' }
  const targetLangName = `${targetLangMeta.name} (${targetLangMeta.nativeName})`

  // 1. Fetch learner profile & weak areas
  const profile = getLearnerProfile(langId)
  const weakAreas = getWeakAreas(langId)
  const reviewCandidates = getReviewCandidates(langId, 3)

  // 2. Select topic intelligently
  const conceptPlan = selectAdaptiveConceptPlan(profile, topicId)
  const topic = selectAdaptiveTopic(profile, weakAreas, conceptPlan.topicId)

  // 2b. Script-First Foundation Path for Indic script languages
  if (isScriptTopic(topic.id) && isScriptLanguage(langId)) {
    const scriptLesson = generateScriptFoundationLesson({
      langId,
      preferredLang,
      topicId: topic.id,
    })
    const localizedTopicTitle = getLocalizedTopicName(topic.id, preferredLang) || scriptLesson.name || topic.name
    return {
      ...scriptLesson,
      name: localizedTopicTitle,
      title: localizedTopicTitle,
      topic: topic.id,
      topicIcon: topic.icon,
      difficultyTier: 'script',
      learningObjectiveId: getConceptForTopic(topic.id, langId)?.learningObjectiveId || `objective-${topic.id}`,
      conceptSelectionReason: conceptPlan.reason,
      level: 'script',
      difficultyLevel: profile.currentDifficultyLevel || 1,
      _isAdaptive: true,
    }
  }

  const resolvedTier = resolveDifficultyTier(topic, level, profile)

  // 3. Build randomized, anti-recent-session vocabulary pool (Seed + Expanded multi-level bank)
  const seedLessons = getLessonsForLanguage(langId, preferredLang) || []
  const allMergedVocab = getMergedVocabPool(seedLessons, langId, resolvedTier)
  const recentSet = new Set(getRecentSessionWords(langId))

  let prioritizedTopic = []
  let prioritizedRest = []
  if (topic.isInfinite) {
    const tierPool = allMergedVocab.filter(
      (v) => !resolvedTier || resolvedTier === 'beginner' || v.tier === resolvedTier || v.tier === 'intermediate'
    )
    prioritizedTopic = prioritizeFreshWords(tierPool, recentSet)
    prioritizedRest = prioritizeFreshWords(allMergedVocab, recentSet)
  } else {
    const { exactMatched, supplemental } = extractVocabForTopic(seedLessons, topic.id, langId, resolvedTier)
    // Shuffle exact topic words among themselves so the topic's TRUE vocabulary ALWAYS leads Intro + Easy slots!
    prioritizedTopic = prioritizeFreshWords(exactMatched, recentSet)
    prioritizedRest = prioritizeFreshWords(supplemental, recentSet)
  }

  const uniqueVocab = []
  const seenWords = new Set()
  for (const item of [...prioritizedTopic, ...prioritizedRest]) {
    if (item?.word && item?.translation && !seenWords.has(item.word)) {
      seenWords.add(item.word)
      uniqueVocab.push(item)
    }
  }
  if (uniqueVocab.length < 20) {
    throw new Error(`Not enough unique vocabulary to build a non-repeating lesson for ${langId}`)
  }

  const rationale = generatePedagogicalRationale({
    topic,
    weakAreas,
    reviewCandidates,
    profile,
    resolvedTier,
  })

  const withTier = (exercise, difficulty, tier) => ({ ...exercise, difficulty, tier })
  const questionSignature = (exercise) => [
    exercise.type,
    exercise.targetWord || exercise.word || '',
    exercise.sentence || exercise.question || exercise.passage || '',
  ].join('|')

  // ── 4. STRICT ZERO-REPETITION TARGET TRACKER ─────────────────────────────
  // Every word claimed by ANY exercise (including review, matching pairs, mixed
  // retrieval, sentence order, fill-blank, challenge) is recorded here so NO
  // word is ever tested twice inside the same lesson's initial pass!
  const usedWords = new Set()

  const claimWord = (predicate = () => true) => {
    const found = uniqueVocab.find((v) => !usedWords.has(v.word) && predicate(v))
    if (found) {
      usedWords.add(found.word)
      return found
    }
    const fallback = uniqueVocab.find((v) => !usedWords.has(v.word))
    if (fallback) {
      usedWords.add(fallback.word)
      return fallback
    }
    return uniqueVocab[0]
  }

  const claimWords = (count, predicate = () => true) => {
    const out = []
    for (let i = 0; i < count; i++) {
      out.push(claimWord(predicate))
    }
    return out
  }

  // 4a. Reserve due SM-2 / mistake review exercises FIRST (max 2) so their words never repeat elsewhere
  const reviewExercises = []
  const reviewAlternates = new Map()
  for (const candidate of reviewCandidates.slice(0, 3)) {
    if (usedWords.has(candidate.word)) continue
    const vocabMatch = allMergedVocab.find((v) => v.word === candidate.word) || {
      word: candidate.word,
      translation: candidate.translation,
    }
    const makeReviewExercise = (useListening) => ({
      ...(useListening
        ? createListeningExercise(vocabMatch, allMergedVocab, langId, preferredLang, targetLangName)
        : createWordToMeaningMCQ(vocabMatch, allMergedVocab, langId, preferredLang, targetLangName)),
      isReview: true,
      reviewReason: candidate.reason,
      reviewTopicId: candidate.category || null,
      difficulty: 2,
      tier: 'medium',
    })
    const useListening = Math.random() <= 0.5
    const reviewExercise = makeReviewExercise(useListening)
    reviewExercises.push(reviewExercise)
    reviewAlternates.set(reviewExercise.id, makeReviewExercise(!useListening))
  }

  const selectedReview = pickRandom(reviewExercises, Math.min(2, reviewExercises.length))
  selectedReview.forEach((ex) => {
    const w = ex.targetWord || ex.word
    if (w) usedWords.add(w)
  })

  // 4b. Pre-claim rich sentence candidates for Hard slots BEFORE Easy/Medium consume them
  const hasMultiWordExample = (v) => v.example && v.example.trim().split(/\s+/).length >= 3
  const hasClozeExample = (v) => hasMultiWordExample(v) && v.example.includes(v.word)

  const hardSentence1 = claimWord(hasMultiWordExample)
  const hardSentence2 = claimWord(hasMultiWordExample)
  const hardCloze = claimWord(hasClozeExample)
  const hardChallenge = claimWord(hasMultiWordExample)

  // 4c. Claim unique words for Easy (5) and Medium (remaining slots + 4 matching pairs)
  const easyWords = claimWords(5)
  const mediumSingleCount = 4 - selectedReview.length // 4 non-matching medium slots minus review slots
  const mediumWords = claimWords(Math.max(1, mediumSingleCount))
  const matchingWords = claimWords(4)

  // ── 5. Construct Tier-Calibrated 15-Question Sequence ────────────────────
  let easy = []
  let medium = []
  let hard = []

  if (resolvedTier === 'advanced') {
    // Advanced (B2–C1): Higher production, contextual cloze, complex sentence order, no easy crutches
    easy = [
      withTier(createMeaningToWordMCQ(easyWords[0], allMergedVocab, langId, preferredLang, targetLangName), 2, 'easy'),
      withTier(createListeningExercise(easyWords[1], allMergedVocab, langId, preferredLang, targetLangName), 2, 'easy'),
      withTier(createWordToMeaningMCQ(easyWords[2], allMergedVocab, langId, preferredLang, targetLangName), 2, 'easy'),
      withTier(createTranslationExercise(easyWords[3], allMergedVocab, langId, preferredLang, targetLangName), 2, 'easy'),
      withTier(createListeningExercise(easyWords[4], allMergedVocab, langId, preferredLang, targetLangName), 2, 'easy'),
    ]

    const medPool = [
      withTier(createSpeakingExercise(mediumWords[0], allMergedVocab, langId, preferredLang, targetLangName), 3, 'medium'),
      withTier(createMatchingExercise(matchingWords, langId, preferredLang, targetLangName), 3, 'medium'),
      ...(mediumWords[1] ? [withTier(createFillBlankExercise(mediumWords[1], allMergedVocab, langId, preferredLang, targetLangName), 3, 'medium')] : []),
      ...(mediumWords[2] ? [withTier(createTranslationExercise(mediumWords[2], allMergedVocab, langId, preferredLang, targetLangName), 3, 'medium')] : []),
      ...(mediumWords[3] ? [withTier(createSpeakingExercise(mediumWords[3], allMergedVocab, langId, preferredLang, targetLangName), 3, 'medium')] : []),
    ]
    medium = medPool.slice(0, 5 - selectedReview.length)
  } else if (resolvedTier === 'intermediate') {
    // Intermediate (A2–B1): Start with Audio-First Recognition (never a cold "What does X mean?" ambush)
    easy = [
      withTier({ ...createListeningExercise(easyWords[0], allMergedVocab, langId, preferredLang, targetLangName), isNewWord: true }, 1, 'easy'),
      withTier({ ...createMeaningToWordMCQ(easyWords[1], allMergedVocab, langId, preferredLang, targetLangName), isNewWord: true }, 1, 'easy'),
      withTier(createWordToMeaningMCQ(easyWords[2], allMergedVocab, langId, preferredLang, targetLangName), 1, 'easy'),
      withTier(createMeaningToWordMCQ(easyWords[3], allMergedVocab, langId, preferredLang, targetLangName), 1, 'easy'),
      withTier(createWordToMeaningMCQ(easyWords[4], allMergedVocab, langId, preferredLang, targetLangName), 1, 'easy'),
    ]

    const medPool = [
      withTier(createTranslationExercise(mediumWords[0], allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium'),
      withTier(createMatchingExercise(matchingWords, langId, preferredLang, targetLangName), 2, 'medium'),
      ...(mediumWords[1] ? [withTier(createSpeakingExercise(mediumWords[1], allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium')] : []),
      ...(mediumWords[2] ? [withTier(createFillBlankExercise(mediumWords[2], allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium')] : []),
      ...(mediumWords[3] ? [withTier(createListeningExercise(mediumWords[3], allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium')] : []),
    ]
    medium = medPool.slice(0, 5 - selectedReview.length)
  } else {
    // Beginner (A0–A1): Duolingo flow — start with Listening + Guided Recognition with pronunciation & hints
    easy = [
      withTier({ ...createListeningExercise(easyWords[0], allMergedVocab, langId, preferredLang, targetLangName), isNewWord: true }, 1, 'easy'),
      withTier({ ...createMeaningToWordMCQ(easyWords[1], allMergedVocab, langId, preferredLang, targetLangName), isNewWord: true }, 1, 'easy'),
      withTier({ ...createWordToMeaningMCQ(easyWords[2], allMergedVocab, langId, preferredLang, targetLangName), isNewWord: true }, 1, 'easy'),
      withTier(createMeaningToWordMCQ(easyWords[3], allMergedVocab, langId, preferredLang, targetLangName), 1, 'easy'),
      withTier(createWordToMeaningMCQ(easyWords[4], allMergedVocab, langId, preferredLang, targetLangName), 1, 'easy'),
    ]

    const medPool = [
      withTier(createTranslationExercise(mediumWords[0], allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium'),
      withTier(createMatchingExercise(matchingWords, langId, preferredLang, targetLangName), 2, 'medium'),
      ...(mediumWords[1] ? [withTier(createSpeakingExercise(mediumWords[1], allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium')] : []),
      ...(mediumWords[2] ? [withTier(createFillBlankExercise(mediumWords[2], allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium')] : []),
      ...(mediumWords[3] ? [withTier(createListeningExercise(mediumWords[3], allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium')] : []),
    ]
    medium = medPool.slice(0, 5 - selectedReview.length)
  }

  // Ensure speaking is always present in every lesson (modality quota)
  const hasSpeakingAlready = [...easy, ...medium, ...selectedReview].some((ex) => ex.type === 'speaking')
  if (!hasSpeakingAlready && medium.length > 0) {
    const speakTarget = claimWord()
    medium[medium.length - 1] = withTier(
      createSpeakingExercise(speakTarget, allMergedVocab, langId, preferredLang, targetLangName),
      2,
      'medium'
    )
  }

  // Choose a tier-matched randomized reading passage
  const passages = getReadingPassagesForLanguage(langId, resolvedTier)
  const reading = passages[Math.floor(Math.random() * passages.length)] || passages[0]

  // Advanced tier removes word-bank crutch on the Challenge exercise for true productive recall
  const challengeExercise = createChallengeExercise(hardChallenge, allMergedVocab, langId, preferredLang, targetLangName)
  if (resolvedTier === 'advanced' && challengeExercise.type === 'translation') {
    delete challengeExercise.wordBank
  }

  hard = [
    withTier(createSentenceOrderExercise(hardSentence1, langId, preferredLang, targetLangName), resolvedTier === 'advanced' ? 4 : 3, 'hard'),
    withTier(createSentenceOrderExercise(hardSentence2, langId, preferredLang, targetLangName), resolvedTier === 'advanced' ? 4 : 3, 'hard'),
    withTier(createFillBlankExercise(hardCloze, allMergedVocab, langId, preferredLang, targetLangName), resolvedTier === 'advanced' ? 4 : 3, 'hard'),
    withTier(challengeExercise, resolvedTier === 'advanced' ? 4 : 3, 'hard'),
    {
      id: `ex_read_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      targetItemKey: `reading:${reading.question}`,
      type: 'reading',
      prompt: getPromptText('reading', preferredLang, targetLangName),
      passage: reading.passage,
      passageTranslation: reading.translation,
      question: reading.question,
      options: shuffle(reading.options),
      correctAnswer: reading.correctAnswer,
      xp: resolvedTier === 'advanced' ? 30 : 25,
      category: 'reading',
      skill: 'reading',
      difficulty: resolvedTier === 'advanced' ? 4 : 3,
      tier: 'hard',
      isChallenge: true,
    },
  ]

  const occupiedSignatures = new Set([...easy, ...medium, ...hard].map(questionSignature))
  const integratedReviews = selectedReview.map((reviewExercise) => {
    const alternate = reviewAlternates.get(reviewExercise.id)
    const chosen = occupiedSignatures.has(questionSignature(reviewExercise)) ? alternate : reviewExercise
    if (chosen && !occupiedSignatures.has(questionSignature(chosen))) {
      occupiedSignatures.add(questionSignature(chosen))
      return chosen
    }
    const freshReviewWord = claimWord()
    return withTier(createWordToMeaningMCQ(freshReviewWord, allMergedVocab, langId, preferredLang, targetLangName), 2, 'medium')
  })

  let finalExercises = [...easy, ...medium, ...integratedReviews, ...hard]

  // Periodic mixed retrieval: revisit a previously mastered concept WITHOUT repeating any word in this lesson
  if (integratedReviews.length === 0 && profile.totalAttempts >= 6 && !topic.isInfinite) {
    const masteredList = Object.values(profile.concepts || {}).filter((concept) => (
      concept.isMastered && concept.id !== getConceptForTopic(topic.id, langId)?.id
    ))
    const masteredConcept =
      masteredList.find((concept) => !isScriptTopic(concept.id.replace(/^concept-/, '')))
      || masteredList.find((concept) => concept.id === 'concept-script_words')
      || null
    const mixedTopicId = masteredConcept?.id?.replace(/^concept-/, '')
    const mixedCandidates = mixedTopicId === 'script_words'
      ? (SCRIPT_FOUNDATION_PACKS[langId]?.smallWords || [])
      : (mixedTopicId
          ? (() => {
              const { exactMatched, supplemental } = extractVocabForTopic(seedLessons, mixedTopicId, langId, resolvedTier)
              return [...exactMatched, ...supplemental]
            })()
          : [])
    const mixedVocab = mixedCandidates.find((v) => v?.word && !usedWords.has(v.word)) || null

    if (mixedVocab) {
      usedWords.add(mixedVocab.word)
      const mixedExercise = withTier({
        ...createWordToMeaningMCQ(mixedVocab, allMergedVocab, langId, preferredLang, targetLangName),
        isMixedRetrieval: true,
        mixedRetrievalTopicId: mixedTopicId,
        conceptsAssessed: [masteredConcept.id],
      }, 2, 'medium')
      // Replace slot 9 only if it isn't the sole speaking exercise
      const replaceIdx = finalExercises[9]?.type === 'speaking' ? 8 : 9
      const occupied = new Set(finalExercises.filter((_, index) => index !== replaceIdx).map(questionSignature))
      if (!occupied.has(questionSignature(mixedExercise))) {
        finalExercises[replaceIdx] = mixedExercise
      }
    }
  }

  finalExercises = finalExercises.map((exercise) => decorateConceptExercise(exercise, { topicId: topic.id, langId }))

  // Persist used words to anti-repeat session memory so the next lesson feels fresh
  saveRecentSessionWords(langId, [...usedWords])

  const sessionId = `${langId}-adaptive-${topic.id}-${Date.now()}`
  const localizedTopicTitle = topic.isInfinite
    ? topic.name
    : (getLocalizedTopicName(topic.id, preferredLang) || topic.name)

  const difficultyLabel = resolvedTier === 'advanced'
    ? 'Advanced (B2–C1)'
    : resolvedTier === 'intermediate'
      ? 'Intermediate (A2–B1)'
      : 'Beginner (A0–A1)'

  return {
    id: sessionId,
    name: localizedTopicTitle,
    title: localizedTopicTitle,
    nameNative: targetLangMeta.nativeName,
    topicId: topic.id,
    topic: topic.id,
    topicIcon: topic.icon,
    difficultyTier: resolvedTier,
    difficultyLabel,
    isInfinite: Boolean(topic.isInfinite),
    learningObjectiveId: getConceptForTopic(topic.id, langId)?.learningObjectiveId || `objective-${topic.id}`,
    conceptSelectionReason: conceptPlan.reason,
    description: rationale,
    rationale,
    langId,
    level: resolvedTier,
    difficultyLevel: resolvedTier === 'advanced' ? 4 : resolvedTier === 'intermediate' ? 3 : (profile.currentDifficultyLevel || 1),
    vocabulary: uniqueVocab.slice(0, 10),
    exercises: finalExercises,
    generatedAt: new Date().toISOString(),
    _isAdaptive: true,
  }
}

export function generateLesson({ langId, preferredLang = 'en', topicId, level = 'beginner', goal = 'conversation' }) {
  return generateAdaptiveLesson({ langId, preferredLang, topicId, level, goal })
}

export function generateNextLesson({ langId, preferredLang = 'en', level = 'beginner', goal = 'conversation' }) {
  return generateAdaptiveLesson({ langId, preferredLang, level, goal })
}

export function generateLessonSequence({ langId, preferredLang = 'en', count = 5, level = 'beginner', goal = 'conversation' }) {
  const list = []
  for (let i = 0; i < count; i++) {
    const topic = TOPIC_CATEGORIES[i % TOPIC_CATEGORIES.length]
    list.push(generateAdaptiveLesson({ langId, preferredLang, topicId: topic.id, level, goal }))
  }
  return list
}

export { TOPIC_CATEGORIES as TOPIC_THEMES }
