import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeftIcon } from 'lucide-react'
import api, { errorMessage } from '@/configs/axios'
import { SANDBOX, viewable } from '@/lib/page'
import { useRemix } from '@/lib/useRemix'
import Spinner from '@/components/Spinner'

const View = () => {
    const { projectId = '' } = useParams()
    const [site, setSite] = useState<{ code: string; name: string; author: string } | null>(null)
    const [failed, setFailed] = useState('')
    const { remix, busy } = useRemix()

    useEffect(() => {
        api.get(`/api/project/published/${projectId}`)
            .then(({ data }) => {
                setSite(data)
                document.title = `${data.name} on Prompt2Site`
            })
            .catch((error) => setFailed(errorMessage(error)))
    }, [projectId])

    if (!site && !failed) return <Spinner />

    return (
        <div className="flex h-svh flex-col">
            <header className="flex items-center gap-3 px-3 py-2">
                <Link to="/community" className="icon-btn" aria-label="Back to community"><ArrowLeftIcon className="size-5" /></Link>
                <h1 className="min-w-0 truncate font-bold">{site ? site.name : 'Site not available'}{site && <span className="font-normal text-haze"> by {site.author}</span>}</h1>
                {site && <button className="btn btn-sm btn-saffron ml-auto" disabled={Boolean(busy)} onClick={() => remix(projectId)}>Remix this</button>}
            </header>
            {site
                ? <iframe srcDoc={viewable(site.code)} title={site.name} sandbox={SANDBOX} className="w-full flex-1 bg-white" />
                : <p className="grid flex-1 place-items-center text-lg">{failed}</p>}
        </div>
    )
}

export default View
