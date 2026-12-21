import { hindiLessons } from './hindi.js'
import { marathiLessons } from './marathi.js'
import { tamilLessons } from './tamil.js'
import { teluguLessons } from './telugu.js'
import { bengaliLessons } from './bengali.js'
import { punjabiLessons } from './punjabi.js'
import { gujaratiLessons } from './gujarati.js'
import { englishLessons } from './english.js'
import { createComprehensiveFoundationLessons } from './comprehensiveFoundation.js'
import {
  getPromptText,
  getTranslation,
  dictionary,
  targetNameMap,
  digitToLanguageWord,
  sanitizeLanguageOptions,
} from '../translations.js'
import { getLanguageById } from '../languages.js'
import { getConceptForTopic } from '../curriculum.js'

export const rawLessonsByLanguage = {
  hi: [...hindiLessons, ...createComprehensiveFoundationLessons('hi', 'Hindi')],
  mr: [...marathiLessons, ...createComprehensiveFoundationLessons('mr', 'Marathi')],
  ta: [...tamilLessons, ...createComprehensiveFoundationLessons('ta', 'Tamil')],
  te: [...teluguLessons, ...createComprehensiveFoundationLessons('te', 'Telugu')],
  bn: [...bengaliLessons, ...createComprehensiveFoundationLessons('bn', 'Bengali')],
  pa: [...punjabiLessons, ...createComprehensiveFoundationLessons('pa', 'Punjabi')],
  gu: [...gujaratiLessons, ...createComprehensiveFoundationLessons('gu', 'Gujarati')],
  en: [...englishLessons, ...createComprehensiveFoundationLessons('en', 'English')],
}

function inferLessonTopicId(lesson) {
  const id = String(lesson?.id || '').toLowerCase()
  if (id.includes('greeting')) return 'greetings'
  if (id.includes('number')) return 'numbers'
  if (id.includes('shopping') || id.includes('market')) return 'market'
  if (id.includes('festival') || id.includes('mastery')) return 'culture'
  if (id.includes('food')) return 'food'
  if (id.includes('family')) return 'family'
  if (id.includes('travel')) return 'travel'
  return 'everyday'
}

function enrichExerciseWithConceptMetadata(exercise, lesson, languageId, index) {
  const topicId = inferLessonTopicId(lesson)
  const concept = getConceptForTopic(topicId)
  const type = exercise.type || 'multiple-choice'
  const languageSkill = type === 'speaking' ? 'speaking'
    : type === 'listening' ? 'listening'
      : type === 'reading' ? 'reading'
        : ['sentence-order', 'fill-blank'].includes(type) ? 'grammar'
          : type === 'translation' ? 'writing'
            : 'vocabulary'
  const modality = type === 'speaking' ? 'spoken-response'
    : type === 'listening' ? 'audio-response'
      : type === 'reading' ? 'script-reading'
        : ['translation', 'sentence-order', 'fill-blank'].includes(type) ? 'written-production'
          : type === 'matching' ? 'visual-selection'
            : 'text-selection'
  const answer = exercise.correctAnswer || exercise.targetWord || exercise.word

  return {
    ...exercise,
    learningObjectiveId: exercise.learningObjectiveId || concept?.learningObjectiveId || `objective-${topicId}`,
    conceptsTaught: exercise.conceptsTaught || [concept?.id].filter(Boolean),
    conceptsAssessed: exercise.conceptsAssessed || [concept?.id].filter(Boolean),
    prerequisiteConcepts: exercise.prerequisiteConcepts || concept?.prerequisiteConcepts || [],
    languageSkill: exercise.languageSkill || languageSkill,
    difficulty: exercise.difficulty || Math.min(3, Math.floor(index / 2) + 1),
    expectedResponseTime: exercise.expectedResponseTime || (type === 'speaking' || type === 'reading' ? 18000 : 11000),
    modality: exercise.modality || modality,
    acceptableAnswerVariants: exercise.acceptableAnswerVariants || Array.from(new Set([
      ...(answer ? [String(answer), String(answer).trim()] : []),
      ...(exercise.targetWord ? [exercise.targetWord] : []),
      ...(exercise.pronunciation ? [exercise.pronunciation] : []),
    ].filter(Boolean))),
    targetLanguageId: exercise.targetLanguageId || languageId,
    scriptPractice: exercise.scriptPractice ?? modality === 'script-reading',
  }
}

// Build cross-lingual index from rawLessonsByLanguage
const crossLingualVocabMap = {}

function buildCrossLingualVocabIndex() {
  if (Object.keys(crossLingualVocabMap).length > 0) return
  for (const [langId, lessons] of Object.entries(rawLessonsByLanguage)) {
    for (const l of lessons) {
      if (!l.vocabulary) continue
      for (const v of l.vocabulary) {
        if (!v.word || !v.translation) continue
        const rawEn = String(v.translation).trim().toLowerCase()
        const parts = rawEn.split('/').map((s) => s.trim().toLowerCase())
        const keys = [rawEn, ...parts]
        for (const k of keys) {
          if (!k) continue
          if (!crossLingualVocabMap[k]) crossLingualVocabMap[k] = {}
          if (!crossLingualVocabMap[k][langId]) {
            crossLingualVocabMap[k][langId] = v.word
          }
        }
      }
    }
  }
}

// Escape regex special characters for whole-word boundary matching
function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Find translation of an English meaning into preferred language
export function translateMeaning(meaning, preferredLang) {
  if (!meaning || preferredLang === 'en') return meaning
  buildCrossLingualVocabIndex()

  const raw = String(meaning).trim()
  const lower = raw.toLowerCase()
  const parts = lower.split('/').map((p) => p.trim()).filter(Boolean)
  const cleanMeaning = parts[0] || lower

  // 1. Exact dictionary match (full string or exact slash-separated synonym — never substring!)
  const exactDictEntry = dictionary.find((d) => {
    const enVal = d.translations['en']?.toLowerCase()
    if (!enVal) return false
    const dictParts = enVal.split('/').map((p) => p.trim()).filter(Boolean)
    return (
      enVal === lower ||
      enVal === cleanMeaning ||
      dictParts.includes(lower) ||
      dictParts.includes(cleanMeaning) ||
      parts.some((p) => dictParts.includes(p))
    )
  })
  if (exactDictEntry && exactDictEntry.translations[preferredLang]) {
    return exactDictEntry.translations[preferredLang]
  }

  // 2. Exact cross-lingual curriculum lookup
  if (crossLingualVocabMap[lower]?.[preferredLang]) {
    return crossLingualVocabMap[lower][preferredLang]
  }
  if (crossLingualVocabMap[cleanMeaning]?.[preferredLang]) {
    return crossLingualVocabMap[cleanMeaning][preferredLang]
  }
  for (const p of parts) {
    if (crossLingualVocabMap[p]?.[preferredLang]) {
      return crossLingualVocabMap[p][preferredLang]
    }
  }

  // 3. Whole-word boundary match ONLY (prevents 'tree' matching 'street' or 'no' matching 'afternoon')
  if (cleanMeaning.length >= 4) {
    const meaningWordRe = new RegExp(`\\b${escapeRegExp(cleanMeaning)}\\b`, 'i')
    for (const [key, langMap] of Object.entries(crossLingualVocabMap)) {
      if (key.length < 4 || !langMap[preferredLang]) continue
      if (meaningWordRe.test(key)) {
        const keyParts = key.split('/').map((p) => p.trim())
        if (keyParts.includes(cleanMeaning)) {
          return langMap[preferredLang]
        }
      }
    }
  }

  return meaning
}

// Transform lesson data based on user's preferred language
export function localizeLesson(lesson, targetLangId, preferredLangId = 'en') {
  if (!lesson) return null
  const targetLang = getLanguageById(targetLangId) || { name: targetLangId }
  const targetLangName = targetLang.nativeName || targetLang.name

  // Localize vocabulary
  const localizedVocabulary = (lesson.vocabulary || []).map((v) => {
    const localizedTranslation = translateMeaning(v.translation, preferredLangId)
    return {
      ...v,
      translation: localizedTranslation,
      originalEnglish: v.translation,
    }
  })

  // Localize exercises
  const localizedExercises = (lesson.exercises || []).map((ex, idx) => {
    // Script-first exercises are already authentically localized for all 8 languages
    // and carry specialized phonetic/character options that must not be rewritten.
    if (ex.isScriptExercise) {
      return { ...ex }
    }

    // Advanced typed-translation exercises intentionally omit wordBank; keep them productive
    if (ex.type === 'translation' && ex.isChallenge && !ex.wordBank) {
      return { ...ex }
    }

    const localized = { ...ex }

    // Add speaking exercise dynamically if not present
    if (idx === 1 && !lesson.exercises.some((e) => e.type === 'speaking')) {
      const vocabWord = localizedVocabulary[0] || { word: 'नमस्ते', pronunciation: 'namaste' }
      localized.speakingBonus = enrichExerciseWithConceptMetadata({
        type: 'speaking',
        prompt: getPromptText('speaking', preferredLangId, targetLangName, vocabWord.word),
        targetWord: vocabWord.word,
        pronunciation: vocabWord.pronunciation,
        correctAnswer: vocabWord.word,
        xp: 15,
      }, lesson, targetLangId, idx)
    }

    if (ex.type === 'multiple-choice' || ex.type === 'picture_choice' || ex.type === 'picture-choice' || ex.type === 'visual_match') {
      localized.type = 'multiple-choice'
      const isTargetOptions = (ex.word && ex.correctAnswer === ex.word) || (ex.targetWord && ex.correctAnswer === ex.targetWord)

      if (isTargetOptions) {
        // Options are in target language (e.g. Gujarati: બહેન, માતા, ભાઈ)
        // Prompt asks learner to translate meaning word into target language:
        const rawSource = ex.translation || (ex.prompt && ex.prompt.match(/["'](.*?)["']/)?.[1]) || ''
        const translatedSource = preferredLangId !== 'en' ? translateMeaning(rawSource, preferredLangId) : rawSource
        localized.prompt = getPromptText('translate_to_target', preferredLangId, targetLangName, translatedSource)

        if (ex.options && ex.options.length > 0) {
          localized.options = sanitizeLanguageOptions(ex.options, ex.correctAnswer, targetLangId)
          localized.correctAnswer = ex.correctAnswer
        }
      } else {
        // Options are in learner's preferred language (e.g. Marathi: बहीण, आई, भाऊ)
        // Prompt asks learner what target word means:
        const targetWord = ex.targetWord || ex.word || ''
        if (targetWord) {
          localized.prompt = getPromptText('meaning', preferredLangId, targetLangName, targetWord)
        }

        // Translate options to preferred language and sanitize
        if (ex.options && ex.options.length > 0) {
          const translatedOpts = ex.options.map((opt) => {
            const optStr = typeof opt === 'string' ? opt : opt.text || opt.word || opt.label || ''
            return preferredLangId !== 'en' ? translateMeaning(optStr, preferredLangId) : optStr
          })
          const translatedCorrect = preferredLangId !== 'en'
            ? translateMeaning(ex.correctAnswer, preferredLangId)
            : ex.correctAnswer

          localized.options = sanitizeLanguageOptions(translatedOpts, translatedCorrect, preferredLangId)
          localized.correctAnswer = digitToLanguageWord(translatedCorrect, preferredLangId)
        }
      }
    } else if (ex.type === 'translation') {
      const match = ex.prompt.match(/["'](.*?)["']/)
      const wordToTranslate = match ? match[1] : ''
      const translatedSource = translateMeaning(wordToTranslate, preferredLangId)
      localized.prompt = getPromptText('translate_to_target', preferredLangId, targetLangName, translatedSource)

      // Provide word-bank tiles for better interactivity
      const targetWords = [
        ex.correctAnswer,
        ...(lesson.vocabulary || []).slice(0, 3).map((v) => v.word).filter((w) => w !== ex.correctAnswer),
      ].sort(() => Math.random() - 0.5)

      localized.wordBank = targetWords
    } else if (ex.type === 'listening') {
      localized.prompt = getPromptText('listening', preferredLangId, targetLangName)
      localized.audioText = ex.audioText || ex.audioTarget || ex.correctAnswer
      localized.audioTarget = localized.audioText
    } else if (ex.type === 'speaking') {
      localized.prompt = getPromptText('speaking', preferredLangId, targetLangName, ex.targetWord || ex.correctAnswer)
    } else if (ex.type === 'matching') {
      localized.prompt = getPromptText('matching', preferredLangId, targetLangName)
      if (ex.pairs && preferredLangId !== 'en') {
        localized.pairs = ex.pairs.map((p) => ({
          ...p,
          meaning: translateMeaning(p.meaning, preferredLangId),
        }))
      }
    } else if (ex.type === 'sentence-order') {
      localized.prompt = getPromptText('sentence_order', preferredLangId, targetLangName, ex.sentence || ex.correctAnswer)
    } else if (ex.type === 'fill-blank') {
      const instruction = getPromptText('fill_blank', preferredLangId, targetLangName)
      localized.instruction = instruction
      let blanked = ex.blankedSentence || ex.sentence || ''
      if (!blanked && ex.prompt && ex.prompt.includes('___')) {
        blanked = ex.prompt
          .replace(/^Complete(?: the[^:]*|):?\s*/i, '')
          .replace(/^(?:Sequence|Complete):?\s*/i, '')
      }
      if (!blanked) {
        blanked = ex.sentenceContext || ex.example || ''
      }
      if (blanked && ex.correctAnswer) {
        const answer = String(ex.correctAnswer)
        if (!blanked.includes('___') && blanked.includes(answer)) {
          blanked = blanked.replace(answer, '___')
        }
      }
      if (!blanked) {
        blanked = ex.prompt?.includes('___') ? ex.prompt : '... ___ ...'
      }
      if (blanked) {
        localized.blankedSentence = blanked
        localized.sentence = blanked
      }
      localized.prompt = instruction
    } else if (ex.type === 'reading') {
      localized.prompt = getPromptText('reading', preferredLangId, targetLangName)
    }

    return enrichExerciseWithConceptMetadata(localized, lesson, targetLangId, idx)
  })

  // Ensure at least one speaking exercise is available in every lesson for rich AI audio interaction
  const hasSpeaking = localizedExercises.some((e) => e.type === 'speaking')
  if (!hasSpeaking && localizedVocabulary.length > 0) {
    const firstVocab = localizedVocabulary[0]
    localizedExercises.push(enrichExerciseWithConceptMetadata({
      type: 'speaking',
      prompt: getPromptText('speaking', preferredLangId, targetLangName, firstVocab.word),
      targetWord: firstVocab.word,
      pronunciation: firstVocab.pronunciation,
      correctAnswer: firstVocab.word,
      xp: 15,
    }, lesson, targetLangId, localizedExercises.length))
  }

  return {
    ...lesson,
    vocabulary: localizedVocabulary,
    exercises: localizedExercises,
  }
}

export const getLessonsForLanguage = (languageId, preferredLangId = 'en') => {
  const raw = rawLessonsByLanguage[languageId] || []
  return raw.map((lesson) => localizeLesson(lesson, languageId, preferredLangId))
}

export const getLessonById = (languageId, lessonId, preferredLangId = 'en') => {
  const lessons = getLessonsForLanguage(languageId, preferredLangId)
  return lessons.find((lesson) => lesson.id === lessonId)
}
