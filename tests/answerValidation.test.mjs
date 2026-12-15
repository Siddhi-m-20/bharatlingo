import test from 'node:test'
import assert from 'node:assert/strict'
import { validateAnswer } from '../src/services/answerValidation.js'

test('exact match passes', () => { assert.equal(validateAnswer('Namaste', ['namaste','namaskar']).correct, true) })
test('punctuation and case normalized', () => { assert.equal(validateAnswer('  Namaste! ', ['namaste']).correct, true) })
test('transliteration spacing tolerated', () => { assert.equal(validateAnswer('nam aste', ['namaste']).correct, true) })
test('genuinely incorrect rejected', () => { assert.equal(validateAnswer('hello', ['namaste']).correct, false) })
test('empty rejected', () => { const r = validateAnswer('', ['namaste']); assert.equal(r.correct, false); assert.equal(r.reason, 'empty') })
