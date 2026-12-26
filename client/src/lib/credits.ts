import { useEffect, useSyncExternalStore } from 'react'
import api from '@/configs/axios'
import { useSession } from './auth-client'

export const COST = 5

let credits: number | null = null
const listeners = new Set<() => void>()
const set = (value: number | null) => {
    credits = value
    listeners.forEach((listener) => listener())
}

export const refreshCredits = async () => {
    try {
        const { data } = await api.get('/api/user/credits')
        set(data.credits)
    } catch {
        // The badge keeps its last value; anything that spends credits reports its own errors.
    }
}

export const useCredits = () => {
    const { data: session } = useSession()
    const userId = session?.user.id
    useEffect(() => {
        if (userId) refreshCredits()
        else set(null)
    }, [userId])
    return useSyncExternalStore((listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
    }, () => credits)
}
