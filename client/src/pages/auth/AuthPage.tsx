import { useParams } from 'react-router-dom'
import { AuthView } from '@daveyplate/better-auth-ui'

const AuthPage = () => {
    const { pathname } = useParams()
    return (
        <main className="mx-auto grid max-w-5xl items-center gap-10 px-5 py-12 md:grid-cols-2 md:py-20">
            <div className="hidden md:block">
                <div className="tapestry">
                    <div className="tapestry-rod" />
                    <div className="tapestry-hang">
                        <div className="tapestry-cloth"><img src="/cloth/3.webp" alt="" width={1200} height={800} /></div>
                        <div className="tapestry-fringe" />
                    </div>
                </div>
            </div>
            <div className="flex justify-center"><AuthView pathname={pathname} /></div>
        </main>
    )
}

export default AuthPage
