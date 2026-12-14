/* Model-bound editor transactions. No saved HTML is executed on restore. */
(() => {
  'use strict';
  const drafts = new Map(), stacks = new Map(), touched = new Set();
  const preview = () => document.getElementById('previewContainer');
  const sku = () => curProduct && curProduct.code;
  const clone = x => JSON.parse(JSON.stringify(x));
  const known = c => typeof c === 'string' && !!c && (Object.hasOwn(OFFICIAL_ASSETS,c) || (window.ORA_ERP_CATALOG || []).some(v => v.code === c));
  const blank = c => ({code:c, texts:{}, order:[], hidden:[], deleted:[]});
  const controls = 'h1,h2,h3,p';
  const protectedArea = 'table,[data-studio-locked],[data-ora-locked],.ora-sec-toolbar,.ora-spec-table,.ora-kpi-grid';
  const fields = b => [...b.querySelectorAll(controls)].filter(n => !n.closest(protectedArea) && !n.querySelector('table,img,svg'));
  const blockList = root => [...root.children].filter(n => n.tagName === 'DIV');
  const signature = s => {
    let h = 2166136261;
    for (let i=0; i<s.length; i++) h=Math.imul(h^s.charCodeAt(i),16777619);
    return (h>>>0).toString(36);
  };
  let rev=0, view=null, gen=null, localDirty=false;
  Object.defineProperty(window,'studioRevision',{get:()=>rev});
  const mark = () => {
    rev++;
    if (view) {
      view.node.dataset.studioSku = view.code;
      view.node.dataset.studioRevision=String(rev);
    }
  };
  const capture = () => Object.freeze({code:sku(), revision:rev});
  const matches = t => !!t && !!sku() && t.code===sku() && t.revision===rev;
  const skuKey = s => String(s ?? '').normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'')
    .replace(/[‐‑‒–−]/g,'-').trim().toUpperCase();
  // Catalog identity preserves meaningful separators, decimal points, and suffixes.
  // Only these established display aliases are interchangeable.
  const aliases=new Map([
    ['PCW3000','PCW-3000'],['PCW3000-LI','PCW-3000LI'],['PCW3000LI','PCW-3000LI'],
    ['PCW4000','PCW-4000'],['PCW4500','PCW-4500'],['PCW5000','PCW-5000'],['PCW5000HS','PCW-5000HS'],
    ['APW6000','APW-6000'],['VF150','VF-150']
  ]);
  const canonical = s => {
    const key=skuKey(s);
    if (!aliases.has(key)) return key;
    const alias=aliases.get(key);
    return typeof normCatalogCodeKey==='function' && normCatalogCodeKey(key)===alias ? normCatalogCodeKey(key) : alias;
  };
  let library;
  function models() {
    const erp=window.ORA_ERP_CATALOG, full=window.ORA_CATALOG_FULL_LIST, sub=window.ORA_CATALOG_FULL_SUBMODEL_MAP;
    const stamp=[erp,erp?.length,full,full?.length,sub,sub?.size];
    if(library && stamp.every((v,i)=>v===library.stamp[i]))return library;
    const ids=new Map(), tokens=new Set(), nonAscii=new Set();
    const syntax=/^[A-Z0-9]+(?:[._-][A-Z0-9]+)*$/;
    const add=c=>{
      const key=skuKey(c);
      if (!key || key.length>64) return;
      if(syntax.test(key)) tokens.add(canonical(key));
      else if(/^[-A-Z0-9._가-힣]+$/.test(key) && /[A-Z]/.test(key)) nonAscii.add(key);
    };
    Object.keys(OFFICIAL_ASSETS).forEach(add);
    for(const p of erp||[]) add(p.code);
    for(const p of full||[]) {
      const key=skuKey(p.id), code=canonical(p.code||p.id);
      add(code);
      if (/^[A-Z]{2,10}-\d{1,8}$/.test(key) && key!==code) {
        if(!ids.has(key))ids.set(key,code);
        else if(ids.get(key)!==code)ids.set(key,null);
      }
    }
    for(const key of sub?.keys?.()||[]) if (/[A-Z]/.test(key) && /\d/.test(key) && /[-_.]/.test(key))add(key);
    library={stamp,ids,tokens,nonAscii};
    return library;
  }
  function otherModel(input,code) {
    if(typeof input!=='string' || !input || !code) return false;
    const text=skuKey(input
      .replace(/<\/?(?:b|strong|em|u|br|i|sup|sub)\s*\/?>/gi,m=>/^<br/i.test(m)?' ':'')
      .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|period|lowbar|hyphen|ndash|mdash|nbsp);/gi,(_,n)=>{
        const code=n[0]==='#' ? (n[1].toLowerCase()==='x'?parseInt(n.slice(2),16):Number(n.slice(1))) : 0;
        if(code>0 && code<=0x10ffff) return String.fromCodePoint(code);
        return {period:'.',lowbar:'_',hyphen:'-',ndash:'-',mdash:'-',nbsp:' '}[n.toLowerCase()]||' ';
      }));
    if(!/[A-Z]/.test(text))return false;
    const own=canonical(code), {ids,tokens,nonAscii}=models();
    function foreign(word,labelled) {
      const model=canonical(word);
      if(model===own)return false;
      if(tokens.has(model) && (labelled || /[._-]/.test(word) || /[A-Z]/.test(word)&&/\d/.test(word))) return true;
      return ids.has(word) && ids.get(word)!==own;
    }
    // Explicit model fields may also contain registered short codes like BC or a numeric SKU.
    for(const m of text.matchAll(/(?:모델(?:명|코드)?|품번|SKU|MODEL(?:\s+(?:NO\.?|CODE))?)\s*[:：]?\s*[[(]?\s*([A-Z0-9]+(?:[._-][A-Z0-9]+)*)/g)){
      if(foreign(m[1],true))return true;
    }
    for(const m of text.matchAll(/[A-Z0-9]+(?:[._-][A-Z0-9]+)*/g)){
      if(foreign(m[0],false))return true;
    }
    for(const m of text.matchAll(/\b[A-Z0-9]{1,24}(?:[ \t]*[._-][ \t]*[A-Z0-9]{1,24}){1,6}\b/g)){
      const joined=m[0].replace(/[ \t]/g,'');
      if(joined!==m[0] && foreign(joined,false))return true;
    }
    for(const m of text.matchAll(/\b(?:PCW|APW|VF)\s+\d{2,4}(?:\s*(?:LI|HS))?\b/g)) if(foreign(m[0].replace(/\s/g,''),false))return true;
    for(const token of nonAscii){
      const i=text.indexOf(token);
      if(token!==own && i>=0 && (i===0 || !/[A-Z0-9_.-]/.test(text[i-1])))return true;
    }
    return false;
  }
  const excludedCopy='style,script,template,[data-studio-fact],[data-studio-kit],[data-ora-hidden="true"],[data-html2canvas-ignore="true"],.ora-sec-toolbar';
  function documentModelMismatch(root,code) {
    const story=root.cloneNode(true);
    story.querySelectorAll(excludedCopy).forEach(n=>n.remove());
    return otherModel(story.textContent,code) ||
      [...story.querySelectorAll('h1,h2,h3,h4,p,li,dt,dd,figcaption')].some(n=>otherModel(n.textContent,code)) ||
      [...story.querySelectorAll('img[alt]')].some(n=>otherModel(n.alt,code));
  }
  const issue = (code,root) => {
    const q=document.getElementById('quickModelSel'), box=preview();
    if (!view || !sku() || code!==sku() || view.code!==code || view.item!==curProduct ||
        (q && q.value!==code) || !box?.contains(view.node) ||
        view.node.dataset.studioRevision!==String(rev) || view.node.dataset.studioSku!==code ||
        (curProduct._studioEdits && curProduct._studioEdits.code!==code) ||
        window.oraUndoStack.some(s=>s.code!==code))
      return ['품목·편집 이력·미리보기의 모델이 다릅니다. 모델을 다시 선택하세요.'];
    const node = root?.matches?.('[data-studio-sku]') ? root : root?.querySelector?.('[data-studio-sku]');
    if (node && (node.dataset.studioSku!==code || node.dataset.studioRevision!==String(rev)))
      return ['이전 버전의 화면입니다. 새로 미리보기 후 다시 시도하세요.'];
    const documentRoot=node||view.node;
    if(documentModelMismatch(documentRoot,code)) return ['원고에 다른 모델 코드가 있습니다. 제목·본문·사진 설명을 확인하세요.'];
    if (view.conflicts) return ['직접 편집한 곳의 원문이 달라졌습니다. 편집 내용을 확인하거나 블록을 초기화하세요.'];
    if (localDirty || window.oraVisualEditMode) return ['직접 편집을 완료한 뒤 다시 검수하세요.'];
    if (gen && matches(gen)) return ['AI 응답을 기다리는 중입니다. 완료 후 다시 검수하세요.'];
    return [];
  };
  window.studioIdentityIssues=issue;

  function activate(code,item) {
    clearTimeout(oraInlineSaveTimer);
    localDirty=false;
    const h=stacks.get(code) || {undo:[],redo:[]};
    stacks.set(code,h);
    window.oraUndoStack=h.undo;
    window.oraRedoStack=h.redo;
    updateUndoButtonUi();
    return item;
  }
  function beforeLoad(code) {
    if (!known(code)) {
      ['quickModelSel','bossViewerModelSel'].forEach(id=>{ const n=document.getElementById(id); if(n)n.value=sku()||''; });
      showToast('등록되지 않은 품목입니다. 다른 모델로 대신 불러오지 않았습니다.');
      return false;
    }
    if (localDirty) syncCurHtmlFromDom();
    if (sku() && touched.has(sku())) drafts.set(sku(),curProduct);
    document.getElementById('officialQuoteModal')?.classList.add('hidden');
    const cost=document.getElementById('calcCost');
    if(cost) cost.value='';
    activate(code);
    return true;
  }
  function recall(code) { return drafts.get(code); }
  function touch() {
    if (!sku()) return;
    touched.add(sku());
    drafts.set(sku(),curProduct);
    mark();
  }
  function rendered() {
    if (view?.item===curProduct) { touched.add(sku());drafts.set(sku(),curProduct); }
    const node=preview()?.querySelector('.ora-mp-root');
    clearTimeout(oraInlineSaveTimer);
    localDirty=false;
    if (!node || !sku()) { view=null; mark(); return; }
    const code=sku(), layout=curProduct._studioEdits||blank(code);
    const sectionMap=new Map(), bindings=new Map(), counts=new Map();
    const blocks=blockList(node);
    for (const b of blocks) {
      const title=b.querySelector('h1,h2,h3');
      const key=b.dataset.studioSection || b.dataset.section || (b.querySelector('h1')?'hero':
        (b.classList[0] || 'section')+'-'+signature((title?.textContent || b.textContent).trim().slice(0,96)));
      const i=counts.get(key)||0; counts.set(key,i+1);
      const k=key+'#'+i;
      sectionMap.set(k,b);
      fields(b).forEach((n,j)=>{
        const f=k+':'+(n.tagName==='H1'?'headline':n.tagName+'-'+j);
        bindings.set(f,{n,text:n.textContent});
      });
    }
    view={node,code,item:curProduct,sectionMap,bindings,conflicts:false};
    if(layout.code!==code) { view.conflicts=true; mark(); return; }
    for(const [k,change] of Object.entries(layout.texts||{})) {
      const binding=bindings.get(k);
      if(!binding) { view.conflicts=true; continue; }
      if(binding.text!==change.from && !k.endsWith(':headline')) {view.conflicts=true; continue;}
      binding.n.textContent=change.to;
    }
    const order=layout.order||[];
    if (order.length) {
      const sorted=order.map(k=>sectionMap.get(k)).filter(Boolean);
      const movable=new Set(sorted);
      const markers=blocks.filter(b=>movable.has(b)).map(b=>{
        const comment=document.createComment('위치');
        b.replaceWith(comment); return comment;
      });
      markers.forEach((m,i)=>m.replaceWith(sorted[i]));
    }
    for(const k of layout.hidden||[]) sectionMap.get(k)?.setAttribute('data-ora-hidden','true');
    for(const k of layout.deleted||[]) sectionMap.get(k)?.remove();
    mark();
    if(view.conflicts) showToast('기존 직접 편집 일부가 원문과 달라졌습니다. 내보내기 전 확인하세요.');
  }
  function record() {
    if (!view || view.item!==curProduct || !preview().contains(view.node)) return;
    clearTimeout(oraInlineSaveTimer); localDirty=false;
    const old=curProduct._studioEdits || blank(sku());
    const copy=clone(old);
    for(const [k,b] of view.bindings) {
      if(!view.node.contains(b.n)) continue;
      const now=b.n.textContent;
      if(now!==b.text) copy.texts[k]={from:b.text,to:now};
      else if(!view.conflicts || old.texts[k]?.from===b.text) delete copy.texts[k];
    }
    const visible=blockList(view.node);
    const lookup=new Map([...view.sectionMap].map(([k,b])=>[b,k]));
    const nextOrder=visible.map(b=>lookup.get(b)).filter(Boolean);
    const original=[...view.sectionMap.keys()].filter(k=>nextOrder.includes(k));
    const priorHidden=copy.hidden.filter(k=>!view.sectionMap.has(k));
    const priorDeleted=copy.deleted.filter(k=>!view.sectionMap.has(k));
    copy.order=original.some((k,i)=>nextOrder[i]!==k)?nextOrder:[];
    copy.hidden=priorHidden.concat(nextOrder.filter(k=>view.sectionMap.get(k).dataset.oraHidden==='true'));
    copy.deleted=priorDeleted.concat([...view.sectionMap.keys()].filter(k=>!nextOrder.includes(k)));
    if(JSON.stringify(copy)!==JSON.stringify(old)) {
      curProduct._studioEdits=copy; touch();
      window.oraRedoStack.length=0;
    }
    updateUndoButtonUi();
  }
  function entry() {
    return {code:sku(),changes:clone(curProduct._studioEdits || blank(sku()))};
  }
  function push() {
    if (!sku() || !view || view.item!==curProduct) return;
    if (localDirty) record();
    const snap=entry(), h=window.oraUndoStack;
    if(JSON.stringify(h.at(-1))!==JSON.stringify(snap)) h.push(snap);
    if(h.length>25)h.shift();
    updateUndoButtonUi();
  }
  function travel(redo=false) {
    if(!sku())return;
    if(localDirty)record();
    const from=redo?window.oraRedoStack:window.oraUndoStack;
    const to=redo?window.oraUndoStack:window.oraRedoStack;
    const snap=from.at(-1);
    if(!snap || snap.code!==sku() || snap.changes?.code!==sku()) return;
    from.pop(); to.push(entry());
    curProduct._studioEdits=clone(snap.changes);
    touch(); renderMasterpieceHtml(); updateUndoButtonUi();
    showToast(redo?'다시 실행했습니다.':'직전 편집 상태로 되돌렸습니다.');
  }
  function dirty() {localDirty=true; touch();}
  function reset() {delete curProduct._studioEdits; window.oraRedoStack.length=0; touch();}
  function startGen() { gen=capture(); return gen; }
  function finishGen(t) {
    if(t!==gen)return;
    gen=null;
    const btn=document.getElementById('btnGenerate');
    if (btn) {btn.disabled=false;btn.classList.remove('opacity-50');}
    document.getElementById('generationProgressBox')?.classList.add('hidden');
  }
  function stale(t) {return !matches(t) || gen!==t;}
  function staleResult(t) {
    finishGen(t);
    showToast('품목이나 문서 버전이 변경되어 이전 AI 응답을 적용하지 않았습니다.');
    return {ok:false,stale:true,code:t.code,tokens:0};
  }
  // Never hydrate arbitrary saved DOM. Only typed product data and plain text
  // edits are restored; template formatting is rebuilt from current markup.
  function allowedPayload(x,depth=0) {
    if (depth>15)return false;
    if(typeof x==='string'){
      if (x.length>16000000 || /(?:javascript|vbscript)\s*:|data\s*:\s*(?!image\/(?:jpeg|jpg|png|webp|gif);base64,)/i.test(x))return false;
      return !/<(?:[!/?a-z]|\s*[a-z])/i.test(x.replace(/<\/?(?:b|strong|em|u|br|i|sup|sub)\s*\/?>/gi,''));
    }
    if(x===null || typeof x!=='object')return true;
    return Object.keys(x).every(k=>!['__proto__','constructor','prototype'].includes(k) && allowedPayload(x[k],depth+1));
  }
  const copyKeys=['tagline','subTagline','problemTitle','problemList','solutionTitle','solutionFeatures','pulleyTitle','pulleyExplain','packages','customFaq','b2bNotice'];
  const cacheKeys=new Set([...copyKeys,'code','_aiGenerated','_savedAt','_model','_tokens','_researchUsed','img','_aiCutout','_rawImgUrl','galleryImages','youtubeUrl','_researchSources']);
  const strings=(vals,keys)=>keys.every(k=>vals[k]==null || typeof vals[k]==='string');
  const records=arr=>Array.isArray(arr) && arr.every(x=>x && typeof x==='object' && !Array.isArray(x));
  const mediaUrl=t=>!t || (typeof t==='string' && !/["'<>\\\x00-\x1f]/.test(t) && !/^(?:javascript|vbscript|file|blob):/i.test(t.trim()));
  function validCopy(p,code) {
    return !!p && (!p.code || p.code===code) &&
      strings(p,['tagline','subTagline','problemTitle','solutionTitle','pulleyTitle','pulleyExplain','b2bNotice']) &&
      ['problemList','solutionFeatures'].every(k=>!p[k] || (Array.isArray(p[k]) && p[k].every(x=>typeof x==='string'))) &&
      ['packages','customFaq'].every(k=>!p[k] || records(p[k]));
  }
  function copyMismatch(p,c) {
    const fields=['tagline','subTagline','problemTitle','solutionTitle','pulleyTitle','pulleyExplain','b2bNotice','_studioHeading'];
    if(fields.some(k=>otherModel(p?.[k],c)))return true;
    for(const key of ['problemList','solutionFeatures']){
      if(Array.isArray(p?.[key]) && p[key].some(t=>otherModel(t,c)))return true;
    }
    for(const key of ['packages','customFaq','customSections']){
      if(Array.isArray(p?.[key]) && p[key].some(x=>['title','name','q','a','body','desc','badge','extraPrice'].some(k=>otherModel(x?.[k],c))))return true;
    }
    const edits=p?._studioEdits?.texts;
    return !!edits && Object.values(edits).some(x=>otherModel(x?.to,c));
  }
  function generated(p,c) {
    return validCopy(p,c) && !copyMismatch(p,c) && typeof p.tagline==='string' && !!p.tagline.trim() &&
      mediaUrl(p.customImage) && allowedPayload(p);
  }
  function validCache(c,snap){
    return !!c && snap?._aiGenerated===true && snap.code===c && Number.isSafeInteger(snap._savedAt) && snap._savedAt>0 &&
      Object.keys(snap).every(k=>cacheKeys.has(k)) && generated(snap,c) &&
      ['img','_rawImgUrl','youtubeUrl'].every(k=>mediaUrl(snap[k]));
  }
  function canRestore(payload) {
    const c=payload?.code, p=payload?.product;
    if(!known(c) || !p || p.code!==c || p._editedHtml || !allowedPayload(payload))return false;
    if(!['3.0','4.0'].includes(payload.oraPresetVersion) || !p.images || !Array.isArray(p.customSections))return false;
    if(typeof p.name!=='string' || !strings(p,['category']) || !validCopy(p,c) || typeof p.images!=='object' || Array.isArray(p.images) ||
      !mediaUrl(p.images.mainClear) || !mediaUrl(p.images.collection) || !mediaUrl(p.youtubeUrl) || !mediaUrl(payload.customVideoUrl) ||
      !records(p.customSections) || p.customSections.some(x=>!mediaUrl(x.imgUrl)) ||
      (p.images.scenes && (!records(p.images.scenes) || p.images.scenes.some(x=>!mediaUrl(x.url)))))return false;
    if(payload.agencySkin && !['commerce','editorial','g2b','minimal','titanium'].includes(payload.agencySkin))return false;
    const edits=p._studioEdits;
    if(edits && (edits.code!==c || !edits.texts ||
      !Object.values(edits.texts).every(x=>typeof x?.from==='string' && typeof x.to==='string') ||
      ![edits.deleted,edits.hidden,edits.order].every(a=>Array.isArray(a) && a.every(x=>typeof x==='string')) ||
      new Set(edits.order).size!==edits.order.length)) return false;
    return !copyMismatch(p,c);
  }
  function restore(payload) {
    if(!canRestore(payload) || !beforeLoad(payload.code))return false;
    const {code:c,product:p}=payload;
    stacks.delete(c);
    curProduct=activate(c,clone(p)); touch();
    return true;
  }
  function uniqueCode(t) {
    return matches(t) && !touched.has(t.code) && !localDirty && !window.oraVisualEditMode && !gen;
  }
  function cached(c) {return touched.has(c) || (c===sku() && (localDirty || window.oraVisualEditMode || !!gen));}
  function photo(t) {return matches(t) && !gen && !localDirty && !window.oraVisualEditMode;}
  function finish() {
    clearTimeout(oraInlineSaveTimer);
    if(localDirty) syncCurHtmlFromDom();
  }
  const read = key=>{try{return localStorage.getItem(key);}catch(_){return null;}};
  window.oraStudioIdentity={generated,canRestore,validCache,foreignCopy:otherModel,capture,matches,stale,startGen,finishGen,staleResult,rendered,record,dirty,finish,restore,travel,
    activate,beforeLoad,recall,touch,push,reset,uniqueCode,cached,photo,known,read, isReady:()=>!issue(sku()).length};
  window.oraRedoStack=[];
  window.redoVisualEdit=()=>travel(true);
})();
