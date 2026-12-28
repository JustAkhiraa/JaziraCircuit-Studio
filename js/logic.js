// Portes idéales avec alimentation implicite au niveau de la carte active.
const logicTable={
 inv:['NOT','A',a=>!a],and2:['AND','A B',(a,b)=>a&&b],or2:['OR','A B',(a,b)=>a||b],
 xor2:['XOR','A B',(a,b)=>a!==b],nand2:['NAND','A B',(a,b)=>!(a&&b)],
 nor2:['NOR','A B',(a,b)=>!(a||b)],xnor2:['XNOR','A B',(a,b)=>a===b],
 mux:['MUX','A B S',(a,b,s)=>s?b:a],
 dff:['Bascule D','D CLK'],dfr:['Bascule DR','D CLK R'],dfsr:['Bascule DSR','D CLK R S'],osc:['Horloge','']
}
library.push(['Logique numérique',...Object.entries(logicTable).map(([type,[name,ins]])=>{
 const box='-6 -6 140 106',inputs=ins?ins.split(' '):[]
 pins[type]=inputs.map((id,i)=>({x:4,y:46+(i-(inputs.length-1)/2)*23,id,name:id}))
 pins[type].push({x:124,y:46,id:'Q',name:'Sortie Q'})
 if(type.startsWith('df')){
  pins[type].at(-1).y=29
  pins[type].push({x:124,y:64,id:'NOTQ',name:'Sortie inversée NOTQ'})
 }
 catalog[type]={name,box}
 connector[type]=extras[type]=[name,ins]
 return [type,name,box]
})])
ranges.osc=[['frequency','Fréquence',1,50,2,'Hz']]
function logicArt(type){
 return rect(18,1,92,91,'url(#case)',8)+rect(23,7,82,79,'#28293c',5)+
 txt(64,36,({dff:'D',dfr:'DR',dfsr:'DSR',osc:'CLK'})[type]||logicTable[type][0],10,'#f3f5ff','font-weight="600"')+
 txt(64,76,({and2:'&',or2:'≥1',xor2:'=1',mux:'2:1',inv:'¬',nand2:'¬&',nor2:'=0',xnor2:'≠1',osc:'∿'})[type]||'↑',11,'#abaebc')+dot(64,53,6,'#676e81','class="logicState"')+
 pins[type].map(({id,x,y})=>path('M'+x+' '+y+'h'+(x<10?14:-14),'#828a9a',5)+dot(x,y,5,'url(#brass)')+txt(x<10?30:98,y+3,pins[type].find(k=>k.id===id).port||id,8)).join('')
}
function applyLogic(devices,map,root,drive,now,memory,volts){
 const pending=new Set(devices)
 for(let i=0;i<devices.length&&pending.size;i++){
  let changed=false
  for(const p of pending){
   const [,inputs,calc]=logicTable[p.type]
   const levels=inputs?inputs.split(' ').map(k=>map.get(root(p.id+':'+k))):[]
   if(levels.some(v=>v==null))continue
   const bits=levels.map(v=>v>volts/2)
   let high
   if(p.type==='osc')high=Math.floor(now*(p.frequency||2)/500)%2===1
   else if(calc)high=calc(...bits)
   else{
    const [d,clk,r,s]=bits
    const old=memory.get(p.id)||{q:false,clk:false}
    high=r?false:s?true:!old.clk&&clk?d:old.q
    memory.set(p.id,{q:high,clk})
   }
   drive(p.id+':Q',high?volts:0)
   if(p.type.startsWith('df'))drive(p.id+':NOTQ',high?0:volts)
   pending.delete(p);changed=true
  }
  if(!changed)break
 }
}
