import { Link } from 'react-router-dom'

const NotFound = () => (
    <main className="grid min-h-[70svh] place-content-center justify-items-center gap-6 px-5 text-center">
        <h1 className="display text-5xl md:text-7xl">Loose thread</h1>
        <p className="text-lg text-haze">There is no page at this address.</p>
        <Link to="/" className="btn btn-saffron">Go to the start</Link>
    </main>
)

export default NotFound
