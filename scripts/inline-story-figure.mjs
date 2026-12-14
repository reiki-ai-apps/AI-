// Offline editorial figures. Never impersonate a product UI or a licensed photograph.
import {createHash} from 'node:crypto';
const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const groups=[
 [/調査|回答|アンケート/,'調査','M12 38h8V26h-8zm14 0h8V16h-8zm14 0h8V6h-8z'],
 [/サンドボックス|安全実行|保護|セキュリティ/,'保護','M30 5 50 13v14c0 12-11 19-20 23-9-4-20-11-20-23V13z'],
 [/動画|映像|音声/,'メディア','M9 9h44v36H9zm16 8v20l16-10z'],
 [/デザイン|画像|描画/,'制作','M5 40 18 22l9 10 10-20 19 28z'],
 [/開発|コード|API|モデル/,'開発','M20 9 4 26l16 17 5-5-12-12 12-12zm19 0-5 5 12 12-12 12 5 5 16-17z'],
 [/料金|コスト|投資|費用/,'コスト','M7 35h12v12H7zm17-12h12v24H24zm17-14h12v38H41z']
];
const specifics={
 article_0cb30114c7f8c7eada0b:['調査対象','490,074人','180か国から寄せられたAIへの期待を分析','https://institute.anthropic.com/your-thoughts-on-ai/analysis/'],
 article_880675788118eb74a6e7:['Claude Code 本体','読み取り専用','macOS・Linux のサンドボックス内での変更','https://code.claude.com/docs/en/changelog']
};
export function figure(it){
 const title=String(it.title||'').trim(),summary=String(it.change_summary||it.raw_excerpt||title).trim();
 if(!title)throw Error('Missing headline for editorial figure');
 const [,theme,icon]=groups.find(([r])=>r.test(title))||[null,'ニュース','M8 9h44v39H8zm7 8v6h29v-6zm0 12v3h23v-3zm0 8v3h18v-3z'];
 const custom=specifics[it.article_id],subject=custom?.[0]||String(it.primary_entity||it.source_name||'注目記事').slice(0,30);
 const body=custom?.[1]||summary, chars=Array.from(body), lineSize=custom?20:22, lines=[];
 for(let i=0;i<Math.min(chars.length,lineSize*3);i+=lineSize)lines.push(chars.slice(i,i+lineSize).join(''));
 if(chars.length>lineSize*3)lines[2]=lines[2].slice(0,-1)+'…';
 const detail=custom?.[2]||'記事の要点 ｜ '+theme;
 const color=['#094c59','#324467','#633c52','#345343'][createHash('sha256').update(it.article_id).digest()[0]%4];
 const alt=[subject,body,detail].join('：');
 return {alt,source:custom?.[3]||it.source_url,svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450"><title>'+esc(alt)+'</title><rect width="800" height="450" fill="'+color+'"/><g fill="#a9e8d8" fill-rule="evenodd" transform="translate(48 50) scale(1.6)"><path d="'+icon+'"/></g><g fill="white" font-family="system-ui,sans-serif"><text x="166" y="110" font-size="32">'+esc(subject)+'</text>'+lines.map((line,i)=>'<text x="54" y="'+(213+i*49)+'" font-size="'+(custom?58:30)+'" font-weight="700">'+esc(line)+'</text>').join('')+'<path d="M54 347h692" stroke="#97baba"/><text x="54" y="398" font-size="23">'+esc(detail)+'</text></g></svg>'};
}
