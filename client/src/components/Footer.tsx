import { Link } from 'react-router-dom'
import Logo from './Logo'

const Footer = () => (
    <footer className="border-t border-vat-2 text-silk">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-10 gap-y-5 px-5 py-9 md:px-10">
            <Link to="/" aria-label="Prompt2Site home"><Logo /></Link>
            <nav className="flex flex-wrap gap-x-7 gap-y-2 text-haze" aria-label="Footer">
                <Link to="/community" className="hover:text-silk">Community</Link>
                <Link to="/pricing" className="hover:text-silk">Pricing</Link>
                <a href="https://github.com/darshvk12/Prompt2Site" target="_blank" rel="noreferrer" className="hover:text-silk">GitHub</a>
            </nav>
            <p className="text-sm text-haze md:ml-auto">© {new Date().getFullYear()} Prompt2Site</p>
        </div>
    </footer>
)

export default Footer
