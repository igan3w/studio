/* Studio 6 | local human review. This module never sends a project, evidence, or a metric off-device. */
(() => {
  'use strict';
  const L = 'ora.studio.review.v1:';
  const manuals = {
    'PCW-3000':['https://cdn.shopify.com/s/files/1/0518/0869/8558/files/44-0270-R02-WEB.pdf?v=1789151932#page=19','사용설명서 19쪽'],
    'PCW-4000':['https://cdn.shopify.com/s/files/1/0518/0869/8558/files/44-0270-R02-WEB.pdf?v=1789151932#page=19','사용설명서 19쪽'],
    'PCW-3000LI':['https://cdn.shopify.com/s/files/1/0518/0869/8558/files/44-0188-R04.pdf?v=1791474739#page=17','사용설명서 17쪽'],
    'PCW-5000':['https://cdn.shopify.com/s/files/1/0478/1267/3695/files/44-0175-R03_WEB.pdf?v=1652704813#page=18','사용설명서 18쪽'],
    'PCW-5000HS':['https://cdn.shopify.com/s/files/1/0478/1267/3695/files/44-0175-R03_WEB.pdf?v=1652704813#page=18','사용설명서 18쪽'],
    'APW-6000':['https://www.portablewinch.com/products/apw6000-user-guide','제조사 설명서']
  };
  const allowed = {
    '자체 중량':['kg','g','lb'], '본체 중량':['kg','g','lb'], '최대 견인력':['kg','kgf','ton','t','톤','lb','lbs','kN','N'],
    '정격 견인력':['kg','kgf','ton','t','톤','lb','lbs','kN','N'], '복선 견인력':['kg','kgf','ton','t','톤','lb','lbs','kN','N'],
    '정격 인양 하중':['kg','kgf','ton','t','톤','lb','lbs','kN','N'], '최대 속도':['m/min','m/s','ft/min'],
    '공급 전압':['V'], '소비 전력':['W','kW'], '로프 직경':['mm','cm','in'], '로프 길이':['m','ft'],
    '폭':['mm','cm','m'], '길이':['mm','cm','m'], '높이':['mm','cm','m'], '배기량':['cc','cm³'], '소음':['dB(A)']
  };
  const byId = id => document.getElementById(id);
  const active = () => typeof curProduct !== 'undefined' && curProduct ? String(curProduct.code||'').trim() : '';
  const norm = s => String(s??'').normalize('NFC').replace(/\s+/g,' ').trim();
  const escaped = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const codeKey = (code,kind) => L + encodeURIComponent(code) + ':' + kind;
  const read = (code,kind) => {
    try { const v = JSON.parse(localStorage.getItem(codeKey(code,kind)) || 'null');return v && v.code===code ? v : null; }
    catch { return null; }
  };
  function write(code,kind,data) {
    const key=codeKey(code,kind), raw=JSON.stringify({...data,code});
    try {localStorage.setItem(key,raw);return localStorage.getItem(key)===raw;}
    catch {return false;}
  }
  // Change detector, not a cryptographic signature or a remote approval.
  function stamp(raw) {
    raw=String(raw);let a=0x811c9dc5,b=0x1505;
    for(let i=0;i<raw.length;i++){const c=raw.charCodeAt(i);a=Math.imul(a ^ c,16777619);b=Math.imul(b,33)^c;}
    return (a>>>0).toString(36)+'-'+(b>>>0).toString(36)+'-'+raw.length;
  }
  function validRow(code,row) {
    if (!row || !Object.hasOwn(allowed,row.label) || !allowed[row.label].includes(row.unit)) return false;
    if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(row.value)||row.value.length>15||Number(String(row.value).replaceAll(',',''))<=0) return false;
    if (![row.condition,row.source].every(x=>typeof x==='string' && x.length>=2 && x.length<=160 && !/[<>\u0000-\u001F]/.test(x)) || row.source.length<5) return false;
    if (Object.hasOwn(manuals,code) && /인양|양중|권상|수직/.test(row.label+' '+row.condition)) return false;
    if (/(미확인|추정|미정|나중에|모름|[?]{2,})/.test(row.condition+' '+row.source)) return false;
    return !!window.studioFacts?.verifiedRow?.(code,row);
  }
  function getFacts(code) {
    const f=read(code,'facts');
    if(!f||!f.reviewed||!Array.isArray(f.rows)||f.rows.length>12||!f.rows.every(r=>validRow(code,r)))return null;
    if (new Set(f.rows.map(r=>r.label)).size!==f.rows.length) return null;
    return f;
  }
  window.studioConfirmedFacts = code => getFacts(code)?.rows||[];
  window.studioFactRevision = code => {const f=getFacts(code);return f? f.at+':'+stamp(JSON.stringify(f.rows)):'';};
  const htmlOf = root => typeof getCleanExportHtml==='function' ? getCleanExportHtml(root.innerHTML,{rewriteAssets:false}) : root.innerHTML;
  function state(code, root) {
    const refs = {spec:window.studioFactRevision(code),photo:String(window.studioPhotoVersion?.(code)||''),kit:String(window.studioApprovalVersion?.(code)||'')};
    // Ignore the volatile edit counter only for equivalence; active captures still verify it.
    const html=htmlOf(root).replace(/\sdata-studio-revision="\d+"/g,'');
    const entries=[...root.querySelectorAll('img')].filter(n=>!n.closest('[data-ora-hidden="true"], [data-html2canvas-ignore="true"]'));
    const images=entries.map(i=>stamp(i.getAttribute('src')||''));
    const head=norm(root.querySelector('h1')?.textContent).slice(0,100);
    return {code,refs,images,head,hash:stamp(JSON.stringify([code,refs,images,html])),body:stamp(html)};
  }
  function checkRaw(code,root) {
    const issues=[];
    if(!code||code!==active()||!root||root!==byId('previewContainer'))return ['선택한 모델과 현재 편집본을 다시 확인해 주세요.'];
    if (window.oraVisualEditMode) issues.push('직접 편집을 완료한 뒤 검수해 주세요.');
    if (!root.querySelector('.ora-mp-root') || !norm(root.innerText)) issues.push('미리보기가 준비되지 않았습니다. 다시 불러오세요.');
    for(const [fn,label] of [['studioIdentityIssues','모델과 이력'],['studioFactIssues','제원과 용도'],['studioApprovalIssues','사진과 구성']]){
      try{const list=window[fn]?.(code,root);if(Array.isArray(list))issues.push(...list);else issues.push(label+' 검수를 불러오지 못했습니다. 새로고침해 주세요.');}
      catch{issues.push(label+' 검수를 마칠 수 없습니다. 새로고침해 주세요.');}
    }
    const rawFacts=read(code,'facts');
    if(rawFacts&&!getFacts(code)) issues.push('저장된 자료에 확인할 수 없는 값이 있습니다. 제원을 다시 확인해 주세요.');
    const photos=window.studioPhotoCheck?.(code);
    if (!photos || ['hero','plate','kit'].some(k=>photos[k]!=='present')) issues.push('대표·명판·구성 실물을 확인해 주세요. 촬영 전에는 검수본만 볼 수 있습니다.');
    const rootText=norm(root.innerText);
    if(!rootText.toUpperCase().includes(code.toUpperCase()))issues.push('구매자 화면에 현재 모델명이 없습니다.');
    if(Object.hasOwn(manuals,code) && !rootText.includes('사람이나 물건을 들어 올리는 용도로 사용할 수 없습니다.'))issues.push('제조사 안내에 따른 견인 전용 제한 문구가 필요합니다.');
    if(/(?:당일\s*(?:발송|배송|출고)|국내\s*유일|무조건\s*최저|평생\s*(?:수리|보증)|100\s*%\s*(?:무고장|보장|잠금)|세계\s*최고|무소음|[^\d.]0\s*dB|절대\s*끊어지지)/i.test(rootText))issues.push('보증·출고·소음 등 근거가 필요한 약속을 지우거나 원문을 다시 확인해 주세요.');
    const rows=[...root.querySelectorAll('img')].filter(i=>!i.closest('[data-ora-hidden="true"],[data-html2canvas-ignore="true"]'));
    if(rows.some(i=>!i.complete||!i.naturalWidth || !i.naturalHeight))issues.push('아직 열리지 않거나 불러오지 못한 사진이 있습니다.');
    if(rows.some(i=>i.closest('.ora-sec-poster') && window.studioPosterApproved?.(code,i)!==true))issues.push('추가한 통이미지의 문구·모델·사양이 미확인 상태입니다. 해당 블록을 숨기고 다시 검수하세요.');
    return [...new Set(issues.filter(Boolean).map(String))];
  }
  window.studioReleaseIssues=(code,root=byId('previewContainer'))=>{
    try{
      const problems=checkRaw(code,root);
      if (problems.length) return problems;
      const snap=state(code,root), final=read(code,'signoff');
      if(!final||final.hash!==snap.hash)return ['현재 시안은 아직 최종 검수 전입니다. 검수에서 변경점을 확인하고 승인하세요.'];
      return [];
    }catch{return ['검수 기록을 읽을 수 없습니다. 기기에 저장된 원본을 확인해 주세요.'];}
  };
  function refresh(code) {
    if(!code||active()!==code)return;
    if(typeof renderMasterpieceHtml==='function') renderMasterpieceHtml();
    if(typeof refreshOneMinQuote==='function') refreshOneMinQuote();
    if(typeof syncSpecEditorFromProduct==='function') syncSpecEditorFromProduct();
    const price=byId('calcPrice');if(price)price.value=window.studioRetailPrice?.(code)||'';
    if(typeof recalcMargin==='function')recalcMargin();
    for(const id of ['seoResultBox','viralKitTextarea','crmTextarea','complianceResultBox']){
      const el=byId(id);
      if(!el) continue;
      if(el.tagName==='TEXTAREA')el.value='';
      else el.textContent='수정한 모델을 기준으로 다시 확인하세요.';
    }
  }
  window.studioApprovalChanged=refresh;
  window.addEventListener('storage',event=>{
    const code=active();
    if(!code)return;
    if(event.key===null||event.key===codeKey(code,'facts')||event.key===codeKey(code,'signoff')){
      byId('officialQuoteModal')?.classList.add('hidden');
      byId('studio-review')?.close();refresh(code);
    }
  });
  let dlg;
  function makeDialog(code, title, body) {
    if(dlg)dlg.remove();
    dlg=document.createElement('dialog');dlg.id='studio-review';dlg.setAttribute('aria-labelledby','studio-review-title');
    dlg.innerHTML='<header class="rv-title"><div><small>검수 · '+escaped(code)+'</small><h2 id="studio-review-title">'+escaped(title)+'</h2></div><button type="button" class="rv-quiet" data-close aria-label="검수 창 닫기">닫기</button></header><div class="rv-body">'+body+'<p id="rv-message" role="alert" aria-live="polite"></p></div>';
    document.body.append(dlg);
    dlg.querySelector('[data-close]').onclick=()=>dlg.close();
    dlg.addEventListener('close',e=>e.currentTarget.remove(),{once:true});
    dlg.showModal();
    return dlg;
  }
  function tell(msg) {const out=byId('rv-message');if(out){out.textContent=msg;out.scrollIntoView({block:'nearest'});}else showToast(msg);}
  function checkActive(code) {if(active()!==code){tell('선택 모델이 바뀌었습니다. 닫고 현재 모델에서 다시 시작하세요.');return false;}return true;}
  function manualLink(code) {
    const ref=Object.hasOwn(manuals,code)&&manuals[code];
    return ref?'<a class="rv-doc" href="'+ref[0]+'" target="_blank" rel="noreferrer noopener">제조사 '+ref[1]+' ↗</a>':'';
  }
  const act=(key,label,variant='')=>'<button type="button" data-action="'+key+'" class="'+variant+'">'+escaped(label)+'</button>';
  function openFacts(code=active()) {
    if(!code||!checkActive(code))return;
    const existing=getFacts(code),prev=window.studioFactRevision(code);
    const panel=makeDialog(code,'제원 원문 대조',
      '<p class="rv-note">제조사 자료와 해당 모델의 명판을 확인한 항목만 입력하세요. 값·단위는 하나씩 분리합니다. 숫자를 추정하거나 계산해 넣지 않습니다. 근거 메모에는 고객 정보나 비밀 주소를 넣지 마세요.</p>'+manualLink(code)+
      '<div id="rv-rows"></div>'+act('add','+ 제원 한 줄 추가','rv-quiet')+
      '<label class="rv-check"><input type="checkbox" id="rv-verified"><span>해당 모델과 조건을 원자료에서 확인했습니다. 변경하면 기존 구성·최종 승인을 다시 확인합니다.</span></label>'+
      '<div class="rv-footer">'+act('back','검수로 돌아가기','rv-quiet')+act('save','확인한 값 적용','rv-primary')+'</div>');
    const rows=byId('rv-rows'),confirm=byId('rv-verified');
    function append(row={}) {
      if(rows.children.length>=12)return tell('한 모델에 최대 12행까지 담을 수 있습니다.');
      const field=document.createElement('fieldset');
      field.innerHTML='<div class="rv-field"><label>제원 항목<select data-key="label"></select></label><label>값<input type="text" inputmode="decimal" data-key="value" maxlength="15" placeholder="숫자 하나"></label><label>단위<select data-key="unit"></select></label></div><label>적용 조건<input data-key="condition" maxlength="100" placeholder="예: 부속품 제외 본체 기준"></label><label>근거 문서와 위치<input data-key="source" maxlength="160" placeholder="문서명·개정번호·페이지 또는 표 위치"></label><button type="button" class="rv-quiet" data-remove>이 행 제외</button>';
      const label=field.querySelector('[data-key=label]'),unit=field.querySelector('[data-key=unit]');
      for(const key of Object.keys(allowed))if(!(Object.hasOwn(manuals,code)&&/인양/.test(key)))label.add(new Option(key,key));
      if(row.label)label.value=row.label;
      const units=()=>{unit.replaceChildren(...(allowed[label.value]||[]).map(v=>new Option(v,v)));};
      units();label.onchange=units;
      for(const node of field.querySelectorAll('[data-key]'))if(row[node.dataset.key]!=null)node.value=row[node.dataset.key];
      field.querySelector('[data-remove]').onclick=()=>{field.remove();confirm.checked=false;};
      rows.appendChild(field);confirm.checked=false;
    }
    if(existing?.rows?.length)existing.rows.forEach(append);else append();
    rows.oninput=()=>{confirm.checked=false;};
    panel.querySelector('[data-action=add]').onclick=()=>append();
    panel.querySelector('[data-action=back]').onclick=()=>window.studioReview();
    panel.querySelector('[data-action=save]').onclick=()=>{
      if(!checkActive(code))return;
      if(!confirm.checked)return tell('원자료 대조 후 확인란을 선택해 주세요.');
      if(prev!==window.studioFactRevision(code))return tell('다른 창에서 제원이 바뀌었습니다. 새로 열어 주세요.');
      const input=[...rows.children].map(f=>Object.fromEntries([...f.querySelectorAll('[data-key]')].map(x=>[x.dataset.key,norm(x.value)])));
      if(!input.length&&!existing?.rows.length)return tell('추가할 제원 한 줄 이상을 입력하세요. 제원이 없다면 검수로 돌아가세요.');
      const invalid=input.findIndex(x=>!validRow(code,x));
      if(invalid>=0)return tell((invalid+1)+'번째 행을 확인하세요. 양수 하나와 단위, 조건, 문서와 위치가 모두 필요합니다.');
      if(new Set(input.map(x=>x.label)).size!==input.length)return tell('같은 항목이 두 번 있습니다. 다른 조건의 값을 한 제원으로 합치지 마세요.');
      if(!write(code,'facts',{at:new Date().toISOString(),reviewed:true,rows:input,previous:existing?.rows||[]}))return tell('기기에 저장하지 못했습니다. 기존 값을 확인하고 여유 공간을 확보하세요.');
      refresh(code);window.studioReview();
    };
  }
  window.studioOpenFacts=()=>openFacts(active());

  function metrics(code=active()) {
    const prior=read(code,'metrics')?.samples||[];
    const view=makeDialog(code,'결과 비교',
      '<p class="rv-note">직접 확인한 기간별 합계만 입력하세요. 이 브라우저에만 저장합니다. 방문자 추적이나 판매처 연동은 하지 않습니다. 방문수와 집계 기간이 다르면 단순 참고로만 보세요.</p>'+
      '<div class="rv-stats">'+[['date','기준일','date'],['minutes','제작 시간(분)'],['visits','상세 조회수'],['quotes','유효 견적 문의'],['repeats','같은 질문 수']].map(([k,t,typ])=>'<label>'+t+'<input id="rv-'+k+'" type="'+(typ||'number')+'" min="0" max="999999999" step="1"></label>').join('')+'</div>'+
      '<div class="rv-footer">'+act('back','검수로','rv-quiet')+act('save','집계 추가','rv-primary')+'</div>'+
      '<p class="rv-note">최근 12회 · 문의율은 유효 견적 문의 수 ÷ 상세 조회수입니다. 전후 변화가 편집 때문이라고 단정할 수 없습니다.</p>'+
      '<div class="rv-log">'+prior.slice().reverse().map(v=>'<div><strong>'+escaped(v.date)+'</strong> · '+escaped(v.minutes)+'분 · 반복 '+escaped(v.repeats)+'건<br>문의 '+escaped(v.quotes)+' / 조회 '+escaped(v.visits)+' · '+(v.visits>0?((v.quotes/v.visits)*100).toFixed(1)+'%':'조회 없음')+' · '+escaped(v.rev)+'</div>').join('')+'</div>');
    byId('rv-date').value=new Date().toLocaleDateString('sv-SE');
    view.querySelector('[data-action=back]').onclick=window.studioReview;
    view.querySelector('[data-action=save]').onclick=()=>{
      if(!checkActive(code))return;
      const selected=byId('rv-date').value;
      const fields=['minutes','visits','quotes','repeats'].map(k=>byId('rv-'+k));
      if(!selected||!fields.every(f=>f.value!==''&&f.checkValidity()))return tell('기준일과 0 이상의 정수를 입력하세요.');
      const [minutes,visits,quotes,repeats]=fields.map(f=>Number(f.value));
      if (quotes>visits) return tell('조회수 대비 유효 견적 수를 다시 확인해 주세요.');
      const rev=window.studioReleaseIssues?.(code)?.length?'승인 전':read(code,'signoff')?.hash?.slice(0,7)||'승인 전';
      const latest=read(code,'metrics')?.samples||[];
      if(!write(code,'metrics',{samples:[...latest,{date:selected,minutes,visits,quotes,repeats,rev}].slice(-12)}))return tell('저장되지 않았습니다. 브라우저 용량과 권한을 확인해 주세요.');
      metrics(code);
    };
  }
  function publicationText(code=active()){
    let usage=window.studioUsageText?.(code)||'';
    const facts=window.studioConfirmedFacts(code).map(x=>x.label+' : '+x.value+' '+x.unit+' ('+x.condition+')');
    const kit=(window.studioApprovedKitData?.(code)||[]).map(x=>'사진 '+x.photoNo+' · '+x.name+' · '+x.kind+' '+x.qty+' '+(x.unit||''));
    return [code,usage,...facts,window.studioApprovedOption?.(code),...kit,'오라테크 상담 1600-5157'].filter(Boolean).join('\n');
  }
  const photoRoles=['hero','plate','kit'];
  function previewThumb(img) {
    if(!img?.complete || !img?.naturalWidth || !img.naturalHeight)return '';
    try{
      const c=document.createElement('canvas');c.width=132;c.height=88;
      const cx=c.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,c.width,c.height);
      const scale=Math.min(c.width/img.naturalWidth,c.height/img.naturalHeight);
      const w=Math.round(img.naturalWidth*scale),h=Math.round(img.naturalHeight*scale);
      cx.drawImage(img,(c.width-w)/2,(c.height-h)/2,w,h);
      return c.toDataURL('image/jpeg',.66);
    }catch{return '';}
  }
  function compareData(root,code,thumbs){
    const facts=window.studioConfirmedFacts(code).map(row=>[row.label,[row.value,row.unit,row.condition].join(' ')]);
    const option=window.studioApprovedOption?.(code)||'';
    const kit=(window.studioApprovedKitData?.(code)||[]).map(x=>[String(x.photoNo),[x.name,x.qty+x.unit,x.kind].join(' · ')]);
    const photos=photoRoles.map(role=>{
      const img=root.querySelector('[data-studio-photo="'+role+'"]');
      return {key:img?stamp(img.getAttribute('src')||''):'',thumb:thumbs?previewThumb(img):''};
    });
    return {facts,option,kit,photos};
  }
  function diffHtml(approved,root,code){
    const prev=approved?.comparison;if(!prev)return '';
    const now=compareData(root,code,false), report=[];
    const change=(label,first,last)=>{
      if(first===last)return;
      report.push('<div><b>'+escaped(label)+'</b><div>'+escaped(first||'없음')+' → '+escaped(last||'없음')+'</div></div>');
    };
    for(const category of ['facts','kit']){
      if(!Array.isArray(prev[category]))continue;
      const a=new Map(prev[category]),b=new Map(now[category]);
      for(const key of new Set([...a.keys(),...b.keys()]))
        change(category==='kit'?'구성 사진 '+key:key,a.get(key),b.get(key));
    }
    change('판매 옵션',prev.option,now.option);
    const mini=(src,caption)=>typeof src==='string'&&/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(src)?
      '<img width="132" height="88" alt="'+caption+'" src="'+src+'">':'<span>'+caption+' 없음</span>';
    now.photos.forEach((p,i)=>{
      if(prev.photos?.[i]?.key===p.key)return;
      const image=root.querySelector('[data-studio-photo="'+photoRoles[i]+'"]');
      report.push('<div><b>'+['대표 사진','명판','구성 사진'][i]+'</b><div class="rv-compare">'+mini(prev.photos?.[i]?.thumb,'이전')+'<span>→</span>'+mini(previewThumb(image),'현재')+'</div></div>');
    });
    return report.length?'<details open><summary>직전 검수와 달라진 숫자·사진·구성</summary><div class="rv-log">'+report.join('')+'</div></details>':'';
  }
  window.studioReview = function(){
    const code=active(), root=byId('previewContainer');
    if(!code||!root)return showToast('검수할 모델을 먼저 선택하세요.');
    let issues,snap;
    try { issues=checkRaw(code,root);snap=state(code,root); }catch{issues=['검수 항목을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.'];snap={refs:{},images:[],head:'',hash:''};}
    const approved=read(code,'signoff');
    const rows=window.studioConfirmedFacts(code);
    const phrases=['대표 사진','명판','구성 사진'], checklist=window.studioPhotoCheck?.(code)||{};
    const photoList=['hero','plate','kit'].map((k,n)=>'<span class="rv-tag '+(checklist[k]==='present'?'rv-good':'')+'">'+phrases[n]+' '+(checklist[k]==='present'?'있음':checklist[k]==='pending'?'확인 필요':'필요')+'</span>').join(' ');
    const signed=!!approved && !!snap.hash && approved.hash===snap.hash && !issues.length;
    const changes=approved?['spec','photo','kit'].map((k,i)=>(approved.refs?.[k]!==snap.refs[k]?['제원','실물 사진','판매 구성'][i]:'')).concat(approved.body!==snap.body?'본문·배치':'',JSON.stringify(approved.images)!==JSON.stringify(snap.images)?'출력 이미지':'').filter(Boolean):[];
    const title=signed?'검수한 시안입니다':issues.length?'먼저 확인할 '+issues.length+'가지':'마지막 확인만 남았습니다';
    const differences=diffHtml(approved,root,code);
    const panel=makeDialog(code,title,
      '<div class="rv-box '+(signed?'rv-ok':'')+'"><strong>'+escaped(snap.head||code)+'</strong><p class="rv-note">'+(signed?'검수 후 변경이 없습니다. 실제 파일 미리보기에서 한 번 더 확인하세요.':(approved?'이전 승인본과 다른 항목: '+escaped(changes.join(', ')||'없음'):'변경사항은 이 브라우저의 모델별 검수 기록과 대조됩니다.'))+'</p>'+
      (issues.length?'<ul>'+issues.map(i=>'<li>'+escaped(i)+'</li>').join('')+'</ul>':'')+'</div>'+
      differences+'<section><h3>1. 제조사 제원과 용도</h3>'+
      (manualLink(code)||'')+(Object.hasOwn(manuals,code)?'<p class="rv-note">견인 전용 모델입니다. 인양 문구를 넣지 마세요.</p>':'')+
      (rows.length?'<div class="rv-log">'+rows.map(x=>'<div><b>'+escaped(x.label)+' · '+escaped(x.value+' '+x.unit)+'</b> '+escaped(x.condition)+'<br><small>'+escaped(x.source)+'</small></div>').join('')+'</div>':'<p class="rv-note">확인된 제원이 없습니다. 추정치를 만들지 않고 생략합니다.</p>')+
      act('facts','원문과 대조 · '+rows.length+'행','rv-quiet')+'</section>'+
      '<section><h3>2. 구매자가 받는 구성</h3><p class="rv-note">옵션 초안 적용 → 명판·구성 사진 확인 → 옵션 승인. 같은 모델이라도 옵션 이름을 구별하세요.</p><div class="rv-tags">'+photoList+'</div><div class="rv-actions">'+act('kit','옵션 초안·승인','rv-quiet')+act('photos','촬영 목록과 실물','rv-quiet')+'</div></section>'+
      '<section><h3>3. 실제 파일 검수</h3><p class="rv-note">확인 전에도 검수 화면을 볼 수 있습니다. 360·390·430px로 글자와 사진을 확인하세요. 최종 확인 후에만 파일을 내보낼 수 있습니다.</p>'+
      '<div class="rv-actions">'+act('jpg','JPG 미리보기','rv-quiet')+act('zip','분할 ZIP 검수','rv-quiet')+'</div></section>'+
      '<details><summary>스마트에디터 ONE에 넣을 텍스트</summary><p class="rv-note">사진 안의 작은 글씨 대신 중요한 제원과 구성은 직접 텍스트로 붙여넣으세요. HTML 입력과 혼용하지 마세요. <a href="https://help.sell.smartstore.naver.com/faq/content.help?faqId=3923" target="_blank" rel="noopener noreferrer">네이버 안내 ↗</a></p><pre>'+escaped(publicationText(code))+'</pre>'+act('copy','확인한 텍스트 복사','rv-quiet')+'</details>'+
      '<details><summary>성과 기록 · 로컬 전용</summary><p class="rv-note">개인정보 없이 작업 시간, 반복 문의와 견적 문의율을 비교합니다.</p>'+act('metrics','기록 열기','rv-quiet')+'</details>'+
      (signed?'<p class="rv-note">확인 시각 '+escaped(new Date(approved.at).toLocaleString('ko-KR'))+' · '+escaped(approved.hash.slice(0,8))+'</p>':issues.length?'':'<label class="rv-check"><input type="checkbox" id="rv-final"><span>실물·제원·구성·문구를 대조했습니다. 현재 시안과 소형 비교 사진을 기기에 보관합니다. 실제 게시 승인은 아닙니다.</span></label>')+
      '<div class="rv-footer">'+act('again','다시 점검','rv-quiet')+(signed?act('jpg','파일로 확인','rv-primary'):issues.length?'':act('approve','현재 시안 승인','rv-primary'))+'</div>');
    const invoke=(fn,...args)=>{if(typeof window[fn]!=='function')return tell('기능을 불러오지 못했습니다. 새로고침해 주세요.');panel.close();window[fn](...args);};
    panel.querySelectorAll('[data-action]').forEach(b=>b.onclick=async()=>{
      if(!checkActive(code))return;
      switch(b.dataset.action){
        case 'facts':return openFacts(code);
        case 'again':return window.studioReview();
        case 'photos':if(typeof window.studioOpenPhotos==='function')return invoke('studioOpenPhotos',code);
          panel.close();switchLeftTab(2);return;
        case 'kit':return invoke('studioOpenApproval');
        case 'jpg':case 'zip':return invoke('openStudioFileProof',b.dataset.action);
        case 'metrics':return metrics(code);
        case 'copy':{
          const list=window.studioReleaseIssues(code,root);
          if(list.length)return tell(list[0]);
          try{await navigator.clipboard.writeText(publicationText(code));tell('스마트에디터용 텍스트를 복사했습니다.');}catch{tell('브라우저에서 복사를 허용하지 않았습니다.');}return;
        }
        case 'approve':{
          if(!byId('rv-final')?.checked)return tell('현재 시안을 대조한 뒤 확인란을 선택하세요.');
          let current;
          try{current=state(code,root);if(current.hash!==snap.hash||checkRaw(code,root).length)return tell('검수 중 내용이 바뀌었습니다. 다시 점검하세요.');}catch{return tell('현재 시안을 대조하지 못했습니다.');}
          if(!write(code,'signoff',{at:new Date().toISOString(),...current,comparison:compareData(root,code,true)}))return tell('검수 기록을 저장하지 못했습니다. 기기 여유 공간을 확인해 주세요.');
          return window.studioReview();
        }
      }
    });
  };
  window.studioBuyerText=publicationText;
  window.studioEvidenceLink=manualLink;
  window.studioClipSafe=async(code,value)=>{
    const blocked=window.studioReleaseIssues(code);
    if(blocked.length)return showToast('검수 필요 · '+blocked[0]);
    try{await navigator.clipboard.writeText(value);showToast('확인한 내용을 복사했습니다.');}catch{showToast('복사하지 못했습니다. 브라우저 권한을 확인해 주세요.');}
  };
  window.addEventListener('DOMContentLoaded',()=>{
    const host=byId('studioPreviewToolbar')?.querySelector('span');
    if(!host||byId('studio-review-open'))return;
    const button=document.createElement('button');
    button.id='studio-review-open';button.type='button';button.textContent='제원·구성 검수';button.onclick=window.studioReview;
    const target=byId('btnToggleVisualEdit');host.insertBefore(button,target?.parentNode===host?target:host.firstChild);
  });
})();
