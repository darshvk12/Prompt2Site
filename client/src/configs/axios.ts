import axios, { isAxiosError } from 'axios'

// Empty means "same address as this page", for hosts that forward /api to the server.
export const API_URL: string = import.meta.env.VITE_BASEURL ?? ''

const api = axios.create({ baseURL: API_URL, withCredentials: true })

export const errorMessage = (error: unknown) => {
    if (isAxiosError(error)) {
        const message = error.response?.data?.message
        if (typeof message === 'string') return message
        if (!error.response) return 'Could not reach the server. Check your connection and try again.'
    }
    return 'Something went wrong. Please try again.'
}

export const publicUrl = (projectId: string) => `${API_URL || window.location.origin}/site/${projectId}`

export default api
