// Both the live edition and retained article URLs use the same reading order.
export const readerCss='<link rel="stylesheet" href="../../assets/article-reader.css">';
export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const textKey=s=>String(s||'').replace(/[\s。、．，.!！?？]/gu,'');
export function articleParagraphs(item){
  const out=[],seen=new Set([textKey(item.title)]);
  function add(value){
    for(const str of String(value||'').split(/\n\s*\n/u)){
      const p=str.replace(/\s+/gu,' ').trim(),key=textKey(p);
      if(key&&!seen.has(key)){out.push(p);seen.add(key);}
    }
  }
  add(item.detail);
  if(!out.length)add(item.change_summary||item.simple_explanation);
  if(!out.length)add(item.easy_summary||item.summary||item.raw_excerpt);
  // Keep a short verified report honest: split at a real sentence, never pad it.
  if(out.length===1&&out[0].length>=80){
    const match=/^(.{20,}?[。！？])(.{18,})$/u.exec(out[0]);
    if(match)out.splice(0,1,match[1],match[2].trim());
  }
  return out;
}
export function readingPage({title,body,figure='',notes='',metadata='',sources='',more=''}){
  if(!title||!/<p>[^<]/u.test(body))throw Error('Refusing to build an article without visible copy: '+title);
  return `<article class="hero" data-reader="prose-first"><h1>${title}</h1>
<div class="article-body" itemprop="articleBody">${body}</div>
${figure}
${notes}
<footer class="reader-sources"><h2>出典・掲載情報</h2>${sources}${metadata}</footer></article>
${more}`;
}
export function extraNote(label,text,body){
  const key=textKey(text);
  if(!key||textKey(body).includes(key))return '';
  return `<aside class="reader-note"><h2>${escapeHtml(label)}</h2><p>${escapeHtml(text)}</p></aside>`;
}
export function sourceList(sources){
  const seen=new Set(),links=[];
  for(const [url,label] of sources){
    if(!url||seen.has(url))continue;
    seen.add(url);links.push(`<li><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} ↗</a></li>`);
  }
  return links.length?`<ul>${links.join('')}</ul>`:'';
}

// Only the two known, project-generated legacy layouts are accepted. Keep their
// published body verbatim: the current feed/manifest is not a historical text store.
export function upgradeArchivedReader(html){
  if(html.includes('data-reader="prose-first"'))return html;
  const main=html.match(/<main>([\s\S]*?)<\/main>/u)?.[1]||'';
  const hero=main.match(/<article class="hero">([\s\S]*?)<\/article>/u)?.[1]||'';
  const title=hero.match(/<h1>([\s\S]*?)<\/h1>/u)?.[1];
  const blocks=[...main.matchAll(/<section\b[^>]*><h2>([^<]*)<\/h2>([\s\S]*?)<\/section>/gu)];
  const prose=blocks.find(([,h])=>/^(動画の)?やさしい解説$/u.test(h))?.[2];
  if(!title||!prose)throw Error('Unknown archived article structure: '+(title||'(no title)'));
  const before=main.slice(0,main.indexOf('<article class="hero">'));
  const figure=hero.match(/<figure\b[\s\S]*?<\/figure>/u)?.[0]||'';
  const meta=(hero.match(/<div class="meta">([\s\S]*?)<\/div>/u)?.[1]||'').replace(/<span class="rank">[^<]*<\/span>/u,'');
  const dates=[...hero.matchAll(/<p class="byline">([\s\S]*?)<\/p>/gu)].filter(x=>x[1].includes('<time')).map(x=>x[0]).join('');
  const links=new Map();
  const addAnchors=(blob)=>{for(const m of blob.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gu)){
    if(!links.has(m[1]))links.set(m[1],m[0].replace(/ class="[^"]*"/u,''));
  }};
  const evidence=blocks.find(([,h])=>h==='解説の確認元')?.[2]||'';
  addAnchors(evidence);addAnchors(hero.match(/<a class="source-proof"[^>]*>[^<]*<\/a>/u)?.[0]||'');
  addAnchors(hero.match(/<a class="button secondary"[^>]*>[^<]*<\/a>/u)?.[0]||'');
  const sources=(links.size?'<ul>'+[...links.values()].map(x=>'<li>'+x+'</li>').join('')+'</ul>':'')+(evidence.match(/<p>.+?<\/p>/u)?.[0]||'');
  const notes=[],nav=[];
  for(const [block,heading,inside] of blocks){
    if(/^(動画の)?やさしい解説$|^解説の確認元$/u.test(heading))continue;
    if(/^(この話題|関連する)/u.test(heading)){nav.push(block);continue;}
    // Short restatements were a byproduct of the old template. Retain truly distinct facts.
    const value=inside.replace(/<[^>]+>/gu,'');
    if(textKey(prose.replace(/<[^>]+>/gu,'')).includes(textKey(value)))continue;
    const label=heading==='仕事への影響'?'仕事への影響｜KIZASHIの見方':heading;
    notes.push('<aside class="reader-note"><h2>'+label+'</h2>'+inside+'</aside>');
  }
  const more=nav.join('\n')+'\n'+[...main.matchAll(/<p class="note"><a [\s\S]*?<\/p>/gu)].map(m=>m[0]).join('');
  const result=readingPage({title,body:prose,figure,notes:notes.join('\n'),sources,metadata:'<p class="byline">KIZASHI編集部 · '+meta+'</p>'+dates,more});
  return html.replace(/<style>[\s\S]*?<\/style>/gu,'').replace('</head>',readerCss+'</head>').replace(/<main>[\s\S]*?<\/main>/u,()=>'<main>'+before+result+'</main>');
}
