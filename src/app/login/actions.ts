'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

function encodeMessage(value: string) {
  return encodeURIComponent(value)
}

function getSiteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || ''
}

function safeNext(value: string) {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes(String.fromCharCode(92))) return null
  try {
    const target = new URL(value, 'https://brandmind.invalid')
    if (target.origin !== 'https://brandmind.invalid') return null
    return target.pathname + target.search + target.hash
  } catch {
    return null
  }
}

export async function login(formData: FormData): Promise<never> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const next = safeNext(String(formData.get('next') ?? ''))

  if (!email || !password) {
    const suffix = next ? `&next=${encodeURIComponent(next)}` : ''
    redirect(`/login?error=${encodeMessage('Enter your email and password.')}${suffix}`)
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    const message = error.message.toLowerCase().includes('email not confirmed')
      ? 'Please confirm your email address before signing in.'
      : error.message
    const suffix = next ? `&next=${encodeURIComponent(next)}` : ''
    redirect(`/login?error=${encodeMessage(message)}${suffix}`)
  }

  redirect(next || '/dashboard')
}

export async function signup(formData: FormData): Promise<never> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')
  const confirmation = String(formData.get('confirmation') ?? '')

  if (!email || !password || !confirmation) redirect(`/signup?error=${encodeMessage('Complete all fields.')}`)
  if (password.length < 6) redirect(`/signup?error=${encodeMessage('Password must be at least 6 characters.')}`)
  if (password !== confirmation) redirect(`/signup?error=${encodeMessage('Passwords do not match.')}`)

  const supabase = await createClient()
  const siteUrl = getSiteUrl()
  const emailRedirectTo = siteUrl ? `${siteUrl.replace(/\/$/, '')}/auth/confirm` : undefined

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: emailRedirectTo ? { emailRedirectTo } : undefined,
  })

  if (error) redirect(`/signup?error=${encodeMessage(error.message)}`)
  if (!data.user) redirect(`/signup?error=${encodeMessage('Account creation did not complete. Please try again.')}`)

  redirect(`/login?message=check-email&email=${encodeURIComponent(email)}`)
}
