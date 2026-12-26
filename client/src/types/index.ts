export interface Message {
    id: string
    role: 'user' | 'assistant'
    content: string
    timestamp: string
}

export interface Version {
    id: string
    description: string | null
    timestamp: string
}

export interface ProjectSummary {
    id: string
    name: string
    initial_prompt: string
    createdAt: string
    isPublished?: boolean
    hasCode?: boolean
    user?: { name: string }
}

export interface Project extends ProjectSummary {
    current_code: string | null
    current_version_index: string
    isPublished: boolean
    conversation: Message[]
    versions: Version[]
}

export type Phase = 'planning' | 'writing' | 'editing' | 'polishing' | 'finishing' | 'done' | 'failed'

export interface JobStatus {
    id?: string
    active: boolean
    kind?: 'create' | 'revise'
    phase: Phase | null
    error: string
    epoch: number
    received: number
    chunk: string
}

export interface SelectedElement {
    id: string
    tag: string
    text: string | null
    className: string
    src: string | null
    href: string | null
    styles: Record<string, string>
}

export interface ElementUpdate {
    text?: string
    className?: string
    src?: string
    href?: string
    styles?: Record<string, string>
    remove?: boolean
}
