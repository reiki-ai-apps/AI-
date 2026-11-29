"use strict";

// 2026-10-25 本人「毎日必ず内容を入れ替えて、同じ記事が続くのはやめて。絶対に崩さないで」:
// 前の日（日本時間）までにホームへ載せた記事は、二度とホームへ載せない。同じ日の朝・昼・夜の版の間だけ残してよい。
const EDITION_VERSION="home-daily-unique-v6-article-only";
const MAX_HOME_ARTICLES=5;
const MIN_HOME_ARTICLES=3;
const LATE_ARRIVAL_HOURS=48;
const FUTURE_TOLERANCE_MS=15*60*1000;
const RECENT_STORY_WINDOW_MS=72*60*60*1000;
const CONTINUATION_WINDOW_MS=7*24*60*60*1000;
const MAX_RECENT_STORY_HISTORY=45;
const SHOWN_DAYS_KEEP=60;
const FIRST_TIME_EMERGENCY_MS=14*24*60*60*1000;
const SHOWN_STORY_LOG_DAYS=14;
const MAX_SHOWN_STORY_LOG=300;
const TOOL_EVOLUTION_TARGET=3;
const MIN_TOOL_EVOLUTION_SCORE=40;
const TOOL_CATEGORIES=new Set([
  "AIツール・モデル","画像・動画生成","アプリ開発・自動化","音楽・クリエイティブ",
  "EC・業務活用","営業・マーケティング"
]);
const TOOL_STAGES=new Set(["announced","planned","beta","launched","expanded"]);

function validTime(value){
  const time=new Date(value||"").getTime();
  return Number.isFinite(time)?time:0;
}

function jstDay(time){
  const value=validTime(time)||Date.now();
  return new Date(value+9*3600000).toISOString().slice(0,10);
}

// 記事IDごとに「ホームへ初めて載せた日（日本時間）」を持つ。旧版の正本には無いので、直前の版の記事はその版の日で補う。
function homeShownDays(previous={}){
  const days={};
  const stored=previous&&typeof previous.home_shown_days==="object"&&previous.home_shown_days?previous.home_shown_days:{};
  for(const [id,day] of Object.entries(stored)){
    if(id&&/^\d{4}-\d{2}-\d{2}$/.test(String(day||"")))days[String(id)]=String(day);
  }
  const previousDay=jstDay(previous?.edition_day_jst?Date.parse(previous.edition_day_jst+"T12:00:00+09:00"):(previous?.last_checked_at||previous?.home_content_changed_at||previous?.last_published_at));
  if(previous&&(previous.last_checked_at||previous.edition_day_jst)){
    for(const id of previous.article_ids||[]){
      const key=String(id||"");
      if(key&&!days[key])days[key]=previousDay;
    }
  }
  return days;
}

function articleId(item){
  return String(item?.article_id||item?.id||"").trim();
}

function isEditorialArticle(item){
  return String(item?.content_type||"article").toLowerCase()!=="expert_video";
}

function publishedTime(item){
  return validTime(item?.source_published_at||item?.published_at||item?.source_updated_at);
}

function firstSeenTime(item){
  return validTime(item?.fetched_at)||publishedTime(item);
}

function importanceRank(item){
  const value=String(item?.importance||item?.rank||"C").toUpperCase();
  return ["S","A","B","C"].includes(value)?value:"C";
}

function compactText(value){
  return String(value||"").normalize("NFKC").toLowerCase()
    .replace(/[\s\u3000'\"`’“”。、，,・:：;；!?！？()（）\[\]{}【】「」『』<>《》／/\\_\-–—]/g,"");
}

function eventType(item){
  return String(item?.event_type||"other").trim().toLowerCase();
}

function eventStage(item){
  return String(item?.event_stage||"other").trim().toLowerCase();
}

function isEconomicOnlyStory(item){
  if(["funding","acquisition"].includes(eventType(item)))return true;
  const title=String(item?.title||"");
  return /資金調達|出資|投資額|評価額|時価総額|株価|決算|上場|新規株式公開|債券|社債|買収|IPO|funding|valuation|stock price|earnings|bond issuance/i.test(title);
}

function isToolEvolutionCandidate(item){
  const type=eventType(item);
  const stage=eventStage(item);
  if(isEconomicOnlyStory(item)||!["release","research","other"].includes(type))return false;
  const categories=[...(item?.related_categories||[]),...(item?.categories||[])].map(String);
  const title=String(item?.title||"");
  if(/半導体|GPU|データセンター|工場|電力|人事|CEO|経営体制/.test(title))return false;
  const text=[item?.tool,title,item?.primary_entity,item?.story_subject,...(item?.story_entities||[]),...categories].join(" ").toLowerCase();
  const toolContext=categories.some(category=>TOOL_CATEGORIES.has(category))||
    /\b(?:chatgpt|claude|gemini|grok|copilot|cursor|windsurf|runway|midjourney|firefly|kling|veo|canva|suno|heygen|elevenlabs|notion|gamma|perplexity|deepseek|qwen|llama)\b/i.test(text)||
    /AIツール|動画生成|画像生成|音声生成|アプリ開発|デザイン編集|動画編集/.test(text);
  const release=type==="release"&&TOOL_STAGES.has(stage)&&
    /公開|提供開始|一般提供|ベータ|追加|搭載|対応|新機能|新モデル|新版|更新|アップデート|バージョン|変更点|改善|release|launch|available|feature|version|update|upgrade/i.test(title);
  const practical=["research","other"].includes(type)&&
    /使い方|活用法|活用術|使い分け|操作手順|実践|仕事で使|ワークフロー|how to|tutorial|workflow/i.test(title)&&
    /手順|具体例|比較|設定|入力|プロンプト|作成|編集|使い分け|workflow|step|example/i.test(String(item?.detail||item?.raw_excerpt||""));
  return toolContext&&(release||practical)&&Boolean(String(item?.story_subject||title).trim());
}

function candidateStatus(item,windowStart,windowEnd){
  const published=publishedTime(item);
  const firstSeen=firstSeenTime(item);
  if(published>windowEnd+FUTURE_TOLERANCE_MS)return {eligible:false,lateArrival:false,dateUnknown:false};
  const publishedInWindow=published>windowStart&&published<=windowEnd;
  const firstSeenInWindow=firstSeen>windowStart&&firstSeen<=windowEnd;
  const lateArrival=firstSeenInWindow&&published>0&&published<=windowStart&&published>=windowEnd-LATE_ARRIVAL_HOURS*3600000;
  const dateUnknown=published===0&&firstSeenInWindow;
  return {eligible:publishedInWindow||firstSeenInWindow,lateArrival,dateUnknown};
}

function scoreArticle(item,windowStart,windowEnd){
  const rank=importanceRank(item);
  const importance={S:60,A:45,B:25,C:10}[rank];
  const text=[
    item?.title,item?.raw_excerpt,item?.detail,item?.change_summary,item?.impact_summary,
    item?.primary_entity,item?.story_subject,item?.event_type,item?.event_scope,
    ...(item?.story_entities||[]),...(item?.related_categories||[])
  ].join(" ").toLowerCase();
  let topicality=0;
  const reasons=[`重要度${rank}`];
  if(/openai|anthropic|google|gemini|deepmind|microsoft|meta|nvidia|xai|chatgpt|claude/.test(text)){
    topicality+=5;reasons.push("主要AI企業・基盤");
  }
  if(/規制|政策|政府|法律|法案|著作権|security|vulnerab|breach|cyber|セキュリティ|脆弱|情報漏えい|攻撃/.test(text)){
    topicality+=10;reasons.push("制度・安全への影響");
  }
  if(/新モデル|基盤モデル|release|launch|提供開始|一般提供|買収|大型投資|資金調達|半導体|gpu|データセンター/.test(text)){
    topicality+=10;reasons.push("大きな製品・市場変化");
  }
  if(/ceo|最高経営責任者|会長|幹部|退任|辞任|就任|再編|研究体制/.test(text)){
    topicality+=7;reasons.push("重要な経営・研究体制");
  }
  topicality=Math.min(20,topicality);

  let scope=0;
  if(/世界|全世界|global|全国|政府|企業全体|数十億|billion|million/.test(text))scope=10;
  else if(/日本|米国|中国|欧州|業界|企業|法人/.test(text))scope=6;
  else scope=3;

  const authority=item?.is_official?10:5;
  if(item?.is_official)reasons.push("公式一次情報");
  const time=publishedTime(item)||firstSeenTime(item);
  const span=Math.max(1,windowEnd-windowStart);
  const freshness=Math.max(0,Math.min(10,Math.round(((time-windowStart)/span)*10)));
  const status=candidateStatus(item,windowStart,windowEnd);
  let penalty=0;
  if(String(item?.event_stage||"").toLowerCase()==="rumor"||/\b(rumou?r|reportedly)\b|〜か$|可能性/.test(String(item?.title||"").toLowerCase())){
    penalty-=10;reasons.push("未確認情報を減点");
  }
  if(status.dateUnknown){penalty-=5;reasons.push("掲載日時不明を減点");}
  if(status.lateArrival)reasons.push("遅れて確認できた新着");
  const toolEvolution=isToolEvolutionCandidate(item)?24:0;
  if(toolEvolution)reasons.push("AIツールの新機能・実践価値");
  const economicOnly=isEconomicOnlyStory(item)?-18:0;
  if(economicOnly)reasons.push("経済・投資中心の記事はホームで抑制");
  const total=importance+topicality+scope+authority+freshness+toolEvolution+economicOnly+penalty;
  return {
    article_id:articleId(item),total,
    breakdown:{importance,topicality,scope,authority,freshness,tool_evolution:toolEvolution,economic_only:economicOnly,penalty},
    reasons:[...new Set(reasons)].slice(0,6),
    published_at:new Date(time||0).toISOString()
  };
}

function entityKey(item){
  return compactText(item?.primary_entity||(item?.story_entities||[])[0]||item?.tool||"その他");
}

function productSignals(item){
  const primary=compactText(item?.primary_entity||(item?.story_entities||[])[0]||"");
  const values=[item?.story_subject,...(item?.story_entities||[])];
  for(const slot of item?.fact_slots||[]){
    if(String(slot?.type||"").toLowerCase()==="version")values.push(slot?.normalized_value,slot?.value);
  }
  const signals=new Set();
  const productPattern=/(?:chatgpt|gpt|gemini|claude|grok|llama|qwen|kimi|deepseek|veo|kling|runway|midjourney|firefly|copilot|cursor|windsurf|canva|sora|suno|heygen|elevenlabs|notionai|gamma)[a-z0-9.]*/g;
  for(const value of values){
    const normalized=compactText(value);
    if(!normalized)continue;
    const withoutPrimary=primary&&normalized.startsWith(primary)?normalized.slice(primary.length):normalized;
    if(withoutPrimary.length>=4)signals.add(withoutPrimary);
    for(const match of withoutPrimary.match(productPattern)||[]){
      if(match.length>=4)signals.add(match);
    }
  }
  return signals;
}

function setsOverlap(a,b){
  for(const value of a)if(b.has(value))return true;
  return false;
}

function signalsContainEachOther(a,b){
  for(const left of a){
    for(const right of b){
      if(Math.min(left.length,right.length)>=6&&(left.includes(right)||right.includes(left)))return true;
    }
  }
  return false;
}

function titleGrams(value){
  const text=compactText(value).replace(/発表|公開|提供開始|一般提供|リリース|発売|追加|搭載|開始|announces?|launch(?:es|ed)?|releases?/g,"");
  const grams=new Set();
  for(let index=0;index<=text.length-3;index++)grams.add(text.slice(index,index+3));
  return grams;
}

function titleSimilarity(a,b){
  const left=titleGrams(a),right=titleGrams(b);
  if(!left.size||!right.size)return 0;
  let overlap=0;
  for(const gram of left)if(right.has(gram))overlap++;
  return overlap/Math.max(left.size,right.size);
}

function materialProgression(a,b){
  const related=[a,b].some(item=>["follow_up","correction"].includes(String(item?.relation_type||item?.dedupe_decision||"").toLowerCase()));
  if(!related)return false;
  if([a,b].some(item=>String(item?.relation_type||item?.dedupe_decision||"").toLowerCase()==="correction"))return true;
  const stages=new Set([eventStage(a),eventStage(b)]);
  if(stages.size>1&&[...stages].some(stage=>["launched","expanded","fixed","restored","cancelled","corrected"].includes(stage)))return true;
  return eventType(a)!==eventType(b)&&!["other",""].includes(eventType(a))&&!["other",""].includes(eventType(b));
}

function sameEditionStory(a,b){
  if(!a||!b)return false;
  if(articleId(a)&&articleId(a)===articleId(b))return true;
  const storyA=String(a?.story_id||"").trim();
  const storyB=String(b?.story_id||"").trim();
  if(storyA&&storyA===storyB)return !materialProgression(a,b);
  const primaryA=entityKey(a),primaryB=entityKey(b);
  const samePrimary=primaryA&&primaryA===primaryB;
  const signalsA=productSignals(a),signalsB=productSignals(b);
  const sameProduct=setsOverlap(signalsA,signalsB)||signalsContainEachOther(signalsA,signalsB);
  const sameType=eventType(a)===eventType(b)||[eventType(a),eventType(b)].includes("other");
  const stageA=eventStage(a),stageB=eventStage(b);
  const sameLifecycle=stageA===stageB||[stageA,stageB].every(stage=>["announced","planned","beta","launched","expanded","other"].includes(stage));
  if(sameProduct&&sameType&&sameLifecycle&&!materialProgression(a,b))return true;
  const subjectA=compactText(a?.story_subject),subjectB=compactText(b?.story_subject);
  if(samePrimary&&sameType&&subjectA&&subjectB&&Math.min(subjectA.length,subjectB.length)>=6&&
    (subjectA.includes(subjectB)||subjectB.includes(subjectA))&&!materialProgression(a,b))return true;
  return samePrimary&&sameType&&titleSimilarity(a?.title,b?.title)>=0.72&&!materialProgression(a,b);
}

// 日をまたぐ比較は「同じ出来事」だけを外す（2026-10-26）。上の sameEditionStory は同じ版の中で話題を散らすための広い判定で、
// 文中に同じ会社名・分野名が出るだけで一致する。14日分の記録に当てると「DeepSeekの資金調達」と「OpenAI提訴」まで同じ扱いになり、ホームが0件になった。
function sameEventStory(a,b){
  if(!a||!b)return false;
  if(articleId(a)&&articleId(a)===articleId(b))return true;
  const idA=articleId(a),idB=articleId(b);
  const storyA=String(a?.story_id||"").trim();
  const storyB=String(b?.story_id||"").trim();
  const linked=(storyA&&storyA===storyB)||String(a?.previous_article_id||"")===idB||String(b?.previous_article_id||"")===idA;
  if(materialProgression(a,b))return false;
  if(linked)return true;
  const subjectA=compactText(a?.story_subject),subjectB=compactText(b?.story_subject);
  if(subjectA&&subjectB){
    const shorter=subjectA.length<=subjectB.length?subjectA:subjectB;
    const longer=shorter===subjectA?subjectB:subjectA;
    const nameOnly=[entityKey(a),entityKey(b)].includes(shorter);
    if(shorter.length>=6&&!nameOnly&&longer.includes(shorter))return true;
  }
  // 資金調達・規制などは、同じ相手について同じ種類の出来事なら、書き方や金額の表記が違っても同じ話（例: 約150億ドルと2兆円超）。
  const type=eventType(a);
  if(type===eventType(b)&&!["other","release","research",""].includes(type)&&subjectA&&subjectB){
    const names=[a?.primary_entity,b?.primary_entity,...(a?.story_entities||[]),...(b?.story_entities||[])].map(compactText).filter(name=>name.length>=3);
    if(names.some(name=>subjectA.includes(name)&&subjectB.includes(name)))return true;
  }
  const samePrimary=entityKey(a)&&entityKey(a)===entityKey(b);
  return titleSimilarity(a?.title,b?.title)>=(samePrimary?0.5:0.72);
}

function collapseRankedStories(ranked){
  const distinctRanked=[];
  const duplicateGroups=[];
  for(const record of ranked){
    const representative=distinctRanked.find(candidate=>sameEditionStory(candidate.item,record.item));
    if(!representative){distinctRanked.push(record);continue;}
    let group=duplicateGroups.find(entry=>entry.representative_id===articleId(representative.item));
    if(!group){
      group={representative_id:articleId(representative.item),duplicate_ids:[]};
      duplicateGroups.push(group);
    }
    group.duplicate_ids.push(articleId(record.item));
  }
  return {distinctRanked,duplicateGroups};
}

function distinctArticleIds(items,ids,max=MAX_HOME_ARTICLES){
  const byId=new Map((items||[]).filter(isEditorialArticle).map(item=>[articleId(item),item]));
  const selected=[];
  for(const rawId of ids||[]){
    if(selected.length>=max)break;
    const id=String(rawId||"");
    const item=byId.get(id);
    if(!item||selected.some(existing=>sameEditionStory(existing,item)))continue;
    selected.push(item);
  }
  return selected.map(articleId);
}

function storyHistoryEntry(item,selectedAt,editionWindowEnd){
  return {
    article_id:articleId(item),
    story_id:String(item?.story_id||""),
    title:String(item?.title||""),
    primary_entity:String(item?.primary_entity||""),
    story_subject:String(item?.story_subject||""),
    event_type:String(item?.event_type||"other"),
    event_stage:String(item?.event_stage||"other"),
    event_scope:String(item?.event_scope||""),
    story_entities:Array.isArray(item?.story_entities)?item.story_entities:[],
    fact_slots:Array.isArray(item?.fact_slots)?item.fact_slots:[],
    relation_type:String(item?.relation_type||""),
    dedupe_decision:String(item?.dedupe_decision||""),
    previous_article_id:String(item?.previous_article_id||""),
    selected_at:new Date(validTime(selectedAt)||Date.now()).toISOString(),
    edition_window_end:new Date(validTime(editionWindowEnd)||Date.now()).toISOString()
  };
}

function recentStoryHistory(items,previous,windowEnd){
  const cutoff=windowEnd-RECENT_STORY_WINDOW_MS;
  const stored=Array.isArray(previous?.recent_story_history)?previous.recent_story_history:[];
  const history=stored.filter(entry=>{
    const time=validTime(entry?.selected_at);
    return articleId(entry)&&time>=cutoff&&time<=windowEnd+60*60*1000;
  });
  if(!history.length){
    const byId=new Map((items||[]).map(item=>[articleId(item),item]));
    const selectedAt=previous?.home_content_changed_at||previous?.last_published_at||previous?.last_checked_at;
    for(const id of previous?.article_ids||[]){
      const item=byId.get(String(id));
      if(item)history.push(storyHistoryEntry(item,selectedAt,previous?.window_end||previous?.last_window_end||windowEnd));
    }
  }
  return history.slice(-MAX_RECENT_STORY_HISTORY);
}

function sameArticleOrder(left,right){
  return left.length===right.length&&left.every((id,index)=>String(id)===String(right[index]));
}

function sameHomeTopic(a,b){
  if(sameEditionStory(a,b))return true;
  const storyA=String(a?.story_id||"").trim();
  const storyB=String(b?.story_id||"").trim();
  if(storyA&&storyA===storyB)return true;
  const idA=articleId(a),idB=articleId(b);
  if(String(a?.previous_article_id||"")===idB||String(b?.previous_article_id||"")===idA)return true;
  return false;
}

function selectContinuationArticles(items,{freshIds=[],previousIds=[],history=[],windowStart,windowEnd,max=MAX_HOME_ARTICLES,min=MIN_HOME_ARTICLES}={}){
  const editorialItems=(items||[]).filter(isEditorialArticle);
  const end=validTime(windowEnd)||Date.now();
  const start=validTime(windowStart)||end;
  const byId=new Map(editorialItems.map(item=>[articleId(item),item]));
  const freshItems=freshIds.map(id=>byId.get(String(id))).filter(Boolean);
  const selected=[...freshItems];
  const selectedIds=new Set(freshIds.map(String));
  const previousSet=new Set(previousIds.map(String));
  const historyById=new Map();
  for(const entry of history||[]){
    const id=articleId(entry);
    if(!id)continue;
    const current=historyById.get(id);
    if(!current||validTime(entry?.selected_at)>validTime(current?.selected_at))historyById.set(id,entry);
  }
  const archiveStart=end-CONTINUATION_WINDOW_MS;
  const scoreStart=archiveStart;
  const makeRecord=item=>{
    const id=articleId(item);
    const historyEntry=historyById.get(id);
    const source=previousSet.has(id)?"previous_edition":historyEntry?"recent_home_history":"recent_archive";
    const priority=source==="previous_edition"?18:source==="recent_home_history"?10:0;
    return {
      item,id,entity:entityKey(item),source,
      total:scoreArticle(item,scoreStart,end).total+priority,
      time:publishedTime(item)||firstSeenTime(item)
    };
  };
  const records=editorialItems.filter(item=>{
    const id=articleId(item);
    if(!id||selectedIds.has(id))return false;
    const knownAt=firstSeenTime(item)||publishedTime(item);
    if(!knownAt||knownAt>start+FUTURE_TOLERANCE_MS)return false;
    const contentAt=publishedTime(item)||knownAt;
    const recentlySelected=historyById.has(id)&&validTime(historyById.get(id)?.selected_at)>=end-RECENT_STORY_WINDOW_MS;
    return previousSet.has(id)||recentlySelected||contentAt>=archiveStart;
  }).map(makeRecord).sort((a,b)=>b.total-a.total||b.time-a.time||a.id.localeCompare(b.id));

  const continuationIds=[];
  const continuationSources={};
  const entityCounts=new Map(selected.map(item=>entityKey(item)).filter(Boolean).map(entity=>[entity,selected.filter(item=>entityKey(item)===entity).length]));
  const add=record=>{
    if(!record||selected.length>=max||selectedIds.has(record.id)||selected.some(item=>sameHomeTopic(item,record.item)))return false;
    selected.push(record.item);
    selectedIds.add(record.id);
    continuationIds.push(record.id);
    continuationSources[record.id]=record.source;
    entityCounts.set(record.entity,(entityCounts.get(record.entity)||0)+1);
    return true;
  };
  const toolEntities=new Set(selected.filter(isToolEvolutionCandidate).map(entityKey));
  for(const record of records){
    if(selected.filter(isToolEvolutionCandidate).length>=TOOL_EVOLUTION_TARGET||selected.length>=max)break;
    if(!isToolEvolutionCandidate(record.item)||toolEntities.has(record.entity))continue;
    if(add(record))toolEntities.add(record.entity);
  }
  for(const record of records){
    if(selected.length>=max)break;
    if(isEconomicOnlyStory(record.item))continue;
    if((entityCounts.get(record.entity)||0)>=2)continue;
    add(record);
  }
  for(const record of records){
    if(selected.length>=max)break;
    if(!isEconomicOnlyStory(record.item)||selected.some(item=>isEconomicOnlyStory(item)))continue;
    add(record);
  }
  for(const record of records){
    if(selected.length>=max)break;
    if(isEconomicOnlyStory(record.item))continue;
    add(record);
  }
  for(const record of records){
    if(selected.length>=max)break;
    add(record);
  }

  // 7日以内だけで3件に届かない非常時は、検証済み公開データから最低件数まで補う。
  if(selected.length<min){
    const emergency=editorialItems.filter(item=>{
      const id=articleId(item);
      const knownAt=firstSeenTime(item)||publishedTime(item);
      return id&&!selectedIds.has(id)&&knownAt>0&&knownAt<=start+FUTURE_TOLERANCE_MS&&knownAt>=end-FIRST_TIME_EMERGENCY_MS;
    }).map(makeRecord).sort((a,b)=>b.total-a.total||b.time-a.time||a.id.localeCompare(b.id));
    for(const record of emergency){
      if(selected.length>=min)break;
      record.source="minimum_guarantee_archive";
      add(record);
    }
  }
  return {continuationIds,continuationSources,totalCount:selected.length};
}

function selectTopArticles(items,{windowStart,windowEnd,max=MAX_HOME_ARTICLES,excludeStories=[]}={}){
  const start=validTime(windowStart);
  const end=validTime(windowEnd)||Date.now();
  const seen=new Set();
  const ranked=(items||[]).filter(isEditorialArticle).filter(item=>{
    const id=articleId(item);
    if(!id||seen.has(id))return false;
    seen.add(id);
    return candidateStatus(item,start,end).eligible;
  }).map(item=>({item,score:scoreArticle(item,start,end),entity:entityKey(item),tool_evolution:isToolEvolutionCandidate(item)}))
    .sort((a,b)=>b.score.total-a.score.total||publishedTime(b.item)-publishedTime(a.item)||articleId(a.item).localeCompare(articleId(b.item)));

  const {distinctRanked,duplicateGroups}=collapseRankedStories(ranked);
  const novelRanked=[];
  const crossEditionDuplicateGroups=[];
  for(const record of distinctRanked){
    const previousMatch=(excludeStories||[]).find(entry=>sameEventStory(entry,record.item));
    if(!previousMatch){novelRanked.push(record);continue;}
    crossEditionDuplicateGroups.push({
      representative_id:articleId(previousMatch),
      duplicate_ids:[articleId(record.item)]
    });
  }
  const selected=[];
  const entityCounts=new Map();
  const add=record=>{
    if(!record||selected.includes(record)||selected.length>=max)return false;
    selected.push(record);
    entityCounts.set(record.entity,(entityCounts.get(record.entity)||0)+1);
    return true;
  };

  for(const record of novelRanked.filter(record=>importanceRank(record.item)==="S")){
    if(isEconomicOnlyStory(record.item)&&selected.some(candidate=>isEconomicOnlyStory(candidate.item)))continue;
    add(record);
  }

  const meaningfulTools=novelRanked.filter(record=>record.tool_evolution&&record.score.total>=MIN_TOOL_EVOLUTION_SCORE);
  const availableToolEntities=new Set(meaningfulTools.map(record=>record.entity));
  const toolTarget=Math.min(TOOL_EVOLUTION_TARGET,availableToolEntities.size,Math.max(0,max-selected.length));
  const selectedToolEntities=new Set(selected.filter(record=>record.tool_evolution).map(record=>record.entity));
  for(const record of meaningfulTools){
    if(selected.filter(candidate=>candidate.tool_evolution).length>=toolTarget)break;
    if(selectedToolEntities.has(record.entity))continue;
    if(add(record))selectedToolEntities.add(record.entity);
  }

  for(const record of novelRanked){
    if(selected.length>=max)break;
    if(isEconomicOnlyStory(record.item))continue;
    const count=entityCounts.get(record.entity)||0;
    if(count>=2)continue;
    add(record);
  }
  for(const record of novelRanked){
    if(selected.length>=max)break;
    if(!isEconomicOnlyStory(record.item)||selected.some(candidate=>isEconomicOnlyStory(candidate.item)))continue;
    add(record);
  }
  if(selected.length<max){
    for(const record of novelRanked.filter(record=>!isEconomicOnlyStory(record.item))){
      if(selected.length>=max)break;
      add(record);
    }
    for(const record of novelRanked.filter(record=>isEconomicOnlyStory(record.item))){
      if(selected.length>=max)break;
      add(record);
    }
  }
  selected.sort((a,b)=>b.score.total-a.score.total||publishedTime(b.item)-publishedTime(a.item)||articleId(a.item).localeCompare(articleId(b.item)));
  return {ranked,distinctRanked,novelRanked,duplicateGroups,crossEditionDuplicateGroups,selected,toolTarget};
}

function buildHomeEdition(items,previous={},options={}){
  const editorialItems=(items||[]).filter(isEditorialArticle);
  const windowEnd=validTime(options.windowEnd)||Date.now();
  const fallbackStart=windowEnd-24*3600000;
  const windowStart=validTime(options.windowStart||previous.last_window_end)||fallbackStart;
  const previousWindowEnd=validTime(previous.window_end||previous.last_window_end);
  const previousWindowStart=validTime(previous.window_start);
  const rebuildingSameWindow=previousWindowEnd===windowEnd&&previousWindowStart===windowStart;
  let history=recentStoryHistory(editorialItems,previous,windowEnd);
  const exclusionHistory=rebuildingSameWindow
    ?history.filter(entry=>validTime(entry?.edition_window_end)!==windowEnd)
    :history;
  const max=options.max||MAX_HOME_ARTICLES;
  const min=Math.min(options.min||MIN_HOME_ARTICLES,max);
  // 毎日入れ替え: 前の日までにホームへ載せた記事と、その記事と同じ出来事の記事は候補から外す。
  const editionDay=jstDay(windowEnd);
  const shownDays=homeShownDays(previous);
  // 同じ出来事を別の媒体が書いた記事も、前の日に載せたものは出さない。72時間の履歴に加え、14日分の掲載記録で照らす。
  const storedLog=Array.isArray(previous?.home_shown_story_log)?previous.home_shown_story_log:[];
  const logIds=new Set(storedLog.map(articleId));
  const seededLog=editorialItems.filter(item=>shownDays[articleId(item)]&&shownDays[articleId(item)]<editionDay&&!logIds.has(articleId(item)))
    .map(item=>({...storyHistoryEntry(item,Date.parse(shownDays[articleId(item)]+"T12:00:00+09:00"),windowEnd),shown_day:shownDays[articleId(item)]}));
  const shownStoryLog=[...storedLog,...seededLog];
  const priorDayStories=[...history.filter(entry=>{
    const id=articleId(entry);
    const day=shownDays[id]||jstDay(entry?.selected_at);
    return day<editionDay;
  }),...shownStoryLog.filter(entry=>String(entry?.shown_day||"")<editionDay)];
  const shownBeforeToday=item=>{
    const day=shownDays[articleId(item)];
    if(day&&day<editionDay)return true;
    return priorDayStories.some(entry=>articleId(entry)!==articleId(item)&&sameEventStory(entry,item));
  };
  const blockedIds=editorialItems.filter(shownBeforeToday).map(articleId);
  const blocked=new Set(blockedIds);
  const eligibleItems=editorialItems.filter(item=>!blocked.has(articleId(item)));
  const sameDayHistory=history.filter(entry=>!blocked.has(articleId(entry))&&(shownDays[articleId(entry)]||jstDay(entry?.selected_at))===editionDay);
  const selection=selectTopArticles(eligibleItems,{
    windowStart,windowEnd,max,excludeStories:exclusionHistory
  });
  const liveIds=new Set(eligibleItems.map(articleId));
  const previousIds=distinctArticleIds(eligibleItems,(previous.article_ids||[]).filter(id=>liveIds.has(String(id))),MAX_HOME_ARTICLES);
  const selectedIds=distinctArticleIds(eligibleItems,selection.selected.map(record=>record.score.article_id),max);
  const continuation=selectContinuationArticles(eligibleItems,{
    freshIds:selectedIds,previousIds,history:sameDayHistory,windowStart,windowEnd,max,min
  });
  const continuedIds=continuation.continuationIds;
  const articleIds=[...selectedIds,...continuedIds].slice(0,max);
  if(selectedIds.length&&continuedIds.length){
    const byId=new Map(eligibleItems.map(item=>[articleId(item),item]));
    const newSet=new Set(selectedIds);
    articleIds.sort((left,right)=>{
      const leftItem=byId.get(left),rightItem=byId.get(right);
      const leftScore=(leftItem?scoreArticle(leftItem,windowStart,windowEnd).total:0)+(newSet.has(left)?8:0);
      const rightScore=(rightItem?scoreArticle(rightItem,windowStart,windowEnd).total:0)+(newSet.has(right)?8:0);
      return rightScore-leftScore||(publishedTime(rightItem)-publishedTime(leftItem))||left.localeCompare(right);
    });
  }
  const carriedForward=selectedIds.length===0&&articleIds.length>0;
  const partiallyCarriedForward=selectedIds.length>0&&continuedIds.length>0;
  const selectedAt=new Date(options.checkedAt||Date.now()).toISOString();
  const previousArticleIds=Array.isArray(previous.article_ids)?previous.article_ids.map(String):[];
  const contentChanged=!sameArticleOrder(articleIds,previousArticleIds);
  const previousChangedAt=previous.home_content_changed_at||previous.last_published_at||previous.last_checked_at||selectedAt;
  const homeContentChangedAt=contentChanged?selectedAt:previousChangedAt;
  const previousUnchanged=Number(previous.consecutive_unchanged_editions)||0;
  const previousZero=Number(previous.consecutive_zero_candidate_editions)||0;
  const unchangedEditions=contentChanged?0:(rebuildingSameWindow?previousUnchanged:previousUnchanged+1);
  const zeroCandidateEditions=selection.ranked.length===0
    ?(rebuildingSameWindow?Math.max(1,previousZero):previousZero+1)
    :0;
  const staleHours=Math.max(0,(validTime(selectedAt)-validTime(homeContentChangedAt))/3600000);
  const healthReasons=[];
  if(selectedIds.length===0)healthReasons.push("今回の新着掲載は0件です。前の日までに載せた記事は出さず、今日まだ載せていない記事だけを表示しています");
  if(staleHours>=24)healthReasons.push("トップ記事の内容が24時間以上変わっていません");
  if(zeroCandidateEditions>=2)healthReasons.push("新着候補0件が2回以上続いています");
  if(articleIds.length<min)healthReasons.push(`前の日と重ならない検証済み記事が${min}件未満です`);
  const updateHealth=healthReasons.length?"DEGRADED":"HEALTHY";

  if(rebuildingSameWindow){
    history=history.filter(entry=>validTime(entry?.edition_window_end)!==windowEnd);
  }
  if(articleIds.length){
    // 表示した記事は新着でも補充でも履歴へ残す。翌日の「同じ出来事」の判定に使う。
    const byId=new Map(editorialItems.map(item=>[articleId(item),item]));
    const recorded=new Set(history.map(articleId));
    for(const id of articleIds){
      const item=byId.get(id);
      if(item&&(selectedIds.includes(id)||!recorded.has(id)))history.push(storyHistoryEntry(item,selectedAt,windowEnd));
    }
  }
  const nextShownDays={};
  const keepFrom=jstDay(windowEnd-SHOWN_DAYS_KEEP*24*3600000);
  for(const [id,day] of Object.entries(shownDays)){
    if(day>=keepFrom)nextShownDays[id]=day;
  }
  for(const id of articleIds){
    if(!nextShownDays[id])nextShownDays[id]=editionDay;
  }
  const logFrom=jstDay(windowEnd-SHOWN_STORY_LOG_DAYS*24*3600000);
  const nextStoryLog=shownStoryLog.filter(entry=>String(entry?.shown_day||"")>=logFrom);
  const nextLogIds=new Set(nextStoryLog.map(articleId));
  const itemById=new Map(editorialItems.map(item=>[articleId(item),item]));
  for(const id of articleIds){
    const item=itemById.get(id);
    if(item&&!nextLogIds.has(id))nextStoryLog.push({...storyHistoryEntry(item,selectedAt,windowEnd),shown_day:nextShownDays[id]||editionDay});
  }
  const sameDayIds=continuedIds.filter(id=>continuation.continuationSources[id]==="previous_edition"||continuation.continuationSources[id]==="recent_home_history");
  const firstTimeIds=continuedIds.filter(id=>!sameDayIds.includes(id));
  const historyCutoff=windowEnd-RECENT_STORY_WINDOW_MS;
  const historyByArticle=new Map();
  for(const entry of history){
    if(validTime(entry?.selected_at)>=historyCutoff)historyByArticle.set(articleId(entry),entry);
  }
  const recentHistory=[...historyByArticle.values()]
    .sort((a,b)=>validTime(a.selected_at)-validTime(b.selected_at))
    .slice(-MAX_RECENT_STORY_HISTORY);
  const scores={};
  for(const id of articleIds){
    const item=editorialItems.find(candidate=>articleId(candidate)===id);
    if(item)scores[id]=scoreArticle(item,windowStart,windowEnd);
  }
  return {
    version:1,
    selection_version:EDITION_VERSION,
    timezone:"Asia/Tokyo",
    schedule_jst:["05:17","13:17","19:17"],
    window_start:new Date(windowStart).toISOString(),
    window_end:new Date(windowEnd).toISOString(),
    last_window_end:new Date(windowEnd).toISOString(),
    last_checked_at:selectedAt,
    last_published_at:contentChanged?selectedAt:(previous.last_published_at||previous.last_checked_at||selectedAt),
    home_content_changed_at:homeContentChangedAt,
    consecutive_unchanged_editions:unchangedEditions,
    consecutive_zero_candidate_editions:zeroCandidateEditions,
    update_health:updateHealth,
    update_health_reasons:healthReasons,
    edition_status:selectedIds.length?"NEW_STORIES":"NO_NEW_STORIES",
    candidate_count:selection.ranked.length,
    distinct_candidate_count:selection.distinctRanked.length,
    duplicate_candidate_count:selection.ranked.length-selection.distinctRanked.length,
    duplicate_groups:selection.duplicateGroups,
    novel_candidate_count:selection.novelRanked.length,
    cross_edition_duplicate_count:selection.distinctRanked.length-selection.novelRanked.length,
    cross_edition_duplicate_groups:selection.crossEditionDuplicateGroups,
    selected_count:articleIds.length,
    target_selected_count:max,
    minimum_selected_count:min,
    new_selected_count:selectedIds.length,
    continued_selected_count:continuedIds.length,
    tool_evolution_selected_count:articleIds.filter(id=>{
      const item=editorialItems.find(candidate=>articleId(candidate)===id);
      return item&&isToolEvolutionCandidate(item);
    }).length,
    carried_forward:carriedForward,
    partially_carried_forward:partiallyCarriedForward,
    article_ids:articleIds,
    new_article_ids:selectedIds,
    continued_article_ids:continuedIds,
    continuation_sources:continuation.continuationSources,
    daily_unique_rule:"前の日（日本時間）までにホームへ載せた記事と同じ出来事の記事は、二度とホームへ載せない",
    edition_day_jst:editionDay,
    same_day_article_ids:sameDayIds,
    first_time_article_ids:firstTimeIds,
    repeated_from_previous_day_ids:articleIds.filter(id=>(shownDays[id]||editionDay)<editionDay),
    blocked_previous_day_count:blockedIds.length,
    home_shown_days:nextShownDays,
    home_shown_story_log:nextStoryLog.slice(-MAX_SHOWN_STORY_LOG),
    scores,
    recent_story_history:recentHistory
  };
}

function applyHomeEdition(items,edition){
  // 公開直前の守り: 前の日までに初めて載った記事は、選定正本に残っていてもホームへ出さない。
  const editionDay=String(edition.edition_day_jst||"");
  const shownDays=edition.home_shown_days&&typeof edition.home_shown_days==="object"?edition.home_shown_days:{};
  const notRepeated=id=>!editionDay||!shownDays[String(id)]||shownDays[String(id)]>=editionDay;
  const safeIds=distinctArticleIds((items||[]).filter(isEditorialArticle),(edition.article_ids||[]).filter(notRepeated),MAX_HOME_ARTICLES);
  const rankById=new Map(safeIds.map((id,index)=>[String(id),index+1]));
  const newIds=new Set((edition.new_article_ids||[]).map(String));
  const sameDayIds=new Set((edition.same_day_article_ids||[]).map(String));
  return (items||[]).map(item=>{
    const copy={...item};
    delete copy.home_top_rank;
    delete copy.home_top_score;
    delete copy.home_score_breakdown;
    delete copy.home_selection_reasons;
    delete copy.home_selected_at;
    delete copy.home_window_start;
    delete copy.home_window_end;
    delete copy.home_content_changed_at;
    delete copy.home_update_health;
    delete copy.home_consecutive_unchanged_editions;
    delete copy.home_top_origin;
    delete copy.home_edition_new_count;
    delete copy.home_edition_continued_count;
    const id=articleId(copy);
    const rank=rankById.get(id);
    if(!rank)return copy;
    const score=edition.scores?.[id]||scoreArticle(copy,validTime(edition.window_start),validTime(edition.window_end));
    copy.home_top_rank=rank;
    copy.home_top_score=score.total;
    copy.home_score_breakdown=score.breakdown;
    copy.home_selection_reasons=score.reasons;
    copy.home_selected_at=edition.last_checked_at;
    copy.home_window_start=edition.window_start;
    copy.home_window_end=edition.window_end;
    copy.home_content_changed_at=edition.home_content_changed_at;
    copy.home_update_health=edition.update_health;
    copy.home_consecutive_unchanged_editions=edition.consecutive_unchanged_editions;
    copy.home_top_origin=newIds.has(id)?"new":sameDayIds.has(id)?"same_day":"first_time";
    copy.home_edition_new_count=Number(edition.new_selected_count)||0;
    copy.home_edition_continued_count=Number(edition.continued_selected_count)||0;
    return copy;
  });
}

module.exports={
  EDITION_VERSION,MAX_HOME_ARTICLES,MIN_HOME_ARTICLES,RECENT_STORY_WINDOW_MS,CONTINUATION_WINDOW_MS,validTime,jstDay,homeShownDays,articleId,isEditorialArticle,publishedTime,firstSeenTime,
  candidateStatus,isToolEvolutionCandidate,scoreArticle,sameEditionStory,distinctArticleIds,
  sameEventStory,selectTopArticles,selectContinuationArticles,buildHomeEdition,applyHomeEdition
};
