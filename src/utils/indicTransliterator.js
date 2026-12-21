/**
 * Universal Indic-to-Roman Phonetic Transliterator — BharatLingo
 *
 * Converts Devanagari (Hindi/Marathi), Tamil, Telugu, Bengali, Gurmukhi (Punjabi),
 * and Gujarati text into clean, readable English pronunciation (Romanization)
 * so learners ALWAYS see pronunciation underneath every unfamiliar script word.
 */

const INDIC_RANGE_RE = /[\u0900-\u0CFF]/

export function hasIndicScript(text) {
  return typeof text === 'string' && INDIC_RANGE_RE.test(text)
}

// ── Script Character Tables ──────────────────────────────────────────────────
const SCRIPTS = {
  devanagari: {
    start: 0x0900, end: 0x097F, schwaDeleteEnd: true, virama: '्',
    vowels: { 'अ':'a','आ':'aa','इ':'i','ई':'ee','उ':'u','ऊ':'oo','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au','ॲ':'ae','ऑ':'aw' },
    matras: { 'ा':'aa','ि':'i','ী':'ee','ी':'ee','ु':'u','ू':'oo','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ॅ':'ae','ॉ':'aw' },
    consonants: {
      'क':'k','ख':'kh','ग':'g','घ':'gh','ङ':'ng','च':'ch','छ':'chh','ज':'j','झ':'jh','ञ':'ny',
      'ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n','त':'t','थ':'th','द':'d','ध':'dh','न':'n',
      'प':'p','फ':'ph','ब':'b','भ':'bh','म':'m','य':'y','र':'r','ल':'l','ळ':'l','व':'v',
      'श':'sh','ष':'sh','स':'s','ह':'h','क़':'q','ख़':'kh','ग़':'gh','ज़':'z','ड़':'r','ढ़':'rh','फ़':'f',
    },
    signs: { 'ं':'n','ँ':'n','ः':'h','़':'' },
    digits: { '०':'0','१':'1','२':'2','३':'3','४':'4','५':'5','६':'6','७':'7','८':'8','९':'9' },
  },
  bengali: {
    start: 0x0980, end: 0x09FF, schwaDeleteEnd: true, virama: '্', inherent: 'o',
    vowels: { 'অ':'o','আ':'aa','ই':'i','ঈ':'ee','উ':'u','ঊ':'oo','ঋ':'ri','এ':'e','ঐ':'oi','ও':'o','ঔ':'ou' },
    matras: { 'া':'aa','ি':'i','ী':'ee','ু':'u','ূ':'oo','ৃ':'ri','ে':'e','ৈ':'oi','ো':'o','ৌ':'ou' },
    consonants: {
      'ক':'k','খ':'kh','গ':'g','ঘ':'gh','ঙ':'ng','চ':'ch','ছ':'chh','জ':'j','ঝ':'jh','ঞ':'n',
      'ট':'t','ঠ':'th','ড':'d','ঢ':'dh','ণ':'n','ত':'t','থ':'th','দ':'d','ধ':'dh','ন':'n',
      'প':'p','ফ':'ph','ব':'b','ভ':'bh','ম':'m','য':'j','র':'r','ল':'l','শ':'sh','ষ':'sh',
      'স':'s','হ':'h','ড়':'r','ঢ়':'rh','য়':'y','ৎ':'t',
    },
    signs: { 'ং':'ng','ঁ':'n','ঃ':'h','়':'' },
    digits: { '০':'0','১':'1','২':'2','৩':'3','৪':'4','৫':'5','৬':'6','৭':'7','৮':'8','৯':'9' },
  },
  gurmukhi: {
    start: 0x0A00, end: 0x0A7F, schwaDeleteEnd: true, virama: '੍', addak: 'ੱ',
    vowels: { 'ਅ':'a','ਆ':'aa','ਇ':'i','ਈ':'ee','ਉ':'u','ਊ':'oo','ਏ':'e','ਐ':'ai','ਓ':'o','ਔ':'au','ੳ':'u','ੲ':'i' },
    matras: { 'ਾ':'aa','ਿ':'i','ੀ':'ee','ੁ':'u','ੂ':'oo','ੇ':'e','ੈ':'ai','ੋ':'o','ੌ':'au' },
    consonants: {
      'ਸ':'s','ਹ':'h','ਕ':'k','ਖ':'kh','ਗ':'g','ਘ':'gh','ਙ':'ng','ਚ':'ch','ਛ':'chh','ਜ':'j',
      'ਝ':'jh','ਞ':'ny','ਟ':'t','ਠ':'th','ਡ':'d','ਢ':'dh','ਣ':'n','ਤ':'t','ਥ':'th','ਦ':'d',
      'ਧ':'dh','ਨ':'n','ਪ':'p','ਫ':'ph','ਬ':'b','ਭ':'bh','ਮ':'m','ਯ':'y','ਰ':'r','ਲ':'l',
      'ਵ':'v','ੜ':'r','ਸ਼':'sh','ਖ਼':'kh','ਗ਼':'gh','ਜ਼':'z','ਫ਼':'f','ਲ਼':'l',
    },
    signs: { 'ਂ':'n','ੰ':'n','ਃ':'h','਼':'' },
    digits: { '੦':'0','੧':'1','੨':'2','੩':'3','੪':'4','੫':'5','੬':'6','੭':'7','੮':'8','੯':'9' },
  },
  gujarati: {
    start: 0x0A80, end: 0x0AFF, schwaDeleteEnd: true, virama: '્',
    vowels: { 'અ':'a','આ':'aa','ઇ':'i','ઈ':'ee','ઉ':'u','ઊ':'oo','ઋ':'ri','એ':'e','ઐ':'ai','ઓ':'o','ઔ':'au','ઍ':'ae','ઑ':'aw' },
    matras: { 'ા':'aa','િ':'i','ી':'ee','ુ':'u','ૂ':'oo','ૃ':'ri','ે':'e','ૈ':'ai','ો':'o','ૌ':'au','ૅ':'ae','ૉ':'aw' },
    consonants: {
      'ક':'k','ખ':'kh','ગ':'g','ઘ':'gh','ઙ':'ng','ચ':'ch','છ':'chh','જ':'j','ઝ':'jh','ઞ':'ny',
      'ટ':'t','ઠ':'th','ડ':'d','ઢ':'dh','ણ':'n','ત':'t','થ':'th','દ':'d','ધ':'dh','ન':'n',
      'પ':'p','ફ':'ph','બ':'b','ભ':'bh','મ':'m','ય':'y','ર':'r','લ':'l','ળ':'l','વ':'v',
      'શ':'sh','ષ':'sh','સ':'s','હ':'h',
    },
    signs: { 'ં':'n','ઁ':'n','ઃ':'h','઼':'' },
    digits: { '૦':'0','૧':'1','૨':'2','૩':'3','૪':'4','૫':'5','૬':'6','૭':'7','૮':'8','૯':'9' },
  },
  tamil: {
    start: 0x0B80, end: 0x0BFF, schwaDeleteEnd: false, virama: '்',
    vowels: { 'அ':'a','ஆ':'aa','இ':'i','ஈ':'ee','உ':'u','ஊ':'oo','எ':'e','ஏ':'ae','ஐ':'ai','ஒ':'o','ஓ':'oa','ஔ':'au' },
    matras: { 'ா':'aa','ி':'i','ீ':'ee','ு':'u','ூ':'oo','ெ':'e','ே':'ae','ை':'ai','ொ':'o','ோ':'oa','ௌ':'au' },
    consonants: {
      'க':'k','ங':'ng','ச':'ch','ஞ':'ny','ட':'t','ண':'n','த':'th','ந':'n','ப':'p','ம':'m',
      'ய':'y','ர':'r','ல':'l','வ':'v','ழ':'zh','ள':'l','ற':'r','ன':'n','ஜ':'j','ஸ':'s','ஷ':'sh','ஹ':'h',
    },
    signs: { 'ஂ':'m','ஃ':'h' },
    digits: { '௦':'0','௧':'1','௨':'2','௩':'3','௪':'4','௫':'5','௬':'6','௭':'7','௮':'8','௯':'9' },
  },
  telugu: {
    start: 0x0C00, end: 0x0C7F, schwaDeleteEnd: false, virama: '్',
    vowels: { 'అ':'a','ఆ':'aa','ఇ':'i','ఈ':'ee','ఉ':'u','ఊ':'oo','ఋ':'ru','ఎ':'e','ఏ':'ae','ఐ':'ai','ఒ':'o','ఓ':'oa','ఔ':'au' },
    matras: { 'ా':'aa','ి':'i','ీ':'ee','ు':'u','ూ':'oo','ృ':'ru','ె':'e','ే':'ae','ై':'ai','ొ':'o','ో':'oa','ౌ':'au' },
    consonants: {
      'క':'k','ఖ':'kh','గ':'g','ఘ':'gh','ఙ':'ng','చ':'ch','ఛ':'chh','జ':'j','ఝ':'jh','ఞ':'ny',
      'ట':'t','ఠ':'th','డ':'d','ఢ':'dh','ణ':'n','త':'t','థ':'th','ద':'d','ధ':'dh','న':'n',
      'ప':'p','ఫ':'ph','బ':'b','భ':'bh','మ':'m','య':'y','ర':'r','ల':'l','ళ':'l','వ':'v',
      'శ':'sh','ష':'sh','స':'s','హ':'h','ఱ':'r',
    },
    signs: { 'ం':'m','ఁ':'n','ః':'h' },
    digits: { '౦':'0','౧':'1','౨':'2','౩':'3','౪':'4','౫':'5','౬':'6','౭':'7','౮':'8','౯':'9' },
  },
}

const LANG_TO_SCRIPT = {
  hi: 'devanagari',
  mr: 'devanagari',
  bn: 'bengali',
  pa: 'gurmukhi',
  gu: 'gujarati',
  ta: 'tamil',
  te: 'telugu',
}

function detectScriptTable(char, fallbackLangId) {
  const code = char.charCodeAt(0)
  for (const tbl of Object.values(SCRIPTS)) {
    if (code >= tbl.start && code <= tbl.end) return tbl
  }
  const key = LANG_TO_SCRIPT[fallbackLangId]
  return key ? SCRIPTS[key] : null
}

function transliterateWord(word, langId) {
  const chars = Array.from(word)
  let out = ''
  let doubleNext = false

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]
    const tbl = detectScriptTable(ch, langId)
    if (!tbl) {
      out += ch
      continue
    }

    // Gurmukhi addak doubles the following consonant
    if (tbl.addak && ch === tbl.addak) {
      doubleNext = true
      continue
    }

    // Special Gurmukhi vowel carriers with matras (ਆ, ਇ, ਈ, ਉ, ਊ, ਏ, ਐ, ਓ, ਔ)
    const next = chars[i + 1]
    if (tbl.vowels[ch]) {
      out += tbl.vowels[ch]
      continue
    }

    if (tbl.digits[ch]) {
      out += tbl.digits[ch]
      continue
    }

    if (tbl.signs[ch] !== undefined) {
      out += tbl.signs[ch]
      continue
    }

    if (tbl.matras[ch]) {
      out += tbl.matras[ch]
      continue
    }

    if (ch === tbl.virama) {
      continue
    }

    // Special Devanagari conjuncts: क्ष, ज्ञ
    if (ch === 'क' && next === '्' && chars[i + 2] === 'ष') {
      out += 'ksh'
      i += 2
      if (chars[i + 1] && tbl.matras[chars[i + 1]]) {
        out += tbl.matras[chars[i + 1]]
        i += 1
      } else if (chars[i + 1] !== tbl.virama && i < chars.length - 1) {
        out += 'a'
      }
      continue
    }
    if (ch === 'ज' && next === '्' && chars[i + 2] === 'ञ') {
      out += langId === 'mr' ? 'dny' : 'gy'
      i += 2
      if (chars[i + 1] && tbl.matras[chars[i + 1]]) {
        out += tbl.matras[chars[i + 1]]
        i += 1
      } else if (chars[i + 1] !== tbl.virama) {
        out += 'a'
      }
      continue
    }

    const base = tbl.consonants[ch]
    if (base) {
      const piece = doubleNext ? `${base[0]}${base}` : base
      doubleNext = false
      out += piece

      // Handle nukta immediately after consonant
      let lookIdx = i + 1
      if (chars[lookIdx] === '़' || chars[lookIdx] === '਼' || chars[lookIdx] === '়' || chars[lookIdx] === '઼') {
        lookIdx += 1
        i += 1
      }

      const after = chars[lookIdx]
      if (after === tbl.virama) {
        i = lookIdx // explicit virama suppresses inherent vowel
      } else if (after && tbl.matras[after]) {
        out += tbl.matras[after]
        i = lookIdx
      } else {
        // Inherent vowel ('a' or Bengali 'o'), applying word-final schwa deletion where appropriate
        const isLast = lookIdx >= chars.length || !detectScriptTable(after, langId)
        const isSingleLetter = chars.length === 1
        if (isLast && tbl.schwaDeleteEnd && !isSingleLetter && out.length > 2) {
          // Omit trailing schwa (e.g., घर -> ghar, नमस्कार -> namaskar)
        } else {
          out += tbl.inherent || 'a'
        }
      }
      continue
    }

    // Pass punctuation/danda cleanly
    if (ch === '।' || ch === '॥') {
      out += '.'
    } else {
      out += ch
    }
  }

  return out
}

/**
 * Transliterate any Indic script word, phrase, or sentence to English phonetics.
 */
export function transliterateIndicToRoman(text, langId = 'hi') {
  if (!text || typeof text !== 'string') return ''
  if (!hasIndicScript(text)) return ''

  return text
    .split(/(\s+)/)
    .map((part) => (hasIndicScript(part) ? transliterateWord(part, langId) : part))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Build a quick pronunciation dictionary from a lesson's vocabulary & exercises.
 */
export function buildVocabPronunciationMap(lesson) {
  const map = {}
  if (!lesson) return map

  const add = (word, pron) => {
    if (word && pron && typeof word === 'string' && typeof pron === 'string') {
      const key = word.trim()
      if (key && !map[key]) map[key] = pron.trim()
    }
  }

  for (const v of lesson.vocabulary || []) {
    add(v.word, v.pronunciation || v.roman)
  }
  for (const ex of lesson.exercises || []) {
    add(ex.word, ex.pronunciation)
    add(ex.targetWord, ex.pronunciation)
    if (ex.scriptCard?.char && ex.scriptCard?.roman) {
      add(ex.scriptCard.char, ex.scriptCard.roman)
    }
    if (ex.scriptCard?.word && ex.scriptCard?.pronunciation) {
      add(ex.scriptCard.word, ex.scriptCard.pronunciation)
    }
  }

  return map
}

/**
 * Returns the best English pronunciation for any target-language text:
 * 1. Curated lesson pronunciation dictionary (exact match)
 * 2. Automatic universal Indic-to-Roman phonetic transliteration
 * Returns empty string for pure English/Latin text so we never show redundant subtitles.
 */
export function getPronunciationForText(text, langId = 'hi', vocabMap = null) {
  if (!text || typeof text !== 'string') return ''
  const trimmed = text.trim()
  if (!trimmed || !hasIndicScript(trimmed)) return ''
  if (vocabMap && vocabMap[trimmed]) return vocabMap[trimmed]
  return transliterateIndicToRoman(trimmed, langId)
}
