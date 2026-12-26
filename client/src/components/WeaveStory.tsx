import { useEffect, useRef, useState } from 'react'
import { isCalm } from '@/lib/motion'

const steps = [
    ['Say what you need', 'A sentence is enough to start. A few questions and your own photos make it yours.'],
    ['Watch it come together', 'The page is planned, written and checked in front of you, usually in a few minutes.'],
    ['Change your mind', 'Click anything to edit it, or ask for a new look in plain words. Then publish it with a link.'],
]
const starts = [0, 0.26, 0.72]

const THREADS = 96
const ROWS = 64
const dyes = ['#ff2e74', '#ffb300', '#fff4e6', '#4c69ff', '#16a06a', '#ff6a3d']

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const ease = (value: number) => value * value * (3 - 2 * value)

const loadPicture = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const picture = new Image()
    picture.onload = () => resolve(picture)
    picture.onerror = reject
    picture.src = src
})

// The sample page as cloth: over-and-under shading baked in, so a frame only has to copy it
const makeCloth = (picture: HTMLImageElement, width: number, height: number, redye: boolean) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return canvas
    const scale = Math.max(width / picture.width, height / picture.height)
    context.drawImage(picture, (width - picture.width * scale) / 2, 0, picture.width * scale, picture.height * scale)
    if (redye) {
        const image = context.getImageData(0, 0, width, height)
        const { data } = image
        for (let i = 0; i < data.length; i += 4) {
            const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
            data[i] = b
            data[i + 1] = r
            data[i + 2] = g
        }
        context.putImageData(image, 0, 0)
    }
    const across = width / THREADS
    const down = height / ROWS
    for (let row = 0; row < ROWS; row++) {
        for (let thread = 0; thread < THREADS; thread++) {
            context.fillStyle = (row + thread) % 2 ? 'rgb(43 10 31 / .07)' : 'rgb(255 255 255 / .05)'
            context.fillRect(thread * across, row * down, across, down)
        }
        context.fillStyle = 'rgb(43 10 31 / .16)'
        context.fillRect(0, (row + 1) * down - 1, width, 1)
    }
    return canvas
}

// Pinned while you scroll: loose threads, then a page woven row by row, then the same page redyed
const WeaveStory = () => {
    const section = useRef<HTMLElement>(null)
    const canvas = useRef<HTMLCanvasElement>(null)
    const [step, setStep] = useState(() => (isCalm() ? -1 : 0))

    useEffect(() => {
        const holder = section.current
        const surface = canvas.current
        const context = surface?.getContext('2d')
        if (!holder || !surface || !context) return
        const calm = isCalm()
        let picture: HTMLImageElement | null = null
        let cloths: HTMLCanvasElement[] = []
        let shown = -1
        let frame = 0
        let gone = false

        const draw = (progress: number) => {
            const { width, height } = surface
            context.clearRect(0, 0, width, height)
            if (!cloths.length) return
            const hang = clamp(progress / 0.24)
            const woven = clamp((progress - 0.24) / 0.46) * ROWS
            const dyed = ease(clamp((progress - 0.74) / 0.2))
            const [cloth, redyed] = cloths
            const pad = (width - cloth.width) / 2
            const thick = cloth.height * 0.03
            const top = (height - cloth.height * 1.1) / 2 + thick
            const down = cloth.height / ROWS
            const across = cloth.width / THREADS
            const row = Math.floor(woven)
            const edge = top + row * down
            const bottom = top + cloth.height * 1.09

            // Warp threads: they drop one after another and pull straight
            context.lineCap = 'round'
            context.lineWidth = Math.max(1.2, across * 0.42)
            for (let thread = 0; thread < THREADS; thread++) {
                const late = ((thread * 37) % THREADS) / THREADS
                const drop = ease(clamp(hang * 1.9 - late * 0.9))
                if (!drop) continue
                const x = pad + (thread + 0.5) * across
                const end = edge + (bottom - edge) * drop
                const slack = (1 - ease(hang)) * width * 0.16 * Math.sin(thread * 1.7) + Math.sin(dyed * Math.PI) * across * 2 * Math.sin(thread * 0.6)
                context.strokeStyle = dyes[(thread * 7) % dyes.length]
                context.beginPath()
                context.moveTo(x, edge)
                context.bezierCurveTo(x + slack, edge + (end - edge) * 0.35, x - slack, edge + (end - edge) * 0.7, x + slack * 0.6, end)
                context.stroke()
            }

            if (woven > 0) {
                if (row) context.drawImage(cloth, 0, 0, cloth.width, row * down, pad, top, cloth.width, row * down)
                // The new color runs down the warp, each thread at its own pace
                if (dyed > 0) {
                    for (let thread = 0; thread < THREADS; thread++) {
                        const reach = clamp(dyed * 1.5 - (((thread * 29) % THREADS) / THREADS) * 0.5) * cloth.height
                        if (reach >= 1) context.drawImage(redyed, thread * across, 0, across, reach, pad + thread * across, top, across, reach)
                    }
                }
                // The row being woven, behind the shuttle
                if (row < ROWS) {
                    const travelled = (woven - row) * cloth.width
                    const leftward = row % 2 === 1
                    const from = leftward ? cloth.width - travelled : 0
                    if (travelled >= 1) context.drawImage(cloth, from, row * down, travelled, down, pad + from, edge, travelled, down)
                    const x = pad + (leftward ? cloth.width - travelled : travelled)
                    const long = cloth.width * 0.07
                    context.fillStyle = '#ffb300'
                    context.beginPath()
                    context.ellipse(x, edge + down / 2, long, Math.max(5, down * 0.9), 0, 0, Math.PI * 2)
                    context.fill()
                    context.fillStyle = '#2b0a1f'
                    context.beginPath()
                    context.ellipse(x, edge + down / 2, long * 0.45, Math.max(2, down * 0.32), 0, 0, Math.PI * 2)
                    context.fill()
                }
            }

            const rod = context.createLinearGradient(0, top - thick, 0, top)
            rod.addColorStop(0, '#ffd873')
            rod.addColorStop(0.4, '#ffb300')
            rod.addColorStop(1, '#a96300')
            context.fillStyle = rod
            context.beginPath()
            context.roundRect(pad - thick, top - thick, cloth.width + thick * 2, thick, thick / 2)
            context.fill()
        }

        const update = () => {
            frame = 0
            const box = holder.getBoundingClientRect()
            const travel = box.height - window.innerHeight
            const progress = calm || travel <= 0 ? 1 : clamp(-box.top / travel)
            if (progress === shown) return
            shown = progress
            draw(progress)
            if (!calm) setStep(progress >= starts[2] ? 2 : progress >= starts[1] ? 1 : 0)
        }
        const request = () => { frame ||= requestAnimationFrame(update) }

        const measure = () => {
            const ratio = Math.min(window.devicePixelRatio || 1, 2)
            const width = Math.round(surface.clientWidth * ratio)
            const height = Math.round(surface.clientHeight * ratio)
            if (!picture || !width || !height) return
            surface.width = width
            surface.height = height
            const wide = Math.min(width * 0.94, height * 0.86 * picture.width / picture.height)
            const size = [Math.round(wide), Math.round(wide * picture.height / picture.width)] as const
            cloths = [makeCloth(picture, ...size, false), makeCloth(picture, ...size, true)]
            shown = -1
            request()
        }

        const resize = new ResizeObserver(measure)
        // The picture is only fetched once the section is close
        const near = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return
            near.disconnect()
            loadPicture('/cloth/1.webp').then((loaded) => {
                if (gone) return
                picture = loaded
                resize.observe(surface)
            }).catch(() => { /* the steps still read on their own */ })
        }, { rootMargin: '800px' })
        near.observe(holder)
        window.addEventListener('scroll', request, { passive: true })
        return () => {
            gone = true
            near.disconnect()
            resize.disconnect()
            window.removeEventListener('scroll', request)
            cancelAnimationFrame(frame)
        }
    }, [])

    return (
        <section ref={section} className="relative motion-safe:h-[340svh]" aria-labelledby="how">
            <div className="story mx-auto flex max-w-[1500px] flex-col justify-center gap-6 px-5 py-6 motion-safe:sticky motion-safe:top-0 motion-safe:h-svh motion-reduce:py-20 md:px-10 lg:flex-row lg:items-center lg:gap-16">
                <canvas ref={canvas} aria-hidden className="h-[42svh] w-full min-w-0 lg:order-2 lg:h-[min(76svh,44rem)] lg:flex-[1.35]" />
                <div className="lg:flex-1">
                    <h2 id="how" className="display text-[clamp(2rem,4.4vw,4.2rem)]">From a sentence to a site</h2>
                    <ol className="mt-6 grid gap-4 lg:mt-10 lg:gap-7">
                        {steps.map(([title, text], index) => (
                            <li key={title} className={`story-step ${step === index || step === -1 ? 'is-on' : ''}`}>
                                <h3 className="text-xl font-bold lg:text-2xl">{title}</h3>
                                <p className="mt-1 max-w-md lg:text-lg">{text}</p>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    )
}

export default WeaveStory
