import test from 'node:test'
import assert from 'node:assert/strict'
import {
  hasIndicScript,
  transliterateIndicToRoman,
  getPronunciationForText,
  buildVocabPronunciationMap,
} from '../src/utils/indicTransliterator.js'

test('transliterateIndicToRoman produces readable English pronunciation across all 7 Indic scripts', () => {
  const cases = [
    ['வணக்கம்', 'ta', 'vanakkam'],
    ['பால்', 'ta', 'paal'],
    ['నమస్కారం', 'te', 'namaskaaram'],
    ['అమ్మ', 'te', 'amma'],
    ['नमस्कार', 'hi', 'namaskaar'],
    ['धन्यवाद', 'mr', 'dhanyavaad'],
    ['ধন্যবাদ', 'bn', 'dhonjobaad'],
    ['ਸਤ ਸ੍ਰੀ ਅਕਾਲ', 'pa', 'sat sree akaal'],
    ['નમસ્તે', 'gu', 'namaste'],
  ]

  for (const [native, lang, expected] of cases) {
    assert.equal(hasIndicScript(native), true)
    assert.equal(transliterateIndicToRoman(native, lang), expected)
  }
})

test('pure English/Latin text returns empty pronunciation (no redundant subtitles)', () => {
  assert.equal(hasIndicScript('Hello friend'), false)
  assert.equal(getPronunciationForText('Hello friend', 'en'), '')
})

test('getPronunciationForText prioritizes curated lesson pronunciation before automatic transliteration', () => {
  const map = buildVocabPronunciationMap({
    vocabulary: [{ word: 'வணக்கம்', pronunciation: 'vanakkam (hello)' }],
  })
  assert.equal(getPronunciationForText('வணக்கம்', 'ta', map), 'vanakkam (hello)')
  assert.equal(getPronunciationForText('நன்றி', 'ta', map), 'nanri')
})
