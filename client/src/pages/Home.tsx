import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Loom from '@/loom/Loom'
import type { Loom as Engine, LoomLayout } from '@/loom/engine'
import PromptBox from '@/components/PromptBox'
import Tapestry from '@/components/Tapestry'
import WeaveStory from '@/components/WeaveStory'
import Spinner from '@/components/Spinner'
import api from '@/configs/axios'
import type { ProjectSummary } from '@/types'

const TryEditor = lazy(() => import('@/components/TryEditor'))

const cloths = ['/cloth/1.webp', '/cloth/2.webp', '/cloth/3.webp', '/cloth/4.webp']
const wide: LoomLayout = { x: 0.725, y: 0.43, width: 0.47, anchorX: 0.41, anchorY: 0.66, tilt: -0.34, lean: -0.1 }
const tall: LoomLayout = { x: 0.52, y: 0.235, width: 0.86, anchorX: 1.08, anchorY: 0.31, tilt: -0.2, lean: -0.14 }

const useWide = () => {
    const query = '(min-width: 1024px)'
    const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
    useEffect(() => {
        const media = window.matchMedia(query)
        const change = () => setMatches(media.matches)
        media.addEventListener('change', change)
        return () => media.removeEventListener('change', change)
    }, [])
    return matches
}

// Weaves the sample sites one after another
const cycle = (engine: Engine) => {
    let index = 0
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const next = async () => {
        if (document.hidden) {
            timer = setTimeout(next, 2000)
            return
        }
        const texture = await engine.load(cloths[index % cloths.length]).catch(() => null)
        if (stopped) return
        if (texture) {
            if (index === 0) engine.show(texture)
            else engine.swap(texture)
        }
        index++
        timer = setTimeout(next, 7000)
    }
    next()
    return () => {
        stopped = true
        clearTimeout(timer)
    }
}

const questions = [
    ['What do I get?', 'One complete HTML page with its styling and scripts inside. Publish it here with a link, or download the file and host it anywhere.'],
    ['Do I need to code?', 'No. Click any text, color or picture to change it, or ask for a change in plain words. If you do code, the source is one tab away.'],
    ['Can I undo a change?', 'Yes. Every change is kept as a version, and you can go back to any of them.'],
    ['What if it goes wrong?', 'Credits are only used when you get a result. If a build fails or you stop it, it costs nothing.'],
]

const Home = () => {
    const engine = useRef<Engine | null>(null)
    const isWide = useWide()
    const [answering, setAnswering] = useState(false)
    const [published, setPublished] = useState<ProjectSummary[]>([])

    useEffect(() => {
        api.get('/api/project/published')
            .then(({ data }) => setPublished(data.projects.slice(0, 3)))
            .catch(() => { /* the section stays hidden */ })
    }, [])

    return (
        <main>
            <section className="hero relative overflow-hidden bg-saffron text-dye">
                <div className="absolute inset-0 bg-[radial-gradient(90%_80%_at_75%_35%,#ffd35e,transparent_70%)]" aria-hidden />
                <Loom layout={isWide ? wide : tall} fallback={cloths[0]} className="hero-cloth absolute inset-0 size-full"
                    onReady={(loom) => {
                        engine.current = loom
                        const stop = cycle(loom)
                        return () => { stop(); engine.current = null }
                    }} />
                <div className={`pointer-events-none relative mx-auto flex min-h-[max(100svh,46rem)] max-w-[1500px] flex-col justify-end px-5 pb-8 ${answering ? 'pt-24' : 'pt-[96vw] sm:pt-[70vw]'} md:px-10 lg:justify-center lg:pb-10 lg:pt-24`}>
                    <div className="hero-words pointer-events-auto lg:w-[min(41rem,48%)]">
                        <h1 className={answering ? 'sr-only' : 'display text-[clamp(2.7rem,5.6vw,5.6rem)]'}>Your words, woven into a website</h1>
                        <p hidden={answering} className="mb-7 mt-5 max-w-lg text-lg font-medium">Describe what you need. Watch it get built, click anything to change it, then publish it with a link.</p>
                        <PromptBox onType={() => engine.current?.pulse()} onAnswering={setAnswering} />
                    </div>
                </div>
            </section>

            <WeaveStory />

            <section className="bg-pink text-dye" aria-labelledby="try">
                <div className="mx-auto max-w-[1500px] px-5 py-20 md:px-10 md:py-28">
                    <h2 id="try" className="pulled display text-[clamp(2.2rem,5vw,4.5rem)]">Go on, pull a thread</h2>
                    <p className="mb-9 mt-4 max-w-xl text-lg font-medium">This is the real editor on a sample page. Click the headline, a button or the background and change it.</p>
                    <Suspense fallback={<Spinner />}><TryEditor /></Suspense>
                </div>
            </section>

            {published.length > 0 && (
                <section className="mx-auto max-w-[1500px] px-5 py-20 md:px-10 md:py-28" aria-labelledby="made">
                    <div className="mb-12 flex flex-wrap items-end justify-between gap-5">
                        <h2 id="made" className="display text-[clamp(2.2rem,5vw,4.5rem)]">Made here lately</h2>
                        <Link to="/community" className="btn btn-line">See all</Link>
                    </div>
                    <div className="grid grid-cols-1 gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
                        {published.map((project) => (
                            <Tapestry key={project.id} to={`/view/${project.id}`} title={project.name} source={`/api/project/published/${project.id}`}>
                                <p className="text-haze">by {project.user?.name}</p>
                            </Tapestry>
                        ))}
                    </div>
                </section>
            )}

            <section className="bg-cobalt text-silk" aria-labelledby="faq">
                <div className="mx-auto grid max-w-[1500px] gap-10 px-5 py-20 md:px-10 md:py-28 lg:grid-cols-[1fr_1.3fr]">
                    <h2 id="faq" className="display text-[clamp(2.2rem,5vw,4.5rem)]">Good to know</h2>
                    <div>
                        {questions.map(([question, answer]) => (
                            <details key={question} className="faq group relative border-t border-silk/35 py-5 last:border-b">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-xl font-bold">
                                    {question}
                                    <span className="text-3xl font-normal leading-none transition-transform group-open:rotate-45" aria-hidden>+</span>
                                </summary>
                                <p className="mt-3 max-w-xl text-lg">{answer}</p>
                            </details>
                        ))}
                    </div>
                </div>
            </section>
        </main>
    )
}

export default Home
