import test from 'node:test'
import assert from 'node:assert/strict'
import { getLocalizedExplanation, hasLocalizedExplanation } from '../src/services/explanationService.js'

const LANGS = ['en','hi','mr','ta','te','bn','pa','gu']

test('explanation returns native text for all 8 languages', () => {
  for (const lang of LANGS) {
    const r = getLocalizedExplanation('wrong-greeting', lang)
    assert.equal(r.fallback, false, lang)
    assert.ok(r.text)
  }
})

test('missing language falls back to English with fallback flag', () => {
  const r = getLocalizedExplanation('wrong-greeting', 'fr')
  assert.equal(r.fallback, true)
  assert.ok(r.text)
})

test('unknown key returns null', () => {
  const r = getLocalizedExplanation('nope', 'en')
  assert.equal(r.text, null)
})
