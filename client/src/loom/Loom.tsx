import { useEffect, useRef, useState } from 'react'
import type { Loom as Engine, LoomLayout } from './engine'

interface LoomProps {
    layout: LoomLayout
    className?: string
    // Shown when the browser has no WebGL
    fallback?: string
    onReady: (engine: Engine) => void | (() => void)
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const Loom = ({ layout, className = '', fallback, onReady }: LoomProps) => {
    const canvas = useRef<HTMLCanvasElement>(null)
    const engine = useRef<Engine | null>(null)
    const ready = useRef(onReady)
    const startLayout = useRef(layout)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let gone = false
        let cleanup: void | (() => void)
        // three.js is big, so it loads after the page is already usable
        import('./engine')
            .then(({ Loom: LoomEngine }) => {
                if (gone || !canvas.current) return
                engine.current = new LoomEngine(canvas.current, startLayout.current, reducedMotion())
                cleanup = ready.current(engine.current)
            })
            .catch(() => { if (!gone) setFailed(true) })
        return () => {
            gone = true
            cleanup?.()
            engine.current?.dispose()
            engine.current = null
        }
    }, [])

    useEffect(() => {
        startLayout.current = layout
        engine.current?.setLayout(layout)
    }, [layout])

    if (failed) {
        return fallback ? (
            <div className={`${className} grid place-items-center`} aria-hidden>
                <img src={fallback} alt="" className="w-4/5 rounded-lg" />
            </div>
        ) : null
    }
    return <canvas ref={canvas} className={className} aria-hidden />
}

export default Loom
