import { useEffect, useState } from 'react'

/**
 * While the phone's keyboard is up: the part of the screen still showing.
 * An iPhone lays the keyboard over the page and slides the page up to the
 * text box, which pushed a chat's header off the top; a full-screen page
 * given this place instead sits exactly above the keyboard. Null when no
 * keyboard is up, and always on a computer.
 */
export function useKeyboardFit(): { top: number; height: number } | null {
  const [fit, setFit] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv || !matchMedia('(pointer: coarse)').matches) return
    let full = vv.height
    let width = vv.width
    const read = () => {
      if (vv.width !== width) { width = vv.width; full = vv.height }
      full = Math.max(full, vv.height)
      const up = vv.scale < 1.01 && full - vv.height > 120
      setFit(up ? { top: vv.offsetTop, height: vv.height } : null)
    }
    vv.addEventListener('resize', read)
    vv.addEventListener('scroll', read)
    return () => { vv.removeEventListener('resize', read); vv.removeEventListener('scroll', read) }
  }, [])
  return fit
}
