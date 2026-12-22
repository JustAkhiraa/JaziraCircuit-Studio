function wireColor(key){
 const [id,k]=key.split(':'),pin=pins[part(id).type].find(p=>p.id===k)
 if(!prefs.autoColor)return 2
 return ({GND:1,AGND:1,VCC:0,'3V3':0,'5V':0,VIN:0,SCL:3,SDA:4})[pin.label||k]??2
}
function wireList(){
 panel('Connexions',action('newLink','Nouvelle liaison','plus','primary')+wires.map((w,i)=>action('link'+i,(w[8]?'Masqué · ':'')+(w[4]?w[4]+' · ':'')+pinLabel(w[0])+' → '+pinLabel(w[1]),'wire')).join('')+
 action('bundles','Regrouper un faisceau','layers'))
 $('newLink').onclick=()=>wirePanel()
 wires.forEach((w,i)=>$('link'+i).onclick=()=>wirePanel(i))
 $('bundles').onclick=()=>{
 panel('Faisceau',input('bundleName','Nom du faisceau','BUS')+wires.map((w,i)=>check('cb'+i,pinLabel(w[0])+' → '+pinLabel(w[1]),w[5])).join('')+check('fold','Regrouper visuellement',prefs.fold)+action('bundle','Appliquer'))
 $('bundle').onclick=()=>{
 remember()
 wires.forEach((w,i)=>{w[5]=$('cb'+i).checked?val('bundleName').slice(0,20):''})
 prefs.fold=$('fold').checked;persist('ocs-prefs',prefs);closePanel();changed()
 }
 }
}
function wirePanel(index,initial=[]){
 if(!parts.length)return toast('Ajoute un composant avant de câbler.')
 const w=wires[index],data=w||initial,all=parts.map(p=>[p.id,partLabel(p)])
 const fields=[0,1].map(i=>pair(pick('owner'+i,i?'Arrivée':'Départ',all,data[i]?.split(':')[0]||all[i]?.[0]),pick('leg'+i,'Broche',[]))).join('')
 panel(w?'Modifier le fil':'Nouvelle liaison',fields+pair(input('netName','Nom du réseau',data[4]),pick('wireTint','Couleur',[['auto','Automatique'],...['Rouge','Noir','Vert','Bleu','Orange','Violet','Rose','Turquoise','Gris'].map((s,i)=>[i,s])],w?w[2]:'auto'))+
 (w?.[8]?check('hiddenLink','Contact invisible',true):'')+check('holdElbows','Conserver les coudes lors du rangement',w?.[9])+check('autoPath','Angles droits automatiques',w?.[6]??prefs.orthogonal)+action('wireOK','Appliquer','wire','primary')+(w?
 pair(action('elbow','Ajouter un coude'),action('insertRes','Insérer 220 Ω'))+w[3].map((pt,i)=>pair(action('via'+i,'Déplacer le coude '+(i+1)),action('del'+i,'Retirer','trash'))).join(''):''))
 for(let i=0;i<2;i++){
 const owner=$('owner'+i)
 owner.onchange=()=>{
 const p=part(owner.value)
 $('leg'+i).innerHTML=options(layoutPins(p).map(pin=>[p.id+':'+pin.id,pin.name||pin.id]),data[i])
 }
 owner.onchange()
 }
 $('wireOK').onclick=()=>{
 const a=val('leg0'),z=val('leg1')
 if(!a||!z||a===z)return notice('Choisis deux broches différentes.')
 remember()
 wires[index??wires.length]=[a,z,val('wireTint')==='auto'?wireColor(a):+val('wireTint'),w?.[3]||[],val('netName').slice(0,22),w?.[5]||'',$('autoPath').checked,...(Number.isInteger(w?.[7])?[w[7],!!$('hiddenLink')?.checked]:[undefined,false]),$('holdElbows').checked]
 const saved=wires[index??wires.length-1]
 if(saved[9]&&!saved[3].length)saved[3]=wirePoints(saved,wireScene()).slice(1,-1)
 selected='';closePanel();changed()
 }
 if(!w)return
 const elbow=i=>{backToCanvas();tapPrompt('Clique à la nouvelle position du coude.',e=>{
 remember();w[3][i]=point(e,true);changed()
 })}
 $('elbow').onclick=()=>elbow(w[3].length)
 w[3].forEach((pt,i)=>{
 $('via'+i).onclick=()=>elbow(i)
 $('del'+i).onclick=()=>{remember();w[3].splice(i,1);closePanel();changed()}
 })
 $('insertRes').onclick=()=>{
 const a=endpoint(w[0]),z=endpoint(w[1])
 insertResistor(index,[(a[0]+z[0])/2,(a[1]+z[1])/2]);closePanel()
 }
}
function insertResistor(index,xy){
 const w=wires[index],id=idFor()
 remember()
 parts.push({type:'res',id,x:xy[0],y:xy[1],value:220})
 const split=Math.ceil(w[3].length/2)
 wires.splice(index,1,[w[0],id+':1',w[2],w[3].slice(0,split),w[4]||''],[id+':2',w[1],w[2],w[3].slice(split)])
 selected=id;changed()
}
function groupPanel(){
 const choose=parts.map((p,i)=>check('group'+i,partLabel(p),multi.has(p.id)||p.id===selected))
 panel('Grouper des composants',note('Maj + clic sur le canevas ajoute une pièce à la sélection.')+pair(input('shiftX','Décalage X',64,'number'),input('shiftY','Décalage Y',64,'number'))+pair(action('shift','Déplacer'),action('clone','Dupliquer','layers','primary'))+choose.join(''))
 for(const id of ['shift','clone'])$(id).onclick=()=>{
 const set=parts.filter((p,i)=>$('group'+i).checked)
 if(!set.length)return notice('Sélectionne au moins une pièce.')
 const x=+val('shiftX'),y=+val('shiftY')
 if(id==='shift'&&set.some(p=>p.locked))return notice('Une pièce sélectionnée est verrouillée.')
 remember()
 const map=new Map()
 for(const p of set){
 const q=id==='clone'?copyPart(p,idFor()):p
 if(id==='clone')parts.push(q)
 q.x+=x;q.y+=y;map.set(p.id,q.id)
 }
 for(const w of [...wires]){
 const ids=w.slice(0,2).map(ref=>ref.split(':')[0])
 if(!ids.every(n=>map.has(n)))continue
 const q=id==='clone'?structuredClone(w):w
 for(let k=0;k<2;k++)q[k]=map.get(ids[k])+':'+q[k].split(':')[1]
 q[3]=q[3].map(pt=>[pt[0]+x,pt[1]+y])
 if(id==='clone')wires.push(q)
 }
 if(id==='shift'&&typeof exoMoved==='function')exoMoved(set.length)
 multi.clear();selected='';closePanel();changed();centerAll()
 }
}
function annotationPanel(p=part(selected)||parts[0]){
 if(!p)return toast('Ajoute une pièce pour l’annoter.')
 const sheets=[...new Set(parts.map(p=>p.sheet).filter(Boolean))]
 panel('Annotations et feuilles',pick('annotated','Composant',parts.map(p=>[p.id,partLabel(p)]),p.id)+input('noteText','Annotation',p.note)+input('sheetName','Feuille',p.sheet)+action('saveNote','Enregistrer','save','primary')+
 pick('filterSheet','Vue schématique',[['','Toutes les feuilles'],...sheets],sheet)+action('showSheet','Afficher le schéma','schema'))
 $('annotated').onchange=()=>annotationPanel(part(val('annotated')))
 $('saveNote').onclick=()=>{
 remember();p.note=val('noteText').slice(0,50);p.sheet=val('sheetName').slice(0,40);closePanel();changed()
 }
 $('showSheet').onclick=()=>{sheet=val('filterSheet');closePanel();mobileView('work');switchView(true)}
}
function decorate(){
 if(schematic)return
 for(const el of stage.querySelectorAll('[data-id]')){
 const p=part(el.dataset.id)
 if(multi.has(p.id))el.classList.add('marked')
 if(p.note||prefs.tags||p.locked){
 const [x,y,w]=catalog[p.type].box.split(' ').map(Number)
 const s=tag(p)+(p.locked?' · fixe':'')+(p.note?' · '+p.note:'')
 el.insertAdjacentHTML('beforeend',group(x+w/2,y-19,rect(-s.length*4-7,-11,s.length*8+14,21,'#28283b',4)+txt(0,4,esc(s),13)+path('M0 10v9l-3-4m3 4 3-4','#43358e',2),'pointer-events="none"'))
 }
 }
 const bundles=new Map(),lines=$('wires')?.children||[]
 wires.forEach((w,i)=>{
 const el=lines[i]
 if(w[8]&&selected!=='w'+i)return
 const label=w[4]||(prefs.patterns?'F'+(i+1):'')
 if(prefs.patterns)el.querySelectorAll('path')[2].setAttribute('stroke-dasharray',['8 3','3 3','10 3 2 3','14 2'][w[2]%4])
 if(label)for(const ref of w.slice(0,2)){
 const [x,y]=endpoint(ref)
 el.insertAdjacentHTML('beforeend',group(x,y-16,rect(-label.length*3.7-4,-10,label.length*7.4+8,18,'#252637',3)+txt(0,3,esc(label),11),'pointer-events="none"'))
 }
 if(prefs.fold&&w[5]){
 const prev=bundles.get(w[5])||[]
 prev.push([w,el]);bundles.set(w[5],prev)
 }
 })
 for(const [name,list] of bundles){
 const [x,y]=endpoint(list[0][0][0]),[u,v]=endpoint(list[0][0][1])
 const a=[x+20,(y+v)/2],b=[u-20,(y+v)/2]
 for(const [w,el] of list)el.innerHTML=path(wireD(manualPath([endpoint(w[0]),a,b,endpoint(w[1])])),palette[w[2]],3)
 $('world').insertAdjacentHTML('beforeend','<g data-bus="1" style="cursor:pointer">'+path('M'+a.join(' ')+'L'+b.join(' '),'#55439e',12)+txt((x+u)/2,a[1]-12,esc(name)+' × '+list.length,14,'#483896')+'</g>')
 }
}
function extraProperties(p,w){
 const el=$('props')
 if(w){
 el.insertAdjacentHTML('afterbegin',action('modify','Modifier','pen','extra')+action('tidyOne','Redresser','wire'))
 $('tidyOne').onclick=()=>tidyWires([w])
 $('modify').onclick=()=>wirePanel(wires.indexOf(w))
 return
 }
 el.insertAdjacentHTML('beforeend',b('morePart','Options du composant','layers','','extra'))
 $('morePart').onclick=()=>{
 panel(partLabel(p),action('showPinout','Voir le brochage','chip','primary')+pair(action('pinLock',p.locked?'Déverrouiller':'Verrouiller'),action('labelPiece','Annoter','pen'))+
 pair(action('duplicate','Dupliquer','layers'),action('inspect','Diagnostic','check'))+
 (p.type==='led'?action('partFlip','Inverser les pattes','rotate'):'')+
 pair(action('partMove','Déplacer par clic','hand'),action('partAlone','Isoler ses fils','layers'))+
 (typeof modelRevision==='function'?action('modelInfo','Modèle · révision '+modelRevision(p.type),'book'):'')+
 (isBoard(p)?action('swap','Remplacer la carte','chip','primary')+action('secondary','Programmes des cartes','code'):'')+moduleSettings(p))
 $('showPinout').onclick=()=>pinGuide(p)
 $('pinLock').onclick=()=>{remember();p.locked=!p.locked;closePanel();changed()}
 $('labelPiece').onclick=()=>annotationPanel(p)
 $('duplicate').onclick=groupPanel
 $('inspect').onclick=checkPanel
 if($('partFlip'))$('partFlip').onclick=()=>{closePanel();remember();flipLed(p);changed()}
 $('partMove').onclick=()=>{closePanel();moveByClick(p)}
 $('partAlone').onclick=()=>{closePanel();isolatePart(p.id)}
 if($('modelInfo'))$('modelInfo').onclick=()=>modelPanel(p.type)
 if(isBoard(p)){
 $('swap').onclick=()=>boardBrowser(p.type,p.id)
 $('secondary').onclick=multiPanel
 }
 bindModuleSettings(p)
 }
 for(const id of ['remove','moveTo','rotate'])$(id).disabled=!!p.locked
}
function reportPanel(){
 const bom={}
 for(const p of parts){
 const key=catalog[p.type].name+(p.type==='res'?' '+p.value+' Ω':'')
 ;(bom[key]??=[]).push(tag(p))
 }
 const table=rows=>'<table>'+rows.map(r=>'<tr>'+r.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</table>'
 panel('Fiche de montage',pair(action('print','Imprimer','book'),action('vectorFile','Schéma SVG','schema'))+
 '<h3>'+esc(val('title'))+'</h3>'+schemaSVG()+
 '<h3>Composants</h3>'+table(Object.entries(bom).map(([k,v])=>[k,v.length,v.join(', ')]))+
 '<h3>Étapes de câblage</h3>'+table(wires.map((w,i)=>[i+1,pinLabel(w[0]),pinLabel(w[1]),w[4]||''])),true)
 $('print').onclick=()=>window.print();$('vectorFile').onclick=exportSchema
}
function schemaSVG(){return '<svg xmlns="http://www.w3.org/2000/svg" class="drawing" viewBox="0 0 600 608">'+schemaArt()+'</svg>'}
function exportSchema(){download(new Blob([schemaSVG()],{type:'image/svg+xml'}),'svg')}
