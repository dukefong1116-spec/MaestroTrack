import { useEffect, useState } from 'react'

const QUERY = '(min-width: 1024px)'

/** True at Tailwind's lg breakpoint and up (iPad landscape, Mac): the side-by-side layouts. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(QUERY).matches)
  useEffect(() => {
    const m = window.matchMedia(QUERY)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}
