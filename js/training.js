// Exercices et bilan de séance. Les essais automatiques et les gestes sont dans scenario.js et scenario-panel.js.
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
