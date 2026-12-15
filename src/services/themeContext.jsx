import { createContext, useContext, useState, useEffect } from 'react'
import { uiTranslations } from './uiTranslations.js'

const interpolateTranslation = (rawText, params) => {
  if (typeof rawText !== 'string') return ''
  if (!params || typeof params !== 'object') return rawText
  return Object.entries(params).reduce((acc, [k, v]) => {
    return acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
  }, rawText)
}

const resolveTranslation = (key, fallbackOrParams = null, maybeParams = null, lang = 'en') => {
  if (!key) return ''

  const isSecondArgParams = typeof fallbackOrParams === 'object' && fallbackOrParams !== null
  const fallback = isSecondArgParams ? null : (typeof fallbackOrParams === 'string' ? fallbackOrParams : null)
  const params = isSecondArgParams
    ? fallbackOrParams
    : (typeof maybeParams === 'object' && maybeParams !== null ? maybeParams : null)

  const entry = uiTranslations[key]
  let template = ''
  if (entry) {
    template = entry[lang] || entry['en'] || ''
  }

  if (!template) {
    if (fallback) {
      template = fallback
    } else if (key === 'step_x_of_y' && params) {
      template = `Step ${params.current} of ${params.total}`
    } else if (key === 'modules_count' && params) {
      template = `${params.count} Modules`
    } else if (key === 'matched_words_count' && params) {
      template = `Matched ${params.count} words`
    } else if (typeof key === 'string' && key.includes('_')) {
      template = key.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
    } else {
      template = String(key)
    }
  }

  return interpolateTranslation(template, params)
}

const defaultThemeContext = {
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  siteLanguage: 'en',
  setSiteLanguage: () => {},
  t: (key, fallback = null, params = null) => resolveTranslation(key, fallback, params, 'en'),
  tEn: (key, fallback = null, params = null) => resolveTranslation(key, fallback, params, 'en'),
}

// Singleton ThemeContext instance across Vite HMR Fast Refresh reloads
const ThemeContext =
  globalThis.__BHARATLINGO_THEME_CONTEXT__ ||
  (globalThis.__BHARATLINGO_THEME_CONTEXT__ = createContext(defaultThemeContext))

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem('bharatlingo_theme') || 'light'
    } catch (e) {
      return 'light'
    }
  })

  const [siteLanguage, setSiteLanguageState] = useState(() => {
    try {
      return localStorage.getItem('bharatlingo_site_lang') || 'en'
    } catch (e) {
      return 'en'
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('bharatlingo_theme', theme)
      // Apply Tailwind dark class for dark-mode utilities
      if (theme === 'dark') {
        document.documentElement.classList.add('dark')
        document.documentElement.style.colorScheme = 'dark'
      } else {
        document.documentElement.classList.remove('dark')
        document.documentElement.style.colorScheme = 'light'
      }
      // Apply data-theme attribute so CSS variable themes (saffron, emerald, dark) work
      document.documentElement.setAttribute('data-theme', theme)
    } catch (e) {
      console.error(e)
    }
  }, [theme])

  useEffect(() => {
    try {
      localStorage.setItem('bharatlingo_site_lang', siteLanguage)
    } catch (e) {
      console.error(e)
    }
  }, [siteLanguage])

  useEffect(() => {
    const handleLanguageChanged = (event) => {
      const langId = event.detail?.langId
      if (langId && langId !== siteLanguage) setSiteLanguageState(langId)
    }

    window.addEventListener('bharatlingo_site_lang_changed', handleLanguageChanged)
    return () => window.removeEventListener('bharatlingo_site_lang_changed', handleLanguageChanged)
  }, [siteLanguage])

  const VALID_THEMES = ['light', 'dark', 'saffron', 'emerald']
  const setTheme = (newTheme) => {
    if (VALID_THEMES.includes(newTheme)) {
      setThemeState(newTheme)
    }
  }

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  const setSiteLanguage = (langId) => {
    if (langId) {
      setSiteLanguageState(langId)
      try {
        localStorage.setItem('bharatlingo_site_lang', langId)
        window.dispatchEvent(new CustomEvent('bharatlingo_site_lang_changed', { detail: { langId } }))
      } catch (e) {
        console.error(e)
      }
    }
  }

  // Translation helper for UI labels
  const t = (key, fallbackOrParams = null, params = null) => {
    return resolveTranslation(key, fallbackOrParams, params, siteLanguage)
  }

  // Strictly English translation helper (used for pre-login & onboarding pages)
  const tEn = (key, fallbackOrParams = null, params = null) => {
    return resolveTranslation(key, fallbackOrParams, params, 'en')
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        siteLanguage,
        setSiteLanguage,
        t,
        tEn,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  return context || defaultThemeContext
}