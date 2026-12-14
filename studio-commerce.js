/* Operator review only. No remote call, seller registration or ERP update. */
(() => {
  'use strict';
  const prefix = 'ora:studio:approval:v1:';
  const text = x => String(x ?? '').trim();
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const node = id => document.getElementById(id);
  const product = () => typeof curProduct !== 'undefined' ? curProduct : null;
  const current = () => text(product()?.code);
  const say = m => typeof window.showToast === 'function' ? window.showToast(m) : window.alert(m);
  const key = code => prefix + encodeURIComponent(code);
  const blank = code => ({code, rev:0, selected:'', options:[]});
  const matching = (s,n=s?.selected) => s?.options.find(x => x.name === n);
  const positive = (value,allowZero=false) => /^(0|[1-9]\d{0,11})$/.test(text(value)) && (allowZero || Number(value)>0);
  const isClean = (s,max=100) => typeof s === 'string' && s === s.trim() && s.length>0 && s.length<=max && !/[\x00-\x1f<>]/.test(s);
  const isItem = x => !!x && isClean(x.name,65) && positive(x.qty) && isClean(x.unit,8) &&
    ['포함','별매'].includes(x.kind) && positive(x.photoNo) && Number(x.photoNo)<=99;
  const photoNames = {hero:'대표', plate:'명판', kit:'구성'};
  function read(code) {
    try {
      const str=localStorage.getItem(key(code));
      if (str===null) return blank(code);
      const s=JSON.parse(str);
      if (s.code!==code || !Number.isSafeInteger(s.rev) || s.rev<1 || !Array.isArray(s.options) ||
          !s.options.every(o=>isClean(o.name,64) && Number.isSafeInteger(o.rev) && o.rev>0 && o.rev<=s.rev &&
            ['approved','draft'].includes(o.status) && Array.isArray(o.items) &&
            o.items.every(x=>x && typeof x==='object') && (!o.last ||
              (Array.isArray(o.last.items) && o.last.items.every(x=>x && typeof x==='object')))) ||
          new Set(s.options.map(o=>o.name)).size!==s.options.length || !matching(s)) return null;
      return s;
    } catch (_) { return null; }
  }
  function save(code,prev,next) {
    const existing=read(code);
    if (!existing || JSON.stringify(existing)!==JSON.stringify(prev)) throw Error('다른 창에서 변경됐거나 저장소가 손상됐습니다. 다시 열어 확인하세요.');
    const encoded=JSON.stringify(next);
    try {
      localStorage.setItem(key(code),encoded);
      if (localStorage.getItem(key(code))!==encoded) throw Error();
    } catch (_) { throw Error('브라우저 저장 실패. 여유 공간과 저장 권한을 확인하세요.'); }
  }
  function optionsFor(code){return read(code);}
  window.studioPendingOption = code => optionsFor(text(code))?.selected || '';
  function version(fn,code){ return String(typeof fn==='function'?fn(code)??'':''); }
  function signature(code) {
    const p=product();
    if (!code || code!==current()) return null;
    return JSON.stringify([code,version(window.studioFactRevision,code),version(window.studioPhotoVersion,code),
      p.name,p.pull,p.cap,p.engine,p.speed,p.weight,p.rope,p.size,p._specOverrides||{}]);
  }
  function checkPictures(code,root=node('previewContainer')) {
    const result=window.studioPhotoCheck?.(code);
    const gaps=[];
    for (const [k,label] of Object.entries(photoNames)) if (result?.[k]!=='present') gaps.push(label+' 실사 확인');
    const hero=root?.querySelector?.('.ora-hero-img');
    if (!hero || !hero.complete || !hero.naturalWidth) gaps.push('대표 사진 로드 확인');
    return gaps;
  }
  const kitText = o => (o?.items||[]).map(it=>`사진 ${it.photoNo} · ${it.name} ${it.qty}${it.unit} [${it.kind}]`).join('\n');
  function itemGaps(o) {
    if (!isClean(o?.name,64)) return ['옵션명 입력'];
    const gaps=[];
    if (!isClean(o.source,120)) gaps.push('판매 구성 근거 입력');
    if (!o.items?.length || !o.items.every(isItem)) gaps.push('구성품명·수량·단위·사진 번호 확인');
    if (!o.items?.some(it=>it.kind==='포함')) gaps.push('기본 포함품 1개 이상 확인');
    if (new Set(o.items.map(x=>x.photoNo)).size!==o.items.length) gaps.push('사진 번호 중복 확인');
    if (new Set(o.items.map(x=>x.name)).size!==o.items.length) gaps.push('구성품명 중복 확인');
    return gaps;
  }
  const tradeNames={price:'판매가',stock:'재고',category:'카테고리 ID',dispatch:'출고 조건',tradeSource:'판매 정보 근거'};
  const isTrade=(o,k)=>k==='price'?positive(o?.price):k==='stock'?positive(o?.stock,true):
    k==='category'?/^[1-9]\d{0,13}$/.test(o?.category||''):isClean(o?.[k],120);
  const tradeGaps=o=>Object.keys(tradeNames).filter(k=>!isTrade(o,k)).map(k=>tradeNames[k]);
  function validation(o){
    const issues=itemGaps(o);
    for (const k of Object.keys(tradeNames)) if (o[k] && !isTrade(o,k)) issues.push(tradeNames[k]+' 입력 확인');
    if (o.supply && !positive(o.supply)) issues.push('견적 공급단가 확인');
    if ((o.supply||o.price||o.stock||o.category||o.dispatch) && !o.tradeSource) issues.push('판매 정보 근거 입력');
    return issues;
  }
  function approved(code) {
    const o=matching(read(text(code)));
    return o && o.status==='approved' && o.binding && o.binding===signature(code) && !validation(o).length ? o : null;
  }
  window.studioApprovalVersion=code=>{const o=approved(code);return o?String(o.rev):'';};
  window.studioApprovedOption=code=>approved(code)?.name||'';
  window.studioRetailPrice=code=>approved(code)?.price||'';
  window.studioApprovedKitData=code=>(approved(code)?.items||[]).map(x=>({...x}));
  function kit(o) {
    if (!o) return '';
    return `<section data-studio-kit="${o.rev}" style="background:#f3f7fa;color:#142e48;padding:20px;text-align:left;border-radius:12px;font-size:17px;line-height:1.65;word-break:keep-all;overflow-wrap:anywhere">
      <div style="font-size:19px;font-weight:800;margin-bottom:8px">선택한 옵션 · ${esc(o.name)}</div>
      <div style="font-size:15px;margin-bottom:8px">구성 사진 번호 기준 · 1세트당 수량</div>
      ${o.items.map(x=>`<div style="display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;border-top:1px solid #c5d4e1;padding:10px 0"><b style="color:#146182">${esc(x.photoNo)}.</b><span style="flex:1;min-width:100px">${esc(x.name)}</span><b>${esc(x.qty)}${esc(x.unit)}</b><span style="color:${x.kind==='포함'?'#07574a':'#88420e'};font-weight:800">${x.kind}</span></div>`).join('')}
    </section>`;
  }
  window.studioApprovedKit=code=>kit(approved(code));
  function plain(e){return text(e?.textContent).replace(/\s+/g,' ');}
  window.studioApprovalIssues=(code,root=node('previewContainer'))=>{
    if (!code || code!==current()) return ['검수 모델을 다시 선택하세요.'];
    const state=read(code);
    if (!state) return ['브라우저 승인 기록을 읽을 수 없습니다.'];
    const o=matching(state), problems=checkPictures(code,root);
    if (!o || o.status!=='approved') return [...problems,'판매 옵션·실물 구성 승인 필요'];
    if (!approved(code)) return [...problems,'제원·사진·구성 변경 후 재승인 필요'];
    const shown=root?.querySelector?.('[data-studio-kit]'), expected=document.createElement('div');
    expected.innerHTML=kit(o);
    if (!shown || shown.dataset.studioKit!==String(o.rev) || plain(shown)!==plain(expected)) problems.push('승인한 옵션과 미리보기가 다릅니다.');
    return problems;
  };

  // The sheet deliberately includes no title/sales content and is not a platform import template.
  const reviewHeader=['검수용(등록 금지)','모델 코드','선택 옵션','검토 사유','승인 이력','확인 판매가(원)','확인 재고','카테고리 ID','출고 조건','점검'];
  function reviewRows(items){
    const counts=new Map();
    for (const it of items){const c=text(it.code);counts.set(c,(counts.get(c)||0)+1);}
    return items.map(it=>{
      const code=text(it.code), s=read(code), o=matching(s);
      const ok=code && counts.get(code)===1 && o?.status==='approved' && !!o.binding && !validation(o).length;
      const issues=[];
      if (!code) issues.push('코드 누락');
      if (counts.get(code)>1) issues.push('코드 중복');
      if (!s) issues.push('저장 기록 확인');
      if (!ok) issues.push('승인 없음 또는 재확인 필요');
      // Never export historic approvals as current sales information, even after a model switch.
      const live=ok && code===current() && !window.studioApprovalIssues(code).length;
      if (ok && !live) issues.push(code===current()?'사양·사진·구성 재확인 필요':'모델 선택 후 현재 상태 재확인 필요');
      issues.push(...tradeGaps(live?o:null));
      return ['내부 검수 전용',code,o?.name||'',issues.join(' / ')||'게시 전 실시간 재확인',
        ok?'v'+o.rev+' · '+String(o.at||'').slice(0,10):'',
        ...['price','stock','category','dispatch'].map(k=>live && isTrade(o,k)?o[k]:''),
        '현재 재고·가격·양식 재확인'];
    });
  }
  function csvCell(v){
    const t=String(v??'').replace(/[\x00-\x1f\x7f]/g,' ').trim();
    const safe=/^[=+\-@＝＋－＠]/.test(t)?"'"+t:t;
    return '"'+safe.replace(/"/g,'""')+'"';
  }
  function downloadCsv(){
    const rows=reviewRows(window.ORA_ERP_CATALOG||[]);
    if (!rows.length) return say('검토할 품목이 없습니다.');
    const data='\uFEFF'+[reviewHeader,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8;'}));
    const a=document.createElement('a');a.href=url;a.download='오라테크_내부검수용_업로드금지_'+rows.length+'행.csv';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    say(rows.length+'행 내부 검수표를 만들었습니다. 판매처에 업로드하지 마세요.');
  }
  window.studioReviewCsv=downloadCsv;

  // User copies a single header row only. No workbook, seller account or customer data is read.
  function mapHeader(header,code){
    if (/[\r\n]/.test(header.trim()) || header.length>8192 || !header.includes('\t')) throw Error('공식 엑셀의 열 이름 1행만 탭으로 구분해 붙여넣으세요.');
    const fields=header.replace(/[\r\n]+$/,'').split('\t').map(s=>s.trim().replace(/\s+/g,''));
    if (fields.length>200 || fields.some(s=>!s || s.length>96) || new Set(fields).size!==fields.length) throw Error('빈 열 또는 중복 열이 있습니다. 열 제목을 다시 확인하세요.');
    const o=approved(code), values={
      '모델명':code,
      '판매가':o?.tradeSource&&isTrade(o,'price')?o.price:'',
      '재고수량':o?.tradeSource&&isTrade(o,'stock')?o.stock:'',
      '카테고리ID':o?.tradeSource&&isTrade(o,'category')?o.category:''
    };
    return fields.map(k=>[k,Object.hasOwn(values,k)&&isClean(values[k],100)&&!/^[=+@＝＋－＠-]/u.test(values[k])?values[k]:null]);
  }

  const fieldLabels={name:'옵션명',source:'구성·사진 근거',supply:'견적 공급단가',...tradeNames};
  function rowInput(it={},num=1){
    const inp=(label,k,type='text',max=65,def='')=>`<label>${label}<input aria-label="${label}" type="${type}" data-k="${k}" maxlength="${max}" value="${esc(it[k]??def)}"></label>`;
    return `<div class="sc-item">
      ${inp('사진 번호','photoNo','text',2,String(num))}
      ${inp('구성품명','name')}
      ${inp('수량','qty','text',6)}
      ${inp('단위','unit','text',8)}
      <label>구분<select data-k="kind"><option value="">미확정</option><option ${it.kind==='포함'?'selected':''}>포함</option><option ${it.kind==='별매'?'selected':''}>별매</option></select></label>
      <button type="button" data-remove aria-label="이 구성 행 삭제">삭제</button></div>`;
  }
  function differences(before,after){
    const changes=[];
    for (const [k,label] of Object.entries(fieldLabels)) {
      if (text(before?.[k])!==text(after[k])) changes.push(label+': '+(before?.[k]||'미입력')+' → '+(after[k]||'미입력'));
    }
    if (kitText(before)!==kitText(after)) changes.push('구성: '+(kitText(before)||'미등록')+'\n→ '+(kitText(after)||'미등록'));
    if (before?.binding && before.binding!==after.binding) changes.push('제원 또는 사진 변경 · 이전 승인은 사용할 수 없습니다.');
    return changes;
  }
  function apply(code){
    if (current()!==code) return;
    const unit=node('qUnitPriceInput');
    if (unit) { unit.value=approved(code)?.supply || ''; unit.dataset.sku=code; }
    const calc=node('calcPrice');
    if (calc) calc.value=approved(code)?.price||'';
    if (typeof window.studioApprovalChanged==='function') window.studioApprovalChanged(code);
    else {
      for (const slot of document.querySelectorAll('[data-studio-kit-slot]')) slot.innerHTML=window.studioApprovedKit(code);
    }
    window.recalcMargin?.();
    window.refreshOneMinQuote?.();
  }
  function openPanel(){
    const code=current();
    if (!code) return say('먼저 모델을 선택하세요.');
    const s=read(code);
    if (!s) return say('저장소를 읽지 못했습니다. 현재 브라우저의 저장 공간과 권한을 확인하세요.');
    if (node('studioApprovalDialog')) return;
    const d=document.createElement('dialog');d.id='studioApprovalDialog';d.setAttribute('aria-labelledby','scTitle');
    d.innerHTML=`
    <style>
      #studioApprovalDialog{width:min(94vw,840px);margin:auto;max-height:91dvh;padding:0;border:1px solid #cbd5e1;border-radius:18px;color:#142c44;background:#fff;overflow:auto;line-height:1.55;font-size:14px;box-shadow:0 20px 100px #11182752;overscroll-behavior:contain}
      #studioApprovalDialog::backdrop{background:#0d1e39aa}
      #studioApprovalDialog *{box-sizing:border-box;min-width:0;letter-spacing:normal}
      #studioApprovalDialog :is(input,select,textarea,button){font:inherit;border:1px solid #a3b3c7;background:white;border-radius:7px;padding:8px 9px;color:#152e47;min-height:40px;margin:0}
      #studioApprovalDialog :is(input:not([type=checkbox]),select,textarea){width:100%;font-weight:500;display:block}
      #studioApprovalDialog input[type=checkbox]{min-height:0;width:18px;height:18px;vertical-align:middle;accent-color:#115e59}
      #studioApprovalDialog button{cursor:pointer;font-weight:700}
      #studioApprovalDialog button:hover{background:#e5f0f5}
      #studioApprovalDialog .sc-ok{background:#11675a;color:white;border-color:#11675a}
      #studioApprovalDialog .sc-ok:hover{background:#0c5146}
      #studioApprovalDialog .sc-wrap{padding:16px 20px}
      #studioApprovalDialog .sc-grid,#studioApprovalDialog .sc-item{display:grid;gap:9px;grid-template-columns:repeat(2,minmax(0,1fr));margin:8px 0}
      #studioApprovalDialog .sc-item{grid-template-columns:76px 1fr 70px 70px 92px 54px;align-items:end}
      #studioApprovalDialog .sc-item button{color:#9f1239;font-size:12px}
      #studioApprovalDialog label{font-size:13px;font-weight:700}
      #studioApprovalDialog h2,#studioApprovalDialog h3{font-weight:800;margin:0;line-height:1.5}
      #studioApprovalDialog h2{font-size:19px;overflow-wrap:anywhere}
      #studioApprovalDialog h3{margin-top:16px;font-size:16px}
      #studioApprovalDialog :is(p,pre){font:inherit;font-size:13px;color:#42576e;white-space:pre-wrap;overflow-wrap:anywhere;margin:5px 0}
      #studioApprovalDialog details{padding:10px 0;border-top:1px solid #d7e0e9;margin-top:12px}
      #studioApprovalDialog summary{cursor:pointer;color:#174a71;font-weight:bold}
      #studioApprovalDialog .sc-box{background:#eef5f8;padding:12px;border-radius:10px}
      #studioApprovalDialog .sc-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:space-between}
      #studioApprovalDialog footer{position:sticky;bottom:0;background:white;border-top:1px solid #d7e0e9;padding:10px 20px}
      #studioApprovalDialog #scStatus{color:#9f1239;font-weight:700}
      @media(max-width:640px){
        #studioApprovalDialog .sc-grid{grid-template-columns:1fr}
        #studioApprovalDialog .sc-item{grid-template-columns:repeat(3,minmax(0,1fr));border-bottom:1px solid #d7e0e9;padding:9px 0}
        #studioApprovalDialog .sc-item label:nth-child(2){grid-column:span 2}
        #studioApprovalDialog .sc-controls button{font-size:12px}
        #studioApprovalDialog .sc-wrap,#studioApprovalDialog footer{padding:10px 12px}
      }
    </style>
    <div class="sc-wrap">
      <div class="sc-controls"><h2 id="scTitle">판매 옵션 검수 · ${esc(code)}</h2><button id="scClose" type="button">닫기</button></div>
      <p>이 브라우저의 해당 모델에만 저장됩니다. 실제 주문·가격·재고를 수정하거나 판매처에 전송하지 않습니다. 고객명·연락처는 적지 마세요.</p>
      <label>검토할 옵션<select id="scSelect">
        ${s.options.map((x,i)=>`<option value="${i}" ${x.name===s.selected?'selected':''}>${esc(x.name)} · v${x.rev} · ${x.status==='approved'?'승인 이력':'초안'}</option>`).join('')}
        <option value="-1">+ 새 판매 옵션</option>
      </select></label>
      <p>① 새 이름과 구성을 적고 초안을 적용하세요. ② 명판과 해당 옵션의 실물 사진을 확인한 뒤 여기서 승인하세요. 다른 옵션을 골라도 적용 전까지 현재 화면은 유지됩니다.</p>
      <div id="scPhotos" class="sc-box"></div>
      <div class="sc-grid">
        <label>판매 옵션명<input maxlength="64" data-f="name" placeholder="예: 본체 단품"></label>
        <label>구성·사진 근거 (내부 확인용)<input maxlength="120" data-f="source" placeholder="문서명 · 개정일 · 촬영본 번호"></label>
      </div>
      <h3>1세트당 구성품</h3>
      <p>실물 사진의 번호를 입력하세요. 별매 항목은 기본 견적 합계에 포함되지 않습니다.</p>
      <div id="scItems"></div>
      <button id="scAdd">＋ 구성품 추가</button>
      <details id="scTrade"><summary>판매·견적 정보 (선택)</summary>
        <p>상세페이지 승인에 가격은 필요 없습니다. 견적은 공급단가와 근거가 있을 때만 가능하며, 판매가와 공급단가는 서로 대신하지 않습니다. 미확인 값은 비워 두세요.</p>
        <div class="sc-grid">
          <label>판매가(원)<input data-f="price" inputmode="numeric" maxlength="12"></label>
          <label>재고 수량(0 포함)<input data-f="stock" inputmode="numeric" maxlength="12"></label>
          <label>카테고리 ID<input data-f="category" inputmode="numeric" maxlength="14"></label>
          <label>출고 조건<input data-f="dispatch" maxlength="120"></label>
          <label>견적 공급단가(원, 부가세 별도)<input data-f="supply" inputmode="numeric" maxlength="12"></label>
          <label>판매 정보 근거 (내부 확인용)<input data-f="tradeSource" maxlength="120" placeholder="견적 기준표 · 확인일"></label>
        </div>
      </details>
      <details><summary>판매자센터 엑셀 열 대조 · 내부 검토용</summary>
        <p>공식 양식의 열 이름 1줄만 붙여넣으세요. 주문·판매 데이터는 넣지 마세요. 현재 승인된 값은 셀 하나씩 복사할 수 있습니다. 미확인 값이나 지원하지 않는 열은 표시하지 않습니다. 등록 파일을 만들거나 전송하지 않습니다.</p>
        <textarea id="scHeader" rows="2" placeholder="엑셀에서 열 이름 한 행 복사"></textarea>
        <button id="scMap" type="button">현재 승인본과 열 대조</button><div id="scMapped"></div><p id="scMapStatus" role="status"></p>
      </details>
      <details><summary>게시 후 점검표 · 수집 없음</summary>
        <p>같은 기간·상품별로 수정 전후 총 제작시간, 파일 오류 건수, 반복 문의 수, 유효 견적 문의 수 ÷ 상세 조회 수를 별도 기록하세요. 자동 추적하지 않으며 인과관계가 입증되는 것은 아닙니다.</p>
      </details>
      <h3>직전 승인본과의 차이</h3>
      <pre class="sc-box" id="scDiff"></pre>
      <label><input type="checkbox" id="scConfirm"> 실물 사진·모델·제원과 옵션별 구성, 입력한 판매 정보의 근거를 확인했습니다.</label>
    </div>
    <footer><p role="alert" id="scStatus"></p><div class="sc-controls"><button id="scDraft">초안 적용 · 사진 확인</button><button class="sc-ok" id="scApprove">이 옵션 승인 · 적용</button></div></footer>`;
    document.body.append(d);
    const get=k=>d.querySelector('[data-f="'+k+'"]');
    const selected=()=>s.options[Number(node('scSelect').value)];
    const stateValues=()=>{
      const out={};
      for (const el of d.querySelectorAll('[data-f]')) out[el.dataset.f]=text(el.value);
      out.items=Array.from(d.querySelectorAll('.sc-item')).map(row=>Object.fromEntries(Array.from(row.querySelectorAll('[data-k]'),el=>[el.dataset.k,text(el.value)])));
      out.binding=signature(code);
      return out;
    };
    const previous=o=>o?.status==='approved'?o:o?.last;
    const tell=m=>{node('scStatus').textContent=m;};
    const opened=signature(code);
    const mapBox=node('scMapped'), mapStatus=node('scMapStatus'), mapHead=node('scHeader');
    let mapped=null, watchMap=0, copying=false, nextCopy=0;
    function clearMap(message=''){
      mapped=null;clearInterval(watchMap);watchMap=0;
      mapBox.replaceChildren();mapStatus.textContent=message;
    }
    function matchingReview(){
      const o=approved(code);
      return o && selected()?.name===s.selected && selected()?.rev===o.rev &&
        !differences(o,stateValues()).length && !window.studioApprovalIssues(code).length ? o : null;
    }
    function isCurrentMap(m){
      if (!m || m!==mapped || !d.open || !d.isConnected || mapHead.value!==m.header) return false;
      const o=matchingReview();
      return !!o && o.rev===m.rev && o.binding===m.binding;
    }
    function update(){
      node('scConfirm').checked=false;
      const next=stateValues(), old=previous(selected());
      const diffs=differences(old,next);
      node('scDiff').textContent=(old?'v'+old.rev+'와 비교\n':'최초 승인 전\n')+(diffs.join('\n')||'변경 사항 없음');
      clearMap(mapped?'입력이 바뀌었습니다. 승인 후 다시 대조하세요.':'');
      tell('');
    }
    function fill(){
      const o=selected();
      for (const el of d.querySelectorAll('[data-f]')) el.value=o?.[el.dataset.f]||'';
      get('name').readOnly=!!o;
      node('scItems').innerHTML=(o?.items?.length?o.items:[{}]).map((it,i)=>rowInput(it,i+1)).join('');
      const gaps=checkPictures(code);
      node('scPhotos').textContent=(!o || o.name!==s.selected)?'다른 옵션은 초안 적용 후 사진을 확인합니다.':gaps.length?'사진 점검 · '+gaps.join(' / '):'대표·명판·해당 옵션 구성 사진이 있습니다. 사진 속 모델과 수량을 대조하세요.';
      update();
    }
    function commit(approve){
      if (code!==current() || signature(code)!==opened) return tell('편집 중 모델·제원·사진이 바뀌었습니다. 다시 열어 확인하세요.');
      const data=stateValues(), old=selected();
      if (!isClean(data.name,64)) return tell('판매 옵션명을 입력하세요. 꺾쇠 문자는 사용할 수 없습니다.');
      if (!old && matching(s,data.name)) return tell('같은 이름의 옵션이 있습니다. 위 목록에서 선택하세요.');
      if (approve){
        if (data.name!==s.selected) return tell('먼저 초안을 적용하고 해당 옵션의 사진을 확인하세요.');
        const gaps=[...validation(data),...checkPictures(code)];
        if (gaps.length) return tell(gaps.join(' · '));
        if (!node('scConfirm').checked) return tell('변경 내용과 근거를 확인한 뒤 체크하세요.');
      }
      const before=previous(old);
      const rev=s.rev+1;
      const entry={...data,rev,status:approve?'approved':'draft',at:new Date().toISOString()};
      if (before){const {last,...clean}=before;entry.last=clean;}
      const next={code,rev,selected:data.name, options:s.options.filter(o=>o.name!==data.name).concat(entry)};
      try { save(code,s,next); } catch (e) {return tell(e.message);}
      d.close();d.remove();
      apply(code);
      say(approve?'이 기기에서 옵션을 승인했습니다. 게시 전 최종 파일을 확인하세요.':'초안을 적용했습니다. 실물 사진을 확인한 뒤 다시 승인하세요.');
    }
    d.addEventListener('close',()=>{clearMap();d.remove();},{once:true});
    d.addEventListener('input',e=>{
      if (e.target.matches('[data-f],[data-k]')) update();
      else if (e.target===mapHead) clearMap(mapped?'열 이름이 바뀌었습니다. 다시 대조하세요.':'');
    });
    d.addEventListener('click',e=>{if (e.target.matches('[data-remove]')) {e.target.closest('.sc-item').remove();update();}});
    node('scAdd').onclick=()=>{const rows=node('scItems');rows.insertAdjacentHTML('beforeend',rowInput({},rows.children.length+1));update();};
    node('scSelect').onchange=fill;
    node('scDraft').onclick=()=>commit(false);
    node('scApprove').onclick=()=>commit(true);
    node('scClose').onclick=()=>d.close();
    node('scMap').onclick=()=>{
      clearMap();
      const o=matchingReview();
      if (!o) {mapStatus.textContent='현재 선택한 변경 없는 옵션을 먼저 승인하세요.';return;}
      try{
        const m={header:mapHead.value,rev:o.rev,binding:o.binding};
        const rows=mapHeader(m.header,code);mapped=m;
        for (const [i,[label,value]] of rows.entries()){
          const row=document.createElement('div');
          row.className='sc-controls';
          const cell=document.createElement('span');
          cell.textContent=(i+1)+'. '+label+' → '+(value??'직접 확인');
          row.append(cell);
          if (value!==null){
            const b=document.createElement('button');
            b.type='button';b.textContent='값 1개 복사';b.dataset.scCopy='';
            b.setAttribute('aria-label', label+' 값 복사');
            b.onclick=async()=>{
              if (!isCurrentMap(m)) return clearMap('승인본이 바뀌었습니다. 현재 옵션을 다시 검수하세요.');
              if (copying || performance.now()<nextCopy) return;
              copying=true;
              nextCopy=performance.now()+550;
              b.disabled=true;
              try{
                if (!navigator.clipboard?.writeText) throw Error();
                await navigator.clipboard.writeText(value);
                if (isCurrentMap(m)) mapStatus.textContent=label+' 값 1개를 복사했습니다.';
              }catch(_){
                if (isCurrentMap(m)) mapStatus.textContent='복사할 수 없습니다. 표시된 값 하나를 직접 복사하세요.';
              }finally{copying=false;b.disabled=false;}
            };
            row.append(b);
          }
          mapBox.append(row);
        }
        watchMap=setInterval(()=>{
          if (!isCurrentMap(m)) clearMap('승인본이 바뀌었습니다. 현재 옵션을 다시 검수하세요.');
        },250);
      }catch(e){clearMap(e.message);}
    };
    fill();d.showModal();
  }
  window.studioOpenApproval=openPanel;

  // Quotes use the approved per-option supply price, never the retail price or placeholder.
  let quoteProduct=null, quoteKey='';
  function quote(){
    const code=current(), o=approved(code);
    // These fields belong to a single quote, not the SKU or a saved preset.
    const nextKey=JSON.stringify([code,window.studioPendingOption(code),o?.rev]);
    if (product()!==quoteProduct || quoteKey!==nextKey) {
      quoteProduct=product();quoteKey=nextKey;
      if (node('qQtyInput')) node('qQtyInput').value='1';
      if (node('qRecipientInput')) node('qRecipientInput').value='';
      if (node('calcCost')) node('calcCost').value='';
      node('officialQuoteModal')?.classList.add('hidden');
      node('quotePrintableArea')?.replaceChildren();
      window.recalcMargin?.();
    }
    const qtyText=text(node('qQtyInput')?.value), count=Number(qtyText);
    const price=node('qUnitPriceInput');
    if (price){price.value=o?.supply||'';price.dataset.sku=code;}
    const issues=window.studioApprovalIssues(code);
    if (!o || issues.length) return {error:'견적 보류: '+(issues.join(' · ')||'판매 옵션 승인 필요')};
    if (!positive(o.supply) || !o.tradeSource) return {error:'견적 보류: 판매 옵션에서 공급단가와 근거를 입력하고 승인하세요.'};
    if (!positive(qtyText)) return {error:'견적 보류: 수량은 1 이상의 정수로 입력하세요.'};
    const supply=Number(o.supply)*count;
    const vat=Math.round(supply/10),total=supply+vat;
    if (!Number.isSafeInteger(total)) return {error:'견적 보류: 수량과 단가를 확인하세요.'};
    const recipient=text(node('qRecipientInput')?.value)||'담당자';
    const num=x=>Number(x).toLocaleString('ko-KR');
    const body=`${recipient} 귀하
모델: ${code} / 선택 옵션: ${o.name}
${kitText(o)}
(수량은 구성 1세트 기준이며, 별매 품목은 금액에 포함되지 않습니다.)

공급단가 ${num(o.supply)}원 × ${num(count)}세트
공급가액 ${num(supply)}원 · 부가세 ${num(vat)}원
합계 ${num(total)}원 (부가세 포함)

출고 조건: ${o.dispatch||'확인 후 별도 안내'}
오라테크 · 1600-5157`;
    return {code,body,rev:o.rev};
  }
  window.studioQuotePreview=()=>{
    const area=node('oneMinQuotePreview');if (!area) return false;
    const q=quote();area.value=q.error||q.body;
    return !q.error;
  };
  window.studioQuoteDocument=()=>{
    const panel=node('officialQuoteModal'),sheet=node('quotePrintableArea');
    if (!panel || !sheet) return false;
    const q=quote();
    if (q.error){sheet.replaceChildren();panel.classList.add('hidden');say(q.error);return false;}
    sheet.innerHTML=`<article style="padding:32px;color:#152e47;background:white;font-family:system-ui,sans-serif"><h1 style="font-size:27px;font-weight:bold;border-bottom:3px solid #17344e;padding-bottom:14px">견적서</h1><p style="margin:14px 0">오라테크 · ${new Date().toLocaleDateString('ko-KR')} · 구성 v${q.rev}</p><div style="white-space:pre-wrap;line-height:1.7;font-size:16px;overflow-wrap:anywhere">${esc(q.body)}</div></article>`;
    panel.classList.remove('hidden');return true;
  };
  window.studioQuotePrint=()=>{
    if (!window.studioQuoteDocument()) return;
    const win=window.open('','_blank','width=900,height=800');
    if (!win){say('인쇄 창이 차단되었습니다. 팝업 허용을 확인하세요.');return;}
    win.document.title='오라테크_'+current()+'_견적서';
    win.document.body.replaceChildren(node('quotePrintableArea').firstElementChild.cloneNode(true));
    win.focus();win.print();
  };
  window.addEventListener('storage',e=>{
    const code=current();
    if (code && (e.key===key(code) || e.key===null)) {
      node('officialQuoteModal')?.classList.add('hidden');
      apply(code);
    }
  });
})();
