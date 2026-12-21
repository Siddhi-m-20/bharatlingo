import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Puzzle, RotateCcw } from 'lucide-react'
import AudioButton from '../AudioButton'
import Button from '../Button'
import { useTheme } from '../../services/themeContext'
import { AudioService } from '../../services/audio/AudioService'

/**
 * Interactive Duolingo-style Syllable & Word Assembly Puzzle.
 *
 * Mode 1 (`matra`): Snap a base consonant tile + a vowel matra tile together
 *   to form a live blended Indic syllable (e.g. क + ि = कि).
 * Mode 2 (`word`): Snap individual akshara/letter puzzle tiles in order
 *   to construct a decodable short word (e.g. प + ा + ल = पाल / ப + ா + ல் = பால்).
 */
export default function SyllableAssemblyExercise({
  exercise,
  languageId = 'hi',
  showPronunciation = true,
  onSubmit,
  disabled = false,
  showResult = false,
}) {
  const { t } = useTheme()
  const mode = exercise?.assemblyMode || 'matra'

  // Mode 1: Matra snap state
  const [pickedConsonant, setPickedConsonant] = useState(null)
  const [pickedMatra, setPickedMatra] = useState(null)

  // Mode 2: Word akshara tiles state
  const [selectedIndices, setSelectedIndices] = useState([])

  // Reset cleanly whenever exercise changes
  useEffect(() => {
    setPickedConsonant(null)
    setPickedMatra(null)
    setSelectedIndices([])
  }, [exercise?.id])

  const tilePool = Array.isArray(exercise?.tilePool) ? exercise.tilePool : []

  const assembledText = mode === 'matra'
    ? (pickedConsonant && pickedMatra ? `${pickedConsonant.value}${pickedMatra.value}` : '')
    : selectedIndices.map((idx) => tilePool[idx]?.char || '').join('')

  const canCheck = mode === 'matra'
    ? Boolean(pickedConsonant && pickedMatra)
    : selectedIndices.length > 0

  const handleToggleWordTile = (idx) => {
    if (disabled || showResult) return
    const tile = tilePool[idx]
    if (tile?.char) {
      try { AudioService.speak(tile.char, languageId) } catch {}
    }
    if (selectedIndices.includes(idx)) {
      setSelectedIndices((prev) => prev.filter((i) => i !== idx))
    } else {
      setSelectedIndices((prev) => [...prev, idx])
    }
  }

  const handleClear = () => {
    if (disabled || showResult) return
    setPickedConsonant(null)
    setPickedMatra(null)
    setSelectedIndices([])
  }

  const handleSubmit = () => {
    if (disabled || showResult || !canCheck) return
    onSubmit(assembledText)
  }

  return (
    <div className="space-y-5">
      {/* Header badge & prompt */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
          <Puzzle size={12} />
          <span>{t('syllable_assembly_badge') || 'Syllable Assembly'}</span>
        </span>
        {exercise?.audioText && (
          <AudioButton text={exercise.audioText} languageId={languageId} />
        )}
      </div>

      <h3 className="text-lg md:text-xl font-extrabold text-[#25231F] dark:text-white">
        {exercise?.prompt}
      </h3>

      {/* Live Assembled Preview Slot */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-[#F7F5EF] via-white to-indigo-50/40 dark:from-slate-800/80 dark:via-slate-900 dark:to-indigo-950/20 border-2 border-[#E8E6E0] dark:border-slate-700 flex flex-col items-center justify-center gap-2 min-h-[104px]">
        {mode === 'matra' ? (
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <div className={`min-w-[58px] h-14 px-3 rounded-xl border-2 border-dashed flex items-center justify-center text-2xl font-black transition-all ${
              pickedConsonant
                ? 'border-[#0B8F62] bg-emerald-50 dark:bg-emerald-950/50 text-[#25231F] dark:text-white'
                : 'border-slate-300 dark:border-slate-600 text-slate-400 text-xs font-bold'
            }`}>
              {pickedConsonant ? pickedConsonant.label : (t('pick_consonant_slot') || 'Consonant')}
            </div>
            <span className="text-lg font-black text-slate-400">+</span>
            <div className={`min-w-[58px] h-14 px-3 rounded-xl border-2 border-dashed flex items-center justify-center text-2xl font-black transition-all ${
              pickedMatra
                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-[#25231F] dark:text-white'
                : 'border-slate-300 dark:border-slate-600 text-slate-400 text-xs font-bold'
            }`}>
              {pickedMatra ? pickedMatra.vowel || pickedMatra.label : (t('pick_matra_slot') || 'Vowel Sign')}
            </div>
            <span className="text-lg font-black text-slate-400">=</span>
            <motion.div
              key={assembledText || 'empty'}
              initial={{ scale: 0.85, opacity: 0.6 }}
              animate={{ scale: 1, opacity: 1 }}
              className={`min-w-[74px] h-14 px-4 rounded-xl border-2 flex items-center justify-center text-3xl font-black shadow-xs ${
                assembledText
                  ? 'border-[#0B8F62] bg-white dark:bg-slate-800 text-[#0B8F62] dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 text-slate-300'
              }`}
            >
              {assembledText || '?'}
            </motion.div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 w-full">
            <div className="flex items-center justify-center gap-2 flex-wrap min-h-[52px]">
              {selectedIndices.length === 0 ? (
                <span className="text-sm font-semibold text-slate-400 dark:text-slate-500">
                  {t('tap_tiles_to_build') || 'Tap tiles below in order to snap the word together'}
                </span>
              ) : (
                selectedIndices.map((tileIdx, pos) => {
                  const tile = tilePool[tileIdx]
                  return (
                    <motion.button
                      key={`${tileIdx}-${pos}`}
                      type="button"
                      initial={{ scale: 0.85, y: 6 }}
                      animate={{ scale: 1, y: 0 }}
                      onClick={() => handleToggleWordTile(tileIdx)}
                      disabled={disabled || showResult}
                      className="px-3.5 py-2 rounded-xl border-2 border-[#0B8F62] bg-emerald-50 dark:bg-emerald-950/50 text-[#25231F] dark:text-white flex flex-col items-center cursor-pointer"
                    >
                      <span className="text-xl font-black leading-none">{tile?.char}</span>
                      {showPronunciation && tile?.roman && (
                        <span className="text-[11px] font-bold text-[#0B8F62] dark:text-emerald-300 mt-0.5">
                          {tile.roman}
                        </span>
                      )}
                    </motion.button>
                  )
                })
              )}
            </div>
            {assembledText && (
              <div className="text-sm font-black text-[#0B8F62] dark:text-emerald-300 tracking-wide">
                → {assembledText}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive Puzzle Tile Banks */}
      {mode === 'matra' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-xs font-black uppercase tracking-wider text-[#77736B] dark:text-slate-400">
              1. {t('pick_consonant_slot') || 'Consonant'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(exercise?.consonantChoices || []).map((c, idx) => {
                const isSelected = pickedConsonant?.value === c.value
                return (
                  <motion.button
                    key={idx}
                    type="button"
                    whileTap={!disabled && !showResult ? { scale: 0.96 } : {}}
                    onClick={() => {
                      if (disabled || showResult) return
                      setPickedConsonant(c)
                      try { AudioService.speak(c.value, languageId) } catch {}
                    }}
                    disabled={disabled || showResult}
                    className={`p-3 rounded-xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#0B8F62] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 ring-2 ring-emerald-500/30'
                        : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62]/50 text-[#25231F] dark:text-white'
                    }`}
                  >
                    <span className="text-2xl font-black leading-none">{c.label}</span>
                    {showPronunciation && c.subLabel && (
                      <span className="text-[11px] font-bold text-[#0B8F62] dark:text-emerald-300 mt-1">
                        {c.subLabel}
                      </span>
                    )}
                  </motion.button>
                )
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-black uppercase tracking-wider text-[#77736B] dark:text-slate-400">
              2. {t('pick_matra_slot') || 'Vowel Sign'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(exercise?.matraChoices || []).map((m, idx) => {
                const isSelected = pickedMatra?.value === m.value
                return (
                  <motion.button
                    key={idx}
                    type="button"
                    whileTap={!disabled && !showResult ? { scale: 0.96 } : {}}
                    onClick={() => {
                      if (disabled || showResult) return
                      setPickedMatra(m)
                      if (pickedConsonant) {
                        try { AudioService.speak(`${pickedConsonant.value}${m.value}`, languageId) } catch {}
                      }
                    }}
                    disabled={disabled || showResult}
                    className={`p-3 rounded-xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-950 dark:text-indigo-100 ring-2 ring-indigo-500/30'
                        : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-400/60 text-[#25231F] dark:text-white'
                    }`}
                  >
                    <span className="text-2xl font-black leading-none">
                      {pickedConsonant ? `${pickedConsonant.value}${m.value}` : (m.vowel || m.label)}
                    </span>
                    {showPronunciation && m.subLabel && (
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 mt-1">
                        +{m.subLabel}
                      </span>
                    )}
                  </motion.button>
                )
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {tilePool.map((tile, idx) => {
            const isPicked = selectedIndices.includes(idx)
            return (
              <motion.button
                key={idx}
                type="button"
                whileTap={!disabled && !showResult && !isPicked ? { scale: 0.95 } : {}}
                onClick={() => handleToggleWordTile(idx)}
                disabled={disabled || showResult || isPicked}
                className={`min-w-[68px] px-4 py-3 rounded-2xl border-2 flex flex-col items-center justify-center transition-all ${
                  isPicked
                    ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 opacity-35 cursor-not-allowed'
                    : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62] text-[#25231F] dark:text-white shadow-xs cursor-pointer'
                }`}
              >
                <span className="text-2xl font-black leading-none">{tile.char}</span>
                {showPronunciation && tile.roman && (
                  <span className="text-[11px] font-bold text-[#0B8F62] dark:text-emerald-300 mt-1">
                    {tile.roman}
                  </span>
                )}
              </motion.button>
            )
          })}
        </div>
      )}

      {/* Action buttons */}
      {!showResult && (
        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled || !canCheck}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>{t('reset_label') || 'Clear'}</span>
          </button>
          <Button
            onClick={handleSubmit}
            disabled={disabled || !canCheck}
            size="large"
            className="flex-1 max-w-xs"
          >
            {t('check_answer') || 'Check Answer'}
          </Button>
        </div>
      )}
    </div>
  )
}
