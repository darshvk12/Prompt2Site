import { createAuthClient } from 'better-auth/react'
import { API_URL } from '@/configs/axios'

export const authClient = createAuthClient({
    baseURL: API_URL || window.location.origin,
    fetchOptions: { credentials: 'include' },
})

export const { useSession } = authClient
