/* ORA Studio · author controls, browser previews and verified supplemental media.
   Browser-local photos are optional and never inferred from filename or stock. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const current=()=>typeof curProduct!=='undefined'&&curProduct||{};
  const sku=()=>String(current().code||'');
  const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pulling=new Set(['PCW-3000','PCW-4000','PCW-3000LI','PCW-5000','PCW-5000HS','APW-6000']);
  const roles={hero:'본체 정면',plate:'명판 확대',kit:'선택 옵션 구성품'};
  const key=code=>'ora:photo-proof:v1:'+encodeURIComponent(code);
  const evidence=new Map();
  const assetPaths={
    'PCW-5000':'ora_assets/PCW5000-Collection.jpg','PCW-3000':'ora_assets/PCW3000-Collection.jpg',
    'PCW-4000':'ora_assets/PCW4000-Collection.jpg','PCW-3000LI':'ora_assets/PCW3000Li-Collection.jpg',
    'PCW-4500':'ora_assets/PCW4500-Collection.jpg','APW-6000':'ora_assets/apw6000_main_prod.jpg',
    'DU-200':'ora_assets/DU-200.jpg','DU-250':'ora_assets/DU-250.jpg','DU-300A':'ora_assets/DU-300A.jpg',
    'KD-100':'ora_assets/KD-100.jpg','CP-200':'ora_assets/CP-200.jpg',
    'VF-150':'ora_assets/docma_vf150_main.jpg','VF-80':'ora_assets/docma_vf80_bolt.jpg'
  };
  const photoUrl=raw=>/^(?:ora_assets\/[\w./-]+\.(?:jpe?g|png|webp)|https:\/\/[^\s<>"']+|data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=]+)$/i.test(String(raw||'')) ? String(raw) : '';
  // Keep confirmations browser-local and bind each to the decoded file, SKU,
  // role and (for kits only) selected option. The checkout gate is independent.
  const originals=new WeakMap(),uploads=new WeakMap(),manual=new WeakSet();
  const activeOption=code=>String(typeof window.studioPendingOption==='function'?window.studioPendingOption(code):'').trim();
  function print(raw){
    let h=2166136261,j=5381;
    for(let i=0;i<raw.length;i++){const x=raw.charCodeAt(i);h=Math.imul(h^x,16777619);j=Math.imul(j,33)^x}
    return [raw.length,h>>>0,j>>>0].join('.');
  }
  const binding=(code,role,opt,url)=>[code,role,opt,print(url)].join('|');
  const readSet=code=>{
    if(evidence.has(code))return evidence.get(code);
    let stored;
    try{stored=JSON.parse(localStorage.getItem(key(code))||'null')}catch(_){}
    const valid=(p,role)=>p&&p.code===code&&p.role===role&&typeof p.revision==='string'&&typeof p.option==='string'&&
      /^data:image\/(?:jpeg|png);base64,/i.test(p.url)&&photoUrl(p.url)&&p.binding===binding(code,role,p.option,p.url);
    const out={kits:[]};
    for(const role of ['hero','plate'])if(valid(stored?.[role],role))out[role]=stored[role];
    if(Array.isArray(stored?.kits))out.kits=stored.kits.filter(p=>valid(p,'kit')&&p.option);
    evidence.set(code,out);return out;
  };
  window.addEventListener('storage',e=>{
    if(!e.key)evidence.clear();
    else for(const code of evidence.keys())if(e.key===key(code))evidence.delete(code);
  });
  const selectedPics=(code,option=activeOption(code))=>{
    const pics=readSet(code);
    return {hero:pics.hero,plate:pics.plate,kit:pics.kits.find(x=>x.option===option)};
  };
  window.studioPhotoVersion=code=>{
    const option=activeOption(code),pics=selectedPics(code,option);
    const src=code===sku()?source(current()):'';
    return JSON.stringify([code,option,src===pics.hero?.url?'upload':print(src),
      pics.hero?.revision||'-',pics.plate?.revision||'-',pics.kit?.revision||'-']);
  };
  // An asset selected by the editor is only a candidate; final sign-off is separate.
  window.studioPhotoCheck=function(code=sku()){
    const paper=$('previewContainer')?.querySelector('.ora-mp-root');
    const match=!!paper&&code===sku()&&!paper.closest('[data-ora-hidden=true]');
    const state={hero:'missing',plate:'missing',kit:'missing',missing:[],pending:[]};
    const pics=selectedPics(code);
    for(const role of Object.keys(roles)){
      const im=match&&paper.querySelector(role==='hero'?'.ora-hero-img':'img[data-studio-photo="'+role+'"]');
      if(im&&!im.closest('[data-ora-hidden=true]')&&im.getAttribute('src')){
        if(!im.complete)state[role]='pending';
        else if(im.naturalWidth>0&&im.naturalHeight>0){
          const src=im.getAttribute('src');
          const known=role==='hero'?(source(current())===src&&(assetPaths[code]===src||pics.hero?.url===src)):pics[role]?.url===src;
          state[role]=known?'present':'pending';
        }
      }
      if(!im&&role!=='hero'&&pics[role])state[role]='pending';
      if(state[role]!=='present')state[state[role]].push(role);
    }
    state.ready=!state.missing.length&&!state.pending.length;
    return state;
  };
  const photoText=state=>[
    state.missing.length?'촬영·등록 필요: '+state.missing.map(k=>roles[k]).join(' · '):'',
    state.pending.length?'원본·옵션 확인 필요: '+state.pending.map(k=>roles[k]).join(' · '):''
  ].filter(Boolean).join(' / ')||'사진 3종 등록 · 모델과 구성은 별도 검수';
  window.studioPhotoText=photoText;
  function photoNote(){
    const code=sku();if(!code)return;
    const s=window.studioPhotoCheck(code);
    const field=$('wsPhotoStatus');
    if(field){field.textContent=photoText(s);field.title=field.textContent;}
    const skuLabel=$('wsDockSku');if(skuLabel)skuLabel.textContent=code;
    const b=$('wsPhotoButton');
    if(b){b.textContent='사진 '+(3-s.missing.length-s.pending.length)+'/3';b.title=photoText(s);}
  }
  function source(p){
    const raw=p.images?.mainClear||'',verified=readSet(p.code).hero;
    const useVerified=verified&&!manual.has(p)&&(!raw||raw===p.images?.collection||raw===assetPaths[p.code]);
    const src=photoUrl(useVerified?verified.url:raw);
    if(!src||typeof isBannedOrTextImage==='function'&&isBannedOrTextImage(src)||typeof isImageAllowedForModel==='function'&&!isImageAllowedForModel(src,p.code))return '';
    const exact=assetPaths[p.code];
    if(Object.keys(assetPaths).some(c=>assetPaths[c]===src&&c!==p.code)) return '';
    if(/^ora_assets\//.test(src)&&src!==exact&&(/(?:_dim|diagram|kit_|banner|_logo|duke_cp_hydraulic|duke_cwg_main|pcw-?\d{4}(?:li|hs)?\.(?:jpe?g|png))/i.test(src)))return '';
    return src;
  }
  const category=code=>({
    'PCW-5000':'휴대용 엔진윈치','PCW-4000':'휴대용 엔진윈치','PCW-3000':'휴대용 엔진윈치','PCW-5000HS':'휴대용 엔진윈치',
    'PCW-3000LI':'배터리 윈치','APW-6000':'배터리 윈치'
  })[code]||'';
  function sectionPhoto(code,src,role,alt){
    if(!src)return '';
    return '<figure style="margin:0;padding:0;background:#fff;color:#334155;"><img class="'+(role==='hero'?'ora-hero-img':'ws-detail-photo')+'" data-studio-photo="'+role+'" src="'+safe(src)+'" alt="'+safe(code+' '+alt)+'" style="display:block;max-width:100%;width:auto;height:auto;max-height:'+(role==='hero'?500:320)+'px;margin:0 auto">'+(role==='hero'?'':'<figcaption style="text-align:center;font-size:inherit;padding:12px 0">'+safe(alt)+'</figcaption>')+'</figure>';
  }
  window.studioComposeBuyerPage=function(html,p,density,skin){
    if(!p?.code)return html.replace('<!--STUDIO_BUYER-->','').replace('<!--STUDIO_CONTACT-->','');
    const code=String(p.code),escaped=safe(code),hero=source(p);
    const option=activeOption(code),photos=selectedPics(code,option);
    const hasKit=!!option&&photos.kit?.option===option;
    const kit=window.studioApprovedKit?.(code)||'';
    const intro=window.studioUsageText?.(code)||(pulling.has(code)?'견인 전용입니다. 사람이나 물건을 들어 올리는 용도로 사용할 수 없습니다.':'');
    const userTitle=window.studioSafeCopy?.(p._studioHeading || (p._aiGenerated ? p.tagline : ''),code) || '';
    const headline=safe((userTitle||'').split(code).join('').trim()||category(code));
    const head=escaped+(headline?' '+headline:'');
    const compact=density==='compact';
    const accent=skin==='minimal'?'#fff':skin==='editorial'?'#eff6ff':skin==='titanium'?'#102035':skin==='g2b'?'#0a3543':'#093268';
    const pale=['editorial','minimal'].includes(skin);
    const ink=pale?'#0b2d57':'#fff',muted=pale?'#275889':'#bcdcff';
    const legible='<style>.ora-mp-root .ws-read {font-size:26px;line-height:1.6;letter-spacing:-.025em;word-break:keep-all;overflow-wrap:anywhere}.ora-mp-root .ws-read h1{font-size:44px;line-height:1.15;margin:12px 0 20px;font-weight:850;letter-spacing:-.045em}.ora-mp-root .ws-read h2{font-size:34px;line-height:1.28;margin:0 0 12px;font-weight:800}.ora-mp-root .ws-pad{padding:36px 42px}.ora-mp-root .ws-read p{font-size:inherit;line-height:inherit;margin:0}.ora-mp-root [data-studio-kit-slot] table{max-width:100%;table-layout:fixed;word-break:break-word}.ora-mp-root [data-studio-kit-slot] img{height:auto;max-width:100%}@container oramp (max-width: 520px){.ora-mp-root .ws-read{font-size:16px;line-height:1.55}.ora-mp-root .ws-read h1{font-size:28px;margin:9px 0 12px}.ora-mp-root .ws-read h2{font-size:22px}.ora-mp-root .ws-pad{padding:20px}.ora-mp-root .ws-read .ws-detail-photo{max-height:210px!important}.ora-mp-root .ws-read .ora-hero-img{max-height:275px!important}}</style>';
    const view=legible+
      '<div class="ws-read" data-studio-section="cover" style="background:white;color:#163661;text-align:left;">'+
      '<div class="ws-pad" style="background:'+accent+';color:'+ink+'"><div style="font-size:.8em;line-height:1.4;color:'+muted+';font-weight:800;letter-spacing:.13em">ORATECH</div>'+
      '<h1>'+head+'</h1>'+(intro?'<div data-studio-usage style="font-weight:650;max-width:32em">'+safe(intro)+'</div>':'')+'</div>'+
      (hero?'<div style="padding:12px 16px;">'+sectionPhoto(code,hero,'hero','제품 이미지')+'</div>':'')+
      (photos.plate?'<div style="padding:12px 16px;">'+sectionPhoto(code,photos.plate.url,'plate','제품 명판')+'</div>':'')+'</div>'+
      '<div class="ws-read" data-studio-section="package" style="text-align:left;background:#f0f6fc;color:#0a305f">'+
      '<div data-studio-kit-slot data-studio-locked>'+(kit||'')+'</div>'+
      (!kit?'<div class="ws-pad" data-ws-option-query data-studio-locked><h2>무엇이 포함되나요?</h2><p>주문하실 옵션을 알려주시면 기본 구성품과 별매 품목을 구분해 안내해 드립니다.</p></div>':'')+
      (hasKit?sectionPhoto(code,photos.kit.url,'kit',option+' 구성품'):'')+'</div>';
    const toggles=window.oraSectionToggles||{};
    const orderNotes={
      roi_battle:'모델명과 판매 옵션을 대조하고 기본 구성품과 별매 품목을 구분해 주세요.',
      pulley_action:'제원을 비교할 때 수치와 함께 측정 조건과 단위도 확인해 주세요.',
      live_dispatch:'원하시는 수량과 납품 지역, 필요한 날짜를 알려주세요. 출고 일정을 확인해 드립니다.'
    };
    const orderNote=density==='full'&&toggles.motionBanner!==false?
      '<div class="ws-read ws-pad" data-studio-section="order-note" data-studio-locked style="text-align:left;color:#113b68;background:#f7fafc;border-top:1px solid #c4d8e8"><div style="font-size:.8em;font-weight:800;margin-bottom:6px">주문 전 확인</div>'+
      safe(Object.hasOwn(orderNotes,window.oraTopMotionMode)?orderNotes[window.oraTopMotionMode]:orderNotes.roi_battle)+'</div>':'';
    const question=toggles.categoryKiller===false?'구매 전 상담이 필요하신가요?':pulling.has(code)?
      '어떤 물체를 얼마나 멀리 옮기시나요?':'어디에서 어떤 작업에 사용하시나요?';
    const tracks={
      auto:[question,'작업 환경을 알려주시면 필요한 구성과 견적을 확인해 드립니다.'],
      instant:['주문할 모델과 옵션을 확인하셨나요?','모델명, 선택한 옵션과 수량이 맞는지 확인해 주세요.'],
      consult:['기존 장비와 같은 모델을 찾으시나요?','모델명이 보이는 명판 사진을 준비해 주세요. 일련번호와 개인정보는 가려 주세요.'],
      gov:['견적서와 납품 서류가 필요하신가요?','요구 규격, 희망 수량과 제출할 서류 목록을 알려주세요.']
    };
    const [title,detail]=Object.hasOwn(tracks,window.oraFunnelTrackMode)?tracks[window.oraFunnelTrackMode]:tracks.auto;
    const inquiry='<div class="ws-read ws-pad" data-studio-section="contact" style="background:#0b2e5d;color:#fff;text-align:left"><h2>'+safe(title)+'</h2>'+
      (toggles.twoTrackBanner!==false?'<p data-studio-contact-detail>'+safe(detail)+'</p>':'')+
      '<div style="font-weight:800;margin-top:14px">오라테크 상담&nbsp; <a href="tel:16005157" style="color:#fff;text-decoration:underline;text-underline-offset:4px">1600-5157</a></div></div>';
    return html.replace('<!--STUDIO_BUYER-->',()=>view+orderNote+(compact?inquiry:'')).replace('<!--STUDIO_CONTACT-->',()=>compact?'':inquiry);
  };
  function modal(name,title,content){
    let el=$(name);
    if(!el){
      el=document.createElement('dialog');el.id=name;el.className='ws-dialog';
      el.setAttribute('aria-labelledby',name+'Title');document.body.appendChild(el);
    }
    el.innerHTML='<header><h2 id="'+name+'Title">'+safe(title)+'</h2><button type="button" aria-label="닫기">닫기</button></header>'+content;
    el.querySelector('header button').onclick=()=>el.close();
    if(!el.open)el.showModal();
    return el;
  }
  window.studioGeneratedPhotoDraft=function(code,url){
    if(code!==sku()||!photoUrl(url)){showToast('선택한 모델이 달라 생성 시안을 적용하지 않았습니다.');return;}
    const d=modal('wsGenerated','AI 참고 시안 · '+code,'<p>실제 제품과 형상이 다를 수 있습니다. 이 이미지는 미리보기 전용이며 상품 사진으로 등록하지 않았습니다.</p><img alt="AI 참고 시안">');
    d.querySelector('img').src=url;
    d.onclose=()=>d.querySelector('img')?.removeAttribute('src');
  };
  async function takePhoto(file,role){
    if(!file||!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>15*1024*1024)throw Error('15MB 이하 JPG·PNG·WebP 사진을 선택해 주세요.');
    const png=role==='hero'&&file.type==='image/png';
    const color=png?(window.studioBackgroundColor?.()||$('wsPhotoPaper')?.value):'#ffffff';
    const img=await createImageBitmap(file);
    try{
      if(img.width*img.height>50000000)throw Error('사진 크기를 줄인 후 선택해 주세요.');
      // Never resize or JPEG-compress the user's cutout. The background is
      // composited under the existing alpha; no product pixels are synthesized.
      if(png&&(img.width*img.height>16000000||Math.max(img.width,img.height)>8192))throw Error('대표 PNG가 너무 큽니다. 작은 원본으로 다시 선택하세요.');
      const canvas=document.createElement('canvas'),k=png?1:Math.min(1,1400/Math.max(img.width,img.height));
      canvas.width=Math.max(1,Math.round(img.width*k));canvas.height=Math.max(1,Math.round(img.height*k));
      const ctx=canvas.getContext('2d');
      if(!ctx)throw Error('이 기기에서 사진을 열지 못했습니다. 작은 원본으로 다시 선택하세요.');
      ctx.fillStyle=['#ffffff','#edf3fb','#f2f2f2'].includes(color)?color:'#ffffff';
      ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const encoded=png?canvas.toDataURL('image/png'):canvas.toDataURL('image/jpeg',.92);
      if(!photoUrl(encoded))throw Error('이 기기에서 이미지 변환에 실패했습니다.');
      return encoded;
    }finally{img.close();}
  }
  function updatePhoto(code,role,record,option=''){
    if(code!==sku())throw Error('품목이 달라졌습니다. 다시 열어 주세요.');
    const prev=readSet(code),next={...prev};
    if(role==='kit'){
      if(!option||option!==activeOption(code))throw Error('구성이 변경됐습니다. 판매 옵션 초안을 다시 확인하세요.');
      next.kits=prev.kits.filter(p=>p.option!==option);
      if(record)next.kits.push(record);
    }else if(record)next[role]=record;else delete next[role];
    const json=JSON.stringify(next);
    try{localStorage.setItem(key(code),json);if(localStorage.getItem(key(code))!==json)throw Error()}
    catch(_){throw Error('저장 공간이 부족하거나 저장이 차단됐습니다. 기존 등록은 유지됩니다. 사진 크기와 저장 권한을 확인하세요.')}
    evidence.set(code,next);
    if(role==='hero'){
      const p=current();p.images=p.images||{};
      if(record){
        if(!prev.hero||prev.hero.url!==p.images.mainClear)originals.set(p,p.images.mainClear||'');
        p.images.mainClear=record.url;
        uploads.delete(p);manual.delete(p);
      }else if(p.images.mainClear===prev.hero?.url){
        p.images.mainClear=originals.get(p)??p.images.collection??'';
        originals.delete(p);manual.delete(p);
      }
      if(typeof updateFormFields==='function')updateFormFields();
    }
    if(typeof window.studioApprovalChanged==='function')window.studioApprovalChanged(code);
    else renderMasterpieceHtml();
    photoNote();
  }
  window.studioOpenPhotos=function(){
    const code=sku();if(!code)return;
    const model=current(),option=activeOption(code),pics=selectedPics(code,option),state=window.studioPhotoCheck(code);
    const ticket=window.oraStudioIdentity?.capture?.();
    const d=modal('wsShots','사진 검수 · '+code,
      '<p class="ws-note">'+safe(photoText(state))+'</p><p>직접 촬영하거나 사용 권한이 있는 사진만 선택하세요. 고객 정보와 명판의 일련번호는 가려 주세요. 추가 사진은 이 브라우저에 저장되며 시안·내보낸 파일에도 표시됩니다.</p>'+
      '<div class="ws-row"><button id="wsHeroUpload" class="ws-cta">대표 실사 선택</button><button id="wsOptionPicker">판매 옵션 초안</button><button id="wsHeroPicker">사진 편집기</button></div>'+
      ['hero','plate','kit'].map(role=>'<section data-role="'+role+'"><h3>'+roles[role]+'</h3><p>'+ (role==='hero'?'본체가 잘리지 않은 실물 사진을 등록하세요. AI 시안은 사용할 수 없습니다.':role==='plate'?'모델명이 읽히는 명판을 올려 주세요.':option?'선택한 옵션의 구성 전체와 번호가 보이게 촬영하세요. 사진 확인 후 별도 옵션 승인이 필요합니다.':'먼저 판매 옵션 초안을 적용해야 사진을 연결할 수 있습니다.')+'</p>'+
        (role==='hero'?'<label>대표 사진 배경 <select id="wsPhotoPaper" style="background:#14284b;color:#fff;border:1px solid #45618b;border-radius:6px;padding:7px"><option value="#ffffff">흰색</option><option value="#edf3fb">옅은 청색</option><option value="#f2f2f2">연회색</option></select></label><p>투명 PNG의 투명한 부분만 채웁니다. 불투명한 배경은 지우지 않습니다. 다시 바꾸려면 원본 PNG를 선택하세요.</p>':'')+
        (role==='kit'?'<label>판매 옵션 이름<input type="text" readonly maxlength="64" value="'+safe(pics[role]?.option||option)+'" placeholder="판매 옵션 초안 필요"></label>':'')+
        (pics[role]?'<img alt="'+roles[role]+' 등록본" src="'+safe(pics[role].url)+'">':'')+
        '<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="'+roles[role]+' 사진 선택"><label style="display:block"><input type="checkbox"> 이 사진이 선택한 품목'+(role==='kit'?'과 옵션':'')+'의 실물 사진임을 확인했습니다.</label><div class="ws-row"><button class="ws-cta" data-save>확인 후 등록</button>'+(pics[role]?'<button data-remove>등록 해제</button>':'')+'</div><small role="status"></small></section>').join(''));
    d.querySelector('#wsHeroUpload').onclick=()=>d.querySelector('[data-role=hero] [type=file]').click();
    d.querySelector('#wsHeroPicker').onclick=()=>{
      d.close();setTools(true);switchLeftTab(2);$('imgMainInput')?.scrollIntoView({block:'center'});
    };
    d.querySelector('#wsOptionPicker').onclick=()=>{d.close();window.studioOpenApproval?.()};
    d.querySelectorAll('[data-role]').forEach(el=>{
      const role=el.dataset.role,confirm=el.querySelector('[type=checkbox]'),input=el.querySelector('[type=file]'),note=el.querySelector('small'),optionField=el.querySelector('[type=text]');
      let picked='',generation=0,chosen=null;
      const paper=el.querySelector('#wsPhotoPaper');
      optionField?.addEventListener('input',()=>{confirm.checked=false});
      if(role==='kit'&&!option){input.disabled=true;confirm.disabled=true;el.querySelector('[data-save]').disabled=true;}
      const stageFile=async file=>{
        const req=++generation;chosen=file;
        if(paper)paper.disabled=!!file&&file.type!=='image/png';
        confirm.checked=false;picked='';note.textContent='사진을 확인하고 있습니다.';
        try{
          const data=await takePhoto(file,role);if(req!==generation||!el.isConnected)return;
          const img=el.querySelector('img')||document.createElement('img');img.src=data;img.alt=roles[role]+' 후보';input.before(img);
          picked=data;confirm.checked=false;note.textContent='사진과 모델을 대조한 뒤 등록하세요.';
        }catch(e){if(req===generation)note.textContent=e.message;}
      };
      if(paper)paper.onchange=()=>{if(chosen?.type==='image/png')stageFile(chosen)};
      input.onchange=()=>stageFile(input.files?.[0]);
      if(role==='hero'&&uploads.has(model))stageFile(uploads.get(model));
      el.querySelector('[data-save]').onclick=async()=>{
        const opt=optionField?.value?.trim()||'';
        if(!picked||!confirm.checked||(role==='kit'&&!opt)){note.textContent='사진 선택과 실물 확인'+(role==='kit'?' 및 옵션 이름':'')+'이 필요합니다.';return;}
        if(Object.values(pics).some(x=>x&&x.role!==role&&x.url===picked)){note.textContent='같은 사진을 다른 용도로 중복 등록할 수 없습니다.';return;}
        try{
          const data=picked,gen=generation;
          const bytes=new TextEncoder().encode(JSON.stringify([code,role,opt,data]));
          const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
          if(!d.open||!el.isConnected||gen!==generation||!confirm.checked||model!==current()||(ticket&&!window.oraStudioIdentity.matches(ticket)))throw Error('변경된 사진이나 품목을 다시 확인하세요.');
          updatePhoto(code,role,{code,role,option:opt,url:data,binding:binding(code,role,opt,data),revision:hash+':'+crypto.randomUUID()},opt);
          d.close();window.studioOpenPhotos();
          const saved=$('wsShots').querySelector('[data-role="'+role+'"] small');
          if(saved)saved.textContent=roles[role]+' 등록 완료 · 판매 옵션·최종 검수는 별도입니다.';
        }catch(e){note.textContent=e.message;}
      };
      const remove=el.querySelector('[data-remove]');
      if(remove)remove.onclick=()=>{
        if(!window.confirm(roles[role]+' 사진을 이 품목에서 해제할까요?'))return;
        try{if(model!==current()||(ticket&&!window.oraStudioIdentity.matches(ticket)))throw Error('품목을 다시 확인하세요.');updatePhoto(code,role,null,option);d.close();window.studioOpenPhotos();}catch(e){note.textContent=e.message;}
      };
    });
  };
  const narrow=()=>matchMedia('(max-width:960px)').matches;
  let mobileWidth=innerWidth<390?360:390;
  function setTools(on){
    document.body.classList.toggle('ws-tools-off',!on);
    const b=$('wsTools');if(b){b.textContent=on?(narrow()?'미리보기':'접기'):'도구';b.setAttribute('aria-expanded',String(on));}
  }
  function closeTools(){if(narrow())setTools(false);}
  function view(mode){
    closeTools();setViewMode(mode);const stage=$('splitStage');if(stage)stage.scrollLeft=0;
  }
  window.studioViewWidth=function(mode){
    document.documentElement.style.setProperty('--ws-paper',mobileWidth+'px');
    document.querySelectorAll('[data-ws-width]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.wsWidth===mobileWidth&&mode!=='pc')));
    document.querySelectorAll('[data-ws-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wsMode===mode)));
    if($('btnViewMobile'))$('btnViewMobile').title='모바일 '+mobileWidth+'px 단독 보기';
    if($('btnViewSplit'))$('btnViewSplit').title='PC 860px + 모바일 '+mobileWidth+'px';
    if($('mobileMirrorFrame'))$('mobileMirrorFrame').setAttribute('aria-label','모바일 '+mobileWidth+'px 미리보기');
  };
  const action=(name,fn)=>{const b=document.querySelector('[data-ws="'+name+'"]');if(b)b.onclick=fn};
  function exports(){
    const actions=[
      ['실제 JPG 보기',()=>window.openStudioFileProof?.('jpg')],['실제 ZIP 보기',()=>window.openStudioFileProof?.('zip')],
      ['JPG 저장',()=>$('btnDownloadImage')?.click()],['ZIP 저장',()=>$('btnDownloadZip')?.click()],
      ['HTML 복사',()=>copySmartEditorHtml()],['대표 썸네일',()=>downloadSquareThumbnail()],
      ['편집본 저장',()=>exportCustomPresetJson()],['구성 점검',()=>runRealConversionAudit(true)]
    ];
    const d=modal('wsOut','내보내기 · '+sku(),'<p class="ws-note">제품과 사진은 실제 파일에서 한 번 더 확인하세요. 편집본 저장은 판매용 등록이 아닙니다.</p><div class="ws-actions">'+actions.map(([name],i)=>'<button type="button"'+(i<2?' class="ws-cta"':'')+'>'+name+'</button>').join('')+'</div>');
    d.querySelectorAll('.ws-actions button').forEach((b,i)=>{b.disabled=i<2&&typeof window.openStudioFileProof!=='function';b.onclick=()=>{d.close();actions[i][1]();}});
  }
  document.addEventListener('DOMContentLoaded',()=>{
    setTools(!narrow());
    const badge=$('imgSourceBadge');
    if(badge&&!$('wsConfirmUpload')){
      const button=document.createElement('button');button.type='button';button.id='wsConfirmUpload';
      button.textContent='실물 사진 확인·등록';button.className='w-full py-2 rounded-lg bg-blue-700 text-white font-bold';
      button.onclick=()=>window.studioOpenPhotos();
      badge.parentElement.after(button);
    }
    $('localFileInput')?.addEventListener('change',e=>{
      const file=e.target.files?.[0],model=current();if(!file||!model.code)return;
      uploads.set(model,file);manual.add(model);
    });
    $('imgMainInput')?.addEventListener('change',()=>{manual.add(current());uploads.delete(current())},true);
    action('sku',()=>{closeTools();openErpCatalogModal()});
    action('edit',()=>{closeTools();$('btnToggleVisualEdit')?.click()});
    action('photo',()=>{closeTools();window.studioOpenPhotos()});
    action('review',()=>{closeTools();if(typeof window.studioReview==='function')window.studioReview();else runRealConversionAudit(true)});
    action('save',()=>exportCustomPresetJson());action('export',()=>{closeTools();exports()});
    action('tools',()=>setTools(document.body.classList.contains('ws-tools-off')));
    $('wsSmallPhoto').onclick=window.studioOpenPhotos;
    $('wsApproval').onclick=()=>typeof window.studioOpenApproval==='function'?window.studioOpenApproval():runRealConversionAudit(true);
    $('wsOther').onclick=()=>{
      const ids=['btnResetBlocks','btnAiCutout','btnRestoreRawImg'];
      const d=modal('wsToolsDialog','편집 도구','<div class="ws-actions"><button>블록 초기화</button><button>AI 누끼</button><button>원본 사진</button><button>재귀 교정</button><button>뷰어 모드</button><button>PC와 비교</button><button id="wsUndo">실행 취소</button><button id="wsRedo">다시 실행</button></div>');
      d.querySelectorAll('.ws-actions button').forEach((b,i)=>{
        if(i===2)b.disabled=$('btnRestoreRawImg')?.classList.contains('hidden');
        if(i>5){const tool=$(i===6?'btnUndoEdit':'btnRedoEdit');b.disabled=!tool||tool.disabled;b.onclick=()=>{d.close();tool?.click()};return;}
        b.onclick=()=>{d.close();if(i<3)$(ids[i])?.click();else if(i===3)runRecursiveSelfRefine(true);else if(i===4)toggleBossViewerMode(true);else view('split')};
      });
    };
    document.querySelectorAll('[data-ws-width]').forEach(b=>b.onclick=()=>{mobileWidth=+b.dataset.wsWidth;view(currentViewMode==='split'?'split':'mobile');});
    document.querySelectorAll('[data-ws-mode]').forEach(b=>b.onclick=()=>view(b.dataset.wsMode));
    const mq=matchMedia('(max-width:960px)');
    mq.addEventListener?.('change',()=>{setTools(!mq.matches);if(mq.matches){mobileWidth=innerWidth<390?360:390;view('mobile');}});
    const paper=$('previewContainer');
    if(paper){
      const onChange=()=>requestAnimationFrame(photoNote);
      new MutationObserver(onChange).observe(paper,{childList:true,subtree:true,attributes:true,attributeFilter:['src','data-ora-hidden']});
      for(const ev of ['load','error'])paper.addEventListener(ev,e=>{if(e.target.tagName==='IMG'){onChange();if(e.target.classList.contains('ora-hero-img'))window.runRealConversionAudit?.(false);}},true);
    }
    const edit=$('btnToggleVisualEdit');if(edit)new MutationObserver(()=>{const b=$('wsEdit');b.textContent=window.oraVisualEditMode?'완료':'편집';b.setAttribute('aria-pressed',String(!!window.oraVisualEditMode));}).observe(edit,{childList:true});
    window.studioViewWidth(narrow()?'mobile':'pc');
    document.addEventListener('keydown',e=>{if(e.key==='Escape')window.toggleAuditDiagnosticPopover?.(false)});
  });
})();
