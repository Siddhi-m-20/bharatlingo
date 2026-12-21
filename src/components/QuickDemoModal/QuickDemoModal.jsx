import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Volume2, X, Sparkles, CheckCircle2, ArrowRight, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ttsService } from '../../services/audio/AudioService'
import { getLanguageById } from '../../data/languages'
import Button from '../Button'

// Curated 3-step Duolingo-style micro-demo for every supported language (zero signup needed!)
const DEMO_DECKS = {
  hi: [
    { word: 'नमस्ते', pron: 'namaste', meaning: 'Hello / Greetings', options: ['Hello / Greetings', 'Water', 'Thank you', 'Goodbye'] },
    { word: 'धन्यवाद', pron: 'dhanyavaad', meaning: 'Thank you', options: ['Please', 'Thank you', 'Friend', 'House'] },
    { word: 'पानी', pron: 'paani', meaning: 'Water', options: ['Tea', 'Mango', 'Water', 'Book'] },
  ],
  mr: [
    { word: 'नमस्कार', pron: 'namaskaar', meaning: 'Hello / Greetings', options: ['Hello / Greetings', 'Water', 'Thank you', 'Home'] },
    { word: 'धन्यवाद', pron: 'dhanyavaad', meaning: 'Thank you', options: ['Goodbye', 'Thank you', 'Mother', 'Tea'] },
    { word: 'पाणी', pron: 'paani', meaning: 'Water', options: ['Fruit', 'Water', 'Friend', 'Food'] },
  ],
  ta: [
    { word: 'வணக்கம்', pron: 'vanakkam', meaning: 'Hello / Greetings', options: ['Hello / Greetings', 'Thank you', 'Water', 'House'] },
    { word: 'நன்றி', pron: 'nanri', meaning: 'Thank you', options: ['Goodbye', 'Please', 'Thank you', 'Friend'] },
    { word: 'தண்ணீர்', pron: 'thanneer', meaning: 'Water', options: ['Milk', 'Water', 'Food', 'Sun'] },
  ],
  te: [
    { word: 'నమస్కారం', pron: 'namaskaaram', meaning: 'Hello / Greetings', options: ['Hello / Greetings', 'Thank you', 'Water', 'Mother'] },
    { word: 'ధన్యవాదాలు', pron: 'dhanyavaadaalu', meaning: 'Thank you', options: ['Friend', 'Thank you', 'Home', 'Good morning'] },
    { word: 'నీళ్ళు', pron: 'neellu', meaning: 'Water', options: ['Water', 'Tea', 'Fruit', 'Book'] },
  ],
  bn: [
    { word: 'নমস্কার', pron: 'nomoshkaar', meaning: 'Hello / Greetings', options: ['Hello / Greetings', 'Thank you', 'Water', 'House'] },
    { word: 'ধন্যবাদ', pron: 'dhonnobaad', meaning: 'Thank you', options: ['Please', 'Friend', 'Thank you', 'Goodbye'] },
    { word: 'জল', pron: 'jol', meaning: 'Water', options: ['Tea', 'Water', 'Fruit', 'Sun'] },
  ],
  pa: [
    { word: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', pron: 'sat sri akaal', meaning: 'Hello / Greetings', options: ['Hello / Greetings', 'Thank you', 'Water', 'Home'] },
    { word: 'ਧੰਨਵਾਦ', pron: 'dhannvaad', meaning: 'Thank you', options: ['Goodbye', 'Thank you', 'Friend', 'Tea'] },
    { word: 'ਪਾਣੀ', pron: 'paani', meaning: 'Water', options: ['Water', 'Milk', 'Book', 'Food'] },
  ],
  gu: [
    { word: 'નમસ્તે', pron: 'namaste', meaning: 'Hello / Greetings', options: ['Hello / Greetings', 'Thank you', 'Water', 'Home'] },
    { word: 'આભાર', pron: 'aabhaar', meaning: 'Thank you', options: ['Please', 'Friend', 'Thank you', 'Tea'] },
    { word: 'પાણી', pron: 'paani', meaning: 'Water', options: ['Fruit', 'Water', 'Book', 'Sun'] },
  ],
  en: [
    { word: 'Good morning', pron: 'good mawr-ning', meaning: 'Morning greeting', options: ['Morning greeting', 'Goodbye', 'Thank you', 'Excuse me'] },
    { word: 'Thank you', pron: 'thangk yoo', meaning: 'Expressing gratitude', options: ['Asking for help', 'Expressing gratitude', 'Saying hello', 'Apologizing'] },
    { word: 'Excuse me', pron: 'ik-skyooz mee', meaning: 'Polite way to get attention', options: ['Polite way to get attention', 'Good night', 'See you soon', 'Welcome'] },
  ],
}

export default function QuickDemoModal({ isOpen, languageId = 'hi', onClose }) {
  const lang = getLanguageById(languageId) || { id: 'hi', name: 'Hindi', nativeName: 'हिन्दी' }
  const deck = DEMO_DECKS[languageId] || DEMO_DECKS.hi

  const [step, setStep] = useState(0)
  const [selected, setSelected] = useState(null)
  const [xp, setXp] = useState(0)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setStep(0)
      setSelected(null)
      setXp(0)
      setFinished(false)
      // Auto-play first word audio gently
      const first = (DEMO_DECKS[languageId] || DEMO_DECKS.hi)[0]
      if (first?.word) {
        setTimeout(() => ttsService.speak(first.word, languageId), 250)
      }
    } else {
      ttsService.stop()
    }
  }, [isOpen, languageId])

  if (!isOpen) return null

  const current = deck[step]
  const isCorrect = selected === current?.meaning

  const handleSelect = (option) => {
    if (selected !== null) return
    setSelected(option)
    if (option === current.meaning) {
      setXp((prev) => prev + 10)
    }
  }

  const handleNext = () => {
    if (step + 1 >= deck.length) {
      setFinished(true)
      try {
        localStorage.setItem('bharatlingo_demo_lang', languageId)
      } catch {}
    } else {
      const nextStep = step + 1
      setStep(nextStep)
      setSelected(null)
      const nextItem = deck[nextStep]
      if (nextItem?.word) {
        setTimeout(() => ttsService.speak(nextItem.word, languageId), 150)
      }
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md bg-white dark:bg-slate-900 border-2 border-[#E8E6E0] dark:border-slate-800 rounded-3xl shadow-2xl p-6 space-y-5"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-[#0B8F62] dark:text-emerald-300">
              <Sparkles size={12} />
              <span>30-Second {lang.name} Preview</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close demo"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Progress bar */}
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#0B8F62] rounded-full transition-all duration-300"
              style={{ width: `${finished ? 100 : Math.round(((step + (selected ? 1 : 0)) / deck.length) * 100)}%` }}
            />
          </div>

          {!finished ? (
            <div className="space-y-4">
              <p className="text-sm font-bold text-[#77736B] dark:text-slate-400">
                Listen & pick the meaning ({step + 1}/{deck.length})
              </p>

              {/* Hero word card with English pronunciation underneath */}
              <div className="p-4 rounded-2xl bg-[#F7F5EF] dark:bg-slate-800/80 border border-[#E8E6E0] dark:border-slate-700 flex items-center justify-between gap-3">
                <div>
                  <p className="text-2xl sm:text-3xl font-black text-[#25231F] dark:text-white leading-snug">
                    {current.word}
                  </p>
                  <p className="text-sm font-bold text-[#0B8F62] dark:text-emerald-300 mt-0.5">
                    {current.pron}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => ttsService.speak(current.word, languageId)}
                  className="w-12 h-12 rounded-2xl bg-[#0B8F62] hover:bg-[#0FB878] text-white flex items-center justify-center shadow-md shrink-0 cursor-pointer transition-transform active:scale-95"
                  title="Play pronunciation"
                >
                  <Volume2 size={20} />
                </button>
              </div>

              {/* Options */}
              <div className="grid grid-cols-1 gap-2.5">
                {current.options.map((opt) => {
                  const isPicked = selected === opt
                  const isRightOpt = opt === current.meaning
                  let cls = 'border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#25231F] dark:text-white hover:border-[#0B8F62] shadow-2xs'
                  if (selected !== null) {
                    if (isRightOpt) cls = 'border-[#2F9E69] bg-emerald-100 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-100'
                    else if (isPicked) cls = 'border-[#D84B42] bg-rose-100 dark:bg-rose-950/70 text-rose-950 dark:text-rose-100'
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={selected !== null}
                      onClick={() => handleSelect(opt)}
                      className={`w-full px-4 py-3 rounded-xl border-2 text-left text-sm font-bold transition-all cursor-pointer disabled:cursor-default ${cls}`}
                    >
                      {opt}
                    </button>
                  )
                })}
              </div>

              {selected !== null && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className={`text-sm font-black ${isCorrect ? 'text-[#2F9E69]' : 'text-[#D84B42]'}`}>
                    {isCorrect ? '✓ Spot on! +10 XP' : `Answer: ${current.meaning}`}
                  </span>
                  <Button onClick={handleNext} size="medium">
                    <span className="inline-flex items-center gap-1.5">
                      <span>{step + 1 >= deck.length ? 'Finish' : 'Next'}</span>
                      <ArrowRight size={15} />
                    </span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center space-y-4 py-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-[#0B8F62] flex items-center justify-center">
                <CheckCircle2 size={36} />
              </div>
              <div>
                <h3 className="text-2xl font-black text-[#25231F] dark:text-white">
                  You just learned 3 {lang.name} words!
                </h3>
                <p className="text-xs sm:text-sm text-[#77736B] dark:text-slate-400 mt-1">
                  Start your free personalized {lang.name} path with guided script tracing, audio, and daily streaks.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-black text-sm">
                <Zap size={16} fill="currentColor" />
                <span>+{xp} Preview XP Earned</span>
              </div>
              <div className="space-y-2 pt-2">
                <Link to="/signup" className="block">
                  <Button size="large" className="w-full justify-center font-black">
                    Save Progress & Start Free →
                  </Button>
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  Maybe later
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
