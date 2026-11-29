'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { headers, cookies } from 'next/headers'
import {googleSignInStatus} from '@/lib/auth/google-provider'
import {safeLocalNext,trustedAuthOrigin} from '@/lib/auth/auth-redirect'
import {encryptSocialToken} from '@/lib/social/social-token-crypto'
import {randomBytes} from 'node:crypto'

function encodeMessage(value: string) {
  return encodeURIComponent(value)
}

function getSiteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || ''
}

async function currentAuthOrigin() {
 const h=await headers();
 const allowed=trustedAuthOrigin(h.get('x-forwarded-host')||h.get('host'),h.get('x-forwarded-proto')||'https');
 const configured=getSiteUrl();
 return allowed||configured||'';
}

export async function login(formData: FormData): Promise<never> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const next = safeLocalNext(String(formData.get('next') ?? ''),'/dashboard')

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

  redirect('/auth/continue?next='+encodeURIComponent(next))
}

export async function signup(formData: FormData): Promise<never> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')
  const confirmation = String(formData.get('confirmation') ?? '')

  if (!email || !password || !confirmation) redirect(`/signup?error=${encodeMessage('Complete all fields.')}`)
  if (password.length < 6) redirect(`/signup?error=${encodeMessage('Password must be at least 6 characters.')}`)
  if (password !== confirmation) redirect(`/signup?error=${encodeMessage('Passwords do not match.')}`)

  const supabase = await createClient()
  const siteUrl = await currentAuthOrigin()
  const emailRedirectTo = siteUrl ? `${siteUrl.replace(/\/$/, '')}/auth/confirm` : undefined

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: emailRedirectTo ? { emailRedirectTo } : undefined,
  })

  if (error) {
    if(error.code==='user_already_exists'||error.code==='email_exists')redirect('/login?message=use-signin');
    redirect(`/signup?error=${encodeMessage('Account creation could not complete. If you already have an account, sign in instead.')}`);
  }
  if (!data.user) redirect(`/signup?error=${encodeMessage('Account creation did not complete. Please try again.')}`)

  // Supabase may return an obfuscated existing user with no identities.
  // Keep the response generic until ownership of the email is established.
  if(data.user.identities?.length===0)redirect('/login?message=signup-check');
  if(data.session)redirect("/auth/continue?next=%2Fdashboard");
  redirect("/login?message=check-email")
}

export async function loginWithGoogle(formData: FormData): Promise<never> {
 const next=safeLocalNext(String(formData.get('next')??''),'/dashboard');
 const origin=await currentAuthOrigin();
 if(!origin)redirect('/login?error='+encodeMessage('Google login domain is not configured.'));
 const supabase=await createClient();
 if(await googleSignInStatus()!=="enabled")redirect('/login?error='+encodeMessage('Google sign-in is currently unavailable. Please use email to sign in.')+'&next='+encodeURIComponent(next));
 const intent=formData.get('intent')==='signup'?'signup':'login';
 const nonce=randomBytes(24).toString('base64url');
 const startedAt=Date.now();
 const store=await cookies();
 store.set('arstar_google_intent',await encryptSocialToken(JSON.stringify({kind:'google-auth-intent-v1',intent,nonce,startedAt})),{httpOnly:true,secure:origin.startsWith('https:'),sameSite:'lax',path:'/auth/callback',maxAge:600});
 const redirectTo=origin+'/auth/callback?'+new URLSearchParams({next,intentNonce:nonce}).toString();
 const {data,error}=await supabase.auth.signInWithOAuth({
  provider:'google',options:{redirectTo,queryParams:{prompt:'select_account'}}
 });
 if(error||!data.url)redirect((intent==='signup'?'/signup':'/login')+'?error='+encodeMessage(
  'Google sign-in is not available yet. Enable the Google provider and register this callback URL in Supabase.'
 ));
 redirect(data.url);
}

export async function sendEmailSignInLink(formData:FormData):Promise<never>{
 const email=String(formData.get('email')??'').trim().toLowerCase();
 const next=safeLocalNext(String(formData.get('next')??''),'/dashboard');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  redirect('/login?error='+encodeMessage('Enter a valid email for your sign-in link.'));
 const origin=await currentAuthOrigin();
 if(!origin)redirect('/login?error='+encodeMessage('Email sign-in redirect is not configured.'));
 const supabase=await createClient();
 const {error}=await supabase.auth.signInWithOtp({email,options:{
  emailRedirectTo:origin+'/auth/confirm?next='+encodeURIComponent(next),
  shouldCreateUser:false,
 }});
 if(error)redirect('/login?error='+encodeMessage('Unable to send email sign-in link. Check email Auth settings and retry.'));
 redirect('/login?message=signin-email');
}

export async function sendPhoneCode(formData:FormData):Promise<never>{
 const phone=String(formData.get('phone')??'').trim();
 if(!/^\+[1-9]\d{7,14}$/.test(phone))
  redirect('/login?error='+encodeMessage('Enter a phone number with country code, such as +256…'));
 const supabase=await createClient();
 const {error}=await supabase.auth.signInWithOtp({phone,options:{shouldCreateUser:false}});
 if(error)redirect('/login?error='+encodeMessage('Phone sign-in is unavailable. Enable phone Auth and a supported SMS provider first.'));
 const store=await cookies();
 store.set('brandmind_pending_phone',phone,{httpOnly:true,secure:process.env.NODE_ENV==='production',
  sameSite:'lax',path:'/auth/phone',maxAge:600});
 redirect('/auth/phone');
}

export async function verifyPhoneCode(formData:FormData):Promise<never>{
 const token=String(formData.get('token')??'').trim();
 const store=await cookies();
 const phone=store.get('brandmind_pending_phone')?.value;
 if(!phone||!/^[0-9]{6,8}$/.test(token))
  redirect('/auth/phone?error='+encodeMessage('Enter the SMS code or request a new code.'));
 const supabase=await createClient();
 const {error}=await supabase.auth.verifyOtp({phone,token,type:'sms'});
 if(error)redirect('/auth/phone?error='+encodeMessage('Incorrect or expired code. Request a new one.'));
 store.delete('brandmind_pending_phone');
 redirect('/auth/continue');
}
