import CodeMirror from '@uiw/react-codemirror'
import { html } from '@codemirror/lang-html'

const extensions = [html()]

const CodeView = ({ code, onChange }: { code: string; onChange: (code: string) => void }) => (
    <div className="h-full overflow-hidden rounded-xl bg-[#282c34] text-sm">
        <CodeMirror value={code} onChange={onChange} extensions={extensions} theme="dark" height="100%" className="h-full" aria-label="Page source" />
    </div>
)

export default CodeView
