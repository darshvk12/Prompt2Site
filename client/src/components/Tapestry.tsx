import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import api from '@/configs/axios'
import { viewable } from '@/lib/page'

interface TapestryProps {
    to: string
    title: string
    // Where the page's code comes from; null when there is nothing to show yet
    source: string | null
    children?: ReactNode
}

const PAGE_WIDTH = 1280

const Tapestry = ({ to, title, source, children }: TapestryProps) => {
    const card = useRef<HTMLElement>(null)
    const cloth = useRef<HTMLDivElement>(null)
    const [lowered, setLowered] = useState(false)
    const [html, setHtml] = useState('')
    const [scale, setScale] = useState(0.3)

    useEffect(() => {
        const element = cloth.current
        if (!element) return
        const resize = new ResizeObserver(() => setScale(element.clientWidth / PAGE_WIDTH))
        resize.observe(element)
        // Each card is a whole running website, so only load the ones on screen
        const seen = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting || !source) return
            seen.disconnect()
            api.get(source).then(({ data }) => setHtml(viewable(data.code || ''))).catch(() => { /* the title still shows */ })
        }, { rootMargin: '200px' })
        const lower = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return
            lower.disconnect()
            setLowered(true)
        }, { threshold: 0.15 })
        // Watch the card, not the cloth: the cloth starts out rolled up above its rod
        if (card.current) {
            seen.observe(card.current)
            lower.observe(card.current)
        }
        return () => {
            lower.disconnect()
            resize.disconnect()
            seen.disconnect()
        }
    }, [source])

    return (
        <article ref={card} className="tapestry">
            <div className="tapestry-rod" />
            <div className={`tapestry-drop ${lowered ? '' : 'is-rolled'}`}>
            <div className="tapestry-hang">
                <div ref={cloth} className="tapestry-cloth aspect-[4/3]">
                    {html ? (
                        <iframe srcDoc={html} title="" aria-hidden tabIndex={-1} sandbox="allow-scripts" loading="lazy" scrolling="no"
                            className="pointer-events-none absolute left-0 top-0 origin-top-left bg-white"
                            style={{ width: PAGE_WIDTH, height: PAGE_WIDTH * 0.75, transform: `scale(${scale})` }} />
                    ) : (
                        <p className="display grid h-full place-items-center p-6 text-center text-2xl text-haze">{source ? title : 'Not woven yet'}</p>
                    )}
                    <Link to={to} aria-label={`Open ${title}`} className="absolute inset-0 z-10" />
                </div>
                <div className="tapestry-fringe" />
            </div>
            </div>
            <div className="mt-2">
                <h2 className="truncate text-lg font-bold">{title}</h2>
                {children}
            </div>
        </article>
    )
}

export default Tapestry
