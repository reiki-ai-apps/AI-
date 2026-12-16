import {escapeHtml as esc} from './article-reader.mjs';

// Finalize all revision links before deriving the memo, including on the first
// build after a revision. An existing notice may point to an older revision.
export function articleWithMemo(html,url,revisionUrl){
  if(revisionUrl){
    const target=esc(revisionUrl);
    const notice='<p class="revision-notice"><a href="'+target+'">改訂版の記事を読む</a>（このページは旧版です）</p>';
    html=html.replace(/<link rel="canonical" href="[^"]+">/,()=>'<link rel="canonical" href="'+target+'">')
      .replace(/<meta property="og:url" content="[^"]+">/,()=>'<meta property="og:url" content="'+target+'">')
      .replace(/<p class="revision-notice">[\s\S]*?<\/p>/gu,'')
      .replace('<article class="hero" data-reader="prose-first">',tag=>notice+tag);
  }
  return {html,memo:clippingPage(html,url)};
}

const decode=s=>s.replace(/<[^>]+>/gu,'').replace(/&(amp|lt|gt|quot|#39);/gu,(_,key)=>({amp:'&',lt:'<',gt:'>',quot:'"', '#39':"'"}[key])).trim();
// Render a small, noindex utility, not another news story. The original text
// and attribution are available with JS off, including for archived editions.
export function clippingPage(html,url){
  const title=decode(html.match(/<h1>([\s\S]*?)<\/h1>/u)?.[1]||'');
  const lead=decode(html.match(/class="article-body"[^>]*><p>([\s\S]*?)<\/p>/u)?.[1]||'');
  const credit=html.match(/<div class="reader-credit">([\s\S]*?)<\/div>/u)?.[1]||'';
  const sources=[...credit.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gu)].map(m=>decode(m[2]).replace(/\s*↗$/u,'')+' '+decode(m[1]));
  if(!lead||!title||!sources.length)throw Error('No source-backed clipping for '+url);
  const date=decode(html.match(/<small class="reader-date">([\s\S]*?)<\/small>/u)?.[1]||'');
  const canonical=decode(html.match(/<link rel="canonical" href="([^"]+)"/u)?.[1]||url);
  const revised=canonical!==url&&canonical.startsWith('https://reiki-ai-apps.github.io/AI-/articles/');
  const memo=[title,date,'',lead,'',(revised?'旧版：':'記事：')+url,...(revised?['改訂版：'+canonical]:[]),...sources.map(s=>'提供元：'+s)].join('\n');
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>出典付きメモ：${esc(title)} | KIZASHI</title><link rel="stylesheet" href="../../../assets/article-reader.css"><link rel="stylesheet" href="../../../guides/guide.css"><script defer src="../../../guides/guide.js"></script></head><body><main><a class="brand" href="../">← 記事に戻る</a><article class="hero guide"><h1>出典付きのメモ</h1><p>手帳やチャットに残したいときに。見出し・書き出し・出典をまとめました。</p><div class="takeaway"><label for="example">必要な部分だけ編集してコピー</label><textarea id="example" rows="10">${esc(memo)}</textarea><button type="button" data-copy="example" hidden>メモをコピー</button><span role="status" aria-live="polite"></span></div><small>編集内容をサイトに送信・保存することはありません。</small></article></main></body></html>\n`;
}
