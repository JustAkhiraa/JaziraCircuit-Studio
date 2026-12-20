let exercises=[],assertions=[],gestures=[],testsRun=[],recording=false,recordStart=0,previousHands='',runs=0
function beginExercise(){
 runs++;gestures=[];recordStart=0;previousHands=''
 if(!lab.autoReplay)exercises=[]
 testsRun=[]
 assertions=parseSteps(lab.assertions||'',true)
}
function parseSteps(s,test=false){
 const list=[]
 for(const line of s.split('\n')){
 if(!line.trim())continue
 const [t,id,key,v]=line.trim().split(/\s+/)
 if(!Number.isFinite(+t)||+t<0||!part(id))continue
 if(test&&['on','off'].includes(key))list.push({t:+t,id,key})
 if(!test&&['press','temperature','humidity','distance','lux','value','position','xAxis','yAxis'].includes(key)&&Number.isFinite(+v))list.push({t:+t,id,key,value:+v})
 }
 return list.sort((a,b)=>a.t-b.t)
}
function processTimeline(t){
 while(exercises[0]?.t<=t){
 const e=exercises.shift(),p=part(e.id)
 if(!p)continue
 if(e.key==='press'){if(e.value)pressed.add(p.id);else pressed.delete(p.id)}
 else p[e.key]=e.value
 }
 if(recording){
 const current=JSON.stringify(parts.flatMap(p=>['smallButton','button'].includes(p.type)?[[p.id,'press',+pressed.has(p.id)]]:(ranges[p.type]||[]).map(([key])=>[p.id,key,p[key]])))
 if(current!==previousHands){
 let before=previousHands?JSON.parse(previousHands):[]
 JSON.parse(current).forEach(([id,key,v],i)=>{if(v!=null&&v!==before[i]?.[2])gestures.push([Math.max(0,t-recordStart),id,key,v].join(' '))})
 previousHands=current
 }
 }
}
function checkExercise(t,brightness){
 while(assertions[0]?.t<=t){
 const test=assertions.shift()
 const success=brightness[test.id]!=null&&(brightness[test.id]>0)===(test.key==='on')
 testsRun.push({t:test.t,success,id:test.id})
 toast(test.t+' ms · '+test.id+(success?' · test réussi':' · résultat inattendu'))
 }
}
function scenarioPanel(){
 const button=testButton(),led=testLED()
 panel('Scénarios et tests',note('Une action par ligne · temps en ms, identifiant, paramètre et valeur. Pour les tests LED, utilise on ou off.')+
 note(parts.map(p=>p.id+' = '+catalog[p.type].name).join(' · '))+
 '<label>Actions<textarea id="events">'+esc(lab.events??(button?'0 '+button.id+' press 1\n500 '+button.id+' press 0':'0 sensor temperature 20\n2400 sensor temperature 30'))+'</textarea></label>'+
 '<label>Tests LED<textarea id="assertions">'+esc(lab.assertions??(led?'100 '+led.id+' on\n600 '+led.id+' off':''))+'</textarea></label>'+
 pair(action('playScenario','Exécuter','play','primary'),action('recordMoves',recording?'Arrêter et récupérer':'Enregistrer les gestes','save'))+
 note('Paramètres · press, temperature, humidity, distance, lux, value ou position.'),true)
 $('playScenario').onclick=()=>{
 const valid=(id,test)=>parseSteps(val(id),test).length===val(id).split('\n').filter(l=>l.trim()).length
 if(!valid('events',false)||!valid('assertions',true))return notice('Vérifie les identifiants et les paramètres des lignes.')
 lab.events=val('events');lab.assertions=val('assertions');recording=false;save()
 closePanel();halt();exercises=parseSteps(lab.events);lab.autoReplay=true;$('run').click();lab.autoReplay=false
 }
 $('recordMoves').onclick=()=>{
 if(recording){recording=false;$('events').value=gestures.join('\n');$('recordMoves').textContent='Enregistrer les gestes';return}
 closePanel();halt();recording=true;$('run').click();toast('Enregistrement. Rouvre Scénarios pour terminer.')
 }
}
// Exercices et pannes : la galerie d'exercices reprend la liste des étapes, l'indice, les pannes à créer et l'export (exercise-panel.js).
function lessonPanel(){exercisePanel()}
function summaryPanel(){
 const text=['Projet · '+val('title'),'Essais · '+runs,'Consigne · '+(lab.task||'Libre'),...testsRun.map(r=>r.t+' ms · '+r.id+' · '+(r.success?'réussi':'à revoir')),...diagnoseNodes(vm?io:network(pressed)).map(item=>item.issue)]
 panel('Bilan de séance','<pre>'+esc(text.join('\n'))+'</pre>'+input('prediction','Tension prévue sur CH1 (V)',lab.predict??0,'number','step=".1"')+'<output id="difference"></output>'+action('compareVoltage','Comparer')+action('report','Exporter le bilan','download'))
 $('compareVoltage').onclick=()=>{
 if(!vm)return notice('Démarre la simulation pour mesurer.')
 const v=io.values()[val('ch1')]
 if(v==null)return notice('Broche flottante. Sélectionne une autre voie.')
 lab.predict=+val('prediction')
 $('difference').textContent='Mesure '+v.toFixed(2)+' V · écart '+(v-lab.predict).toFixed(2)+' V'
 }
 $('report').onclick=()=>download(new Blob([text.join('\n')+'\n'+$('difference').textContent]),'txt')
}
function installTraining(){
 if(lab.task)toast(lab.task)
}
