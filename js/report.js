// Rapport de diagnostic (point 70) : montage, configuration, événements et étapes pour refaire le problème.
// Tout est écrit ici, à partir du projet ouvert. Rien n'est envoyé.
let reportDraft={title:'',seen:'',want:'',steps:''}
// Copie du projet sans aucune valeur sensible repérée (share.js). Les autres fichiers du rapport suivent la même règle.
let reportHidden=[]
const reportProject=()=>shareCopy(project(),reportHidden)
const reportHide=text=>hideSecrets(text,reportHidden)
// Dans la page, les guillemets et les chevrons sont déjà codés.
function reportHideHtml(html){
 for(const s of [...reportHidden].sort((a,b)=>b.value.length-a.value.length))for(const v of new Set([s.value,s.value.replace(/\\(.)/g,'$1')])){
  const mark=esc('<<'+s.name+'>>'),want=esc(v)
  if(s.kind==='cle'&&v.length>=4)html=html.replaceAll(want,mark)
  else for(const [a,z] of [['&quot;','&quot;'],['&#39;','&#39;'],['« ',' »']])html=html.replaceAll(a+want+z,a+mark+z)
 }
 return html
}
function reportConfig(){
 const board=controller(),names={pwmHz:'Fréquence PWM (Hz)',bits:'Résolution de l’ADC (bits)',reference:'Référence de l’ADC (V)',bounce:'Rebonds du bouton (ms)',tolerance:'Tolérance des résistances (%)',limit:'Limite de courant (mA)',internalR:'Résistance de la pile (Ω)',load:'Charge des moteurs (%)',schmitt:'Seuils Schmitt',datasheet:'Seuils de la fiche technique',adcReal:'Vraie courbe de l’ADC',busTime:'Durée des bus comptée',ppm:'Dérive du DS1307 (ppm)'}
 const rows=[['Carte',board?catalog[board.type].name:'Aucune'],['Langage',firmware7?'Firmware AVR (.hex)':isPy()?'MicroPython':'C++ (Arduino)'],['Fichier lancé',firmware7?'Fichier .hex chargé':isPy()?'main.py':'sketch.ino'],['Pièces et fils',parts.length+' pièces, '+wires.length+' fils'],['Débit série',(lastRun.baud||vm?.baud)?(lastRun.baud||vm.baud)+' bauds':'Non lu'],['Studio','JaziraCircuit Studio 0.9.0'],['Navigateur',(navigator.userAgent.match(/(?:Edg|Firefox|Chrome|Version)\/[\d.]+/)||['Inconnu'])[0].replace('Version','Safari')]]
 const libs=typeof libraryPlan==='function'&&!isPy()?[...new Set([...code.value.matchAll(/^\s*#include\s*[<"]([^>"]+)/gm)].map(m=>m[1]))]:[]
 if(libs.length)rows.push(['Bibliothèques demandées',libs.join(', ')])
 for(const [k,label] of Object.entries(names))if(lab[k])rows.push([label,lab[k]===1&&['schmitt','datasheet','adcReal','busTime'].includes(k)?'Oui':String(lab[k])])
 const bad=typeof contactList==='function'?contactList():[]
 for(const c of bad)rows.push(['Mauvais contact',pinLabel(c.w[0])+' ↔ '+pinLabel(c.w[1])+' · '+fmtOhm(c.r)])
 return rows
}
// Événements qui comptent : arrêts, pannes, redémarrages, déclenchements, erreurs de bus, messages série.
function reportEvents(limit=60){
 const src=traceSource(-1),s=scopeOf(),out=[]
 for(const m of src.trace.marks)out.push([m.t,m.text])
 for(const c of analyser.segments)out.push([c.hit,'Déclenchement · '+c.why])
 if(s.bus?.kind)for(const f of decodeBus(src.trace,s.bus,src.from,src.to).filter(f=>f.error).slice(0,20))out.push([f.from,({uart:'UART',i2c:'I²C',spi:'SPI'})[s.bus.kind]+' · '+f.text])
 for(const e of (typeof netLan==='function'?netLan()?.wifi:null)||[])out.push([e.t,'Wi-Fi · '+(e.owner?netName(e.owner)+' · ':'')+e.text])
 for(const e of ((typeof netLan==='function'?netLan()?.journal:null)||[]).filter(e=>e.error).slice(0,20))out.push([e.t,e.proto+' · '+e.dest+' · '+e.error])
 for(const e of typeof logEvents==='undefined'?[]:logEvents)if(['Appui','Départ'].includes(e.text)&&(e.text==='Départ'||out.length<limit*2))out.push([e.t,e.text==='Départ'?'Départ de la simulation':'Appui sur un bouton'])
 let line='',at=0,rows=0
 for(const m of src.log){if(!line)at=m.t;line+=m.text;if(line.endsWith('\n')){if(rows++<25&&line.trim())out.push([at,'Série · '+line.trim().slice(0,120)]);line=''}}
 return out.sort((a,b)=>a[0]-b[0]).slice(0,limit)
}
// Étapes proposées. L'utilisateur peut les corriger avant l'export.
function reportSteps(){
 const board=controller(),out=['Ouvre le fichier montage.json : Atelier, « Importer un projet JSON ».']
 out.push('Vérifie la carte : '+(board?catalog[board.type].name:'aucune carte')+'.')
 out.push('Lance la simulation.')
 if(lab.events)for(const e of parseSteps(lab.events).slice(0,12))out.push('À '+traceTime(e.t)+' : '+partLabel(part(e.id))+(e.key==='press'?e.value?', appuie sur le bouton.':', relâche le bouton.':', règle « '+e.key+' » sur '+e.value+'.'))
 else if((typeof logEvents==='undefined'?[]:logEvents).some(e=>e.text==='Appui')){for(const e of logEvents.filter(e=>e.text==='Appui').slice(0,5))out.push('Vers '+traceTime(e.t)+' : appuie sur le bouton.')}
 for(const f of lab.faults||[])if(faultAlive(f))out.push('Panne prévue dans le projet, '+faultWhen(f)+' : '+faultText(f)+'.')
 const stop=traceSource(-1).trace.marks.findLast(m=>m.kind==='error')
 out.push(stop?'Observe : la simulation s’arrête à '+traceTime(stop.t)+'. '+stop.text.replace('Arrêt · ',''):'Observe jusqu’à '+traceTime(traceSource(-1).to)+'.')
 return out
}
function reportPage(){
 const d=reportDraft,svg=schemaSVG(),src=traceSource(-1),keys=shownKeys().filter(k=>src.trace.ch.has(k)),issues=diagnoseNodes(vm?io:network(new Set())).map(i=>i.issue),row=r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>',table=(head,rows)=>'<table><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr>'+rows.map(row).join('')+'</table>'
 const measure=keys.map(k=>{const v=src.samples.map(s=>s.values[k]).filter(Number.isFinite),n=src.trace.ch.get(k).t.length-1;return [traceLabel(k),v.length?fmtVolt(Math.min(...v)):'en l’air',v.length?fmtVolt(Math.max(...v)):'—',String(Math.max(0,n)),traceTime(src.to)]})
 const para=(title,text)=>text.trim()?'<h2>'+title+'</h2><p>'+esc(text.trim()).replace(/\n/g,'<br>')+'</p>':''
 const faults=(lab.faults||[]).filter(faultAlive).filter(f=>src.to>f.at)
 return '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(d.title||'Rapport de diagnostic')+'</title><style>body{font:15px/1.55 system-ui,sans-serif;color:#1d2032;background:#fff;max-width:820px;margin:0 auto;padding:28px 18px}h1{font-size:23px;line-height:1.25;margin:0 0 4px}h2{font-size:16px;margin:26px 0 8px}p{max-width:65ch;margin:0 0 8px}table{border-collapse:collapse;width:100%;font-size:13.5px}td,th{border-bottom:1px solid #dcdde7;padding:7px 8px 7px 0;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{color:#565b70;font-weight:600}svg{width:100%;height:auto;max-height:560px;border:1px solid #dcdde7;border-radius:8px;background:#f8fafc}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12.5px/1.55 Menlo,Consolas,monospace;background:#f4f4fa;padding:12px;border-radius:8px}ol{padding-left:22px;max-width:65ch}small{color:#565b70}@media print{body{padding:0}h2{break-after:avoid}}</style>'+
  '<h1>'+esc(d.title||'Rapport de diagnostic')+'</h1><small>'+esc(val('title'))+' · '+new Date().toLocaleString('fr-FR',{dateStyle:'long',timeStyle:'short'})+'</small>'+
  para('Ce qui se passe',d.seen)+para('Ce qui était attendu',d.want)+
  '<h2>Refaire le problème</h2><ol>'+d.steps.split('\n').filter(l=>l.trim()).map(l=>'<li>'+esc(l.trim())+'</li>').join('')+'</ol>'+
  '<h2>Points relevés par le studio</h2>'+(issues.length?'<ul>'+issues.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul>':'<p>Aucun défaut de câblage détecté par les contrôles disponibles.</p>')+
  '<h2>Configuration</h2>'+table(['Réglage','Valeur'],reportConfig())+
  '<h2>Montage</h2>'+svg+'<h2>Liaisons</h2>'+table(['N°','De','À','Note'],wires.map((w,i)=>[String(i+1),pinLabel(w[0]),pinLabel(w[1]),w[4]||'']))+
  '<h2>Événements</h2>'+(src.to>1e-3&&src.trace.ch.size?table(['Heure','Événement'],reportEvents().map(([t,s])=>[traceTime(t),s])):'<p>La simulation n’a pas été lancée.</p>')+
  (measure.length?'<h2>Mesures</h2>'+table(['Voie','Minimum','Maximum','Changements','Durée'],measure):'')+
  faults.map(f=>'<h2>Panne : '+esc(faultTarget(f))+'</h2>'+faultTable(f).replace(/^<h3>.*?<\/h3>/,'')).join('')+
  '<h2>Programme</h2><pre>'+esc(files[isPy()?'main.py':'sketch.ino']||'')+'</pre></html>'
}
function reportFiles(){
 reportHidden=findSecrets(project())
 const src=traceSource(-1),keys=shownKeys().filter(k=>src.trace.ch.has(k)),out={'rapport.html':reportHideHtml(reportPage()),'montage.json':JSON.stringify(reportProject(),null,1),'moniteur-serie.txt':reportHide(src.log.map(m=>m.text).join(''))}
 if(keys.length){out['signaux.vcd']=traceVCD(src.trace,keys,src.from,src.to);out['signaux.csv']=traceCSV(src.trace,keys,src.from,src.to)}
 if(signals.length)out['tensions.csv']=[['ms',...Object.keys(signals.at(-1).values).map(traceLabel)].join(';'),...signals.map(s=>[s.t,...Object.keys(signals.at(-1).values).map(k=>s.values[k]??'Z')].join(';'))].join('\n')
 const lan=typeof netLan==='function'?netLan():null
 if(lan?.journal.length)out['echanges-reseau.csv']=reportHide(netCSV(lan))
 for(const [name,text] of Object.entries(files))out['programmes/'+name]=reportHide(text)
 return out
}
function reportDiagnosis(){
 refreshLabels();saveFile()
 const d=reportDraft,stop=traceSource(-1).trace.marks.findLast(m=>m.kind==='error')
 if(!d.seen&&stop)d.seen='La simulation s’arrête : '+stop.text.replace('Arrêt · ','')
 d.steps=d.edited?d.steps:reportSteps().join('\n')
 panel('Rapport de diagnostic',note('Le rapport décrit le montage et le problème, pour qu’une autre personne puisse le refaire. Rien n’est envoyé : tu télécharges un fichier.')+
  input('rpTitle','Titre',d.title||'Problème sur '+val('title'),'text','maxlength="80"')+'<label>Ce qui se passe<textarea id="rpSeen" rows="2">'+esc(d.seen)+'</textarea></label><label>Ce qui était attendu<textarea id="rpWant" rows="2">'+esc(d.want)+'</textarea></label><label>Étapes pour refaire le problème, une par ligne<textarea id="rpSteps" rows="6">'+esc(d.steps)+'</textarea></label>'+
  (vm||signals.length?'':'<p class="warn">Lance d’abord la simulation jusqu’au problème : le rapport contiendra alors les signaux et les événements.</p>')+
  '<div class="pair">'+action('rpZip','Télécharger le rapport complet','download','primary')+action('rpPage','La page seule','book')+action('rpReset','Reproposer les étapes','undo')+'</div>'+note('Le fichier ZIP contient la page du rapport, le projet, les programmes, les signaux et le moniteur série. Les clés repérées par le studio sont remplacées par des noms entre << et >>. Relis quand même avant de partager.')+
  '<h3>Événements repris</h3>'+(()=>{const e=reportEvents(12);return e.length?elTable(['Heure','Événement'],e.map(([t,s])=>[esc(traceTime(t)),esc(s)])):note('Aucun événement.')})(),true)
 const read=()=>{Object.assign(d,{title:val('rpTitle'),seen:val('rpSeen'),want:val('rpWant')});if(val('rpSteps')!==d.steps){d.steps=val('rpSteps');d.edited=true}}
 for(const id of ['rpTitle','rpSeen','rpWant','rpSteps'])$(id).onchange=read
 $('rpZip').onclick=()=>{read();download(sourceZip(reportFiles()),'zip','rapport-diagnostic');notice('Rapport téléchargé.')}
 $('rpPage').onclick=()=>{read();reportHidden=findSecrets(project());download(new Blob([reportHideHtml(reportPage())],{type:'text/html'}),'html','rapport-diagnostic');notice('Page téléchargée.')}
 $('rpReset').onclick=()=>{read();d.edited=false;reportDiagnosis()}
}
register('Simulation','Rapport de diagnostic',()=>reportDiagnosis(),'download','problème erreur partager reproduire zip événements')
