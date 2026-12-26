import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
    CodeIcon, DownloadIcon, ExternalLinkIcon, LaptopIcon, MousePointerClickIcon, PlayIcon, Redo2Icon,
    SaveIcon, SmartphoneIcon, TabletIcon, Undo2Icon,
} from 'lucide-react'
import api, { errorMessage } from '@/configs/axios'
import { refreshCredits } from '@/lib/credits'
import { PageSource } from '@/lib/page'
import { useProtected } from '@/lib/useProtected'
import PagePreview, { type PreviewHandle } from '@/components/PagePreview'
import EditorPanel from '@/components/EditorPanel'
import Spinner from '@/components/Spinner'
import BuildStage from '@/builder/BuildStage'
import Chat from '@/builder/Chat'
import PublishMenu from '@/builder/PublishMenu'
import { useJob } from '@/builder/useJob'
import type { ElementUpdate, Project, SelectedElement, Version } from '@/types'

const CodeView = lazy(() => import('@/builder/CodeView'))

const widths = { phone: '390px', tablet: '820px', desktop: '100%' }
const devices = [
    { id: 'phone', label: 'Phone', Icon: SmartphoneIcon },
    { id: 'tablet', label: 'Tablet', Icon: TabletIcon },
    { id: 'desktop', label: 'Desktop', Icon: LaptopIcon },
] as const
const modes = [
    { id: 'edit', label: 'Edit by clicking', Icon: MousePointerClickIcon },
    { id: 'use', label: 'Use the site', Icon: PlayIcon },
    { id: 'code', label: 'Code', Icon: CodeIcon },
] as const

const Projects = () => {
    const { projectId = '' } = useParams()
    const userId = useProtected()

    const [project, setProject] = useState<Project | null>(null)
    const [failed, setFailed] = useState('')
    const [source, setSource] = useState<PageSource | null>(null)
    const [revision, setRevision] = useState(0)
    const [selected, setSelected] = useState<SelectedElement | null>(null)
    const [past, setPast] = useState<string[]>([])
    const [future, setFuture] = useState<string[]>([])
    const [dirty, setDirty] = useState(false)
    const [saving, setSaving] = useState(false)
    const [code, setCode] = useState<string | null>(null)
    const [mode, setMode] = useState<'edit' | 'use' | 'code'>('edit')
    const [device, setDevice] = useState<keyof typeof widths>('desktop')
    const [pane, setPane] = useState<'chat' | 'site'>('site')
    const [input, setInput] = useState('')
    const [target, setTarget] = useState<{ label: string; html: string } | null>(null)
    const sent = useRef<{ message: string; target: typeof target } | null>(null)

    const preview = useRef<PreviewHandle | null>(null)
    const handle = useCallback((value: PreviewHandle) => { preview.current = value }, [])
    const inputRef = useRef<HTMLTextAreaElement>(null)
    const lastEdit = useRef({ key: '', at: 0 })

    const show = useCallback((html: string | null) => {
        setSource(html ? new PageSource(html) : null)
        setRevision((value) => value + 1)
        setSelected(null)
        setCode(null)
    }, [])

    const load = useCallback(async () => {
        try {
            const { data } = await api.get<{ project: Project }>(`/api/user/project/${projectId}`)
            setProject(data.project)
            show(data.project.current_code)
            setPast([])
            setFuture([])
            setDirty(false)
            document.title = `${data.project.name} | Prompt2Site`
        } catch (error) {
            setFailed(errorMessage(error))
        }
    }, [projectId, show])

    useEffect(() => {
        if (userId) load()
    }, [userId, load])

    const { status, text, follow } = useJob(projectId, Boolean(userId), (result) => {
        load()
        refreshCredits()
        if (result.phase === 'failed') {
            toast.error(result.error || 'That did not work. No credits were used.')
            // Hand the words back so trying again does not mean typing them again
            if (result.kind === 'revise' && sent.current && !input) {
                setInput(sent.current.message)
                setTarget(sent.current.target)
            }
        }
        else if (result.kind === 'revise') toast('Change made')
    })
    const busy = Boolean(status?.active)

    // The page as it stands now, including edits still in the code tab
    const current = () => code ?? source?.code() ?? ''

    const applyCode = () => {
        if (code === null || !source) return
        setPast((old) => [...old.slice(-49), source.code()])
        setFuture([])
        show(code)
    }

    const changeMode = (next: typeof mode) => {
        if (mode === 'code' && next !== 'code') applyCode()
        setSelected(null)
        setMode(next)
    }

    const update = (change: ElementUpdate) => {
        if (!source || !selected) return
        const key = `${selected.id}:${Object.keys(change.styles ?? change).join()}`
        const now = Date.now()
        // Typing or dragging a slider is one step to undo, not one per keystroke
        if (key !== lastEdit.current.key || now - lastEdit.current.at > 1200) {
            const before = source.code()
            setPast((old) => [...old.slice(-49), before])
            setFuture([])
        }
        lastEdit.current = { key, at: now }
        source.update(selected.id, change)
        preview.current?.send('update', { id: selected.id, update: change })
        setDirty(true)
        if (change.remove) setSelected(null)
    }

    const step = (from: string[], setFrom: typeof setPast, setTo: typeof setPast) => {
        const next = from.at(-1)
        if (next === undefined || !source) return
        const now = source.code()
        setFrom((old) => old.slice(0, -1))
        setTo((old) => [...old, now])
        lastEdit.current = { key: '', at: 0 }
        show(next)
        setDirty(true)
    }
    const undo = () => step(past, setPast, setFuture)
    const redo = () => step(future, setFuture, setPast)

    const save = async () => {
        if (!dirty) return true
        const html = current()
        setSaving(true)
        try {
            const { data } = await api.put<{ version: Version }>(`/api/project/save/${projectId}`, { code: html })
            setProject((old) => old && { ...old, current_code: html, current_version_index: data.version.id, versions: [...old.versions, data.version] })
            setDirty(false)
            toast('Saved')
            return true
        } catch (error) {
            toast.error(errorMessage(error))
            return false
        } finally {
            setSaving(false)
        }
    }

    const send = async () => {
        const message = input.trim()
        if (!(await save())) return
        try {
            await api.post(`/api/project/revision/${projectId}`, { message, target: target?.html })
            setProject((old) => old && { ...old, conversation: [...old.conversation, { id: `sent-${Date.now()}`, role: 'user', content: message, timestamp: new Date().toISOString() }] })
            sent.current = { message, target }
            setInput('')
            setTarget(null)
            setSelected(null)
            preview.current?.send('clear')
            if (mode === 'code') changeMode('edit')
            follow()
        } catch (error) {
            toast.error(errorMessage(error))
        }
    }

    const stop = () => api.post(`/api/project/cancel/${projectId}`).catch((error) => toast.error(errorMessage(error)))

    const retry = async () => {
        try {
            await api.post(`/api/project/retry/${projectId}`)
            follow()
        } catch (error) {
            toast.error(errorMessage(error))
        }
    }

    const rollback = async (version: Version) => {
        if (dirty && !window.confirm('You have unsaved edits. Go back anyway and lose them?')) return
        try {
            await api.post(`/api/project/rollback/${projectId}/${version.id}`)
            await load()
        } catch (error) {
            toast.error(errorMessage(error))
        }
    }

    const publish = async () => {
        if (!project) return false
        if (!project.isPublished && !(await save())) return false
        try {
            const { data } = await api.post(`/api/user/publish-toggle/${projectId}`)
            setProject((old) => old && { ...old, isPublished: data.isPublished })
            toast(data.message)
            return true
        } catch (error) {
            toast.error(errorMessage(error))
            return false
        }
    }

    const rename = async (name: string) => {
        if (!project || !name.trim() || name.trim() === project.name) return
        try {
            const { data } = await api.patch(`/api/project/${projectId}`, { name })
            setProject((old) => old && { ...old, name: data.name })
        } catch (error) {
            toast.error(errorMessage(error))
        }
    }

    const download = () => {
        const url = URL.createObjectURL(new Blob([current()], { type: 'text/html' }))
        const link = document.createElement('a')
        link.href = url
        link.download = `${project?.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site'}.html`
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    const askAbout = () => {
        if (!source || !selected) return
        setTarget({ label: selected.text?.trim().slice(0, 40) || `the selected ${selected.tag}`, html: source.snippet(selected.id) })
        setPane('chat')
        setTimeout(() => inputRef.current?.focus())
    }

    const keys = useRef({ save, undo, redo })
    useEffect(() => { keys.current = { save, undo, redo } })
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey)) return
            const typing = (event.target as HTMLElement).closest('input, textarea, select, .cm-editor')
            const key = event.key.toLowerCase()
            if (key === 's') {
                event.preventDefault()
                keys.current.save()
            } else if (!typing && (key === 'z' || key === 'y')) {
                event.preventDefault()
                if (key === 'y' || event.shiftKey) keys.current.redo()
                else keys.current.undo()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    useEffect(() => {
        if (!dirty) return
        const warn = (event: BeforeUnloadEvent) => event.preventDefault()
        window.addEventListener('beforeunload', warn)
        return () => window.removeEventListener('beforeunload', warn)
    }, [dirty])

    if (failed) {
        return (
            <main className="grid min-h-svh place-content-center justify-items-center gap-5 px-5 text-center">
                <h1 className="display text-4xl">{failed}</h1>
                <Link to="/projects" className="btn btn-saffron">Back to my sites</Link>
            </main>
        )
    }
    if (!project || !status) return <Spinner />

    const building = busy && !source
    const ready = Boolean(source) && !busy

    return (
        <div className="flex h-svh flex-col gap-2 p-2">
            <h1 className="sr-only">{project.name}</h1>
            <header className="flex flex-wrap items-center gap-x-3 gap-y-2 pl-1">
                <Link to="/projects" aria-label="Back to my sites"><img src="/favicon.svg" alt="" className="size-8 rounded-lg" /></Link>
                <input key={project.name} defaultValue={project.name} aria-label="Site name" maxLength={80}
                    onBlur={(event) => rename(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
                    className="min-w-0 flex-1 truncate rounded-md bg-transparent px-2 py-1.5 font-bold hover:bg-vat focus:bg-vat md:max-w-64 md:flex-none" />
                <div className="order-last flex w-full items-center justify-center gap-1 md:order-none md:mx-auto md:w-auto">
                    <div className="flex rounded-lg bg-vat p-0.5" role="group" aria-label="Mode">
                        {modes.map(({ id, label, Icon }) => (
                            <button key={id} className="icon-btn md:w-auto md:grid-flow-col md:gap-2 md:px-3" aria-pressed={mode === id} disabled={!ready} onClick={() => changeMode(id)} title={label}>
                                <Icon className="size-4.5" /><span className="text-sm font-semibold max-lg:sr-only">{label}</span>
                            </button>
                        ))}
                    </div>
                    <div className="hidden rounded-lg bg-vat p-0.5 md:flex" role="group" aria-label="Screen size">
                        {devices.map(({ id, label, Icon }) => (
                            <button key={id} className="icon-btn" aria-pressed={device === id} onClick={() => setDevice(id)} title={label} aria-label={label}><Icon className="size-4.5" /></button>
                        ))}
                    </div>
                    <button className="icon-btn" onClick={undo} disabled={!past.length || !ready || mode === 'code'} title="Undo" aria-label="Undo"><Undo2Icon className="size-4.5" /></button>
                    <button className="icon-btn" onClick={redo} disabled={!future.length || !ready || mode === 'code'} title="Redo" aria-label="Redo"><Redo2Icon className="size-4.5" /></button>
                </div>
                <div className="flex items-center gap-1.5">
                    <a className={`icon-btn max-sm:hidden ${source ? '' : 'pointer-events-none opacity-35'}`} href={`/preview/${projectId}`} target="_blank" rel="noreferrer" title="Open the saved version in a new tab" aria-label="Open the saved version in a new tab"><ExternalLinkIcon className="size-4.5" /></a>
                    <button className="icon-btn" onClick={download} disabled={!source} title="Download" aria-label="Download"><DownloadIcon className="size-4.5" /></button>
                    <button className="btn btn-sm btn-line" onClick={save} disabled={!dirty || saving || busy}><SaveIcon className="size-4" />{dirty ? 'Save' : 'Saved'}</button>
                    <PublishMenu projectId={projectId} live={project.isPublished} disabled={!ready} onToggle={publish} />
                </div>
            </header>

            <div className="flex min-h-0 flex-1 gap-2">
                <div className={`w-full shrink-0 md:block md:w-[21rem] ${pane === 'chat' ? '' : 'hidden'}`}>
                    <Chat project={project} input={input} setInput={setInput} inputRef={inputRef} busy={busy}
                        target={target?.label ?? ''} clearTarget={() => setTarget(null)} onSend={send} onStop={stop} onRollback={rollback} />
                </div>
                <main className={`relative min-w-0 flex-1 md:block ${pane === 'site' ? '' : 'hidden'}`}>
                    {building ? <BuildStage text={text} phase={status.phase} onStop={stop} /> : !source ? (
                        <div className="grid h-full place-content-center justify-items-center gap-5 rounded-xl bg-vat p-6 text-center">
                            <h2 className="display text-4xl">The thread snapped</h2>
                            <p className="max-w-sm text-haze">{status.error || 'This site was not finished.'} No credits were used.</p>
                            <button className="btn btn-saffron" onClick={retry}>Try again</button>
                        </div>
                    ) : mode === 'code' ? (
                        <Suspense fallback={<Spinner />}>
                            <CodeView code={code ?? source.code()} onChange={(value) => { setCode(value); setDirty(true) }} />
                        </Suspense>
                    ) : (
                        <div className="h-full overflow-hidden rounded-xl bg-vat">
                            <div className="mx-auto h-full transition-[max-width] duration-300" style={{ maxWidth: widths[device] }}>
                                <PagePreview source={source} revision={revision} editing={mode === 'edit' && !busy} onSelect={setSelected} handle={handle} className="size-full" />
                            </div>
                        </div>
                    )}
                    {busy && source && (
                        <div className="absolute inset-x-0 bottom-5 flex justify-center px-4" role="status">
                            <p className="flex items-center gap-4 rounded-xl bg-saffron py-2 pl-5 pr-2 font-bold text-dye shadow-2xl">
                                <span className="size-4 animate-spin rounded-full border-3 border-dye border-r-transparent" />
                                {status.phase === 'finishing' ? 'Finishing' : 'Making your change'}
                                <button className="btn btn-sm btn-dye" onClick={stop}>Stop</button>
                            </p>
                        </div>
                    )}
                    {selected && mode === 'edit' && ready && (
                        <div className="absolute inset-x-2 bottom-2 max-h-[55%] overflow-y-auto rounded-xl md:inset-x-auto md:bottom-auto md:right-3 md:top-3 md:max-h-[calc(100%-1.5rem)] md:w-72">
                            <EditorPanel element={selected} onUpdate={update} onAsk={askAbout} onParent={() => preview.current?.send('parent')}
                                onClose={() => { preview.current?.send('clear'); setSelected(null) }} />
                        </div>
                    )}
                </main>
            </div>

            <div className="flex gap-1 rounded-lg bg-vat p-1 md:hidden" role="group" aria-label="View">
                {(['site', 'chat'] as const).map((id) => (
                    <button key={id} aria-pressed={pane === id} onClick={() => setPane(id)} className="flex-1 rounded-md py-2 font-semibold aria-pressed:bg-silk aria-pressed:text-dye">{id === 'site' ? 'Site' : 'Chat'}</button>
                ))}
            </div>
        </div>
    )
}

export default Projects
