import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { getPronunciationForText } from '../../utils/indicTransliterator'
import { AudioService } from '../../services/audio/AudioService'

export default function MatchingExercise({
  prompt,
  pairs = [],
  onSubmit,
  onComplete,
  disabled = false,
  showResult = false,
  languageId = 'hi',
  showPronunciation = true,
  vocabPronMap = null,
}) {
  const [leftSelected, setLeftSelected] = useState(null)
  const [rightSelected, setRightSelected] = useState(null)
  const [matchedPairs, setMatchedPairs] = useState([])
  const [wrongMatch, setWrongMatch] = useState(null)
  const [shuffledRight, setShuffledRight] = useState([])

  useEffect(() => {
    setMatchedPairs([])
    setLeftSelected(null)
    setRightSelected(null)
    setWrongMatch(null)
    // Shuffle right column
    const rights = pairs.map((p) => p.meaning).sort(() => Math.random() - 0.5)
    setShuffledRight(rights)
  }, [pairs])

  const handleLeftClick = (word) => {
    if (disabled || showResult || matchedPairs.includes(word)) return
    try { AudioService.speak(word, languageId) } catch {}
    setLeftSelected(word)
    if (rightSelected) {
      checkMatch(word, rightSelected)
    }
  }

  const handleRightClick = (meaning) => {
    if (disabled || showResult) return
    const matchedWord = pairs.find((p) => p.meaning === meaning)?.word
    if (matchedWord && matchedPairs.includes(matchedWord)) return

    setRightSelected(meaning)
    if (leftSelected) {
      checkMatch(leftSelected, meaning)
    }
  }

  const checkMatch = (word, meaning) => {
    const isPair = pairs.some((p) => p.word === word && p.meaning === meaning)
    if (isPair) {
      const newMatched = [...matchedPairs, word]
      setMatchedPairs(newMatched)
      setLeftSelected(null)
      setRightSelected(null)
      setWrongMatch(null)

      if (newMatched.length === pairs.length) {
        setTimeout(() => {
          if (typeof onSubmit === 'function') onSubmit('matched_all')
          if (typeof onComplete === 'function') onComplete('matched_all')
        }, 400)
      }
    } else {
      setWrongMatch({ word, meaning })
      setTimeout(() => {
        setLeftSelected(null)
        setRightSelected(null)
        setWrongMatch(null)
      }, 700)
    }
  }

  return (
    <div className="space-y-6">
      <h3 className="text-xl md:text-2xl font-bold text-[#25231F] dark:text-white text-center mb-4">
        {prompt}
      </h3>

      <div className="grid grid-cols-2 gap-4 max-w-lg mx-auto">
        {/* Left Column (Target words) */}
        <div className="space-y-3">
          {pairs.map((pair, idx) => {
            const isMatched = matchedPairs.includes(pair.word)
            const isSelected = leftSelected === pair.word
            const isWrong = wrongMatch?.word === pair.word

            return (
              <motion.button
                key={`left-${idx}`}
                onClick={() => handleLeftClick(pair.word)}
                disabled={disabled || showResult || isMatched}
                whileTap={!isMatched ? { scale: 0.96 } : {}}
                className={`
                  w-full p-4 rounded-xl border-2 text-center font-semibold text-lg transition-all
                  ${isMatched
                    ? 'border-[#2F9E69] bg-[#2F9E69]/10 text-[#2F9E69] opacity-80 cursor-default'
                    : isWrong
                    ? 'border-[#D84B42] bg-[#D84B42]/15 text-[#D84B42] animate-shake'
                    : isSelected
                    ? 'border-[#0B8F62] dark:border-emerald-400 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-100 font-bold shadow-md ring-2 ring-emerald-500/40'
                    : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62]/50 text-[#25231F] dark:text-slate-100'
                  }
                `}
              >
                <div className="flex flex-col items-center justify-center gap-0.5">
                  <div className="flex items-center justify-center gap-2">
                    <span>{pair.word}</span>
                    {isMatched && <Check size={18} />}
                  </div>
                  {showPronunciation && getPronunciationForText(pair.word, languageId, vocabPronMap) && (
                    <span className="text-[11px] font-semibold text-[#0B8F62] dark:text-emerald-300/90">
                      {getPronunciationForText(pair.word, languageId, vocabPronMap)}
                    </span>
                  )}
                </div>
              </motion.button>
            )
          })}
        </div>

        {/* Right Column (Preferred meanings) */}
        <div className="space-y-3">
          {shuffledRight.map((meaning, idx) => {
            const matchedWord = pairs.find((p) => p.meaning === meaning)?.word
            const isMatched = matchedWord && matchedPairs.includes(matchedWord)
            const isSelected = rightSelected === meaning
            const isWrong = wrongMatch?.meaning === meaning

            return (
              <motion.button
                key={`right-${idx}`}
                onClick={() => handleRightClick(meaning)}
                disabled={disabled || showResult || isMatched}
                whileTap={!isMatched ? { scale: 0.96 } : {}}
                className={`
                  w-full p-4 rounded-xl border-2 text-center font-medium text-base transition-all
                  ${isMatched
                    ? 'border-[#2F9E69] bg-[#2F9E69]/10 text-[#2F9E69] opacity-80 cursor-default'
                    : isWrong
                    ? 'border-[#D84B42] bg-[#D84B42]/15 text-[#D84B42] animate-shake'
                    : isSelected
                    ? 'border-[#0B8F62] dark:border-emerald-400 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-100 font-bold shadow-md ring-2 ring-emerald-500/40'
                    : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62]/50 text-[#25231F] dark:text-slate-100'
                  }
                `}
              >
                <div className="flex items-center justify-center gap-2">
                  <span>{meaning}</span>
                  {isMatched && <Check size={18} />}
                </div>
              </motion.button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
