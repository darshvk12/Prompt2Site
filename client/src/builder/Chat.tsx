import { useEffect, useRef, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { ArrowUpIcon, EyeIcon, Loader2Icon, XIcon } from 'lucide-react'
import type { Message, Project, Version } from '@/types'
import { COST } from '@/lib/credits'

interface ChatProps {
    project: Project
    input: string
    setInput: (value: string) => void
    inputRef: RefObject<HTMLTextAreaElement | null>
    busy: boolean
    target: string
    clearTarget: () => void
    onSend: () => void
    onStop: () => void
    onRollback: (version: Version) => void
}

const ideas = ['Add a contact form', 'Try a darker palette', 'Make it feel more premium', 'Improve it on phones']

const Bubble = ({ message }: { message: Message }) => {
    if (message.role === 'user') {
        return <p className="ml-8 self-end whitespace-pre-wrap rounded-xl rounded-br-sm bg-saffron px-4 py-3 font-medium text-dye">{message.content}</p>
    }
    // The design brief is long; keep it one click away
    if (message.content.length > 320) {
        return (
            <details className="mr-6 rounded-xl rounded-bl-sm bg-vat-2 px-4 py-3">
                <summary className="cursor-pointer font-semibold">Design brief</summary>
                <p className="mt-2 whitespace-pre-wrap text-haze">{message.content}</p>
            </details>
        )
    }
    return <p className="mr-6 self-start whitespace-pre-wrap rounded-xl rounded-bl-sm bg-vat-2 px-4 py-3">{message.content}</p>
}

const Chat = ({ project, input, setInput, inputRef, busy, target, clearTarget, onSend, onStop, onRollback }: ChatProps) => {
    const end = useRef<HTMLDivElement>(null)
    const entries = [...project.conversation, ...project.versions]
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    const count = entries.length

    useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [count, busy])

    const submit = (event?: FormEvent) => {
        event?.preventDefault()
        if (!busy && input.trim()) onSend()
    }
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            submit()
        }
    }

    return (
        <section className="flex h-full min-h-0 flex-col rounded-xl bg-vat" aria-label="Chat">
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 text-[0.95rem] leading-relaxed">
                {entries.map((entry) => 'content' in entry ? <Bubble key={entry.id} message={entry} /> : (
                    <div key={entry.id} className="flex items-center gap-2 border-l-4 border-pink py-1 pl-3 text-sm">
                        <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">{entry.description || 'Version'}</p>
                            <p className="text-haze">{new Date(entry.timestamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p>
                        </div>
                        <a href={`/preview/${project.id}/${entry.id}`} target="_blank" rel="noreferrer" className="icon-btn" aria-label="Look at this version" title="Look at this version"><EyeIcon className="size-4" /></a>
                        {project.current_version_index === entry.id
                            ? <span className="px-2 font-semibold text-saffron">Current</span>
                            : <button className="btn btn-sm btn-line" disabled={busy} onClick={() => onRollback(entry)}>Go back</button>}
                    </div>
                ))}
                <div ref={end} />
            </div>
            <div className="p-3 pt-0">
                {project.current_code && !busy && !input && (
                    <div className="flex flex-wrap gap-x-4 px-1 pb-2 text-sm">
                        {ideas.map((idea) => <button key={idea} onClick={() => { setInput(idea); inputRef.current?.focus() }} className="py-1 text-haze underline underline-offset-4 hover:text-silk">{idea}</button>)}
                    </div>
                )}
                <form onSubmit={submit} className="rounded-xl bg-dye p-2 ring-1 ring-[#8a4a6e] focus-within:ring-2 focus-within:ring-saffron">
                    {target && (
                        <p className="flex items-center gap-1 rounded-md bg-pink py-1 pl-3 pr-1 text-sm font-semibold text-dye">
                            Changing: {target}
                            <button type="button" onClick={clearTarget} className="ml-auto grid size-7 place-items-center" aria-label="Apply to the whole page instead"><XIcon className="size-4" /></button>
                        </p>
                    )}
                    <label className="sr-only" htmlFor="change">What should change?</label>
                    <textarea id="change" ref={inputRef} rows={2} maxLength={4000} value={input} onKeyDown={onKeyDown}
                        onChange={(event) => setInput(event.target.value)} disabled={!project.current_code}
                        placeholder={project.current_code ? 'What should change?' : 'You can ask for changes once the site is built'}
                        className="block w-full resize-none bg-transparent px-2 pt-2 outline-none placeholder:text-haze" />
                    <div className="flex items-center justify-between pl-2">
                        <span className="text-sm text-haze">{COST} credits</span>
                        {busy
                            ? <button type="button" onClick={onStop} className="btn btn-sm btn-line"><Loader2Icon className="size-4 animate-spin" />Stop</button>
                            : <button className="icon-btn bg-saffron text-dye hover:bg-silk" disabled={!input.trim()} aria-label="Send"><ArrowUpIcon className="size-5" /></button>}
                    </div>
                </form>
            </div>
        </section>
    )
}

export default Chat
