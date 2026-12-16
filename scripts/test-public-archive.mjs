import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {articleWithMemo,clippingPage} from "./article-clipping.mjs";

const require=createRequire(import.meta.url);
const {mergePublicArchive}=require("./public-archive.cjs");
const entry=(id,source_url,published="2026-11-01T00:00:00.000Z")=>({id,source_url,published,categories:["AIツール・モデル"]});
const old=entry("article_old","https://example.com/old");
const revised=entry("article_revised_rev_new","https://example.com/revised","2026-11-02T00:00:00.000Z");
const result=mergePublicArchive([revised],[old,entry("article_revised","https://example.com/revised"),entry("article_missing","https://example.com/missing")],id=>id!=="article_missing");
assert.deepEqual(result.map(item=>item.id),["article_revised_rev_new","article_old"],"古い公開記事は残し、同じ情報元の旧版と消えたページはサイトマップから除く");
const next=mergePublicArchive([entry("article_fresh","https://example.com/fresh","2026-11-03T00:00:00.000Z")],result,()=>true);
assert.deepEqual(next.map(item=>item.id),["article_fresh","article_revised_rev_new","article_old"],"表示枠を外れた記事も次回以降のアーカイブで保持する");
// A newly superseded article must pass the reader check on its very first build.
const url="https://reiki-ai-apps.github.io/AI-/articles/article_revised/";
const original='<link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'">'+
  '<article class="hero" data-reader="prose-first"><h1>見出し</h1><div class="article-body"><p>本文</p></div>'+
  '<div class="reader-credit"><a href="https://example.com/revised">出典</a></div></article>';
const current=articleWithMemo(original,url);
assert.equal(current.html,original);
assert(current.memo.includes("記事："+url));
let previous=current;
for(const suffix of ["first","second"]){
  const target=url.slice(0,-1)+"_rev_"+suffix+"/";
  const result=articleWithMemo(previous.html,url,target);
  assert.equal(result.memo,clippingPage(result.html,url));
  assert(result.memo.includes("旧版："+url+"\n改訂版："+target+"\n"));
  assert(result.html.includes('rel="canonical" href="'+target+'"'));
  assert(result.html.includes('property="og:url" content="'+target+'"'));
  assert(result.html.includes('class="revision-notice"><a href="'+target+'"'));
  assert.equal(result.html.match(/class="revision-notice"/g)?.length,1);
  assert.deepEqual(articleWithMemo(result.html,url,target),result);
  previous=result;
}
console.log("Public article archive retention and revision tests passed.");
