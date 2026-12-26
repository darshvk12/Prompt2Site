import { lazy, Suspense } from 'react'
import { Outlet, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Spinner from './components/Spinner'
import Home from './pages/Home'
import { usePageWeave, useSwing } from './lib/motion'

const Pricing = lazy(() => import('./pages/Pricing'))
const Builder = lazy(() => import('./pages/Projects'))
const MyProjects = lazy(() => import('./pages/MyProjects'))
const Preview = lazy(() => import('./pages/Preview'))
const Community = lazy(() => import('./pages/Community'))
const View = lazy(() => import('./pages/View'))
const AuthPage = lazy(() => import('./pages/auth/AuthPage'))
const Settings = lazy(() => import('./pages/Settings'))
const Loading = lazy(() => import('./pages/Loading'))
const NotFound = lazy(() => import('./pages/NotFound'))

const Site = () => (
    <div className="flex min-h-svh flex-col">
        <Navbar />
        <div className="flex-1">
            <Suspense fallback={<Spinner />}><Outlet /></Suspense>
        </div>
        <Footer />
    </div>
)

const App = () => {
    const location = usePageWeave()
    useSwing()

    return (
        <>
            <Toaster position="bottom-center" toastOptions={{ style: { background: '#fff4e6', color: '#2b0a1f', border: 0, fontWeight: 600, fontFamily: 'var(--font-sans)' } }} />
            <Suspense fallback={<Spinner />}>
                <Routes location={location}>
                    <Route element={<Site />}>
                        <Route path="/" element={<Home />} />
                        <Route path="/pricing" element={<Pricing />} />
                        <Route path="/projects" element={<MyProjects />} />
                        <Route path="/community" element={<Community />} />
                        <Route path="/auth/:pathname" element={<AuthPage />} />
                        <Route path="/account/settings" element={<Settings />} />
                        <Route path="/loading" element={<Loading />} />
                        <Route path="*" element={<NotFound />} />
                    </Route>
                    <Route path="/projects/:projectId" element={<Builder key={location.pathname} />} />
                    <Route path="/preview/:projectId" element={<Preview />} />
                    <Route path="/preview/:projectId/:versionId" element={<Preview />} />
                    <Route path="/view/:projectId" element={<View />} />
                </Routes>
            </Suspense>
        </>
    )
}

export default App
