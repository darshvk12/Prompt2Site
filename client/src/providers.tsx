import type { ReactNode } from 'react'
import { AuthUIProvider } from '@daveyplate/better-auth-ui'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { authClient } from '@/lib/auth-client'
import { readDraft } from '@/lib/draft'

export function Providers({ children }: { children: ReactNode }) {
    const navigate = useNavigate()
    return (
        <AuthUIProvider
            authClient={authClient}
            navigate={navigate}
            replace={(href) => navigate(href, { replace: true })}
            Link={({ href, ...props }) => <Link {...props} to={href} />}
            // After signing in, go back to the prompt that was waiting, or to the user's sites
            redirectTo={readDraft() ? '/' : '/projects'}
            // Resetting by email needs a mail service, which the server does not have
            credentials={{ forgotPassword: false }}
            deleteUser
            toast={({ variant, message }) => (variant === 'error' ? toast.error(message) : toast(message))}
        >
            {children}
        </AuthUIProvider>
    )
}
