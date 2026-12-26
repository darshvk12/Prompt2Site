import { useCallback, useEffect, useRef, useState } from 'react'
import { SANDBOX, type PageSource } from '@/lib/page'
import type { ElementUpdate, SelectedElement } from '@/types'

export interface PreviewHandle {
    send: (type: 'update' | 'clear' | 'parent', payload?: { id: string; update: ElementUpdate }) => void
}

interface PagePreviewProps {
    source: PageSource
    // Bump to reload the frame from the source
    revision: number
    editing: boolean
    onSelect: (element: SelectedElement | null) => void
    handle: (handle: PreviewHandle) => void
    className?: string
}

const PagePreview = ({ source, revision, editing, onSelect, handle, className = '' }: PagePreviewProps) => {
    const frame = useRef<HTMLIFrameElement>(null)
    const mode = useRef(editing)
    const [html, setHtml] = useState(() => source.preview())
    const [shown, setShown] = useState({ source, revision })
    if (shown.source !== source || shown.revision !== revision) {
        setShown({ source, revision })
        setHtml(source.preview())
    }

    const post = useCallback((type: string, payload?: unknown) => {
        frame.current?.contentWindow?.postMessage({ source: 'p2s', type, payload }, '*')
    }, [])

    useEffect(() => { handle({ send: post }) }, [handle, post])

    useEffect(() => {
        mode.current = editing
        post('mode', editing)
    }, [editing, post])

    useEffect(() => {
        const listen = (event: MessageEvent) => {
            // Only the previewed page may talk to the editor
            if (event.source !== frame.current?.contentWindow || event.data?.source !== 'p2s') return
            if (event.data.type === 'ready') post('mode', mode.current)
            if (event.data.type === 'select') onSelect(event.data.payload)
            if (event.data.type === 'clear') onSelect(null)
        }
        window.addEventListener('message', listen)
        return () => window.removeEventListener('message', listen)
    }, [onSelect, post])

    return <iframe ref={frame} srcDoc={html} title="Your site" sandbox={SANDBOX} className={`bg-white ${className}`} />
}

export default PagePreview
