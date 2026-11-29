import { motion } from 'framer-motion'
import Moment from './Moment'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { ThawFlame } from '@/components/streak/FlameIce'

/**
 * The warm answer to FreezeMoment: the first time Today is seen after the
 * frozen flame was lit again, the ice cracks and the flame bursts out.
 */
export default function ThawMoment({ open, streak, onDismiss }: { open: boolean; streak: number; onDismiss: () => void }) {
  const reduced = usePrefersReducedMotion()
  return (
    <Moment open={open} onDismiss={onDismiss} autoDismissMs={5200}>
      <div
        className="relative overflow-hidden px-8 py-10 text-center"
        style={{
          background: 'linear-gradient(160deg,#F4FAFF,#FFF1DE)',
          borderRadius: 'var(--clay-r-lg)',
          boxShadow: '0 28px 70px -18px rgba(24,44,68,.45), inset 0 2px 0 rgba(255,255,255,.9)',
        }}
      >
        <div className="mx-auto mb-4 flex h-[150px] items-center justify-center">
          {open && <ThawFlame streak={streak} size={110} />}
        </div>
        <motion.p
          className="text-[44px] font-bold leading-none"
          style={{ color: '#E0662B' }}
          initial={reduced ? false : { opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 1.1, duration: 0.35 }}
        >
          {streak}
        </motion.p>
        <motion.h2
          className="mt-3 text-[26px] font-bold leading-tight"
          style={{ color: '#7A3410', fontFamily: 'var(--clay-font)' }}
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.3, duration: 0.4 }}
        >
          Your flame thawed
        </motion.h2>
        <motion.p
          className="mt-2 text-[14.5px] font-semibold"
          style={{ color: '#8A5530', textWrap: 'balance' } as React.CSSProperties}
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.45, duration: 0.4 }}
        >
          The ice is gone and your {streak}-day streak is burning again.
        </motion.p>
      </div>
    </Moment>
  )
}
