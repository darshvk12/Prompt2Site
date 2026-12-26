import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from './auth-client'

// Sends signed-out visitors to the sign-in page. Returns the user id once there is one.
export const useProtected = () => {
    const { data: session, isPending } = useSession()
    const navigate = useNavigate()
    const userId = session?.user.id
    useEffect(() => {
        if (!isPending && !userId) navigate('/auth/sign-in', { replace: true })
    }, [isPending, userId, navigate])
    return userId
}
