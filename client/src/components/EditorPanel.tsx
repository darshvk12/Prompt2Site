import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/configs/axios'
import { uploadPhoto } from '@/lib/photo'
import { CornerLeftUpIcon, ImageUpIcon, SparklesIcon, Trash2Icon, XIcon } from 'lucide-react'
import type { ElementUpdate, SelectedElement } from '@/types'

interface EditorPanelProps {
    element: SelectedElement
    onUpdate: (update: ElementUpdate) => void
    onParent: () => void
    onClose: () => void
    onAsk?: () => void
}

const names: Record<string, string> = { a: 'Link', button: 'Button', img: 'Picture', p: 'Text', span: 'Text', h1: 'Headline', h2: 'Heading', h3: 'Heading', section: 'Section', header: 'Header', footer: 'Footer', nav: 'Menu', li: 'List item', ul: 'List', svg: 'Icon', input: 'Input' }

// Computed colors can come back in any CSS syntax, but the color input only takes #rrggbb
const toHex = (color: string) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!context) return '#000000'
    context.fillStyle = color
    context.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
    if (!a) return '#ffffff'
    return `#${[r, g, b].map((part) => part.toString(16).padStart(2, '0')).join('')}`
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <label className="block text-sm"><span className="mb-1 block text-haze">{label}</span>{children}</label>
)

const EditorPanel = ({ element, onUpdate, onParent, onClose, onAsk }: EditorPanelProps) => {
    const [values, setValues] = useState(element)
    const [shown, setShown] = useState(element)
    if (shown !== element) {
        setShown(element)
        setValues(element)
    }

    const [uploading, setUploading] = useState(false)

    const change = (update: ElementUpdate) => {
        // An upload can finish after something else was selected
        setValues((old) => (old.id === element.id ? { ...old, ...update, styles: { ...old.styles, ...update.styles } } as SelectedElement : old))
        onUpdate(update)
    }
    const replacePicture = async (file?: File) => {
        if (!file) return
        setUploading(true)
        try {
            change({ src: (await uploadPhoto(file)).url })
        } catch (error) {
            toast.error(errorMessage(error))
        }
        setUploading(false)
    }
    const style = (name: string, value: string) => change({ styles: { [name]: value } })

    const color = (label: string, name: string) => (
        <Row label={label}>
            <input type="color" value={toHex(values.styles[name])} onChange={(event) => style(name, event.target.value)}
                className="h-10 w-full cursor-pointer rounded-md bg-dye p-1" />
        </Row>
    )
    const slider = (label: string, name: string, max: number) => (
        <Row label={`${label}: ${Math.round(parseFloat(values.styles[name]) || 0)}px`}>
            <input type="range" min={0} max={max} value={parseFloat(values.styles[name]) || 0}
                onChange={(event) => style(name, `${event.target.value}px`)} className="w-full accent-saffron" />
        </Row>
    )

    return (
        <div className="flex flex-col gap-4 rounded-xl bg-vat p-4 text-silk shadow-2xl">
            <div className="flex items-center gap-1">
                <h3 className="mr-auto text-lg font-bold">{names[element.tag] || 'Block'}</h3>
                <button className="icon-btn" onClick={onParent} title="Select what this sits in" aria-label="Select what this sits in"><CornerLeftUpIcon className="size-4.5" /></button>
                <button className="icon-btn" onClick={() => onUpdate({ remove: true })} title="Delete" aria-label="Delete this element"><Trash2Icon className="size-4.5" /></button>
                <button className="icon-btn" onClick={onClose} title="Close" aria-label="Close"><XIcon className="size-4.5" /></button>
            </div>
            {onAsk && <button className="btn btn-sm btn-saffron" onClick={onAsk}><SparklesIcon className="size-4" />Ask AI to change this</button>}
            {values.text !== null && (
                <Row label="Text"><textarea className="field min-h-20" value={values.text} onChange={(event) => change({ text: event.target.value })} /></Row>
            )}
            {values.src !== null && (
                <Row label="Picture address"><input className="field" value={values.src} onChange={(event) => change({ src: event.target.value })} /></Row>
            )}
            {values.src !== null && onAsk && (
                <label className={`btn btn-sm btn-line cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-pink ${uploading ? 'pointer-events-none opacity-50' : ''}`}>
                    <ImageUpIcon className="size-4" />{uploading ? 'Uploading' : 'Use your own photo'}
                    <input type="file" accept="image/*" className="sr-only" onChange={(event) => { replacePicture(event.target.files?.[0]); event.target.value = '' }} />
                </label>
            )}
            {values.href !== null && (
                <Row label="Goes to"><input className="field" value={values.href} onChange={(event) => change({ href: event.target.value })} /></Row>
            )}
            <div className="grid grid-cols-2 gap-3">
                {color('Text color', 'color')}
                {color('Background', 'backgroundColor')}
            </div>
            {slider('Text size', 'fontSize', 140)}
            {slider('Rounded corners', 'borderRadius', 80)}
            {slider('Inner space', 'padding', 120)}
            <div className="grid grid-cols-2 gap-3">
                <Row label="Weight">
                    <select className="field" value={values.styles.fontWeight} onChange={(event) => style('fontWeight', event.target.value)}>
                        {['300', '400', '500', '600', '700', '800', '900'].map((weight) => <option key={weight}>{weight}</option>)}
                    </select>
                </Row>
                <Row label="Align">
                    <select className="field" value={values.styles.textAlign} onChange={(event) => style('textAlign', event.target.value)}>
                        {[['start', 'Default'], ['left', 'Left'], ['center', 'Center'], ['right', 'Right']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </Row>
            </div>
            <details className="text-sm">
                <summary className="cursor-pointer text-haze">Tailwind classes</summary>
                <textarea aria-label="Tailwind classes" className="field mt-2 min-h-20 font-mono text-xs" value={values.className} onChange={(event) => change({ className: event.target.value })} />
            </details>
        </div>
    )
}

export default EditorPanel
