import test from 'node:test'
import assert from 'node:assert/strict'
import { validateAnswer } from '../src/services/answerValidation.js'

test('exact match passes', () => { assert.equal(validateAnswer('Namaste', ['namaste','namaskar']).correct, true) })
test('punctuation and case normalized', () => { assert.equal(validateAnswer('  Namaste! ', ['namaste']).correct, true) })
test('transliteration spacing tolerated', () => { assert.equal(validateAnswer('nam aste', ['namaste']).correct, true) })
test('genuinely incorrect rejected', () => { assert.equal(validateAnswer('hello', ['namaste']).correct, false) })
test('empty rejected', () => { const r = validateAnswer('', ['namaste']); assert.equal(r.correct, false); assert.equal(r.reason, 'empty') })
test('Unicode NFC normalization matches decomposed Indic nukta and two-part vowel signs', () => {
  // Devanagari QA: precomposed U+0958 vs decomposed क + nukta (U+0915 U+093C)
  assert.equal(validateAnswer('\u0915\u093C', ['\u0958']).correct, true)
  // Tamil two-part vowel sign: கொ composed (U+0B95 U+0BCA) vs decomposed (U+0B95 U+0BC6 U+0BBE)
  assert.equal(validateAnswer('\u0B95\u0BC6\u0BBE', ['\u0B95\u0BCA']).correct, true)
  // Bengali RRA: decomposed ড + nukta vs precomposed ড়
  assert.equal(validateAnswer('\u09A1\u09BC', ['\u09DC']).correct, true)
  // Devanagari danda (।) stripped cleanly
  assert.equal(validateAnswer('नमस्ते।', ['नमस्ते']).correct, true)
})
