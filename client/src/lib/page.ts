import type { ElementUpdate } from '@/types'

const ID = 'data-p2s-id'

// Runs inside every preview. The preview has an origin of its own, so storage needs a stand-in,
// and links that would leave the page have to be handled here.
const shim = `(function(){
function memory(){var d={};return{getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}
['localStorage','sessionStorage'].forEach(function(n){try{window[n].length}catch(e){Object.defineProperty(window,n,{value:memory(),configurable:true})}});
document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('a[href]');if(!a||e.defaultPrevented)return;
  var h=a.getAttribute('href');
  if(h.charAt(0)==='#'){e.preventDefault();var t=h.length>1&&document.getElementById(decodeURIComponent(h.slice(1)));if(t)t.scrollIntoView({behavior:'smooth'});else window.scrollTo({top:0,behavior:'smooth'})}
  else if(!/^(mailto|tel):/i.test(h)){e.preventDefault();if(/^https?:/i.test(h))window.open(h,'_blank','noopener')}
});
})()`

const editor = `(function(){
var on=false,current=null,box=document.createElement('div'),hover=document.createElement('div');
box.setAttribute('data-p2s-ui','');hover.setAttribute('data-p2s-ui','');
var css='position:fixed;pointer-events:none;z-index:2147483647;display:none;border-radius:3px;';
box.style.cssText=css+'outline:3px solid #ff2e74;outline-offset:2px';
hover.style.cssText=css+'outline:2px dashed #ff2e74;outline-offset:2px';
document.documentElement.append(hover,box);
function put(b,el){if(!el||!el.isConnected||!on){b.style.display='none';return}var r=el.getBoundingClientRect();b.style.display='block';b.style.left=r.left+'px';b.style.top=r.top+'px';b.style.width=r.width+'px';b.style.height=r.height+'px'}
function owned(t){return t&&t.closest?t.closest('[${ID}]'):null}
function follow(){put(box,current);requestAnimationFrame(follow)}follow();
function send(type,payload){parent.postMessage({source:'p2s',type:type,payload:payload},'*')}
function pick(el){current=el;hover.style.display='none';if(!el)return send('clear');
  var c=getComputedStyle(el),leaf=!el.children.length&&!/^(IMG|INPUT|SELECT|VIDEO|IFRAME|HR|BR)$/.test(el.tagName);
  send('select',{id:el.getAttribute('${ID}'),tag:el.tagName.toLowerCase(),text:leaf?el.textContent:null,className:el.getAttribute('class')||'',src:el.tagName==='IMG'?el.getAttribute('src'):null,href:el.tagName==='A'?el.getAttribute('href'):null,
  styles:{color:c.color,backgroundColor:c.backgroundColor,fontSize:c.fontSize,fontWeight:c.fontWeight,textAlign:c.textAlign,padding:c.padding,margin:c.margin,borderRadius:c.borderRadius}})}
document.addEventListener('mousemove',function(e){if(on)put(hover,owned(e.target)===current?null:owned(e.target))},true);
document.addEventListener('mouseleave',function(){hover.style.display='none'});
['click','submit','mousedown','pointerdown'].forEach(function(n){window.addEventListener(n,function(e){if(!on)return;e.preventDefault();e.stopImmediatePropagation();if(n==='click'){var el=owned(e.target);pick(el&&!/^(BODY|HTML)$/.test(el.tagName)?el:null)}},true)});
window.addEventListener('message',function(e){if(e.source!==parent||!e.data||e.data.source!=='p2s')return;var m=e.data;
  if(m.type==='mode'){on=m.payload;if(!on){current=null;hover.style.display='none'}}
  if(m.type==='clear')current=null;
  if(m.type==='parent'&&current)pick(owned(current.parentElement)&&!/^(BODY|HTML)$/.test(current.parentElement.tagName)?owned(current.parentElement):current);
  if(m.type==='update'){var el=document.querySelector('[${ID}="'+m.payload.id+'"]');if(!el)return;var u=m.payload.update;
    if(u.remove){el.remove();current=null;return}
    if(u.text!==undefined)el.textContent=u.text;if(u.className!==undefined)el.setAttribute('class',u.className);
    if(u.src!==undefined)el.setAttribute('src',u.src);if(u.href!==undefined)el.setAttribute('href',u.href);
    if(u.styles)Object.keys(u.styles).forEach(function(k){el.style[k]=u.styles[k]})}
});
send('ready');
})()`

const serialize = (doc: Document) => `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`

// Edits are made to the page's source and mirrored in the preview. Saving the preview's own DOM
// would bake in everything its scripts added while running.
export class PageSource {
    private doc: Document

    constructor(html: string) {
        this.doc = new DOMParser().parseFromString(html, 'text/html')
        this.doc.body.querySelectorAll('*').forEach((element, index) => {
            if (!/^(SCRIPT|STYLE|TEMPLATE)$/.test(element.tagName) && !element.closest('svg svg, svg > *')) {
                element.setAttribute(ID, String(index))
            }
        })
    }

    private find(id: string) {
        return this.doc.querySelector<HTMLElement>(`[${ID}="${CSS.escape(id)}"]`)
    }

    update(id: string, update: ElementUpdate) {
        const element = this.find(id)
        if (!element) return false
        if (update.remove) {
            element.remove()
            return true
        }
        if (update.text !== undefined) element.textContent = update.text
        if (update.className !== undefined) element.setAttribute('class', update.className)
        if (update.src !== undefined) element.setAttribute('src', update.src)
        if (update.href !== undefined) element.setAttribute('href', update.href)
        if (update.styles) Object.assign(element.style, update.styles)
        return true
    }

    private clean(node: Element) {
        node.removeAttribute(ID)
        node.querySelectorAll(`[${ID}]`).forEach((element) => element.removeAttribute(ID))
    }

    snippet(id: string) {
        const copy = this.find(id)?.cloneNode(true) as Element | undefined
        if (!copy) return ''
        this.clean(copy)
        return copy.outerHTML
    }

    code() {
        const copy = this.doc.cloneNode(true) as Document
        this.clean(copy.documentElement)
        return serialize(copy)
    }

    preview() {
        const copy = this.doc.cloneNode(true) as Document
        const first = copy.createElement('script')
        first.textContent = shim
        copy.head.prepend(first)
        const last = copy.createElement('script')
        last.textContent = editor
        copy.body.append(last)
        return serialize(copy)
    }
}

// For showing a page without editing it
export const viewable = (html: string) => {
    const tag = `<script>${shim}</script>`
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (head) => head + tag) : tag + html
}

export const SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox'
