// Catalogue des modèles (point 85) : révision, licence, sources et journal de chaque pièce. Données : js/model-versions.js.
const modelLicence='MIT'
const modelRevision=t=>modelVersions[t]?.r.length||0
const usedRevisions=list=>Object.fromEntries([...new Set(list.map(p=>p.type))].filter(modelRevision).sort().map(t=>[t,modelRevision(t)]))
const capital=s=>s.charAt(0).toUpperCase()+s.slice(1)
// Modèles qui ont changé entre l'enregistrement d'un projet et maintenant.
function revisionChanges(saved){
 return Object.entries(saved||{}).filter(([t,n])=>modelVersions[t]&&n!==modelRevision(t)).map(([t,from])=>({type:t,name:catalog[t]?.name||t,from,to:modelRevision(t),
  text:from>modelRevision(t)?'Enregistré avec un studio plus récent.':modelVersions[t].r.slice(from).map(([,x])=>capital(x)).join('. ')+'.'}))
}
const stepText=i=>{const [d,v]=modelSteps[i];return d.split('-').reverse().join('/')+' · '+(/^\d/.test(v)?'version '+v:v)}
// D'où viennent les noms et la place des bornes. Les dessins et les comportements sont écrits pour ce projet.
const wokwiDocs='https://docs.wokwi.com/parts/'
const modelDocs={esp38:'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html',uno:'https://docs.arduino.cc/hardware/uno-rev3/',mega:'https://docs.arduino.cc/hardware/mega-2560/',pi4:'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html',pi5:'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html',bone:'https://docs.beagleboard.org/boards/beaglebone/black/ch07.html',berry:'https://docs.banana-pi.org/en/BPI-M2_Berry/BananaPi_BPI-M2_Berry',delta:'https://docs.lattepanda.com/content/IO_Playability/Blink/',x3:'https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/',xC3:'https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/',xC6:'https://wiki.seeedstudio.com/xiao_esp32c6_getting_started/',s31:'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s31/esp32-s31-function-coreboard-1/user_guide.html',maxLed:'https://www.analog.com/media/en/technical-documentation/data-sheets/MAX7219-MAX7221.pdf',rtc:'https://www.analog.com/media/en/technical-documentation/data-sheets/DS1307.pdf'}
for(const t of ['pico','picow','pico2','pico2w'])modelDocs[t]='https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html'
function modelSources(t){
 const out=[],ref=exchangeTypes[t]
 if(modelDocs[t])out.push(['Bornes',modelDocs[t]])
 else if(ref&&/^wokwi-/.test(ref)&&!models.includes(t))out.push(['Bornes et réglages',wokwiDocs+ref])
 if(['s3','s3cam','x3'].includes(t))out.push(['Correction de l’entrée analogique : coefficients d’Espressif, licence Apache 2.0','https://github.com/espressif/esp-idf/tree/release/v5.5/components/esp_adc'])
 return out
}
function modelCard(t){
 const m=modelVersions[t],n=modelRevision(t),here=parts.filter(p=>p.type===t).length,trial=trialOf(t)
 return '<details class="mcCard" data-model="'+esc(t)+'"><summary><span><b>'+esc(catalog[t].name)+'</b><small>Révision '+n+' · '+esc(stepText(m.r.at(-1)[0]))+(here?' · dans ce montage':'')+'</small></span></summary>'+
  '<dl><dt>Prise en charge</dt><dd>'+esc(t==='jonction'?'Liaison de deux fils':supportText[fixtureSupport(t)]||fixtureSupport(t))+'</dd>'+(exchangeTypes[t]?'<dt>Référence Wokwi</dt><dd><code>'+esc(exchangeTypes[t])+'</code></dd>':'')+(trial?'<dt>Montage d’essai</dt><dd>'+esc(trial)+'</dd>':'')+
  '<dt>Licence</dt><dd>'+modelLicence+' · dessin et comportement écrits pour ce projet</dd><dt>Empreinte</dt><dd><code>'+esc(m.e)+'</code></dd></dl>'+
  '<h4>Journal</h4><ol class="mcLog" reversed>'+m.r.map(([i,x],k)=>'<li><b>Révision '+(k+1)+'</b> · '+esc(stepText(i))+'<span>'+esc(capital(x))+'.</span></li>').reverse().join('')+'</ol>'+
  (modelSources(t).length?'<h4>Sources</h4><ul class="exList">'+modelSources(t).map(([name,url])=>'<li><a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(name)+' ↗</a></li>').join('')+'</ul>':'')+'</details>'
}
function modelPanel(only=''){
 panel('Catalogue des modèles',note('Chaque pièce a un numéro de révision. Il change quand ses bornes, ses réglages ou son comportement changent. Un projet garde les révisions qu’il utilise.')+
  '<div class="mcTools"><label class="find6">'+icon('search')+'<input id="mcFind" type="search" placeholder="Chercher un modèle…" aria-label="Chercher un modèle" autocapitalize="off" autocorrect="off" spellcheck="false" value="'+esc(only?catalog[only].name:'')+'"></label>'+pick('mcShow','Afficher',[['','Tous les modèles'],['here','Ceux de ce montage'],['new','Changés dans la dernière version']],'')+'</div>'+
  '<p id="mcCount" role="status"></p><div id="mcList"></div>'+action('mcSave','Télécharger le catalogue','download'),true)
 const all=Object.keys(modelVersions).filter(t=>catalog[t]&&(!asideModels.has(t)||parts.some(p=>p.type===t))).sort((a,b)=>catalog[a].name.localeCompare(catalog[b].name,'fr'))
 const fill=()=>{
  const q=normalize(val('mcFind')),show=val('mcShow'),list=all.filter(t=>normalize(catalog[t].name+' '+t+' '+(exchangeTypes[t]||'')).includes(q)&&(show!=='here'||parts.some(p=>p.type===t))&&(show!=='new'||modelVersions[t].r.at(-1)[0]===modelSteps.length-1))
  $('mcCount').textContent=list.length+' modèle'+(list.length>1?'s':'')+' sur '+all.length
  $('mcList').innerHTML=list.map(modelCard).join('')||note('Aucun modèle trouvé.')
  if(list.length===1||only)$('mcList').querySelector('details')?.setAttribute('open','')
 }
 $('mcFind').oninput=()=>{only='';fill()};$('mcShow').onchange=fill
 $('mcSave').onclick=()=>download(new Blob([JSON.stringify({studio:appVersion,licence:modelLicence,modeles:Object.fromEntries(all.map(t=>[t,{nom:catalog[t].name,reference:exchangeTypes[t]||null,revision:modelRevision(t),empreinte:modelVersions[t].e,journal:modelVersions[t].r.map(([i,x])=>({date:modelSteps[i][0],version:modelSteps[i][1],texte:capital(x)})),sources:modelSources(t).map(s=>s[1])}]))},null,1)],{type:'application/json'}),'json','catalogue-modeles-'+appVersion)
 fill()
}
function revisionPanel(news){
 panel('Modèles modifiés',note('Ces pièces ont changé depuis ton dernier enregistrement. Vérifie ton montage : relance-le et compare.')+'<ul class="exList">'+news.map(r=>'<li><b>'+esc(r.name)+'</b> · révision '+r.from+' → '+r.to+'<small>'+esc(r.text)+'</small></li>').join('')+'</ul>'+action('rvAll','Catalogue des modèles','book'))
 $('rvAll').onclick=()=>modelPanel()
}
// Version du studio, mode hors ligne et format des projets (point 88).
function aboutPanel(){
 const local=location.protocol==='file:'
 panel('Version et mode hors ligne','<dl class="screenInfo"><dt>Version</dt><dd>'+appVersion+' · '+appDate.split('-').reverse().join('/')+'</dd><dt>Format des projets</dt><dd>'+projectFormat+'</dd><dt>Modèles</dt><dd>'+Object.keys(modelVersions).length+'</dd><dt>Licence</dt><dd>MIT</dd><dt>Ouvert depuis</dt><dd>'+(local?'le disque, sans réseau':esc(location.host))+'</dd></dl>'+
  (local?note('Cette copie marche sans Internet. Garde le dossier entier : la page a besoin de ses autres fichiers.'):note('Pour travailler sans Internet : télécharge l’archive, décompresse-la, puis ouvre index.html. Les projets enregistrés ici ne suivent pas : exporte-les en JSON.')+'<p><a href="'+appSite.replace(/^https:\/\/([^.]+)\.github\.io\/([^/]+)\/$/,'https://github.com/$1/$2/archive/refs/heads/main.zip')+'" rel="noopener">Télécharger la dernière version (ZIP) ↗</a></p>')+
  pair(action('abModels','Catalogue des modèles','book'),action('abGaps','Écarts entre simulateurs','wave')))
 $('abModels').onclick=()=>modelPanel();$('abGaps').onclick=()=>window.open('Comparaisons.html','_blank','noopener')
}
register('Comparer','Catalogue des modèles',()=>modelPanel(),'book','révision licence journal version pièce')
register('Projet','Version et mode hors ligne',()=>aboutPanel(),'box','à propos archive télécharger numéro')
