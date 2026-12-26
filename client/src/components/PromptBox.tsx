import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowUpIcon, Loader2Icon } from 'lucide-react'
import api, { errorMessage } from '@/configs/axios'
import { useSession } from '@/lib/auth-client'
import { clearDraft, readDraft, saveDraft } from '@/lib/draft'
import { looks, starters, withLook } from '@/lib/looks'
import { COST } from '@/lib/credits'
import Details, { type Answers, type Question } from './Details'

const PromptBox = ({ onType, onAnswering }: { onType?: () => void; onAnswering?: (open: boolean) => void }) => {
    const { data: session, isPending } = useSession()
    const navigate = useNavigate()
    const [draft] = useState(readDraft)
    const [prompt, setPrompt] = useState(draft?.prompt ?? '')
    const [look, setLook] = useState(draft?.look ?? '')
    const [sending, setSending] = useState(false)
    const [step, setStep] = useState<{ about: string; questions: Question[]; bestCost: number | null } | null>(null)
    const [answering, show] = useState(false)
    const setAnswering = (open: boolean) => { show(open); onAnswering?.(open); window.scrollTo({ top: 0 }) }

    const submit = async (event?: FormEvent) => {
        event?.preventDefault()
        const text = prompt.trim()
        if (!text) return toast('Describe the website you want first.')
        if (sending || isPending) return
        if (!session?.user) {
            saveDraft({ prompt: text, look })
            toast('Sign in to start. Your description is saved.')
            return navigate('/auth/sign-up')
        }
        // Same description as before: the answers given so far are still there
        if (step?.about === text) return setAnswering(true)
        setSending(true)
        try {
            const { data } = await api.post('/api/user/questions', { prompt: text })
            setStep({ ...data, about: text })
            setAnswering(true)
        } catch (error) {
            toast.error(errorMessage(error))
        }
        setSending(false)
    }

    const build = async (answers: Answers) => {
        setSending(true)
        try {
            const { data } = await api.post('/api/user/project', { initial_prompt: withLook(prompt.trim(), look), ...answers })
            clearDraft()
            navigate(`/projects/${data.projectId}`)
        } catch (error) {
            toast.error(errorMessage(error))
            setSending(false)
        }
    }

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            submit()
        }
    }

    const details = step && (
        <div key={step.about} hidden={!answering}>
            <Details questions={step.questions} bestCost={step.bestCost} open={answering} sending={sending} onBack={() => setAnswering(false)} onBuild={build} />
        </div>
    )

    return (
        <>
        {details}
        <div hidden={answering}>
            <form onSubmit={submit} className="rounded-2xl bg-dye p-2 text-silk shadow-[0_24px_50px_-20px_rgb(43_10_31/.65)]">
                <label htmlFor="prompt" className="sr-only">Describe your website</label>
                <textarea id="prompt" value={prompt} onKeyDown={onKeyDown} maxLength={3500} rows={3}
                    onChange={(event) => { setPrompt(event.target.value); onType?.() }}
                    placeholder="A site for my bakery with the menu, our story and a way to order cakes"
                    className="block w-full resize-none rounded-xl bg-transparent px-4 pt-3 text-lg outline-none placeholder:text-haze" />
                <div className="flex items-end justify-between gap-3 p-2">
                    <fieldset className="flex flex-wrap gap-1.5">
                        <legend className="sr-only">Look</legend>
                        {looks.map((item) => (
                            <label key={item.id} className="cursor-pointer rounded-md has-focus-visible:outline-3 has-focus-visible:outline-pink">
                                <input type="radio" name="look" value={item.id} checked={look === item.id} onChange={() => setLook(item.id)} className="peer sr-only" />
                                <span className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-haze hover:text-silk peer-checked:bg-vat-2 peer-checked:text-silk">
                                    <span className="flex h-4 overflow-hidden rounded-sm" aria-hidden>
                                        {item.colors.map((color) => <i key={color} className="block w-1.5" style={{ background: color }} />)}
                                    </span>
                                    {item.name}
                                </span>
                            </label>
                        ))}
                    </fieldset>
                    <button className="btn btn-saffron shrink-0" disabled={sending}>
                        {sending ? <Loader2Icon className="size-5 animate-spin" /> : <ArrowUpIcon className="size-5" />}
                        {sending ? 'One moment' : 'Build it'}
                    </button>
                </div>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold">
                <span className="font-normal">Try</span>
                {starters.map((starter) => (
                    <button key={starter.label} type="button" onClick={() => { setPrompt(starter.prompt); onType?.() }}
                        className="py-1.5 underline decoration-2 underline-offset-4 hover:decoration-4">{starter.label}</button>
                ))}
            </div>
            <p className="mt-2 max-w-72 text-sm lg:max-w-80">New accounts get 20 credits. A site or a change costs {COST}, and only when it works.</p>
        </div>
        </>
    )
}

export default PromptBox
