import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '@/configs/axios'
import { refreshCredits } from '@/lib/credits'

// Stripe sends people here after paying. Its confirmation reaches the server separately,
// so wait until the credits have actually arrived.
const Loading = () => {
    const [state, setState] = useState<'waiting' | 'done' | 'slow'>('waiting')
    const before = useRef(Number(sessionStorage.getItem('prompt2site:credits') ?? NaN))

    useEffect(() => {
        let tries = 0
        const timer = setInterval(async () => {
            tries++
            const credits = await api.get('/api/user/credits').then(({ data }) => data.credits as number).catch(() => null)
            const arrived = credits !== null && (credits > before.current || (Number.isNaN(before.current) && tries >= 3))
            if (arrived || tries >= 15) {
                clearInterval(timer)
                refreshCredits()
                sessionStorage.removeItem('prompt2site:credits')
                setState(arrived ? 'done' : 'slow')
            }
        }, 2000)
        return () => clearInterval(timer)
    }, [])

    return (
        <main className="grid min-h-[70svh] place-content-center justify-items-center gap-6 px-5 text-center" aria-live="polite">
            {state === 'waiting' && <span className="size-10 animate-spin rounded-full border-4 border-saffron border-r-transparent" />}
            <h1 className="display text-4xl md:text-6xl">{{ waiting: 'Adding your credits', done: 'Credits added', slow: 'Payment received' }[state]}</h1>
            {state === 'slow' && <p className="max-w-md text-haze">Your credits are taking longer than usual. They will show up on their own, usually within a few minutes.</p>}
            {state !== 'waiting' && <Link to="/" className="btn btn-saffron">Build something</Link>}
        </main>
    )
}

export default Loading
