import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {articleParagraphs,upgradeArchivedReader,escapeHtml,readingPage} from './article-reader.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),base='https://reiki-ai-apps.github.io/AI-/';
const data=new Map(JSON.parse(fs.readFileSync(path.join(root,'data.json'))).map(i=>[i.article_id,i]));
const directories=fs.readdirSync(path.join(root,'articles'),{withFileTypes:true}).filter(d=>d.isDirectory());
assert(directories.length>=data.size&&data.size>0);
for(const {name} of directories){
  const html=fs.readFileSync(path.join(root,'articles',name,'index.html'),'utf8'),body=html.split('</head>')[1];
  const match=body.match(/<article class="hero" data-reader="prose-first"><h1>[^<]+<\/h1>\s*<div class="article-body" itemprop="articleBody">([\s\S]*?)<\/div>/u);
  assert(match&&/^<p>[^<]/u.test(match[1]),'missing visible, immediate prose: '+name);
  assert.doesNotMatch(body,/<details|<summary|やさしい要約で確認|やさしい解説を読む/u,name);
  assert.doesNotMatch(match[1],/<a |<button|<img|\bhidden\b|style=/u,name);
  assert(body.indexOf('<footer class="reader-sources">')>body.indexOf(match[1]),'sources must follow prose: '+name);
  if(body.includes('<figure'))assert(body.indexOf('<figure')>body.indexOf(match[1]),name);
  assert.match(body,/<footer class="reader-sources">[\s\S]*?<a [^>]*href="https?:\/\//u,'no working source link: '+name);
  assert(html.includes('rel="canonical"')&&html.includes('application/ld+json')&&html.includes(base+'archive/'),name);
  const item=data.get(name);
  if(item){for(const p of articleParagraphs(item))assert(match[1].includes('<p>'+escapeHtml(p)+'</p>'),name);}
  assert.equal(upgradeArchivedReader(html),html,'archive pass not idempotent: '+name);
}
const sparse=articleParagraphs({title:'見出し',detail:'',change_summary:'確認されたこと。'});
assert.deepEqual(sparse,['確認されたこと。']);
assert.throws(()=>readingPage({title:'空の記事',body:''}));
console.log('Headline → full inline copy → sources: '+directories.length+' article URLs, including retained revisions.');
