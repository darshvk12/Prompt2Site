import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import api, { errorMessage } from '@/configs/axios'
import { useSession } from './auth-client'

export const useRemix = () => {
    const { data: session } = useSession()
    const navigate = useNavigate()
    const [busy, setBusy] = useState('')

    const remix = async (projectId: string) => {
        if (!session?.user) {
            toast('Sign in to make your own copy.')
            return navigate('/auth/sign-in')
        }
        setBusy(projectId)
        try {
            const { data } = await api.post(`/api/project/remix/${projectId}`)
            navigate(`/projects/${data.projectId}`)
        } catch (error) {
            toast.error(errorMessage(error))
            setBusy('')
        }
    }
    return { remix, busy }
}
