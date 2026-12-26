import { useCallback, useEffect, useRef, useState } from 'react'
import api from '@/configs/axios'
import type { JobStatus } from '@/types'

const idle: JobStatus = { active: false, phase: null, error: '', epoch: 0, received: 0, chunk: '' }

// Follows the AI job of a project and collects the text it writes.
export const useJob = (projectId: string, enabled: boolean, onEnd: (status: JobStatus) => void) => {
    const [status, setStatus] = useState<JobStatus | null>(null)
    const [text, setText] = useState('')
    const [run, setRun] = useState(0)
    const end = useRef(onEnd)
    useEffect(() => { end.current = onEnd })

    useEffect(() => {
        if (!enabled) return
        let stopped = false
        let timer: ReturnType<typeof setTimeout>
        let epoch = 0
        let received = 0
        let wasActive = run > 0

        const poll = async () => {
            try {
                const { data } = await api.get<JobStatus>(`/api/project/status/${projectId}`, { params: { epoch, from: received } })
                if (stopped) return
                const restarted = data.epoch !== epoch
                epoch = data.epoch
                received = data.received
                if (restarted || data.chunk) setText((old) => (restarted ? data.chunk : old + data.chunk))
                setStatus(data)
                if (data.active) wasActive = true
                else {
                    if (wasActive) end.current(data)
                    return
                }
            } catch {
                // Offline or the server is waking up: keep asking
                if (stopped) return
            }
            timer = setTimeout(poll, 900)
        }
        poll()
        return () => {
            stopped = true
            clearTimeout(timer)
        }
    }, [projectId, enabled, run])

    // Call after asking the server to start something
    const follow = useCallback(() => {
        setText('')
        setStatus({ ...idle, active: true, phase: 'planning' })
        setRun((value) => value + 1)
    }, [])

    return { status, text, follow }
}
