'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

function encodeMessage(value: string) {
  return encodeURIComponent(value)
}

export async function login(formData: FormData): Promise<never> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    redirect(`/login?error=${encodeMessage('Enter your email and password.')}`)
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    redirect(`/login?error=${encodeMessage(error.message)}`)
  }

  redirect('/dashboard')
}

export async function signup(formData: FormData): Promise<never> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const confirmation = String(formData.get('confirmation') ?? '')

  if (!email || !password || !confirmation) {
    redirect(`/signup?error=${encodeMessage('Complete all fields.')}`)
  }

  if (password.length < 6) {
    redirect(`/signup?error=${encodeMessage('Password must be at least 6 characters.')}`)
  }

  if (password !== confirmation) {
    redirect(`/signup?error=${encodeMessage('Passwords do not match.')}`)
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signUp({
    email,
    password,
  })

  if (error) {
    redirect(`/signup?error=${encodeMessage(error.message)}`)
  }

  redirect('/login?message=check-email')
}
