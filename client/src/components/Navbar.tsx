import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { UserButton } from '@daveyplate/better-auth-ui'
import { MenuIcon, XIcon } from 'lucide-react'
import { useSession } from '@/lib/auth-client'
import { useCredits } from '@/lib/credits'
import Logo from './Logo'

const links = [
    { to: '/projects', label: 'My sites' },
    { to: '/community', label: 'Community' },
    { to: '/pricing', label: 'Pricing' },
]

const Navbar = () => {
    const [open, setOpen] = useState(false)
    const { data: session, isPending } = useSession()
    const credits = useCredits()
    // The landing page starts on saffron, everything else on dark dye
    const light = useLocation().pathname === '/'

    const items = links.map(({ to, label }) => (
        <NavLink key={to} to={to} onClick={() => setOpen(false)}
            className={({ isActive }) => `py-2 font-semibold underline-offset-8 hover:underline ${isActive ? 'underline decoration-2' : ''}`}>
            {label}
        </NavLink>
    ))

    return (
        <header className={`${light ? 'absolute inset-x-0 top-0 text-dye' : 'text-silk'} z-40`}>
            <nav className="mx-auto flex max-w-[1500px] items-center gap-8 px-5 py-4 max-sm:gap-4 md:px-10" aria-label="Main">
                <Link to="/" aria-label="Prompt2Site home" onClick={() => setOpen(false)}><Logo /></Link>
                <div className="hidden gap-7 md:flex">{items}</div>
                <div className="ml-auto flex min-h-11 items-center gap-3">
                    {session?.user ? (
                        <>
                            {credits !== null && (
                                <Link to="/pricing" className="btn btn-sm btn-line tabular-nums max-sm:px-2.5" aria-label={`${credits} credits`}>{credits}<span className="max-sm:hidden">credits</span></Link>
                            )}
                            <UserButton size="icon" />
                        </>
                    ) : !isPending && (
                        <Link to="/auth/sign-in" className={`btn btn-sm ${light ? 'btn-dye' : 'btn-saffron'}`}>Sign in</Link>
                    )}
                    <button className="grid size-10 place-items-center md:hidden" onClick={() => setOpen(!open)}
                        aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'}>
                        {open ? <XIcon /> : <MenuIcon />}
                    </button>
                </div>
            </nav>
            {open && (
                <div className="absolute inset-x-3 z-50 flex flex-col rounded-xl bg-silk p-5 text-xl text-dye shadow-2xl md:hidden">{items}</div>
            )}
        </header>
    )
}

export default Navbar
