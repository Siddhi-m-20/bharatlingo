import test from 'node:test'
import assert from 'node:assert/strict'
import { alphabetDataByLanguage } from '../src/data/alphabets.js'
import { getStrokesForCharacter, getStrokeDataByLanguage } from '../src/data/strokeData.js'

const NEWLY_POPULATED_LANGS = ['gu', 'bn', 'pa', 'ta', 'te']
const ALL_LANGS = ['hi', 'mr', 'en', 'gu', 'bn', 'pa', 'ta', 'te']

test('all 8 languages have non-empty stroke dictionaries', () => {
  const byLang = getStrokeDataByLanguage()
  for (const langId of ALL_LANGS) {
    assert.ok(byLang[langId], `Missing stroke dictionary for ${langId}`)
    assert.ok(Object.keys(byLang[langId]).length >= 15, `${langId} must have at least 15 traced characters`)
  }
})

test('gu, bn, pa, ta, and te cover 100% of vowels and consonants from alphabetDataByLanguage', () => {
  for (const langId of NEWLY_POPULATED_LANGS) {
    const alphabet = alphabetDataByLanguage[langId]
    assert.ok(alphabet, `Missing alphabet data for ${langId}`)

    const chars = [...(alphabet.vowels || []), ...(alphabet.consonants || [])].map((entry) => entry.char)
    const missing = chars.filter((ch) => getStrokesForCharacter(ch, langId).length === 0)

    assert.deepEqual(
      missing,
      [],
      `${langId} is missing stroke paths for: ${missing.join(', ')}`
    )
  }
})

test('every stroke entry across all 5 Indic packs obeys the 300x300 LetterWritingCanvas schema', () => {
  const byLang = getStrokeDataByLanguage()
  for (const langId of NEWLY_POPULATED_LANGS) {
    for (const [char, strokes] of Object.entries(byLang[langId])) {
      assert.ok(Array.isArray(strokes) && strokes.length >= 1, `${langId}/${char} must have >=1 stroke`)
      for (const stroke of strokes) {
        assert.ok(typeof stroke.id === 'string' && stroke.id.length > 0, `${langId}/${char} stroke needs id`)
        assert.ok(typeof stroke.path === 'string' && stroke.path.trim().startsWith('M '), `${langId}/${char}/${stroke.id} invalid SVG path`)
        assert.ok(stroke.type === 'stroke' || stroke.type === 'dot', `${langId}/${char}/${stroke.id} invalid type`)
        assert.ok(typeof stroke.direction === 'string' && stroke.direction.length > 0)
        assert.ok(typeof stroke.arrow === 'string' && stroke.arrow.length > 0)
        assert.ok(stroke.start && stroke.start.x >= 0 && stroke.start.x <= 300 && stroke.start.y >= 0 && stroke.start.y <= 300)
        assert.ok(stroke.end && stroke.end.x >= 0 && stroke.end.x <= 300 && stroke.end.y >= 0 && stroke.end.y <= 300)
      }
    }
  }
})
