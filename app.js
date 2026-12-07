let QCM = [];
const EMBED = {};
const STORE_KEY = 'tssr_qcm_state';

let DRILLS = ['Tout'], CPS = ['Tout'];
let SUIVI = null;          // feuille de suivi du plan (suivi.json)
let view = 'qcm';          // 'qcm' | 'suivi'

function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

// ---- état persistant : résultats par question + commentaires (localStorage, réembarqués à l'export) ----
function loadState(){
  let s = {};
  try{ s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); }catch(e){ s = {}; }
  const base = {stats:{}, comments:{}};
  const emb = Object.assign({stats:{}, comments:{}}, EMBED);
  const st = Object.assign(base, s);
  // l'état embarqué complète ce qui manque localement (ouverture sur un autre appareil)
  Object.keys(emb.stats).forEach(k=>{ if(!(k in st.stats)) st.stats[k]=emb.stats[k]; });
  Object.keys(emb.comments).forEach(k=>{ if(!(k in st.comments)) st.comments[k]=emb.comments[k]; });
  return st;
}
let state = loadState();
function persist(){ try{ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }catch(e){} }

function record(id, ok){
  const s = state.stats[id] || {seen:0, good:0, last:null};
  s.seen++; if(ok) s.good++; s.last = ok;
  state.stats[id] = s; persist();
}
function saveComment(id, val){
  if(val && val.trim()!==''){ state.comments[id]=val; } else { delete state.comments[id]; }
  persist();
}

// maîtrise d'un ensemble = questions dont la dernière réponse est juste / total de l'ensemble
function mastery(list){
  const tot = list.length; if(!tot) return null;
  const good = list.filter(q=> state.stats[q.id] && state.stats[q.id].last===true).length;
  return {good, tot, pct: Math.round(100*good/tot)};
}

function exportHtml(){
  const blob = new Blob([JSON.stringify(state,null,1)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'qcm_tssr_progression_'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url), 3000);
}
function importState(){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = ()=>{
    const f = inp.files && inp.files[0]; if(!f) return;
    f.text().then(txt=>{
      try{
        const s = JSON.parse(txt);
        state = {stats: Object.assign({}, state.stats, s.stats||{}), comments: Object.assign({}, state.comments, s.comments||{})};
        persist(); buildDeck(); render();
      }catch(e){ alert('Fichier de progression illisible.'); }
    });
  };
  inp.click();
}

// ---- session en cours ----
let axis='drill';          // 'drill' | 'cp'
let filter='Tout';
let onlyErrors=false, onlyCommented=false;
let deck=[], pos=0, answers={}, finished=false, commentOpen=false;

function pool(){
  let list = QCM.filter(q=> filter==='Tout' || (axis==='drill' ? q.drill===filter : q.cp===filter));
  if(onlyErrors) list = list.filter(q=> state.stats[q.id] && state.stats[q.id].last===false);
  if(onlyCommented) list = list.filter(q=> !!state.comments[q.id]);
  return list;
}
function buildDeck(){
  deck = shuffle(pool().map(q=>({q, order: shuffle([0,1,2,3])})));
  pos=0; answers={}; finished=false; commentOpen=false;
}
function setAxis(a){ axis=a; filter='Tout'; buildDeck(); render(); }
function setFilter(f){ filter=f; buildDeck(); render(); }
function toggleErrors(){ onlyErrors=!onlyErrors; if(onlyErrors) onlyCommented=false; buildDeck(); render(); }
function toggleCommented(){ onlyCommented=!onlyCommented; if(onlyCommented) onlyErrors=false; buildDeck(); render(); }
function restart(){ buildDeck(); render(); }
function replayErrorsOfRun(){
  const wrong = deck.filter(c=> answers[c.q.id]!==undefined && answers[c.q.id]!==c.q.ok);
  deck = shuffle(wrong.map(c=>({q:c.q, order: shuffle([0,1,2,3])})));
  pos=0; answers={}; finished=false; commentOpen=false; render();
}

function choose(idx){
  const card = deck[pos];
  if(answers[card.q.id]!==undefined) return;
  answers[card.q.id] = idx;
  record(card.q.id, idx===card.q.ok);
  render();
}
function goNext(){
  commentOpen=false;
  if(pos < deck.length-1){ pos++; } else { finished=true; }
  render(); window.scrollTo(0,0);
}
function goBack(){ if(pos>0){ pos--; commentOpen=false; finished=false; render(); } }

function runScore(){
  const done = deck.filter(c=> answers[c.q.id]!==undefined);
  const good = done.filter(c=> answers[c.q.id]===c.q.ok).length;
  return {done: done.length, good};
}

// ---- feuille de suivi du plan ----
function showSuivi(){ view='suivi'; render(); window.scrollTo(0,0); }
function showQcm(){ view='qcm'; render(); window.scrollTo(0,0); }

function suiviBar(done, tot){
  const pct = tot ? Math.round(100*done/tot) : 0;
  return `<div class="sv-bar"><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><div class="score-line"><span>${done}/${tot} faits</span><span><b>${pct}%</b></span></div></div>`;
}
function suiviItem(it){
  const fait = it.statut==='fait';
  const qs = QCM.filter(q=> q.drill===it.id);
  let qcm = '';
  if(qs.length){
    const m = mastery(qs);
    const seen = qs.some(q=> state.stats[q.id]);
    qcm = `<span class="sv-qcm ${seen && m.pct>=90?'ok':''}">QCM ${seen?(m.pct+'%'):'—'}</span>`;
  }
  const meta = fait ? `${esc(it.date||'')}${it.mode?(' · '+esc(it.mode)):''}` : (it.ordre ? `séance ${it.ordre}` : (it.ordre===0 ? 'chaque séance' : 'à faire'));
  return `<div class="sv-item ${fait?'done':''}">
    <span class="sv-check">${fait?'✓':'○'}</span>
    <span class="sv-id">${esc(it.id)}</span>
    <span class="sv-body"><span class="sv-title">${esc(it.titre)}</span><span class="sv-meta">${meta}</span></span>
    ${qcm}
  </div>`;
}
function renderSuivi(){
  const root=document.getElementById('root');
  const head = `
    <header>
      <div class="brand"><b>TSSR</b> · Suivi du plan</div>
      <div class="head-right"><button class="icon-btn" id="btn-quiz" title="Revenir au QCM">◀ QCM</button></div>
    </header>`;
  if(!SUIVI){
    root.innerHTML = head + `<main><div class="empty"><div class="big">Suivi introuvable</div><div class="small">Ouvre l'appli une première fois avec une connexion.</div></div></main>`;
    document.getElementById('btn-quiz').addEventListener('click', showQcm);
    return;
  }
  const items = SUIVI.tour.flatMap(p=> p.items);
  const done = items.filter(i=> i.statut==='fait').length;
  const next = items.filter(i=> i.statut!=='fait' && i.ordre>0).sort((a,b)=> a.ordre-b.ordre)[0];
  const auto = SUIVI.autonomie || [];
  const autoDone = auto.filter(i=> i.statut==='fait').length;
  const phases = SUIVI.tour.map(p=>{
    const d = p.items.filter(i=> i.statut==='fait').length;
    return `<section class="sv-phase"><div class="sv-phase-head"><span>${esc(p.phase)}</span><span class="sv-count">${d}/${p.items.length}</span></div>${p.items.map(suiviItem).join('')}</section>`;
  }).join('');
  root.innerHTML = head + `
    <main class="sv-main">
      <section class="sv-phase">
        <div class="sv-phase-head"><span>Tour en guidé</span><span class="sv-count">${done}/${items.length}</span></div>
        ${suiviBar(done, items.length)}
        ${next?`<div class="sv-next">Prochain : <b>${esc(next.id)}</b> ${esc(next.titre)}</div>`:''}
      </section>
      ${phases}
      <section class="sv-phase">
        <div class="sv-phase-head"><span>Autonomie (à partir de janvier)</span><span class="sv-count">${autoDone}/${auto.length}</span></div>
        ${suiviBar(autoDone, auto.length)}
        ${auto.map(suiviItem).join('')}
      </section>
      <div class="sv-note">${esc(SUIVI.note||'')}</div>
    </main>
    <footer>Mis à jour le ${esc(SUIVI.maj||'')}</footer>`;
  document.getElementById('btn-quiz').addEventListener('click', showQcm);
}

function render(){
  if(view==='suivi'){ renderSuivi(); return; }
  const root=document.getElementById('root');
  const cats = axis==='drill' ? DRILLS : CPS;
  const chipsHtml = cats.map(c=>{
    const list = QCM.filter(q=> c==='Tout' || (axis==='drill'? q.drill===c : q.cp===c));
    const m = mastery(list);
    const anySeen = list.some(q=> state.stats[q.id]);
    return `<button class="chip ${filter===c?'active':''}" data-cat="${esc(c)}">${esc(c)}${anySeen?`<span class="pct">${m.pct}%</span>`:''}</button>`;
  }).join('');
  const nErr = QCM.filter(q=> state.stats[q.id] && state.stats[q.id].last===false).length;
  const nCom = Object.keys(state.comments).length;
  const sc = runScore();

  const head = `
    <header>
      <div class="brand"><b>TSSR</b> · QCM</div>
      <div class="head-right">
        <button class="icon-btn" id="btn-suivi" title="Suivi du plan : fait et restant à faire">📋</button>
        <button class="icon-btn ${onlyErrors?'on':''}" id="btn-errors" title="Ne rejouer que les questions ratées au dernier passage">✗ ${nErr}</button>
        <button class="icon-btn ${onlyCommented?'on-amber':''}" id="btn-commented" title="N'afficher que les questions commentées">💬${nCom?(' '+nCom):''}</button>
        <button class="icon-btn" id="btn-export" title="Sauvegarder ma progression (fichier .json)">⬇</button>
        <button class="icon-btn" id="btn-import" title="Restaurer une progression sauvegardée">⬆</button>
        <button class="icon-btn" id="btn-shuffle" title="Recommencer et mélanger">⟳</button>
      </div>
    </header>
    <div class="controls">
      <div class="segmented">
        <button class="seg ${axis==='drill'?'active':''}" id="ax-drill">Par drill</button>
        <button class="seg ${axis==='cp'?'active':''}" id="ax-cp">Par compétence</button>
      </div>
      <div class="chips">${chipsHtml}</div>
    </div>`;

  const all = mastery(QCM);
  const foot = `<footer>${QCM.length} questions · ${DRILLS.length-1} drills<br>Maîtrise globale (dernière réponse juste) : <b>${all.good}/${all.tot} · ${all.pct}%</b></footer>`;

  if(deck.length===0){
    root.innerHTML = head + `<main><div class="empty"><div class="big">Aucune question</div><div class="small">${onlyErrors?'Aucune erreur enregistrée sur ce filtre. Bien joué.':onlyCommented?'Aucune question commentée sur ce filtre.':'Ce filtre ne contient pas de question.'}</div></div></main>` + foot;
    bind(); return;
  }

  if(finished){
    const pct = sc.done ? Math.round(100*sc.good/sc.done) : 0;
    const wrong = sc.done - sc.good;
    root.innerHTML = head + `
      <main><div class="result">
        <div class="small">Série terminée · ${esc(filter)}${onlyErrors?' · erreurs':''}</div>
        <div class="big ${pct>=90?'ok':''}">${pct}%</div>
        <div class="small">${sc.good} juste${sc.good>1?'s':''} sur ${sc.done}${pct>=90?' — objectif de 90 % atteint.':' — objectif : 90 % ou plus, deux fois de suite.'}</div>
        <div class="row">
          <button class="nav btn-back" id="btn-restart">Rejouer tout</button>
          <button class="nav btn-next" id="btn-replay-wrong" ${wrong?'':'disabled'}>${wrong?('Mes '+wrong+' erreur'+(wrong>1?'s':'')):'Aucune erreur'}</button>
        </div>
      </div></main>` + foot;
    bind();
    document.getElementById('btn-restart').addEventListener('click', restart);
    const rw=document.getElementById('btn-replay-wrong'); if(rw && wrong) rw.addEventListener('click', replayErrorsOfRun);
    return;
  }

  const card = deck[pos], q = card.q;
  const picked = answers[q.id];
  const answered = picked!==undefined;
  const letters = ['A','B','C','D'];
  const optsHtml = card.order.map((ai,k)=>{
    let cls='';
    if(answered){
      if(ai===q.ok) cls='good';
      else if(ai===picked) cls='bad';
      else cls='dim';
    }
    return `<button class="opt ${cls}" data-ai="${ai}" ${answered?'disabled':''}><span class="letter">${letters[k]}</span><span>${esc(q.a[ai])}</span></button>`;
  }).join('');
  const isOk = answered && picked===q.ok;
  const verdict = answered ? `<div class="verdict ${isOk?'':'ko'}"><div class="head">${isOk?(q.en?'✓ Correct':'✓ Juste'):(q.en?'✗ Wrong':'✗ Faux')}</div>${esc(q.exp)}</div>` : '';
  const hasC = !!state.comments[q.id];
  const commentHtml = `
    <div class="comment-area">
      <button class="comment-btn ${hasC?'has':''}" id="btn-comment">${hasC?'💬 Modifier le commentaire':'💬 Ajouter un commentaire'}</button>
      ${commentOpen?`<textarea class="comment-input" id="comment-input" placeholder="Note ici ce qui n'est pas clair sur cette question…">${esc(state.comments[q.id]||'')}</textarea>`:''}
    </div>`;

  root.innerHTML = head + `
    <main>
      <div class="progress-track"><div class="progress-fill" style="width:${((pos+1)/deck.length)*100}%"></div></div>
      <div class="score-line"><span>Question ${pos+1}/${deck.length}</span><span>Série : <b>${sc.good}/${sc.done}</b></span></div>
      <div class="card">
        <div class="card-top">
          <div class="tags"><span class="tag">${esc(q.drill)}</span><span class="tag cp">${esc(q.cp)}</span>${q.en?'<span class="tag en">EN</span>':''}</div>
          <span class="kind-label">${hasC?'💬':''}${state.stats[q.id]?('vue '+state.stats[q.id].seen+'×'):'nouvelle'}</span>
        </div>
        <div class="question">${esc(q.q)}</div>
        <div class="options">${optsHtml}</div>
        ${verdict}
        ${commentHtml}
      </div>
      <div class="actions">
        <button class="nav btn-back" id="btn-back" ${pos===0?'disabled':''}>◀ Préc.</button>
        <button class="nav btn-next" id="btn-next" ${answered?'':'disabled'}>${pos===deck.length-1?'Résultat':'Suivante'}</button>
      </div>
    </main>` + foot;

  bind();
  document.querySelectorAll('.opt').forEach(b=> b.addEventListener('click', ()=> choose(parseInt(b.dataset.ai,10))));
  document.getElementById('btn-next').addEventListener('click', goNext);
  document.getElementById('btn-back').addEventListener('click', goBack);
  document.getElementById('btn-comment').addEventListener('click', ()=>{ commentOpen=!commentOpen; render(); });
  const ci=document.getElementById('comment-input');
  if(ci){ ci.addEventListener('input', e=> saveComment(q.id, e.target.value)); }
}

function bind(){
  document.getElementById('ax-drill').addEventListener('click', ()=>setAxis('drill'));
  document.getElementById('ax-cp').addEventListener('click', ()=>setAxis('cp'));
  document.querySelectorAll('.chip').forEach(ch=> ch.addEventListener('click', ()=> setFilter(ch.dataset.cat)));
  document.getElementById('btn-errors').addEventListener('click', toggleErrors);
  document.getElementById('btn-commented').addEventListener('click', toggleCommented);
  document.getElementById('btn-export').addEventListener('click', exportHtml);
  document.getElementById('btn-import').addEventListener('click', importState);
  document.getElementById('btn-shuffle').addEventListener('click', restart);
  document.getElementById('btn-suivi').addEventListener('click', showSuivi);
}

fetch('suivi.json', {cache:'no-cache'})
  .then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); })
  .then(data=>{ SUIVI = data; if(view==='suivi') render(); })
  .catch(()=>{});

fetch('questions.json', {cache:'no-cache'})
  .then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); })
  .then(data=>{
    QCM = data;
    DRILLS = ['Tout'].concat([...new Set(QCM.map(q=>q.drill))]);
    CPS = ['Tout'].concat([...new Set(QCM.map(q=>q.cp))].sort());
    buildDeck(); render();
  })
  .catch(()=>{ document.getElementById('root').innerHTML = '<main><div class="empty"><div class="big">Questions introuvables</div><div class="small">Ouvre l\'appli une première fois avec une connexion.</div></div></main>'; });

if('serviceWorker' in navigator){ navigator.serviceWorker.register('sw.js'); }
