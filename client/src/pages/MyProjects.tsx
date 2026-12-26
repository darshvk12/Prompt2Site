import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import api, { errorMessage } from '@/configs/axios'
import { useProtected } from '@/lib/useProtected'
import Spinner from '@/components/Spinner'
import Tapestry from '@/components/Tapestry'
import type { ProjectSummary } from '@/types'

const MyProjects = () => {
    const userId = useProtected()
    const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
    const [failed, setFailed] = useState('')

    useEffect(() => {
        if (!userId) return
        api.get('/api/user/projects')
            .then(({ data }) => setProjects(data.projects))
            .catch((error) => setFailed(errorMessage(error)))
    }, [userId])

    const remove = async (project: ProjectSummary) => {
        if (!window.confirm(`Delete "${project.name}"? This cannot be undone.`)) return
        try {
            await api.delete(`/api/project/${project.id}`)
            setProjects((old) => old?.filter((item) => item.id !== project.id) ?? null)
            toast('Site deleted')
        } catch (error) {
            toast.error(errorMessage(error))
        }
    }

    if (failed) return <p className="px-5 py-32 text-center text-lg">{failed}</p>
    if (!projects) return <Spinner />

    return (
        <main className="mx-auto max-w-[1500px] px-5 pb-24 pt-10 md:px-10">
            <div className="mb-12 flex flex-wrap items-end justify-between gap-5">
                <h1 className="display text-[clamp(2.6rem,6vw,5.2rem)]">My sites</h1>
                {projects.length > 0 && <Link to="/" className="btn btn-saffron"><PlusIcon className="size-5" />New site</Link>}
            </div>
            {projects.length === 0 ? (
                <div className="flex flex-col items-start gap-6">
                    <p className="max-w-md text-xl text-haze">Nothing on the rail yet. Describe a site and it will hang here when it is done.</p>
                    <Link to="/" className="btn btn-saffron">Build your first site</Link>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
                    {projects.map((project) => (
                        <Tapestry key={project.id} to={`/projects/${project.id}`} title={project.name} source={project.hasCode ? `/api/project/preview/${project.id}` : null}>
                            <div className="flex items-center gap-3 text-haze">
                                <span>{new Date(project.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
                                {project.isPublished && <span className="font-semibold text-saffron">Live</span>}
                                <button className="icon-btn ml-auto" onClick={() => remove(project)} aria-label={`Delete ${project.name}`} title="Delete"><Trash2Icon className="size-4.5" /></button>
                            </div>
                        </Tapestry>
                    ))}
                </div>
            )}
        </main>
    )
}

export default MyProjects
