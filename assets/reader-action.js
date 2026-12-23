// A reader gets one useful next action, not a list of interchangeable destinations.
// Browser and static publishing share the same labels, URL rules and source markup.
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();else root.KizashiReaderAction=factory();
})(globalThis,function(){
  'use strict';
  const site='https://reiki-ai-apps.github.io/AI-/';
  const groups=[
    ['audio','音声・文字起こし','音声・文字起こし'],['creative','音楽・クリエイティブ','音楽制作'],
    ['visual','画像・動画生成','画像・動画生成'],['development','アプリ開発・自動化','開発・自動化'],
    ['chips','半導体・インフラ','半導体・インフラ'],['security','セキュリティ','セキュリティ'],
    ['law','規制・法務','AI規制・著作権'],['health','医療・ヘルスケア','医療AI'],
    ['grants','補助金・助成金','補助金・助成金'],['commerce','EC・業務活用','業務でのAI活用'],
    ['marketing','営業・マーケティング','営業・マーケティング'],['research','研究・技術','AI研究'],
    ['policy','政策・行政','AI政策'],['tools','AIツール・モデル','AIツール'],
    ['business','企業・株式','AI企業']
  ];
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ext=x=>{try{const u=new URL(x);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}};
  const action=(path,label)=>({href:site+path,label});
  function choose(item,{available,canonicalId,hasArticle}={}){
    const id=item.article_id||item.id||'', title=String(item.title||'').normalize('NFKC');
    if(canonicalId&&canonicalId!==id&&/^article_[\w-]+$/.test(canonicalId))return action('articles/'+canonicalId+'/','この記事の改訂版を読む');
    if(/GPT[‐‑–-]?6\.3/i.test(title)&&/動画|録画|録音|音声/.test(title))
      return action('guides/recording-questions/','自分の録画で試せる質問例を見る');
    if(/B300/i.test(title)&&/価格|提示額|[万億]ドル/.test(title))
      return action('guides/price-change/#b300','B300の価格差を計算してみる');
    if(/値上げ|値下げ|料金引き上げ|料金引き下げ/.test(title))
      return action('guides/price-change/','変更前と後の料金を比べる');
    if(/Claude\s*Code/i.test(title)&&/バージョン|アップデート|更新|\d+\.\d+\.\d+/.test(title))
      return action('guides/claude-code-version/','自分のClaude Codeのバージョンを確かめる');
    const picks=[
      [/Canva.*Cora|Cora.*Canva/i,'article_2136159d108f4edc0306','ChatGPTからCanvaで編集できるデザインを作る仕組みを読む'],
      [/Anthropic.*(?:安全なAI開発|最多の要望)/i,'article_f784c64b14f6f21beb7d','別の調査でClaude利用者が語ったことを読む'],
      [/Nano\s*Banana\s*3/i,'article_bae7cc24d9d8343efdef_rev_8a277ac0a14b','Nano Banana 3を使ったWebサイト制作例を読む'],
      [/Claude\s*Duet/i,'article_70ed4c9a4bf49b4e133f_rev_85ef9b4a249e','Claude Duetをメールや予定表で試した例を読む'],
      [/Meta.*\bMuse\b|\bMuse\b.*Meta/i,'article_13f2f80ae39f566f90c4_rev_c0151c5a76ff','Museの無料・有料プランを扱った解説を読む'],
      [/Claude.*(?:オンライン会議|議事録)|(?:オンライン会議|議事録).*Claude/i,'article_c761d8a64f86da9f9144_rev_aab47382c9c8','Claudeを会議に参加させた実例を読む']
    ];
    for(const [pattern,target,label] of picks)if(pattern.test(title)&&target.split('_rev_')[0]!==id.split('_rev_')[0]&&(!hasArticle||hasArticle(target)))return action('articles/'+target+'/',label);
    // A timeline is useful for an unfolding policy or supply story; don't offer
    // an entire "AI tools" category merely because the article has an AI tag.
    const categories=item.categories||item.related_categories||[];
    const ongoing=/規制|法案|改正|著作権|判決|輸出|供給|買収|提訴|訴訟/.test(title);
    const g=ongoing&&groups.find(([slug,category])=>['law','policy','chips','security','business'].includes(slug)&&categories.includes(category)&&(!available||available.has(slug)));
    if(g)return action('archive/reading/#'+g[0],g[2]+'の記事を日付順に見る');
    if(/^article_[\w-]+$/.test(id))return action('articles/'+id+'/memo/','この記事を出典付きのメモにする');
    return action('archive/reading/#latest','次に読むニュースを新しい順に選ぶ');
  }
  function nextLink(next){
    if(!next||!String(next.href).startsWith(site)||!next.label)throw Error('Missing KIZASHI reader action');
    return '<a class="reader-next" href="'+esc(next.href)+'">'+esc(next.label)+' <span aria-hidden="true">→</span></a>';
  }
  function footer({links=[],next,date='',editionDate='',editionIso='',qualification=''}){
    const seen=new Set(),source=[];
    for(const l of links){const url=ext(l.href);if(!url||seen.has(url))continue;
      seen.add(url);source.push('<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.label||new URL(url).hostname)+' <span aria-hidden="true">↗</span></a>');}
    return '<footer class="reader-sources" data-layout="one-next"><div class="reader-credit"><span>提供元</span> '+(source.join(' ')||'未登録')+'</div>'+
      (date||editionDate?'<small class="reader-date">'+[esc(date),editionDate&&'編集部掲載：<time datetime="'+esc(editionIso)+'">'+esc(editionDate)+'</time>'].filter(Boolean).join(' ／ ')+'</small>':'')+
      (qualification?'<small class="reader-qualification">'+esc(qualification)+'</small>':'')+
      nextLink(next)+'</footer>';
  }
  function videoInsight(note){
    if(!note||!/^[-\w]{11}$/.test(note.id)||!note.label||!note.heading||
       !Array.isArray(note.paragraphs)||!note.paragraphs.length)return null;
    const mode={transcript:'字幕で確認',demo:'映像で確認',description:'配信元の説明欄から'}[note.basis];
    if(typeof mode!=='string')return null;
    const t=note.basis!=='description'&&Number.isInteger(note.start)&&note.start>0?note.start:0;
    const time=t?Math.floor(t/60)+':'+String(t%60).padStart(2,'0')+'から':'';
    const href='https://www.youtube.com/watch?v='+note.id+(t?'&t='+t+'s':'');
    const html='<section class="video-insight"><h2>'+esc(note.heading)+'</h2>'+
      '<small>'+esc(note.label)+' · '+esc(note.date)+' · '+mode+'</small>'+
      note.paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')+'</section>';
    return {html,link:{href,label:note.label+'を'+time+'見る'}};
  }
  return {site,groups,choose,footer,nextLink,videoInsight};
});
