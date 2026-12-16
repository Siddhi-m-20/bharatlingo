import test from 'node:test'
import assert from 'node:assert/strict'

const memory = {}
globalThis.localStorage = {
  getItem: (key) => memory[key] || null,
  setItem: (key, value) => { memory[key] = String(value) },
  removeItem: (key) => { delete memory[key] },
}

const {
  SCRIPT_FOUNDATION_PACKS,
  SCRIPT_TOPIC_IDS,
  generateScriptFoundationLesson,
  isScriptLanguage,
  sharesScriptFamily,
} = await import('../src/data/scriptLessons.js')
const { getScriptFoundationStatus } = await import('../src/data/curriculum.js')
const { generateAdaptiveLesson, selectAdaptiveConceptPlan } = await import('../src/services/lessonEngine.js')
const { getLearnerProfile, skipScriptFoundation } = await import('../src/services/learnerModel.js')
const { localizeLesson } = await import('../src/data/lessons/index.js')

const SCRIPT_LANGUAGES = ['hi', 'mr', 'ta', 'te', 'bn', 'pa', 'gu']
const ALL_INTERFACE_LANGS = ['en', 'hi', 'mr', 'ta', 'te', 'bn', 'pa', 'gu']

function reset() {
  for (const key of Object.keys(memory)) delete memory[key]
}

test('script language classification distinguishes 7 Indic scripts from English', () => {
  for (const lang of SCRIPT_LANGUAGES) {
    assert.equal(isScriptLanguage(lang), true, `${lang} must be treated as a script language`)
    assert.ok(SCRIPT_FOUNDATION_PACKS[lang], `${lang} must have a curated script foundation pack`)
    assert.ok(SCRIPT_FOUNDATION_PACKS[lang].vowels.length >= 11)
    assert.ok(SCRIPT_FOUNDATION_PACKS[lang].consonants.length >= 18)
    assert.ok(SCRIPT_FOUNDATION_PACKS[lang].matras.length >= 24)
    assert.ok(SCRIPT_FOUNDATION_PACKS[lang].smallWords.length >= 18)
  }
  assert.equal(isScriptLanguage('en'), false)
  assert.equal(sharesScriptFamily('hi', 'mr'), true)
  assert.equal(sharesScriptFamily('en', 'ta'), false)
})

test('all 7 Indic scripts generate valid, ZERO-REPETITION 15-question lessons across all 4 script stages', () => {
  for (const langId of SCRIPT_LANGUAGES) {
    for (const topicId of SCRIPT_TOPIC_IDS) {
      reset()
      const lesson = generateScriptFoundationLesson({ langId, preferredLang: 'en', topicId })
      assert.equal(lesson.topicId, topicId)
      assert.equal(lesson.isScriptLesson, true)
      assert.equal(lesson.exercises.length, 15, `${langId}/${topicId} must have 15 exercises`)

      // Strict ZERO repetition check: every single targetItemKey and every word/char tested must be unique!
      const seenTargets = new Set()
      for (const ex of lesson.exercises) {
        assert.equal(ex.isScriptExercise, true)
        assert.ok(ex.prompt && ex.prompt.length > 0)
        assert.ok(ex.correctAnswer || ex.pairs)
        assert.ok(ex.targetItemKey, `${langId}/${topicId}/${ex.id} must have targetItemKey`)
        assert.equal(seenTargets.has(ex.targetItemKey), false, `Duplicate target ${ex.targetItemKey} in ${langId}/${topicId}`)
        seenTargets.add(ex.targetItemKey)

        if (ex.options) {
          assert.ok(ex.options.includes(ex.correctAnswer), `${langId}/${topicId}/${ex.id} options must include correctAnswer`)
        }
      }

      if (topicId === 'script_words') {
        assert.ok(lesson.exercises.some((ex) => ex.scriptCard?.mode === 'word-breakdown' && ex.scriptCard.parts.length >= 2))
        assert.ok(lesson.exercises.some((ex) => ex.type === 'fill-blank' && ex.blankedSentence.includes('___')))
        assert.ok(lesson.exercises.some((ex) => ex.type === 'reading' && ex.passage && ex.question))
      }
    }
  }
})

test('localizeLesson preserves specialized script prompts and phonetic options across all 8 interface languages', () => {
  for (const preferredLang of ALL_INTERFACE_LANGS) {
    const raw = generateScriptFoundationLesson({ langId: 'ta', preferredLang, topicId: 'script_vowels' })
    const localized = localizeLesson(raw, 'ta', preferredLang)
    assert.equal(localized.exercises[0].prompt, raw.exercises[0].prompt)
    assert.deepEqual(localized.exercises[0].options, raw.exercises[0].options)
    assert.equal(localized.exercises[0].scriptCard.char, raw.exercises[0].scriptCard.char)
  }
})

test('new learner on Tamil progresses script_vowels -> script_consonants -> script_matras -> script_words -> greetings', () => {
  reset()
  const step1 = generateAdaptiveLesson({ langId: 'ta', preferredLang: 'en' })
  assert.equal(step1.topicId, 'script_vowels')
  assert.equal(step1.isScriptLesson, true)

  const m = (id) => ({ id, attempts: 3, correct: 3, accuracy: 100, masteryScore: 100, isMastered: true })

  memory.bharatlingo_learner_stats_v2 = JSON.stringify({ ta: { concepts: { 'concept-script_vowels': m('concept-script_vowels') } } })
  assert.equal(selectAdaptiveConceptPlan(getLearnerProfile('ta')).topicId, 'script_consonants')

  memory.bharatlingo_learner_stats_v2 = JSON.stringify({ ta: { concepts: { 'concept-script_vowels': m('concept-script_vowels'), 'concept-script_consonants': m('concept-script_consonants') } } })
  assert.equal(selectAdaptiveConceptPlan(getLearnerProfile('ta')).topicId, 'script_matras')

  memory.bharatlingo_learner_stats_v2 = JSON.stringify({ ta: { concepts: { 'concept-script_vowels': m('concept-script_vowels'), 'concept-script_consonants': m('concept-script_consonants'), 'concept-script_matras': m('concept-script_matras') } } })
  assert.equal(selectAdaptiveConceptPlan(getLearnerProfile('ta')).topicId, 'script_words')

  memory.bharatlingo_learner_stats_v2 = JSON.stringify({ ta: { concepts: { 'concept-script_vowels': m('concept-script_vowels'), 'concept-script_consonants': m('concept-script_consonants'), 'concept-script_matras': m('concept-script_matras'), 'concept-script_words': m('concept-script_words') } } })
  assert.equal(selectAdaptiveConceptPlan(getLearnerProfile('ta')).topicId, 'greetings')
})

test('skipScriptFoundation durably marks all 4 script concepts mastered and unlocks greetings immediately', () => {
  reset()
  assert.equal(selectAdaptiveConceptPlan(getLearnerProfile('te')).topicId, 'script_vowels')

  const updated = skipScriptFoundation('te')
  assert.ok(updated?.te)

  const refreshedProfile = getLearnerProfile('te')
  assert.equal(selectAdaptiveConceptPlan(refreshedProfile).topicId, 'greetings')

  const status = getScriptFoundationStatus('te', [], refreshedProfile)
  assert.equal(status.requiresScript, true)
  assert.equal(status.isComplete, true)
  assert.equal(status.completedSteps, 4)
  assert.equal(status.totalSteps, 4)
})
