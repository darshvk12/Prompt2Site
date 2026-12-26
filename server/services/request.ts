import type { ClientPhoto } from './photos';

// Everything below this line in a stored request came from the questions and stays private:
// the community page shows the description only.
const DETAILS = '\n\nFacts from the client:\n';
const PHOTOS = '\n\nPhotos from the client:\n';

export interface Detail {
    question: string;
    answer: string;
}

export const readDetails = (given: unknown): Detail[] =>
    (Array.isArray(given) ? given : [])
        .slice(0, 6)
        .map((item) => ({
            question: typeof item?.question === 'string' ? item.question.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
            answer: typeof item?.answer === 'string' ? item.answer.trim().slice(0, 1500) : '',
        }))
        .filter((item) => item.question && item.answer);

export const describe = (prompt: string, details: Detail[], photos: ClientPhoto[]) => {
    const facts = details.length ? DETAILS + details.map((item) => `- ${item.question} ${item.answer}`).join('\n') : '';
    const pictures = photos.length ? PHOTOS + photos.map((photo) => `- ${photo.url} ${photo.caption || '(no description)'}`).join('\n') : '';
    return {
        full: prompt + facts + pictures,
        chat: prompt
            + details.map((item) => `\n\n${item.question}\n${item.answer}`).join('')
            + (photos.length ? `\n\n${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} added` : ''),
    };
};

export const publicPart = (request: string) => request.split(DETAILS)[0].split(PHOTOS)[0];

export const photosIn = (request: string) => {
    const list = request.split(PHOTOS)[1];
    return list ? [...list.matchAll(/^- (\S+)/gm)].map((match) => match[1]) : [];
};
