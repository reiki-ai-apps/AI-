// Every graphic must encode a relationship. Never rasterize the summary as a substitute.
const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const word=(x,y,s,size=25,color='#152c37')=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+size+'" font-weight="700" fill="'+color+'">'+xml(s)+'</text>';
const rect=(x,y,w,h,fill,rx=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"/>';
const wrap=(alt,source,art)=>({alt,source,svg:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240" font-family="system-ui,sans-serif"><title>'+xml(alt)+'</title>'+art+'</svg>'});
export function figure(it){
 const id=it.article_id;
 if(id==='article_418c3536618690cdcc3a'){
  const alt='中国の非公式市場で報じられたB300サーバー1台の価格。5月の高値210万ドルに対し、12月の提示額は最大270万ドル。成約価格ではない。';
  return wrap(alt,'https://www.bloomberg.com/news/articles/2026-12-10/nvidia-chip-prices-jump-30-in-china-black-market-after-us-curbs',rect(0,0,320,240,'#fcf3e3')+word(160,33,'サーバー1台・万ドル',23)+rect(47,110,80,80,'#bcac97')+rect(188,87,80,103,'#ba4726')+word(87,99,'210',34)+word(228,75,'270',43,'#a33318')+rect(24,190,272,3,'#423e34')+word(87,222,'5月高値',23)+word(228,222,'12月提示',23));
 }
 if(id==='article_880675788118eb74a6e7'){
  const alt='Claude Codeのサンドボックス内では、本体ファイルを読み取れるが書き換えられない。macOS・Linuxでの変更。';
  return wrap(alt,'https://github.com/anthropics/claude-code/releases/tag/v2.1.346',rect(0,0,320,240,'#edf4f7')+word(160,35,'Claude Code 本体',29)
   +'<g stroke="#1b3747" stroke-width="6" stroke-linejoin="round"><path d="M29 84h41l11 11h51v66H29z" fill="#a9c2d1"/><path d="M182 84h41l11 11h51v66H182z" fill="#a9c2d1"/></g>'
   +'<path d="M52 126q28-30 57 0-29 30-57 0" fill="white"/><circle cx="80" cy="126" r="10" fill="#245e68"/><path d="m209 137 4-15 29-29 11 10-30 29z" fill="#475663"/><circle cx="247" cy="150" r="22" fill="#bc4336"/><path d="m233 150h28" stroke="white" stroke-width="7"/>'
   +word(80,205,'読む ○',28)+word(237,205,'書換 ×',28,'#943526'));
 }
 if(id==='article_0cb30114c7f8c7eada0b'){
  const alt='Anthropicへの要望で、高所得国の回答者の38％が安全性を挙げた。100点のうち色の濃い38点で示す。世界全体や日本だけの割合ではない。';
  let dots='';for(let i=0;i<100;i++)dots+='<circle cx="'+(21+i%10*15)+'" cy="'+(57+Math.floor(i/10)*15)+'" r="5.8" fill="'+(i<38?'#147b68':'#c7d9d4')+'"/>';
  return wrap(alt,'https://institute.anthropic.com/your-thoughts-on-ai/',rect(0,0,320,240,'#f3f8f4')+word(160,31,'高所得国の回答',26)+dots+word(231,124,'38%',49,'#126b59')+word(231,159,'安全性',28)+word(160,224,'100人あたりの割合',21));
 }
 // A like-for-like percentage change with explicit units can be drawn without guessing.
 const match=String(it.change_summary||'').match(/([^、。]{2,10}(?:率|割合))(?:が|は)(\d{1,3}(?:\.\d+)?)[%％]から(\d{1,3}(?:\.\d+)?)[%％]/);
 if(!match||!/^https:\/\//.test(it.source_url||''))return null;
 const [,metric,a,b]=match;if(+a>100||+b>100||+a===+b)return null;
 return wrap(match[0],it.source_url,rect(0,0,320,240,'#f4f7f9')+word(160,37,metric,24)+[a,b].map((v,i)=>word(47,92+i*76,i?'変更後':'変更前',19)+rect(94,61+i*76,185,28,'#d8e2e5')+rect(94,61+i*76,1.85*v,28,i?'#187f75':'#758a95')+word(180,117+i*76,v+'%',25)).join(''));
}
