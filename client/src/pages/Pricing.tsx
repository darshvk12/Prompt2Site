import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Loader2Icon } from 'lucide-react'
import api, { errorMessage } from '@/configs/axios'
import { useSession } from '@/lib/auth-client'
import { COST, useCredits } from '@/lib/credits'

const plans = [
    { id: 'basic', name: 'Basic', price: 5, credits: 100, bolt: 'bg-pink text-dye', length: 'lg:pb-14' },
    { id: 'pro', name: 'Pro', price: 19, credits: 400, bolt: 'bg-saffron text-dye', length: 'lg:pb-32' },
    { id: 'enterprise', name: 'Studio', price: 49, credits: 1000, bolt: 'bg-cobalt text-silk', length: 'lg:pb-52' },
]

const Pricing = () => {
    const { data: session } = useSession()
    const credits = useCredits()
    const navigate = useNavigate()
    const [buying, setBuying] = useState('')

    const buy = async (planId: string) => {
        if (!session?.user) {
            toast('Sign in to buy credits.')
            return navigate('/auth/sign-in')
        }
        setBuying(planId)
        try {
            const { data } = await api.post('/api/user/purchase-credits', { planId })
            if (credits !== null) sessionStorage.setItem('prompt2site:credits', String(credits))
            window.location.assign(data.payment_link)
        } catch (error) {
            toast.error(errorMessage(error))
            setBuying('')
        }
    }

    return (
        <main className="mx-auto max-w-[1300px] px-5 pb-24 pt-10 md:px-10">
            <h1 className="display text-[clamp(2.6rem,6vw,5.2rem)]">Buy it by the length</h1>
            <p className="mb-12 mt-5 max-w-xl text-lg text-haze">Building a site or asking for a change costs {COST} credits. Editing by hand, publishing and downloading are free. Pay once; there is no subscription.</p>
            {/* Three bolts of cloth: the more credits, the longer it hangs */}
            <div className="tapestry-rod" />
            <div className="grid items-start gap-6 px-3 lg:grid-cols-3 lg:gap-8">
                {plans.map((plan, index) => (
                    <section key={plan.id} className="overflow-hidden">
                        <div className="bolt" style={{ animationDelay: `${120 + index * 130}ms` }}>
                        <div className={`tapestry-cloth px-7 pt-9 pb-9 ${plan.bolt} ${plan.length}`}>
                            <div className="relative z-10">
                                <h2 className="text-xl font-bold">{plan.name}</h2>
                                <p className="display mt-3 text-7xl">${plan.price}</p>
                                <p className="mt-4 text-xl font-bold">{plan.credits} credits</p>
                                <p className="mt-1">{plan.credits / COST} sites or changes</p>
                                <button onClick={() => buy(plan.id)} disabled={Boolean(buying)} className="btn mt-7 w-full bg-dye text-silk hover:bg-vat">
                                    {buying === plan.id && <Loader2Icon className="size-4 animate-spin" />}Buy {plan.credits} credits
                                </button>
                            </div>
                        </div>
                        <div className="tapestry-fringe" />
                        </div>
                    </section>
                ))}
            </div>
        </main>
    )
}

export default Pricing
