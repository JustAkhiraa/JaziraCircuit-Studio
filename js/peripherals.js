// Contacts passifs, sorties et mémoires des périphériques du catalogue.
function bridgePeripheral(p,join){
 const link=(a,b)=>join(p.id+':'+a,p.id+':'+b)
 if(p.type==='toggle')link('2',p.value===1?'3':'1')
 if(p.type==='dip')for(let n=1;n<=8;n++)if(p.value&(1<<(n-1)))link(n+'a',n+'b')
 if(p.type==='dualRelay')for(const n of [1,2])link('P'+n,(p.closed?'NO':'NC')+n)
 if(p.type==='mux16'&&p.channel>=0)link('SIG','I'+p.channel)
}
function selectPeripheral(p,net){
 const get=k=>net.voltage(p.id+':'+k)
 if(p.type==='dualRelay')p.closed=Math.abs(get('COIL1')-get('COIL2'))>=3
 if(p.type==='mux16')p.channel=get('VCC')>2&&get('GND')===0&&!(get('EN')>1.5)?
 [0,1,2,3].reduce((sum,i)=>sum+(get('S'+i)>1.5?1<<i:0),0):-1
}
const registers=['shiftIn','shiftOut','nlsf','driver','load5','load50']
function drivePeripherals(devices,map,root,drive,clock,memory){
 for(const p of devices){
 const t=p.type
 if(t==='customChip'){chipOutputs(p,map,root,drive);continue}
 const get=k=>map.get(root(p.id+':'+k)),out=(k,v)=>drive(p.id+':'+k,v)
 if(t==='e22'&&get('3V3')>2.9&&get('GND')===0){out('RDY',get('EN')>1.5?3.3:0);continue}
 const v=get(t==='driver'?'VDD':t==='rtc'?'5V':'VCC')
 if(!(v>0)||get(t==='driver'?'GND.1':'GND')!==0)continue
 const bit=k=>+(get(k)>v*.45)
 if(t==='maxLed'){
 const state=memory.get(p.id)||{reg:new Uint8Array(16),word:0,clock:0,cs:1}
 const clk=bit('CLK'),cs=bit('CS')
 if(!clk&&state.clock)state.out=state.word>>>15
 if(clk&&!state.clock)state.word=(state.word<<1|bit('DIN'))&65535
 if(cs&&!state.cs){state.reg[state.word>>>8&15]=state.word&255;state.active=true}
 state.clock=clk;state.cs=cs;memory.set(p.id,state)
 out('DOUT',state.out?v:0)
 }
 if(t==='sonar')out('ECHO',0)
 if(t==='motion')out('OUT',p.value?v:0)
 if(t==='slider')out('SIG',v*p.value/100)
 if(t==='ntc'){
 const r=Math.exp(3950*(1/((p.temperature??25)+273.15)-1/298.15))
 out('OUT',v*r/(1+r))
 }
 if(t==='gas'){const a=5*p.value/(51.16+p.value)*(lab.warm>0?Math.min(1,clock/(lab.warm*1000)):1);out('AOUT',Math.min(v,a));out('DOUT',a>(p.threshold??4.4)?0:v)}
 if(t==='rtc')out('SQW',Math.floor(clock*(1+(lab.ppm||0)/1e6)/500)%2?v:0)
 if(t==='ir')out('DAT',devices.some(r=>r.type==='remote'&&r.value)?0:v)
 if(!registers.includes(t))continue
 const old=memory.get(p.id)||{}
 let {data=0,held}=old
 if(t==='load5'||t==='load50'){
 const clk=bit('SCK')
 let {ready=100,count=0}=old
 if(clock>=ready){
 if(!count)data=Math.round(Math.max(0,Math.min(1,p.value/(t==='load5'?5000:50000)))*0x7fffff)
 if(clk&&!old.clk&&++count>24){ready=clock+100;count=0}
 }
 out('DT',clock<ready||(count&&(data>>(24-count)&1))?v:0)
 memory.set(p.id,{clk,ready,count,data});continue
 }
 if(t==='driver'){
 const clk=bit('STEP')
 if(get('VMOT')>2&&!bit('ENABLE')&&bit('SLEEP')&&bit('RESET')){
 if(clk&&!old.clk)data=(data+(bit('DIR')?1:3))%4
 for(const [k,n] of [['1A',0],['1B',2],['2A',1],['2B',3]])out(k,(data+n)%4===0||(data+n)%4===3?get('VMOT'):0)
 }
 memory.set(p.id,{clk,data});continue
 }
 if(t==='shiftIn'){
 const clk=bit('CP')
 if(!bit('PL'))data=Array.from({length:8},(_,i)=>bit('D'+i)<<i).reduce((a,b)=>a+b)
 else if(clk&&!old.clk&&!bit('CE'))data=((data<<1)|bit('DS'))&255
 out('Q7',data&128?v:0);out('Q7_N',data&128?0:v)
 memory.set(p.id,{data,clk});continue
 }
 const alt=t==='nlsf',clk=bit(alt?'SCK':'SHCP'),latch=bit(alt?'RCK':'STCP')
 if(get(alt?'SCLR':'MR')===0)data=0
 else if(clk&&!old.clk)data=((data<<1)|bit(alt?'SI':'DS'))&255
 if(latch&&!old.latch)held=data
 if(held!=null&&!bit('OE'))for(let i=0;i<8;i++)out('Q'+(alt?'ABCDEFGH'[i]:i),held&(1<<i)?v:0)
 out(alt?'SQH':'Q7S',data&128?v:0)
 memory.set(p.id,{data,held,clk,latch})
 }
}
const requiredBus={
 ds:'DQ',load5:'DT SCK',load50:'DT SCK',ir:'DAT',baro:'SDA SCL',imu:'SDA SCL',rtc:'SDA SCL',
 lcdParallel:'RS E D4 D5 D6 D7',lcdWide:'RS E D4 D5 D6 D7',lcd20:'SDA SCL',grove:'SDA SCL',
 nokia:'DIN CLK CE DC',paper:'DIN CLK CS DC',tft:'MOSI SCK CS D/C',touch:'MOSI SCK CS D/C',
 tm:'CLK DIO',tmDP:'CLK DIO',maxLed:'DIN CLK CS',pixel:'DIN',ring:'DIN',strip:'DIN',gridLed:'DIN',meter:'DIN',sd:'DO DI CS SCK'
}
function peripheralReady(p,net){
 const get=k=>net.voltage(p.id+':'+k)
 if(!requiredBus[p.type]||!((get('VCC')??get('VDD')??get('5V')??get('3.3V'))>2)|| (get('GND')??get('VSS'))!==0)return false
 const lines=requiredBus[p.type].split(' ').map(k=>signalPin(p,k,net))
 return !lines.includes(undefined)&&new Set(lines).size===lines.length
}
function peripheralCall(name,[a,b,c,d],machine){
 const candidates=parts.filter(p=>requiredBus[p.type]&&peripheralReady(p,machine.port))
 if(name==='sensorValue'){
 const p=candidates.find(p=>p.type===a||p.id===a)
 if(!p)throw Error('Capteur indisponible. Vérifie le bus et l’alimentation.')
 return ['rtc','load5','load50'].includes(p.type)?localHardware('readPart',[p.id],machine):p.temperature??p.value
 }
 if(name==='irRead')return candidates.some(p=>p.type==='ir')?parts.find(p=>p.type==='remote')?.value||0:0
 if(name==='cardWrite'||name==='cardRead'){
 const card=candidates.find(p=>p.type==='sd')
 if(!card)return ''
 card.blocks??=new Map()
 if(name==='cardWrite'&&(card.blocks.size<128||card.blocks.has(String(a))))card.blocks.set(String(a),String(b).slice(0,512))
 return card.blocks.get(String(a))||''
 }
 if(name==='screenPrint'){machine.screenLines=[String(a),String(b??'')];return 0}
 if(name==='setPixel')return extraCall('pixel',[a,b,c,d],machine)
}
function releaseIr8(machine,t){
 if(!machine?.irPress)return
 for(const [p,press] of machine.irPress)if(t>=press.until){
  p.value=0;press.key.style.filter='';machine.irPress.delete(p)
 }
}
function pressPeripheral(e,p){
 if(p.type==='remote'){
 const key=e.target.closest('[data-ir]')
 if(!key)return false
 vm.irPress??=new Map()
 const earlier=vm.irPress.get(p)
 if(earlier)earlier.key.style.filter=''
 p.value=Number(key.dataset.ir)
 key.style.filter='brightness(2)'
 vm.irPress.set(p,{key,until:vm.now+95})
 return true
 }
 if(p.type==='toggle'||p.type==='motion')p.value=1-p.value
 else if(p.type==='dip'&&e.target.closest('[data-dip]'))p.value^=1<<Number(e.target.closest('[data-dip]').dataset.dip)
 else return false
 return true
}
function peripheralLight(p,get,i){
 if(p.type==='probe8')return get('D'+i)>1.5
 if(p.type==='bar')return get('A'+(i+1))-get('C'+(i+1))>1.3
 if(p.type==='quad'){
 const diff=get('ABCDEFG'[i%8]||'DP')-get('DIG'+(1+Math.floor(i/8)))
 return (p.common==='anode'?-diff:diff)>1.3
 }
}
function pixelCurrent(frame){
 return frame.reduce((s,v)=>s+(String(v).match(/\d+/g)||[]).reduce((a,b)=>a+Number(b),0)/255*20,0)
}
function drawPeripheral(p,el,get){
 if(p.type==='customChip'&&p.display&&typeof chipScreen==='function')chipScreen(p,el)
 const t=p.type,unit=modulesV4[t],set=(sel,s)=>{const a=el.querySelector(sel);if(a)a.textContent=s}
 const ready=!!vm&&!!requiredBus[t]&&(peripheralReady(p,io)||(vm.frames?.has(p.id)&&Object.hasOwn(pixelsPerDevice,t)&&pixelPower(p,io)))
 if(['tft','touch','paper','nokia'].includes(t))renderSpi8(el,ready&&vm.rasters?.get(p.id),unit.width,screenLight(p))
 set('.v4label',t==='probe8'&&vm?.channels?.has(p.id)?vm.channels.get(p.id).events.length+' échantillons':styleValue(p))
 if(t==='meter'){
 const {hz,watts}=pixelMeter(ready?vm:null,p.id)
 set('.rate6',hz.toFixed(1).replace('.',',')+' Hz');set('.watts6',watts.toFixed(2).replace('.',',')+' W')
 }
 el.querySelector('.v4slider')?.setAttribute('transform','translate('+((unit.width-48)*p.value/(t==='slider'?100:1))+' 0)')
 el.querySelectorAll('.v4switch').forEach((a,i)=>a.setAttribute('y',p.value&(1<<i)?0:18))
 if(t==='gridLed'||t==='strip'||t==='ring'){
 const n=pixelCount(p),c=unit.width/2
 const key=[n,p.rows,p.columns,t].join('-')
 if(el.dataset.grid7!==key){
 el.dataset.grid7=key
 if(t==='gridLed'){
 const cols=p.columns||8,rows=p.rows||8,h=Math.min(56/rows,(unit.width-24)/cols)
 el.querySelectorAll('.v4pixel').forEach(node=>node.remove())
 el.insertAdjacentHTML('beforeend',seq(n,i=>rect(c+(i%cols-cols/2)*h,39+(Math.floor(i/cols)-rows/2)*h,h*.95,h*.95,'#394859',.5,'class="v4pixel"')))
 }else if(p.pixels){
 const visual=el.querySelector('.pixelFaces7')
 if(visual)visual.innerHTML=stripFaces(t,unit.width,n)
 }
 }
 }
 el.querySelectorAll('.v4pixel,.v4segment').forEach((a,i)=>{
 const chip=t==='maxLed'&&ready&&io.memory.get(p.id)
 if(chip?.active){
 const r=chip.reg,row=Math.floor(i/8),on=r[15]&1||r[12]&1&&row<=(r[11]&7)&&r[row+1]&(128>>(i%8))
 a.setAttribute('fill',on?'#ff3e36':'#392831')
 a.setAttribute('opacity',on&&!(r[15]&1) ? .28+.72*(r[10]&15)/15 : 1)
 return
 }
 const active=peripheralLight(p,get,i)
 a.setAttribute('fill',active?'#51ff94':ready&&(vm.frames?.get(p.id)||vm.matrix)?.[pixelOrder(p,i)]||'#394859')
 if(t==='quad')a.setAttribute('stroke',active?'#ff3e47':'#45262f')
 })
 const lines=t==='caption'?[p.note||'Note']:t==='wifi'?[p.note||'MyNetwork',p.enabled?'Actif · local':'Hors ligne']:t==='logoMark'?[p.note||'OC']:ready?vm.screens?.get(p.id)||vm.screenLines||[]:[]
 if(t==='tm'||t==='tmDP'){
 const digits=String(lines[0]??'').padStart(4,' ').slice(-4)
 const masks=[63,6,91,79,102,109,125,7,127,111]
 el.querySelectorAll('.tmBar').forEach((a,i)=>{
 const ch=digits[Math.floor(i/7)],lit=(ch==='-'?64:masks[ch]||0)&(1<<(i%7))
 a.setAttribute('stroke',lit?'#ff3e36':'#392831')
 a.setAttribute('opacity',lit?(vm?.brightness?.get(p.id)??1):1)
 })
 }
 const wide=['lcd20','lcdWide'].includes(t)
 ;['.v4output','.v4line','.v4row3','.v4row4'].forEach((sel,i)=>set(sel,(lines[i]||'').slice(0,wide?20:16)))
 if(t==='twoAxis')el.querySelectorAll('.rotor').forEach((node,i)=>node.setAttribute('transform','rotate('+(p.axes?.[i]?.angle||0)+' 0 0)'))
 el.querySelector('.v4light')?.setAttribute('fill',ready||p.closed?'#50ecaa':'#a5bac7')
}

// L’image reste vectorielle autour de la dalle. Le tampon SPI n’est réencodé qu’après une écriture.
// Rétroéclairage : si LED est relié à une broche de la carte, c'est elle qui l'allume, au besoin en PWM.
function screenLight(p,net=io){
 const pin=p.type==='tft'||p.type==='touch'?signalPin(p,'LED',net):null
 return pin==null?1:net.pwm?.[pin]??+(net.level?.[pin]>0)
}
// Image d'un écran SPI, dans un canevas à sa taille.
function rasterCanvas(frame,canvas=document.createElement('canvas')){
 canvas.width=frame.w;canvas.height=frame.h
 const ctx=canvas.getContext('2d'),data=ctx.createImageData(frame.w,frame.h),out=new Uint32Array(data.data.buffer),shown=rasterShown(frame)
 for(let i=0;i<shown.length;i++){const v=shown[i];out[i]=0xff000000|(v&255)<<16|v&0xff00|v>>16&255}
 ctx.putImageData(data,0,0);return canvas
}
function renderSpi8(el,frame,width,light=1){
 let image=el.querySelector('.spiRaster')
 if(image)image.style.opacity=light
 if(!frame){image?.remove();return}
 if(image?.dataset.revision===String(frame.version)&&image._source===frame)return
 const canvas=rasterCanvas(frame)
 if(!image){
  image=document.createElementNS('http://www.w3.org/2000/svg','image')
  image.setAttribute('class','spiRaster')
  image.setAttribute('x',11);image.setAttribute('y',10)
  image.setAttribute('width',width-22);image.setAttribute('height',56)
  image.setAttribute('preserveAspectRatio',frame.w===240?'xMidYMid meet':'none')
  image.style.imageRendering=frame.w>100?'auto':'pixelated';image.style.pointerEvents='none'
  el.append(image)
 }
 image.setAttribute('href',canvas.toDataURL())
 image.dataset.revision=String(frame.version);image._source=frame
}
