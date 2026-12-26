const TAILWIND = '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>';

// Generated images come from a third party that can be slow or fail, so every page
// swaps a broken one for a stock photo of the same size.
const IMAGE_FALLBACK = `<script data-p2s="img">addEventListener('error',function(e){var i=e.target;if(!i||i.tagName!=='IMG'||i.dataset.p2sFallback)return;i.dataset.p2sFallback='1';var w=Math.min(i.width||0,1600)||1200,h=Math.min(i.height||0,1200)||800;i.src='https://picsum.photos/seed/'+encodeURIComponent((i.alt||'site').slice(0,40))+'/'+Math.round(w)+'/'+Math.round(h)},true)</script>`;

// Published pages run in an opaque origin, where touching localStorage throws and would
// kill the page's own scripts. Give them an in-memory stand-in.
export const STORAGE_SHIM = `<script data-p2s="storage">(function(){function m(){var d={};return{getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}['localStorage','sessionStorage'].forEach(function(n){try{window[n].length}catch(e){Object.defineProperty(window,n,{value:m(),configurable:true})}})})()</script>`;

export const isCompleteHtml = (text: string) => /<\/html>/i.test(text);

// Pull the document out of a model reply that may have code fences or chatter around it.
export const extractHtml = (text: string) => {
    const start = text.search(/<!doctype html|<html[\s>]/i);
    let html = start >= 0 ? text.slice(start) : text;
    const end = html.toLowerCase().lastIndexOf('</html>');
    if (end >= 0) html = html.slice(0, end + 7);
    else html = html.replace(/\n?```\s*$/, '');
    return html.trim();
};

export const insertInHead = (html: string, snippet: string) => {
    if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (tag) => `${tag}\n${snippet}`);
    if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (tag) => `${tag}\n<head>${snippet}</head>`);
    return snippet + html;
};

// Returns a page that is ready to render, or null when the reply is not a usable page.
export const finalizeHtml = (text: string): string | null => {
    let html = extractHtml(text);
    const body = html.search(/<body[\s>]/i);
    if (body < 0) return null;

    const content = html
        .slice(body)
        .replace(/<(script|style)[\s\S]*?(<\/\1>|$)/gi, '')
        .replace(/<[^>]+>/g, '')
        .trim();
    if (content.length < 40) return null;

    if (!isCompleteHtml(html)) {
        // Ran out of room: drop the half-written tag or script, then close the document.
        const lastScript = html.toLowerCase().lastIndexOf('<script');
        if (lastScript > html.toLowerCase().lastIndexOf('</script>')) html = html.slice(0, lastScript);
        html = html.replace(/<[^>]*$/, '');
        html += '\n</body>\n</html>';
    }

    const head: string[] = [];
    if (!/<meta[^>]+charset/i.test(html)) head.push('<meta charset="UTF-8">');
    if (!/<meta[^>]+viewport/i.test(html)) head.push('<meta name="viewport" content="width=device-width, initial-scale=1.0">');
    if (!/tailwindcss/i.test(html)) head.push(TAILWIND);
    if (!html.includes('data-p2s="img"')) head.push(IMAGE_FALLBACK);
    if (head.length) html = insertInHead(html, head.join('\n'));
    if (!/^<!doctype/i.test(html)) html = `<!DOCTYPE html>\n${html}`;
    return html;
};

export interface Edit {
    search: string;
    replace: string;
}

export const parseEdits = (text: string): Edit[] => {
    const edits: Edit[] = [];
    const pattern = /<{5,}\s*SEARCH[^\n]*\n([\s\S]*?)\n?={5,}[^\n]*\n([\s\S]*?)\n?>{5,}\s*REPLACE/g;
    let match;
    while ((match = pattern.exec(text))) {
        if (match[1].trim()) edits.push({ search: match[1], replace: match[2] });
    }
    return edits;
};

// Applies whichever edits fit, for changes that are welcome but not required.
export const applyWhatFits = (html: string, edits: Edit[]) => {
    let result = html;
    for (const edit of edits) result = applyEdits(result, [edit]) ?? result;
    return result;
};

// Applies every edit or none. Indentation differences are tolerated, ambiguity is not.
export const applyEdits = (html: string, edits: Edit[]): string | null => {
    let result = html.replace(/\r\n/g, '\n');
    for (const { search, replace } of edits) {
        const wanted = search.replace(/\r\n/g, '\n');
        const at = result.indexOf(wanted);
        if (at >= 0) {
            if (result.indexOf(wanted, at + 1) >= 0) return null;
            result = result.slice(0, at) + replace + result.slice(at + wanted.length);
            continue;
        }
        const lines = result.split('\n');
        const target = wanted.split('\n').map((line) => line.trim()).filter(Boolean);
        const hits: [number, number][] = [];
        for (let i = 0; i < lines.length; i++) {
            let line = i;
            let matched = 0;
            while (line < lines.length && matched < target.length) {
                const current = lines[line].trim();
                if (current === target[matched]) matched++;
                else if (current || matched === 0) break;
                line++;
            }
            if (matched === target.length) hits.push([i, line]);
        }
        if (hits.length !== 1) return null;
        lines.splice(hits[0][0], hits[0][1] - hits[0][0], replace);
        result = lines.join('\n');
    }
    return result;
};
