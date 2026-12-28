let signals=[],capture=[],logEvents=[],prevSignal='',probes=[]
function resetTrace(){
 signals=[];logEvents=[];prevSignal=''
 if(io?.root)runStep('start')
 beginExercise()
}
function recordPoint(brightness){
 const now=vm.now
 const values=io.values()
 for(const p of parts)if(p.type==='probe8')for(let j=0;j<8;j++)values[p.id+'_D'+j]=io.voltage(p.id+':D'+j)
 // Points nommés hors de la carte (point 66), et LED allumées.
 for(const e of io.trace?.extra||[])values[e.key]=io.voltage(e.key)
 const lit=brightness&&parts.some(p=>p.type==='led')?Object.fromEntries(parts.filter(p=>p.type==='led').map(p=>[p.id,brightness[p.id]||0])):undefined
 const key=JSON.stringify(values)+[...pressed].join(',')
 if(key!==prevSignal){
  logEvents.push({t:now,text:[...pressed].length?'Appui':prevSignal?'Changement':'Départ',values})
  if(logEvents.length>400)logEvents.shift()
 }
 prevSignal=key
 const prev=signals.at(-1)?.t??now
 if(Object.keys(io.pwm).length){
  const dt=Math.max(.08,1000/(lab.pwmHz||50)/32)
  for(let t=prev+dt;t<now;t+=dt)signals.push({t,values:io.sample(t)})
 }
 signals.push({t:now,values,lit})
 runStep('sample',values)
 if(signals.length>18000)signals.splice(0,2000)
 for(const p of parts)if(p.type==='stepper')stepSignal(p,io)
 checkExercise(now,brightness)
}
function decodeSignals(data,kind,clk,mosi,miso,cs){
 const result=[],bit=(s,k)=>+(s.values[k]>1.65)
 let active=false,count=0,send=0,receive=0,first=true
 for(let i=1;i<data.length;i++){
  const a=data[i-1],s=data[i],high=bit(s,clk)
  if(kind==='I²C'){
   if(high&&bit(a,clk)&&bit(a,mosi)!==bit(s,mosi)){active=!bit(s,mosi);count=send=0;first=true}
   if(!active)continue
  }else if(bit(s,cs)){count=send=receive=0;continue}
  if(!high||bit(a,clk))continue
  if(kind==='I²C'&&count===8){
   result.push([s.t,(first?'Adresse 0x'+(send>>1).toString(16)+(send&1?' · lecture':' · écriture'):'Octet 0x'+send.toString(16))+' · '+(bit(s,mosi)?'NACK':'ACK')])
   count=send=0;first=false
  }else{
   send=(send<<1)|bit(s,mosi);receive=(receive<<1)|bit(s,miso);count++
   if(kind==='SPI'&&count===8){
    result.push([s.t,'MOSI 0x'+send.toString(16)+' · MISO 0x'+receive.toString(16)])
    count=send=receive=0
   }
  }
 }
 return result
}
function scopeExport(data){
 const keys=[...new Set(data.flatMap(s=>Object.keys(s.values)))]
 const rows=[['ms',...keys.map(traceLabel)],...data.map(s=>[s.t,...keys.map(k=>s.values[k]??'Z')])]
 download(new Blob([rows.map(r=>r.join(';')).join('\n')]),'csv')
}
function installBench(){
 $('terminal').insertAdjacentHTML('beforebegin','<div class="row">'+action('plotSerial','Traceur','wave')+check('scrollLog','Défilement',true)+action('saveLog','Journal','download')+'</div><canvas id="serialChart" hidden width="660" height="270"></canvas>')
 $('plotSerial').onclick=()=>{
  $('serialChart').hidden=!$('serialChart').hidden
  $('plotSerial').classList.toggle('chosen',!$('serialChart').hidden);serialDisplay(true)
 }
 $('saveLog').onclick=()=>download(new Blob([$('terminal').textContent]),'txt')
 $('terminal').insertAdjacentHTML('beforebegin','<div class="row">'+input('logFilter','Filtrer les messages','','search','placeholder="Filtrer les messages" autocapitalize="off" autocorrect="off" spellcheck="false"')+check('dedup','Masquer les répétitions')+'</div>')
 $('logFilter').oninput=$('dedup').onchange=()=>serialDisplay(true)
 $('duration').insertAdjacentHTML('beforeend','<option value="50">50 ms</option><option value="10">10 ms</option>')
 $('scopeView').insertAdjacentHTML('beforeend',pair(action('openAnalyser','Analyseur logique','search'),action('openMeasures','Mesures avancées','wave'),action('recordSignal','Capturer','save'))+'<div class="row">'+pick('trigger','Déclenchement CH1',['Libre','Montant','Descendant'])+'</div>')
 $('trigger').onchange=()=>{plot()}
 $('openMeasures').onclick=measurePanel
 $('openAnalyser').onclick=()=>analyserPanel()
 $('recordSignal').onclick=()=>{capture=signals.slice();measurePanel()}
}
function triggerTime(data,end,duration,channel){
 const mode=$('trigger')?.value
 if(!mode||mode==='Libre')return end
 const limit=end-duration/2
 for(let i=data.length-1;i>0;i--){
  if(data[i].t>limit)continue
  const a=data[i-1].values[channel]>1.65,b=data[i].values[channel]>1.65
  if(a!==b&&b===(mode==='Montant'))return data[i].t+duration/2
 }
 return end
}
function measurePanel(){
 const data=(capture.length?capture:signals).slice(),choices=Object.keys(data.at(-1)?.values||{}).map(k=>[k,traceLabel(k)])
 const errors=logEvents.concat(vm?.log||[]).sort((a,b)=>a.t-b.t).slice(-150)
 panel('Mesures et chronologie',pair(action('probe1','Sonde rouge','plus'),action('probe2','Sonde noire','minus'))+
  note(probes.map(pinLabel).join(' → '))+'<strong id="measured"></strong>'+
  pick('amp','Courant de branche',parts.filter(p=>['led','res','capacitor','diode','inductor'].includes(p.type)).map(p=>[p.id,partLabel(p)]))+
  '<output id="amps"></output>'+pair(action('capture','Figer le signal','save'),action('exportCsv','Exporter CSV','download'),action('vcd','Analyseur VCD','wave'))+
  note((capture.length?'Capture':'Dernière session')+' · '+data.length+' échantillons')+
  pair(input('markerA','Curseur A',0,'range','min="0" max="'+Math.max(0,data.length-1)+'"'),input('markerB','Curseur B',Math.max(0,data.length-1),'range','min="0" max="'+Math.max(0,data.length-1)+'"'))+
  '<output id="delta"></output>'+action('replayTrace','Rejouer les valeurs de CH1','play')+
  '<details><summary>Décoder un bus</summary>'+pair(pick('busType','Protocole',['I²C','SPI']),pick('clk','Horloge',choices))+
  pair(pick('mosi','SDA / MOSI',choices),pick('miso','MISO',choices),pick('cs','CS actif bas',choices))+
  action('decode','Décoder')+'<pre id="decoded"></pre></details><details><summary>Événements et série</summary><pre>'+esc(errors.map(e=>e.t+' ms  '+e.text.trim()+' '+(e.values?['ch1','ch2'].map(k=>'GPIO'+val(k)+'='+(e.values[val(k)]??'Z')).join(' '):'')).join('\n'))+'</pre></details>',true)
 for(const i of [0,1])$('probe'+(i+1)).onclick=()=>{
  backToCanvas();tapPrompt('Sélectionne la broche de mesure.',e=>{
   const key=e.target.closest('[data-key]')?.dataset.key
   if(!key)return false
   probes[i]=key;measurePanel()
  })
 }
 const volts=probes.map(ref=>io&&vm?io.voltage(ref):undefined)
 $('measured').textContent=Number.isFinite(volts[0]-volts[1])?(volts[0]-volts[1]).toFixed(3)+' V':'Démarre la simulation et place les deux sondes.'
 $('amp').onchange=()=>$('amps').textContent=vm&&val('amp')&&io.currents[val('amp')]!==null?((io.currents[val('amp')]||0)*1000).toFixed(3)+' mA':'Aucune mesure'
 $('amp').onchange()
 $('capture').onclick=()=>{capture=signals.slice();measurePanel()}
 $('vcd').onclick=()=>analyzeVCD(data,choices)
 $('exportCsv').onclick=()=>scopeExport(data)
 $('decode').onclick=()=>{
  const decoded=decodeSignals(data,val('busType'),val('clk'),val('mosi'),val('miso'),val('cs'))
  $('decoded').textContent=decoded.map(r=>r.join(' ms · ')).join('\n')||'Aucune trame complète sur ces broches.'
 }
 const update=()=>{
  if(!data.length)return
  const a=data[+val('markerA')],b=data[+val('markerB')],dt=b.t-a.t,k=val('ch1')
  const d=b.values[k]-a.values[k]
  $('delta').textContent='B · '+b.t.toFixed(2)+' ms · GPIO '+k+' = '+(b.values[k]??'Z')+' · Δt '+dt.toFixed(2)+' ms · '+(dt?Math.abs(1000/dt).toFixed(2)+' Hz':'')+' · ΔV '+(Number.isFinite(d)?d.toFixed(3):'Z')
 }
 $('markerA').oninput=$('markerB').oninput=update;update()
 $('replayTrace').onclick=()=>{
  if(!data.length)return notice('Aucune donnée à relire.')
  const marker=$('markerB');marker.value=0;update()
  let idx=0
  const timer=setInterval(()=>{
   if(!marker.isConnected||!$('popup').open||idx>=data.length-1){clearInterval(timer);return}
   idx+=Math.max(1,Math.floor(data.length/150));marker.value=idx;update()
  },32)
 }
}

function drawSerialPlot(text){
 const ctx=$('serialChart').getContext('2d')
 if(lab.exercise===1||lab.exercise===2)text=text.replace(/°C\n(?:\d\d:\d\d\.\d{3}  )?/g,'°C ').replace(/°F\n(?:\d\d:\d\d\.\d{3}  )?/g,'°F ')
 const rows=text.split('\n').map(l=>l.replace(/^\d\d:\d\d\.\d{3}  /,'').match(/-?\d+(?:\.\d+)?/g)?.slice(0,4).map(Number)).filter(r=>r?.every(Number.isFinite)).slice(-160)
 ctx.fillStyle='#141822';ctx.fillRect(0,0,660,270)
 ctx.font='20px monospace';ctx.fillStyle='#b9c3d5'
 if(!rows.length){ctx.fillText('En attente de valeurs numériques…',24,134);return}
 const a=Math.min(...rows.flat()),b=Math.max(a+.01,...rows.flat())
 const label=v=>Number(v.toPrecision(4)).toString()
 for(let i=0;i<5;i++){
  ctx.fillText(label(b-i*(b-a)/4),6,30+i*55)
  ctx.fillStyle='#394050';ctx.fillRect(99,22+i*55,550,1)
  ctx.fillStyle='#b9c3d5'
 }
 ;['#6eeab6','#b7a3ff','#ffbf6b','#78bdf5'].forEach((color,k)=>{
  ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=3
  if(rows[0]?.[k]!=null){ctx.fillStyle=color;ctx.font='16px monospace';ctx.fillText(([1,2].includes(lab.exercise)?['°C','°F','%'][k]:null)||'CH'+(k+1),105+k*125,265)}
  rows.forEach((row,i)=>{
   if(row[k]===undefined)return
   const x=100+545*i/Math.max(1,rows.length-1),y=242-220*(row[k]-a)/(b-a)
   ctx.lineTo(x,y);ctx.fillStyle=color;ctx.fillRect(x-3,y-3,6,6)
  })
  ctx.stroke()
 })
}
function makeVCD(data,channels){
 const names=channels.map((_,i)=>String.fromCharCode(65+i)),titles=vcdNames(channels)
 const lines=['$timescale 1 us $end','$scope module JaziraCircuit $end',...channels.map((ch,i)=>'$var wire 1 '+names[i]+' '+titles[i]+' $end'),'$upscope $end','$enddefinitions $end']
 const last=[]
 for(const row of data){
  const changes=[]
  channels.forEach((ch,i)=>{
   const v=row.values[ch],level=v==null?'z':v>logicVoltage()/2?'1':'0'
   if(level!==last[i])changes.push(level+names[i])
   last[i]=level
  })
  if(changes.length)lines.push('#'+Math.round(row.t*1000),...changes)
 }
 if(data.length)lines.push('#'+Math.round(data.at(-1).t*1000))
 return lines.join('\n')+'\n'
}
function analyzeVCD(data,choices){
 panel('Analyseur logique · 8 voies',note('Sélectionne jusqu’à huit broches de la capture. Le fichier VCD représente les transitions échantillonnées, avec Z pour une entrée flottante. Pour l’heure exacte de chaque front, utilise l’analyseur logique.')+
  '<div class="traceChoices">'+choices.map(([k,label])=>check('gpio'+k,label,[val('ch1'),val('ch2')].includes(k))).join('')+'</div>'+
  pair(action('saveVCD','Exporter VCD','download','primary'),action('backMeasures','Mesures','wave')),true)
 $('backMeasures').onclick=measurePanel
 $('saveVCD').onclick=()=>{
  const channels=choices.map(c=>c[0]).filter(k=>$('gpio'+k).checked)
  if(!data.length)return notice('Démarre une simulation avant la capture.')
  if(!channels.length||channels.length>8)return notice('Sélectionne une à huit voies.')
  download(new Blob([makeVCD(data,channels)]),'vcd')
 }
}
