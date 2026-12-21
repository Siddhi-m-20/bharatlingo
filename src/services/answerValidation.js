// Answer validation for productive practice.
// Normalizes spelling, transliteration, punctuation, and whitespace, then compares
// against accepted variants. Does not claim language-specific linguistic correctness
// beyond the provided accepted variants.

function normalize(value) {
  if (value == null) return ''
  let str = String(value)
  if (typeof str.normalize === 'function') {
    str = str.normalize('NFC')
  }
  return str
    .trim()
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[.,!?;:"'()\[\]{}।॥]/g, '')
    .replace(/\s+/g, ' ')
}

export function normalizeAnswer(value) {
  return normalize(value)
}

export function validateAnswer(input, acceptedVariants = [], options = {}) {
  const { allowTransliteration = true } = options
  const normalizedInput = normalize(input)
  if (!normalizedInput) return { correct: false, reason: 'empty' }

  const normalizedAccepted = (Array.isArray(acceptedVariants) ? acceptedVariants : [acceptedVariants])
    .map(normalize)
    .filter(Boolean)

  if (normalizedAccepted.includes(normalizedInput)) {
    return { correct: true, reason: 'exact' }
  }

  // Tolerate common transliteration spacing variants only when explicitly allowed.
  if (allowTransliteration) {
    const compactInput = normalizedInput.replace(/\s/g, '')
    if (normalizedAccepted.some((v) => v.replace(/\s/g, '') === compactInput)) {
      return { correct: true, reason: 'transliteration' }
    }
  }

  return { correct: false, reason: 'mismatch' }
}

export function isAcceptedVariant(input, acceptedVariants, options = {}) {
  return validateAnswer(input, acceptedVariants, options).correct
}
