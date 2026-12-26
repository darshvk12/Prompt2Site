export interface Look {
    id: string
    name: string
    colors: string[]
    text: string
}

export const looks: Look[] = [
    { id: '', name: 'Surprise me', colors: ['#ff2e74', '#1637d8', '#0a8f68'], text: '' },
    { id: 'bold', name: 'Bold', colors: ['#ff4b2b', '#ffd400', '#111111'], text: 'Bold and graphic: oversized heavy type, flat saturated color blocks, strong contrast.' },
    { id: 'calm', name: 'Calm', colors: ['#dfe7e2', '#8fa89b', '#33463d'], text: 'Calm and airy: soft natural colors, lots of empty space, light type, gentle motion.' },
    { id: 'editorial', name: 'Magazine', colors: ['#ffffff', '#c9c9c9', '#0d0d0d'], text: 'Like a printed magazine: large serif headlines, columns, big photography, restrained color.' },
    { id: 'playful', name: 'Playful', colors: ['#7ad7ff', '#ffe35c', '#ff8fc7'], text: 'Playful: rounded shapes, bright cheerful colors, chunky friendly type, small surprises on hover.' },
    { id: 'night', name: 'Night', colors: ['#0c1024', '#3d4bd8', '#8df5e0'], text: 'Dark and cinematic: deep background, one glowing accent, full-bleed imagery, smooth reveals.' },
]

export const starters = [
    { label: 'Restaurant', prompt: 'A website for a small seafood restaurant by the harbour, with the menu, opening hours, a photo gallery and a table booking form.' },
    { label: 'Portfolio', prompt: 'A portfolio for a data analyst: intro, three case studies with results, skills, and a contact form.' },
    { label: 'Shop', prompt: 'An online shop front for handmade ceramics with a product grid, category filters, a working cart drawer and a story section.' },
    { label: 'Event', prompt: 'A landing page for a two-day college hackathon with a countdown, schedule tabs, prizes, FAQs and a registration form.' },
    { label: 'App', prompt: 'A budget tracker app: add income and expenses, see totals, a monthly chart and a list you can filter.' },
]

export const withLook = (prompt: string, lookId: string) => {
    const look = looks.find((item) => item.id === lookId)
    return look?.text ? `${prompt}\n\nVisual direction: ${look.text}` : prompt
}
