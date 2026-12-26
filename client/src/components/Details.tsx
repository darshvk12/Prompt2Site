import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ArrowLeftIcon, ArrowUpIcon, ImagePlusIcon, Loader2Icon, XIcon } from 'lucide-react'
import { errorMessage } from '@/configs/axios'
import { COST } from '@/lib/credits'
import { uploadPhoto } from '@/lib/photo'

export interface Question {
    label: string
    hint: string
}

export interface Answers {
    details: { question: string; answer: string }[]
    photos: { id: string; caption: string }[]
    quality: 'standard' | 'best'
}

interface DetailsProps {
    questions: Question[]
    bestCost: number | null
    open: boolean
    sending: boolean
    onBack: () => void
    onBuild: (answers: Answers) => void
}

interface Item {
    key: string
    view: string
    caption: string
    id: string
}

const MAX_PHOTOS = 6

// The AI can only invent what it was not told, so this asks for the facts before it starts.
const Details = ({ questions, bestCost, open, sending, onBack, onBuild }: DetailsProps) => {
    const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ''))
    const [items, setItems] = useState<Item[]>([])
    const [quality, setQuality] = useState<Answers['quality']>('standard')
    const heading = useRef<HTMLHeadingElement>(null)
    const picker = useRef<HTMLInputElement>(null)
    const views = useRef<string[]>([])
    const uploading = items.some((item) => !item.id)
    const empty = !items.length && answers.every((answer) => !answer.trim())

    useEffect(() => { if (open) heading.current?.focus() }, [open])
    useEffect(() => {
        const made = views.current
        return () => made.forEach((view) => URL.revokeObjectURL(view))
    }, [])

    const add = (files: FileList | null) => {
        const room = MAX_PHOTOS - items.length
        const chosen = [...(files ?? [])].filter((file) => file.type.startsWith('image/'))
        if (chosen.length > room) toast(`Up to ${MAX_PHOTOS} photos. The first ${room} were added.`)
        chosen.slice(0, room).forEach((file) => {
            const view = URL.createObjectURL(file)
            views.current.push(view)
            setItems((old) => [...old, { key: view, view, caption: '', id: '' }])
            uploadPhoto(file)
                .then(({ id }) => setItems((old) => old.map((item) => (item.key === view ? { ...item, id } : item))))
                .catch((error) => {
                    toast.error(error instanceof Error && !('response' in error) ? 'That picture could not be read. Try a JPG or PNG.' : errorMessage(error))
                    setItems((old) => old.filter((item) => item.key !== view))
                })
        })
    }

    const submit = (event: FormEvent) => {
        event.preventDefault()
        if (sending || uploading) return
        onBuild({
            details: questions.map((question, index) => ({ question: question.label, answer: answers[index].trim() })).filter((item) => item.answer),
            photos: items.map(({ id, caption }) => ({ id, caption: caption.trim() })),
            quality,
        })
    }

    return (
        <form onSubmit={submit} className="rounded-2xl bg-dye p-5 text-silk shadow-[0_24px_50px_-20px_rgb(43_10_31/.65)] md:p-6">
            <div className="flex items-start gap-3">
                <button type="button" className="icon-btn -ml-2 -mt-0.5" onClick={onBack} disabled={sending} aria-label="Back to the description"><ArrowLeftIcon className="size-5" /></button>
                <div>
                    <h2 ref={heading} tabIndex={-1} className="display text-2xl outline-none">Make it yours</h2>
                    <p className="mt-2 text-haze">Real details make the difference. Answer what you can and skip the rest.</p>
                </div>
            </div>

            <div className="mt-5 grid gap-4">
                {questions.map((question, index) => (
                    <label key={question.label} className="block">
                        <span className="font-semibold">{question.label}</span>
                        <textarea rows={1} maxLength={1500} value={answers[index]} placeholder={question.hint}
                            onChange={(event) => setAnswers((old) => old.map((answer, at) => (at === index ? event.target.value : answer)))}
                            className="field mt-1.5 field-sizing-content max-h-40 min-h-11 resize-none bg-vat! text-base!" />
                    </label>
                ))}

                <fieldset>
                    <legend className="font-semibold">Your photos</legend>
                    <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {items.map((item, index) => (
                            <li key={item.key} className="overflow-hidden rounded-lg bg-vat">
                                <div className="relative">
                                    <img src={item.view} alt={`Photo ${index + 1}`} className={`aspect-4/3 w-full object-cover ${item.id ? '' : 'opacity-40'}`} />
                                    {!item.id && <Loader2Icon className="absolute inset-0 m-auto size-6 animate-spin" aria-label="Uploading" />}
                                    <button type="button" onClick={() => setItems((old) => old.filter((other) => other.key !== item.key))} aria-label={`Remove photo ${index + 1}`}
                                        className="absolute right-1.5 top-1.5 grid size-8 place-items-center rounded-md bg-dye text-silk"><XIcon className="size-4" /></button>
                                </div>
                                <input value={item.caption} maxLength={120} placeholder="What is it?" aria-label={`What photo ${index + 1} shows`}
                                    onChange={(event) => setItems((old) => old.map((other) => (other.key === item.key ? { ...other, caption: event.target.value } : other)))}
                                    className="w-full bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-haze focus:bg-vat-2" />
                            </li>
                        ))}
                        {items.length < MAX_PHOTOS && (
                            <li>
                                <button type="button" onClick={() => picker.current?.click()}
                                    onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); add(event.dataTransfer.files) }}
                                    className="grid min-h-24 size-full place-content-center justify-items-center gap-1.5 rounded-lg border-2 border-dashed border-[#8a4a6e] p-3 text-sm font-semibold text-haze hover:border-saffron hover:text-silk">
                                    <ImagePlusIcon className="size-6" />Add photos
                                </button>
                            </li>
                        )}
                    </ul>
                    <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(event) => { add(event.target.files); event.target.value = '' }} />
                </fieldset>

                {bestCost !== null && (
                    <fieldset className="grid gap-2 sm:grid-cols-2">
                        <legend className="mb-2 font-semibold">Quality</legend>
                        {([['standard', 'Standard', COST], ['best', 'Best', bestCost]] as const).map(([id, name, cost]) => (
                            <label key={id} className="flex cursor-pointer items-center justify-between rounded-lg bg-vat px-3.5 py-3 has-checked:bg-silk has-checked:text-dye has-focus-visible:outline-3 has-focus-visible:outline-pink">
                                <input type="radio" name="quality" checked={quality === id} onChange={() => setQuality(id)} className="sr-only" />
                                <span className="font-semibold">{name}</span><span className="text-sm">{cost} credits</span>
                            </label>
                        ))}
                    </fieldset>
                )}
            </div>

            <button className="btn btn-saffron mt-6 w-full" disabled={sending || uploading}>
                {sending || uploading ? <Loader2Icon className="size-5 animate-spin" /> : <ArrowUpIcon className="size-5" />}
                {uploading ? 'Adding your photos' : empty ? 'Build without details' : 'Build it'}
            </button>
        </form>
    )
}

export default Details
