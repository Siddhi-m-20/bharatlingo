import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SCRIPT_FONT_FAMILIES,
  getScriptFontFamily,
  orderCheckpointsForScript,
  evaluateTracePoint,
  computeTraceCoverage,
  getNextGuideCheckpoint,
} from '../src/utils/glyphTraceEngine.js'

test('every supported script maps to its authentic Noto Sans web font', () => {
  for (const lang of ['hi', 'mr', 'ta', 'te', 'bn', 'pa', 'gu', 'en']) {
    assert.ok(SCRIPT_FONT_FAMILIES[lang], `Missing font family for ${lang}`)
    assert.equal(getScriptFontFamily(lang), SCRIPT_FONT_FAMILIES[lang])
  }
  assert.ok(getScriptFontFamily('ta').includes('Noto Sans Tamil'))
  assert.ok(getScriptFontFamily('te').includes('Noto Sans Telugu'))
  assert.ok(getScriptFontFamily('gu').includes('Noto Sans Gujarati'))
})

test('orderCheckpointsForScript places Devanagari shirorekha top-bar checkpoints last', () => {
  const sample = [
    // Wide top bar at y=60
    { x: 70, y: 60 }, { x: 110, y: 60 }, { x: 150, y: 60 }, { x: 190, y: 60 }, { x: 230, y: 60 },
    // Body checkpoints below
    { x: 100, y: 120 }, { x: 120, y: 150 }, { x: 140, y: 180 },
    { x: 180, y: 120 }, { x: 180, y: 160 }, { x: 180, y: 210 },
  ]
  const ordered = orderCheckpointsForScript(sample, 'hi', { minY: 60, maxY: 210 })
  assert.equal(ordered.length, sample.length)
  // Last 5 points must be the top horizontal bar (y === 60), sorted left-to-right
  const lastFive = ordered.slice(-5)
  assert.ok(lastFive.every((p) => p.y === 60), 'Shirorekha top bar must be traced last in Hindi/Marathi')
  assert.deepEqual(lastFive.map((p) => p.x), [70, 110, 150, 190, 230])
})

test('evaluateTracePoint rejects far off-glyph scribbles and covers nearby checkpoints', () => {
  const checkpoints = [
    { x: 100, y: 100 },
    { x: 130, y: 120 },
    { x: 160, y: 140 },
    { x: 190, y: 160 },
  ]
  const covered = new Set()

  // Far off-letter scribble at (20, 280) must be rejected
  const off = evaluateTracePoint({ x: 20, y: 280 }, checkpoints, covered, 27)
  assert.equal(off.onGlyph, false)
  assert.deepEqual(off.newlyCovered, [])

  // On-letter trace near (102, 101) covers checkpoint 0
  const hit = evaluateTracePoint({ x: 102, y: 101 }, checkpoints, covered, 27)
  assert.equal(hit.onGlyph, true)
  assert.ok(hit.newlyCovered.includes(0))
  hit.newlyCovered.forEach((idx) => covered.add(idx))

  assert.equal(computeTraceCoverage(covered, checkpoints.length), 25)
  assert.deepEqual(getNextGuideCheckpoint(checkpoints, covered), checkpoints[1])
})
