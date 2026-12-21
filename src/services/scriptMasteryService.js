/**
 * Per-Character Script Mastery Tracker — BharatLingo
 *
 * Tracks granular mastery per grapheme (vowels, consonants, matras) across:
 *   - Main Script Foundation lessons (recognition, audio, visual discrimination, tracing)
 *   - Alphabet Reference Chart Practice Quizzes & Letter Writing Canvas
 *
 * Persisted durably in localStorage under `bharatlingo_char_mastery_v1`.
 */

const CHAR_MASTERY_KEY = 'bharatlingo_char_mastery_v1'

function readAll() {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(CHAR_MASTERY_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function writeAll(data) {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(CHAR_MASTERY_KEY, JSON.stringify(data))
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeChar(ch) {
  if (!ch) return ''
  const s = String(ch).trim()
  return typeof s.normalize === 'function' ? s.normalize('NFC') : s
}

/**
 * Compute a 0–100 mastery score for a single character record.
 */
export function computeCharScore(record) {
  if (!record) return 0
  const attempts = Number(record.attempts) || 0
  const correct = Number(record.correct) || 0
  const traced = Boolean(record.traced)

  if (attempts === 0 && !traced) return 0
  const accuracyPart = attempts > 0 ? Math.round((correct / attempts) * 75) : 0
  const tracePart = traced ? 25 : 0
  // Bonus if practiced >= 2 times with high accuracy
  const fluencyBonus = attempts >= 2 && correct / attempts >= 0.8 ? 15 : 0
  return Math.min(100, accuracyPart + tracePart + fluencyBonus)
}

/**
 * Record an attempt (recognition, listening, visual discrimination, or tracing) for a character.
 */
export function recordCharacterAttempt(languageId, char, { isCorrect = false, traced = false } = {}) {
  const key = normalizeChar(char)
  if (!languageId || !key) return null

  const store = readAll()
  if (!store[languageId]) store[languageId] = {}
  const prev = store[languageId][key] || { attempts: 0, correct: 0, traced: false, score: 0 }

  const next = {
    attempts: prev.attempts + 1,
    correct: prev.correct + (isCorrect ? 1 : 0),
    traced: prev.traced || Boolean(traced),
    lastPracticedAt: new Date().toISOString(),
  }
  next.score = computeCharScore(next)

  store[languageId][key] = next
  writeAll(store)
  return next
}

/**
 * Read the per-character mastery map for a given language, merging legacy writing-mastered entries.
 */
export function getCharacterMasteryMap(languageId) {
  if (!languageId) return {}
  const store = readAll()
  const map = { ...(store[languageId] || {}) }

  // Merge legacy `bl_writing_mastered_<lang>` entries so previously traced letters show progress
  try {
    if (typeof localStorage !== 'undefined') {
      const legacyRaw = localStorage.getItem(`bl_writing_mastered_${languageId}`)
      const legacyList = legacyRaw ? JSON.parse(legacyRaw) : []
      if (Array.isArray(legacyList)) {
        for (const ch of legacyList) {
          const key = normalizeChar(ch)
          if (!key) continue
          const existing = map[key] || { attempts: 0, correct: 0, traced: false, score: 0 }
          if (!existing.traced) {
            const merged = { ...existing, traced: true }
            merged.score = computeCharScore(merged)
            map[key] = merged
          }
        }
      }
    }
  } catch {}

  return map
}

/**
 * Return characters sorted weakest-first (unmastered or lowest accuracy first) for self-drilling.
 */
export function getWeakCharacters(languageId, allCharItems = [], limit = 6) {
  const map = getCharacterMasteryMap(languageId)
  const scored = allCharItems.map((item) => {
    const key = normalizeChar(item.char)
    const rec = map[key]
    const score = rec ? computeCharScore(rec) : 0
    const attempts = rec?.attempts || 0
    const mistakes = Math.max(0, attempts - (rec?.correct || 0))
    return { item, score, attempts, mistakes }
  })

  // Prioritize: characters attempted with mistakes -> low score -> unpracticed
  scored.sort((a, b) => {
    if (b.mistakes !== a.mistakes) return b.mistakes - a.mistakes
    if (a.score !== b.score) return a.score - b.score
    return a.attempts - b.attempts
  })

  return scored
    .filter((entry) => entry.score < 85)
    .slice(0, limit)
    .map((entry) => entry.item)
}
