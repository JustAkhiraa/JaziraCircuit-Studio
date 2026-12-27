let tool='program',lastLog='',samples=[],lastSample=-1
function openTool(id){
 tool=id
 for(const name of ['program','serial','scope'])$(name).classList.toggle('active',name===id)
 for(const name of ['editor','files','editorFoot'])$(name).hidden=id!=='program'
 $('serialView').hidden=id!=='serial'
 $('scopeView').hidden=id!=='scope'
 if(id==='serial')serialDisplay(true)
 if(id==='scope'){probeOptions();plot()}
 if($('debugDock'))$('debugDock').hidden=id!=='program'
 if(id==='program')code.focus()
}
function diagnosticTools(){
 $('bench').insertAdjacentHTML('beforebegin',`
 <section id="serialView" hidden>
 <div class="row"><select id="baud" aria-label="Débit série">${[300,1200,2400,4800,9600,19200,38400,57600,115200,230400].map(v=>'<option '+(v===115200?'selected':'')+'>'+v+'</option>').join('')}</select> bauds<div class="grow"></div>${b('stamp','Horodatage','timer','','chosen')}${b('clear','Effacer le journal','trash')}</div>
 <pre id="terminal" role="log"></pre><form id="send" class="row"><input id="command" aria-label="Commande" placeholder="Saisir une commande…" maxlength="256"><button>Envoyer</button></form></section>
 <section id="scopeView" hidden>
 <h2>Multimètre</h2><button id="pinSnapshot">État des broches · pause</button>
 <div class="row"><select id="measure" aria-label="Mesure"><option value="V">Tension</option><option value="mA">Courant LED</option></select><select id="probe" aria-label="Point de mesure"></select></div>
 <output id="meter"></output>
 <h2>Oscilloscope</h2>
 <div class="row"><select id="trace"><option>Analogique</option><option>Logique</option></select><select id="duration" aria-label="Durée"><option value="2000">2 s</option><option value="5000">5 s</option><option value="1000">1 s</option></select></div>
 <canvas id="waveform" width="640" height="384"></canvas>
 <div class="row"><label>CH1 <select id="ch1"></select></label><label>CH2 <select id="ch2"></select></label></div>
 <p class="empty" id="sampleInfo"></p></section>`)
 for(const id of ['program','serial','scope'])$(id).onclick=()=>openTool(id)
 $('pinSnapshot').onclick=pinStatePanel
 $('stamp').onclick=()=>{$('stamp').classList.toggle('chosen');serialDisplay(true)}
 $('baud').onchange=()=>serialDisplay(true)
 $('clear').onclick=()=>{if(vm)vm.log.length=0;$('terminal').textContent='';lastLog='';drawSerialPlot('')}
 $('send').onsubmit=e=>{
 e.preventDefault()
 if(!vm||!running){$('terminal').textContent='Démarre la simulation pour envoyer une commande.';return}
 if(+$('baud').value!==vm.baud){serialDisplay(true);return}
 let text=$('command').value
 vm.rx+=text+'\n'
 if(typeof receiveTrace==='function')receiveTrace(text+'\n')
 vm.log.push({t:vm.now,text:'› '+text+'\n'})
 if(typeof recordText==='function')recordText(text)
 $('command').value=''
 serialDisplay(true)
 }
 $('measure').onchange=()=>{probeOptions();plot()}
 for(const id of ['ch1','ch2','duration','probe','trace'])$(id).onchange=()=>{$(id).dataset.picked='1';plot()}
 probeOptions()
}
function serialDisplay(force=false){
 const el=$('terminal')
 if(!vm){
 if(!el.textContent)el.textContent='Démarre la simulation pour lire les messages.'
 return
 }
 const end=vm.log.at(-1),key=end?.t+':'+vm.log.length+':'+vm.baud
 if(!force&&lastLog===key)return
 lastLog=key
 const times=$('stamp').classList.contains('chosen')
 let lineStart=true
 const filter=$('logFilter')?.value.toLowerCase()||''
 let last
 const msg=vm.log.filter(entry=>{
 const ok=entry.text.toLowerCase().includes(filter)&&(!$('dedup')?.checked||entry.text!==last)
 last=entry.text
 return ok
 }).map(entry=>{
 const prefix=lineStart&&times?new Date(entry.t).toISOString().slice(14,23)+'  ':''
 lineStart=entry.text.endsWith('\n')
 return prefix+entry.text
 }).join('')
 el.textContent=vm.baud!==+$('baud').value?'Choisis '+vm.baud+' bauds pour lire le programme.':msg||'En attente de données…'
 if($('scrollLog')?.checked)el.scrollTop=el.scrollHeight
 if($('serialChart')&&!$('serialChart').hidden)drawSerialPlot(msg)
}
function probeOptions(){
 const board=controller()
 if(typeof refreshLabels==='function')refreshLabels()
 const gpios=board?pins[board.type].filter(p=>p.num!=null).map(p=>[p.num,typeof traceLabels!=='undefined'&&traceLabels[p.num]?traceLabels[p.num]+' ('+p.num+')':'GPIO '+p.num]):[]
 const leds=parts.filter(p=>p.type==='led').map((p,i)=>[p.id,'LED '+(i+1)])
 function fill(id,items,fallback){
 let el=$(id),value=el.dataset.picked&&el.value||fallback
 el.innerHTML=items.map(([v,label])=>`<option value="${v}">${label}</option>`).join('')
 if(items.some(([v])=>String(v)===String(value)))el.value=value
 }
 // Tant que rien n'est choisi, les instruments regardent les broches reliées par un fil.
 const wired=board?[...new Set(wires.flatMap(w=>w.slice(0,2)))].filter(r=>r.startsWith(board.id+':')).map(r=>pins[board.type].find(p=>board.id+':'+p.id===r)?.num).filter(n=>n!=null):[]
 const first=(n,i)=>lab.exercise!=null||!wired.length||wired.includes(n)?n:wired[i]??wired[0]
 fill('ch1',gpios,first(lab.exercise!=null?15:4,0));fill('ch2',gpios,first(lab.exercise!=null?4:18,1))
 fill('probe',$('measure').value==='V'?gpios:leds,first(lab.exercise!=null?15:4,0))
}
function updateProbes(){
 if(!vm)return
 if(tool==='serial')serialDisplay()
 if(lastSample>=0&&vm.now-lastSample<20)return
 lastSample=vm.now
 const values=io.values()
 samples.push({t:vm.now,values})
 if(samples.length>300)samples.shift()
 if(tool==='scope')plot()
}
function plot(){
 const canvas=$('waveform'),ctx=canvas.getContext('2d'),vcc=logicVoltage()
 const digital=$('trace').selectedIndex===1
 const pin=$('probe').value,unit=$('measure').value
 const measured=vm&&pin!==''?(unit==='V'?io.values()[pin]:io.currents[pin]===null?undefined:1000*io.currents[pin]):null
 $('meter').textContent=Number.isFinite(measured)?measured.toFixed(2).replace('.',',')+' '+unit:vm&&pin!==''&&unit==='V'?'Z · entrée flottante':'— '+unit
 $('sampleInfo').textContent=vm?'Sur la carte active · '+(digital?'seuil '+(vcc/2)+' V':'0 à '+vcc+' V'):'Démarre la simulation pour mesurer.'
 ctx.fillStyle='#11151d';ctx.fillRect(0,0,640,384)
 ctx.beginPath();ctx.strokeStyle='#2e3442';ctx.lineWidth=1.5
 for(let x=0;x<=640;x+=64){ctx.moveTo(x,0);ctx.lineTo(x,384)}
 for(let y=0;y<384;y+=48){ctx.moveTo(0,y);ctx.lineTo(640,y)}
 ctx.stroke()
 if(!vm)return
 ;['ch1','ch2'].forEach((id,j)=>{
 let previous
 ctx.beginPath();ctx.lineWidth=4;ctx.strokeStyle=j?'#b7a3ff':'#55e6b0'
 const end=triggerTime(signals,vm.now,+val("duration"),val("ch1"))
 for(const s of signals){
 let v=s.values[$(id).value]||0
 const x=640+(s.t-end)*640/Number($('duration').value)
 let y=digital?155+j*190-110*Number(v>vcc/2):355-v*320/vcc
 if(previous!==undefined&&digital)ctx.lineTo(x,previous)
 ctx.lineTo(x,y)
 previous=y
 }
 ctx.stroke()
 })
}
