'use strict';
for(const button of document.querySelectorAll('[data-copy]')){
  const example=document.getElementById(button.dataset.copy),status=button.nextElementSibling;
  if(!example)continue;button.hidden=false;
  button.addEventListener('click',async()=>{
    const value=example instanceof HTMLTextAreaElement?example.value:example.textContent;
    try{await navigator.clipboard.writeText(value.trim());status.textContent='コピーしました。';}
    catch{if(example instanceof HTMLTextAreaElement){example.focus();example.select();}else{const range=document.createRange();range.selectNodeContents(example);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);}status.textContent='文章を選択しました。端末のコピー操作で使えます。';}
  });
}
const form=document.querySelector('[data-price]');
if(form){
  const before=form.elements.before,after=form.elements.after,out=form.querySelector('output');
  const fmt=new Intl.NumberFormat('ja-JP',{maximumFractionDigits:2});
  const update=()=>{
    const a=before.valueAsNumber,b=after.valueAsNumber;
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0){out.textContent='0以上の金額を二つ入力してください。';return;}
    const d=b-a,pct=Math.abs(d)/a*100;
    out.textContent='差額：'+(d>0?'+':'')+fmt.format(d)+' ／ '+(a===0?'変更前が0のため変化率は計算できません':!d?'変化なし（0%）':fmt.format(pct)+'%'+(d>0?'増':'減'));
  };
  if(location.hash==='#b300'){before.value='210';after.value='270';}
  form.hidden=false;form.addEventListener('submit',e=>e.preventDefault());form.addEventListener('input',update);update();
}
