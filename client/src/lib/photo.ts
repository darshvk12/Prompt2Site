import api from '@/configs/axios'

export interface Photo {
    id: string
    url: string
}

const LONGEST = 1600

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

// Phone photos are 5 MB and up. Shrinking them here keeps uploads quick and drops the location
// data cameras write into the file.
const shrink = async (file: File) => {
    const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(picture.width * scale))
    canvas.height = Math.max(1, Math.round(picture.height * scale))
    canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height)
    picture.close()
    const webp = await encode(canvas, 'image/webp', 0.82)
    // Safari cannot write WebP and hands back a PNG, which is far too big for a photo
    const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg', 0.84)
    if (!blob) throw new Error('This picture could not be read')
    return blob
}

export const uploadPhoto = async (file: File): Promise<Photo> => {
    const blob = await shrink(file)
    const { data } = await api.post<Photo>('/api/user/photo', blob, { headers: { 'Content-Type': blob.type } })
    return data
}
