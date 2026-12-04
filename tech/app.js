(() => {
  'use strict';
  const data = window.APP_DATA;
  const subjects = data.subjects;
  const $ = id => document.getElementById(id);
  const fmt = n => new Intl.NumberFormat('zh-TW').format(n);
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = value => String(value).toLowerCase().replace(/臺/g, '台').replace(/\s/g, '');
  const state = { query: '', school: '', comparison: '', selected: new Set(), mode: 'all', sort: 'school', limit: 40 };

  $('total-programs').textContent = fmt(data.programs.length);
  $('total-schools').textContent = fmt(data.schools.length);
  $('school').insertAdjacentHTML('beforeend', data.schools.map(s => `<option value="${s.code}">${escape(s.name)}（${s.code}）</option>`).join(''));
  $('subject-options').innerHTML = subjects.map(s => `<label class="subject-option"><input type="checkbox" value="${s}"><span>${s}</span><small>${fmt(data.programs.filter(p => p.subjects.includes(s)).length)}</small></label>`).join('');

  function filtered() {
    const q = normalize(state.query);
    const selected = [...state.selected];
    const rows = data.programs.filter(p => {
      if (q && !normalize(`${p.name}${p.school}${p.schoolCode}${p.rule116?.code || ''}${p.standard?.code || ''}`).includes(q)) return false;
      if (state.school && p.schoolCode !== state.school) return false;
      if (state.comparison && p.change !== state.comparison) return false;
      if (!selected.length) return true;
      if (state.mode === 'any') return selected.some(s => p.subjects.includes(s));
      if (state.mode === 'exact') return p.subjects.length === selected.length && selected.every(s => p.subjects.includes(s));
      return selected.every(s => p.subjects.includes(s));
    });
    if (state.sort === 'name') rows.sort((a,b) => a.name.localeCompare(b.name,'zh-Hant') || a.schoolCode.localeCompare(b.schoolCode));
    if (state.sort === 'subjectCount') rows.sort((a,b) => b.subjects.length - a.subjects.length || a.id.localeCompare(b.id));
    if (state.sort === 'score') rows.sort((a,b) => (parseFloat(b.standard?.score) || -1) - (parseFloat(a.standard?.score) || -1) || a.id.localeCompare(b.id));
    return rows;
  }

  function tags(items, added = [], removed = []) {
    return `<div class="tags">${subjects.map(s => `<span class="tag-slot">${items.includes(s) ? `<span class="tag ${added.includes(s) ? 'added' : removed.includes(s) ? 'removed' : ''}">${s}</span>` : ''}</span>`).join('')}</div>`;
  }

  function rowHtml(p) {
    const change = p.change === 'changed' ? '<span class="change-pill changed">科目有變動</span>' : p.change === 'unmatched' ? '<span class="change-pill unmatched-pill">待核對</span>' : '';
    const old = p.previous ? tags(p.previous.subjects, [], p.removed) : '<span class="unmatched">無對應紀錄</span>';
    const score = `<button class="standard-button" type="button" data-id="${p.id}"><strong>${p.standard ? escape(p.standard.score) : '116'}</strong><small>${p.standard ? '115 最低標準' : '甄試分則'} ↗</small></button>`;
    const prevLink = p.previous ? `<a class="pdf-link" href="${encodeURI(p.previous.pdf)}#page=${p.previous.page}" data-pdf-program-id="${p.id}" data-pdf-year="115" target="_blank" rel="noopener noreferrer">115 PDF ↗</a>` : '';
    return `<tr><td data-label="116 校系"><span class="program-name">${escape(p.name)}</span><span class="program-code">${p.schoolCode} · 116 代碼 ${p.rule116.code}${p.standard ? ` · 115 代碼 ${p.standard.code}` : ''}</span>${change}</td><td data-label="學校"><span class="school-name">${escape(p.school)}</span></td><td data-label="116 參採">${tags(p.subjects,p.added)}</td><td data-label="115 參採">${old}</td><td data-label="標準與甄試">${score}</td><td data-label="原始資料"><div class="pdf-links"><a class="pdf-link" href="${encodeURI(p.pdf)}#page=${p.page}" data-pdf-program-id="${p.id}" data-pdf-year="116" target="_blank" rel="noopener noreferrer">116 PDF ↗</a>${prevLink}</div></td></tr>`;
  }

  function chart(id, labels, values) {
    const max = Math.max(1,...values);
    $(id).innerHTML = labels.map((label,i) => `<div class="bar-row"><span class="bar-label">${label}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.round(values[i]/max*100)}%"></span></span><span class="bar-value">${fmt(values[i])}</span></div>`).join('');
  }

  let current = [];
  function render() {
    current = filtered();
    $('result-count').textContent = fmt(current.length);
    $('result-rows').innerHTML = current.slice(0,state.limit).map(rowHtml).join('');
    $('showing-count').textContent = current.length ? `顯示 ${fmt(Math.min(state.limit,current.length))}／${fmt(current.length)} 筆` : '顯示 0 筆';
    $('show-more').hidden = current.length <= state.limit;
    $('empty-state').hidden = current.length !== 0;
    $('insight-scope').textContent = `目前範圍：${current.length === data.programs.length ? '全部校系' : `${fmt(current.length)} 筆符合條件的校系`}`;
    for (const kind of ['changed','same','unmatched']) $(`${kind}-count`).textContent = fmt(current.filter(p => p.change === kind).length);
    chart('subject-chart', subjects, subjects.map(s => current.filter(p => p.subjects.includes(s)).length));
    chart('count-chart', ['0 科','1 科','2 科','3 科','4 科','5 科','6 科'], Array.from({length:7},(_,i) => current.filter(p => p.subjects.length === i).length));
  }

  function openStandard(p) {
    const s = p?.standard;
    const r = p?.rule116;
    if (!r) return;
    $('standards-title').textContent = `${p.school} ${p.name}`;
    $('standards-description').textContent = `116 志願代碼 ${r.code} · 該校分則第 ${r.detailPdfPage} 頁${s ? ` · 115 志願代碼 ${s.code}` : ' · 115 無對應紀錄'}`;
    const fields = [
      ['115 學測成績最低篩選標準', s?.score || '無對應紀錄'],
      ['115 APCS 超額篩選最低標準（級分）', s?.apcsLevel || '無對應紀錄'],
      ['115 APCS 超額篩選標準加權成績', s?.apcsScore || '無對應紀錄']
    ];
    $('standards-fields').innerHTML = fields.map(([label,value]) => `<div><dt>${escape(label)}</dt><dd class="${/^\d/.test(value) ? 'score-value' : 'score-missing'}">${escape(value)}</dd></div>`).join('');
    $('standards-weights').innerHTML = subjects.map(subject => {
      const weight116 = r.weights[subject];
      const weight115 = s?.weights[subject];
      return `<tr><th scope="row">${subject}</th><td class="${weight116 === null ? 'weight-unused' : 'weight-pending'}">${weight116 === null ? '—' : `× ${Number(weight116).toFixed(2)}`}</td><td class="${weight115 == null ? 'weight-unused' : 'weight-used'}">${!s ? '無對應' : weight115 === null ? '—' : `× ${Number(weight115).toFixed(2)}`}</td></tr>`;
    }).join('');
    const review = items => items?.length ? `<ul>${items.map(item => `<li>${escape(item)}</li>`).join('')}</ul>` : '<span class="second-stage-empty">無對應紀錄</span>';
    $('second-stage-review-116').innerHTML = review(r.secondStage.reviewItems);
    $('second-stage-review-115').innerHTML = review(s?.secondStage.reviewItems);
    const scored116 = r.secondStage.scoringItems;
    const scored115 = s?.secondStage.scoringItems || [];
    const items = [...new Set([...scored116.map(x => x.item), ...scored115.map(x => x.item)])];
    const ratioCell = (entries,item,missing) => {
      const entry = entries.find(x => x.item === item);
      const value = missing ? '無對應' : entry ? entry.ratio || '—' : '未列';
      return `<td class="${entry?.ratio ? 'second-stage-ratio' : 'second-stage-empty'}">${escape(value)}</td>`;
    };
    $('second-stage-ratios').innerHTML = items.map(item => `<tr><th scope="row">${escape(item)}</th>${ratioCell(scored116,item,false)}${ratioCell(scored115,item,!s)}</tr>`).join('');
    const maxOrder = Math.max(0,...scored116.map(x => x.tieBreakOrder),...scored115.map(x => x.tieBreakOrder));
    $('tie-break-rows').innerHTML = Array.from({length:maxOrder},(_,i) => {
      const order = i + 1;
      const item116 = scored116.find(x => x.tieBreakOrder === order)?.item || '—';
      const item115 = s ? scored115.find(x => x.tieBreakOrder === order)?.item || '—' : '無對應';
      return `<tr><th scope="row">${order}</th><td>${escape(item116)}</td><td>${escape(item115)}</td></tr>`;
    }).join('');
    $('standards-detail-116').href = `${encodeURI(r.detailPdf)}#page=${r.detailPdfPage}`;
    $('standards-detail-116').dataset.pdfY = r.detailY;
    $('standards-detail-116').dataset.pdfCode = r.code;
    $('standards-detail-116').dataset.pdfNameRect = r.detailNameRect.join(',');
    $('standards-source').hidden = !s;
    $('standards-detail').hidden = !s;
    if (s) {
      $('standards-source').href = `data/115_第一階段最低篩選標準.pdf#page=${s.page}`;
      $('standards-source').dataset.pdfY = s.pageY;
      $('standards-source').dataset.pdfCode = s.code;
      $('standards-detail').href = `${encodeURI(s.detailPdf)}#page=${s.detailPdfPage}`;
      $('standards-detail').dataset.pdfY = s.detailY;
      $('standards-detail').dataset.pdfCode = s.code;
      $('standards-detail').dataset.pdfNameRect = s.detailNameRect.join(',');
    }
    const dialog = $('standards-dialog');
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open','');
  }

  function closeStandard() {
    const dialog = $('standards-dialog');
    if (dialog.close) dialog.close(); else dialog.removeAttribute('open');
  }

  let documentReturnFocus;
  let pdfDocument;
  let pdfRenderTask;
  let pdfLoadingTask;
  let pdfGeneration = 0;
  let pdfPageNumber = 1;
  let pdfPageRequest = 0;
  let pdfjsPromise;
  let pdfFileUrl;
  let pdfTargetPage = 0;
  let pdfTargetY = 0;
  let pdfTargetCode = '';
  let pdfTargetRect = null;

  function showPdfError(error) {
    $('document-page-status').textContent = 'PDF 載入失敗';
    $('document-page-prev').disabled = true;
    $('document-page-next').disabled = true;
    $('document-page-retry').hidden = false;
    console.error('PDF preview failed', error);
  }

  async function showPdfPage(pageNumber, generation = pdfGeneration) {
    if (!pdfDocument || generation !== pdfGeneration) return;
    const request = ++pdfPageRequest;
    pdfPageNumber = Math.max(1, Math.min(pdfDocument.numPages, pageNumber));
    const targeted = pdfPageNumber === pdfTargetPage && pdfTargetY > 0;
    $('document-description').textContent = `第 ${pdfPageNumber} 頁${targeted ? ` · 志願代碼 ${pdfTargetCode}` : ''}`;
    $('document-original').href = `${pdfFileUrl}#page=${pdfPageNumber}`;
    $('document-page-status').textContent = `第 ${pdfPageNumber}／${pdfDocument.numPages} 頁`;
    $('document-page-prev').disabled = pdfPageNumber === 1;
    $('document-page-next').disabled = pdfPageNumber === pdfDocument.numPages;
    $('document-name-marker').hidden = true;
    if (pdfRenderTask) {
      pdfRenderTask.cancel();
      try { await pdfRenderTask.promise; } catch (_) { /* Cancelled render. */ }
    }
    try {
      const page = await pdfDocument.getPage(pdfPageNumber);
      if (generation !== pdfGeneration || request !== pdfPageRequest) return;
      const canvas = $('document-page-canvas');
      const availableWidth = Math.max(200, $('document-pdf-viewer').clientWidth - 32);
      const base = page.getViewport({scale: 1});
      const scale = Math.min(2, availableWidth / base.width);
      const viewport = page.getViewport({scale});
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      $('document-sheet').style.width = `${Math.round(viewport.width)}px`;
      $('document-sheet').style.height = `${Math.round(viewport.height)}px`;
      canvas.width = Math.round(viewport.width * pixelRatio);
      canvas.height = Math.round(viewport.height * pixelRatio);
      canvas.style.width = `${Math.round(viewport.width)}px`;
      canvas.style.height = `${Math.round(viewport.height)}px`;
      pdfRenderTask = page.render({canvasContext: canvas.getContext('2d'), viewport, transform: pixelRatio === 1 ? null : [pixelRatio, 0, 0, pixelRatio, 0, 0]});
      await pdfRenderTask.promise;
      if (generation === pdfGeneration && request === pdfPageRequest) {
        canvas.setAttribute('aria-label', `PDF 第 ${pdfPageNumber} 頁${targeted ? `，志願代碼 ${pdfTargetCode}` : ''}`);
        const viewer = $('document-pdf-viewer');
        if (targeted) {
          if (pdfTargetRect) {
            const marker = $('document-name-marker');
            marker.style.left = `${Math.round(pdfTargetRect[0] * scale)}px`;
            marker.style.top = `${Math.round(pdfTargetRect[1] * scale)}px`;
            marker.style.width = `${Math.round((pdfTargetRect[2] - pdfTargetRect[0]) * scale)}px`;
            marker.style.height = `${Math.round((pdfTargetRect[3] - pdfTargetRect[1]) * scale)}px`;
            marker.hidden = false;
          }
          const targetTop = Math.max(0, (pdfTargetRect ? pdfTargetRect[1] : pdfTargetY - 5) * scale);
          viewer.scrollTop = Math.max(0, targetTop + 16 - viewer.clientHeight * .24);
        } else viewer.scrollTop = 0;
      }
    } catch (error) {
      if (error?.name !== 'RenderingCancelledException' && generation === pdfGeneration) showPdfError(error);
    }
  }

  async function loadLocalPdf(url, pageNumber, targetY = 0, targetCode = '', targetRect = null) {
    const generation = ++pdfGeneration;
    pdfFileUrl = url.href.split('#')[0];
    pdfPageNumber = pageNumber;
    pdfTargetPage = pageNumber;
    pdfTargetY = targetY;
    pdfTargetCode = targetCode;
    pdfTargetRect = targetRect;
    pdfRenderTask?.cancel();
    pdfRenderTask = undefined;
    const previousTask = pdfLoadingTask;
    pdfLoadingTask = undefined;
    if (previousTask) previousTask.destroy().catch(() => {});
    pdfDocument = undefined;
    $('document-page-status').textContent = 'PDF 載入中…';
    $('document-page-prev').disabled = true;
    $('document-page-next').disabled = true;
    $('document-page-retry').hidden = true;
    $('document-page-canvas').removeAttribute('aria-label');
    $('document-name-marker').hidden = true;
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
      let task;
      try {
        pdfjsPromise ||= import('./vendor/pdf.mjs').catch(error => { pdfjsPromise = undefined; throw error; });
        const pdfjs = await pdfjsPromise;
        if (generation !== pdfGeneration) return;
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.mjs', location.href).href;
        task = pdfjs.getDocument({url: pdfFileUrl, disableRange: true, disableStream: true});
        pdfLoadingTask = task;
        const document = await task.promise;
        if (generation !== pdfGeneration) { task.destroy().catch(() => {}); return; }
        pdfDocument = document;
        await showPdfPage(pageNumber, generation);
        return;
      } catch (error) {
        if (generation !== pdfGeneration) return;
        lastError = error;
        if (task) {
          try { await task.destroy(); } catch (_) { /* Failed request. */ }
          if (pdfLoadingTask === task) pdfLoadingTask = undefined;
        }
        if (attempt === 0) {
          $('document-page-status').textContent = '正在重新載入 PDF…';
          await new Promise(resolve => setTimeout(resolve, 700));
        }
      }
    }
    if (generation === pdfGeneration) showPdfError(lastError);
  }

  function closeDocument() {
    const dialog = $('document-dialog');
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
    pdfGeneration++;
    pdfPageRequest++;
    pdfRenderTask?.cancel();
    pdfRenderTask = undefined;
    if (pdfLoadingTask) pdfLoadingTask.destroy().catch(() => {});
    pdfLoadingTask = undefined;
    pdfDocument = undefined;
    pdfTargetPage = 0;
    pdfTargetY = 0;
    pdfTargetCode = '';
    pdfTargetRect = null;
    $('document-frame').removeAttribute('src');
    if (documentReturnFocus?.isConnected) documentReturnFocus.focus();
  }

  function openDocument(link) {
    const dialog = $('document-dialog');
    if (dialog.open) return;
    const p = link.dataset.pdfProgramId && data.programs.find(program => program.id === link.dataset.pdfProgramId);
    const url = new URL(link.href);
    const page = Number(url.hash.match(/^#page=(\d+)/)?.[1] || 1);
    const localPdf = url.origin === location.origin && url.pathname.toLowerCase().endsWith('.pdf');
    const title = p ? `${p.school} ${p.name} ${link.dataset.pdfYear} 原始 PDF` : link.textContent.replace(/[↗↓]/g,'').trim();
    documentReturnFocus = link;
    $('document-title').textContent = title;
    $('document-description').textContent = localPdf || p ? `第 ${page} 頁` : url.hostname;
    $('document-help').hidden = url.origin === location.origin;
    $('document-frame').title = title;
    $('document-original').href = link.href;
    $('document-pdf-viewer').hidden = !localPdf;
    $('document-frame').hidden = localPdf;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open','');
    const rect = link.dataset.pdfNameRect?.split(',').map(Number);
    const targetRect = rect?.length === 4 && rect.every(Number.isFinite) ? rect : null;
    if (localPdf) loadLocalPdf(url, page, Number(link.dataset.pdfY || 0), link.dataset.pdfCode || '', targetRect);
    else $('document-frame').src = link.href;
  }

  function exportCsv() {
    const headers = ['116校系','學校','學校代碼','116參採科目','115參採科目','年度比較','116志願代碼','115志願代碼','115第一階段學測最低篩選標準','115 APCS最低級分','115 APCS加權成績',...subjects.map(s => `116${s}權重`),...subjects.map(s => `115${s}權重`),'116複試評分項目','115複試評分項目','116甄試評分比率','115甄試評分比率','116同分參酌順序','115同分參酌順序','116原始PDF','115原始PDF'];
    const quote = value => `"${String(value ?? '').replace(/"/g,'""')}"`;
    const lines = [headers, ...current.map(p => {
      const r = p.rule116;
      const s = p.standard;
      const review = x => x?.reviewItems.join('、') || '';
      const ratios = x => x?.scoringItems.map(({item,ratio}) => `${item}：${ratio || '—'}`).join('；') || '';
      const order = x => x?.scoringItems.map(({item,tieBreakOrder}) => `${tieBreakOrder}. ${item}`).join('；') || '';
      return [p.name,p.school,p.schoolCode,p.subjects.join('、'),p.previous?.subjects.join('、') || '',p.change,r.code,s?.code || '',s?.score || '',s?.apcsLevel || '',s?.apcsScore || '',...subjects.map(subject => r.weights[subject] ?? ''),...subjects.map(subject => s?.weights[subject] ?? ''),review(r.secondStage),review(s?.secondStage),ratios(r.secondStage),ratios(s?.secondStage),order(r.secondStage),order(s?.secondStage),p.pdf,p.previous?.pdf || ''];
    })];
    const blob = new Blob(['\ufeff'+lines.map(row => row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = '116_115_四技申請入學參採科目比較.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }

  $('search').addEventListener('input',e => {state.query=e.target.value;state.limit=40;render();});
  $('school').addEventListener('change',e => {state.school=e.target.value;state.limit=40;render();});
  $('comparison').addEventListener('change',e => {state.comparison=e.target.value;state.limit=40;render();});
  $('sort').addEventListener('change',e => {state.sort=e.target.value;render();});
  $('subject-options').addEventListener('change',e => {if (e.target.checked) state.selected.add(e.target.value); else state.selected.delete(e.target.value);state.limit=40;render();});
  document.querySelectorAll('input[name="subject-mode"]').forEach(input => input.addEventListener('change',e => {state.mode=e.target.value;state.limit=40;render();}));
  $('reset-filters').addEventListener('click',() => {state.query='';state.school='';state.comparison='';state.selected.clear();state.mode='all';state.sort='school';state.limit=40;$('search').value='';$('school').value='';$('comparison').value='';$('sort').value='school';document.querySelectorAll('#subject-options input').forEach(i => i.checked=false);document.querySelector('input[name="subject-mode"][value="all"]').checked=true;render();});
  $('show-more').addEventListener('click',() => {state.limit+=40;render();});
  $('export-csv').addEventListener('click',exportCsv);
  $('result-rows').addEventListener('click',e => {const button=e.target.closest('button[data-id]');if(button) openStandard(data.programs.find(p => p.id===button.dataset.id));});
  $('standards-close').addEventListener('click',closeStandard);
  $('standards-done').addEventListener('click',closeStandard);
  $('standards-dialog').addEventListener('click',e => {if(e.target===$('standards-dialog')) closeStandard();});
  document.addEventListener('click',e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest?.('a[target="_blank"]');
    if (!link || link.hasAttribute('data-direct-open')) return;
    const url = new URL(link.href);
    if (!['http:','https:','file:'].includes(url.protocol)) return;
    e.preventDefault();
    openDocument(link);
  });
  $('document-close').addEventListener('click',closeDocument);
  $('document-done').addEventListener('click',closeDocument);
  $('document-dialog').addEventListener('cancel',e => {e.preventDefault();closeDocument();});
  $('document-page-prev').addEventListener('click',() => showPdfPage(pdfPageNumber - 1));
  $('document-page-next').addEventListener('click',() => showPdfPage(pdfPageNumber + 1));
  $('document-page-retry').addEventListener('click',() => loadLocalPdf(new URL($('document-original').href), pdfPageNumber, pdfTargetY, pdfTargetCode, pdfTargetRect));
  render();
})();
