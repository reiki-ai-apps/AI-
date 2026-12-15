import readerAction from "../assets/reader-action.js";
// Both the live edition and retained article URLs use the same reading order.
export const readerCss='<link rel="stylesheet" href="../../assets/article-reader.css"><link rel="stylesheet" href="../../assets/reader-end.css">';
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
export function readingPage({title,body,figure='',footer}){
  if(!title||!/<p>[^<]/u.test(body))throw Error('Refusing to build an article without visible copy: '+title);
  if(!footer?.includes('data-layout="one-next"'))throw Error('Missing reader footer: '+title);
  return `<article class="hero" data-reader="prose-first"><h1>${title}</h1>
<div class="article-body" itemprop="articleBody">${body}</div>
${figure}
${footer}</article>`;
}
const unescape=s=>String(s??'').replace(/&(amp|lt|gt|quot|#39);/g,(_,e)=>({amp:'&',lt:'<',gt:'>',quot:'"', '#39':"'"}[e]));
const plain=s=>unescape(String(s||'').replace(/<[^>]+>/gu,'')).trim();
const anchors=blob=>Array.from(blob.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gu),m=>({href:unescape(m[1]),label:plain(m[2]).replace(/\s*↗$/u,'')}));
export function upgradeArchivedReader(html,{next,entry}={}){
  if(html.includes('data-layout="one-next"')){
    return next?html.replace(/<a class="reader-next" [^>]*>[\s\S]*?<\/a>/u,()=>readerAction.nextLink(next)):html;
  }
  if(!next)throw Error('Cannot upgrade a retained article without a next action');
  // Retained revisions need their original prose and image attribution, not an archive summary.
  const main=html.match(/<main>([\s\S]*?)<\/main>/u)?.[1]||'';
  const oldFooter=main.match(/<footer class="reader-sources">([\s\S]*?)<\/footer>/u)?.[1];
  const title=main.match(/<h1>([\s\S]*?)<\/h1>/u)?.[1],body=main.match(/<div class="article-body"[^>]*>([\s\S]*?)<\/div>/u)?.[1]||
    main.match(/<section><h2>(?:動画の)?やさしい解説<\/h2>([\s\S]*?)<\/section>/u)?.[1];
  const start=main.search(/<article class="hero"/u),figure=main.match(/<figure\b[\s\S]*?<\/figure>/u)?.[0]||'';
  if(start<0||!title||!body)throw Error('Unknown retained article layout: '+title);
  const meta=plain(oldFooter?.match(/<p class="byline">([\s\S]*?)<\/p>/u)?.[1]||main.match(/<div class="meta"><span[^>]*>[^<]*<\/span>([\s\S]*?)<\/div>/u)?.[1]);
  const date=meta.match(/\d{4}年\d{1,2}月\d{1,2}日(?:\s+\d{1,2}:\d{2})?/u)?.[0]||'';
  const sourceName=meta.replace(/^KIZASHI編集部\s*[·｜]\s*/u,'').split('｜').pop().split(/\s+·\s+/u).pop().split(date||'掲載日確認中')[0].replace(/[\s・·]+$/u,'');
  const editionDate=plain((oldFooter||main).match(/<time[^>]*>([^<]+)<\/time>/u)?.[1]);
  const legacyLinks=oldFooter?anchors(oldFooter):anchors((main.match(/<a class="source-proof"[^>]*>[\s\S]*?<\/a>/u)?.[0]||'')+(main.match(/<section><h2>解説の確認元<\/h2>[\s\S]*?<\/section>/u)?.[0]||'')+(main.match(/<a class="button secondary"[^>]*>[^<]*<\/a>/u)?.[0]||''));
  const original=legacyLinks.find(l=>l.href===entry?.source_url)||legacyLinks.at(-1);
  if(!original)throw Error('Missing original source: '+plain(title));
  const links=[{href:original.href,label:sourceName||original.label},...legacyLinks.filter(l=>l.href!==original.href)];
  const qualification=/(?:全編|文字起こし)(?:や文字起こし)?を確認した要約では/u.test(plain(oldFooter||main))?'動画は公式の説明・目次に基づく要約です。':'';
  const editionIso=(oldFooter||main).match(/<time datetime="([^"]+)"/u)?.[1]||'';
  const footer=readerAction.footer({links,date,editionDate,editionIso,next,qualification});
  const result=readingPage({title,body,figure,footer});
  let upgraded=html.replace(/<main>[\s\S]*?<\/main>/u,()=>'<main>'+main.slice(0,start)+result+'</main>');
  if(!upgraded.includes('assets/article-reader.css'))upgraded=upgraded.replace(/<style>[\s\S]*?<\/style>/gu,'').replace('</head>',readerCss+'</head>');
  else if(!upgraded.includes('assets/reader-end.css'))upgraded=upgraded.replace('</head>','<link rel="stylesheet" href="../../assets/reader-end.css"></head>');
  return upgraded;
}
