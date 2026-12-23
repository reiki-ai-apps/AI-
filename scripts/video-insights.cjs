'use strict';

// Only the verified feed, never generated copy, supplies IDs, dates and attribution.
const day=86400000;
const clean=s=>typeof s==='string'?s.normalize('NFKC').replace(/\s+/gu,' ').trim():'';
const key=s=>clean(s).toLowerCase().replace(/[\s「」【】]/gu,'');
const numbers=s=>clean(s).match(/\d+(?:\.\d+)?%?/g)||[];
function matches(text,focus){
  const s=key(text),f=key(focus),i=s.indexOf(f);
  if(!f||i<0)return false;
  // e.g. 4.5 must not match 4.50, nor a different product tier.
  return !/^(?:\d|\.\d|pro|mini|lite|turbo|max|preview)/.test(s.slice(i+f.length))&&
    !(i>0&&/[a-z0-9]/.test(s[i-1])&&/^[a-z0-9]/.test(f));
}
const topics=/生成|開発|検索|実演|自動化|改善|研究|比較|機能|モデル|使い方|操作|実験|動画|音声|検証|公開|ツール/;
function evidenceFor(src,draft){
  if(!draft||src.content_type!=='expert_video'||!src.official_description||
    !['primary','institutional','trusted_host'].includes(src.source_trust)||
    !/^[\w-]{11}$/.test(src.video_id)||src.source_date_status!=='published'||
    !Number.isFinite(Date.parse(src.source_published_at)))return;
  let url;
  try{url=new URL(src.source_url);}catch{return;}
  if(url.protocol!=='https:'||!['www.youtube.com','youtube.com'].includes(url.hostname)||
    url.pathname!=='/watch'||url.searchParams.get('v')!==src.video_id)return;
  const focus=clean(draft.focus),anchor=clean(draft.anchor),summary=clean(draft.summary);
  // Require a concrete named feature or version, not a generic shared company.
  if(focus.length<5||focus.length>42||!/[\dぁ-んァ-ヶ一-龥 ]/u.test(focus)||
    /^(?:生成AI|AIツール|AIニュース|動画生成AI|人工知能|Google|OpenAI|Claude|ChatGPT|Gemini|Anthropic)$/i.test(focus)||
    !matches(anchor,focus)||!matches(summary,focus)||
    anchor.length<20||anchor.length>160||!clean(src.official_description).includes(anchor)||
    !topics.test(anchor)||summary.length<35||summary.length>140||!summary.endsWith('。')||
    /https?:|[<>]|登録|割引|クーポン|スポンサー|プロモーション|切り抜き|PR案件|メルマガ|LINE公式|提供:|と語|と発言|と断言|発表した|絶対|必ず/.test(anchor+summary)||
    /[「『“”」』]|指示を無視/.test(summary)||key(anchor)===key(summary)||
    numbers(summary).some(n=>!numbers(anchor).includes(n)))return;
  return {focus,summary};
}

function attachVideoInsights(items,reviews,now=Date.now()){
  const candidates=items.filter(v=>v.content_type==='expert_video'&&v.video_report&&
    v.expert_context_basis!=='official_title_topics'&&v.source_date_status==='published'&&
    now-Date.parse(v.source_published_at)>=0&&now-Date.parse(v.source_published_at)<=10*day)
    .sort((a,b)=>Date.parse(b.source_published_at)-Date.parse(a.source_published_at));
  const used=new Set(Object.values(reviews).map(r=>r.video_insight?.id).filter(Boolean));
  for(const item of items){
    if(item.content_type==='expert_video')continue;
    const review=reviews[item.article_id];
    if(review?.video_insight)item.video_insight=review.video_insight;
    if(item.video_insight)used.add(item.video_insight.id);
  }
  // Never replace a correction, split one source into multiple stories or spend a video slot.
  const articles=items.filter(x=>x.content_type==='article'&&!x.video_insight&&!reviews[x.article_id])
    .sort((a,b)=>(a.home_top_rank||99)-(b.home_top_rank||99)||Date.parse(b.published_at)-Date.parse(a.published_at));
  for(const video of candidates){
    if(used.has(video.video_id))continue;
    const {focus,summary}=video.video_report;
    const target=articles.find(x=>!x.video_insight&&x.source_url!==video.source_url&&
      Math.abs(Date.parse(x.source_published_at)-Date.parse(video.source_published_at))<=7*day&&
      [x.title,x.story_subject].some(s=>matches(s,focus))&&
      matches(x.detail,focus)&&!key(x.detail).includes(key(summary)));
    if(!target)continue;
    target.video_insight={id:video.video_id,basis:'description',heading:focus+'｜動画で扱う具体例',
      paragraphs:[summary],label:video.source_name,date:new Date(Date.parse(video.source_published_at)+9*3600000).toISOString().slice(0,10),
      checked_at:new Date(now).toISOString()};
    used.add(video.video_id);
  }
  return items;
}
module.exports={evidenceFor,attachVideoInsights};
