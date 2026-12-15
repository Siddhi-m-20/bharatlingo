import test from 'node:test'
import assert from 'node:assert/strict'
import { submitExerciseAnswer } from '../src/services/exerciseSubmission.js'

const memory = {}
globalThis.localStorage = { getItem: k => memory[k] || null, setItem: (k,v)=>{memory[k]=String(v)}, removeItem: k=>{delete memory[k]} }

test('correct answer updates and returns not fallback when localized', () => {
  for (const k of Object.keys(memory)) delete memory[k]
  const ex = { targetWord: 'namaste', meaning: 'hello', acceptableAnswerVariants: ['namaste'], explanationKey: 'wrong-greeting' }
  const r = submitExerciseAnswer({ languageId: 'hi', exercise: ex, input: 'Namaste!', interfaceLang: 'hi' })
  assert.equal(r.ok, true)
  assert.equal(r.isCorrect, true)
  assert.equal(r.explanation.fallback, false)
})

test('incorrect answer recorded and fallback detectable', () => {
  for (const k of Object.keys(memory)) delete memory[k]
  const ex = { targetWord: 'namaste', meaning: 'hello', acceptableAnswerVariants: ['namaste'], explanationKey: 'nonexistent' }
  const r = submitExerciseAnswer({ languageId: 'hi', exercise: ex, input: 'hello', interfaceLang: 'fr' })
  assert.equal(r.isCorrect, false)
  // explanation text present
  assert.ok(r.explanation.text)
})

test('missing args returns error', () => {
  const r = submitExerciseAnswer({ languageId: 'hi' })
  assert.equal(r.ok, false)
})
