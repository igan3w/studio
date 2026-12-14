/**
 * Detail studio: one immutable document, one offline proof, one explicit save.
 * The file itself, not the editor CSS preview, is used for the final check.
 */
(function () {
  'use strict';

  const LIMIT = 20000000;  // conservative 20 MB per image, not per ZIP
  const MAX_H = 32000;
  const PROFILE = {
    smart: { label: '스마트스토어 · 848px', width: 424, scale: 2 },
    wide:  { label: '와이드 · 1,720px', width: 860, scale: 2 }
  };
  const sel = (node, selector) => node.querySelector(selector);
  const all = (node, selector) => Array.from(node.querySelectorAll(selector));
  const pageRoot = () => document.getElementById('previewContainer');
  const clean = () => getCleanExportHtml(pageRoot()?.innerHTML, { rewriteAssets: false });
  const text = el => String(el?.textContent || '').replace(/\s+/g, ' ').trim();
  const filename = value => String(value).replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_').slice(0, 100);
  const notify = err => showToast('내보내기 보류: ' + err.message, 'fa-circle-xmark text-rose-400');

  function snapshot() {
    const root = pageRoot(), code = String(curProduct?.code || '').trim();
    if (!root || !code || !sel(root, '.ora-mp-root')) throw Error('상품을 선택해 미리보기를 완성하세요.');
    const id = window.oraStudioIdentity?.capture?.();
    if (id && id.code !== code) throw Error('현재 상품과 편집 중인 상품이 다릅니다.');
    return { id, code, markup: clean(), approval: window.studioApprovalVersion?.(code), facts: window.studioFactRevision?.(code), photo: window.studioPhotoVersion?.(code) };
  }

  function versionMatches(s) {
    return !!s && curProduct?.code===s.code && s.approval===window.studioApprovalVersion?.(s.code) &&
      s.facts===window.studioFactRevision?.(s.code) && s.photo===window.studioPhotoVersion?.(s.code);
  }

  function same(s) {
    if (!versionMatches(s) ||
        (s.id && !window.oraStudioIdentity?.matches?.(s.id)) || s.markup !== clean())
      throw Error('상품·승인·편집 내용이 바뀌었습니다. 현재 상품에서 다시 검수하세요.');
  }

  function issues(s) {
    same(s);
    const out = window.studioReleaseIssues?.(s.code, pageRoot());
    if (!Array.isArray(out) || !s.id || !window.oraStudioIdentity?.matches)
      return ['상품·버전 검증 기능을 불러오지 못했습니다. 새로고침 후 다시 확인하세요.'];
    return out;
  }

  function approved(s) {
    const errors = issues(s);
    if (errors.length) throw Error(errors.join(' / '));
  }

  // Wait for decoding, not just "complete" (which is true for broken requests).
  async function decoded(im) {
    let timer;
    try {
      await Promise.race([
        im.decode(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Error('이미지 응답 시간 초과')), 12000); })
      ]);
      if (!im.naturalWidth || !im.naturalHeight) throw Error('사진 크기가 없습니다.');
    } catch (_) {
      throw Error((im.alt || '본문 이미지').slice(0, 60) + '을(를) 열 수 없습니다. 이미지 원본을 확인하세요.');
    } finally { clearTimeout(timer); }
  }

  function canvas(w, h) {
    if (!Number.isFinite(w * h) || w < 1 || h < 1 || h > MAX_H || w * h > 44000000)
      throw Error('기기에서 처리하기에 이미지가 너무 큽니다. 분할 ZIP을 선택하세요.');
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) throw Error('캔버스를 열 수 없습니다. 분할 ZIP을 선택하세요.');
    return ctx;
  }
  function pos(v, space) {
    if (v?.endsWith('%')) return space * parseFloat(v) / 100;
    if (v?.endsWith('px')) return parseFloat(v);
    return space / 2;
  }

  // html2canvas does not implement object-fit. Bake the contained image and its
  // padding into a transparent bitmap (or the actual cover crop) before cloning.
  async function fitPhotos(stage, scale) {
    const images = all(stage, 'img');
    images.forEach(im => { im.loading = 'eager'; });
    await Promise.all(images.map(decoded));
    const fitted = [];
    for (const im of images) {
      const style = getComputedStyle(im);
      const hero = im.matches('.ora-hero-img,[data-studio-hero]');
      const fit = hero ? 'contain' : style.objectFit;
      if (!im.offsetWidth || !im.offsetHeight || !['contain','scale-down','cover','none'].includes(fit)) continue;
      const pad = key => parseFloat(style[key]) || 0;
      const bx = pad('borderLeftWidth') + pad('paddingLeft');
      const by = pad('borderTopWidth') + pad('paddingTop');
      const w = im.clientWidth - pad('paddingLeft') - pad('paddingRight');
      const h = im.clientHeight - pad('paddingTop') - pad('paddingBottom');
      if (w < 1 || h < 1) continue;
      const iw = im.naturalWidth, ih = im.naturalHeight;
      const ratio = fit === 'cover' ? Math.max(w/iw,h/ih) :
                    fit === 'none' ? 1 : Math.min(w/iw,h/ih,fit === 'scale-down' ? 1 : Infinity);
      const [px,py] = style.objectPosition.split(/\s+/);
      const dw = iw * ratio, dh = ih * ratio;
      const ctx = canvas(Math.round(w * scale), Math.round(h * scale));
      const c = ctx.canvas;
      ctx.scale(c.width / w, c.height / h);
      if (hero) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
      ctx.drawImage(im, pos(px,w - dw), pos(py,h - dh), dw, dh);
      // Freeze the original layout before replacing the intrinsic dimensions.
      im.style.setProperty('width', style.width, 'important');
      im.style.setProperty('height', style.height, 'important');
      im.style.setProperty('object-fit', 'fill', 'important');
      im.removeAttribute('srcset'); im.removeAttribute('sizes');
      im.src = c.toDataURL('image/png');
      await decoded(im);
      if (hero) fitted.push({ im, bx, by, w, h, ref: c });
      else c.width = c.height = 1;
    }
    const origin = stage.getBoundingClientRect();
    return fitted.map(o => {
      const r = o.im.getBoundingClientRect();
      return { ...o, x: r.left - origin.left + o.bx, y: r.top - origin.top + o.by };
    });
  }

  async function stageFor(s, profile) {
    const stage = document.createElement('div');
    stage.setAttribute('aria-hidden','true'); stage.inert = true;
    stage.style.cssText = 'position:fixed;left:-14000px;top:0;z-index:-1;pointer-events:none;margin:0;padding:0;background:white;width:' + profile.width + 'px';
    stage.innerHTML = s.markup;
    // Do not re-run editor error handlers when a photo is broken.
    all(stage, 'img').forEach(im => {
      im.removeAttribute('onerror'); im.removeAttribute('onload'); im.loading = 'eager';
    });
    const source = all(stage, 'img');
    const urls = source.map(im => im.getAttribute('src')).filter(v => v && !v.startsWith('data:'));
    const converted = await preloadPosterImagesToSafeDataUrls(urls);
    source.forEach(im => {
      const u = im.getAttribute('src');
      if (!u || (!u.startsWith('data:') && !converted[u]))
        throw Error((im.alt || '본문 사진').slice(0,60) + ' 원본이 없습니다. 사진을 교체하세요.');
      if (converted[u]) im.src = converted[u];
    });
    same(s);
    document.body.appendChild(stage);
    try {
      await document.fonts?.ready;
      const heroes = await fitPhotos(stage, profile.scale);
      same(s);
      return { stage, heroes };
    } catch (err) { stage.remove(); throw err; }
  }

  // Compare the product's measured spread in the *encoded* file with its
  // undistorted reference. Quantiles suppress sparse JPEG speckles/shadows.
  function photoRatio(ctx) {
    const { width: w, height: h } = ctx.canvas;
    const d = ctx.getImageData(0,0,w,h).data;
    const rows = new Uint32Array(h), cols = new Uint32Array(w);
    let sum = 0;
    for (let y = 2; y < h-2; y++) for (let x = 2; x < w-2; x++) {
      const i = (y*w+x)*4;
      if (765-d[i]-d[i+1]-d[i+2] < 100) continue;
      rows[y]++; cols[x]++; sum++;
    }
    if (sum < 64) return 0;
    function span(axis) {
      let l = 0, r = axis.length-1, n = sum * 0.02;
      while (l < r && n > axis[l]) n -= axis[l++];
      n = sum * 0.02;
      while (r > l && n > axis[r]) n -= axis[r--];
      return r - l + 1;
    }
    return span(cols) / span(rows);
  }

  function verifyPhoto(im, hero, offset, k) {
    const {x,y,w,h,ref} = hero;
    const ctx = canvas(ref.width,ref.height);
    ctx.drawImage(im, Math.round(x*k), Math.round((y-offset)*k), Math.round(w*k), Math.round(h*k), 0,0,ref.width,ref.height);
    const a = photoRatio(ref.getContext('2d')), b = photoRatio(ctx);
    ctx.canvas.width = ctx.canvas.height = 1;
    return a && b ? Math.abs(b/a - 1) : Infinity;
  }

  async function fileOf(data, expectedW, expectedH, label, checks = []) {
    const blob = data instanceof Blob ? data : await new Promise(resolve =>
      data.toBlob(resolve, label.endsWith('png') ? 'image/png' : 'image/jpeg', 0.94));
    if (!blob?.size || blob.type!==(label.endsWith('png')?'image/png':'image/jpeg')) throw Error('파일을 해당 형식으로 인코딩하지 못했습니다. 분할 ZIP을 선택하세요.');
    if (blob.size > LIMIT) throw Error(label + ' 이미지가 20 MB를 넘습니다. 분할 ZIP이나 작은 이미지를 사용하세요.');
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image();
      im.alt = label; im.src = url;
      await decoded(im);
      if (im.naturalWidth !== expectedW || im.naturalHeight !== expectedH)
        throw Error(label + '의 실제 크기가 달라 저장을 중단했습니다.');
      const drifts = checks.map(f => f(im));
      return { name: label, width: expectedW, height: expectedH, blob, url, drifts };
    } catch (err) { URL.revokeObjectURL(url); throw err; }
  }

  function parts(stage, mode) {
    const root = sel(stage,'.ora-mp-root') || stage;
    const full = stage.scrollHeight;
    if (mode === 'jpg' || mode === 'png') return [[0,full]];
    // Capture the same layout, clipped at actual section boundaries. Never
    // rebuild the page as a list of DIVs: tables, headings and top-level
    // picture blocks must not disappear when a template is changed.
    const start = stage.getBoundingClientRect().top;
    const blocks = Array.from(root.children).filter(node => node.offsetHeight > 0);
    const cuts = [0]; let last = 0;
    for (let i = 0; i < blocks.length; i++) {
      const bottom = Math.ceil(blocks[i].getBoundingClientRect().bottom-start);
      if (last > cuts.at(-1) && (mode === 'sections' || bottom-cuts.at(-1)>2000)) cuts.push(last);
      last = bottom;
    }
    if (full > cuts.at(-1)) cuts.push(full);
    return cuts.slice(1).map((end,i) => [cuts[i],end]);
  }

  async function thumbnail(s) {
    same(s);
    const asset = sel(pageRoot(),'.ora-hero-img,[data-studio-hero]')?.getAttribute('src');
    if (!asset) throw Error('상품 상단 대표 사진이 없습니다. 대표 실물 사진을 지정하세요.');
    const src = await toSafePosterImgDataUrl(asset);
    if (!src) throw Error('대표 사진을 열 수 없습니다.');
    const im = new Image(); im.src = src; await decoded(im);
    const ctx = canvas(1000,1000);
    ctx.fillStyle = 'white'; ctx.fillRect(0,0,1000,1000);
    const k = Math.min(936/im.naturalWidth,936/im.naturalHeight);
    const w = im.naturalWidth*k, h = im.naturalHeight*k;
    ctx.drawImage(im,(1000-w)/2,(1000-h)/2,w,h);
    same(s);
    return fileOf(ctx.canvas,1000,1000,'00_' + filename(s.code) + '_대표사진_1000px.jpg');
  }

  async function bodyFiles(p, mode, profile, update) {
    const { stage, heroes } = await stageFor(p.ticket, profile);
    let sheet = null;
    try {
      const {width,scale} = profile;
      const groups = parts(stage,mode);
      const ext = mode === 'png' ? 'png' : 'jpg';
      if (!groups.length) throw Error('캡처할 본문이 없습니다.');
      if (!heroes.length) p.notes.push('상단 실물 사진 없음 · 사진 비율 미확인');
      const capture = (y,height) => html2canvas(stage, {
        y, height, width, scale, backgroundColor:'#fff', useCORS:true,
        allowTaint:false, logging:false, windowWidth:window.innerWidth,
        ignoreElements: el => el.id === 'studio-file-dialog'
      });
      // On larger devices capture once so the JPEG and ZIP share the same
      // line breaks. For long pages or constrained devices render by region.
      if (groups.length>1 && stage.scrollHeight*scale<=MAX_H &&
          stage.scrollHeight*width*scale*scale<=30000000 && window.innerWidth>640) {
        update('분할 전 본문 렌더링 중…');
        sheet = await capture(0,stage.scrollHeight);
      }
      for (let i=0; i<groups.length; i++) {
        const [top,end] = groups[i];
        const height = end-top;
        if (height * scale > MAX_H || height * width * scale * scale > 44000000)
          throw Error('한 장의 캔버스 한도를 넘습니다. 분할 ZIP을 선택하거나 긴 구간을 나누세요.');
        update('본문 렌더링 및 파일 검사 ' + (i+1) + ' / ' + groups.length);
        same(p.ticket);
        const c = sheet ? canvas(width*scale,height*scale).canvas : await capture(top,height);
        if (sheet) c.getContext('2d').drawImage(sheet,0,-top*scale);
        try {
          if (c.width !== width*scale || c.height !== height*scale) throw Error('렌더링 크기가 예상과 다릅니다.');
          const checks = heroes.filter(h => h.y>=top && h.y<end).map(h => im => verifyPhoto(im,h,top,scale));
          const name = (groups.length>1 ? String(i+1).padStart(2,'0')+'_' : '') +
            filename(p.ticket.code) + '_상세_' + c.width + 'px.' + ext;
          const f = await fileOf(c,c.width,c.height,name,checks);
          p.files.push(f);
          for (const delta of f.drifts) {
            if (!Number.isFinite(delta)) p.notes.push(name + ' · 대표 사진 윤곽 비교 불가');
            else if (delta>0.01) p.notes.push(name + ' · 대표 사진 비율 차이 ' + (100*delta).toFixed(2) + '% (허용 1%)');
          }
          if (groups.length>1 && height>2000) p.warnings.push(name + ' · 긴 구간입니다. 글자와 구성을 확인하세요.');
        } finally { c.width=c.height=1; }
      }
      if (heroes.length !== p.files.reduce((n,f)=>n+f.drifts.length,0))
        p.notes.push('대표 사진이 출력 구간에서 누락됐습니다.');
    } finally {
      if (sheet) sheet.width=sheet.height=1;
      stage.remove();
    }
  }

  function dispose(p) {
    p?.files?.forEach(f => URL.revokeObjectURL(f.url));
    if (p?.archive) URL.revokeObjectURL(p.archive);
  }
  const meta = f => f.name+' · '+f.width+'×'+f.height+'px · '+f.blob.size.toLocaleString('ko-KR')+' B';
  async function zipOf(p, label) {
    if (typeof JSZip === 'undefined') throw Error('ZIP 기능이 로드되지 않았습니다. 새로고침해 주세요.');
    const z = new JSZip();
    p.files.forEach(f => z.file(f.name,f.blob));
    z.file('확인사항.txt', [
      '모델: '+p.ticket.code,
      label,
      '대표 사진은 본문과 구분됩니다. 상세 이미지는 파일 번호 순입니다.',
      '스마트스토어 상세설명 권장 가로 848px · 이미지당 최대 20MB.',
      '이미지 내용을 직접 확인해 주세요. HTML과 스마트에디터 ONE 직접 작성은 혼용할 수 없습니다.',
      '', ...p.files.map(meta), ...p.warnings
    ].join('\n'));
    const blob = await z.generateAsync({ type:'blob', compression:'STORE' });
    // Check the packaged bytes as well as each image before packaging.
    const actual = await JSZip.loadAsync(blob, { checkCRC32: true });
    if (p.files.some(f => !actual.file(f.name))) throw Error('묶음 파일 중 누락된 이미지가 있습니다.');
    p.archive = URL.createObjectURL(blob);
    p.archiveSize = blob.size;
  }

  const markup = [
    '<style>',
    '#studio-file-dialog{padding:0;border:1px solid #344860;background:#0f1d31;color:#f8fafc;border-radius:18px;width:min(940px,97vw);max-width:98vw;max-height:95dvh;max-height:min(95dvh,1000px);margin:auto;overflow:hidden;font-family:Pretendard,system-ui,sans-serif;font-size:14px;line-height:1.5;box-shadow:0 20px 80px #0006}',
    '#studio-file-dialog::backdrop{background:rgba(2,8,23,.8)}',
    '#studio-file-dialog .pf-layout{display:flex;flex-direction:column;height:min(90dvh,960px);overflow:hidden}',
    '#studio-file-dialog .pf-line{display:flex;flex-wrap:wrap;align-items:center;gap:7px 10px}',
    '#studio-file-dialog .pf-head,#studio-file-dialog .pf-actions{padding:12px 16px;background:#14233a;border-color:#2c425e}',
    '#studio-file-dialog .pf-head{border-bottom-width:1px;max-height:43dvh;overflow:auto}',
    '#studio-file-dialog .pf-actions{border-top-width:1px;justify-content:space-between}',
    '#studio-file-dialog .pf-actions label{display:flex;align-items:center;gap:8px;cursor:pointer}',
    '#studio-file-dialog input{width:18px;height:18px;accent-color:#4adebd}',
    '#studio-file-dialog button,#studio-file-dialog select{padding:7px 12px;min-height:36px;background:#233a57;border:1px solid #526782;border-radius:9px;font:inherit;font-size:13px;color:#fff;cursor:pointer}',
    '#studio-file-dialog button[aria-pressed=true]{border-color:#9cc4ff;background:#285092}',
    '#studio-file-dialog button:disabled{cursor:default;opacity:.5}',
    '#studio-file-dialog #pf-save{background:#60e6c3;color:#082421;font-weight:800;padding:9px 20px}',
    '#studio-file-dialog #pf-errors{color:#fed7aa;white-space:pre-line;max-height:9em;overflow:auto;overflow-wrap:anywhere}',
    '#studio-file-dialog #pf-result{flex:1 1 auto;min-height:0;background:#081120;overflow:auto;overscroll-behavior:contain;padding:12px 0;position:relative}',
    '#studio-file-dialog #pf-body{margin:0 auto;background:white;text-align:left}',
    '#studio-file-dialog #pf-body img{display:block;width:100%;max-width:none;height:auto;margin:0;border:0;border-radius:0}',
    '#studio-file-dialog #pf-body img[data-thumb]{margin:0 auto 12px;max-width:190px}',
    '#studio-file-dialog .pf-muted{color:#c0d2ec;font-size:12px}',
    '#studio-file-dialog details{font-size:12px;overflow-wrap:anywhere}',
    '#studio-file-dialog summary{cursor:pointer;color:#bae6fd}',
    '#studio-file-dialog #pf-files{white-space:pre-line;color:#c9d7ed}',
    '#studio-file-dialog #pf-state{font-size:13px;margin:5px 0}',
    '#studio-file-dialog #pf-close{margin-left:auto}',
    '@media(max-width:540px){#studio-file-dialog .pf-head,#studio-file-dialog .pf-actions{padding:9px 10px}#studio-file-dialog button,#studio-file-dialog select{padding:6px 9px}#studio-file-dialog #pf-save{width:100%}#studio-file-dialog .pf-actions label{font-size:12px}}',
    '</style>',
    '<div class="pf-layout"><div class="pf-head">',
    '<div class="pf-line" style="margin-bottom:8px"><strong id="pf-title">파일 검수</strong><button id="pf-close" type="button">닫기</button></div>',
    '<div class="pf-line"><select aria-label="출력 설정" id="pf-profile"></select>',
    '<div class="pf-line" id="pf-widths" aria-label="검수 폭">',
    '<button type="button" data-width="360">360</button><button type="button" data-width="390" aria-pressed="true">390</button><button type="button" data-width="430">430</button>',
    '</div><span class="pf-muted">px</span></div>',
    '<div id="pf-state" role="status" aria-live="polite"></div><div role="alert" id="pf-errors"></div>',
    '<details id="pf-list"><summary>파일별 크기와 사진 비율</summary><p id="pf-files"></p>',
    '<a href="https://help.sell.smartstore.naver.com/faq/content.help?faqId=3923" rel="noopener noreferrer" target="_blank" style="text-decoration:underline">네이버 상세설명: 가로 848px 권장 · 이미지당 최대 20MB</a></details>',
    '</div><div id="pf-result" tabindex="0" aria-label="인코딩된 이미지 검수"><div id="pf-body" style="width:390px"></div></div>',
    '<div class="pf-line pf-actions"><label><input type="checkbox" id="pf-ok"> 모델·제원·사진·글자 잘림을 직접 확인했습니다.</label>',
    '<button id="pf-save" disabled type="button">검수 후 저장</button></div></div>'
  ].join('');

  let current = null;
  async function openProof(mode = 'jpg', posterList = null) {
    if (current?.open) { current.focus(); return; }
    let ticket;
    try {
      ticket = snapshot();
      if (posterList?.length) posterList.forEach(po => validatePoster(po));
    } catch (err) { notify(err); return; }
    const modal = document.createElement('dialog');
    current = modal;
    modal.id = 'studio-file-dialog';
    modal.setAttribute('aria-labelledby','pf-title');
    modal.setAttribute('data-html2canvas-ignore','true');
    modal.innerHTML = markup;
    const el = id => sel(modal,'#pf-'+id);
    const title = {jpg:'상세 JPG',png:'상세 PNG',zip:'분할 ZIP',sections:'섹션별 ZIP',
      thumbnail:'대표 사진',poster:'포스터',posterSlices:'포스터 분할 ZIP',insertPoster:'포스터 삽입'}[mode];
    const insert = mode==='insertPoster';
    el('title').textContent = ticket.code + ' · ' + title + ' 검수';
    if (insert) el('ok').parentElement.append(' 삽입 후에는 상세페이지 최종 검수를 다시 진행하세요.');
    const profile = el('profile');
    Object.entries(PROFILE).forEach(([key,opt]) => profile.add(new Option(opt.label,key)));
    profile.hidden = mode==='thumbnail' || !!posterList;
    if (profile.hidden) profile.style.display = 'none';
    document.body.appendChild(modal);
    modal.showModal();
    let proof = null, busy = false;
    let activeWidth = 390;
    el('close').onclick = () => modal.close();
    modal.addEventListener('close', () => {
      if (!busy) dispose(proof);
      modal.remove();
      if (current===modal) current = null;
    }, {once:true});
    function center() {
      const pane = el('result');
      pane.scrollLeft = Math.max(0,(activeWidth-pane.clientWidth)/2);
    }
    all(modal,'[data-width]').forEach(b => b.onclick = () => {
      activeWidth = +b.dataset.width;
      el('body').style.width = activeWidth+'px';
      all(modal,'[data-width]').forEach(x => x.setAttribute('aria-pressed',String(b === x)));
      center();
    });
    const blockers = msg => {
      el('errors').textContent = msg ? (insert ? '삽입 보류 · ' : '저장 보류 · ') + msg : '';
      el('ok').disabled = !!msg; el('ok').checked = false;
      el('save').disabled = true;
    };
    el('ok').onchange = () => { el('save').disabled = !el('ok').checked || busy; };
    el('save').onclick = () => {
      if (busy || !proof?.ready || el('ok').disabled || !el('ok').checked || proof.notes.length) return;
      try {
        approved(proof.ticket);
        posterList?.forEach(validatePoster);
        if (insert) {
          insertReviewed(posterList,proof.ticket);
          modal.close();
          showToast('검수한 포스터를 현재 상세페이지에 넣었습니다. 최종 검수를 다시 진행하세요.');
          return;
        }
        const a = document.createElement('a');
        a.href = proof.archive || proof.files[0].url;
        a.download = proof.archive ? filename(ticket.code) + '_' + title.replace(/ ZIP$/, '') + '.zip' : proof.files[0].name;
        document.body.appendChild(a); a.click(); a.remove();
        el('state').textContent = '다운로드를 요청했습니다. 브라우저의 다운로드 목록을 확인하세요.';
      } catch (err) { blockers(err.message); }
    };
    async function render() {
      if (busy) return;
      busy = true; profile.disabled = true;
      el('body').replaceChildren(); el('files').textContent = ''; el('list').open = false;
      dispose(proof);
      proof = { ticket, files:[], notes:[], warnings:[], ready:false };
      const p = proof;
      blockers(''); el('ok').disabled = true;
      function progress(str) {
        if (!modal.open) throw Error('검수 취소');
        el('state').textContent = str;
      }
      try {
        const initial = issues(ticket);
        progress('원본 이미지와 화면 상태 확인 중…');
        const conf = PROFILE[profile.value];
        if (mode==='thumbnail' || mode==='zip') {
          try { p.files.push(await thumbnail(ticket)); }
          catch (err) {
            if (mode === 'thumbnail') throw err;
            p.notes.push(err.message);
          }
        }
        if (posterList) await posterFiles(p,posterList,mode==='posterSlices');
        else if (mode!=='thumbnail') await bodyFiles(p,mode,conf,progress);
        progress('파일 무결성 확인 중…');
        if (p.files.length === 0) throw Error('검수할 파일이 없습니다.');
        if (!insert && (mode==='zip' || mode==='sections' || mode==='posterSlices' || p.files.length>1))
          await zipOf(p, posterList ? '포스터' : conf.label);
        const gates = [...new Set([...initial,...issues(ticket),...p.notes])];
        let ratioCount = 0;
        for (const f of p.files) {
          const im = document.createElement('img');
          im.alt = f.name; im.src = f.url;
          if (mode==='zip' && f.name.startsWith('00_')) im.dataset.thumb='1';
          el('body').appendChild(im);
          ratioCount += f.drifts.length;
        }
        center();
        el('result').scrollTop=0;
        const label = p.archive ? p.files.length+'장 · ZIP '+p.archiveSize.toLocaleString('ko-KR')+' B' : meta(p.files[0]);
        progress((gates.length?'검수 전용 · ':'실제 파일 · ') + label +
          (ratioCount && !p.notes.length ? ' · 대표 사진 윤곽 오차 1% 이내' : ''));
        el('files').textContent = p.files.map(f => meta(f) + f.drifts.map(d =>
            ' · 대표 사진 윤곽 차이 ' + (Number.isFinite(d)?(100*d).toFixed(2)+'%':'미확인')).join('')
          ).concat(p.warnings).join('\n');
        blockers(gates.join('\n'));
        p.ready = !gates.length;
        el('save').textContent = p.ready ? (insert ? '확인한 포스터 삽입' : '확인한 파일 저장') : (insert ? '검수 전용 · 삽입 보류' : '검수 전용 · 저장 보류');
      } catch (err) {
        el('state').textContent = '파일을 만들지 못했습니다.';
        blockers(err.message || '이미지 변환 오류');
      } finally {
        if (!modal.open) dispose(p);
        busy = false; profile.disabled = false;
      }
    }
    profile.onchange = render;
    await render();
  }

  // No plain JSON marker can approve raster pixels. The section object and its
  // exact image must have passed the real-file confirmation in this tab.
  const posterTickets = new WeakMap(), inserted = new WeakMap();
  let proofNumber = 0;
  function bindPoster(po, s) {
    same(s);
    if (po.code!==s.code || (po.factRevision||'')!==(s.facts||''))
      throw Error('포스터의 모델 또는 제원 버전이 현재 판본과 다릅니다.');
    const immutable = Object.freeze({...po});
    posterTickets.set(immutable,s);
    return immutable;
  }
  function validatePoster(po) {
    const s = posterTickets.get(po);
    if (!s || po.code !== s.code || (po.factRevision||'')!==(s.facts||''))
      throw Error('이 상품에서 만든 최신 포스터를 선택하세요.');
    same(s);
    return s;
  }
  function latestPoster(po) {
    try {validatePoster(po);return true;} catch {return false;}
  }
  function posterSectionProof(cs,code) {
    const p = inserted.get(cs);
    return p && p.ticket.code===code && cs.code===code && p.factRevision===cs.factRevision &&
      p.src===cs.imgUrl && cs.type==='FULL_IMAGE' && versionMatches(p.ticket) ? p.mark : '';
  }
  function posterApproved(code,img) {
    const mark = img?.dataset?.studioPosterProof;
    if (!mark || !Array.isArray(curProduct?.customSections)) return false;
    const src = img.getAttribute('src');
    return curProduct.customSections.some(cs => cs?.imgUrl===src && posterSectionProof(cs,code)===mark);
  }
  function insertReviewed(list,ticket) {
    approved(ticket);
    if (!Array.isArray(list) || !list.length) throw Error('삽입할 포스터를 선택하세요.');
    list.forEach(validatePoster);
    const current = Array.isArray(curProduct.customSections)?curProduct.customSections:[];
    if (list.some(po=>current.some(cs=>cs?.type==='FULL_IMAGE'&&cs.imgUrl===po.dataUrl)))
      throw Error('같은 포스터 이미지를 이미 추가했습니다.');
    const add = list.map(po=>{
      const cs={type:'FULL_IMAGE',code:po.code,factRevision:po.factRevision,title:po.title,imgUrl:po.dataUrl};
      const {markup, id, ...versions} = ticket;
      inserted.set(cs,{ticket:versions, mark:'poster-review-'+(++proofNumber), factRevision:cs.factRevision, src:cs.imgUrl});
      return cs;
    });
    curProduct.customSections = current.concat(add);
    try { renderMasterpieceHtml(); }
    catch (err) {
      curProduct.customSections = current;
      renderMasterpieceHtml();
      throw err;
    }
  }
  async function posterPixels(c,heroes,scale) {
    if (!heroes.length) throw Error('포스터 대표 사진 원본을 열지 못했습니다.');
    const proof=await fileOf(c,c.width,c.height,'포스터.jpg',heroes.map(h=>im=>verifyPhoto(im,h,0,scale)));
    try {
      if (proof.drifts.some(d=>!Number.isFinite(d)||d>0.01))
        throw Error('포스터에서 대표 사진 윤곽 비율을 확인하지 못했습니다. 원본을 확인하세요.');
      return await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('포스터 파일을 읽지 못했습니다.'));
        reader.readAsDataURL(proof.blob);
      });
    } finally {URL.revokeObjectURL(proof.url);}
  }
  async function posterFiles(p, list, split) {
    for (const [i,po] of list.entries()) {
      validatePoster(po);
      const im = new Image(); im.src=po.dataUrl; await decoded(im);
      const w=im.naturalWidth, h=im.naturalHeight;
      if (w!==po.width || h!==po.height) throw Error('포스터의 실제 크기와 원본 기록이 다릅니다.');
      if (!split) {
        const raw=atob(po.dataUrl.split(',')[1] || '');
        const blob=new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:'image/jpeg'});
        p.files.push(await fileOf(blob,w,h,filename(po.code)+'_'+(i+1)+'_포스터_'+w+'px.jpg'));
        continue;
      }
      const step=split ? Math.round(w * 2000 / 860) : h;
      const ctx=canvas(w,h);
      ctx.drawImage(im,0,0);
      for (let y=0, j=0; y<h; j++) {
        let cut = Math.min(h,y+step);
        if (cut<h) {
          // Pick a quiet boundary in the last 15%, never extending a part.
          const start = Math.max(y+1,Math.floor(cut - step*0.15));
          const d=ctx.getImageData(0,start,w,cut-start).data;
          let low=Infinity;
          for (let row=0;row<d.length/(w*4);row+=2) {
            let energy=0;
            for (let x=2;x<w-4;x+=4) {
              const k=(row*w+x)*4;
              energy += Math.abs(d[k]-d[k+16])+Math.abs(d[k+1]-d[k+17])+Math.abs(d[k+2]-d[k+18]);
            }
            if (energy<=low) { low=energy; cut=start+row; }
          }
        }
        const part=canvas(w,cut-y);
        part.drawImage(ctx.canvas,0,y,w,cut-y,0,0,w,cut-y);
        const label=filename(po.code)+'_'+(i+1)+'_포스터_'+String(j+1).padStart(2,'0')+'_'+w+'px.jpg';
        p.files.push(await fileOf(part.canvas,w,cut-y,label));
        part.canvas.width=part.canvas.height=1;
        y=cut;
      }
      ctx.canvas.width=ctx.canvas.height=1;
    }
  }

  async function copyHtml() {
    try {
      const s = snapshot();
      approved(s);
      const html = getCleanExportHtml(s.markup,{ rewriteAssets: true }).replace(/\sdata-studio-poster-proof="[^"]*"/g,'');
      if (!html) throw Error('복사할 본문이 없습니다.');
      if (!navigator.clipboard?.writeText) throw Error('브라우저의 클립보드 쓰기 권한을 확인하세요.');
      await navigator.clipboard.writeText(html);
      showToast('HTML 복사 완료 · 스마트에디터 ONE 직접 작성과 혼용하지 마세요.');
    } catch (err) { notify(err); }
  }
  window.openStudioFileProof = openProof;
  window.studioPosterApproved = posterApproved;
  window.studioFileTools = Object.freeze({snapshot, fitPhotos, posterSectionProof, posterPixels, latestPoster, bindPoster, copyHtml});
})();
