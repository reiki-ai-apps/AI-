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
export function storyMap(item){
  const subject=clean(item.story_subject)||clean(item.title);
  const entity=clean(item.primary_entity)||clean(item.source_name);
  if(!subject)return null;
  const focus=subject+' '+clean(item.title);
  const [,a,noun]=subjects.find(([r])=>r.test(focus))||[/./,'model','対象'];
  const [,b,aspect]=angles.find(([r,k])=>a!==k&&r.test(focus))||[/./,a==='document'?'search':'document','話題'];
  const field=entity&&entity!==subject?entity:noun;
  const alt='記事の関係図：'+field+'と'+subject+'（'+aspect+'）';
  const draw=(k,x,color)=>'<g transform="translate('+x+' 50)"><circle cx="50" cy="50" r="64" fill="white"/><path d="'+glyph[k]+'" stroke="'+color+'" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" fill="none"/></g>';
  // An undirected link never infers a release, endorsement, causal impact or numeric trend.
  const bg={law:'#fae1c1',shield:'#d2e8fe',price:'#f8ebac',app:'#d8f3d4',switch:'#e5def9',link:'#c1eee9'}[b]||'#eaf3f5';
  const versions=[...new Set(focus.match(/\b\d+\.\d+(?:\.\d+)?\b/g)||[])];
  const art=versions.length===2 && /更新|バージョン|公開|予告/.test(focus)
    ? '<path d="M92 143H468" stroke="#16675c" stroke-width="6"/>'+versions.map((v,i)=>{
        const x=144+272*i;
        return '<circle cx="'+x+'" cy="143" r="15" fill="#16675c"/>'+text(x,107,v,54)+text(x,207,i?aspect:shorten(field,9),28);
      }).join('')
    : '<path d="M161 100H399" stroke="#6997a0" stroke-width="5" stroke-dasharray="9 10"/><circle cx="280" cy="100" r="11" fill="#08776d"/>'+
      draw(a,89,'#136386')+draw(b,371,'#ae4c2a')+text(139,211,shorten(field,9),26)+text(421,211,aspect,28);
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="560" height="360" viewBox="0 0 560 360" font-family="system-ui,sans-serif"><title>'+xml(alt)+'</title>'+
    '<rect width="560" height="360" fill="'+bg+'"/>'+art+
    '<path d="M32 237H528" stroke="#a6c4ca" stroke-width="2"/>'+text(280,304,shorten(subject,16),30)+'</svg>';
  return {svg,alt,source:item.source_url};
}
