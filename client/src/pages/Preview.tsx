import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import api, { errorMessage } from '@/configs/axios'
import { SANDBOX, viewable } from '@/lib/page'
import { useProtected } from '@/lib/useProtected'
import Spinner from '@/components/Spinner'

// Full-window view of one of the user's own sites, or of an older version of it
const Preview = () => {
    const userId = useProtected()
    const { projectId, versionId } = useParams()
    const [code, setCode] = useState<string | null>(null)
    const [failed, setFailed] = useState('')

    useEffect(() => {
        if (!userId) return
        api.get(`/api/project/preview/${projectId}${versionId ? `/${versionId}` : ''}`)
            .then(({ data }) => {
                document.title = data.name
                if (data.code) setCode(data.code)
                else setFailed('This site has not been built yet.')
            })
            .catch((error) => setFailed(errorMessage(error)))
    }, [userId, projectId, versionId])

    if (failed) return <p className="grid min-h-svh place-items-center text-lg">{failed}</p>
    if (!code) return <Spinner />
    return <iframe srcDoc={viewable(code)} title="Preview" sandbox={SANDBOX} className="h-svh w-full bg-white" />
}

export default Preview
