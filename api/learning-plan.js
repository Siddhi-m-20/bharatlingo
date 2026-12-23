import { generateLearningPlan } from '../server/services/lessonEngine.js'

const ALLOWED_ORIGINS = [
  process.env.FRONTEND_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null,
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
  'https://bharatlingo.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
].filter(Boolean)

function getAllowedOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return null
  if (ALLOWED_ORIGINS.includes(origin)) return origin
  if (process.env.NODE_ENV !== 'production') return origin
  return null
}

export default async function handler(req, res) {
  const allowedOrigin = getAllowedOrigin(req)
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    const {
      languageId = 'hi',
      ageRange = 'adult',
      goal = 'conversation',
      level = 'beginner',
      assessmentScore = null,
      dailyGoal = 10,
    } = body

    const plan = generateLearningPlan({
      languageId,
      ageRange,
      goal,
      level,
      assessmentScore,
      dailyGoal,
    })

    return res.status(200).json(plan)
  } catch (err) {
    console.error('[Vercel Serverless Learning Plan Error]', err)
    return res.status(500).json({ error: 'Could not generate learning plan.' })
  }
}
