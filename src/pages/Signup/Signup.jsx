import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth, getNextAuthRedirect } from '../../services/auth'
import Button from '../../components/Button'
import { useTheme } from '../../services/themeContext'

export default function Signup() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, loading: authLoading, signup, loginWithGoogle } = useAuth()
  const { tEn: t } = useTheme()

  useEffect(() => {
    if (!authLoading && user) {
      navigate(getNextAuthRedirect(user, location.state?.from?.pathname), { replace: true })
    }
  }, [user, authLoading, navigate, location.state])

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)

  const validate = () => {
    const newErrors = {}
    
    if (!formData.name.trim()) {
      newErrors.name = t('name_required')
    }
    
    if (!formData.email.trim()) {
      newErrors.email = t('email_required')
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = t('email_invalid')
    }
    
    if (!formData.password) {
      newErrors.password = t('password_required')
    } else if (formData.password.length < 6) {
      newErrors.password = t('password_min_6')
    }
    
    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = t('passwords_dont_match')
    }
    
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleGoogleSignup = async () => {
    setLoading(true)
    try {
      if (location.state?.from?.pathname) {
        sessionStorage.setItem('bharatlingo_requested_route', location.state.from.pathname)
      }
      const loggedUser = await loginWithGoogle()
      // Only navigate when local fallback returned a real user object (Supabase OAuth redirects browser itself via loggedUser.url)
      if (loggedUser && loggedUser.id && !loggedUser.url) {
        const destination = getNextAuthRedirect(loggedUser, location.state?.from?.pathname)
        navigate(destination, { replace: true })
      }
    } catch (error) {
      setErrors({ general: error.message || t('google_signin_failed') })
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!validate()) return
    
    setLoading(true)
    try {
      const result = await signup(formData.name, formData.email, formData.password)
      if (result?.requiresConfirmation) {
        navigate('/login', {
          state: {
            successMessage: t('check_email_confirm') || 'Registration successful! Please check your email to confirm your account before logging in.',
            email: formData.email,
          },
        })
      } else if (result?.user) {
        const destination = getNextAuthRedirect(result.user, location.state?.from?.pathname)
        navigate(destination)
      } else {
        navigate('/login', {
          state: {
            successMessage: t('account_created_success'),
            email: formData.email,
          },
        })
      }
    } catch (error) {
      setErrors({ general: error.message || t('failed_create_account') })
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
    if (errors[e.target.name]) {
      setErrors({
        ...errors,
        [e.target.name]: '',
      })
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] dark:bg-slate-950 flex items-center justify-center p-4">
      <motion.div
        className="w-full max-w-md"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-lg dark:shadow-slate-900/50 border border-transparent dark:border-slate-800 p-8">
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-full bg-[#0B8F62] flex items-center justify-center text-white font-bold text-2xl mx-auto mb-4 shadow-lg shadow-[#0B8F62]/30">
              भा
            </div>
            <h1 className="text-2xl font-bold text-[#25231F] dark:text-white mb-2">{t('create_account')}</h1>
            <p className="text-[#77736B] dark:text-slate-400">{t('start_journey')}</p>
          </div>

          {errors.general && (
            <div className="mb-4 p-3 bg-[#D84B42]/10 border border-[#D84B42] rounded-lg text-[#D84B42] text-sm">
              {errors.general}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-[#25231F] dark:text-slate-200 mb-1">
                {t('name') || t('enter_name')}
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className={`w-full px-4 py-2.5 border rounded-xl bg-white dark:bg-slate-800 text-[#25231F] dark:text-white placeholder-[#77736B] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B8F62] dark:focus:ring-emerald-500 transition-colors ${
                  errors.name ? 'border-[#D84B42] dark:border-red-500' : 'border-[#E8E6E0] dark:border-slate-700'
                }`}
                placeholder={t('enter_name')}
              />
              {errors.name && <p className="mt-1 text-sm text-[#D84B42] dark:text-red-400">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#25231F] dark:text-slate-200 mb-1">
                {t('email')}
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className={`w-full px-4 py-2.5 border rounded-xl bg-white dark:bg-slate-800 text-[#25231F] dark:text-white placeholder-[#77736B] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B8F62] dark:focus:ring-emerald-500 transition-colors ${
                  errors.email ? 'border-[#D84B42] dark:border-red-500' : 'border-[#E8E6E0] dark:border-slate-700'
                }`}
                placeholder={t('enter_email')}
              />
              {errors.email && <p className="mt-1 text-sm text-[#D84B42] dark:text-red-400">{errors.email}</p>}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-[#25231F] dark:text-slate-200 mb-1">
                {t('password')}
              </label>
              <input
                type="password"
                id="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                className={`w-full px-4 py-2.5 border rounded-xl bg-white dark:bg-slate-800 text-[#25231F] dark:text-white placeholder-[#77736B] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B8F62] dark:focus:ring-emerald-500 transition-colors ${
                  errors.password ? 'border-[#D84B42] dark:border-red-500' : 'border-[#E8E6E0] dark:border-slate-700'
                }`}
                placeholder={t('create_password')}
              />
              {errors.password && <p className="mt-1 text-sm text-[#D84B42] dark:text-red-400">{errors.password}</p>}
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-[#25231F] dark:text-slate-200 mb-1">
                {t('confirm_password')}
              </label>
              <input
                type="password"
                id="confirmPassword"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                className={`w-full px-4 py-2.5 border rounded-xl bg-white dark:bg-slate-800 text-[#25231F] dark:text-white placeholder-[#77736B] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B8F62] dark:focus:ring-emerald-500 transition-colors ${
                  errors.confirmPassword ? 'border-[#D84B42] dark:border-red-500' : 'border-[#E8E6E0] dark:border-slate-700'
                }`}
                placeholder={t('confirm_password')}
              />
              {errors.confirmPassword && <p className="mt-1 text-sm text-[#D84B42] dark:text-red-400">{errors.confirmPassword}</p>}
            </div>

            <Button type="submit" size="large" loading={loading} className="w-full">
              {t('create_account')}
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#E8E6E0] dark:border-slate-700" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white dark:bg-slate-900 text-[#77736B] dark:text-slate-400">{t('or_continue_with')}</span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="large"
              onClick={handleGoogleSignup}
              className="w-full flex items-center justify-center gap-3 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all border-[#E8E6E0] dark:border-slate-700"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>{t('continue_with_google')}</span>
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-[#77736B] dark:text-slate-400">
            {t('already_have_account')}{' '}
            <Link to="/login" className="text-[#0B8F62] dark:text-emerald-400 font-medium hover:underline">
              {t('log_in')}
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  )
}

