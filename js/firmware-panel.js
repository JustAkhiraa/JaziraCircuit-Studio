// Écran du programme compilé (point 52) et du compilateur local (points 54 et 55).
const builder={url:'http://127.0.0.1:8767',token:'',busy:false,last:null}
const placeText=p=>p.fn?p.fn+'()'+(p.host?', intégrée dans '+p.host+'()':'')+(p.line?' · '+(p.own?'ligne '+p.line:p.file+', ligne '+p.line+(p.from?', demandée par ta ligne '+p.from:'')):''):'adresse inconnue'
const valueText=v=>v===''?'(vide)':typeof v==='object'&&v?JSON.stringify(v):String(v)

function firmwarePanel(example){
 const cpu=controller()
 if(!runnableBuild(cpu?.type)){
  panel('Programme compilé',note('Le studio exécute les programmes compilés pour Uno R3 et Nano classique, à 16 MHz. Ouvre un de ces projets, ou crée un montage de démonstration avec une LED sur D13.')+
   action('unoDemo','Créer un projet Uno + LED','plus','primary')+(buildTargets[cpu?.type]?action('fwBuild','Vérifier le programme avec le vrai compilateur','bolt'):'')+(loadedFirmware?action('offHex','Revenir au code'):''))
  $('unoDemo').onclick=()=>copyProject(atelierProject('rouge'),' · essai HEX')
  if($('fwBuild'))$('fwBuild').onclick=()=>builderPanel()
  if($('offHex'))$('offHex').onclick=()=>{halt();setFirmware(null);closePanel()}
  return
 }
 const demo=':10000000259A1D9A29E29FEF8FEF0197F1F72A9524\n:04001000D1F7F7CF5E\n:00000001FF'
 const preset=typeof example==='string'&&Object.hasOwn(ateliers,example)
 let selected=loadedFirmware
 if(preset&&localAvrFiles[example])try{avrImage(localAvrFiles[example]);selected={name:example+'.hex',text:localAvrFiles[example],id:cpu.id}}catch{notice('Programme invalide. Sélectionne un autre fichier HEX.')}
 const d=panel('Programme compilé · '+catalog[cpu.type].name,note('Choisis le fichier .hex ou .elf d’un programme compilé pour ATmega328P à 16 MHz, sans bootloader. Le .elf contient aussi les symboles : les noms des fonctions, des variables et les numéros de ligne.')+
  input('uploadHex','Fichier .hex ou .elf (les deux ensemble si tu veux)','','file','accept=".hex,.elf" multiple')+
  pair(action('fwBuild','Compiler sur cet ordinateur','bolt'),action('demoHex','Essayer le clignotement D13','bolt'))+
  '<output id="hexReport" aria-live="polite"></output>'+pair(action('runHex','Démarrer HEX','play','primary'),action('offHex','Revenir au code'))+
  '<div id="fwLive"></div>'+
  note('Broches, minuterie 0, mesure analogique, EEPROM et série partielle. Les autres périphériques, dont SPI, I²C et USB, ne sont pas reproduits dans ce mode.'),true)
 function update(){
  $('runHex').disabled=!selected
  if(!selected){$('hexReport').textContent=preset?'Choisis le fichier '+example+'.hex':'Aucun fichier sélectionné';liveArea();return}
  const s=selected.symbols
  $('hexReport').textContent=selected.name+' · '+(s?s.count:avrImage(selected.text).count)+' octets'+(s?' · '+s.functions.length+' fonctions, '+s.variables.length+' variables'+(s.sketch?', lignes de '+s.sketch:', sans numéro de ligne'):' · sans symboles')+
   (s&&s.lines>files['sketch.ino'].split('\n').length?'. Attention : ce programme a plus de lignes que sketch.ino. Les lignes montrées seront fausses.':'')
  liveArea()
 }
 // Fonction, ligne, variables et temps passé, pendant que le programme tourne.
 function liveArea(){
  const s=selected?.symbols,box=$('fwLive')
  if(!s){box.innerHTML='';return}
  box.innerHTML='<h3>Où en est le programme</h3><p id="fwPlace" role="status"></p><div class="pair">'+action('fwLine','Ligne suivante','step')+action('fwOne','Une instruction','step')+action('fwGo','Voir la ligne','code')+'</div>'+
   note('Les points d’arrêt posés sur les numéros de ligne marchent aussi. Le compilateur peut fondre plusieurs lignes en une : une ligne sans code s’arrête à la suivante.')+
   '<details open><summary>Variables</summary><div id="fwVars"></div></details><details><summary>Temps passé par fonction</summary><div id="fwTimes"></div></details>'
  $('fwLine').onclick=()=>{ready();$('step').click()}
  $('fwOne').onclick=()=>{
   ready()
   if(!vm)return $('step').click()
   try{vm.instruction();io.setTime(vm.now);lights(shownLights(io));clock(vm.now);markStep(vm.line)}catch(e){failure(e)}
  }
  $('fwGo').onclick=()=>{if(!vm?.line)return notice('Lance d’abord le programme.');if(activeFile!=='sketch.ino')return notice('Ouvre d’abord sketch.ino.');gotoLine(vm.line)}
  function ready(){if(running)$('run').click();if(loadedFirmware!==selected){halt();setFirmware(selected)}}
  let shown=''
  livePanel('fwPlace',el=>{
   const on=vm?.symbols===s
   const chain=on?vm.stack():[],text=on?'0x'+(vm.pc*2).toString(16)+' · '+placeText(chain[0])+(chain.length>1?'. Appelée depuis '+chain.slice(1,5).map(p=>(p.fn||'?')+'()'+(p.from?' ligne '+p.from:'')).join(', puis ')+(chain.length>5?'…':''):'')+(vm.waiting?'. L’attente dans '+vm.waiting+'() continue.':''):'Pas encore lancé.'
   if(el.textContent!==text)el.textContent=text
   const mine=v=>v.file===s.sketch?1:0,own=s.variables.slice().sort((a,b)=>mine(b)-mine(a)).slice(0,40)
   const values=on?vm.vars:{},html=own.length?elTable(['Nom','Type','Valeur'],own.map(v=>['<b>'+esc(v.name)+'</b>',esc(v.type.name),esc(on?valueText(values[v.name]).slice(0,160):'—')])):note('Aucune variable globale dans ce programme.')
   const total=on?Math.max(1e-6,vm.now):1,times=on?[...vm.stats].filter(([,x])=>x.ms>0).sort((a,b)=>b[1].ms-a[1].ms).slice(0,12):[]
   const rows=times.length?elTable(['Fonction','Appels','Durée totale','Part du temps'],times.map(([n,x])=>['<b>'+esc(n)+'</b>',x.calls,esc(traceTime(x.ms)),(Math.min(100,x.ms/total*100)).toFixed(1).replace('.',',')+' %'])):note('Lance le programme pour mesurer ses fonctions. Une fonction intégrée dans une autre n’a pas sa propre durée.')
   if(html+rows!==shown){shown=html+rows;$('fwVars').innerHTML=html;$('fwTimes').innerHTML=rows}
  })
 }
 update()
 $('uploadHex').onchange=async e=>{
  const list=[...e.target.files].slice(0,2)
  try{
   if(!list.length)return
   if(list.some(f=>f.size>elfLimit))throw Error('Fichier trop grand.')
   let hex=null,elf=null
   for(const f of list){
    if(/\.elf$/i.test(f.name))elf={name:f.name,symbols:avrSymbols(await f.arrayBuffer())}
    else{if(f.size>200000)throw Error('Fichier .hex trop grand.');const text=await f.text();avrImage(text);hex={name:f.name,text}}
   }
   if(!d.open||e.target!==$('uploadHex'))return
   // Des symboles ajoutés à un .hex déjà choisi : ils doivent venir de la même compilation.
   if(elf&&!hex&&selected?.text&&!selected.symbols&&elf.symbols.matches(avrImage(selected.text).flash))hex=selected
   if(elf&&hex&&!elf.symbols.matches(avrImage(hex.text).flash))throw Error('Le .elf et le .hex ne viennent pas de la même compilation.')
   selected={id:cpu.id,name:(hex||elf).name,...(hex?{text:hex.text}:{}),...(elf?{symbols:elf.symbols}:{})}
   update();notice(elf?'Programme et symboles vérifiés.'+(elf.symbols.warnings.length?' '+elf.symbols.warnings.join(' '):''):'Image vérifiée.')
  }catch(err){selected=null;update();notice(err.message)}
 }
 $('fwBuild').onclick=()=>builderPanel()
 $('demoHex').onclick=()=>{selected={text:demo,name:'Diode.hex',id:cpu.id};update();notice('Sortie D13, bascule toutes les 0,67 s.')}
 $('offHex').onclick=()=>{halt();setFirmware(null);closePanel()}
 $('runHex').onclick=()=>{if(selected){halt();setFirmware(selected);closePanel();$('run').click()}}
}

// Le vrai compilateur, lancé par l'utilisateur sur son ordinateur. Rien ne part ailleurs.
function builderPanel(){
 saveFile()
 const cpu=controller(),request=cpu&&buildRequest(files,cpu.type,lab.libraries||'')
 if(!request){panel('Compiler sur cet ordinateur',note(cpu?'Aucune cible du compilateur n’est connue pour '+catalog[cpu.type].name+'. Cartes possibles : Uno, Nano, Mega et la plupart des ESP32.':'Ajoute d’abord une carte au montage.'));return}
 const kept=cleanBuild(lab.build),last=builder.last
 panel('Compiler sur cet ordinateur · '+catalog[cpu.type].name,note('Le studio imite ton programme. Ici, c’est le vrai compilateur Arduino de ton ordinateur qui le lit : il trouve les erreurs que l’imitation laisse passer, et donne la place prise dans la carte. Il faut Arduino CLI et python3.')+
  '<h3>1. Lancer le compilateur</h3>'+note('Dans le dossier du studio, ouvre un terminal et lance :')+'<pre id="bdCmd">python3 scripts/compilateur.py</pre>'+
  '<h3>2. Compiler</h3><div class="pair">'+input('bdUrl','Adresse du compilateur',builder.url,'url','spellcheck="false"')+input('bdToken','Jeton affiché dans le terminal',builder.token,'password','autocomplete="off" spellcheck="false"')+'</div>'+
  '<p>Cible : <code>'+esc(request.cible)+'</code>'+(request.bibliotheques.length?' · bibliothèques : '+esc(request.bibliotheques.join(', ')):'')+'</p>'+
  action('bdGo','Compiler sketch.ino','bolt','primary')+'<div id="bdOut" role="status"></div>'+
  (kept?'<h3>Dernière compilation gardée avec le projet</h3><p>'+esc(buildSummary(kept))+'</p><details><summary>Retrouver ces versions</summary>'+buildRestore(kept).map(c=>'<pre>'+esc(c)+'</pre>').join('')+'</details>':'')+
  note('Le programme reste sur ton ordinateur, clés comprises. Le jeton n’est pas enregistré. Rien n’est installé ni envoyé dans une carte.'),true)
 if(last?.key===JSON.stringify(request))showBuild(last.result)
 $('bdGo').onclick=async()=>{
  const url=val('bdUrl').trim().replace(/\/$/,'')
  if(!gateLocal(url))return notice('Le compilateur tourne sur cet ordinateur : son adresse commence par http://127.0.0.1:')
  Object.assign(builder,{url,token:val('bdToken').trim()})
  if(!builder.token)return notice('Copie le jeton affiché dans le terminal.')
  if(builder.busy)return
  builder.busy=true;$('bdGo').disabled=true;const out=$('bdOut');out.innerHTML=note('Compilation en cours. La première fois peut durer plusieurs minutes, surtout pour un ESP32.')
  let result
  try{result=await localCall(builder,'/compiler',request,440000,'Le compilateur')}catch(e){result={erreur:e.message,...e.data}}
  builder.busy=false
  builder.last={key:JSON.stringify(request),result}
  if(result.construction&&!result.repris||result.construction&&!kept){const record=buildRecord(result);result.drift=buildDrift(kept,record);lab.build=record;save()}
  if($('bdOut')===out){$('bdGo').disabled=false;showBuild(result)}
  else toast(result.construction?'Compilation finie, sans erreur.':'Compilation : '+result.erreur)
 }
}
const buildSummary=b=>b.core+' '+b.version+' · Arduino CLI '+b.tool+(b.libs.length?' · '+b.libs.map(l=>l.name+' '+l.version).join(', '):'')+(b.size?' · '+b.size.toLocaleString('fr-FR')+' octets':'')
function showBuild(r){
 const names={text:'Programme',data:'Mémoire vive',psram:'PSRAM'},faults=r.problemes||[],cpu=controller()
 let html=r.construction?'<p class="bdGood"><b>'+(r.repris?'Déjà compilé avec les mêmes versions, repris tel quel.':'Compilé en '+String(r.duree).replace('.',',')+' s.')+'</b></p>':'<p class="bdBad"><b>'+esc(r.erreur||'Compilation impossible.')+'</b></p>'
 if(r.commande)html+=note('Pour l’installer toi-même :')+'<pre>'+esc(r.commande)+'</pre>'
 if(r.taille?.length)html+=elTable(['Place','Utilisé','Maximum','Part'],r.taille.map(s=>[esc(names[s.nom]||s.nom),(+s.octets).toLocaleString('fr-FR')+' octets',(+s.maximum).toLocaleString('fr-FR'),s.maximum>0?(s.octets/s.maximum*100).toFixed(1).replace('.',',')+' %':'—']))
 if(faults.length)html+='<ul class="libIssues">'+faults.map((f,i)=>'<li class="'+(f.niveau==='erreur'?'error':'warn')+'">'+(f.projet&&f.ligne&&Object.hasOwn(files,f.fichier)?'<button class="link" data-fault="'+i+'">'+esc(f.fichier)+', ligne '+(+f.ligne)+'</button> · ':f.fichier?esc(f.fichier)+(f.ligne?', ligne '+(+f.ligne):'')+' · ':'')+esc(f.texte)+'</li>').join('')+'</ul>'
 if(r.drift?.length)html+='<h3>Différences avec la compilation précédente</h3><ul>'+r.drift.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'
 if(r.construction)html+='<p>'+esc(buildSummary(buildRecord(r)))+'</p>'
 if(r.elf&&runnableBuild(cpu?.type))html+=pair(action('bdRun','Lancer ce programme','play','primary'),action('bdOpen','Voir ses symboles','chip'))
 $('bdOut').innerHTML=html
 for(const b of $('bdOut').querySelectorAll('[data-fault]'))b.onclick=()=>{
  const f=faults[b.dataset.fault]
  if(activeFile!==f.fichier)switchFile(f.fichier)
  gotoLine(f.ligne);const row=$('lines').children[f.ligne-1];$('highlight').children[f.ligne-1]?.classList.add('unknown');if(row)row.title=f.texte
 }
 const load=()=>{const bytes=bytesFrom64(r.elf);return {id:cpu.id,name:'sketch.elf',symbols:avrSymbols(bytes)}}
 if($('bdRun')){
  $('bdRun').onclick=()=>{try{const f=load();if(activeFile!=='sketch.ino')switchFile('sketch.ino');halt();setFirmware(f);closePanel();$('run').click()}catch(e){notice(e.message)}}
  $('bdOpen').onclick=()=>{try{const f=load();if(activeFile!=='sketch.ino')switchFile('sketch.ino');halt();setFirmware(f);firmwarePanel()}catch(e){notice(e.message)}}
 }
}
