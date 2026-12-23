import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Volume2, RotateCcw, Check, ArrowRight, Eye } from 'lucide-react'
import { AudioService } from '../../services/audio/AudioService'
import { useTheme } from '../../services/themeContext'
import {
  buildGlyphTraceModel,
  evaluateTracePoint,
  computeTraceCoverage,
  getNextGuideCheckpoint,
} from '../../utils/glyphTraceEngine'

const COMPLETION_THRESHOLD = 74 // % of real glyph checkpoints covered to pass

function pointsToSvgPath(pts) {
  if (!pts || pts.length === 0) return ''
  if (pts.length === 1) {
    return `M ${pts[0].x} ${pts[0].y} L ${pts[0].x + 0.1} ${pts[0].y + 0.1}`
  }
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`
  }
  return d
}

export default function LetterWritingCanvas({
  character = 'अ',
  roman = 'a',
  example = 'अनार (Pomegranate)',
  languageId = 'hi',
  onMastered,
  onNext,
  currentIndex = 0,
  totalCount = 1,
  onClose,
  showTopBar = true,
}) {
  const { t, theme } = useTheme()
  const isDark = theme === 'dark'

  const [glyphModel, setGlyphModel] = useState(null)
  const [strokes, setStrokes] = useState([]) // Array of { points: [{x,y}] }
  const [coveredCount, setCoveredCount] = useState(0)
  const [isCompleted, setIsCompleted] = useState(false)
  const [offPathWarning, setOffPathWarning] = useState(false)
  const [sparkles, setSparkles] = useState([])
  const [guideDemoIndex, setGuideDemoIndex] = useState(-1) // >=0 while animated trace demo plays

  const svgRef = useRef(null)
  const isDrawingRef = useRef(false)
  const lastPointRef = useRef(null)
  const coveredSetRef = useRef(new Set())
  const offPathTimerRef = useRef(null)
  const demoTimerRef = useRef(null)

  // Extract pixel-exact Noto Sans glyph mask & ordered checkpoints (re-runs after web font loads)
  useEffect(() => {
    let cancelled = false

    const extract = () => {
      if (cancelled) return
      const model = buildGlyphTraceModel(character, languageId, isDark)
      if (model && !cancelled) {
        setGlyphModel(model)
      }
    }

    extract()
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(extract).catch(() => {})
    }

    return () => {
      cancelled = true
    }
  }, [character, languageId, isDark])

  // Reset state cleanly whenever character or language changes
  useEffect(() => {
    coveredSetRef.current = new Set()
    setStrokes([])
    setCoveredCount(0)
    setIsCompleted(false)
    setOffPathWarning(false)
    setSparkles([])
    setGuideDemoIndex(-1)
    isDrawingRef.current = false
    lastPointRef.current = null
    if (demoTimerRef.current) clearInterval(demoTimerRef.current)
    if (offPathTimerRef.current) clearTimeout(offPathTimerRef.current)
  }, [character, languageId])

  useEffect(() => {
    return () => {
      if (demoTimerRef.current) clearInterval(demoTimerRef.current)
      if (offPathTimerRef.current) clearTimeout(offPathTimerRef.current)
    }
  }, [])

  // Audio playback
  const handlePlayAudio = useCallback(() => {
    AudioService.speak(character, languageId)
  }, [character, languageId])

  useEffect(() => {
    const timer = setTimeout(() => {
      handlePlayAudio()
    }, 300)
    return () => clearTimeout(timer)
  }, [character, handlePlayAudio])

  const checkpoints = glyphModel?.checkpoints || []
  const coveragePercent = useMemo(
    () => computeTraceCoverage(coveredCount, checkpoints.length),
    [coveredCount, checkpoints.length]
  )

  const nextGuidePt = useMemo(
    () => getNextGuideCheckpoint(checkpoints, coveredSetRef.current),
    [checkpoints, coveredCount]
  )

  const spawnSparkle = (x, y) => {
    const id = Date.now() + Math.random()
    setSparkles((prev) => [...prev, { id, x, y }])
    setTimeout(() => {
      setSparkles((prev) => prev.filter((s) => s.id !== id))
    }, 800)
  }

  const handleReset = () => {
    coveredSetRef.current = new Set()
    setStrokes([])
    setCoveredCount(0)
    setIsCompleted(false)
    setOffPathWarning(false)
    setSparkles([])
    setGuideDemoIndex(-1)
    isDrawingRef.current = false
    lastPointRef.current = null
    if (demoTimerRef.current) clearInterval(demoTimerRef.current)
  }

  // Animated guide sweep along the real letter's ordered ink checkpoints
  const handleReplayGuide = () => {
    if (!checkpoints.length || isCompleted) return
    if (demoTimerRef.current) clearInterval(demoTimerRef.current)
    setGuideDemoIndex(0)
    let idx = 0
    demoTimerRef.current = setInterval(() => {
      idx += 1
      if (idx >= checkpoints.length) {
        clearInterval(demoTimerRef.current)
        demoTimerRef.current = null
        setGuideDemoIndex(-1)
      } else {
        setGuideDemoIndex(idx)
      }
    }, 55)
  }

  const getSvgPoint = (e) => {
    const svg = svgRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0
    const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0
    return {
      x: ((clientX - rect.left) / rect.width) * 300,
      y: ((clientY - rect.top) / rect.height) * 300,
    }
  }

  const triggerCompletion = (pt) => {
    setIsCompleted(true)
    setOffPathWarning(false)
    isDrawingRef.current = false
    if (pt) spawnSparkle(pt.x, pt.y)
    try {
      AudioService.playChime(true)
    } catch {}
    if (onMastered) {
      onMastered(character, 100)
    }
  }

  const processTraceSegment = (fromPt, toPt) => {
    if (!checkpoints.length || isCompleted) return false

    // Interpolate along fast pointer moves so checkpoints are never skipped
    const dist = fromPt ? Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y) : 0
    const steps = Math.max(1, Math.ceil(dist / 6))
    let anyOnGlyph = false
    let added = 0

    for (let sIdx = 1; sIdx <= steps; sIdx++) {
      const ratio = sIdx / steps
      const pt = fromPt
        ? { x: fromPt.x + (toPt.x - fromPt.x) * ratio, y: fromPt.y + (toPt.y - fromPt.y) * ratio }
        : toPt
      const { onGlyph, newlyCovered } = evaluateTracePoint(pt, checkpoints, coveredSetRef.current, 27)
      if (onGlyph) anyOnGlyph = true
      for (const idx of newlyCovered) {
        coveredSetRef.current.add(idx)
        added++
      }
    }

    if (added > 0) {
      const nextCount = coveredSetRef.current.size
      setCoveredCount(nextCount)
      const pct = computeTraceCoverage(nextCount, checkpoints.length)
      if (pct >= COMPLETION_THRESHOLD) {
        triggerCompletion(toPt)
      }
    }

    return anyOnGlyph
  }

  const handlePointerDown = (e) => {
    if (isCompleted || !glyphModel) return
    e.preventDefault()
    try {
      if (e.pointerId && e.target?.setPointerCapture) {
        e.target.setPointerCapture(e.pointerId)
      }
    } catch {}

    if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current)
      demoTimerRef.current = null
      setGuideDemoIndex(-1)
    }

    const pt = getSvgPoint(e)
    if (!pt) return
    isDrawingRef.current = true
    lastPointRef.current = pt

    const onGlyph = processTraceSegment(null, pt)
    if (onGlyph) {
      setOffPathWarning(false)
      setStrokes((prev) => [...prev, { points: [pt] }])
    } else {
      setOffPathWarning(true)
      if (offPathTimerRef.current) clearTimeout(offPathTimerRef.current)
      offPathTimerRef.current = setTimeout(() => setOffPathWarning(false), 1200)
    }
  }

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || isCompleted || !glyphModel) return
    e.preventDefault()
    const pt = getSvgPoint(e)
    if (!pt) return

    const prev = lastPointRef.current
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 2) return

    const onGlyph = processTraceSegment(prev, pt)
    lastPointRef.current = pt

    if (onGlyph) {
      setOffPathWarning(false)
      setStrokes((prevStrokes) => {
        if (prevStrokes.length === 0) return [{ points: [pt] }]
        const next = [...prevStrokes]
        const current = next[next.length - 1]
        next[next.length - 1] = { points: [...current.points, pt] }
        return next
      })
    } else {
      // Break current ink stroke if user wanders far off the authentic glyph
      setOffPathWarning(true)
      if (offPathTimerRef.current) clearTimeout(offPathTimerRef.current)
      offPathTimerRef.current = setTimeout(() => setOffPathWarning(false), 1200)
      setStrokes((prevStrokes) => {
        if (prevStrokes.length > 0 && prevStrokes[prevStrokes.length - 1].points.length > 0) {
          return [...prevStrokes, { points: [] }]
        }
        return prevStrokes
      })
    }
  }

  const handlePointerUp = (e) => {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false
    lastPointRef.current = null
    try {
      if (e?.pointerId && e?.target?.releasePointerCapture) {
        e.target.releasePointerCapture(e.pointerId)
      }
    } catch {}
  }

  const handleCheck = () => {
    if (!isCompleted) return
    try {
      AudioService.playVictory()
    } catch {}
    if (onMastered) onMastered(character, 100)
    if (onNext) onNext()
  }

  const activeGuideDot =
    guideDemoIndex >= 0 && checkpoints[guideDemoIndex]
      ? checkpoints[guideDemoIndex]
      : nextGuidePt

  return (
    <div className="w-full max-w-md mx-auto flex flex-col justify-between select-none">
      {/* ── TOP HEADER: Progress Bar & Exit ── */}
      {showTopBar && (
        <div className="flex items-center gap-3 mb-4 w-full">
          {onClose && (
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={t('close')}
            >
              ✕
            </button>
          )}

          <div className="flex-1 h-3.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden p-0.5 shadow-inner">
            <motion.div
              className="h-full bg-[#58CC02] rounded-full"
              initial={{ width: 0 }}
              animate={{
                width: `${Math.max(10, ((currentIndex + (isCompleted ? 1 : 0)) / Math.max(1, totalCount)) * 100)}%`,
              }}
              transition={{ duration: 0.4 }}
            />
          </div>

          <button
            onClick={handleReset}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title={t('reset_letter') || 'Reset Letter'}
          >
            <RotateCcw size={16} />
          </button>
        </div>
      )}

      {/* ── HEADER ROW: TITLE & CHARACTER PREVIEW ── */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="text-left">
          <h2 className="text-lg sm:text-xl font-black text-[#25231F] dark:text-white tracking-tight leading-tight">
            {t('trace_character') || 'Trace the character'}
          </h2>
          {example && (
            <p className="text-xs text-[#77736B] dark:text-slate-400 font-medium mt-0.5">
              {t('example') || 'Example'}: <span className="font-bold text-[#25231F] dark:text-slate-200">{example}</span>
            </p>
          )}
        </div>

        {/* Compact Character & Audio Speaker Capsule + Guide + Reset */}
        <div className="flex items-center gap-1.5 bg-[#F7F5EF] dark:bg-slate-800/90 p-1.5 rounded-2xl border border-[#E8E6E0] dark:border-slate-700/70 shadow-xs shrink-0">
          <button
            type="button"
            onClick={handlePlayAudio}
            className="w-8 h-8 rounded-xl bg-[#1CB0F6] hover:bg-[#0ea5e9] active:scale-95 text-white flex items-center justify-center shadow-xs transition-all cursor-pointer shrink-0"
            title={t('listen_pronunciation') || 'Listen to character pronunciation'}
          >
            <Volume2 size={16} className="fill-current" />
          </button>
          <button
            type="button"
            onClick={handleReplayGuide}
            disabled={isCompleted || !checkpoints.length}
            className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/60 disabled:opacity-40 text-amber-700 dark:text-amber-300 flex items-center justify-center shadow-xs transition-all cursor-pointer shrink-0"
            title={t('show_trace_guide') || 'Animate tracing guide'}
          >
            <Eye size={15} />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 active:scale-95 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-xs transition-all cursor-pointer shrink-0"
            title={t('reset_letter') || 'Reset Letter'}
          >
            <RotateCcw size={15} />
          </button>
          <div className="flex flex-col text-left pr-1 pl-1">
            <span className="text-2xl font-black text-[#25231F] dark:text-white leading-none">
              {character}
            </span>
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 mt-0.5 leading-none">
              {roman}
            </span>
          </div>
        </div>
      </div>

      {/* ── MAIN AUTHENTIC NOTO-SANS GLYPH TRACING CANVAS ── */}
      <div className="relative w-full aspect-square max-w-[280px] sm:max-w-[300px] mx-auto bg-slate-50 dark:bg-slate-950/70 rounded-3xl border-2 border-slate-200 dark:border-slate-800 shadow-inner p-3 flex flex-col items-center justify-center text-center overflow-hidden touch-none">
        {/* Live coverage badge in top-right corner */}
        <div className="absolute top-2.5 right-2.5 z-10 pointer-events-none flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-[11px] font-black text-[#0B8F62] dark:text-emerald-300 shadow-2xs">
          <span>{isCompleted ? '100%' : `${Math.min(99, Math.round((coveragePercent / COMPLETION_THRESHOLD) * 100))}%`}</span>
        </div>

        {/* Gentle off-path reminder pill */}
        <AnimatePresence>
          {offPathWarning && !isCompleted && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="absolute top-2.5 left-2.5 z-10 pointer-events-none px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 text-[10px] font-bold text-amber-800 dark:text-amber-300"
            >
              {t('follow_letter_shape') || 'Trace along the letter'}
            </motion.div>
          )}
        </AnimatePresence>

        <svg
          ref={svgRef}
          viewBox="0 0 300 300"
          className="w-full h-full cursor-crosshair select-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {/* Subtle Duolingo Grid Crosshairs */}
          <line
            x1="150"
            y1="20"
            x2="150"
            y2="280"
            stroke="#CBD5E1"
            className="dark:stroke-slate-800/80"
            strokeWidth="1.5"
            strokeDasharray="5 5"
          />
          <line
            x1="20"
            y1="150"
            x2="280"
            y2="150"
            stroke="#CBD5E1"
            className="dark:stroke-slate-800/80"
            strokeWidth="1.5"
            strokeDasharray="5 5"
          />

          {/* 1. 100% Authentic Noto Sans Reference Glyph (HiDPI raster, pixel-aligned to mask) */}
          {glyphModel?.guideImageUrl && !isCompleted && (
            <image
              href={glyphModel.guideImageUrl}
              x="0"
              y="0"
              width="300"
              height="300"
              preserveAspectRatio="xMidYMid meet"
              className="pointer-events-none select-none"
            />
          )}

          {/* 2. Completed Crisp Authentic Glyph (Vivid Blue, zero messy stroke overlap!) */}
          {glyphModel?.completedImageUrl && isCompleted && (
            <image
              href={glyphModel.completedImageUrl}
              x="0"
              y="0"
              width="300"
              height="300"
              preserveAspectRatio="xMidYMid meet"
              className="pointer-events-none select-none"
            />
          )}

          {/* 3. Subtle checkpoint guide dots for uncovered segments */}
          {!isCompleted &&
            checkpoints.map((cp, idx) => {
              if (coveredSetRef.current.has(idx)) return null
              return (
                <circle
                  key={`cp-${idx}`}
                  cx={cp.x}
                  cy={cp.y}
                  r="3"
                  fill="#1CB0F6"
                  opacity="0.28"
                  className="pointer-events-none"
                />
              )
            })}

          {/* 4. User's Smooth Real-Time Ink Strokes */}
          {!isCompleted &&
            strokes.map((st, idx) => {
              const d = pointsToSvgPath(st.points)
              if (!d) return null
              return (
                <path
                  key={`ink-${idx}`}
                  d={d}
                  stroke="#1CB0F6"
                  strokeWidth="22"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                  opacity="0.92"
                  className="pointer-events-none"
                />
              )
            })}

          {/* 5. Pulsing Next-Point Guide Ring on the Real Letter */}
          {!isCompleted && activeGuideDot && (
            <g
              transform={`translate(${activeGuideDot.x}, ${activeGuideDot.y})`}
              className="pointer-events-none transition-transform duration-75"
            >
              <circle r="18" fill="#1CB0F6" opacity="0.24" className="animate-ping" />
              <circle r="10" fill="#1CB0F6" stroke="#FFFFFF" strokeWidth="2.5" />
            </g>
          )}

          {/* 6. Sparkle completion bursts */}
          {sparkles.map((sp) => (
            <g key={sp.id} transform={`translate(${sp.x}, ${sp.y})`}>
              <circle r="14" fill="#FBBF24" opacity="0.8" className="animate-ping" />
              <circle r="7" fill="#10B981" />
            </g>
          ))}
        </svg>

        {/* Non-overlapping Bottom Completion Pill (keeps the traced letter 100% clearly visible!) */}
        <AnimatePresence>
          {isCompleted && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="absolute bottom-2.5 left-1/2 -translate-x-1/2 pointer-events-none inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#58CC02] text-white shadow-md whitespace-nowrap"
            >
              <Check size={15} strokeWidth={3.5} />
              <span className="text-xs font-black uppercase tracking-wider">
                {t('nicely_traced') || 'Nicely Traced!'}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── BOTTOM DUOLINGO ACTION BAR: CHECK / NEXT BUTTON ── */}
      <div className="pt-3">
        <button
          type="button"
          onClick={handleCheck}
          disabled={!isCompleted}
          className={`w-full py-3 rounded-2xl uppercase tracking-wider font-black text-sm flex items-center justify-center gap-2 transition-all ${
            isCompleted
              ? 'bg-[#58CC02] hover:bg-[#61E002] active:translate-y-0.5 active:shadow-none text-white shadow-[0_3px_0_#46a302] cursor-pointer'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed shadow-none'
          }`}
        >
          <span>{t('check_answer') || t('continue') || 'Check'}</span>
          {isCompleted && <ArrowRight size={16} strokeWidth={3} />}
        </button>
      </div>
    </div>
  )
}
