/**
 * ListeningExercise — Progressive Listening Intelligence for BharatLingo
 *
 * Levels:
 * - Level 1: Single Word Identification
 * - Level 2: Short Phrase Recognition
 * - Level 3: Full Sentence Comprehension
 * - Level 4: Mini Dialogue / Contextual Comprehension
 *
 * Features:
 * - Real TTS audio via central AudioButton & AudioService
 * - Normal vs Slow-speed replay
 * - Safe fallback if audio unavailable (never penalizes learner on audio failure)
 * - Dialogue / Audio Comprehension question format
 */

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import AudioButton from '../AudioButton/AudioButton'
import { ttsService, AUDIO_STATE } from '../../services/audio/AudioService'
import { Headphones, Sparkles, AlertCircle, Eye } from 'lucide-react'
import { useTheme } from '../../services/themeContext'
import { getPronunciationForText } from '../../utils/indicTransliterator'

export default function ListeningExercise({
  prompt,
  audioText,        // The text to speak
  audioTarget,      // Backward-compat alias
  options = [],
  correctAnswer,
  languageId = 'hi',
  selectedAnswer,
  onSelectAnswer,
  showResult = false,
  disabled = false,
  level = 2,        // 1 | 2 | 3 | 4
  comprehensionQuestion,
  showPronunciation = true,
  vocabPronMap = null,
}) {
  const { t } = useTheme()
  // Support both field names
  const textToSpeak = audioText || audioTarget || correctAnswer || ''
  const [hasPlayed, setHasPlayed] = useState(false)
  const [replayCount, setReplayCount] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [audioError, setAudioError] = useState(false)
  const [revealedDueToAudio, setRevealedDueToAudio] = useState(false)

  // Determine listening tier if not explicitly provided
  const inferredLevel = level || (
    textToSpeak.split(' ').length <= 1 ? 1 :
    textToSpeak.split(' ').length <= 3 ? 2 :
    textToSpeak.split(' ').length <= 6 ? 3 : 4
  )

  const levelInfo = {
    1: { name: t('level_1_single_word') || 'Level 1: Single Word', color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
    2: { name: t('level_2_short_phrase') || 'Level 2: Short Phrase', color: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30' },
    3: { name: t('level_3_full_sentence') || 'Level 3: Full Sentence', color: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30' },
    4: { name: t('level_4_mini_dialogue') || 'Level 4: Mini Dialogue', color: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  }[inferredLevel] || { name: t('listening_practice') || 'Listening Practice', color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' }

  // Show "tap to listen" hint after 1.5s if user hasn't played yet
  useEffect(() => {
    if (!hasPlayed) {
      const timer = setTimeout(() => setShowHint(true), 1500)
      return () => clearTimeout(timer)
    }
    setShowHint(false)
  }, [hasPlayed])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      ttsService.stop()
    }
  }, [])

  // Also stop when exercise changes (new textToSpeak)
  useEffect(() => {
    ttsService.stop()
    setHasPlayed(false)
    setReplayCount(0)
    setShowHint(false)
    setAudioError(false)
    setRevealedDueToAudio(false)
  }, [textToSpeak])

  const handleAudioStateChange = (state) => {
    if (state === AUDIO_STATE.PLAYING) {
      setHasPlayed(true)
      setAudioError(false)
      setReplayCount((prev) => prev + 1)
    } else if (state === AUDIO_STATE.ERROR) {
      setAudioError(true)
    }
  }

  if (!textToSpeak) {
    return (
      <div className="text-center py-8 text-[#D84B42]">
        <p className="font-semibold">⚠ {t('listening_exercise_missing') || 'Listening exercise: missing audio text'}</p>
        <p className="text-sm mt-1 text-[#77736B]">{t('needs_audio_text') || 'This exercise needs an audioText field.'}</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Level Badge Header */}
      <div className="flex items-center justify-between">
        <span className={`text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full border ${levelInfo.color} flex items-center gap-1`}>
          <Headphones size={13} />
          <span>{levelInfo.name}</span>
        </span>
        {replayCount > 0 && (
          <span className="text-[11px] font-bold text-[#77736B] dark:text-slate-400">
            {t('replays') || 'Replays'}: {replayCount}
          </span>
        )}
      </div>

      {/* Header Prompt */}
      <h3 className="text-xl md:text-2xl font-bold text-[#25231F] dark:text-white text-center">
        {comprehensionQuestion || prompt || (t('listen_carefully_prompt') || 'Listen carefully and select what you hear')}
      </h3>

      {/* Audio Controls Area */}
      <div className="flex flex-col items-center gap-3 py-3">
        {/* Main listen area */}
        <div className="flex items-center justify-center gap-4">
          {/* Normal speed */}
          <div className="flex flex-col items-center gap-2">
            <AudioButton
              text={textToSpeak}
              languageId={languageId}
              rate={0.88}
              variant="icon"
              size="large"
              label={t('play') || 'Play audio'}
              onStateChange={handleAudioStateChange}
              className="w-20 h-20 !rounded-3xl shadow-xl hover:scale-105 transition-transform"
            />
            <span className="text-xs font-semibold text-[#77736B] dark:text-slate-400">
              {hasPlayed ? `↻ ${t('replay') || 'Replay'} (1.0x)` : `▶ ${t('play') || 'Play'} (1.0x)`}
            </span>
          </div>

          {/* Slow speed */}
          <div className="flex flex-col items-center gap-2">
            <AudioButton
              text={textToSpeak}
              languageId={languageId}
              rate={0.52}
              variant="icon"
              size="medium"
              label={t('slow') || 'Play slowly'}
              onStateChange={handleAudioStateChange}
              className="w-14 h-14 !rounded-2xl shadow-md bg-[#3B82F6] hover:bg-[#2563EB] hover:scale-105 transition-transform"
            />
            <span className="text-xs font-semibold text-[#77736B] dark:text-slate-400">🐢 {t('slow') || 'Slow'} (0.5x)</span>
          </div>
        </div>

        {/* Audio Failure Fallback Notice */}
        <AnimatePresence>
          {audioError && !revealedDueToAudio && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-center max-w-md mx-auto space-y-2"
            >
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300 flex items-center justify-center gap-1.5">
                <AlertCircle size={14} />
                <span>{t('audio_unavailable') || 'Audio generation unavailable for this phrase.'}</span>
              </p>
              <button
                type="button"
                onClick={() => setRevealedDueToAudio(true)}
                className="text-xs font-bold text-[#0B8F62] hover:underline flex items-center justify-center gap-1 mx-auto cursor-pointer"
              >
                <Eye size={13} />
                <span>{t('reveal_text_practice') || 'Reveal text to practice without penalty'}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Revealed text fallback */}
        {revealedDueToAudio && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center max-w-md mx-auto"
          >
            <p className="text-xs text-[#77736B] uppercase font-bold tracking-wider mb-1">{t('spoken_phrase') || 'Spoken phrase:'}</p>
            <p className="text-lg font-bold text-[#0B8F62]">{textToSpeak}</p>
          </motion.div>
        )}

        {/* Hint text */}
        {showHint && !hasPlayed && !audioError && (
          <motion.p
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-xs text-[#77736B] dark:text-slate-400 mt-1 flex items-center gap-1"
          >
            <Sparkles size={13} className="text-[#F39A45]" />
            <span>{t('tap_speaker_hint') || 'Tap the speaker icon to listen to the audio'}</span>
          </motion.p>
        )}
      </div>

      {/* What did you hear? */}
      <p className="text-center text-xs font-bold text-[#77736B] dark:text-slate-400 uppercase tracking-wider">
        {comprehensionQuestion ? (t('select_correct_answer') || 'Select the correct answer:') : (t('what_did_you_hear') || 'What did you hear?')}
      </p>

      {/* Option Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg mx-auto">
        {options.map((option, index) => {
          const isSelected = selectedAnswer === option
          const isCorrect = option === correctAnswer

          let cardStyle = 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62]/60 dark:hover:border-emerald-400/70 text-[#25231F] dark:text-white'

          if (isSelected) {
            if (showResult) {
              cardStyle = isCorrect
                ? 'border-[#2F9E69] bg-emerald-100 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-extrabold shadow-md'
                : 'border-[#D84B42] bg-rose-100 text-rose-950 dark:bg-rose-950/70 dark:text-rose-100 dark:border-rose-400 font-extrabold'
            } else {
              cardStyle = 'border-[#0B8F62] bg-emerald-50 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-bold shadow-sm ring-2 ring-emerald-500/40'
            }
          } else if (showResult && isCorrect) {
            cardStyle = 'border-[#2F9E69] bg-emerald-100 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-100 dark:border-emerald-400 font-bold'
          }

          const optionPron = showPronunciation ? getPronunciationForText(option, languageId, vocabPronMap) : ''

          return (
            <motion.button
              key={index}
              type="button"
              onClick={() => !showResult && !disabled && onSelectAnswer(option)}
              disabled={showResult || disabled}
              whileHover={!showResult && !disabled ? { scale: 1.02, y: -1 } : {}}
              whileTap={!showResult && !disabled ? { scale: 0.98 } : {}}
              className={`p-4 rounded-2xl border-2 text-center text-base font-bold transition-all flex flex-col items-center justify-center gap-0.5 ${cardStyle} ${showResult || disabled ? 'cursor-default' : 'cursor-pointer'}`}
            >
              <span>{option}</span>
              {optionPron && (
                <span className="text-[11px] font-semibold text-[#0B8F62] dark:text-emerald-300/90 opacity-90">
                  {optionPron}
                </span>
              )}
            </motion.button>
          )
        })}
      </div>

      {/* Spoken Text Reveal on Answer */}
      {showResult && (
        <div className="p-3 bg-[#F7F5EF] dark:bg-slate-800/80 rounded-2xl border border-[#E8E6E0] dark:border-slate-700 text-center max-w-lg mx-auto">
          <p className="text-xs text-[#77736B] dark:text-slate-400">
            {t('audio_text') || 'Audio Text'}:&nbsp;
            <span className="font-bold text-[#0B8F62] dark:text-[#34D399]">{textToSpeak}</span>
            {getPronunciationForText(textToSpeak, languageId, vocabPronMap) && (
              <span className="ml-1.5 text-[#77736B] dark:text-slate-300 font-semibold">
                ({getPronunciationForText(textToSpeak, languageId, vocabPronMap)})
              </span>
            )}
          </p>
        </div>
      )}
    </div>
  )
}
