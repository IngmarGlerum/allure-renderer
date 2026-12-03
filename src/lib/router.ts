import { useEffect, useState } from 'react'

/** Minimal hash router: `#/suites/abc` -> ['suites', 'abc'] */
export function useHashRoute(): string[] {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent)
}

export const href = (...parts: string[]) => '#/' + parts.map(encodeURIComponent).join('/')

export function navigate(...parts: string[]) {
  window.location.hash = href(...parts)
}
