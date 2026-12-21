/**
 * Script-First Foundation Data & Lesson Generator — BharatLingo
 *
 * Duolingo-Japanese-inspired 4-stage Script Foundation for all 7 non-Latin
 * Indic script languages (Hindi, Marathi, Tamil, Telugu, Bengali, Punjabi, Gujarati):
 *
 *   Stage 1 (script_vowels):     Core Vowels & Sounds
 *   Stage 2 (script_consonants): Core Consonants (18+ high-frequency consonants)
 *   Stage 3 (script_matras):     Vowel Signs & Syllable Blending (का, कि, की, कु...)
 *   Stage 4 (script_words):      First Small Words (18+ decodable 2-3 letter words)
 *                                progressing into short-phrase & mini-reading questions
 *
 * Pedagogical Guarantees:
 *   - ZERO target repetition inside a single lesson's initial pass
 *     (every exercise tests a distinct targetItemKey; mistakes re-queue in Lesson.jsx)
 *   - True session randomization with anti-recent-session deprioritization
 *   - 8-language localized prompts across en, hi, mr, ta, te, bn, pa, gu
 */

import { alphabetDataByLanguage } from './alphabets.js'
import { getLanguageById } from './languages.js'
import { translateMeaning } from './lessons/index.js'

export const SCRIPT_TOPIC_IDS = Object.freeze([
  'script_vowels',
  'script_consonants',
  'script_matras',
  'script_words',
])

export const SCRIPT_FAMILIES = Object.freeze({
  en: { id: 'latin', name: 'Latin', requiresScriptFirst: false },
  hi: { id: 'devanagari', name: 'Devanagari', nativeName: 'देवनागरी', requiresScriptFirst: true },
  mr: { id: 'devanagari', name: 'Devanagari', nativeName: 'देवनागरी', requiresScriptFirst: true },
  ta: { id: 'tamil', name: 'Tamil', nativeName: 'தமிழ்', requiresScriptFirst: true },
  te: { id: 'telugu', name: 'Telugu', nativeName: 'తెలుగు', requiresScriptFirst: true },
  bn: { id: 'bengali', name: 'Bengali', nativeName: 'বাংলা', requiresScriptFirst: true },
  pa: { id: 'gurmukhi', name: 'Gurmukhi', nativeName: 'ਗੁਰਮੁਖੀ', requiresScriptFirst: true },
  gu: { id: 'gujarati', name: 'Gujarati', nativeName: 'ગુજરાતી', requiresScriptFirst: true },
})

export function isScriptLanguage(languageId) {
  return Boolean(SCRIPT_FAMILIES[languageId]?.requiresScriptFirst)
}

export function sharesScriptFamily(langA, langB) {
  if (!langA || !langB) return false
  return SCRIPT_FAMILIES[langA]?.id === SCRIPT_FAMILIES[langB]?.id
}

export function getScriptFamilyInfo(languageId) {
  return SCRIPT_FAMILIES[languageId] || SCRIPT_FAMILIES.en
}

export function isScriptTopic(topicId) {
  return SCRIPT_TOPIC_IDS.includes(topicId)
}

// ── Live Fisher-Yates Randomization + Anti-Repeat Session Memory ─────────────
function cryptoShuffle(arr) {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function getRecentKeys(storageKey) {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(storageKey)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function recordRecentKeys(storageKey, keys, maxStored = 40) {
  try {
    if (typeof localStorage === 'undefined') return
    const prev = getRecentKeys(storageKey)
    const merged = [...keys, ...prev.filter((k) => !keys.includes(k))].slice(0, maxStored)
    localStorage.setItem(storageKey, JSON.stringify(merged))
  } catch {}
}

function prioritizeFreshOrder(items, getKey, storageKey) {
  const recentSet = new Set(getRecentKeys(storageKey))
  const fresh = cryptoShuffle(items.filter((item) => !recentSet.has(getKey(item))))
  const seen = cryptoShuffle(items.filter((item) => recentSet.has(getKey(item))))
  return [...fresh, ...seen]
}

// ── Visual Discrimination: Visually Confusable Look-Alike Pairs per Script ──
export const VISUAL_LOOKALIKE_PAIRS = Object.freeze({
  hi: [
    ['ब', 'व'], ['घ', 'ध'], ['भ', 'म'], ['ग', 'म'], ['क', 'फ'],
    ['ख', 'र'], ['त', 'न'], ['प', 'फ'], ['च', 'ज'], ['द', 'ट'],
    ['अ', 'आ'], ['इ', 'ई'], ['उ', 'ऊ'], ['ए', 'ऐ'], ['ओ', 'औ'],
  ],
  mr: [
    ['ब', 'व'], ['घ', 'ध'], ['भ', 'म'], ['ग', 'म'], ['क', 'फ'],
    ['ख', 'र'], ['त', 'न'], ['प', 'फ'], ['च', 'ज'], ['ड', 'द'],
    ['अ', 'आ'], ['इ', 'ई'], ['उ', 'ऊ'], ['ए', 'ऐ'], ['ओ', 'औ'],
  ],
  ta: [
    ['த', 'ந'], ['க', 'ச'], ['ப', 'ம'], ['ண', 'ன'], ['ர', 'ற'],
    ['ல', 'ள'], ['ட', 'ப'], ['வ', 'ல'], ['அ', 'ஆ'], ['இ', 'ஈ'],
    ['உ', 'ஊ'], ['எ', 'ஏ'], ['ஒ', 'ஓ'],
  ],
  te: [
    ['న', 'స'], ['ప', 'వ'], ['బ', 'ద'], ['క', 'త'], ['మ', 'య'],
    ['గ', 'ర'], ['చ', 'జ'], ['ల', 'ళ'], ['అ', 'ఆ'], ['ఇ', 'ఈ'],
    ['ఉ', 'ఊ'], ['ఎ', 'ఏ'], ['ఒ', 'ఓ'],
  ],
  bn: [
    ['ব', 'র'], ['ভ', 'ম'], ['ঘ', 'ধ'], ['খ', 'থ'], ['ক', 'ফ'],
    ['ত', 'ন'], ['প', 'ষ'], ['চ', 'জ'], ['অ', 'আ'], ['ই', 'ঈ'],
    ['উ', 'ঊ'], ['এ', 'ঐ'], ['ও', 'ঔ'],
  ],
  pa: [
    ['ਭ', 'ਮ'], ['ਘ', 'ਧ'], ['ਖ', 'ਥ'], ['ਬ', 'ਵ'], ['ਕ', 'ਫ'],
    ['ਤ', 'ਨ'], ['ਪ', 'ਧ'], ['ਚ', 'ਜ'], ['ਅ', 'ਆ'], ['ਇ', 'ਈ'],
    ['ਉ', 'ਊ'], ['ਏ', 'ਐ'], ['ਓ', 'ਔ'],
  ],
  gu: [
    ['બ', 'વ'], ['ઘ', 'ધ'], ['ભ', 'મ'], ['ખ', 'ય'], ['ક', 'ફ'],
    ['ત', 'ન'], ['પ', 'ષ'], ['ચ', 'જ'], ['અ', 'આ'], ['ઇ', 'ઈ'],
    ['ઉ', 'ઊ'], ['એ', 'ઐ'], ['ઓ', 'ઔ'],
  ],
})

export function getLookalikeChars(langId, char) {
  const pairs = VISUAL_LOOKALIKE_PAIRS[langId] || []
  const matches = []
  for (const [a, b] of pairs) {
    if (a === char) matches.push(b)
    else if (b === char) matches.push(a)
  }
  return matches
}

// ── Helper to generate authentic consonant + vowel matra blend tables ────────
function buildMatraBlends(consonantBases, vowelSigns) {
  const blends = []
  for (const cons of consonantBases) {
    for (const sign of vowelSigns) {
      blends.push({
        char: `${cons.base}${sign.mark}`,
        roman: `${cons.stem}${sign.sound}`,
        cue: `${cons.base} (${cons.stem}a) + ${sign.vowel} (${sign.sound})`,
        baseConsonant: cons.base,
        stem: cons.stem,
        vowelSignMark: sign.mark,
        vowelChar: sign.vowel,
        vowelSound: sign.sound,
        parts: [
          { char: cons.base, roman: `${cons.stem}a` },
          { char: sign.vowel, roman: sign.sound },
        ],
        exampleWord: `${cons.base}${sign.mark}`,
        exampleMeaning: `${cons.stem}${sign.sound}`,
      })
    }
  }
  return blends
}

// ── Curated Script-First Packs for All 7 Indic Script Languages ──────────────
export const SCRIPT_FOUNDATION_PACKS = {
  hi: {
    scriptName: 'Devanagari (देवनागरी)',
    vowels: [
      { char: 'अ', roman: 'a', cue: 'a as in America', exampleWord: 'अब', exampleMeaning: 'Now' },
      { char: 'आ', roman: 'aa', cue: 'aa as in father', exampleWord: 'आम', exampleMeaning: 'Mango' },
      { char: 'इ', roman: 'i', cue: 'i as in sit', exampleWord: 'इस', exampleMeaning: 'This' },
      { char: 'ई', roman: 'ee', cue: 'ee as in see', exampleWord: 'ईख', exampleMeaning: 'Sugarcane' },
      { char: 'उ', roman: 'u', cue: 'u as in put', exampleWord: 'उस', exampleMeaning: 'That' },
      { char: 'ऊ', roman: 'oo', cue: 'oo as in moon', exampleWord: 'ऊन', exampleMeaning: 'Wool' },
      { char: 'ऋ', roman: 'ri', cue: 'ri as in rishi', exampleWord: 'ऋषि', exampleMeaning: 'Sage' },
      { char: 'ए', roman: 'e', cue: 'e as in they', exampleWord: 'एक', exampleMeaning: 'One' },
      { char: 'ऐ', roman: 'ai', cue: 'ai as in air', exampleWord: 'ऐनक', exampleMeaning: 'Glasses' },
      { char: 'ओ', roman: 'o', cue: 'o as in go', exampleWord: 'ओस', exampleMeaning: 'Dew' },
      { char: 'औ', roman: 'au', cue: 'au as in out', exampleWord: 'और', exampleMeaning: 'And' },
      { char: 'अं', roman: 'ang', cue: 'nasal ang', exampleWord: 'अंक', exampleMeaning: 'Number' },
      { char: 'अः', roman: 'ah', cue: 'soft breath ah', exampleWord: 'अतः', exampleMeaning: 'Therefore' },
    ],
    consonants: [
      { char: 'क', roman: 'ka', cue: 'ka as in cup', exampleWord: 'कल', exampleMeaning: 'Tomorrow' },
      { char: 'ख', roman: 'kha', cue: 'aspirated kha', exampleWord: 'खत', exampleMeaning: 'Letter' },
      { char: 'ग', roman: 'ga', cue: 'ga as in gum', exampleWord: 'गरम', exampleMeaning: 'Hot' },
      { char: 'घ', roman: 'gha', cue: 'aspirated gha', exampleWord: 'घर', exampleMeaning: 'House' },
      { char: 'च', roman: 'cha', cue: 'cha as in church', exampleWord: 'चल', exampleMeaning: 'Walk' },
      { char: 'ज', roman: 'ja', cue: 'ja as in jug', exampleWord: 'जल', exampleMeaning: 'Water' },
      { char: 'ट', roman: 'ta (hard)', cue: 'retroflex ta', exampleWord: 'तट', exampleMeaning: 'Shore' },
      { char: 'त', roman: 'ta (soft)', cue: 'dental ta', exampleWord: 'तब', exampleMeaning: 'Then' },
      { char: 'द', roman: 'da', cue: 'soft da', exampleWord: 'दस', exampleMeaning: 'Ten' },
      { char: 'न', roman: 'na', cue: 'na as in nut', exampleWord: 'नल', exampleMeaning: 'Tap' },
      { char: 'प', roman: 'pa', cue: 'pa as in pun', exampleWord: 'पल', exampleMeaning: 'Moment' },
      { char: 'फ', roman: 'pha', cue: 'pha as in fun', exampleWord: 'फल', exampleMeaning: 'Fruit' },
      { char: 'ब', roman: 'ba', cue: 'ba as in bun', exampleWord: 'बस', exampleMeaning: 'Bus' },
      { char: 'भ', roman: 'bha', cue: 'aspirated bha', exampleWord: 'भर', exampleMeaning: 'Fill' },
      { char: 'म', roman: 'ma', cue: 'ma as in mug', exampleWord: 'मन', exampleMeaning: 'Mind' },
      { char: 'र', roman: 'ra', cue: 'ra as in run', exampleWord: 'रस', exampleMeaning: 'Juice' },
      { char: 'ल', roman: 'la', cue: 'la as in luck', exampleWord: 'लग', exampleMeaning: 'Touch' },
      { char: 'व', roman: 'va', cue: 'va as in van', exampleWord: 'वन', exampleMeaning: 'Forest' },
      { char: 'स', roman: 'sa', cue: 'sa as in sun', exampleWord: 'सच', exampleMeaning: 'Truth' },
      { char: 'ह', roman: 'ha', cue: 'ha as in hut', exampleWord: 'हम', exampleMeaning: 'We' },
    ],
    matras: buildMatraBlends(
      [{ base: 'क', stem: 'k' }, { base: 'म', stem: 'm' }, { base: 'न', stem: 'n' }, { base: 'प', stem: 'p' }],
      [{ mark: 'ा', sound: 'aa', vowel: 'आ' }, { mark: 'ि', sound: 'i', vowel: 'इ' }, { mark: 'ी', sound: 'ee', vowel: 'ई' }, { mark: 'ु', sound: 'u', vowel: 'उ' }, { mark: 'े', sound: 'e', vowel: 'ए' }, { mark: 'ो', sound: 'o', vowel: 'ओ' }]
    ),
    smallWords: [
      { word: 'घर', pronunciation: 'ghar', translation: 'House', parts: [{ char: 'घ', roman: 'gha' }, { char: 'र', roman: 'ra' }], miniPhrase: 'यह घर है', miniTranslation: 'This is a house' },
      { word: 'जल', pronunciation: 'jal', translation: 'Water', parts: [{ char: 'ज', roman: 'ja' }, { char: 'ल', roman: 'la' }], miniPhrase: 'जल लाओ', miniTranslation: 'Bring water' },
      { word: 'फल', pronunciation: 'phal', translation: 'Fruit', parts: [{ char: 'फ', roman: 'pha' }, { char: 'ल', roman: 'la' }], miniPhrase: 'मीठा फल खाओ', miniTranslation: 'Eat sweet fruit' },
      { word: 'आम', pronunciation: 'aam', translation: 'Mango', parts: [{ char: 'आ', roman: 'aa' }, { char: 'म', roman: 'ma' }], miniPhrase: 'यह आम है', miniTranslation: 'This is a mango' },
      { word: 'नल', pronunciation: 'nal', translation: 'Tap', parts: [{ char: 'न', roman: 'na' }, { char: 'ल', roman: 'la' }], miniPhrase: 'नल से जल', miniTranslation: 'Water from the tap' },
      { word: 'मन', pronunciation: 'man', translation: 'Mind', parts: [{ char: 'म', roman: 'ma' }, { char: 'न', roman: 'na' }], miniPhrase: 'मन खुश है', miniTranslation: 'The mind is happy' },
      { word: 'वन', pronunciation: 'van', translation: 'Forest', parts: [{ char: 'व', roman: 'va' }, { char: 'न', roman: 'na' }], miniPhrase: 'बड़ा वन है', miniTranslation: 'It is a big forest' },
      { word: 'रस', pronunciation: 'ras', translation: 'Juice', parts: [{ char: 'र', roman: 'ra' }, { char: 'स', roman: 'sa' }], miniPhrase: 'आम का रस', miniTranslation: 'Mango juice' },
      { word: 'एक', pronunciation: 'ek', translation: 'One', parts: [{ char: 'ए', roman: 'e' }, { char: 'क', roman: 'ka' }], miniPhrase: 'एक फल दो', miniTranslation: 'Give one fruit' },
      { word: 'दस', pronunciation: 'das', translation: 'Ten', parts: [{ char: 'द', roman: 'da' }, { char: 'स', roman: 'sa' }], miniPhrase: 'दस कदम चलो', miniTranslation: 'Walk ten steps' },
      { word: 'बस', pronunciation: 'bas', translation: 'Bus', parts: [{ char: 'ब', roman: 'ba' }, { char: 'स', roman: 'sa' }], miniPhrase: 'बस आ गई', miniTranslation: 'The bus arrived' },
      { word: 'खत', pronunciation: 'khat', translation: 'Letter', parts: [{ char: 'ख', roman: 'kha' }, { char: 'त', roman: 'ta' }], miniPhrase: 'यह खत पढ़ो', miniTranslation: 'Read this letter' },
      { word: 'हम', pronunciation: 'ham', translation: 'We', parts: [{ char: 'ह', roman: 'ha' }, { char: 'म', roman: 'ma' }], miniPhrase: 'हम साथ हैं', miniTranslation: 'We are together' },
      { word: 'सच', pronunciation: 'sach', translation: 'Truth', parts: [{ char: 'स', roman: 'sa' }, { char: 'च', roman: 'cha' }], miniPhrase: 'हमेशा सच बोलो', miniTranslation: 'Always speak the truth' },
      { word: 'कमल', pronunciation: 'kamal', translation: 'Lotus', parts: [{ char: 'क', roman: 'ka' }, { char: 'म', roman: 'ma' }, { char: 'ल', roman: 'la' }], miniPhrase: 'जल में कमल', miniTranslation: 'Lotus in water' },
      { word: 'कलम', pronunciation: 'kalam', translation: 'Pen', parts: [{ char: 'क', roman: 'ka' }, { char: 'ल', roman: 'la' }, { char: 'म', roman: 'ma' }], miniPhrase: 'मेरी कलम लाओ', miniTranslation: 'Bring my pen' },
      { word: 'नमक', pronunciation: 'namak', translation: 'Salt', parts: [{ char: 'न', roman: 'na' }, { char: 'म', roman: 'ma' }, { char: 'क', roman: 'ka' }], miniPhrase: 'थोड़ा नमक दो', miniTranslation: 'Give a little salt' },
      { word: 'गरम', pronunciation: 'garam', translation: 'Hot', parts: [{ char: 'ग', roman: 'ga' }, { char: 'र', roman: 'ra' }, { char: 'म', roman: 'ma' }], miniPhrase: 'गरम चाय पियो', miniTranslation: 'Drink hot tea' },
    ],
    miniPassages: [
      { passage: 'यह घर है। घर में फल और आम हैं। नल से जल लाओ।', question: 'घर में क्या है?', options: ['फल और आम', 'वन और ऊन', 'कलम और नमक', 'ओस और ईख'], correctAnswer: 'फल और आम', translation: 'This is a house. There are fruit and mangoes in the house.' },
      { passage: 'हम बस से वन गए। वहाँ जल में एक कमल खिला है।', question: 'जल में क्या खिला है?', options: ['एक कमल', 'एक कलम', 'एक खत', 'एक नल'], correctAnswer: 'एक कमल', translation: 'We went to the forest by bus. A lotus is blooming in the water.' },
    ],
  },

  mr: {
    scriptName: 'Marathi Devanagari (मराठी देवनागरी)',
    vowels: [
      { char: 'अ', roman: 'a', cue: 'a as in America', exampleWord: 'अननस', exampleMeaning: 'Pineapple' },
      { char: 'आ', roman: 'aa', cue: 'aa as in father', exampleWord: 'आई', exampleMeaning: 'Mother' },
      { char: 'इ', roman: 'i', cue: 'i as in sit', exampleWord: 'इथे', exampleMeaning: 'Here' },
      { char: 'ई', roman: 'ee', cue: 'ee as in see', exampleWord: 'ईडलिंबू', exampleMeaning: 'Lemon' },
      { char: 'उ', roman: 'u', cue: 'u as in put', exampleWord: 'उद', exampleMeaning: 'Incense' },
      { char: 'ऊ', roman: 'oo', cue: 'oo as in moon', exampleWord: 'ऊस', exampleMeaning: 'Sugarcane' },
      { char: 'ए', roman: 'e', cue: 'e as in they', exampleWord: 'एक', exampleMeaning: 'One' },
      { char: 'ऐ', roman: 'ai', cue: 'ai as in air', exampleWord: 'ऐक', exampleMeaning: 'Listen' },
      { char: 'ओ', roman: 'o', cue: 'o as in go', exampleWord: 'ओठ', exampleMeaning: 'Lips' },
      { char: 'औ', roman: 'au', cue: 'au as in out', exampleWord: 'औषध', exampleMeaning: 'Medicine' },
      { char: 'अं', roman: 'am', cue: 'nasal am', exampleWord: 'अंक', exampleMeaning: 'Number' },
      { char: 'ॲ', roman: 'ae', cue: 'ae as in bat', exampleWord: 'बॅट', exampleMeaning: 'Bat' },
      { char: 'ऑ', roman: 'aw', cue: 'aw as in ball', exampleWord: 'बॉल', exampleMeaning: 'Ball' },
    ],
    consonants: [
      { char: 'क', roman: 'ka', cue: 'ka as in cup', exampleWord: 'कमळ', exampleMeaning: 'Lotus' },
      { char: 'ख', roman: 'kha', cue: 'aspirated kha', exampleWord: 'खडू', exampleMeaning: 'Chalk' },
      { char: 'ग', roman: 'ga', cue: 'ga as in gum', exampleWord: 'गज', exampleMeaning: 'Elephant' },
      { char: 'घ', roman: 'gha', cue: 'aspirated gha', exampleWord: 'घर', exampleMeaning: 'Home' },
      { char: 'च', roman: 'cha', cue: 'cha as in church', exampleWord: 'चहा', exampleMeaning: 'Tea' },
      { char: 'ज', roman: 'ja', cue: 'ja as in jug', exampleWord: 'जग', exampleMeaning: 'World' },
      { char: 'ड', roman: 'da (hard)', cue: 'retroflex da', exampleWord: 'डबा', exampleMeaning: 'Box' },
      { char: 'त', roman: 'ta', cue: 'soft ta', exampleWord: 'तळे', exampleMeaning: 'Pond' },
      { char: 'द', roman: 'da (soft)', cue: 'soft da', exampleWord: 'दहा', exampleMeaning: 'Ten' },
      { char: 'न', roman: 'na', cue: 'na as in nut', exampleWord: 'नळ', exampleMeaning: 'Tap' },
      { char: 'प', roman: 'pa', cue: 'pa as in pun', exampleWord: 'पान', exampleMeaning: 'Leaf' },
      { char: 'फ', roman: 'pha', cue: 'pha as in fun', exampleWord: 'फळ', exampleMeaning: 'Fruit' },
      { char: 'ब', roman: 'ba', cue: 'ba as in bun', exampleWord: 'बस', exampleMeaning: 'Bus' },
      { char: 'म', roman: 'ma', cue: 'ma as in mug', exampleWord: 'मन', exampleMeaning: 'Mind' },
      { char: 'र', roman: 'ra', cue: 'ra as in run', exampleWord: 'रस', exampleMeaning: 'Juice' },
      { char: 'व', roman: 'va', cue: 'va as in van', exampleWord: 'वड', exampleMeaning: 'Banyan' },
      { char: 'स', roman: 'sa', cue: 'sa as in sun', exampleWord: 'ससा', exampleMeaning: 'Rabbit' },
      { char: 'ह', roman: 'ha', cue: 'ha as in hut', exampleWord: 'हात', exampleMeaning: 'Hand' },
      { char: 'ळ', roman: 'la', cue: 'retroflex Marathi ळ', exampleWord: 'बाळ', exampleMeaning: 'Baby' },
      { char: 'ज्ञ', roman: 'dnya', cue: 'unique Marathi ज्ञ', exampleWord: 'ज्ञान', exampleMeaning: 'Knowledge' },
    ],
    matras: buildMatraBlends(
      [{ base: 'क', stem: 'k' }, { base: 'प', stem: 'p' }, { base: 'म', stem: 'm' }, { base: 'स', stem: 's' }],
      [{ mark: 'ा', sound: 'aa', vowel: 'आ' }, { mark: 'ि', sound: 'i', vowel: 'इ' }, { mark: 'ी', sound: 'ee', vowel: 'ई' }, { mark: 'ु', sound: 'u', vowel: 'उ' }, { mark: 'े', sound: 'e', vowel: 'ए' }, { mark: 'ो', sound: 'o', vowel: 'ओ' }]
    ),
    smallWords: [
      { word: 'आई', pronunciation: 'aai', translation: 'Mother', parts: [{ char: 'आ', roman: 'aa' }, { char: 'ई', roman: 'ee' }], miniPhrase: 'आई घरी आहे', miniTranslation: 'Mother is at home' },
      { word: 'घर', pronunciation: 'ghar', translation: 'Home', parts: [{ char: 'घ', roman: 'gha' }, { char: 'र', roman: 'ra' }], miniPhrase: 'हे माझे घर', miniTranslation: 'This is my home' },
      { word: 'फळ', pronunciation: 'phal', translation: 'Fruit', parts: [{ char: 'फ', roman: 'pha' }, { char: 'ळ', roman: 'la' }], miniPhrase: 'गोड फळ खा', miniTranslation: 'Eat sweet fruit' },
      { word: 'नळ', pronunciation: 'nal', translation: 'Tap', parts: [{ char: 'न', roman: 'na' }, { char: 'ळ', roman: 'la' }], miniPhrase: 'नळ सुरू कर', miniTranslation: 'Turn on the tap' },
      { word: 'ऊस', pronunciation: 'oos', translation: 'Sugarcane', parts: [{ char: 'ऊ', roman: 'oo' }, { char: 'स', roman: 'sa' }], miniPhrase: 'गोड ऊस आहे', miniTranslation: 'It is sweet sugarcane' },
      { word: 'एक', pronunciation: 'ek', translation: 'One', parts: [{ char: 'ए', roman: 'e' }, { char: 'क', roman: 'ka' }], miniPhrase: 'एक फळ दे', miniTranslation: 'Give one fruit' },
      { word: 'मन', pronunciation: 'man', translation: 'Mind', parts: [{ char: 'म', roman: 'ma' }, { char: 'न', roman: 'na' }], miniPhrase: 'मन आनंदी आहे', miniTranslation: 'The mind is happy' },
      { word: 'वड', pronunciation: 'vad', translation: 'Banyan', parts: [{ char: 'व', roman: 'va' }, { char: 'ड', roman: 'da' }], miniPhrase: 'मोठा वड आहे', miniTranslation: 'It is a big banyan' },
      { word: 'रस', pronunciation: 'ras', translation: 'Juice', parts: [{ char: 'र', roman: 'ra' }, { char: 'स', roman: 'sa' }], miniPhrase: 'उसाचा रस पी', miniTranslation: 'Drink sugarcane juice' },
      { word: 'जग', pronunciation: 'jag', translation: 'World', parts: [{ char: 'ज', roman: 'ja' }, { char: 'ग', roman: 'ga' }], miniPhrase: 'सुंदर जग आहे', miniTranslation: 'The world is beautiful' },
      { word: 'पान', pronunciation: 'paan', translation: 'Leaf', parts: [{ char: 'पा', roman: 'paa' }, { char: 'न', roman: 'na' }], miniPhrase: 'हिरवे पान पहा', miniTranslation: 'Look at the green leaf' },
      { word: 'हात', pronunciation: 'haat', translation: 'Hand', parts: [{ char: 'हा', roman: 'haa' }, { char: 'त', roman: 'ta' }], miniPhrase: 'हात स्वच्छ धुवा', miniTranslation: 'Wash your hands clean' },
      { word: 'बाळ', pronunciation: 'baal', translation: 'Baby', parts: [{ char: 'बा', roman: 'baa' }, { char: 'ळ', roman: 'la' }], miniPhrase: 'बाळ हसत आहे', miniTranslation: 'The baby is smiling' },
      { word: 'चहा', pronunciation: 'chaha', translation: 'Tea', parts: [{ char: 'च', roman: 'cha' }, { char: 'हा', roman: 'haa' }], miniPhrase: 'गरम चहा घ्या', miniTranslation: 'Have hot tea' },
      { word: 'डबा', pronunciation: 'dabaa', translation: 'Box', parts: [{ char: 'ड', roman: 'da' }, { char: 'बा', roman: 'baa' }], miniPhrase: 'माझा डबा आण', miniTranslation: 'Bring my lunchbox' },
      { word: 'कमळ', pronunciation: 'kamal', translation: 'Lotus', parts: [{ char: 'क', roman: 'ka' }, { char: 'म', roman: 'ma' }, { char: 'ळ', roman: 'la' }], miniPhrase: 'हे कमळ आहे', miniTranslation: 'This is a lotus' },
      { word: 'ससा', pronunciation: 'sasa', translation: 'Rabbit', parts: [{ char: 'स', roman: 'sa' }, { char: 'सा', roman: 'saa' }], miniPhrase: 'पांढरा ससा पळतो', miniTranslation: 'The white rabbit runs' },
      { word: 'खडू', pronunciation: 'khadoo', translation: 'Chalk', parts: [{ char: 'ख', roman: 'kha' }, { char: 'डू', roman: 'doo' }], miniPhrase: 'पांढरा खडू दे', miniTranslation: 'Give white chalk' },
    ],
    miniPassages: [
      { passage: 'आई घरी आहे. घरात गोड फळ आणि ऊस आहे. एक कमळ आहे.', question: 'घरात काय आहे?', options: ['फळ आणि ऊस', 'ससा आणि वड', 'नळ आणि जग', 'रस आणि मन'], correctAnswer: 'फळ आणि ऊस', translation: 'Mother is at home. There is sweet fruit and sugarcane at home.' },
      { passage: 'बाळ घरात हसत आहे. आईने गरम चहा आणि डबा दिला.', question: 'आईने काय दिले?', options: ['चहा आणि डबा', 'खडू आणि पान', 'वड आणि ससा', 'कमळ आणि नळ'], correctAnswer: 'चहा आणि डबा', translation: 'The baby is smiling at home. Mother gave hot tea and a box.' },
    ],
  },

  ta: {
    scriptName: 'Tamil Script (தமிழ் எழுத்துக்கள்)',
    vowels: [
      { char: 'அ', roman: 'a', cue: 'a as in America', exampleWord: 'அம்மா', exampleMeaning: 'Mother' },
      { char: 'ஆ', roman: 'aa', cue: 'aa as in father', exampleWord: 'ஆடு', exampleMeaning: 'Goat' },
      { char: 'இ', roman: 'i', cue: 'i as in sit', exampleWord: 'இலை', exampleMeaning: 'Leaf' },
      { char: 'ஈ', roman: 'ee', cue: 'ee as in see', exampleWord: 'ஈட்டி', exampleMeaning: 'Spear' },
      { char: 'உ', roman: 'u', cue: 'u as in put', exampleWord: 'உப்பு', exampleMeaning: 'Salt' },
      { char: 'ஊ', roman: 'oo', cue: 'oo as in moon', exampleWord: 'ஊர்', exampleMeaning: 'Town' },
      { char: 'எ', roman: 'e', cue: 'e as in egg', exampleWord: 'எலி', exampleMeaning: 'Rat' },
      { char: 'ஏ', roman: 'ae', cue: 'ae as in aim', exampleWord: 'ஏணி', exampleMeaning: 'Ladder' },
      { char: 'ஐ', roman: 'ai', cue: 'ai as in aisle', exampleWord: 'ஐந்து', exampleMeaning: 'Five' },
      { char: 'ஒ', roman: 'o', cue: 'o as in one', exampleWord: 'ஒன்று', exampleMeaning: 'One' },
      { char: 'ஓ', roman: 'oa', cue: 'oa as in boat', exampleWord: 'ஓடம்', exampleMeaning: 'Boat' },
      { char: 'ஔ', roman: 'au', cue: 'au as in out', exampleWord: 'ஔடதம்', exampleMeaning: 'Medicine' },
    ],
    consonants: [
      { char: 'க', roman: 'ka', cue: 'ka as in cup', exampleWord: 'கண்', exampleMeaning: 'Eye' },
      { char: 'ங', roman: 'nga', cue: 'ng as in sing', exampleWord: 'சிங்கம்', exampleMeaning: 'Lion' },
      { char: 'ச', roman: 'cha', cue: 'sa / cha sound', exampleWord: 'சங்கு', exampleMeaning: 'Conch' },
      { char: 'ஞ', roman: 'nya', cue: 'nya as in canyon', exampleWord: 'ஞாயிறு', exampleMeaning: 'Sunday' },
      { char: 'ட', roman: 'ta', cue: 'retroflex ta/da', exampleWord: 'படம்', exampleMeaning: 'Picture' },
      { char: 'ண', roman: 'na (retroflex)', cue: 'retroflex na', exampleWord: 'கண்', exampleMeaning: 'Eye' },
      { char: 'த', roman: 'tha', cue: 'soft dental tha', exampleWord: 'தலை', exampleMeaning: 'Head' },
      { char: 'ந', roman: 'na', cue: 'na as in nut', exampleWord: 'நாய்', exampleMeaning: 'Dog' },
      { char: 'ப', roman: 'pa', cue: 'pa as in pun', exampleWord: 'பால்', exampleMeaning: 'Milk' },
      { char: 'ம', roman: 'ma', cue: 'ma as in mug', exampleWord: 'மரம்', exampleMeaning: 'Tree' },
      { char: 'ய', roman: 'ya', cue: 'ya as in yard', exampleWord: 'யானை', exampleMeaning: 'Elephant' },
      { char: 'ர', roman: 'ra', cue: 'ra as in run', exampleWord: 'ரதம்', exampleMeaning: 'Chariot' },
      { char: 'ல', roman: 'la', cue: 'la as in luck', exampleWord: 'இலை', exampleMeaning: 'Leaf' },
      { char: 'வ', roman: 'va', cue: 'va as in van', exampleWord: 'வனம்', exampleMeaning: 'Forest' },
      { char: 'ழ', roman: 'zha', cue: 'unique Tamil zha', exampleWord: 'பழம்', exampleMeaning: 'Fruit' },
      { char: 'ள', roman: 'La', cue: 'retroflex La', exampleWord: 'வளம்', exampleMeaning: 'Wealth' },
      { char: 'ற', roman: 'Ra', cue: 'trilled Ra', exampleWord: 'அறம்', exampleMeaning: 'Virtue' },
      { char: 'ன', roman: 'na (soft)', cue: 'alveolar na', exampleWord: 'மனம்', exampleMeaning: 'Mind' },
    ],
    matras: buildMatraBlends(
      [{ base: 'க', stem: 'k' }, { base: 'ப', stem: 'p' }, { base: 'ம', stem: 'm' }, { base: 'த', stem: 'th' }],
      [{ mark: 'ா', sound: 'aa', vowel: 'ஆ' }, { mark: 'ி', sound: 'i', vowel: 'இ' }, { mark: 'ீ', sound: 'ee', vowel: 'ஈ' }, { mark: 'ு', sound: 'u', vowel: 'உ' }, { mark: 'ெ', sound: 'e', vowel: 'எ' }, { mark: 'ோ', sound: 'oa', vowel: 'ஓ' }]
    ),
    smallWords: [
      { word: 'அம்மா', pronunciation: 'ammaa', translation: 'Mother', parts: [{ char: 'அ', roman: 'a' }, { char: 'ம்', roman: 'm' }, { char: 'மா', roman: 'maa' }], miniPhrase: 'அம்மா வீட்டில்', miniTranslation: 'Mother is at home' },
      { word: 'மரம்', pronunciation: 'maram', translation: 'Tree', parts: [{ char: 'ம', roman: 'ma' }, { char: 'ர', roman: 'ra' }, { char: 'ம்', roman: 'm' }], miniPhrase: 'பெரிய மரம் இது', miniTranslation: 'This is a big tree' },
      { word: 'பழம்', pronunciation: 'pazham', translation: 'Fruit', parts: [{ char: 'ப', roman: 'pa' }, { char: 'ழ', roman: 'zha' }, { char: 'ம்', roman: 'm' }], miniPhrase: 'இனிப்பு பழம் தா', miniTranslation: 'Give sweet fruit' },
      { word: 'பால்', pronunciation: 'paal', translation: 'Milk', parts: [{ char: 'பா', roman: 'paa' }, { char: 'ல்', roman: 'l' }], miniPhrase: 'பால் குடி', miniTranslation: 'Drink milk' },
      { word: 'கண்', pronunciation: 'kan', translation: 'Eye', parts: [{ char: 'க', roman: 'ka' }, { char: 'ண்', roman: 'n' }], miniPhrase: 'இரண்டு கண்', miniTranslation: 'Two eyes' },
      { word: 'பல்', pronunciation: 'pal', translation: 'Tooth', parts: [{ char: 'ப', roman: 'pa' }, { char: 'ல்', roman: 'l' }], miniPhrase: 'வெள்ளை பல்', miniTranslation: 'White tooth' },
      { word: 'நாய்', pronunciation: 'naai', translation: 'Dog', parts: [{ char: 'நா', roman: 'naa' }, { char: 'ய்', roman: 'y' }], miniPhrase: 'நல்ல நாய் இது', miniTranslation: 'This is a good dog' },
      { word: 'படம்', pronunciation: 'padam', translation: 'Picture', parts: [{ char: 'ப', roman: 'pa' }, { char: 'ட', roman: 'da' }, { char: 'ம்', roman: 'm' }], miniPhrase: 'அழகான படம் பார்', miniTranslation: 'Look at the pretty picture' },
      { word: 'ஆடு', pronunciation: 'aadu', translation: 'Goat', parts: [{ char: 'ஆ', roman: 'aa' }, { char: 'டு', roman: 'du' }], miniPhrase: 'ஆடு ஓடுகிறது', miniTranslation: 'The goat runs' },
      { word: 'இலை', pronunciation: 'ilai', translation: 'Leaf', parts: [{ char: 'இ', roman: 'i' }, { char: 'லை', roman: 'lai' }], miniPhrase: 'பச்சை இலை இது', miniTranslation: 'This is a green leaf' },
      { word: 'எலி', pronunciation: 'eli', translation: 'Rat', parts: [{ char: 'எ', roman: 'e' }, { char: 'லி', roman: 'li' }], miniPhrase: 'சிறிய எலி ஓடும்', miniTranslation: 'A small rat runs' },
      { word: 'ஊர்', pronunciation: 'oor', translation: 'Town', parts: [{ char: 'ஊ', roman: 'oo' }, { char: 'ர்', roman: 'r' }], miniPhrase: 'என் ஊர் அழகு', miniTranslation: 'My town is beautiful' },
      { word: 'மனம்', pronunciation: 'manam', translation: 'Mind', parts: [{ char: 'ம', roman: 'ma' }, { char: 'ன', roman: 'na' }, { char: 'ம்', roman: 'm' }], miniPhrase: 'நல்ல மனம் வேண்டும்', miniTranslation: 'A good mind is needed' },
      { word: 'வனம்', pronunciation: 'vanam', translation: 'Forest', parts: [{ char: 'வ', roman: 'va' }, { char: 'ன', roman: 'na' }, { char: 'ம்', roman: 'm' }], miniPhrase: 'பசுமை வனம் இது', miniTranslation: 'This is a green forest' },
      { word: 'கடல்', pronunciation: 'kadal', translation: 'Sea', parts: [{ char: 'க', roman: 'ka' }, { char: 'ட', roman: 'da' }, { char: 'ல்', roman: 'l' }], miniPhrase: 'நீல கடல் பார்', miniTranslation: 'Look at the blue sea' },
      { word: 'மலர்', pronunciation: 'malar', translation: 'Flower', parts: [{ char: 'ம', roman: 'ma' }, { char: 'ல', roman: 'la' }, { char: 'ர்', roman: 'r' }], miniPhrase: 'அழகிய மலர் இது', miniTranslation: 'This is a pretty flower' },
      { word: 'கல்', pronunciation: 'kal', translation: 'Stone', parts: [{ char: 'க', roman: 'ka' }, { char: 'ல்', roman: 'l' }], miniPhrase: 'பெரிய கல் அது', miniTranslation: 'That is a big stone' },
      { word: 'ஓடம்', pronunciation: 'oadam', translation: 'Boat', parts: [{ char: 'ஓ', roman: 'oa' }, { char: 'ட', roman: 'da' }, { char: 'ம்', roman: 'm' }], miniPhrase: 'கடலில் ஓடம் செல்லும்', miniTranslation: 'The boat sails on the sea' },
    ],
    miniPassages: [
      { passage: 'அம்மா பழம் மற்றும் பால் தந்தாள். வெளியே பெரிய மரம் உள்ளது.', question: 'அம்மா என்ன தந்தாள்?', options: ['பழம் மற்றும் பால்', 'ஆடு மற்றும் நாய்', 'இலை மற்றும் எலி', 'படம் மற்றும் ஊர்'], correctAnswer: 'பழம் மற்றும் பால்', translation: 'Mother gave fruit and milk. Outside there is a big tree.' },
      { passage: 'என் ஊரில் நீல கடல் உள்ளது. கடலில் ஓடம் மெதுவாக செல்கிறது.', question: 'கடலில் என்ன செல்கிறது?', options: ['ஓடம்', 'ஆடு', 'எலி', 'கல்'], correctAnswer: 'ஓடம்', translation: 'In my town there is a blue sea. A boat sails gently on the sea.' },
    ],
  },

  te: {
    scriptName: 'Telugu Script (తెలుగు అక్షరాలు)',
    vowels: [
      { char: 'అ', roman: 'a', cue: 'a as in America', exampleWord: 'అమ్మ', exampleMeaning: 'Mother' },
      { char: 'ఆ', roman: 'aa', cue: 'aa as in father', exampleWord: 'ఆవు', exampleMeaning: 'Cow' },
      { char: 'ఇ', roman: 'i', cue: 'i as in sit', exampleWord: 'ఇల్లు', exampleMeaning: 'House' },
      { char: 'ఈ', roman: 'ee', cue: 'ee as in see', exampleWord: 'ఈగ', exampleMeaning: 'Fly' },
      { char: 'ఉ', roman: 'u', cue: 'u as in put', exampleWord: 'ఉప్పు', exampleMeaning: 'Salt' },
      { char: 'ఊ', roman: 'oo', cue: 'oo as in moon', exampleWord: 'ఊరు', exampleMeaning: 'Village' },
      { char: 'ఋ', roman: 'ru', cue: 'ru as in rushi', exampleWord: 'ఋషి', exampleMeaning: 'Sage' },
      { char: 'ఎ', roman: 'e', cue: 'e as in egg', exampleWord: 'ఎలుక', exampleMeaning: 'Rat' },
      { char: 'ఏ', roman: 'ae', cue: 'ae as in aim', exampleWord: 'ఏనుగు', exampleMeaning: 'Elephant' },
      { char: 'ఐ', roman: 'ai', cue: 'ai as in aisle', exampleWord: 'ఐదు', exampleMeaning: 'Five' },
      { char: 'ఒ', roman: 'o', cue: 'o as in one', exampleWord: 'ఒకటి', exampleMeaning: 'One' },
      { char: 'ఓ', roman: 'oa', cue: 'oa as in boat', exampleWord: 'ఓడ', exampleMeaning: 'Ship' },
      { char: 'ఔ', roman: 'au', cue: 'au as in out', exampleWord: 'ఔషధం', exampleMeaning: 'Medicine' },
    ],
    consonants: [
      { char: 'క', roman: 'ka', cue: 'ka as in cup', exampleWord: 'కలం', exampleMeaning: 'Pen' },
      { char: 'ఖ', roman: 'kha', cue: 'aspirated kha', exampleWord: 'ఖడ్గం', exampleMeaning: 'Sword' },
      { char: 'గ', roman: 'ga', cue: 'ga as in gum', exampleWord: 'గది', exampleMeaning: 'Room' },
      { char: 'ఘ', roman: 'gha', cue: 'aspirated gha', exampleWord: 'ఘటం', exampleMeaning: 'Pot' },
      { char: 'చ', roman: 'cha', cue: 'cha as in church', exampleWord: 'చలి', exampleMeaning: 'Cold' },
      { char: 'జ', roman: 'ja', cue: 'ja as in jug', exampleWord: 'జడ', exampleMeaning: 'Braid' },
      { char: 'ట', roman: 'ta (hard)', cue: 'retroflex ta', exampleWord: 'టమోటా', exampleMeaning: 'Tomato' },
      { char: 'త', roman: 'ta (soft)', cue: 'soft ta', exampleWord: 'తల', exampleMeaning: 'Head' },
      { char: 'ద', roman: 'da', cue: 'soft da', exampleWord: 'దండ', exampleMeaning: 'Garland' },
      { char: 'న', roman: 'na', cue: 'na as in nut', exampleWord: 'నగ', exampleMeaning: 'Jewel' },
      { char: 'ప', roman: 'pa', cue: 'pa as in pun', exampleWord: 'పలక', exampleMeaning: 'Slate' },
      { char: 'బ', roman: 'ba', cue: 'ba as in bun', exampleWord: 'బస్సు', exampleMeaning: 'Bus' },
      { char: 'భ', roman: 'bha', cue: 'aspirated bha', exampleWord: 'భవనం', exampleMeaning: 'Building' },
      { char: 'మ', roman: 'ma', cue: 'ma as in mug', exampleWord: 'మనసు', exampleMeaning: 'Mind' },
      { char: 'య', roman: 'ya', cue: 'ya as in yard', exampleWord: 'యంత్రం', exampleMeaning: 'Machine' },
      { char: 'ర', roman: 'ra', cue: 'ra as in run', exampleWord: 'రవి', exampleMeaning: 'Sun' },
      { char: 'ల', roman: 'la', cue: 'la as in luck', exampleWord: 'లత', exampleMeaning: 'Creeper' },
      { char: 'వ', roman: 'va', cue: 'va as in van', exampleWord: 'వల', exampleMeaning: 'Net' },
      { char: 'స', roman: 'sa', cue: 'sa as in sun', exampleWord: 'సంచి', exampleMeaning: 'Bag' },
      { char: 'హ', roman: 'ha', cue: 'ha as in hut', exampleWord: 'హంస', exampleMeaning: 'Swan' },
    ],
    matras: buildMatraBlends(
      [{ base: 'క', stem: 'k' }, { base: 'మ', stem: 'm' }, { base: 'న', stem: 'n' }, { base: 'ప', stem: 'p' }],
      [{ mark: 'ా', sound: 'aa', vowel: 'ఆ' }, { mark: 'ి', sound: 'i', vowel: 'ఇ' }, { mark: 'ీ', sound: 'ee', vowel: 'ఈ' }, { mark: 'ు', sound: 'u', vowel: 'ఉ' }, { mark: 'ె', sound: 'e', vowel: 'ఎ' }, { mark: 'ో', sound: 'oa', vowel: 'ఓ' }]
    ),
    smallWords: [
      { word: 'అమ్మ', pronunciation: 'amma', translation: 'Mother', parts: [{ char: 'అ', roman: 'a' }, { char: 'మ్మ', roman: 'mma' }], miniPhrase: 'అమ్మ ఇంట్లో ఉంది', miniTranslation: 'Mother is at home' },
      { word: 'ఆవు', pronunciation: 'aavu', translation: 'Cow', parts: [{ char: 'ఆ', roman: 'aa' }, { char: 'వు', roman: 'vu' }], miniPhrase: 'ఆవు పాలు ఇస్తుంది', miniTranslation: 'The cow gives milk' },
      { word: 'ఇల్లు', pronunciation: 'illu', translation: 'House', parts: [{ char: 'ఇ', roman: 'i' }, { char: 'ల్లు', roman: 'llu' }], miniPhrase: 'ఇది మా ఇల్లు', miniTranslation: 'This is our house' },
      { word: 'కలం', pronunciation: 'kalam', translation: 'Pen', parts: [{ char: 'క', roman: 'ka' }, { char: 'లం', roman: 'lam' }], miniPhrase: 'ఇది నా కలం', miniTranslation: 'This is my pen' },
      { word: 'తల', pronunciation: 'tala', translation: 'Head', parts: [{ char: 'త', roman: 'ta' }, { char: 'ల', roman: 'la' }], miniPhrase: 'తల పైకి ఎత్తు', miniTranslation: 'Lift your head' },
      { word: 'వల', pronunciation: 'vala', translation: 'Net', parts: [{ char: 'వ', roman: 'va' }, { char: 'ల', roman: 'la' }], miniPhrase: 'ఇది పెద్ద వల', miniTranslation: 'This is a big net' },
      { word: 'లత', pronunciation: 'lata', translation: 'Creeper', parts: [{ char: 'ల', roman: 'la' }, { char: 'త', roman: 'ta' }], miniPhrase: 'పచ్చని లత ఇది', miniTranslation: 'This is a green creeper' },
      { word: 'రవి', pronunciation: 'ravi', translation: 'Sun', parts: [{ char: 'ర', roman: 'ra' }, { char: 'వి', roman: 'vi' }], miniPhrase: 'రవి ఉదయించాడు', miniTranslation: 'The sun rose' },
      { word: 'పలక', pronunciation: 'palaka', translation: 'Slate', parts: [{ char: 'ప', roman: 'pa' }, { char: 'ల', roman: 'la' }, { char: 'క', roman: 'ka' }], miniPhrase: 'పలక మీద రాయి', miniTranslation: 'Write on the slate' },
      { word: 'నగ', pronunciation: 'naga', translation: 'Jewel', parts: [{ char: 'న', roman: 'na' }, { char: 'గ', roman: 'ga' }], miniPhrase: 'బంగారు నగ ఇది', miniTranslation: 'This is a gold jewel' },
      { word: 'ఊరు', pronunciation: 'ooru', translation: 'Village', parts: [{ char: 'ఊ', roman: 'oo' }, { char: 'రు', roman: 'ru' }], miniPhrase: 'మా ఊరు బాగుంది', miniTranslation: 'Our village is nice' },
      { word: 'గది', pronunciation: 'gadi', translation: 'Room', parts: [{ char: 'గ', roman: 'ga' }, { char: 'ది', roman: 'di' }], miniPhrase: 'ఇది నా గది', miniTranslation: 'This is my room' },
      { word: 'ఓడ', pronunciation: 'oada', translation: 'Ship', parts: [{ char: 'ఓ', roman: 'oa' }, { char: 'డ', roman: 'da' }], miniPhrase: 'సముద్రంలో ఓడ ఉంది', miniTranslation: 'There is a ship in the sea' },
      { word: 'చలి', pronunciation: 'chali', translation: 'Cold', parts: [{ char: 'చ', roman: 'cha' }, { char: 'లి', roman: 'li' }], miniPhrase: 'ఈరోజు చలి ఎక్కువ', miniTranslation: 'Today it is very cold' },
      { word: 'నది', pronunciation: 'nadi', translation: 'River', parts: [{ char: 'న', roman: 'na' }, { char: 'ది', roman: 'di' }], miniPhrase: 'పెద్ద నది ప్రవహిస్తుంది', miniTranslation: 'A big river flows' },
      { word: 'పని', pronunciation: 'pani', translation: 'Work', parts: [{ char: 'ప', roman: 'pa' }, { char: 'ని', roman: 'ni' }], miniPhrase: 'ఇది మంచి పని', miniTranslation: 'This is good work' },
      { word: 'జల', pronunciation: 'jala', translation: 'Water', parts: [{ char: 'జ', roman: 'ja' }, { char: 'ల', roman: 'la' }], miniPhrase: 'స్వచ్ఛమైన జల ఇది', miniTranslation: 'This is clean water' },
      { word: 'వనం', pronunciation: 'vanam', translation: 'Forest', parts: [{ char: 'వ', roman: 'va' }, { char: 'నం', roman: 'nam' }], miniPhrase: 'పచ్చని వనం అది', miniTranslation: 'That is a green forest' },
    ],
    miniPassages: [
      { passage: 'ఇది మా ఇల్లు. ఇంట్లో అమ్మ ఉంది. నా గదిలో కలం మరియు పలక ఉన్నాయి.', question: 'గదిలో ఏమున్నాయి?', options: ['కలం మరియు పలక', 'ఆవు మరియు వల', 'రవి మరియు లత', 'నగ మరియు ఊరు'], correctAnswer: 'కలం మరియు పలక', translation: 'This is our house. There is a pen and slate in my room.' },
      { passage: 'మా ఊరు దగ్గర పెద్ద నది ఉంది. ఉదయం రవి మెరుస్తాడు.', question: 'ఊరు దగ్గర ఏముంది?', options: ['పెద్ద నది', 'పెద్ద ఓడ', 'బంగారు నగ', 'కొత్త గది'], correctAnswer: 'పెద్ద నది', translation: 'Near our village there is a big river. The sun shines in the morning.' },
    ],
  },

  bn: {
    scriptName: 'Bengali Script (বাংলা বর্ণমালা)',
    vowels: [
      { char: 'অ', roman: 'o', cue: 'o as in hot', exampleWord: 'অলস', exampleMeaning: 'Lazy' },
      { char: 'আ', roman: 'aa', cue: 'aa as in father', exampleWord: 'আম', exampleMeaning: 'Mango' },
      { char: 'ই', roman: 'i', cue: 'i as in sit', exampleWord: 'ইট', exampleMeaning: 'Brick' },
      { char: 'ঈ', roman: 'ee', cue: 'ee as in see', exampleWord: 'ঈদ', exampleMeaning: 'Eid' },
      { char: 'উ', roman: 'u', cue: 'u as in put', exampleWord: 'উট', exampleMeaning: 'Camel' },
      { char: 'ঊ', roman: 'oo', cue: 'oo as in moon', exampleWord: 'ঊষা', exampleMeaning: 'Dawn' },
      { char: 'ঋ', roman: 'ri', cue: 'ri as in rishi', exampleWord: 'ঋতু', exampleMeaning: 'Season' },
      { char: 'এ', roman: 'e', cue: 'e as in they', exampleWord: 'এক', exampleMeaning: 'One' },
      { char: 'ঐ', roman: 'oi', cue: 'oi as in oil', exampleWord: 'ঐক্য', exampleMeaning: 'Unity' },
      { char: 'ও', roman: 'o (long)', cue: 'o as in go', exampleWord: 'ওল', exampleMeaning: 'Yam' },
      { char: 'ঔ', roman: 'ou', cue: 'ou as in out', exampleWord: 'ঔষধ', exampleMeaning: 'Medicine' },
    ],
    consonants: [
      { char: 'ক', roman: 'ko', cue: 'ko as in cup', exampleWord: 'কলম', exampleMeaning: 'Pen' },
      { char: 'খ', roman: 'kho', cue: 'aspirated kho', exampleWord: 'খাতা', exampleMeaning: 'Notebook' },
      { char: 'গ', roman: 'go', cue: 'go as in gum', exampleWord: 'গরু', exampleMeaning: 'Cow' },
      { char: 'ঘ', roman: 'gho', cue: 'aspirated gho', exampleWord: 'ঘর', exampleMeaning: 'House' },
      { char: 'চ', roman: 'cho', cue: 'cho as in church', exampleWord: 'চোখ', exampleMeaning: 'Eye' },
      { char: 'ছ', roman: 'chho', cue: 'aspirated chho', exampleWord: 'ছাতা', exampleMeaning: 'Umbrella' },
      { char: 'জ', roman: 'jo', cue: 'jo as in jug', exampleWord: 'জল', exampleMeaning: 'Water' },
      { char: 'ট', roman: 'to (hard)', cue: 'retroflex to', exampleWord: 'টাকা', exampleMeaning: 'Money' },
      { char: 'ত', roman: 'to (soft)', cue: 'soft dental to', exampleWord: 'তারা', exampleMeaning: 'Star' },
      { char: 'দ', roman: 'do', cue: 'soft do', exampleWord: 'দুধ', exampleMeaning: 'Milk' },
      { char: 'ন', roman: 'no', cue: 'no as in nut', exampleWord: 'নদী', exampleMeaning: 'River' },
      { char: 'প', roman: 'po', cue: 'po as in pun', exampleWord: 'পথ', exampleMeaning: 'Road' },
      { char: 'ফ', roman: 'pho', cue: 'pho as in fun', exampleWord: 'ফল', exampleMeaning: 'Fruit' },
      { char: 'ব', roman: 'bo', cue: 'bo as in bun', exampleWord: 'বই', exampleMeaning: 'Book' },
      { char: 'ভ', roman: 'bho', cue: 'aspirated bho', exampleWord: 'ভাত', exampleMeaning: 'Rice' },
      { char: 'ম', roman: 'mo', cue: 'mo as in mug', exampleWord: 'মন', exampleMeaning: 'Mind' },
      { char: 'র', roman: 'ro', cue: 'ro as in run', exampleWord: 'রস', exampleMeaning: 'Juice' },
      { char: 'ল', roman: 'lo', cue: 'lo as in luck', exampleWord: 'লাল', exampleMeaning: 'Red' },
      { char: 'স', roman: 'sho', cue: 'sho as in shop', exampleWord: 'সবুজ', exampleMeaning: 'Green' },
      { char: 'হ', roman: 'ho', cue: 'ho as in hut', exampleWord: 'হাত', exampleMeaning: 'Hand' },
    ],
    matras: buildMatraBlends(
      [{ base: 'ক', stem: 'k' }, { base: 'ম', stem: 'm' }, { base: 'ন', stem: 'n' }, { base: 'প', stem: 'p' }],
      [{ mark: 'া', sound: 'aa', vowel: 'আ' }, { mark: 'ি', sound: 'i', vowel: 'ই' }, { mark: 'ী', sound: 'ee', vowel: 'ঈ' }, { mark: 'ু', sound: 'u', vowel: 'উ' }, { mark: 'ে', sound: 'e', vowel: 'এ' }, { mark: 'ো', sound: 'o', vowel: 'ও' }]
    ),
    smallWords: [
      { word: 'জল', pronunciation: 'jol', translation: 'Water', parts: [{ char: 'জ', roman: 'jo' }, { char: 'ল', roman: 'lo' }], miniPhrase: 'জল দাও', miniTranslation: 'Give water' },
      { word: 'ঘর', pronunciation: 'ghor', translation: 'House', parts: [{ char: 'ঘ', roman: 'gho' }, { char: 'র', roman: 'ro' }], miniPhrase: 'এটি আমার ঘর', miniTranslation: 'This is my house' },
      { word: 'বই', pronunciation: 'boi', translation: 'Book', parts: [{ char: 'ব', roman: 'bo' }, { char: 'ই', roman: 'i' }], miniPhrase: 'নতুন বই পড়ো', miniTranslation: 'Read a new book' },
      { word: 'আম', pronunciation: 'aam', translation: 'Mango', parts: [{ char: 'আ', roman: 'aa' }, { char: 'ম', roman: 'mo' }], miniPhrase: 'মিষ্টি আম খাও', miniTranslation: 'Eat sweet mango' },
      { word: 'ফল', pronunciation: 'phol', translation: 'Fruit', parts: [{ char: 'ফ', roman: 'pho' }, { char: 'ল', roman: 'lo' }], miniPhrase: 'তাজা ফল আনো', miniTranslation: 'Bring fresh fruit' },
      { word: 'এক', pronunciation: 'ek', translation: 'One', parts: [{ char: 'এ', roman: 'e' }, { char: 'ক', roman: 'ko' }], miniPhrase: 'এক কাপ জল', miniTranslation: 'One cup of water' },
      { word: 'মন', pronunciation: 'mon', translation: 'Mind', parts: [{ char: 'ম', roman: 'mo' }, { char: 'ন', roman: 'no' }], miniPhrase: 'মন ভালো আছে', miniTranslation: 'The mind is happy' },
      { word: 'পথ', pronunciation: 'poth', translation: 'Path', parts: [{ char: 'প', roman: 'po' }, { char: 'থ', roman: 'tho' }], miniPhrase: 'সোজা পথ এটি', miniTranslation: 'This is a straight path' },
      { word: 'উট', pronunciation: 'ut', translation: 'Camel', parts: [{ char: 'উ', roman: 'u' }, { char: 'ট', roman: 'to' }], miniPhrase: 'বড় উট চলে', miniTranslation: 'The big camel walks' },
      { word: 'কলম', pronunciation: 'kolom', translation: 'Pen', parts: [{ char: 'ক', roman: 'ko' }, { char: 'ল', roman: 'lo' }, { char: 'ম', roman: 'mo' }], miniPhrase: 'আমার কলম দাও', miniTranslation: 'Give my pen' },
      { word: 'নদী', pronunciation: 'nodi', translation: 'River', parts: [{ char: 'ন', roman: 'no' }, { char: 'দী', roman: 'dee' }], miniPhrase: 'বড় নদী বয়ে', miniTranslation: 'A big river flows' },
      { word: 'লাল', pronunciation: 'laal', translation: 'Red', parts: [{ char: 'লা', roman: 'laa' }, { char: 'ল', roman: 'lo' }], miniPhrase: 'লাল ফল এটি', miniTranslation: 'This is a red fruit' },
      { word: 'হাত', pronunciation: 'haat', translation: 'Hand', parts: [{ char: 'হা', roman: 'haa' }, { char: 'ত', roman: 'to' }], miniPhrase: 'হাত পরিষ্কার করো', miniTranslation: 'Clean your hands' },
      { word: 'ভাত', pronunciation: 'bhaat', translation: 'Rice', parts: [{ char: 'ভা', roman: 'bhaa' }, { char: 'ত', roman: 'to' }], miniPhrase: 'গরম ভাত খাও', miniTranslation: 'Eat hot rice' },
      { word: 'দুধ', pronunciation: 'dudh', translation: 'Milk', parts: [{ char: 'দু', roman: 'du' }, { char: 'ধ', roman: 'dho' }], miniPhrase: 'গরম দুধ পান করো', miniTranslation: 'Drink warm milk' },
      { word: 'চোখ', pronunciation: 'chokh', translation: 'Eye', parts: [{ char: 'চো', roman: 'cho' }, { char: 'খ', roman: 'kho' }], miniPhrase: 'দুটি চোখ আছে', miniTranslation: 'There are two eyes' },
      { word: 'রস', pronunciation: 'rosh', translation: 'Juice', parts: [{ char: 'র', roman: 'ro' }, { char: 'স', roman: 'sho' }], miniPhrase: 'ফলের রস মিষ্টি', miniTranslation: 'Fruit juice is sweet' },
      { word: 'বন', pronunciation: 'bon', translation: 'Forest', parts: [{ char: 'ব', roman: 'bo' }, { char: 'ন', roman: 'no' }], miniPhrase: 'সবুজ বন এটি', miniTranslation: 'This is a green forest' },
    ],
    miniPassages: [
      { passage: 'এটি আমার ঘর। ঘরে বই এবং কলম আছে। টেবিলে মিষ্টি আম ও জল আছে।', question: 'ঘরে কী আছে?', options: ['বই এবং কলম', 'উট এবং নদী', 'পথ এবং লাল', 'মন এবং এক'], correctAnswer: 'বই এবং কলম', translation: 'There is a book and a pen in the house.' },
      { passage: 'বনের পাশে বড় নদী আছে। আমি গরম ভাত এবং দুধ খেয়েছি।', question: 'বনের পাশে কী আছে?', options: ['বড় নদী', 'লাল বই', 'নতুন কলম', 'ছোট উট'], correctAnswer: 'বড় নদী', translation: 'There is a big river next to the forest.' },
    ],
  },

  pa: {
    scriptName: 'Gurmukhi Script (ਗੁਰਮੁਖੀ)',
    vowels: [
      { char: 'ਅ', roman: 'a', cue: 'a as in America (aara)', exampleWord: 'ਅੰਬ', exampleMeaning: 'Mango' },
      { char: 'ਆ', roman: 'aa', cue: 'aa as in father', exampleWord: 'ਆਮ', exampleMeaning: 'Common' },
      { char: 'ਇ', roman: 'i', cue: 'i as in sit', exampleWord: 'ਇੱਕ', exampleMeaning: 'One' },
      { char: 'ਈ', roman: 'ee', cue: 'ee as in see', exampleWord: 'ਈਦ', exampleMeaning: 'Eid' },
      { char: 'ਉ', roman: 'u', cue: 'u as in put', exampleWord: 'ਉੱਠ', exampleMeaning: 'Get up' },
      { char: 'ਊ', roman: 'oo', cue: 'oo as in moon', exampleWord: 'ਊਠ', exampleMeaning: 'Camel' },
      { char: 'ਏ', roman: 'e', cue: 'e as in they', exampleWord: 'ਏਕਤਾ', exampleMeaning: 'Unity' },
      { char: 'ਐ', roman: 'ai', cue: 'ai as in air', exampleWord: 'ਐਨਕ', exampleMeaning: 'Glasses' },
      { char: 'ਓ', roman: 'o', cue: 'o as in go', exampleWord: 'ਓਸ', exampleMeaning: 'Dew' },
      { char: 'ਔ', roman: 'au', cue: 'au as in out', exampleWord: 'ਔਰਤ', exampleMeaning: 'Woman' },
      { char: 'ੳ', roman: 'oora', cue: 'vowel carrier oora', exampleWord: 'ਊਠ', exampleMeaning: 'Camel' },
      { char: 'ੲ', roman: 'eeri', cue: 'vowel carrier eeri', exampleWord: 'ਇੱਟ', exampleMeaning: 'Brick' },
    ],
    consonants: [
      { char: 'ਸ', roman: 'sa', cue: 'sa (sassa)', exampleWord: 'ਸੱਚ', exampleMeaning: 'Truth' },
      { char: 'ਹ', roman: 'ha', cue: 'ha (haaha)', exampleWord: 'ਹੱਥ', exampleMeaning: 'Hand' },
      { char: 'ਕ', roman: 'ka', cue: 'ka (kakka)', exampleWord: 'ਕਲਮ', exampleMeaning: 'Pen' },
      { char: 'ਖ', roman: 'kha', cue: 'kha (khakha)', exampleWord: 'ਖ਼ਤ', exampleMeaning: 'Letter' },
      { char: 'ਗ', roman: 'ga', cue: 'ga (gagga)', exampleWord: 'ਗਰਮ', exampleMeaning: 'Hot' },
      { char: 'ਘ', roman: 'gha', cue: 'gha (ghagha)', exampleWord: 'ਘਰ', exampleMeaning: 'House' },
      { char: 'ਚ', roman: 'cha', cue: 'cha (chacha)', exampleWord: 'ਚੱਲ', exampleMeaning: 'Walk' },
      { char: 'ਜ', roman: 'ja', cue: 'ja (jajja)', exampleWord: 'ਜਲ', exampleMeaning: 'Water' },
      { char: 'ਟ', roman: 'ta (hard)', cue: 'retroflex ta', exampleWord: 'ਟੱਬ', exampleMeaning: 'Tub' },
      { char: 'ਤ', roman: 'ta (soft)', cue: 'soft dental ta', exampleWord: 'ਤਾਰਾ', exampleMeaning: 'Star' },
      { char: 'ਦ', roman: 'da', cue: 'da (dadda)', exampleWord: 'ਦਸ', exampleMeaning: 'Ten' },
      { char: 'ਨ', roman: 'na', cue: 'na (nanna)', exampleWord: 'ਨਲ', exampleMeaning: 'Tap' },
      { char: 'ਪ', roman: 'pa', cue: 'pa (pappa)', exampleWord: 'ਪਲ', exampleMeaning: 'Moment' },
      { char: 'ਫ', roman: 'pha', cue: 'pha (phapha)', exampleWord: 'ਫਲ', exampleMeaning: 'Fruit' },
      { char: 'ਬ', roman: 'ba', cue: 'ba (babba)', exampleWord: 'ਬੱਸ', exampleMeaning: 'Bus' },
      { char: 'ਮ', roman: 'ma', cue: 'ma (mamma)', exampleWord: 'ਮਨ', exampleMeaning: 'Mind' },
      { char: 'ਰ', roman: 'ra', cue: 'ra (raara)', exampleWord: 'ਰਸ', exampleMeaning: 'Juice' },
      { char: 'ਲ', roman: 'la', cue: 'la (lalla)', exampleWord: 'ਲਾਲ', exampleMeaning: 'Red' },
      { char: 'ਵ', roman: 'va', cue: 'va (vaava)', exampleWord: 'ਵਣ', exampleMeaning: 'Forest' },
    ],
    matras: buildMatraBlends(
      [{ base: 'ਕ', stem: 'k' }, { base: 'ਮ', stem: 'm' }, { base: 'ਨ', stem: 'n' }, { base: 'ਪ', stem: 'p' }],
      [{ mark: 'ਾ', sound: 'aa', vowel: 'ਆ' }, { mark: 'ਿ', sound: 'i', vowel: 'ਇ' }, { mark: 'ੀ', sound: 'ee', vowel: 'ਈ' }, { mark: 'ੁ', sound: 'u', vowel: 'ਉ' }, { mark: 'ੇ', sound: 'e', vowel: 'ਏ' }, { mark: 'ੋ', sound: 'o', vowel: 'ਓ' }]
    ),
    smallWords: [
      { word: 'ਘਰ', pronunciation: 'ghar', translation: 'House', parts: [{ char: 'ਘ', roman: 'gha' }, { char: 'ਰ', roman: 'ra' }], miniPhrase: 'ਇਹ ਮੇਰਾ ਘਰ ਹੈ', miniTranslation: 'This is my house' },
      { word: 'ਜਲ', pronunciation: 'jal', translation: 'Water', parts: [{ char: 'ਜ', roman: 'ja' }, { char: 'ਲ', roman: 'la' }], miniPhrase: 'ਜਲ ਲਿਆਓ', miniTranslation: 'Bring water' },
      { word: 'ਫਲ', pronunciation: 'phal', translation: 'Fruit', parts: [{ char: 'ਫ', roman: 'pha' }, { char: 'ਲ', roman: 'la' }], miniPhrase: 'ਮਿੱਠਾ ਫਲ ਖਾਓ', miniTranslation: 'Eat sweet fruit' },
      { word: 'ਬੱਸ', pronunciation: 'bas', translation: 'Bus', parts: [{ char: 'ਬ', roman: 'ba' }, { char: 'ੱਸ', roman: 'ss' }], miniPhrase: 'ਬੱਸ ਆ ਗਈ', miniTranslation: 'The bus arrived' },
      { word: 'ਮਨ', pronunciation: 'man', translation: 'Mind', parts: [{ char: 'ਮ', roman: 'ma' }, { char: 'ਨ', roman: 'na' }], miniPhrase: 'ਮਨ ਖੁਸ਼ ਹੈ', miniTranslation: 'The mind is happy' },
      { word: 'ਰਸ', pronunciation: 'ras', translation: 'Juice', parts: [{ char: 'ਰ', roman: 'ra' }, { char: 'ਸ', roman: 'sa' }], miniPhrase: 'ਫਲ ਦਾ ਰਸ', miniTranslation: 'Fruit juice' },
      { word: 'ਨਲ', pronunciation: 'nal', translation: 'Tap', parts: [{ char: 'ਨ', roman: 'na' }, { char: 'ਲ', roman: 'la' }], miniPhrase: 'ਨਲ ਤੋਂ ਜਲ', miniTranslation: 'Water from the tap' },
      { word: 'ਇੱਕ', pronunciation: 'ikk', translation: 'One', parts: [{ char: 'ਇ', roman: 'i' }, { char: 'ੱਕ', roman: 'kk' }], miniPhrase: 'ਇੱਕ ਫਲ ਦਿਓ', miniTranslation: 'Give one fruit' },
      { word: 'ਊਠ', pronunciation: 'ooth', translation: 'Camel', parts: [{ char: 'ਊ', roman: 'oo' }, { char: 'ਠ', roman: 'tha' }], miniPhrase: 'ਵੱਡਾ ਊਠ ਹੈ', miniTranslation: 'It is a big camel' },
      { word: 'ਕਲਮ', pronunciation: 'kalam', translation: 'Pen', parts: [{ char: 'ਕ', roman: 'ka' }, { char: 'ਲ', roman: 'la' }, { char: 'ਮ', roman: 'ma' }], miniPhrase: 'ਮੇਰੀ ਕਲਮ ਲਿਆਓ', miniTranslation: 'Bring my pen' },
      { word: 'ਗਰਮ', pronunciation: 'garam', translation: 'Hot', parts: [{ char: 'ਗ', roman: 'ga' }, { char: 'ਰ', roman: 'ra' }, { char: 'ਮ', roman: 'ma' }], miniPhrase: 'ਗਰਮ ਚਾਹ ਲਿਆਓ', miniTranslation: 'Bring hot tea' },
      { word: 'ਨਮਕ', pronunciation: 'namak', translation: 'Salt', parts: [{ char: 'ਨ', roman: 'na' }, { char: 'ਮ', roman: 'ma' }, { char: 'ਕ', roman: 'ka' }], miniPhrase: 'ਥੋੜ੍ਹਾ ਨਮਕ ਦਿਓ', miniTranslation: 'Give a little salt' },
      { word: 'ਦਸ', pronunciation: 'das', translation: 'Ten', parts: [{ char: 'ਦ', roman: 'da' }, { char: 'ਸ', roman: 'sa' }], miniPhrase: 'ਦਸ ਕਦਮ ਚੱਲੋ', miniTranslation: 'Walk ten steps' },
      { word: 'ਸੱਚ', pronunciation: 'sach', translation: 'Truth', parts: [{ char: 'ਸ', roman: 'sa' }, { char: 'ੱਚ', roman: 'ch' }], miniPhrase: 'ਹਮੇਸ਼ਾ ਸੱਚ ਬੋਲੋ', miniTranslation: 'Always speak the truth' },
      { word: 'ਹੱਥ', pronunciation: 'hath', translation: 'Hand', parts: [{ char: 'ਹ', roman: 'ha' }, { char: 'ੱਥ', roman: 'th' }], miniPhrase: 'ਹੱਥ ਸਾਫ਼ ਕਰੋ', miniTranslation: 'Clean your hands' },
      { word: 'ਲਾਲ', pronunciation: 'laal', translation: 'Red', parts: [{ char: 'ਲਾ', roman: 'laa' }, { char: 'ਲ', roman: 'la' }], miniPhrase: 'ਲਾਲ ਫਲ ਖਾਓ', miniTranslation: 'Eat red fruit' },
      { word: 'ਕਮਲ', pronunciation: 'kamal', translation: 'Lotus', parts: [{ char: 'ਕ', roman: 'ka' }, { char: 'ਮ', roman: 'ma' }, { char: 'ਲ', roman: 'la' }], miniPhrase: 'ਜਲ ਵਿੱਚ ਕਮਲ', miniTranslation: 'Lotus in water' },
      { word: 'ਤਾਰਾ', pronunciation: 'taara', translation: 'Star', parts: [{ char: 'ਤਾ', roman: 'taa' }, { char: 'ਰਾ', roman: 'raa' }], miniPhrase: 'ਚਮਕਦਾ ਤਾਰਾ ਦੇਖੋ', miniTranslation: 'See the shining star' },
    ],
    miniPassages: [
      { passage: 'ਇਹ ਮੇਰਾ ਘਰ ਹੈ। ਘਰ ਵਿੱਚ ਫਲ ਅਤੇ ਜਲ ਹਨ। ਮੇਜ਼ ਉੱਤੇ ਇੱਕ ਕਲਮ ਹੈ।', question: 'ਘਰ ਵਿੱਚ ਕੀ ਹਨ?', options: ['ਫਲ ਅਤੇ ਜਲ', 'ਬੱਸ ਅਤੇ ਊਠ', 'ਨਮਕ ਅਤੇ ਨਲ', 'ਗਰਮ ਅਤੇ ਮਨ'], correctAnswer: 'ਫਲ ਅਤੇ ਜਲ', translation: 'There is fruit and water in the house.' },
      { passage: 'ਅਸੀਂ ਬੱਸ ਰਾਹੀਂ ਆਏ। ਰਾਤ ਨੂੰ ਅਸਮਾਨ ਵਿੱਚ ਲਾਲ ਤਾਰਾ ਚਮਕਦਾ ਹੈ।', question: 'ਅਸਮਾਨ ਵਿੱਚ ਕੀ ਚਮਕਦਾ ਹੈ?', options: ['ਤਾਰਾ', 'ਕਲਮ', 'ਨਲ', 'ਊਠ'], correctAnswer: 'ਤਾਰਾ', translation: 'A star shines in the night sky.' },
    ],
  },

  gu: {
    scriptName: 'Gujarati Script (ગુજરાતી કક્કો)',
    vowels: [
      { char: 'અ', roman: 'a', cue: 'a as in America', exampleWord: 'અનાજ', exampleMeaning: 'Grain' },
      { char: 'આ', roman: 'aa', cue: 'aa as in father', exampleWord: 'આગ', exampleMeaning: 'Fire' },
      { char: 'ઇ', roman: 'i', cue: 'i as in sit', exampleWord: 'ઇમારત', exampleMeaning: 'Building' },
      { char: 'ઈ', roman: 'ee', cue: 'ee as in see', exampleWord: 'ઈંટ', exampleMeaning: 'Brick' },
      { char: 'ઉ', roman: 'u', cue: 'u as in put', exampleWord: 'ઉંદર', exampleMeaning: 'Mouse' },
      { char: 'ઊ', roman: 'oo', cue: 'oo as in moon', exampleWord: 'ઊંટ', exampleMeaning: 'Camel' },
      { char: 'ઋ', roman: 'ru', cue: 'ru as in rushi', exampleWord: 'ઋષિ', exampleMeaning: 'Sage' },
      { char: 'એ', roman: 'e', cue: 'e as in they', exampleWord: 'એક', exampleMeaning: 'One' },
      { char: 'ઐ', roman: 'ai', cue: 'ai as in air', exampleWord: 'ઐરાવત', exampleMeaning: 'Elephant' },
      { char: 'ઓ', roman: 'o', cue: 'o as in go', exampleWord: 'ઓસ', exampleMeaning: 'Dew' },
      { char: 'ઔ', roman: 'au', cue: 'au as in out', exampleWord: 'ઔષધ', exampleMeaning: 'Medicine' },
      { char: 'અં', roman: 'am', cue: 'nasal am', exampleWord: 'અંક', exampleMeaning: 'Number' },
    ],
    consonants: [
      { char: 'ક', roman: 'ka', cue: 'ka as in cup', exampleWord: 'કમળ', exampleMeaning: 'Lotus' },
      { char: 'ખ', roman: 'kha', cue: 'aspirated kha', exampleWord: 'ખલ', exampleMeaning: 'Mortar' },
      { char: 'ગ', roman: 'ga', cue: 'ga as in gum', exampleWord: 'ગરમ', exampleMeaning: 'Hot' },
      { char: 'ઘ', roman: 'gha', cue: 'aspirated gha', exampleWord: 'ઘર', exampleMeaning: 'House' },
      { char: 'ચ', roman: 'cha', cue: 'cha as in church', exampleWord: 'ચકલી', exampleMeaning: 'Sparrow' },
      { char: 'જ', roman: 'ja', cue: 'ja as in jug', exampleWord: 'જળ', exampleMeaning: 'Water' },
      { char: 'ટ', roman: 'ta (hard)', cue: 'retroflex ta', exampleWord: 'ટપાલ', exampleMeaning: 'Mail' },
      { char: 'ત', roman: 'ta (soft)', cue: 'soft dental ta', exampleWord: 'તળાવ', exampleMeaning: 'Lake' },
      { char: 'દ', roman: 'da', cue: 'soft da', exampleWord: 'દસ', exampleMeaning: 'Ten' },
      { char: 'ન', roman: 'na', cue: 'na as in nut', exampleWord: 'નળ', exampleMeaning: 'Tap' },
      { char: 'પ', roman: 'pa', cue: 'pa as in pun', exampleWord: 'પગ', exampleMeaning: 'Foot' },
      { char: 'ફ', roman: 'pha', cue: 'pha as in fun', exampleWord: 'ફળ', exampleMeaning: 'Fruit' },
      { char: 'બ', roman: 'ba', cue: 'ba as in bun', exampleWord: 'બસ', exampleMeaning: 'Bus' },
      { char: 'મ', roman: 'ma', cue: 'ma as in mug', exampleWord: 'મન', exampleMeaning: 'Mind' },
      { char: 'ર', roman: 'ra', cue: 'ra as in run', exampleWord: 'રસ', exampleMeaning: 'Juice' },
      { char: 'લ', roman: 'la', cue: 'la as in luck', exampleWord: 'લાલ', exampleMeaning: 'Red' },
      { char: 'વ', roman: 'va', cue: 'va as in van', exampleWord: 'વન', exampleMeaning: 'Forest' },
      { char: 'સ', roman: 'sa', cue: 'sa as in sun', exampleWord: 'સસલું', exampleMeaning: 'Rabbit' },
      { char: 'હ', roman: 'ha', cue: 'ha as in hut', exampleWord: 'હાથ', exampleMeaning: 'Hand' },
      { char: 'ળ', roman: 'La', cue: 'retroflex Gujarati ળ', exampleWord: 'ફળ', exampleMeaning: 'Fruit' },
    ],
    matras: buildMatraBlends(
      [{ base: 'ક', stem: 'k' }, { base: 'મ', stem: 'm' }, { base: 'ન', stem: 'n' }, { base: 'પ', stem: 'p' }],
      [{ mark: 'ા', sound: 'aa', vowel: 'આ' }, { mark: 'િ', sound: 'i', vowel: 'ઇ' }, { mark: 'ી', sound: 'ee', vowel: 'ઈ' }, { mark: 'ુ', sound: 'u', vowel: 'ઉ' }, { mark: 'ે', sound: 'e', vowel: 'એ' }, { mark: 'ો', sound: 'o', vowel: 'ઓ' }]
    ),
    smallWords: [
      { word: 'ઘર', pronunciation: 'ghar', translation: 'House', parts: [{ char: 'ઘ', roman: 'gha' }, { char: 'ર', roman: 'ra' }], miniPhrase: 'આ મારું ઘર છે', miniTranslation: 'This is my house' },
      { word: 'જળ', pronunciation: 'jal', translation: 'Water', parts: [{ char: 'જ', roman: 'ja' }, { char: 'ળ', roman: 'la' }], miniPhrase: 'જળ લાવો', miniTranslation: 'Bring water' },
      { word: 'ફળ', pronunciation: 'phal', translation: 'Fruit', parts: [{ char: 'ફ', roman: 'pha' }, { char: 'ળ', roman: 'la' }], miniPhrase: 'મીઠું ફળ ખાઓ', miniTranslation: 'Eat sweet fruit' },
      { word: 'નળ', pronunciation: 'nal', translation: 'Tap', parts: [{ char: 'ન', roman: 'na' }, { char: 'ળ', roman: 'la' }], miniPhrase: 'નળ ચાલુ કરો', miniTranslation: 'Turn on the tap' },
      { word: 'બસ', pronunciation: 'bas', translation: 'Bus', parts: [{ char: 'બ', roman: 'ba' }, { char: 'સ', roman: 'sa' }], miniPhrase: 'બસ આવી ગઈ', miniTranslation: 'The bus arrived' },
      { word: 'મન', pronunciation: 'man', translation: 'Mind', parts: [{ char: 'મ', roman: 'ma' }, { char: 'ન', roman: 'na' }], miniPhrase: 'મન ખુશ છે', miniTranslation: 'The mind is happy' },
      { word: 'વન', pronunciation: 'van', translation: 'Forest', parts: [{ char: 'વ', roman: 'va' }, { char: 'ન', roman: 'na' }], miniPhrase: 'મોટું વન છે', miniTranslation: 'It is a big forest' },
      { word: 'રસ', pronunciation: 'ras', translation: 'Juice', parts: [{ char: 'ર', roman: 'ra' }, { char: 'સ', roman: 'sa' }], miniPhrase: 'કેરીનો રસ પીઓ', miniTranslation: 'Drink mango juice' },
      { word: 'એક', pronunciation: 'ek', translation: 'One', parts: [{ char: 'એ', roman: 'e' }, { char: 'ક', roman: 'ka' }], miniPhrase: 'એક ફળ આપો', miniTranslation: 'Give one fruit' },
      { word: 'પગ', pronunciation: 'pag', translation: 'Foot', parts: [{ char: 'પ', roman: 'pa' }, { char: 'ગ', roman: 'ga' }], miniPhrase: 'પગ ધોઈ લો', miniTranslation: 'Wash your feet' },
      { word: 'કમળ', pronunciation: 'kamal', translation: 'Lotus', parts: [{ char: 'ક', roman: 'ka' }, { char: 'મ', roman: 'ma' }, { char: 'ળ', roman: 'la' }], miniPhrase: 'જળમાં કમળ છે', miniTranslation: 'Lotus is in water' },
      { word: 'ગરમ', pronunciation: 'garam', translation: 'Hot', parts: [{ char: 'ગ', roman: 'ga' }, { char: 'ર', roman: 'ra' }, { char: 'મ', roman: 'ma' }], miniPhrase: 'ગરમ ચા લાવો', miniTranslation: 'Bring hot tea' },
      { word: 'દસ', pronunciation: 'das', translation: 'Ten', parts: [{ char: 'દ', roman: 'da' }, { char: 'સ', roman: 'sa' }], miniPhrase: 'દસ પગલાં ચાલો', miniTranslation: 'Walk ten steps' },
      { word: 'હાથ', pronunciation: 'haath', translation: 'Hand', parts: [{ char: 'હા', roman: 'haa' }, { char: 'થ', roman: 'tha' }], miniPhrase: 'હાથ ધોઈ લો', miniTranslation: 'Wash your hands' },
      { word: 'લાલ', pronunciation: 'laal', translation: 'Red', parts: [{ char: 'લા', roman: 'laa' }, { char: 'લ', roman: 'la' }], miniPhrase: 'લાલ ફળ મીઠું', miniTranslation: 'The red fruit is sweet' },
      { word: 'કલમ', pronunciation: 'kalam', translation: 'Pen', parts: [{ char: 'ક', roman: 'ka' }, { char: 'લ', roman: 'la' }, { char: 'મ', roman: 'ma' }], miniPhrase: 'મારી કલમ આપો', miniTranslation: 'Give my pen' },
      { word: 'નમક', pronunciation: 'namak', translation: 'Salt', parts: [{ char: 'ન', roman: 'na' }, { char: 'મ', roman: 'ma' }, { char: 'ક', roman: 'ka' }], miniPhrase: 'થોડું નમક આપો', miniTranslation: 'Give a little salt' },
      { word: 'આગ', pronunciation: 'aag', translation: 'Fire', parts: [{ char: 'આ', roman: 'aa' }, { char: 'ગ', roman: 'ga' }], miniPhrase: 'આગ ગરમ છે', miniTranslation: 'Fire is hot' },
    ],
    miniPassages: [
      { passage: 'આ મારું ઘર છે. ઘરમાં મીઠું ફળ અને રસ છે. બહાર એક કમળ છે.', question: 'ઘરમાં શું છે?', options: ['ફળ અને રસ', 'બસ અને વન', 'નળ અને પગ', 'મન અને ગરમ'], correctAnswer: 'ફળ અને રસ', translation: 'There is sweet fruit and juice in the house.' },
      { passage: 'અમે બસમાં બેસીને વન ગયા. ત્યાં જળમાં સુંદર કમળ હતું.', question: 'જળમાં શું હતું?', options: ['સુંદર કમળ', 'ગરમ આગ', 'નવી કલમ', 'લાલ બસ'], correctAnswer: 'સુંદર કમળ', translation: 'There was a beautiful lotus in the water.' },
    ],
  },
}

// ── Localized Script Prompt Templates (8 Indian Languages) ───────────────────
const SCRIPT_PROMPTS = {
  char_to_sound: {
    en: (char) => `Which sound does "${char}" make?`,
    hi: (char) => `"${char}" अक्षर की ध्वनि क्या है?`,
    mr: (char) => `"${char}" अक्षराचा उच्चार काय आहे?`,
    ta: (char) => `"${char}" எழுத்தின் ஒலி என்ன?`,
    te: (char) => `"${char}" అక్షరం యొక్క శబ్దం ఏమిటి?`,
    bn: (char) => `"${char}" অক্ষরের উচ্চারণ কী?`,
    pa: (char) => `"${char}" ਅੱਖਰ ਦੀ ਆਵਾਜ਼ ਕੀ ਹੈ?`,
    gu: (char) => `"${char}" અક્ષરનો ઉચ્ચાર શું છે?`,
  },
  sound_to_char: {
    en: (sound) => `Tap the letter for the sound "${sound}"`,
    hi: (sound) => `"${sound}" ध्वनि के लिए सही अक्षर चुनें`,
    mr: (sound) => `"${sound}" उच्चारासाठी योग्य अक्षर निवडा`,
    ta: (sound) => `"${sound}" ஒலிக்கான எழுத்தைத் தேர்ந்தெடுக்கவும்`,
    te: (sound) => `"${sound}" శబ్దానికి సరైన అక్షరాన్ని ఎంచుకోండి`,
    bn: (sound) => `"${sound}" উচ্চারণের সঠিক অক্ষরটি বেছে নিন`,
    pa: (sound) => `"${sound}" ਆਵਾਜ਼ ਲਈ ਸਹੀ ਅੱਖਰ ਚੁਣੋ`,
    gu: (sound) => `"${sound}" ઉચ્ચાર માટે સાચો અક્ષર પસંદ કરો`,
  },
  matra_blend: {
    en: (char) => `Blend the consonant + vowel sign: how do you read "${char}"?`,
    hi: (char) => `व्यंजन और मात्रा मिलाएँ: "${char}" को कैसे पढ़ेंगे?`,
    mr: (char) => `व्यंजन आणि मात्रा जोडा: "${char}" चा उच्चार काय?`,
    ta: (char) => `மெய்யும் உயிரும் சேர்க்கவும்: "${char}" என்பதை எப்படிப் படிப்பீர்கள்?`,
    te: (char) => `హల్లు మరియు గుణింతం కలపండి: "${char}" ను ఎలా చదువుతారు?`,
    bn: (char) => `ব্যঞ্জন ও কার-চিহ্ন মেলান: "${char}" কীভাবে পড়বেন?`,
    pa: (char) => `ਵਿਅੰਜਨ ਅਤੇ ਮਾਤਰਾ ਮਿਲਾਓ: "${char}" ਨੂੰ ਕਿਵੇਂ ਪੜ੍ਹੋਗੇ?`,
    gu: (char) => `વ્યંજન અને માત્રા જોડો: "${char}" કેવી રીતે વાંચશો?`,
  },
  listen_letter: {
    en: () => 'Listen and tap the character you hear',
    hi: () => 'सुनें और सुने गए अक्षर पर टैप करें',
    mr: () => 'ऐका आणि ऐकलेले अक्षर निवडा',
    ta: () => 'கேட்டு நீங்கள் கேட்கும் எழுத்தைத் தட்டவும்',
    te: () => 'విని మీరు విన్న అక్షరాన్ని ఎంచుకోండి',
    bn: () => 'শুনুন এবং যে অক্ষরটি শুনলেন সেটি বেছে নিন',
    pa: () => 'ਸੁਣੋ ਅਤੇ ਸੁਣੇ ਗਏ ਅੱਖਰ ਨੂੰ ਚੁਣੋ',
    gu: () => 'સાંભળો અને સાંભળેલો અક્ષર પસંદ કરો',
  },
  match_letters: {
    en: () => 'Match each character with its sound',
    hi: () => 'प्रत्येक अक्षर को उसकी ध्वनि से मिलाएं',
    mr: () => 'प्रत्येक अक्षराची त्याच्या उच्चाराशी जोडी लावा',
    ta: () => 'ஒவ்வொரு எழுத்தையும் அதன் ஒலியுடன் பொருத்துங்கள்',
    te: () => 'ప్రతి అక్షరాన్ని దాని శబ్దంతో సరిపోల్చండి',
    bn: () => 'প্রতিটি অক্ষরকে তার উচ্চারণের সাথে মিলান',
    pa: () => 'ਹਰ ਅੱਖਰ ਨੂੰ ਉਸਦੀ ਆਵਾਜ਼ ਨਾਲ ਮਿਲਾਓ',
    gu: () => 'દરેક અક્ષરને તેના ઉચ્ચાર સાથે જોડો',
  },
  speak_letter: {
    en: (char, sound) => `Tap the mic and say "${char}" (${sound})`,
    hi: (char, sound) => `माइक दबाएं और "${char}" (${sound}) बोलें`,
    mr: (char, sound) => `माईक दाबा आणि "${char}" (${sound}) बोला`,
    ta: (char, sound) => `மைக்கை அழுத்தி "${char}" (${sound}) என சொல்லவும்`,
    te: (char, sound) => `మైక్ నొక్కి "${char}" (${sound}) అని చెప్పండి`,
    bn: (char, sound) => `মাইকে চাপ দিন এবং "${char}" (${sound}) বলুন`,
    pa: (char, sound) => `ਮਾਈਕ ਦਬਾਓ ਅਤੇ "${char}" (${sound}) ਬੋਲੋ`,
    gu: (char, sound) => `માઇક દબાવો અને "${char}" (${sound}) બોલો`,
  },
  anchor_word: {
    en: (word, meaning) => `Which letter starts the word "${word}" (${meaning})?`,
    hi: (word, meaning) => `"${word}" (${meaning}) शब्द किस अक्षर से शुरू होता है?`,
    mr: (word, meaning) => `"${word}" (${meaning}) हा शब्द कोणत्या अक्षराने सुरू होतो?`,
    ta: (word, meaning) => `"${word}" (${meaning}) என்ற சொல் எந்த எழுத்தில் தொடங்குகிறது?`,
    te: (word, meaning) => `"${word}" (${meaning}) అనే పదం ఏ అక్షరంతో మొదలవుతుంది?`,
    bn: (word, meaning) => `"${word}" (${meaning}) শব্দটি কোন অক্ষর দিয়ে শুরু হয়?`,
    pa: (word, meaning) => `"${word}" (${meaning}) ਸ਼ਬਦ ਕਿਸ ਅੱਖਰ ਨਾਲ ਸ਼ੁਰੂ ਹੁੰਦਾ ਹੈ?`,
    gu: (word, meaning) => `"${word}" (${meaning}) શબ્દ કયા અક્ષરથી શરૂ થાય છે?`,
  },
  word_decode: {
    en: (word) => `Read the letters together: what does "${word}" mean?`,
    hi: (word) => `अक्षरों को मिलाकर पढ़ें: "${word}" का अर्थ क्या है?`,
    mr: (word) => `अक्षरे एकत्र वाचा: "${word}" चा अर्थ काय आहे?`,
    ta: (word) => `எழுத்துகளைச் சேர்த்துப் படியுங்கள்: "${word}" என்பதன் பொருள் என்ன?`,
    te: (word) => `అక్షరాలను కలిపి చదవండి: "${word}" అంటే ఏమిటి?`,
    bn: (word) => `অক্ষরগুলো একসাথে পড়ুন: "${word}" এর অর্থ কী?`,
    pa: (word) => `ਅੱਖਰਾਂ ਨੂੰ ਮਿਲਾ ਕੇ ਪੜ੍ਹੋ: "${word}" ਦਾ ਕੀ ਅਰਥ ਹੈ?`,
    gu: (word) => `અક્ષરોને ભેગા વાંચો: "${word}" નો અર્થ શું છે?`,
  },
  word_read_sound: {
    en: (word) => `How do you pronounce "${word}"?`,
    hi: (word) => `"${word}" का उच्चारण कैसे करते हैं?`,
    mr: (word) => `"${word}" चा उच्चार कसा करतात?`,
    ta: (word) => `"${word}" என்பதை எப்படி உச்சரிப்பீர்கள்?`,
    te: (word) => `"${word}" ను ఎలా పలుకుతారు?`,
    bn: (word) => `"${word}" কীভাবে উচ্চারণ করবেন?`,
    pa: (word) => `"${word}" ਦਾ ਉਚਾਰਨ ਕਿਵੇਂ ਕਰਦੇ ਹਨ?`,
    gu: (word) => `"${word}" નો ઉચ્ચાર કેવી રીતે થાય છે?`,
  },
  word_from_meaning: {
    en: (meaning) => `Select the small word for "${meaning}"`,
    hi: (meaning) => `"${meaning}" के लिए छोटा शब्द चुनें`,
    mr: (meaning) => `"${meaning}" साठी छोटा शब्द निवडा`,
    ta: (meaning) => `"${meaning}" என்பதற்கான சிறிய சொல்லைத் தேர்ந்தெடுக்கவும்`,
    te: (meaning) => `"${meaning}" కోసం చిన్న పదాన్ని ఎంచుకోండి`,
    bn: (meaning) => `"${meaning}" এর জন্য ছোট শব্দটি বেছে নিন`,
    pa: (meaning) => `"${meaning}" ਲਈ ਛੋਟਾ ਸ਼ਬਦ ਚੁਣੋ`,
    gu: (meaning) => `"${meaning}" માટે નાનો શબ્દ પસંદ કરો`,
  },
  listen_word: {
    en: () => 'Listen and select the small word you hear',
    hi: () => 'सुनें और सुने गए छोटे शब्द का चयन करें',
    mr: () => 'ऐका आणि ऐकलेला छोटा शब्द निवडा',
    ta: () => 'கேட்டு நீங்கள் கேட்கும் சிறிய சொல்லைத் தேர்ந்தெடுக்கவும்',
    te: () => 'విని మీరు విన్న చిన్న పదాన్ని ఎంచుకోండి',
    bn: () => 'শুনুন এবং যে ছোট শব্দটি শুনলেন সেটি বেছে নিন',
    pa: () => 'ਸੁਣੋ ਅਤੇ ਸੁਣਿਆ ਗਿਆ ਛੋਟਾ ਸ਼ਬਦ ਚੁਣੋ',
    gu: () => 'સાંભળો અને સાંભળેલો નાનો શબ્દ પસંદ કરો',
  },
  match_words: {
    en: () => 'Match the small words with their meanings',
    hi: () => 'छोटे शब्दों का उनके अर्थ से मिलान करें',
    mr: () => 'छोट्या शब्दांच्या त्यांच्या अर्थाशी जोड्या लावा',
    ta: () => 'சிறிய சொற்களை அவற்றின் அர்த்தங்களுடன் பொருத்துங்கள்',
    te: () => 'చిన్న పదాలను వాటి అర్థాలతో సరిపోల్చండి',
    bn: () => 'ছোট শব্দগুলোকে তাদের অর্থের সাথে মিলান',
    pa: () => 'ਛੋਟੇ ਸ਼ਬਦਾਂ ਨੂੰ ਉਹਨਾਂ ਦੇ ਅਰਥਾਂ ਨਾਲ ਮਿਲਾਓ',
    gu: () => 'નાના શબ્દોને તેમના અર્થ સાથે જોડો',
  },
  build_word: {
    en: (meaning) => `Pick the word for "${meaning}"`,
    hi: (meaning) => `"${meaning}" के लिए सही शब्द चुनें`,
    mr: (meaning) => `"${meaning}" साठी योग्य शब्द निवडा`,
    ta: (meaning) => `"${meaning}" என்பதற்கான சொல்லைத் தேர்ந்தெடுக்கவும்`,
    te: (meaning) => `"${meaning}" కొరకు సరైన పదాన్ని ఎంచుకోండి`,
    bn: (meaning) => `"${meaning}" এর জন্য সঠিক শব্দটি বেছে নিন`,
    pa: (meaning) => `"${meaning}" ਲਈ ਸਹੀ ਸ਼ਬਦ ਚੁਣੋ`,
    gu: (meaning) => `"${meaning}" માટે સાચો શબ્દ પસંદ કરો`,
  },
  fill_small_word: {
    en: (hint) => `Complete the short phrase (${hint})`,
    hi: (hint) => `छोटा वाक्यांश पूरा करें (${hint})`,
    mr: (hint) => `छोटे वाक्य पूर्ण करा (${hint})`,
    ta: (hint) => `சிறிய தொடரை நிறைவு செய்க (${hint})`,
    te: (hint) => `చిన్న వాక్యాన్ని పూర్తి చేయండి (${hint})`,
    bn: (hint) => `ছোট বাক্যাংশটি সম্পূর্ণ করুন (${hint})`,
    pa: (hint) => `ਛੋਟਾ ਵਾਕੰਸ਼ ਪੂਰਾ ਕਰੋ (${hint})`,
    gu: (hint) => `નાનું વાક્ય પૂર્ણ કરો (${hint})`,
  },
  mini_reading: {
    en: () => 'Read these short sentences using the words you just learned',
    hi: () => 'अभी सीखे हुए शब्दों से बने इन छोटे वाक्यों को पढ़ें',
    mr: () => 'आत्ता शिकलेल्या शब्दांची ही छोटी वाक्ये वाचा',
    ta: () => 'நீங்கள் இப்போது கற்ற சொற்களால் ஆன இந்த சிறிய வாக்கியங்களைப் படியுங்கள்',
    te: () => 'మీరు ఇప్పుడే నేర్చుకున్న పదాలతో ఉన్న ఈ చిన్న వాక్యాలను చదవండి',
    bn: () => 'এখন শেখা শব্দগুলো দিয়ে তৈরি এই ছোট বাক্যগুলো পড়ুন',
    pa: () => 'ਹੁਣੇ ਸਿੱਖੇ ਸ਼ਬਦਾਂ ਨਾਲ ਬਣੇ ਇਹ ਛੋਟੇ ਵਾਕ ਪੜ੍ਹੋ',
    gu: () => 'હમણાં શીખેલા શબ્દોથી બનેલા આ નાના વાક્યો વાંચો',
  },
  visual_discrimination: {
    en: (sound) => `Look closely! Spot the exact letter for "${sound}"`,
    hi: (sound) => `ध्यान से देखें! "${sound}" के लिए सटीक अक्षर चुनें`,
    mr: (sound) => `नीट पहा! "${sound}" साठी अचूक अक्षर निवडा`,
    ta: (sound) => `கவனமாகப் பாருங்கள்! "${sound}" ஒலிக்கு சரியான எழுத்தைத் தேர்ந்தெடுக்கவும்`,
    te: (sound) => `జాగ్రత్తగా చూడండి! "${sound}" శబ్దానికి సరైన అక్షరాన్ని ఎంచుకోండి`,
    bn: (sound) => `ভালো করে দেখুন! "${sound}" ধ্বনির সঠিক অক্ষরটি বেছে নিন`,
    pa: (sound) => `ਧਿਆਨ ਨਾਲ ਦੇਖੋ! "${sound}" ਧੁਨੀ ਲਈ ਸਹੀ ਅੱਖਰ ਚੁਣੋ`,
    gu: (sound) => `ધ્યાનથી જુઓ! "${sound}" અવાજ માટે સાચો અક્ષર પસંદ કરો`,
  },
  stroke_tracing: {
    en: (ch, sound) => `Trace "${ch}" (${sound}) following the guided stroke order`,
    hi: (ch, sound) => `निर्देशित स्ट्रोक क्रम का पालन करते हुए "${ch}" (${sound}) लिखने का अभ्यास करें`,
    mr: (ch, sound) => `दिलेल्या स्ट्रोक क्रमानुसार "${ch}" (${sound}) गिरवण्याचा सराव करा`,
    ta: (ch, sound) => `வழிகாட்டப்பட்ட கோட்டு வரிசையைப் பின்பற்றி "${ch}" (${sound}) எழுதவும்`,
    te: (ch, sound) => `చూపిన స్ట్రోక్ క్రమాన్ని అనుసరించి "${ch}" (${sound}) రాయండి`,
    bn: (ch, sound) => `নির্দেশিত স্ট্রোক ক্রম অনুসরণ করে "${ch}" (${sound}) লিখুন`,
    pa: (ch, sound) => `ਦੱਸੇ ਗਏ ਸਟ੍ਰੋਕ ਕ੍ਰਮ ਅਨੁਸਾਰ "${ch}" (${sound}) ਲਿਖਣ ਦਾ ਅਭਿਆਸ ਕਰੋ`,
    gu: (ch, sound) => `દર્શાવેલ સ્ટ્રોક ક્રમ મુજબ "${ch}" (${sound}) લખવાનો અભ્યાસ કરો`,
  },
  syllable_assembly: {
    en: (sound) => `Snap the consonant + vowel sign together to build "${sound}"`,
    hi: (sound) => `"${sound}" बनाने के लिए व्यंजन + मात्रा को जोड़ें`,
    mr: (sound) => `"${sound}" तयार करण्यासाठी व्यंजन + मात्रा एकत्र जोडा`,
    ta: (sound) => `"${sound}" உருவாக்க மெய் + உயிர் குறியை இணைக்கவும்`,
    te: (sound) => `"${sound}" నిర్మించడానికి హల్లు + గుణింతం కలపండి`,
    bn: (sound) => `"${sound}" তৈরি করতে ব্যঞ্জনবর্ণ + কার চিহ্ন একসাথে জুড়ুন`,
    pa: (sound) => `"${sound}" ਬਣਾਉਣ ਲਈ ਵਿਅੰਜਨ + ਮਾਤਰਾ ਨੂੰ ਜੋੜੋ`,
    gu: (sound) => `"${sound}" બનાવવા માટે વ્યંજન + માત્રાને એકસાથે જોડો`,
  },
  word_assembly: {
    en: (meaning, sound) => `Snap the letters together to build "${meaning}" (${sound})`,
    hi: (meaning, sound) => `"${meaning}" (${sound}) बनाने के लिए अक्षरों को जोड़ें`,
    mr: (meaning, sound) => `"${meaning}" (${sound}) तयार करण्यासाठी अक्षरे जोडा`,
    ta: (meaning, sound) => `"${meaning}" (${sound}) உருவாக்க எழுத்துக்களை இணைக்கவும்`,
    te: (meaning, sound) => `"${meaning}" (${sound}) నిర్మించడానికి అక్షరాలను కలపండి`,
    bn: (meaning, sound) => `"${meaning}" (${sound}) তৈরি করতে অক্ষরগুলো জুড়ুন`,
    pa: (meaning, sound) => `"${meaning}" (${sound}) ਬਣਾਉਣ ਲਈ ਅੱਖਰਾਂ ਨੂੰ ਜੋੜੋ`,
    gu: (meaning, sound) => `"${meaning}" (${sound}) બનાવવા માટે અક્ષરોને જોડો`,
  },
}

function getScriptPrompt(key, preferredLang, ...args) {
  const entry = SCRIPT_PROMPTS[key]
  if (!entry) return ''
  const fn = entry[preferredLang] || entry.en
  return fn(...args)
}

function uniquePickDistractors(correct, pool, count = 3, priorityChoices = []) {
  const seen = new Set([String(correct)])
  const out = []
  for (const preferred of priorityChoices) {
    const val = String(preferred)
    if (val && !seen.has(val)) {
      seen.add(val)
      out.push(val)
    }
    if (out.length >= count) return out
  }
  const shuffledPool = cryptoShuffle(pool)
  for (const item of shuffledPool) {
    const val = String(item)
    if (!seen.has(val)) {
      seen.add(val)
      out.push(val)
    }
    if (out.length >= count) break
  }
  return out
}

function attachScriptMetadata(exercise, { topicId, langId, conceptId, prerequisiteConcepts }) {
  const type = exercise.type || 'multiple-choice'
  const languageSkill =
    type === 'speaking' ? 'speaking'
      : type === 'listening' ? 'listening'
        : type === 'stroke-tracing' ? 'writing'
          : type === 'syllable-assembly' ? 'writing'
            : type === 'reading' ? 'reading'
              : type === 'fill-blank' ? 'grammar'
                : type === 'translation' ? 'writing'
                  : 'reading'

  const modality =
    type === 'speaking' ? 'spoken-response'
      : type === 'listening' ? 'audio-response'
        : type === 'stroke-tracing' ? 'guided-tracing'
          : type === 'syllable-assembly' ? 'syllable-assembly'
            : type === 'reading' || exercise.scriptCard ? 'script-reading'
              : type === 'matching' ? 'visual-selection'
                : type === 'fill-blank' || type === 'translation' ? 'written-production'
                  : 'script-reading'

  const answer = exercise.correctAnswer || exercise.targetWord || exercise.word
  const variants = Array.from(new Set([
    ...(Array.isArray(exercise.acceptableAnswerVariants) ? exercise.acceptableAnswerVariants : []),
    ...(answer ? [String(answer), String(answer).trim()] : []),
    ...(exercise.targetWord ? [exercise.targetWord] : []),
    ...(exercise.pronunciation ? [exercise.pronunciation] : []),
  ].filter(Boolean)))

  return {
    ...exercise,
    isScriptExercise: true,
    learningObjectiveId: `objective-${topicId}`,
    conceptsTaught: [conceptId],
    conceptsAssessed: [conceptId],
    prerequisiteConcepts,
    languageSkill,
    expectedResponseTime: type === 'speaking' || type === 'reading' ? 14000 : 8000,
    modality,
    acceptableAnswerVariants: variants,
    targetLanguageId: langId,
    scriptPractice: true,
  }
}

/**
 * Zero-repetition letter / matra lesson builder.
 * Every single exercise in the 15-question pass uses a UNIQUE targetItemKey!
 */
function buildLetterOrMatraLesson({
  pack,
  items,
  fallbackExtras = [],
  langId,
  preferredLang,
  topicId,
  stageTitle,
  stageNativeTitle,
  conceptId,
  prerequisiteConcepts,
  isMatra = false,
}) {
  const storageKey = `bharatlingo_recent_script_${langId}_${topicId}`
  const randomizedPrimary = prioritizeFreshOrder(items, (i) => i.char, storageKey)
  const randomizedExtras = cryptoShuffle(fallbackExtras)
  const combinedPool = [...randomizedPrimary, ...randomizedExtras]

  const allChars = Array.from(new Set(items.map((i) => i.char)))
  const allRomans = Array.from(new Set(items.map((i) => i.roman)))
  const extraChars = Array.from(new Set(combinedPool.map((i) => i.char)))
  const extraRomans = Array.from(new Set(combinedPool.map((i) => i.roman)))
  const usedKeys = new Set()

  const takeUnique = (n = 1) => {
    const picked = []
    for (const item of combinedPool) {
      if (picked.length >= n) break
      if (!usedKeys.has(item.char)) {
        usedKeys.add(item.char)
        picked.push(item)
      }
    }
    return picked
  }

  const makeCharToSound = (item, idx, tier, difficulty) => {
    const romanPool = allRomans.includes(item.roman) ? allRomans : extraRomans
    const distractors = uniquePickDistractors(item.roman, romanPool.filter((r) => r !== item.roman), 3)
    const card = isMatra && item.parts
      ? {
          mode: 'word-breakdown',
          word: item.char,
          pronunciation: item.roman,
          parts: item.parts,
          audioText: item.char,
        }
      : {
          mode: 'letter-intro',
          char: item.char,
          roman: item.roman,
          cue: item.cue,
          audioText: item.char,
          exampleWord: item.exampleWord,
          exampleMeaning: preferredLang !== 'en' ? translateMeaning(item.exampleMeaning, preferredLang) : item.exampleMeaning,
          showRoman: false,
        }

    return {
      id: `${topicId}-c2s-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `${topicId}:${item.char}`,
      type: 'multiple-choice',
      category: topicId,
      difficulty,
      tier,
      word: item.char,
      targetWord: item.char,
      pronunciation: item.roman,
      prompt: getScriptPrompt(isMatra ? 'matra_blend' : 'char_to_sound', preferredLang, item.char),
      options: cryptoShuffle([item.roman, ...distractors]),
      correctAnswer: item.roman,
      hint: item.cue,
      scriptCard: card,
      xp: 10,
    }
  }

  const makeSoundToChar = (item, idx, tier, difficulty, isVisualDiscrim = false) => {
    const charPool = allChars.includes(item.char) ? allChars : extraChars
    const lookalikes = getLookalikeChars(langId, item.char).filter((c) => charPool.includes(c))
    const distractors = uniquePickDistractors(item.char, charPool.filter((c) => c !== item.char), 3, lookalikes)
    return {
      id: `${topicId}-${isVisualDiscrim ? 'vis' : 's2c'}-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `${topicId}:${item.char}`,
      type: 'multiple-choice',
      category: topicId,
      difficulty,
      tier,
      word: item.char,
      targetWord: item.char,
      pronunciation: item.roman,
      visualDiscrimination: isVisualDiscrim || lookalikes.length > 0,
      lookalikePair: lookalikes[0] ? [item.char, lookalikes[0]] : null,
      prompt: getScriptPrompt(isVisualDiscrim ? 'visual_discrimination' : 'sound_to_char', preferredLang, item.roman),
      options: cryptoShuffle([item.char, ...distractors]),
      correctAnswer: item.char,
      hint: `${item.roman} — ${item.cue}`,
      scriptCard: {
        mode: 'sound-prompt',
        sound: item.roman,
        cue: item.cue,
        audioText: item.char,
        optionStyle: 'large-script',
        isVisualDiscrimination: isVisualDiscrim,
      },
      xp: isVisualDiscrim ? 12 : 10,
    }
  }

  const makeListenLetter = (item, idx, tier, difficulty) => {
    const charPool = allChars.includes(item.char) ? allChars : extraChars
    const lookalikes = getLookalikeChars(langId, item.char).filter((c) => charPool.includes(c))
    const distractors = uniquePickDistractors(item.char, charPool.filter((c) => c !== item.char), 3, lookalikes)
    return {
      id: `${topicId}-listen-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `${topicId}:${item.char}`,
      type: 'listening',
      category: 'listening',
      difficulty,
      tier,
      word: item.char,
      targetWord: item.char,
      audioText: item.char,
      audioTarget: item.char,
      pronunciation: item.roman,
      prompt: getScriptPrompt('listen_letter', preferredLang),
      options: cryptoShuffle([item.char, ...distractors]),
      correctAnswer: item.char,
      hint: `Sound: "${item.roman}"`,
      xp: 15,
    }
  }

  const makeStrokeTracing = (item, idx, tier, difficulty) => ({
    id: `${topicId}-trace-${idx}-${Date.now().toString(36)}`,
    targetItemKey: `${topicId}:${item.char}`,
    type: 'stroke-tracing',
    category: 'writing',
    difficulty,
    tier,
    word: item.char,
    targetWord: item.char,
    pronunciation: item.roman,
    example: item.exampleWord || item.char,
    prompt: getScriptPrompt('stroke_tracing', preferredLang, item.char, item.roman),
    correctAnswer: item.char,
    hint: item.cue || `${item.char} (${item.roman})`,
    xp: 20,
  })

  const makeSyllableAssembly = (item, idx, tier, difficulty) => {
    const allBaseConsonants = Array.from(new Set(items.map((m) => m.baseConsonant).filter(Boolean)))
    const allVowelSigns = Array.from(
      new Map(
        items
          .filter((m) => m.vowelSignMark)
          .map((m) => [m.vowelSignMark, { mark: m.vowelSignMark, vowel: m.vowelChar, sound: m.vowelSound }])
      ).values()
    )

    if (!item.baseConsonant || !item.vowelSignMark || allBaseConsonants.length < 2 || allVowelSigns.length < 2) {
      return makeSoundToChar(item, idx, tier, difficulty)
    }

    const consonantChoices = cryptoShuffle([
      item.baseConsonant,
      ...uniquePickDistractors(item.baseConsonant, allBaseConsonants.filter((c) => c !== item.baseConsonant), 3),
    ]).map((base) => {
      const ref = items.find((m) => m.baseConsonant === base)
      return { value: base, label: base, subLabel: ref ? `${ref.stem}a` : '' }
    })

    const matraChoices = cryptoShuffle([
      { value: item.vowelSignMark, label: item.vowelSignMark, vowel: item.vowelChar, subLabel: item.vowelSound },
      ...cryptoShuffle(allVowelSigns.filter((s) => s.mark !== item.vowelSignMark))
        .slice(0, 3)
        .map((s) => ({ value: s.mark, label: s.mark, vowel: s.vowel, subLabel: s.sound })),
    ])

    return {
      id: `${topicId}-asm-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `${topicId}:${item.char}`,
      type: 'syllable-assembly',
      assemblyMode: 'matra',
      category: 'writing',
      difficulty,
      tier,
      word: item.char,
      targetWord: item.char,
      pronunciation: item.roman,
      audioText: item.char,
      prompt: getScriptPrompt('syllable_assembly', preferredLang, item.roman),
      targetConsonant: item.baseConsonant,
      targetVowelSign: item.vowelSignMark,
      consonantChoices,
      matraChoices,
      correctAnswer: item.char,
      hint: item.cue,
      xp: 20,
    }
  }

  const makeMatchLetters = (slice, idx, tier, difficulty) => ({
    id: `${topicId}-match-${idx}-${Date.now().toString(36)}`,
    targetItemKey: `${topicId}:match:${slice.map((s) => s.char).join(',')}`,
    type: 'matching',
    category: topicId,
    difficulty,
    tier,
    prompt: getScriptPrompt('match_letters', preferredLang),
    pairs: slice.map((item) => ({ word: item.char, meaning: item.roman })),
    correctAnswer: 'matched_all',
    xp: 20,
  })

  const makeSpeakLetter = (item, idx, tier, difficulty) => ({
    id: `${topicId}-speak-${idx}-${Date.now().toString(36)}`,
    targetItemKey: `${topicId}:${item.char}`,
    type: 'speaking',
    category: 'speaking',
    difficulty,
    tier,
    word: item.char,
    targetWord: item.char,
    pronunciation: item.roman,
    prompt: getScriptPrompt('speak_letter', preferredLang, item.char, item.roman),
    correctAnswer: item.char,
    hint: item.cue,
    xp: 15,
  })

  const makeAnchorWordQuestion = (item, idx, tier, difficulty) => {
    // Only ask "Which letter starts the word X?" when exampleWord is a genuine multi-char word distinct from char
    if (!item.exampleWord || item.exampleWord === item.char) {
      return makeSoundToChar(item, idx, tier, difficulty)
    }
    const charPool = allChars.includes(item.char) ? allChars : extraChars
    const distractors = uniquePickDistractors(item.char, charPool.filter((c) => c !== item.char), 3)
    const localizedMeaning = preferredLang !== 'en' ? translateMeaning(item.exampleMeaning, preferredLang) : item.exampleMeaning
    return {
      id: `${topicId}-anchor-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `${topicId}:anchor:${item.exampleWord}`,
      type: 'multiple-choice',
      category: topicId,
      difficulty,
      tier,
      word: item.char,
      targetWord: item.char,
      pronunciation: item.roman,
      prompt: getScriptPrompt('anchor_word', preferredLang, item.exampleWord, localizedMeaning),
      options: cryptoShuffle([item.char, ...distractors]),
      correctAnswer: item.char,
      hint: `"${item.exampleWord}" starts with "${item.roman}"`,
      scriptCard: {
        mode: 'word-anchor',
        char: item.exampleWord,
        subLabel: localizedMeaning,
        audioText: item.exampleWord,
        optionStyle: 'large-script',
      },
      xp: 15,
    }
  }

  // Pull 18 distinct items (14 single-target + 4 matching pairs) so ZERO character repeats in the lesson!
  const singleItems = takeUnique(14)
  const matchSlice = takeUnique(4)
  // If a smaller vowel inventory (e.g. 11–13 vowels) needed extras, matra blends supplied them cleanly!

  const rawExercises = [
    // Easy (Q1-5): Gentle audio-to-glyph & recognition introduction
    makeCharToSound(singleItems[0], 1, 'easy', 1),
    makeSoundToChar(singleItems[1], 2, 'easy', 1),
    makeCharToSound(singleItems[2], 3, 'easy', 1),
    makeListenLetter(singleItems[3], 4, 'easy', 1),
    makeSoundToChar(singleItems[4], 5, 'easy', 1, !isMatra),

    // Medium (Q6-10): Matching, visual discrimination, listening, speaking, guided stroke tracing / syllable assembly
    makeMatchLetters(matchSlice, 6, 'medium', 2),
    makeCharToSound(singleItems[5], 7, 'medium', 2),
    makeListenLetter(singleItems[6], 8, 'medium', 2),
    makeSpeakLetter(singleItems[7], 9, 'medium', 2),
    isMatra
      ? makeSyllableAssembly(singleItems[8], 10, 'medium', 2)
      : makeStrokeTracing(singleItems[8], 10, 'medium', 2),

    // Hard (Q11-15): Visual discrimination, anchor words / syllable assembly, audio recall, speaking
    makeSoundToChar(singleItems[9], 11, 'hard', 3, !isMatra),
    isMatra ? makeSyllableAssembly(singleItems[10], 12, 'hard', 3) : makeAnchorWordQuestion(singleItems[10], 12, 'hard', 3),
    makeListenLetter(singleItems[11], 13, 'hard', 3),
    isMatra ? makeCharToSound(singleItems[12], 14, 'hard', 3) : makeAnchorWordQuestion(singleItems[12], 14, 'hard', 3),
    makeSpeakLetter(singleItems[13], 15, 'hard', 3),
  ]

  recordRecentKeys(storageKey, [...usedKeys])

  const exercises = rawExercises.map((ex) =>
    attachScriptMetadata(ex, { topicId, langId, conceptId, prerequisiteConcepts })
  )

  return {
    id: `${langId}-adaptive-${topicId}`,
    name: stageTitle,
    nameNative: stageNativeTitle,
    topicId,
    unit: pack.scriptName,
    difficulty: isMatra ? 2 : 1,
    difficultyLabel: isMatra ? 'Script A0+' : 'Script A0',
    isDynamic: true,
    isScriptLesson: true,
    scriptStage: topicId,
    langId,
    vocabulary: [...singleItems, ...matchSlice].map((i) => ({
      word: i.char,
      translation: `${i.roman} (${i.exampleWord} = ${i.exampleMeaning})`,
      pronunciation: i.roman,
      example: i.exampleWord,
    })),
    exercises,
    description: `${pack.scriptName} — ${stageTitle}`,
    rationale: `Script Foundation: Master ${pack.scriptName} sounds & symbols first with zero repetition inside the lesson.`,
    generatedAt: new Date().toISOString(),
  }
}

/**
 * Zero-repetition Small Words -> Question Lesson builder.
 * Every exercise tests a UNIQUE word from the 18-word pool (13 unique single-word drills
 * + 1 matching set of 4 unique words + 1 randomized mini reading passage = 15 unique items!).
 */
function buildSmallWordsLesson({ pack, langId, preferredLang }) {
  const topicId = 'script_words'
  const conceptId = 'concept-script_words'
  const prerequisiteConcepts = ['concept-script_matras']
  const storageKey = `bharatlingo_recent_script_${langId}_${topicId}`

  const words = prioritizeFreshOrder(pack.smallWords, (w) => w.word, storageKey)
  const usedWords = new Set()
  const takeUniqueWords = (n) => {
    const picked = []
    for (const w of words) {
      if (picked.length >= n) break
      if (!usedWords.has(w.word)) {
        usedWords.add(w.word)
        picked.push(w)
      }
    }
    return picked
  }

  const allMeanings = words.map((w) => (preferredLang !== 'en' ? translateMeaning(w.translation, preferredLang) : w.translation))
  const allPronunciations = words.map((w) => w.pronunciation)
  const allNativeWords = words.map((w) => w.word)
  const localizeWordMeaning = (w) => (preferredLang !== 'en' ? translateMeaning(w.translation, preferredLang) : w.translation)

  const makeDecodeWordMCQ = (item, idx, tier, difficulty) => {
    const meaning = localizeWordMeaning(item)
    const distractors = uniquePickDistractors(meaning, allMeanings.filter((m) => m !== meaning), 3)
    return {
      id: `${topicId}-decode-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `word:${item.word}`,
      type: 'multiple-choice',
      category: topicId,
      difficulty,
      tier,
      word: item.word,
      targetWord: item.word,
      translation: item.translation,
      pronunciation: item.pronunciation,
      prompt: getScriptPrompt('word_decode', preferredLang, item.word),
      options: cryptoShuffle([meaning, ...distractors]),
      correctAnswer: meaning,
      hint: `${item.word} (${item.pronunciation})`,
      scriptCard: {
        mode: 'word-breakdown',
        word: item.word,
        pronunciation: item.pronunciation,
        parts: item.parts,
        audioText: item.word,
      },
      xp: 10,
    }
  }

  const makeReadSoundMCQ = (item, idx, tier, difficulty) => {
    const distractors = uniquePickDistractors(item.pronunciation, allPronunciations.filter((p) => p !== item.pronunciation), 3)
    return {
      id: `${topicId}-sound-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `word:${item.word}`,
      type: 'multiple-choice',
      category: topicId,
      difficulty,
      tier,
      word: item.word,
      targetWord: item.word,
      pronunciation: item.pronunciation,
      prompt: getScriptPrompt('word_read_sound', preferredLang, item.word),
      options: cryptoShuffle([item.pronunciation, ...distractors]),
      correctAnswer: item.pronunciation,
      hint: item.parts.map((p) => `${p.char}=${p.roman}`).join(' + '),
      scriptCard: {
        mode: 'word-breakdown',
        word: item.word,
        pronunciation: item.pronunciation,
        parts: item.parts.map((p) => ({ char: p.char, roman: '?' })),
        audioText: item.word,
      },
      xp: 10,
    }
  }

  const makeMeaningToSmallWordMCQ = (item, idx, tier, difficulty) => {
    const meaning = localizeWordMeaning(item)
    const distractors = uniquePickDistractors(item.word, allNativeWords.filter((w) => w !== item.word), 3)
    return {
      id: `${topicId}-m2w-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `word:${item.word}`,
      type: 'multiple-choice',
      category: topicId,
      difficulty,
      tier,
      word: item.word,
      targetWord: item.word,
      translation: item.translation,
      pronunciation: item.pronunciation,
      prompt: getScriptPrompt('word_from_meaning', preferredLang, meaning),
      options: cryptoShuffle([item.word, ...distractors]),
      correctAnswer: item.word,
      hint: `Sounds like "${item.pronunciation}"`,
      scriptCard: {
        mode: 'meaning-prompt',
        meaning,
        audioText: item.word,
        optionStyle: 'large-script',
      },
      xp: 12,
    }
  }

  const makeListenWord = (item, idx, tier, difficulty) => {
    const distractors = uniquePickDistractors(item.word, allNativeWords.filter((w) => w !== item.word), 3)
    return {
      id: `${topicId}-listen-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `word:${item.word}`,
      type: 'listening',
      category: 'listening',
      difficulty,
      tier,
      word: item.word,
      targetWord: item.word,
      audioText: item.word,
      audioTarget: item.word,
      pronunciation: item.pronunciation,
      prompt: getScriptPrompt('listen_word', preferredLang),
      options: cryptoShuffle([item.word, ...distractors]),
      correctAnswer: item.word,
      hint: `"${item.pronunciation}" (${localizeWordMeaning(item)})`,
      xp: 15,
    }
  }

  const makeMatchWords = (slice, idx, tier, difficulty) => ({
    id: `${topicId}-match-${idx}-${Date.now().toString(36)}`,
    targetItemKey: `match:${slice.map((s) => s.word).join(',')}`,
    type: 'matching',
    category: topicId,
    difficulty,
    tier,
    prompt: getScriptPrompt('match_words', preferredLang),
    pairs: slice.map((item) => ({ word: item.word, meaning: localizeWordMeaning(item) })),
    correctAnswer: 'matched_all',
    xp: 20,
  })

  const makeSpeakWord = (item, idx, tier, difficulty) => ({
    id: `${topicId}-speak-${idx}-${Date.now().toString(36)}`,
    targetItemKey: `word:${item.word}`,
    type: 'speaking',
    category: 'speaking',
    difficulty,
    tier,
    word: item.word,
    targetWord: item.word,
    pronunciation: item.pronunciation,
    prompt: getScriptPrompt('speak_letter', preferredLang, item.word, item.pronunciation),
    correctAnswer: item.word,
    hint: `${item.pronunciation} — ${localizeWordMeaning(item)}`,
    xp: 15,
  })

  const makeFillSmallWord = (item, idx, tier, difficulty) => {
    const blanked = item.miniPhrase.includes(item.word)
      ? item.miniPhrase.replace(item.word, '___')
      : `___ (${localizeWordMeaning(item)})`
    const distractors = uniquePickDistractors(item.word, allNativeWords.filter((w) => w !== item.word), 3)
    const localizedPhraseMeaning = preferredLang !== 'en'
      ? translateMeaning(item.miniTranslation, preferredLang)
      : item.miniTranslation
    return {
      id: `${topicId}-fill-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `word:${item.word}`,
      type: 'fill-blank',
      category: 'grammar',
      difficulty,
      tier,
      word: item.word,
      targetWord: item.word,
      pronunciation: item.pronunciation,
      instruction: getScriptPrompt('fill_small_word', preferredLang, localizedPhraseMeaning),
      prompt: getScriptPrompt('fill_small_word', preferredLang, localizedPhraseMeaning),
      blankedSentence: blanked,
      sentence: blanked,
      audioText: item.miniPhrase,
      options: cryptoShuffle([item.word, ...distractors]),
      correctAnswer: item.word,
      hint: `${localizeWordMeaning(item)} = ${item.pronunciation}`,
      xp: 15,
    }
  }

  const makeWordBankSmall = (item, idx, tier, difficulty) => {
    const meaning = localizeWordMeaning(item)
    const distractors = uniquePickDistractors(item.word, allNativeWords.filter((w) => w !== item.word), 3)
    return {
      id: `${topicId}-wb-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `word:${item.word}`,
      type: 'translation',
      category: topicId,
      difficulty,
      tier,
      word: item.word,
      targetWord: item.word,
      translation: item.translation,
      pronunciation: item.pronunciation,
      prompt: getScriptPrompt('build_word', preferredLang, meaning),
      wordBank: cryptoShuffle([item.word, ...distractors]),
      correctAnswer: item.word,
      hint: `Sounds like "${item.pronunciation}"`,
      xp: 15,
    }
  }

  const makeWordAssembly = (item, idx, tier, difficulty) => {
    const meaning = localizeWordMeaning(item)
    const parts = Array.isArray(item.parts) && item.parts.length >= 2 ? item.parts : null
    if (!parts) {
      return makeWordBankSmall(item, idx, tier, difficulty)
    }
    const distractorParts = cryptoShuffle(
      words
        .filter((other) => other.word !== item.word)
        .flatMap((other) => other.parts || [])
        .filter((p) => p?.char && !parts.some((tp) => tp.char === p.char))
    )
    const seenChars = new Set(parts.map((p) => p.char))
    const extras = []
    for (const dp of distractorParts) {
      if (!seenChars.has(dp.char)) {
        seenChars.add(dp.char)
        extras.push({ char: dp.char, roman: dp.roman })
      }
      if (extras.length >= 2) break
    }
    const tilePool = cryptoShuffle([
      ...parts.map((p) => ({ char: p.char, roman: p.roman })),
      ...extras,
    ])
    return {
      id: `${topicId}-wasm-${idx}-${Date.now().toString(36)}`,
      targetItemKey: `word:${item.word}`,
      type: 'syllable-assembly',
      assemblyMode: 'word',
      category: 'writing',
      difficulty,
      tier,
      word: item.word,
      targetWord: item.word,
      translation: item.translation,
      localizedMeaning: meaning,
      pronunciation: item.pronunciation,
      audioText: item.word,
      prompt: getScriptPrompt('word_assembly', preferredLang, meaning, item.pronunciation),
      expectedParts: parts.map((p) => p.char),
      tilePool,
      correctAnswer: item.word,
      hint: parts.map((p) => `${p.char} (${p.roman})`).join(' + '),
      xp: 20,
    }
  }

  const passageList = pack.miniPassages || []
  const chosenPassage = passageList[Math.floor(Math.random() * passageList.length)] || passageList[0]

  const makeMiniReading = (idx) => ({
    id: `${topicId}-read-${idx}-${Date.now().toString(36)}`,
    targetItemKey: `reading:${chosenPassage.question}`,
    type: 'reading',
    category: 'reading',
    difficulty: 3,
    tier: 'hard',
    prompt: getScriptPrompt('mini_reading', preferredLang),
    passage: chosenPassage.passage,
    question: chosenPassage.question,
    options: cryptoShuffle(chosenPassage.options),
    correctAnswer: chosenPassage.correctAnswer,
    translation: chosenPassage.translation,
    xp: 25,
  })

  // 13 distinct single words + 4 distinct matching words = 17 unique words (ZERO repetition!)
  const w = takeUniqueWords(13)
  const matchSlice = takeUniqueWords(4)

  const rawExercises = [
    // Easy (Q1-5): Decode short words with letter-by-letter breakdowns
    makeDecodeWordMCQ(w[0], 1, 'easy', 1),
    makeReadSoundMCQ(w[1], 2, 'easy', 1),
    makeDecodeWordMCQ(w[2], 3, 'easy', 1),
    makeListenWord(w[3], 4, 'easy', 1),
    makeDecodeWordMCQ(w[4], 5, 'easy', 1),

    // Medium (Q6-10): Match 4 unique small words, active recall, speaking, listening, syllable/letter assembly
    makeMatchWords(matchSlice, 6, 'medium', 2),
    makeMeaningToSmallWordMCQ(w[5], 7, 'medium', 2),
    makeSpeakWord(w[6], 8, 'medium', 2),
    makeListenWord(w[7], 9, 'medium', 2),
    makeWordAssembly(w[8], 10, 'medium', 2),

    // Hard (Q11-15): Question lessons built on those small words (short fill-in-the-blank + mini reading)
    makeFillSmallWord(w[9], 11, 'hard', 3),
    makeFillSmallWord(w[10], 12, 'hard', 3),
    makeFillSmallWord(w[11], 13, 'hard', 3),
    makeSpeakWord(w[12], 14, 'hard', 3),
    makeMiniReading(15),
  ]

  recordRecentKeys(storageKey, [...usedWords])

  const exercises = rawExercises.map((ex) =>
    attachScriptMetadata(ex, { topicId, langId, conceptId, prerequisiteConcepts })
  )

  return {
    id: `${langId}-adaptive-${topicId}`,
    name: 'First Small Words',
    nameNative: `${pack.scriptName} · Small Words`,
    topicId,
    unit: pack.scriptName,
    difficulty: 2,
    difficultyLabel: 'Script → Words',
    isDynamic: true,
    isScriptLesson: true,
    scriptStage: topicId,
    langId,
    vocabulary: [...w, ...matchSlice].map((item) => ({
      word: item.word,
      translation: item.translation,
      pronunciation: item.pronunciation,
      example: item.miniPhrase,
    })),
    exercises,
    description: `Read short 2–3 letter ${pack.scriptName} words and answer beginner questions on them.`,
    rationale: `Script-to-Word Bridge: Practice 15 unique decodable words and short questions with zero in-lesson repetition.`,
    generatedAt: new Date().toISOString(),
  }
}

/**
 * Generate a randomized, zero-repetition Script-First Foundation Lesson.
 * Supports: 'script_vowels', 'script_consonants', 'script_matras', 'script_words'.
 */
export function generateScriptFoundationLesson({
  langId = 'hi',
  preferredLang = 'en',
  topicId = 'script_vowels',
}) {
  const pack = SCRIPT_FOUNDATION_PACKS[langId]
  if (!pack) {
    throw new Error(`No script foundation pack available for language "${langId}"`)
  }

  const targetLangMeta = getLanguageById(langId) || { name: langId, nativeName: langId }
  const alphabetMeta = alphabetDataByLanguage[langId]

  if (topicId === 'script_vowels') {
    return buildLetterOrMatraLesson({
      pack,
      items: pack.vowels,
      fallbackExtras: pack.matras.slice(0, 8),
      langId,
      preferredLang,
      topicId: 'script_vowels',
      stageTitle: `${targetLangMeta.name} Script: Vowels & Sounds`,
      stageNativeTitle: alphabetMeta?.vowelsTitle || pack.scriptName,
      conceptId: 'concept-script_vowels',
      prerequisiteConcepts: [],
    })
  }

  if (topicId === 'script_consonants') {
    return buildLetterOrMatraLesson({
      pack,
      items: pack.consonants,
      fallbackExtras: pack.matras.slice(0, 4),
      langId,
      preferredLang,
      topicId: 'script_consonants',
      stageTitle: `${targetLangMeta.name} Script: Core Consonants`,
      stageNativeTitle: alphabetMeta?.consonantsTitle || pack.scriptName,
      conceptId: 'concept-script_consonants',
      prerequisiteConcepts: ['concept-script_vowels'],
    })
  }

  if (topicId === 'script_matras') {
    return buildLetterOrMatraLesson({
      pack,
      items: pack.matras,
      fallbackExtras: [],
      langId,
      preferredLang,
      topicId: 'script_matras',
      stageTitle: `${targetLangMeta.name} Script: Vowel Signs & Blending`,
      stageNativeTitle: `${pack.scriptName} · Matras`,
      conceptId: 'concept-script_matras',
      prerequisiteConcepts: ['concept-script_consonants'],
      isMatra: true,
    })
  }

  return buildSmallWordsLesson({
    pack,
    langId,
    preferredLang,
  })
}
