// A prompt typed before signing in, kept so it can be sent straight after.
const KEY = 'prompt2site:draft'

export interface Draft {
    prompt: string
    look: string
}

export const saveDraft = (draft: Draft) => sessionStorage.setItem(KEY, JSON.stringify(draft))

export const readDraft = (): Draft | null => {
    try {
        return JSON.parse(sessionStorage.getItem(KEY) || 'null')
    } catch {
        return null
    }
}

export const clearDraft = () => sessionStorage.removeItem(KEY)
