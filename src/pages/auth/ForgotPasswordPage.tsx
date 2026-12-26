import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { resetPassword } from '@/lib/firebase/auth'
import Input from '@/components/ui/Input'
import Sticker from '@/components/stickers/Sticker'
import Button from '@/components/ui/Button'

const schema = z.object({ email: z.string().email() })
type FormData = z.infer<typeof schema>

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({ resolver: zodResolver(schema) })

  async function onSubmit(data: FormData) {
    setError('')
    try {
      await resetPassword(data.email)
      setSent(true)
    } catch {
      setError('Failed to send reset email. Check the address and try again.')
    }
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4" style={{ background: 'var(--clay-page)' }}>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mb-4 flex justify-center"><Sticker name="key" size={48} tone="accent" /></div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--clay-ink)' }}>Reset Password</h1>
          <p className="mt-2" style={{ color: 'var(--clay-dim)' }}>We'll send a reset link to your email</p>
        </div>
        <div className="rounded-2xl p-8" style={{ background: 'var(--clay-surface)', border: 'none' }}>
          {sent ? (
            <div className="text-center space-y-4">
              <div className="flex justify-center"><Sticker name="mail" size={44} tone="accent" /></div>
              <p className="font-semibold" style={{ color: 'var(--clay-ink)' }}>Check your inbox!</p>
              <p className="text-sm" style={{ color: 'var(--clay-dim)' }}>Password reset email sent.</p>
              <Link to="/login" className="text-sm font-medium" style={{ color: 'var(--clay-accent)' }}>Back to Sign In</Link>
            </div>
          ) : (
            <>
              {error && <div className="mb-4 px-4 py-3 rounded-xl text-sm" style={{ background: 'var(--clay-accent-soft)', border: 'none', color: 'var(--clay-danger)' }}>{error}</div>}
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <Input label="Email" type="email" placeholder="you@example.com" error={errors.email?.message} {...register('email')} />
                <Button type="submit" className="w-full" loading={isSubmitting}>Send Reset Link</Button>
              </form>
              <p className="text-center text-sm mt-6" style={{ color: 'var(--clay-dim)' }}>
                Sign in with a Femata ID? Your parent can set a new password on the <Link to="/parent" className="font-medium" style={{ color: 'var(--clay-accent)' }}>parent page</Link>.
              </p>
              <p className="text-center text-sm mt-3">
                <Link to="/login" className="font-medium" style={{ color: 'var(--clay-accent)' }}>Back to Sign In</Link>
              </p>
            </>
          )}
        </div>
      </motion.div>
    </div>
  )
}
