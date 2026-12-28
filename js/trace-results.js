// Résultats de l’analyseur : recherche, durées, relevé de référence et exports.
// Une partie de la fenêtre de l’analyseur, ouverte par analyserPanel() (trace-panel.js). « cx » réunit ce que les parties partagent.
function traceResults(cx){
 const {s,goto,redraw,frames}=cx
 // Recherche.
 let find={kind:'both',key:'',text:'',ms:1},hits=[],place=-1
 const finder=()=>{
  const k=find.kind,edge=['up','down','both','short','long'].includes(k)
  $('anFind').innerHTML='<div class="pair">'+pick('fdKind','Chercher',[['both','Un front'],['up','Un front montant'],['down','Un front descendant'],['short','Un niveau plus court que…'],['long','Un niveau plus long que…'],['byte','Un octet ou une adresse du bus'],['error','Une erreur du bus'],['serial','Un message série'],['call','L’appel d’une fonction']],k)+
   (edge?pick('fdKey','Voie',keyOptions(),find.key||(find.key=shownKeys()[0]||'')):'')+(['short','long'].includes(k)?input('fdMs','Durée (ms)',find.ms,'number','min="0" step="any"'):'')+(['byte','serial','call'].includes(k)?input('fdText',k==='byte'?'Octet, adresse ou mot':k==='serial'?'Texte':'Nom de la fonction',find.text,'search','placeholder="vide : tous" autocapitalize="off" autocorrect="off" spellcheck="false"'):'')+'</div>'+
   '<div class="pair">'+action('fdFirst','Premier')+action('fdPrev','Précédent')+action('fdNext','Suivant','','primary')+'</div><p id="fdState" role="status"></p>'
  const look=()=>{
   find={kind:val('fdKind'),key:$('fdKey')?val('fdKey'):find.key,text:$('fdText')?val('fdText'):find.text,ms:$('fdMs')?+val('fdMs'):find.ms}
   if(['byte','error'].includes(find.kind)&&!s.bus.kind){$('fdState').textContent='Choisis d’abord un bus dans « Décoder un bus ».';hits=[];return}
   hits=searchTrace(traceSource(),{...find,bus:s.bus})
  }
  const show=()=>{$('fdState').textContent=hits.length?(place+1)+' sur '+hits.length+(hits.length>=2000?' ou plus':'')+' · '+traceTime(hits[place].t)+' · '+hits[place].text:'Rien de tel dans '+(analyser.shown<0?'la simulation':'cette capture')+'.';if(hits.length)goto(hits[place].t,hits[place].to)}
  $('fdKind').onchange=()=>{find.kind=val('fdKind');place=-1;finder()}
  $('fdFirst').onclick=()=>{look();place=0;show()}
  const from=()=>analyser.found?.t??analyser.cursors[analyser.active]??-Infinity
  $('fdNext').onclick=()=>{look();const t=from();place=hits.findIndex(h=>h.t>t+1e-9);if(place<0)place=0;show()}
  $('fdPrev').onclick=()=>{look();const t=from();place=hits.findLastIndex(h=>h.t<t-1e-9);if(place<0)place=hits.length-1;show()}
  if($('fdText'))$('fdText').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('fdNext').click()}}
 }
 finder()
 // Durée des fonctions, et ce qui retarde un signal.
 let late={cause:'',effect:'',dir:'both',result:''}
 const times=()=>{
  const box=$('anTime');if(!box||!$('anTimeBox').open)return
  const src=traceSource(),rows=new Map()
  for(const c of src.calls){if(c.kind!=='fn'||c.name==='setup'||c.name==='loop'||c.to==null)continue;const ms=c.to-c.from,r=rows.get(c.name)||{n:0,sum:0,min:Infinity,max:0};r.n++;r.sum+=ms;r.min=Math.min(r.min,ms);r.max=Math.max(r.max,ms);rows.set(c.name,r)}
  const instant=[...lastRun.stats||[]].filter(([n])=>!rows.has(n)),keys=keyOptions()
  const table=rows.size?elTable(['Fonction','Appels','Durée','Total'],[...rows].sort((a,b)=>b[1].sum-a[1].sum).slice(0,20).map(([n,r])=>['<b>'+esc(n)+'()</b>',r.n,esc(r.max-r.min<1e-6?traceTime(r.max):'de '+traceTime(r.min)+' à '+traceTime(r.max)),esc(traceTime(r.sum))])):note('Aucune fonction du programme n’a pris de temps simulé.')
  const html=table+(instant.length?note('Sans durée simulée : '+instant.slice(0,12).map(([n,x])=>n+'() × '+x.calls).join(', ')+'.'):'')
  if(!box.querySelector('#anLate')){
   box.innerHTML='<div id="anStats"></div><h3>Qu’est-ce qui retarde un signal ?</h3>'+note('Compare un signal à sa cause. Le studio montre l’attente la plus longue et les appels qui l’ont remplie.')+'<div class="pair" id="anLate">'+pick('ltCause','Cause',[['','Son front précédent'],...keys],late.cause)+pick('ltDir','Front de la cause',[['both','Montant ou descendant'],['up','Montant'],['down','Descendant']],late.dir)+pick('ltEffect','Signal retardé',keys,late.effect||shownKeys()[0])+action('ltGo','Trouver le plus grand retard','search','primary')+'</div><div id="ltOut"></div>'+note('Le calcul du processeur ne compte pas : seules les attentes prennent du temps ici.')
   $('ltGo').onclick=()=>{
    late={cause:val('ltCause'),effect:val('ltEffect'),dir:val('ltDir')}
    const now=traceSource(),list=late.cause?latencies(now.trace,late.cause,late.effect,late.dir,now.from,now.to):edgeGaps(now,late.effect)
    if(!list.length){$('ltOut').innerHTML=note('Pas assez de fronts sur ces voies.');return}
    const worst=list.reduce((a,b)=>b.ms>a.ms?b:a),causes=delayCauses(now.calls,worst.from,worst.to)
    Object.assign(analyser,{follow:false,from:worst.from-worst.ms*.15,to:worst.to+worst.ms*.15,found:null,cursors:[worst.from,worst.to]});if(!worst.ms)analyser.to=analyser.from+1
    $('ltOut').innerHTML='<p><b>'+esc(traceTime(worst.ms))+'</b> au pire'+(list.length>1?', sur '+list.length+' mesures (au mieux '+esc(traceTime(Math.min(...list.map(l=>l.ms))))+')':'')+'. Curseurs A et B posés à cet endroit.</p>'+
     (worst.ms>0?elTable(['Ce qui a pris le temps','Durée','Part'],causes.slice(0,8).map(c=>[(c.kind==='wait'?esc(c.name)+'()':'<b>'+esc(c.name)+(c.kind==='fn'?'()':'')+'</b>')+(c.line?' · <button class="link" data-line="'+c.line+'">ligne '+c.line+'</button>':'')+(c.where?'<br><small>dans '+esc(c.where)+'</small>':''),esc(traceTime(c.ms)),Math.round(100*c.ms/worst.ms)+' %'])):note('Aucun retard : les deux fronts tombent au même instant simulé.'))
    redraw();frames()
   }
   box.onclick=e=>{const l=e.target.closest('[data-line]');if(l)gotoLine(+l.dataset.line)}
  }
  const st=$('anStats');if(st.dataset.html!==html){st.dataset.html=html;st.innerHTML=html}
 }
 $('anTimeBox').ontoggle=times
 // Relevé de référence.
 const reference=()=>{
  const ref=readReference()
  $('anRef').innerHTML=ref?note('« '+ref.name+' » · '+Object.values(ref.ch).map(c=>c.n).join(', ')+' · '+traceTime(ref.dur)+'.')+'<div class="pair">'+pick('rfAlign','Caler sur le premier front de',[['','La première voie qui bouge'],...Object.entries(ref.ch).map(([k,c])=>[k,c.n])])+input('rfTol','Écart accepté (ms)',referenceGap(ref),'number','min="0" step="any"')+action('rfGo','Comparer','check','primary')+'</div><div id="rfOut"></div><div class="pair">'+action('rfNew','Remplacer par cet essai','save')+action('rfDrop','Supprimer la référence','trash')+'</div>':
   note('Garde l’essai affiché comme modèle. Plus tard, compare un nouvel essai à ce modèle : l’heure de démarrage ne compte pas.')+input('rfName','Nom de la référence','Montage qui marche','text','maxlength="32"')+action('rfNew','Garder cet essai','save','primary')
  $('rfNew').onclick=()=>{
   const src=traceSource(),made=makeReference(src,shownKeys(),$('rfName')?val('rfName'):ref.name)
   if(!Object.keys(made.ch).length)return notice('Lance d’abord la simulation : il n’y a aucun signal à garder.')
   if(persist(referenceKey(),made)){analyser.compare=null;reference();notice('Référence gardée : '+Object.keys(made.ch).length+' voie(s).')}
  }
  if(!ref)return
  $('rfDrop').onclick=()=>{localStorage.removeItem(referenceKey());analyser.compare=null;reference();redraw();notice('Référence supprimée.')}
  $('rfGo').onclick=()=>{
   const src=traceSource(),r=compareReference(ref,src,{align:val('rfAlign'),tol:Math.max(0,+val('rfTol')||0)})
   if(r.error){$('rfOut').innerHTML='<p class="warn">'+esc(r.error)+'</p>';return}
   analyser.compare={...r,ref,src:analyser.shown}
   const n=r.diffs.length
   $('rfOut').innerHTML='<p class="'+(r.ok?'ok':'warn')+'">'+(r.ok?'Identique à la référence, à '+esc(traceTime(r.tol))+' près.':n?n+' différence'+(n>1?'s':'')+'.':'Les signaux sont identiques, mais pas les messages.')+'</p>'+
    note('Calage sur '+(ref.ch[r.key].n||r.key)+' : décalage de '+traceTime(r.shift)+'. Durée comparée : '+traceTime(Math.max(0,r.end-r.begin))+'.')+
    elTable(['Voie','Fronts identiques','Absents','En trop','Plus grand écart'],r.rows.map(x=>[esc(x.name),x.same,x.missing,x.extra,x.absent?'voie absente':esc(traceTime(x.drift))]))+
    (n?'<ul class="anList">'+r.diffs.slice(0,8).map(d=>'<li><button class="link" data-at="'+(d.t+r.shift+src.from)+'">'+esc(traceTime(d.t))+'</button> '+esc(d.text)+'</li>').join('')+'</ul>':'')+
    (r.log?'<p class="warn">Message n° '+r.log.line+' différent. Attendu : « '+esc(r.log.want)+' ». Reçu : « '+esc(r.log.got)+' ».</p>':r.lines?note(r.lines+' message'+(r.lines>1?'s':'')+' série identique'+(r.lines>1?'s':'')+'.'):'')
   redraw()
  }
  $('anRef').onclick=e=>{const t=e.target.closest('[data-at]');if(t)goto(+t.dataset.at)}
 }
 reference()
 $('anVcd').onclick=()=>{const src=traceSource();if(!src.trace.ch.size)return notice('Lance d’abord la simulation.');download(new Blob([traceVCD(src.trace,shownKeys(),Math.max(0,analyser.from),Math.min(src.to,analyser.to))]),'vcd')}
 $('anCsv').onclick=()=>{const src=traceSource();if(!src.trace.ch.size)return notice('Lance d’abord la simulation.');download(new Blob([traceCSV(src.trace,shownKeys(),Math.max(0,analyser.from),Math.min(src.to,analyser.to))]),'csv')}
 Object.assign(cx,{times,finder})
}
