import { Script } from 'node:vm';

// Finds faults a reader of the page would hit, so the review pass fixes facts and not guesses.
export const inspect = (html: string, photos: string[] = []) => {
    const problems: string[] = [];
    const add = (problem: string) => { if (problems.length < 14) problems.push(problem); };
    const ids = new Set([...html.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]));

    const dead = new Set<string>();
    for (const [, target] of html.matchAll(/\shref\s*=\s*["']#([^"']*)["']/gi)) {
        if (!target) dead.add('#');
        else if (target !== 'top' && !ids.has(target)) dead.add(`#${target}`);
    }
    if (dead.size) add(`Links that go nowhere: ${[...dead].slice(0, 8).join(', ')}`);

    const local = [...html.matchAll(/\s(?:href|src)\s*=\s*["'](?!https?:|#|mailto:|tel:|data:|\/\/|sms:|whatsapp:|javascript:|\$\{)([^"']+)["']/gi)].map((match) => match[1]);
    if (local.length) add(`Links to files that do not exist: ${[...new Set(local)].slice(0, 6).join(', ')}`);

    if (/lorem ipsum|dolor sit amet/i.test(html)) add('Lorem ipsum filler text');
    const filler = html.match(/\[(?:your|insert|company|business|phone|email|address)[^\]]{0,40}\]|123-456-7890|\(555\)|john doe|example@|@example\.com/i);
    if (filler) add(`Placeholder text: ${filler[0]}`);

    const withoutAlt = (html.match(/<img\b(?![^>]*\salt\s*=)[^>]*>/gi) || []).length;
    if (withoutAlt) add(`${withoutAlt} images have no alt text`);
    const headings = (html.match(/<h1[\s>]/gi) || []).length;
    if (headings !== 1) add(`There are ${headings} h1 headings; there should be one`);
    if (/\balert\s*\(/.test(html)) add('alert() is used; show the message in the page');

    // Compiled to check the syntax, never run.
    for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/\ssrc\s*=/i.test(attributes) || /type\s*=\s*["'](?!text\/javascript)/i.test(attributes) || !code.trim()) continue;
        try {
            new Script(code);
        } catch (error: any) {
            add(`A script does not run: ${String(error?.message).slice(0, 120)}`);
        }
    }

    for (const photo of photos) if (!html.includes(photo)) add(`The client's photo is not used: ${photo}`);
    return problems;
};
