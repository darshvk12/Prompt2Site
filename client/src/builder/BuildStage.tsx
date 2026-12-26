import { useCallback, useEffect, useRef } from 'react'
import type { CanvasTexture } from 'three'
import Loom from '@/loom/Loom'
import type { Loom as Engine, LoomLayout } from '@/loom/engine'
import type { Phase } from '@/types'

const layout: LoomLayout = { x: 0.5, y: 0.42, width: 0.62, anchorX: 0.06, anchorY: 1.02, tilt: -0.22, lean: -0.12 }
const WIDTH = 960
const HEIGHT = 640
const ROW = 16
const ROWS = HEIGHT / ROW
const CHAR = 3

const token = /<!--[\s\S]*?-->|<\/?[a-zA-Z][\w-]*|\/?>|"[^"]*"|'[^']*'|[\w-]+(?==)|[^\s<>"'=]+/g
const dye = (part: string) => {
    if (part[0] === '<' || part.endsWith('>')) return '#ff2e74'
    if (part[0] === '"' || part[0] === "'") return '#1637d8'
    if (/^(const|let|function|return|if|for|class|document)$/.test(part)) return '#0a8f68'
    return '#ffb300'
}

interface Pen { x: number; row: number; read: number }

interface BuildStageProps {
    text: string
    phase: Phase | null
    onStop: () => void
}

const phases: Record<string, string> = { planning: 'Planning the design', writing: 'Weaving your site', editing: 'Weaving your site', polishing: 'Checking every stitch', finishing: 'Tying off the ends' }

// The cloth here is the site's own code: every token is a stitch in its color, so the
// pattern grows exactly as fast as the page is written.
const BuildStage = ({ text, phase, onStop }: BuildStageProps) => {
    const engine = useRef<Engine | null>(null)
    const canvas = useRef<HTMLCanvasElement | null>(null)
    const texture = useRef<CanvasTexture | null>(null)
    const pen = useRef<Pen>({ x: 0, row: 0, read: 0 })
    const latest = useRef({ text, phase })

    const draw = useCallback(() => {
        const context = canvas.current?.getContext('2d')
        if (!context || !engine.current || !texture.current) return
        const { text: code, phase: now } = latest.current
        const at = pen.current
        if (code.length < at.read) {
            context.fillStyle = '#fff4e6'
            context.fillRect(0, 0, WIDTH, HEIGHT)
            pen.current = { x: 0, row: 0, read: 0 }
            return draw()
        }
        const fresh = code.slice(at.read)
        for (const [part] of fresh.matchAll(token)) {
            let left = Math.min(part.length, 60) * CHAR
            context.fillStyle = dye(part)
            while (left > 0) {
                const width = Math.min(left, WIDTH - at.x)
                // A long page starts a second pass over the first rows
                context.fillRect(at.x, (at.row % ROWS) * ROW, width, ROW)
                left -= width
                at.x += width
                if (at.x >= WIDTH) { at.x = 0; at.row++ }
            }
            at.x += CHAR * 2
            if (at.x >= WIDTH) { at.x = 0; at.row++ }
        }
        at.read = code.length
        texture.current.needsUpdate = true
        if (fresh) engine.current.pulse(0.8)
        engine.current.target = now === 'polishing' || now === 'finishing' || now === 'done' ? 1 : Math.min(0.96, 0.05 + at.row / ROWS)
    }, [])

    useEffect(() => {
        latest.current = { text, phase }
        draw()
    }, [text, phase, draw])

    return (
        <div className="relative h-full overflow-hidden rounded-xl bg-saffron text-dye">
            <div className="absolute inset-0 bg-[radial-gradient(70%_70%_at_50%_35%,#ffd873,transparent_70%)]" aria-hidden />
            <Loom layout={layout} className="absolute inset-0 size-full" onReady={(loom) => {
                let gone = false
                import('three').then(({ CanvasTexture: Texture }) => {
                    if (gone) return
                    const element = document.createElement('canvas')
                    element.width = WIDTH
                    element.height = HEIGHT
                    const context = element.getContext('2d')
                    if (context) {
                        context.fillStyle = '#fff4e6'
                        context.fillRect(0, 0, WIDTH, HEIGHT)
                    }
                    canvas.current = element
                    texture.current = new Texture(element)
                    pen.current = { x: 0, row: 0, read: 0 }
                    engine.current = loom
                    loom.target = 0.05
                    loom.speed = 0.16
                    loom.show(texture.current)
                    draw()
                })
                return () => { gone = true; engine.current = null }
            }} />
            <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-dye p-5 text-silk md:inset-x-auto md:right-5 md:bottom-5 md:gap-10">
                <div role="status">
                    <p className="display text-2xl md:text-3xl">{phases[phase || 'planning']}</p>
                    <p className="mt-2 font-semibold tabular-nums">{phase === 'polishing' ? 'A second look to fix and improve the page' : text ? `${text.length.toLocaleString()} characters written` : 'Choosing colors, type and sections'}</p>
                </div>
                <button className="btn btn-line" onClick={onStop}>Stop</button>
            </div>
        </div>
    )
}

export default BuildStage
