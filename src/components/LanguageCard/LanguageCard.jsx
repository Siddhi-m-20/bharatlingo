import { motion } from 'framer-motion'
import LanguageFlag from '../LanguageFlag/LanguageFlag'

export default function LanguageCard({ 
  language, 
  selected = false, 
  onClick, 
  disabled = false,
  className = ''
}) {
  return (
    <motion.div
      className={`
        relative p-3.5 sm:p-4 rounded-2xl border-2 cursor-pointer transition-all duration-200
        ${selected 
          ? 'border-[#0B8F62] dark:border-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 shadow-lg ring-2 ring-[#0B8F62]/40' 
          : 'border-[#E8E6E0] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0B8F62]/50 hover:shadow-md'
        }
        ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
        ${className}
      `}
      onClick={!disabled ? onClick : undefined}
      whileHover={!disabled ? { y: -3 } : {}}
      whileTap={!disabled ? { scale: 0.98 } : {}}
    >
      {selected && (
        <motion.div
          className="absolute top-2.5 right-2.5 w-5 h-5 sm:w-6 sm:h-6 bg-[#0B8F62] dark:bg-emerald-500 rounded-full flex items-center justify-center shadow-sm"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
        >
          <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        </motion.div>
      )}
      
      <div className="mb-2.5 flex items-center gap-2">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-700/80 ring-1 ring-black/5 dark:ring-white/15 shadow-xs">
          <LanguageFlag languageId={language.id} size={26} />
        </span>
      </div>
      <h3 className={`text-base sm:text-lg font-bold leading-snug mb-0.5 transition-colors ${selected ? 'text-emerald-950 dark:text-emerald-100 font-extrabold' : 'text-[#25231F] dark:text-white'}`}>
        {language.name}
      </h3>
      <p className={`text-xs sm:text-sm transition-colors ${selected ? 'text-emerald-700 dark:text-emerald-200 font-semibold' : 'text-[#77736B] dark:text-slate-300'}`}>
        {language.nativeName}
      </p>
    </motion.div>
  )
}
