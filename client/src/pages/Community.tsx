import { useEffect, useState } from 'react'
import { SearchIcon } from 'lucide-react'
import api, { errorMessage } from '@/configs/axios'
import { useRemix } from '@/lib/useRemix'
import Spinner from '@/components/Spinner'
import Tapestry from '@/components/Tapestry'
import type { ProjectSummary } from '@/types'

const Community = () => {
    const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
    const [failed, setFailed] = useState('')
    const [query, setQuery] = useState('')
    const { remix, busy } = useRemix()

    useEffect(() => {
        api.get('/api/project/published')
            .then(({ data }) => setProjects(data.projects))
            .catch((error) => setFailed(errorMessage(error)))
    }, [])

    if (failed) return <p className="px-5 py-32 text-center text-lg">{failed}</p>
    if (!projects) return <Spinner />

    const words = query.trim().toLowerCase()
    const found = projects.filter((project) => `${project.name} ${project.initial_prompt} ${project.user?.name}`.toLowerCase().includes(words))

    return (
        <main className="mx-auto max-w-[1500px] px-5 pb-24 pt-10 md:px-10">
            <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
                <div>
                    <h1 className="display text-[clamp(2.6rem,6vw,5.2rem)]">Community</h1>
                    <p className="mt-4 text-lg text-haze">Sites people have published. Remix one to get your own copy to change.</p>
                </div>
                <label className="relative w-full sm:w-72">
                    <span className="sr-only">Search sites</span>
                    <SearchIcon className="absolute left-3 top-3 size-5 text-haze" />
                    <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="field min-h-11 pl-10 text-base" />
                </label>
            </div>
            {found.length === 0 && <p className="text-xl text-haze">{projects.length ? 'No site matches that.' : 'Nothing published yet. Yours could be the first.'}</p>}
            <div className="grid grid-cols-1 gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
                {found.map((project) => (
                    <Tapestry key={project.id} to={`/view/${project.id}`} title={project.name} source={`/api/project/published/${project.id}`}>
                        <div className="flex items-center justify-between gap-3 text-haze">
                            <span className="truncate">by {project.user?.name}</span>
                            <button className="btn btn-sm btn-line text-silk" disabled={Boolean(busy)} onClick={() => remix(project.id)}>{busy === project.id ? 'Copying' : 'Remix'}</button>
                        </div>
                    </Tapestry>
                ))}
            </div>
        </main>
    )
}

export default Community
