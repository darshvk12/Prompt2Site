import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CopyIcon, ExternalLinkIcon, GlobeIcon } from 'lucide-react'
import { publicUrl } from '@/configs/axios'

interface PublishMenuProps {
    projectId: string
    live: boolean
    disabled: boolean
    onToggle: () => Promise<boolean>
}

const PublishMenu = ({ projectId, live, disabled, onToggle }: PublishMenuProps) => {
    const [open, setOpen] = useState(false)
    const [working, setWorking] = useState(false)
    const root = useRef<HTMLDivElement>(null)
    const url = publicUrl(projectId)

    useEffect(() => {
        if (!open) return
        const close = (event: Event) => {
            if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false)
        }
        // Clicks inside the page preview never reach this window, but they do take its focus
        const blur = () => setOpen(false)
        window.addEventListener('pointerdown', close)
        window.addEventListener('keydown', close)
        window.addEventListener('blur', blur)
        return () => {
            window.removeEventListener('pointerdown', close)
            window.removeEventListener('keydown', close)
            window.removeEventListener('blur', blur)
        }
    }, [open])

    const toggle = async () => {
        setWorking(true)
        const done = await onToggle()
        setWorking(false)
        if (done) setOpen(!live)
    }

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url)
            toast('Link copied')
        } catch {
            toast.error('Could not copy. Select the link and copy it by hand.')
        }
    }

    return (
        <div className="relative" ref={root}>
            <button className="btn btn-sm btn-saffron" disabled={disabled || working} aria-expanded={live ? open : undefined} onClick={() => (live ? setOpen(!open) : toggle())}>
                <GlobeIcon className="size-4" />{live ? 'Live' : 'Publish'}
            </button>
            {open && live && (
                <div className="absolute right-0 top-full z-50 mt-2 w-[min(21rem,calc(100vw-1.5rem))] rounded-xl bg-silk p-4 text-dye shadow-2xl">
                    <p className="font-bold">Your site is live</p>
                    <input readOnly value={url} aria-label="Public link" onFocus={(event) => event.target.select()} className="mt-2 w-full rounded-md bg-white px-3 py-2 text-sm ring-1 ring-dye/30" />
                    <div className="mt-3 flex gap-2">
                        <button className="btn btn-sm btn-dye" onClick={copy}><CopyIcon className="size-4" />Copy link</button>
                        <a className="btn btn-sm btn-line" href={url} target="_blank" rel="noreferrer"><ExternalLinkIcon className="size-4" />Open</a>
                    </div>
                    <button className="mt-3 text-sm underline underline-offset-4" onClick={toggle} disabled={working}>Take it offline</button>
                </div>
            )}
        </div>
    )
}

export default PublishMenu
