const names=new Intl.DisplayNames('zh-CN',{type:'language',fallback:'none'});
const aliases={iw:'he',in:'id',jw:'jv',mo:'ro',tl:'fil'};

function languageCode(value){
  const base=typeof value==='string'&&value.trim().toLowerCase().match(/^([a-z]{2,3})(?:-[a-z0-9]{2,8})*$/)?.[1];
  if(!base||['und','zxx','mul','mis'].includes(base))return '';
  const code=Object.hasOwn(aliases,base)?aliases[base]:base;
  return names.of(code)?code:'';
}

function cleanText(value){
  return String(value||'').normalize('NFKC')
    .replace(/(?:https?:\/\/|www\.)\S+|\S+@[\w.-]+\.\w+/gi,' ')
    .replace(/[@#][\p{L}\p{M}\p{N}_.-]+/gu,' ')
    .replace(/[^\p{L}\p{M}\s]/gu,' ')
    .trim().replace(/\s+/g,' ').slice(0,600);
}

async function textEvidence(text,detect){
  const letters=text.match(/\p{L}/gu)?.length||0;
  const compactScript=text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/gu)?.length||0;
  if(letters<8&&compactScript<4)return null;
  const result=await detect(text).catch(()=>null);
  const top=result?.languages?.[0],code=languageCode(top?.language);
  if(!result?.isReliable||!code||!(top.percentage>=70))return null;
  return {code,share:top.percentage,substantial:(letters>=24&&text.split(' ').length>=4)||compactScript>=12};
}

export async function detectCreatorLanguage(row,detect=async text=>globalThis.chrome.i18n.detectLanguage(text)){
  const recent=[...(row.videos||[])].sort((a,b)=>(b.createdAt??0)-(a.createdAt??0));
  const samples=[],seen=new Set(),seenText=new Set(),shortTexts=new Set();
  for(const work of recent){
    if(!work.id||seen.has(work.id)||work.statExclusion==='members_only')continue;
    seen.add(work.id);
    const title=cleanText(work.title),description=cleanText(work.description);
    const signature=[title,description].filter(Boolean).join(' ').toLowerCase();
    if(signature&&seenText.has(signature))continue;
    if(signature)seenText.add(signature);
    const fromTitle=await textEvidence(title,detect);
    const fromDescription=fromTitle?.substantial||title===description?null:await textEvidence(description,detect);
    const original=languageCode(work.originalLanguage);
    const evidence=fromTitle?.substantial?fromTitle:fromDescription?.substantial?fromDescription:
      original?{code:original,substantial:true}:fromTitle||fromDescription;
    if(evidence)samples.push(evidence);
    const combinedText=title.length>=description.length?title:description;
    if(!evidence?.substantial&&combinedText&&shortTexts.size<10)shortTexts.add(combinedText.slice(0,120));
    if(samples.length===10)break;
  }

  const counts=new Map();
  for(const {code} of samples)counts.set(code,(counts.get(code)||0)+1);
  const [first,second,third]=[...counts].sort((a,b)=>b[1]-a[1]);
  if(second&&second[1]>=2&&second[1]/samples.length>=.3&&second[1]>(third?.[1]||0)){
    return [first,second].map(([code])=>names.of(code)).join(' / ');
  }
  if(first?.[1]>=2&&first[1]/samples.length>=.7)return names.of(first[0]);
  if(counts.size>1)return '';
  if(samples[0]?.substantial)return names.of(samples[0].code);
  if(shortTexts.size>=2){
    const combined=await textEvidence([...shortTexts].join(' '),detect);
    if(combined?.substantial&&combined.share>=90&&(!first||first[0]===combined.code))return names.of(combined.code);
  }
  const bio=await textEvidence(cleanText(row.profile?.bio),detect);
  if(bio&&((bio.substantial&&samples.length===0)||bio.code===first?.[0]))return names.of(bio.code);
  return '';
}
