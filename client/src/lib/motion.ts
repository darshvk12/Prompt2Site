import { useEffect, useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation } from 'react-router-dom'

export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Hanging cloths lag behind the page: fast scrolling swings them, then they settle.
export const useSwing = () => {
    useEffect(() => {
        if (isCalm()) return
        let last = window.scrollY
        let angle = 0
        let speed = 0
        let frame = 0

        const step = () => {
            const push = Math.max(-60, Math.min(60, window.scrollY - last))
            last = window.scrollY
            speed = (speed + push * 0.035 - angle * 0.06) * 0.85
            angle = Math.max(-20, Math.min(20, angle + speed))
            const resting = !push && Math.abs(angle) < 0.05 && Math.abs(speed) < 0.05
            if (resting) angle = speed = 0
            document.querySelectorAll<HTMLElement>('.tapestry-hang').forEach((cloth) => cloth.style.setProperty('--swing', `${angle.toFixed(2)}deg`))
            frame = resting ? 0 : requestAnimationFrame(step)
        }
        const start = () => { frame ||= requestAnimationFrame(step) }
        window.addEventListener('scroll', start, { passive: true })
        return () => {
            window.removeEventListener('scroll', start)
            cancelAnimationFrame(frame)
        }
    }, [])
}

const toTop = () => window.scrollTo({ top: 0, behavior: 'instant' })

// Holds back a page change until the browser has a picture of the old page to weave over.
// Returns the location the routes should show.
export const usePageWeave = () => {
    const location = useLocation()
    const [shown, setShown] = useState(location)
    const moved = location.pathname !== shown.pathname

    useLayoutEffect(() => {
        if (!moved) return
        const change = () => {
            flushSync(() => setShown(location))
            toTop()
        }
        let current = true
        // flushSync is not allowed while React is still committing
        queueMicrotask(() => {
            if (!current) return
            if (!document.startViewTransition || isCalm() || document.hidden) return change()
            const weave = document.startViewTransition(() => { if (current) change() })
            // Rejects when a newer page change cuts this one short
            weave.ready.catch(() => {})
            weave.finished.catch(() => {})
        })
        return () => { current = false }
    }, [location, moved])

    return moved ? shown : location
}
