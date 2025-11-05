// ACV inventory with Firestore sync + anonymous auth
(function(){
  const $ = (id)=>document.getElementById(id);
  const elTbody = $('tbody'), elEmpty=$('emptyMsg'), elSN=$('sn'), elModelSel=$('modelSel'),
        elAddModelBtn=$('addModelBtn'), elHomeSel=$('homeSel'), elAddHomeBtn=$('addHomeBtn'),
        elAdd=$('addBtn'), elQ=$('q'), elErr=$('err');

  const qrModal=$('qrModal'), qrClose=$('qrClose'), copyLink=$('copyLink'), qrContent=$('qrContent');
  const labelsModal=$('labelsModal'), labelsClose=$('labelsClose'), labelsPrint=$('labelsPrint'), labelsGrid=$('labelsGrid');
  const moveModal=$('moveModal'), mvLoc=$('mvLoc'), mvUntil=$('mvUntil'), mvCancel=$('mvCancel'), mvSave=$('mvSave');
  const notifyBtn=$('notifyBtn'), notifyModal=$('notifyModal'), notifyEnabled=$('notifyEnabled'),
        notifyEmails=$('notifyEmails'), notifyWebhook=$('notifyWebhook'), notifyCancel=$('notifyCancel'),
        notifySave=$('notifySave'), notifyTest=$('notifyTest');
  const exportBtn=$('exportBtn'), importInput=$('importInput');
  const scanBtn=$('scanBtn'), scanClose=$('scanClose'), scanModal=$('scanModal'), video=$('video'),
        scanCanvas=$('scanCanvas'), scanMsg=$('scanMsg');

  const uid = ()=> 'id-' + Math.random().toString(36).slice(2,8) + Date.now().toString(36);
  const today = ()=> new Date().toISOString().slice(0,10);
  const baseURL = ()=> (window.location.origin + window.location.pathname).replace(/index\.html$/, '');
  const linkFor = (id)=> baseURL() + '#screen=' + encodeURIComponent(id);
  const escapeHTML = (s)=> String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  function showError(msg){ elErr.style.display='block'; elErr.textContent='Error: '+msg; }
  function clearError(){ elErr.style.display='none'; elErr.textContent=''; }

  const auth = window.FB.auth;
  const db   = window.FB.db;

  let currentMoveId = null;
  let latestRows = [];

  auth.signInAnonymously().then(()=>{ initRealtime(); }).catch(e=> showError('Firebase auth failed: '+e.message));

  const colScreens = ()=> db.collection('acv_screens');
  const docMeta    = ()=> db.collection('acv_meta').doc('global');
  const colNotified= ()=> db.collection('acv_notified');

  function initRealtime(){
    docMeta().onSnapshot(snap=>{
      const data = snap.exists ? snap.data() : {notify:{enabled:false, emails:'', webhook:''}};
      window._notify = data.notify || {enabled:false, emails:'', webhook:''};
    });
    colScreens().orderBy('sn').onSnapshot(snap=>{
      const rows=[]; snap.forEach(doc=> rows.push(doc.data())); latestRows = rows;
      render(rows);
    });
  }

  function render(rows){
    const q=(elQ.value||'').toLowerCase();
    const filtered=rows.filter(s=> !q || (s.sn||'').toLowerCase().includes(q) || (s.model||'').toLowerCase().includes(q) || (s.home||'').toLowerCase().includes(q) || (s.loc||'').toLowerCase().includes(q));
    elTbody.innerHTML='';
    elEmpty.style.display = filtered.length ? 'none' : 'block';
    filtered.forEach(s=>{
      const tr=document.createElement('tr'); tr.dataset.id=s.id;
      addCell(tr, s.sn);
      addCell(tr, s.model || '—');
      addCell(tr, s.home || '—');
      addCell(tr, s.loc || '—');
      addCell(tr, s.until || '—');
      const statusCell=document.createElement('td');
      let status='At storage', cls='status ok';
      if(s.loc){ if(s.until && s.until < today()){ status='Past due'; cls='status warn'; } else { status='Out on location'; cls='status warn'; } }
      const span=document.createElement('span'); span.className=cls; span.textContent=status; statusCell.appendChild(span);
      tr.appendChild(statusCell);
      const actions=document.createElement('td');
      actions.appendChild(btn('Move…', ()=>openMove(s.id)));
      actions.appendChild(space());
      actions.appendChild(btn('Return', ()=>returnScreen(s.id)));
      actions.appendChild(space());
      actions.appendChild(btn('Edit', ()=>editScreen(s.id)));
      actions.appendChild(space());
      actions.appendChild(btn('QR', ()=>openQR(s.id)));
      actions.appendChild(space());
      actions.appendChild(btnDanger('Delete', ()=>deleteScreen(s.id)));
      tr.appendChild(actions);
      elTbody.appendChild(tr);
    });
  }

  function addCell(tr, txt){ const td=document.createElement('td'); td.textContent=txt; tr.appendChild(td); }
  function space(){ const s=document.createElement('span'); s.style.marginRight='6px'; return s; }
  function btn(t,fn){ const b=document.createElement('button'); b.className='btn small'; b.textContent=t; b.onclick=fn; return b; }
  function btnDanger(t,fn){ const b=btn(t,fn); b.className+=' danger'; return b; }

  elAdd.addEventListener('click', async ()=>{
    clearError();
    const sn=(elSN.value||'').trim();
    const model=(elModelSel.value||'').trim();
    const home=(elHomeSel.value||'').trim();
    if(!sn) return showError('Please enter a storage number.');
    if(!home) return showError('Please choose a storage area (or add a new one).');
    const id=uid();
    await colScreens().doc(id).set({id,sn,model,home,loc:'',until:''});
    elSN.value='';
  });

  function openMove(id){
    currentMoveId=id;
    colScreens().doc(id).get().then(doc=>{
      const s=doc.data();
      mvLoc.value = s && s.loc ? s.loc : '';
      mvUntil.value = s && s.until ? s.until : '';
      $('moveModal').style.display='flex';
    });
  }
  mvCancel.addEventListener('click', ()=>{ $('moveModal').style.display='none'; currentMoveId=null; });
  mvSave.addEventListener('click', async ()=>{
    if(!currentMoveId) return;
    const loc=(mvLoc.value||'').trim();
    const until=(mvUntil.value||'').trim();
    if(!loc) return showError('Please enter a location name.');
    await colScreens().doc(currentMoveId).update({loc, until});
    $('moveModal').style.display='none'; currentMoveId=null;
    checkDueAndMaybeEmail();
  });

  async function returnScreen(id){ await colScreens().doc(id).update({loc:'', until:''}); }
  async function editScreen(id){
    const doc=await colScreens().doc(id).get(); if(!doc.exists) return;
    const s=doc.data();
    const newsn=prompt('Edit storage number:', s.sn); if(newsn===null) return;
    const newhome=prompt('Edit storage area (home):', s.home); if(newhome===null) return;
    if(!newsn.trim()) return showError('Storage number required.');
    if(!newhome.trim()) return showError('Storage area required.');
    await colScreens().doc(id).update({sn:newsn.trim(), home:newhome.trim()});
  }
  async function deleteScreen(id){ if(!confirm('Delete this screen?')) return; await colScreens().doc(id).delete(); }

  // Export / Import cloud data
  exportBtn.addEventListener('click', async ()=>{
    const snap=await colScreens().get();
    const rows=[]; snap.forEach(d=>rows.push(d.data()));
    const metaSnap=await docMeta().get();
    const state={screens:rows, notify:(metaSnap.exists? metaSnap.data().notify: {enabled:false, emails:'', webhook:''})};
    const blob=new Blob([JSON.stringify(state,null,2)], {type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download='acv-live-inventory-backup.json'; a.click();
    URL.revokeObjectURL(a.href);
  });
  importInput.addEventListener('change', e=>{
    const f=e.target.files && e.target.files[0]; if(!f) return;
    const r=new FileReader();
    r.onload=async ()=>{
      try{
        const obj=JSON.parse(String(r.result));
        if(!obj || !Array.isArray(obj.screens)) throw new Error('Invalid file');
        const batch=db.batch();
        const cur=await colScreens().get();
        cur.forEach(doc=> batch.delete(doc.ref));
        obj.screens.forEach(s=>{
          const id=s.id||uid();
          batch.set(colScreens().doc(id), {id, sn:String(s.sn||''), model:String(s.model||''), home:String(s.home||''), loc:String(s.loc||''), until:String(s.until||'')});
        });
        batch.set(docMeta(), {notify: obj.notify || {enabled:false, emails:'', webhook:''}}, {merge:true});
        await batch.commit();
      }catch(err){ showError(err.message); }
    };
    r.readAsText(f);
  });

  // Labels / QR
  $('printLabels').addEventListener('click', async ()=>{
    const snap=await colScreens().orderBy('sn').get();
    labelsGrid.innerHTML='';
    if(snap.empty){ labelsGrid.textContent='No screens yet.'; }
    snap.forEach(doc=>{
      const s=doc.data();
      const card=document.createElement('div'); card.className='qr-card';
      const title=document.createElement('div'); title.style.fontWeight='600'; title.textContent=s.sn;
      const sub=document.createElement('div'); sub.className='muted'; sub.textContent=(s.model||'') + (s.model&&s.home?' — ':'') + (s.home||'');
      const link=document.createElement('div'); link.className='muted'; link.style.fontSize='12px'; link.textContent=linkFor(s.id);
      const holder=document.createElement('div'); holder.style.width='200px'; holder.style.height='200px';
      new QRCode(holder, {text: linkFor(s.id), width: 200, height: 200, correctLevel: QRCode.CorrectLevel.M});
      card.appendChild(title); if(s.model||s.home) card.appendChild(sub); card.appendChild(holder); card.appendChild(link);
      labelsGrid.appendChild(card);
    });
    labelsModal.style.display='flex';
  });
  labelsClose.addEventListener('click', ()=> labelsModal.style.display='none');
  labelsPrint.addEventListener('click', ()=> window.print());

  // QR per screen
  function openQR(id){
    colScreens().doc(id).get().then(doc=>{
      const s=doc.data(); const linkStr=linkFor(id);
      qrContent.innerHTML='';
      const title=document.createElement('div'); title.style.fontWeight='600'; title.textContent=s.sn + (s.model?' — '+s.model:'');
      const holder=document.createElement('div'); new QRCode(holder, {text: linkStr, width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M});
      const link=document.createElement('div'); link.className='muted'; link.style.fontSize='12px'; link.textContent=linkStr;
      qrContent.appendChild(title); qrContent.appendChild(holder); qrContent.appendChild(link);
      copyLink.onclick = ()=>{ navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(linkStr) : alert('Link: '+linkStr); };
      qrModal.style.display='flex';
    });
  }
  $('qrClose').addEventListener('click', ()=> qrModal.style.display='none');

  // Scanner
  scanBtn.addEventListener('click', startScan);
  function startScan(){
    scanMsg.textContent='Starting camera...';
    scanModal.style.display='flex';
    if(navigator.mediaDevices && navigator.mediaDevices.getUserMedia){
      navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}}).then(stream=>{
        video.srcObject=stream; video.play();
        scanMsg.textContent='Point the camera at a screen label.';
        tick();
      }).catch(err=> scanMsg.textContent='Camera error: '+err.message );
    } else { scanMsg.textContent='Camera not supported in this browser.'; }
  }
  function stopScan(){
    scanModal.style.display='none';
    const st = video.srcObject;
    if(st){ st.getTracks().forEach(t=>t.stop()); }
  }
  scanClose.addEventListener('click', stopScan);
  function tick(){
    if(video.readyState===4){
      const w=video.videoWidth, h=video.videoHeight;
      scanCanvas.width=w; scanCanvas.height=h;
      const ctx=scanCanvas.getContext('2d');
      ctx.drawImage(video,0,0,w,h);
      try{
        const img=ctx.getImageData(0,0,w,h);
        const code=jsQR(img.data, w, h);
        if(code && code.data){
          handleScanPayload(code.data);
          stopScan(); return;
        }
      }catch(e){}
    }
    requestAnimationFrame(tick);
  }
  function handleScanPayload(text){
    let id=null;
    if(text.indexOf('#screen=')>=0){
      id = decodeURIComponent(text.split('#screen=')[1].split('&')[0]);
      location.hash = '#screen='+encodeURIComponent(id);
    } else if(text.indexOf('id-')===0){
      id = text; location.hash='#screen='+encodeURIComponent(id);
    } else { alert('QR recognized, but not for this app: '+text); return; }
  }

  // Email alerts
  notifyBtn.addEventListener('click', async ()=>{
    const snap = await docMeta().get();
    const notify = snap.exists ? (snap.data().notify||{enabled:false, emails:'', webhook:''}) : {enabled:false, emails:'', webhook:''};
    notifyEnabled.checked = !!notify.enabled;
    notifyEmails.value = notify.emails || '';
    notifyWebhook.value = notify.webhook || '';
    notifyModal.style.display='flex';
  });
  notifyCancel.addEventListener('click', ()=> notifyModal.style.display='none');
  notifySave.addEventListener('click', async ()=>{
    await docMeta().set({ notify:{ enabled: !!notifyEnabled.checked, emails: (notifyEmails.value||'').trim(), webhook: (notifyWebhook.value||'').trim() } }, {merge:true});
    notifyModal.style.display='none';
    checkDueAndMaybeEmail();
  });
  notifyTest.addEventListener('click', async ()=>{
    const emails=(notifyEmails.value||'').split(',').map(e=>e.trim()).filter(Boolean);
    if(!emails.length) return alert('Add at least one recipient email first.');
    const hook=(notifyWebhook.value||'').trim(); if(!hook) return alert('Add a webhook URL first.');
    const payload = buildEmailPayload([], emails, true);
    try{ await postToWebhook(hook, payload); alert('Test sent (check your flow).'); }catch(err){ alert('Test failed: '+err.message); }
  });

  function getPastDueDocs(){
    const t=today();
    return colScreens().where('loc','!=','').get().then(snap=>{
      const items=[];
      snap.forEach(d=>{ const s=d.data(); if(s.until && s.until < t) items.push(s); });
      return items;
    });
  }

  function buildEmailPayload(items, emails, isTest){
    const now=new Date();
    const subject = isTest ? '[TEST] ACV: Email alerts are connected' : 'ACV: Past-due screen returns ('+items.length+')';
    const lines=[];
    if(isTest){ lines.push('This is a test to confirm your webhook/email setup works.'); }
    if(items.length){
      lines.push('The following screens are past their return date:');
      lines.push('');
      items.forEach(s=> lines.push('- '+s.sn + (s.model? ' ('+s.model+')':'') + ' — home: '+s.home + ' — out at: '+(s.loc||'—') + ' — due: '+(s.until||'—') + ' — link: '+linkFor(s.id)) );
    } else if(!isTest){ lines.push('No past-due screens at the moment.'); }
    const text=lines.join('\n');
    const html = '<p style="font-family:system-ui,Segoe UI,Roboto,Arial">'+
      (isTest? '<strong>This is a test.</strong>':'')+
      (items.length? '<div>The following screens are past their return date:</div>':'<div>No past‑due screens.</div>')+
      '<ul>'+ items.map(s=>'<li><strong>'+escapeHTML(s.sn)+'</strong>'+ (s.model? ' ('+escapeHTML(s.model)+')':'' )+ ' — home: '+escapeHTML(s.home)+' — out at: '+escapeHTML(s.loc||'—')+' — due: '+escapeHTML(s.until||'—')+' — <a href="'+linkFor(s.id)+'">open</a></li>').join('') +'</ul>'+
      '<div style="font-size:12px;color:#6b7280">Sent '+now.toLocaleString()+'</div>'+
    '</p>';
    return { to: emails, subject, text, html, count: items.length };
  }

  function postToWebhook(url, payload){
    return fetch(url, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)}).then(res=>{
      if(!res.ok) return res.text().then(t=>{ throw new Error('HTTP '+res.status+': '+t); });
      return res.text().catch(()=>'');
    });
  }

  async function checkDueAndMaybeEmail(){
    const metaSnap = await docMeta().get();
    const notify = metaSnap.exists ? (metaSnap.data().notify||{enabled:false, emails:'', webhook:''}) : {enabled:false, emails:'', webhook:''};
    if(!notify.enabled || !notify.webhook || !notify.emails) return;
    const emails = notify.emails.split(',').map(e=>e.trim()).filter(Boolean);
    if(!emails.length) return;

    const due = await getPastDueDocs();
    if(!due.length) return;

    // naive send (no global de-dupe) — simplest; you can open the site in only one device for sending to avoid duplicates
    const payload = buildEmailPayload(due, emails, false);
    try{ await postToWebhook(notify.webhook, payload); }catch(err){ console.warn('Email webhook failed:', err); }
  }

  document.addEventListener('keydown', (e)=>{
    if(e.key==='Escape'){
      notifyModal.style.display='none'; moveModal.style.display='none'; qrModal.style.display='none'; labelsModal.style.display='none'; scanModal.style.display='none';
    }
  });

  // Add model/home quick-adds
  elAddModelBtn.addEventListener('click', ()=>{
    const name=prompt('New model name:'); if(name===null) return;
    if(!name.trim()) return;
    const opt=document.createElement('option'); opt.textContent=name.trim(); opt.value=name.trim(); elModelSel.appendChild(opt); elModelSel.value=name.trim();
  });
  elAddHomeBtn.addEventListener('click', ()=>{
    const name=prompt('New storage area:'); if(name===null) return;
    if(!name.trim()) return;
    const opt=document.createElement('option'); opt.textContent=name.trim(); opt.value=name.trim(); elHomeSel.appendChild(opt); elHomeSel.value=name.trim();
  });

})();