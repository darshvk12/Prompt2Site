import { useCallback, useRef, useState } from 'react'
import PagePreview, { type PreviewHandle } from './PagePreview'
import EditorPanel from './EditorPanel'
import { PageSource } from '@/lib/page'
import type { ElementUpdate, SelectedElement } from '@/types'

const sample = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
*{box-sizing:border-box;margin:0}body{font-family:Georgia,serif;background:#fff;color:#d3104f;min-height:100vh;display:flex;flex-direction:column}
nav{display:flex;justify-content:space-between;padding:22px 5vw;font-weight:700}main{flex:1;display:grid;grid-template-columns:1.1fr 1fr;gap:4vw;align-items:center;padding:3vw 5vw}
h1{font-size:clamp(40px,7vw,92px);line-height:.95;letter-spacing:-.03em}p{font-size:19px;line-height:1.5;margin:22px 0 28px;color:#2b0a1f;max-width:36ch}
button{font:700 17px Georgia,serif;background:#d3104f;color:#fff;border:0;border-radius:40px;padding:16px 28px}svg{width:100%}
@media(max-width:640px){main{grid-template-columns:1fr}svg{max-height:200px}}</style></head><body>
<nav><span>Tide &amp; Table</span><span>Open tonight</span></nav><main><div><h1>Fresh off the boat</h1><p>Whole fish over beech embers, bread from the same oven, and a table by the harbour wall.</p><button>Book a table</button></div>
<svg viewBox="0 0 560 330" aria-hidden="true"><path d="M10 165C110 10 330 0 440 145l108-88c-18 74-18 142 0 216l-108-88C330 330 110 320 10 165z" fill="#ff6a3d"/><path d="M160 60c48 66 48 144 0 210M236 40c52 80 52 170 0 250M312 48c48 74 48 160 0 234" stroke="#fff" stroke-width="12" fill="none"/><circle cx="92" cy="146" r="20" fill="#fff"/><circle cx="92" cy="146" r="9" fill="#2b0a1f"/></svg></main></body></html>`

const TryEditor = () => {
    const [source] = useState(() => new PageSource(sample))
    const [selected, setSelected] = useState<SelectedElement | null>(null)
    const preview = useRef<PreviewHandle | null>(null)
    const handle = useCallback((value: PreviewHandle) => { preview.current = value }, [])

    const update = (change: ElementUpdate) => {
        if (!selected) return
        source.update(selected.id, change)
        preview.current?.send('update', { id: selected.id, update: change })
        if (change.remove) setSelected(null)
    }

    return (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
            <PagePreview source={source} revision={0} editing onSelect={setSelected} handle={handle} className="h-[34rem] w-full rounded-xl shadow-[0_30px_60px_-25px_rgb(43_10_31/.7)]" />
            {selected ? (
                <EditorPanel element={selected} onUpdate={update} onParent={() => preview.current?.send('parent')}
                    onClose={() => { preview.current?.send('clear'); setSelected(null) }} />
            ) : (
                <p className="rounded-xl bg-dye p-5 text-lg font-semibold text-silk">Click something on the page and its controls show up here.</p>
            )}
        </div>
    )
}

export default TryEditor
