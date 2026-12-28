// L'inversion permute les noms des deux bornes et conserve la place des fils.
function flipLed(p){
 p.anodeRight=!p.anodeRight
 for(const wire of wires)for(const k of [0,1]){
  if(wire[k]===p.id+':A')wire[k]=p.id+':K'
  else if(wire[k]===p.id+':K')wire[k]=p.id+':A'
 }
}
function ledSigns(p){
 return group(0,0,layoutPins(p).map(pin=>{
  const side=pin.x>0?1:-1
  return dot(33*side,-2,9,'#fff','stroke="#93a1b4" stroke-width="1"')+
  txt(33*side,3,pin.id==='A'?'+':'−',15,pin.id==='A'?'#ad1f37':'#202b44','font-weight="bold"')
 }).join(''),'class="polarity" pointer-events="none"')
}
function ledPlan(){
 const cpu=controller()
 if(!cpu)return
 for(const lamp of parts.filter(p=>p.type==='led')){
  const edge=key=>{
   const ref=lamp.id+':'+key
   const hits=wires.filter(w=>w[0]===ref||w[1]===ref)
   if(hits.length!==1)return
   const w=hits[0],other=w[w[0]===ref?1:0]
   const pin=pins[cpu.type].find(p=>other===cpu.id+':'+p.id)
   if(pin)return {pin,w,other}
  }
  const a=edge('A'),k=edge('K')
  if(!a||!k)continue
  if(a.pin.label==='GND'&&k.pin.num!=null)return {lamp,reverse:true,out:k,ground:a}
  if(k.pin.label==='GND'&&a.pin.num!=null)return {lamp,reverse:false,out:a,ground:k}
 }
}
function repairLed(plan,id){
 const {lamp,reverse,out,ground}=plan
 if(reverse)flipLed(lamp)
 const [x,y]=endpoint(lamp.id+':K'),[u,v]=endpoint(ground.other)
 const [ax,ay]=endpoint(lamp.id+':A'),[ox,oy]=endpoint(out.other)
 const dr=(u>=x?1:-1)
 const atBottom=v-y>160
 const ry=atBottom?Math.round((v+y)/2):y+110
 const rx=x+(atBottom?0:(x<ax?-60:60))
 const r={type:'res',id,x:rx,y:ry,rot:90,value:220}
 parts.push(r)
 const fromLed=x===rx?[]:[[x,y+23],[rx,y+23]]
 const returnVia=atBottom?[[rx,v]]:[[rx,ry+75],[u-38*dr,ry+75],[u-38*dr,v]]
 wires.splice(wires.indexOf(ground.w),1,[lamp.id+':K',id+':1',1,fromLed],[id+':2',ground.other,1,returnVia])
 if(ox>ax+60&&ax>x){
  const mid=Math.round((ox+ax)/2)
  out.w.splice(0,4,lamp.id+':A',out.other,2,[[mid,ay],[mid,oy]])
 }
}
function offerLedHelp(){
 const plan=ledPlan()
 if(!plan||drawing||schematic||failedWire>=0)return
 const gpio='GPIO'+plan.out.pin.num
 const message=plan.reverse?'LED inversée. Le + doit aller à '+gpio+' et le − à GND via 220 Ω.':'LED sans résistance. La lumière est simulée, le courant est inconnu.'
 guide(message,plan.reverse?'Corriger et tester':'Ajouter 220 Ω',()=>{
  const current=ledPlan()
  if(!current||current.lamp!==plan.lamp)return
  remember()
  repairLed(current,idFor())
  selected='';changed()
  if(testButton())pulse()
  else $('run').click()
 },true)
 $('guide').classList.add('ledAdvice')
}
function redExample(){
 const data=exampleProject(0)
 data.name='S3 · LED rouge et bouton'
 Object.assign(data.parts.find(p=>p.id==='D'),{color:'#f3262c',x:106,y:270})
 Object.assign(data.parts.find(p=>p.id==='R'),{x:90,y:392})
 data.wires[2]=['cpu:l7','D:A',2,[]]
 data.wires[3]=['D:K','R:1',1,[]]
 data.wires[4]=['R:2','cpu:l21',1,[]]
 data.files['main.py']=lessonButton.replaceAll('\n\n','\n')
 return data
}
