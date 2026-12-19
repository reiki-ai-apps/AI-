// Last resort: a factual relationship from the story, not a fabricated product screen.
// All paths are local artwork. Never use markup, URLs or commands supplied by a feed.
const clean = s => String(s||'').replace(/[\u0000-\u001f<>]/g,'').trim();
const shorten=(s,n)=>Array.from(clean(s)).length>n ? Array.from(clean(s)).slice(0,n-1).join('')+'…' : clean(s);
const xml=s=>clean(s).replaceAll('&','&amp;');
const text=(x,y,s,size=28)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+size+'" fill="#122c39" font-weight="700">'+xml(s)+'</text>';

// Pick a pair of objects by the action described, independent of company or logo.
const glyph={
  sound:'M10 50h9m7-22v44m13-59v74m13-54v34m13-44v54m13-39v24m9-12h5',
  image:'M10 18h80v64H10ZM12 69l23-24 20 23 11-12 22 22M71 35a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  video:'M8 25h54v50H8ZM63 44l29-17v46L63 56ZM28 40l14 10-14 10Z',
  app:'M8 15h84v70H8ZM8 34h84M19 24h3m8 0h3M20 47h19v24H20Zm33 3h25M53 64h17',
  code:'M32 24L7 50l25 26m36-52 25 26-25 26M59 14L41 86',
  document:'M20 7h42l18 18v68H20ZM60 8v20h19M34 42h32M34 56h32M34 70h18',
  chat:'M10 15h80v54H48L25 87V69H10ZM26 33h48M26 49h30',
  switch:'M26 15h48a14 14 0 0 1 0 28H26a14 14 0 0 1 0-28M68 29h5M26 57h48a14 14 0 0 1 0 28H26a14 14 0 0 1 0-28M27 71h5',
  plane:'M47 14q3-11 6 0l4 24 35 22v6L56 55l-1 20 11 10v4l-16-4-16 4v-4l11-10-1-20L8 66v-6l35-22Z',
  chip:'M20 20h60v60H20ZM35 35h30v30H35ZM33 8v12M50 8v12M67 8v12M33 80v12M50 80v12M67 80v12M8 33h12M8 50h12M8 67h12M80 33h12M80 50h12M80 67h12',
  law:'M50 12v73M15 28h70M32 86h36M21 29L6 60h30ZM79 29L64 60h30ZM6 61q15 18 30 0M64 61q15 18 30 0',
  shield:'M50 9L86 23v26q0 24-36 43Q14 73 14 49V23ZM34 50l11 11 22-24',
  price:'M10 12h39l43 43-37 37-45-45ZM37 29a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  model:'M17 30l33-19 33 19v40L50 89 17 70ZM17 30l33 20 33-20M50 50v39M33 21l33 19v17',
  search:'M70 40a30 30 0 1 1-60 0 30 30 0 1 1 60 0M62 62l28 28',
  link:'M38 31L26 43a22 22 0 0 0 31 31l12-12M31 38l12-12a22 22 0 0 1 31 31L62 69M38 62l24-24',
  update:'M15 40a36 36 0 0 1 65-11l4 8M84 13v24H60m25 23a36 36 0 0 1-65 11l-4-8M16 87V63h24'
};
const subjects=[
  [/飛行|航空|空港/,'plane','航空'],[/WhatsApp|チャット|メッセージ/i,'chat','対話'],
  [/音声|会話|録音|発話/,'sound','音声'],[/画像|写真|イラスト/,'image','画像'],
  [/映像|動画/,'video','動画'],[/コード|開発者|プログラミング|コーディング/,'code','コード'],
  [/半導体|チップ|GPU|計算資源/i,'chip','計算基盤'],[/検索|リサーチ/,'search','検索'],
  [/文書|資料|レポート/,'document','資料'],[/アプリ|スマホ|ツール/,'app','アプリ'],
  [/料金|価格|投資|調達/,'price','費用']
];
const angles=[
  [/規制|法案|起訴|訴訟|政府|制限|裁判|独禁/,'law','ルール'],
  [/セキュリティ|安全|保護|脆弱|リスク/,'shield','安全性'],
  [/オフ|設定変更|切り替え/,'switch','設定'],
  [/価格|料金|値下|値上|無料|資金調達/,'price','費用'],
  [/アプリ開発|アプリを作/,'app','アプリ開発'],[/連携|統合|提携|接続/,'link','連携'],
  [/発表|報告|公開|調査/,'document','公表情報'],[/更新|改善|追加|アップデート/,'update','変更点']
];
// A layout is reserved once per edition, even when the file name, label or colour differs.
export function structure(svg) {
  return svg.replace(/<(title|text|desc)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
    .replace(/\s+(?:fill|stroke|color|data-layout|id)="[^"]*"/gi,'').replace(/\s+/g,'');
}

export function storyMap(item, used=new Set(), previous=new Set()){
  const subject=clean(item.story_subject)||clean(item.title);
  if(!subject)return null;
  const focus=subject+' '+clean(item.title);
  const [,a,noun]=subjects.find(([r])=>r.test(focus))||[/./,'model','AI'];
  const [,b,aspect]=angles.find(([r,k])=>a!==k&&r.test(focus))||[/./,a==='document'?'search':'document','概要'];
  const entity=clean(item.primary_entity)||noun;
  const icon=(k,x,y,size,color='#163752')=>`<path transform="translate(${x} ${y}) scale(${size/100})" d="${glyph[k]}" stroke="${color}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" fill="none"/>`;
  const variants=[];
  // Depict the object or action, not a fabricated UI or an unverified metric.
  if(a==='code')variants.push(['coding','#102339','ソースコード',
    '<path d="M80 62h180M80 222h144M136 116h115M136 168h70" stroke="#66dbc6" stroke-width="20" stroke-linecap="round"/>'+icon('code',290,39,190,'#ffc773')]);
  if(/警告|懸念|リスク/.test(focus))variants.push(['warning','#fff2cc','リスクへの警告',
    '<path d="M280 18L422 247H138Z" fill="#c04124"/><path d="M280 98v60m0 43v1" stroke="white" stroke-width="27" stroke-linecap="round"/>']);
  if(/車載|自動車|運転|テスラ/.test(focus)&&/Grok|会話|音声/.test(focus))variants.push(['car','#bce9ed','車内と音声波形',
    '<path d="M0 140Q280 84 560 140V255H0Z" fill="#376178"/><circle cx="151" cy="152" r="91" fill="none" stroke="#152639" stroke-width="24"/><path d="M63 134L151 165 240 134M151 165V238" stroke="#152639" stroke-width="30"/>'+icon('sound',310,15,200,'#112334')]);
  if(/スマホ|スマートフォン|Android|iPhone/i.test(focus))variants.push(['mobile','#deecfa','スマホと'+aspect,
    '<rect x="200" y="15" width="160" height="245" rx="27" stroke="#21394b" stroke-width="14" fill="white"/><path d="M249 233h62" stroke="#21394b" stroke-width="9"/>'+icon(b,220,65,120)]);
  if(/請求|決済|支払|日本円/.test(focus+' '+clean(item.detail)))variants.push(['billing','#ede6fa','請求明細と費用',
    '<path d="M88 22H310V250L271 226 232 250 193 226 154 250 116 226 88 250Z" fill="white"/><path d="M116 74H272M116 118H246M116 162H210" stroke="#534780" stroke-width="16"/>'+icon('price',277,61,197,'#8d3728')]);
  // Different reading directions and silhouettes for stories from the same beat.
  const label=noun+'・'+aspect;
  variants.push(
    ['focus','#d6f0ea',label,'<circle cx="291" cy="132" r="124" fill="white"/>'+icon(a,186,26,210)+icon(b,375,145,113,'#a13721')],
    ['split','#fae3ce',label,'<path d="M0 0H320L229 265H0Z" fill="#173c56"/>'+icon(a,33,24,204,'white')+icon(b,331,50,157)],
    ['lens','#edecff',label,icon(a,82,16,235)+'<circle cx="363" cy="108" r="86" stroke="#903958" stroke-width="17" fill="white"/><path d="M421 172L497 246" stroke="#903958" stroke-width="27"/>'+icon(b,303,48,120)],
    ['stack','#ffeaca',label,'<path d="M45 97L233 16 421 97 233 178Z" fill="white"/><path d="M45 146L233 227 421 146" stroke="#835631" stroke-width="21" fill="none"/>'+icon(a,169,30,126)+icon(b,388,122,137)],
    ['frame','#184343',label,'<path d="M48 113V38H149M406 213H510V132" stroke="#7cc3b7" stroke-width="21" fill="none"/>'+icon(b,85,100,135,'#ffcc81')+icon(a,217,7,236,'white')]
  );
  // If older editions exhausted a subject pair, encode a second real fact:
  // where the source publication falls on the JST day. Never invent a trend.
  const stamp=Date.parse(item.source_published_at||item.published_at);
  if(Number.isFinite(stamp)){
    const date=new Date(stamp+9*3600000);
    const minute=date.getUTCHours()*60+date.getUTCMinutes();
    const clock=date.toISOString().slice(11,16);
    const when='元記事 '+clock;
    for(const [layout,bg,,art] of [...variants]){
      if(used.has(layout))continue;
      const x=42+476*minute/1440;
      variants.push([layout,bg,when,'<g transform="translate(55 0) scale(.8)">'+art+'</g>'+
        '<path d="M42 242H518" stroke="#888" stroke-width="9"/><circle cx="'+x+'" cy="242" r="16" fill="#f14d25" stroke="white" stroke-width="4"/>']);
    }
  }
  for(const [layout,bg,caption,art] of variants){
    if(used.has(layout))continue;
    const alt=caption+'：'+subject;
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="560" height="360" viewBox="0 0 560 360" font-family="system-ui,sans-serif" data-layout="'+layout+'"><title>'+xml(alt)+'</title>'+
      '<rect width="560" height="360" fill="'+bg+'"/>'+art+
      '<rect y="268" width="560" height="92" fill="white"/>'+text(280,328,shorten(entity,7)+' · '+shorten(caption,10),27)+'</svg>';
    if(previous.has(structure(svg)))continue;
    used.add(layout);
    return {svg,alt,source:item.source_url};
  }
  return null;
}
