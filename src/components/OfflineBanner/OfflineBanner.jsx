import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { WifiOff, Wifi } from 'lucide-react'
import { useTheme } from '../../services/themeContext'

/**
 * Production Network Resilience Banner.
 * Reassures learners when their connection drops that local progress is safe
 * and will sync automatically when back online.
 */
export default function OfflineBanner() {
  const { t } = useTheme()
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  )
  const [justReconnected, setJustReconnected] = useState(false)

  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false)
      setJustReconnected(false)
    }
    const handleOnline = () => {
      setIsOnline(true)
      setJustReconnected(true)
      setTimeout(() => setJustReconnected(false), 3200)
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  const visible = !isOnline || justReconnected

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: -48, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -48, opacity: 0 }}
          role="status"
          aria-live="polite"
          className={`fixed top-0 left-0 right-0 z-50 px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 shadow-md ${
            !isOnline
              ? 'bg-amber-600 text-white'
              : 'bg-[#0B8F62] text-white'
          }`}
        >
          {!isOnline ? (
            <>
              <WifiOff size={14} />
              <span>
                {t('offline_banner_msg') || 'You are offline — progress is saved locally and will sync when you reconnect.'}
              </span>
            </>
          ) : (
            <>
              <Wifi size={14} />
              <span>{t('online_restored_msg') || 'Back online! Your progress is syncing.'}</span>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
