import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useTheme } from '../../services/themeContext'
import Button from '../Button'
import { getPronunciationForText } from '../../utils/indicTransliterator'

export default function WordBank({
  prompt,
  wordBank = [],
  correctAnswer,
  onSubmit,
  disabled = false,
  showResult = false,
  isCorrect = false,
  languageId = 'hi',
  showPronunciation = true,
  vocabPronMap = null,
}) {
  const { t } = useTheme()
  const [selectedWords, setSelectedWords] = useState([])
  const [availableWords, setAvailableWords] = useState([])

  useEffect(() => {
    setAvailableWords(wordBank.map((word, idx) => ({ id: `${word}-${idx}`, word })))
    setSelectedWords([])
  }, [wordBank, correctAnswer])

  const handleSelectWord = (item) => {
    if (disabled || showResult) return
    setSelectedWords((prev) => [...prev, item])
    setAvailableWords((prev) => prev.filter((w) => w.id !== item.id))
  }

  const handleRemoveWord = (item) => {
    if (disabled || showResult) return
    setSelectedWords((prev) => prev.filter((w) => w.id !== item.id))
    setAvailableWords((prev) => [...prev, item])
  }

  const currentSentence = selectedWords.map((w) => w.word).join(' ')

  return (
    <div className="space-y-6">
      <h3 className="text-xl md:text-2xl font-semibold text-[#25231F] dark:text-white mb-4">
        {prompt}
      </h3>

      {/* Assemble Line */}
      <div className="min-h-[64px] p-4 bg-[#F7F5EF] dark:bg-slate-800/80 border-2 border-dashed border-[#D2CFC7] dark:border-slate-700 rounded-2xl flex flex-wrap gap-2 items-center">
        {selectedWords.length === 0 && (
          <p className="text-sm text-[#77736B] dark:text-slate-300 italic select-none">
            {t('tap_words_prompt') || 'Tap words below to build the sentence...'}
          </p>
        )}
        <AnimatePresence>
          {selectedWords.map((item) => {
            const pron = showPronunciation ? getPronunciationForText(item.word, languageId, vocabPronMap) : ''
            return (
              <motion.button
                key={item.id}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.8, opacity: 0 }}
                onClick={() => handleRemoveWord(item)}
                disabled={disabled || showResult}
                className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/70 border-2 border-[#0B8F62] dark:border-emerald-400 text-emerald-950 dark:text-emerald-100 font-bold rounded-xl shadow-sm hover:bg-emerald-100 dark:hover:bg-emerald-900/80 transition-colors flex flex-col items-center leading-tight"
              >
                <span>{item.word}</span>
                {pron && <span className="text-[10px] font-semibold text-[#0B8F62] dark:text-emerald-300 mt-0.5">{pron}</span>}
              </motion.button>
            )
          })}
        </AnimatePresence>
      </div>

      {/* Available Word Tiles */}
      <div className="flex flex-wrap gap-2.5 justify-center py-2">
        {availableWords.map((item) => {
          const pron = showPronunciation ? getPronunciationForText(item.word, languageId, vocabPronMap) : ''
          return (
            <motion.button
              key={item.id}
              onClick={() => handleSelectWord(item)}
              disabled={disabled || showResult}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="px-4 py-2 bg-white dark:bg-slate-800 border-2 border-[#E8E6E0] dark:border-slate-700 hover:border-[#0B8F62] dark:hover:border-emerald-400 text-[#25231F] dark:text-slate-100 font-semibold rounded-xl shadow-sm hover:shadow transition-all flex flex-col items-center leading-tight"
            >
              <span>{item.word}</span>
              {pron && <span className="text-[10px] font-semibold text-[#0B8F62] dark:text-emerald-300 mt-0.5">{pron}</span>}
            </motion.button>
          )
        })}
      </div>

      {/* Action Button */}
      {!showResult && (
        <div className="pt-2 flex justify-end">
          <Button
            onClick={() => onSubmit(currentSentence)}
            disabled={selectedWords.length === 0 || disabled}
          >
            {t('check_answer') || 'Check Answer'}
          </Button>
        </div>
      )}
    </div>
  )
}
