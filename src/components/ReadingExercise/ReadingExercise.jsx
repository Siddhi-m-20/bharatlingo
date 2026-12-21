import { useState } from 'react'
import { motion } from 'framer-motion'
import { Volume2, BookOpen } from 'lucide-react'
import { AudioService } from '../../services/audio/AudioService'
import { useTheme } from '../../services/themeContext'
import { getPronunciationForText } from '../../utils/indicTransliterator'

export default function ReadingExercise({
  prompt,
  passage,
  question,
  options = [],
  correctAnswer,
  languageId,
  onSubmit,
  disabled,
  showResult,
  showPronunciation = true,
  vocabPronMap = null,
}) {
  const { t } = useTheme()
  const [selectedOption, setSelectedOption] = useState(null)

  const handleSelect = (opt) => {
    if (disabled || showResult) return
    setSelectedOption(opt)
    onSubmit(opt)
  }

  const playPassageAudio = () => {
    if (passage) {
      AudioService.speak(passage, languageId || 'hi')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
          <BookOpen className="w-4 h-4" /> {t('reading_comprehension') || 'Reading Comprehension'}
        </div>
        {passage && (
          <button
            type="button"
            onClick={playPassageAudio}
            className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400 hover:scale-105 active:scale-95 transition-all shadow-sm"
            title={t('listen_to_passage') || 'Listen to passage'}
          >
            <Volume2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Passage Box */}
      <div className="p-5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 shadow-inner space-y-2">
        <p className="text-base md:text-lg font-medium leading-relaxed text-slate-900 dark:text-slate-100">
          {passage}
        </p>
        {showPronunciation && getPronunciationForText(passage, languageId, vocabPronMap) && (
          <p className="text-xs md:text-sm font-medium italic text-[#0B8F62] dark:text-emerald-300/90 leading-relaxed pt-1 border-t border-amber-200/60 dark:border-amber-800/40">
            {getPronunciationForText(passage, languageId, vocabPronMap)}
          </p>
        )}
      </div>

      {/* Question */}
      <div>
        <h4 className="text-base md:text-lg font-bold text-slate-900 dark:text-white mb-1">
          {question || prompt}
        </h4>
        {showPronunciation && question && getPronunciationForText(question, languageId, vocabPronMap) && (
          <p className="text-xs font-semibold text-[#0B8F62] dark:text-emerald-300/90 mb-3">
            {getPronunciationForText(question, languageId, vocabPronMap)}
          </p>
        )}

        {/* Options */}
        <div className="space-y-2.5 mt-2">
          {options.map((option, index) => {
            const isSelected = selectedOption === option
            const optionPron = showPronunciation ? getPronunciationForText(option, languageId, vocabPronMap) : ''
            let btnStyle =
              'w-full p-4 rounded-xl border-2 text-left font-medium transition-all text-sm md:text-base cursor-pointer'

            if (showResult) {
              if (option === correctAnswer) {
                btnStyle += ' border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-bold'
              } else if (isSelected) {
                btnStyle += ' border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 font-bold'
              } else {
                btnStyle += ' border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#25231F] dark:text-slate-300 opacity-60'
              }
            } else if (isSelected) {
              btnStyle += ' border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100'
            } else {
              btnStyle += ' border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#25231F] dark:text-slate-100 hover:border-amber-400 dark:hover:border-amber-400/70'
            }

            return (
              <motion.button
                key={index}
                type="button"
                className={btnStyle}
                onClick={() => handleSelect(option)}
                disabled={disabled || showResult}
                whileHover={!showResult && !disabled ? { scale: 1.01 } : {}}
                whileTap={!showResult && !disabled ? { scale: 0.99 } : {}}
              >
                <span className="block">{option}</span>
                {optionPron && (
                  <span className="block text-xs font-semibold text-[#0B8F62] dark:text-emerald-300/90 mt-0.5">
                    {optionPron}
                  </span>
                )}
              </motion.button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
