import Link from "next/link";
import {verifyPhoneCode} from "@/app/login/actions";
export default async function PhoneCodePage({searchParams}:{searchParams:Promise<{error?:string}>}){
 const {error}=await searchParams;
 return <main className="bm-auth-experience bm-auth-status flex min-h-screen items-center justify-center bg-[#F3F6FA] px-5 text-[#1B3764]">
 <section className="relative z-10 w-full max-w-md rounded-2xl border border-[#DAE3ED] bg-white p-8 shadow-lg">
  <p className="text-xs font-bold uppercase tracking-[.15em] text-[#BA782D]">Phone sign-in</p>
  <h1 className="mt-2 text-2xl font-extrabold">Verify your security code</h1>
  <p className="mt-3 text-sm leading-6 text-[#5E748A]">Enter the one-time code sent by your configured SMS provider. Phone sign-in must first be enabled in Supabase Auth.</p>
  {error&&<p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
  <form action={verifyPhoneCode} className="mt-5 space-y-4">
   <label className="block text-sm font-semibold">SMS code<input name="token" required type="text" pattern="[0-9]{6,8}" inputMode="numeric" autoComplete="one-time-code" maxLength={8} className="mt-2 w-full rounded-xl border border-[#C7D5E4] px-4 py-3 text-lg tracking-[.2em]"/></label>
   <button type="submit" className="w-full rounded-xl bg-[#1B3764] p-3 font-bold text-white">Verify SMS code</button>
  </form>
  <Link className="mt-5 inline-block text-xs font-bold underline" href="/login">Back to sign-in</Link>
 </section></main>;
}
