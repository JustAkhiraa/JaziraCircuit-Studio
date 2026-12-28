// Allumage d’une carte : lecture du programme, noms de ses broches, état de départ.
// Une partie de la carte simulée, assemblée par machine() (engine.js). « cx » réunit ce que les parties partagent.
function machineStart(cx){
 const {io}=cx
 // Un programme Python (micropython.js) arrive sous forme de fonction : elle reçoit la machine et rend son pas.
 // Croquis Arduino : l'interpréteur C++ (cpp.js) prend le relais, sauf pour la traduction Python de secours.
 const spi=typeof cx.source==='string'&&/SPI\.transfer\s*\(/.test(cx.source)
 // Après un redémarrage, le programme déjà préparé garde le texte du croquis.
 const text=typeof cx.source==='string'?cx.source:cx.source?.sketch,sketch=typeof text==='string'
 if(typeof cx.source==='string'&&!(isPy()&&!io.vcc)){cx.source=cppProgram(cx.source);if(typeof cx.source==='function')cx.source.sketch=text}
 const python=typeof cx.source==='function'
 const {out,loop,funcs}=python?{out:[],loop:0,funcs:cx.source.funcs||new Map()}:compile(cx.source)
 if(!python&&isPy()&&!io.vcc)for(const item of out)if(item.line)item.line=pythonRows[item.line-1]??item.line
 const vcc=io.vcc||logicVoltage(),settings=io.config||{}
 const vars=Object.assign(Object.create(null),{FALLING:2,RISING:3,CHANGE:1,LOW:0,HIGH:1,NULL:0,nullptr:0,...oledConstants,...(boardConstants[controller()?.type]||{}),LSBFIRST:0,MSBFIRST:1,true:1,false:0,OUTPUT:1,INPUT:0,INPUT_PULLUP:2,INPUT_PULLDOWN:3})
 // Une carte secondaire garde son propre brochage.
 const model=(io.owner?part(io.owner)?.type:null)??(controller()?.type)
 vars.LED_BUILTIN=(builtinLed[model])??13
 const rgbPin=rgbPins[model]
 if(rgbPin!=null)Object.assign(vars,{RGB_BUILTIN:vars.LED_BUILTIN,RGB_BRIGHTNESS:64})
 if(bootPins[model]!=null)vars.BOOT_PIN=bootPins[model]
 const names=analogNames[model]
 if(names)names.forEach((n,i)=>vars['A'+i]=n)
 else for(let i=0;i<(model==='mega'?16:8);i++)vars['A'+i]=(model==='mega'?54:model==='stm64'?16:14)+i
 for(const pin of pins[model]||[])if(pin.num!=null){
  vars['D'+pin.num]=pin.num
 }
 for(const pin of pins[model]||[])if(pin.alias){vars[pin.alias]=pin.num
 }
 Object.assign(vars,ledcConstants,netConstants,{ADC_0db:0,ADC_2_5db:1,ADC_6db:2,ADC_11db:3},{...spiNames(model),...fileConstants(model)},touchConstants(model),sleepConstants(model),sketch?kitConstants(text):{})
 const vm={vars,port:io,model,now:0,wake:0,pc:0,log:[],baud:9600,rx:''}
 vm.knows=name=>funcs.has(name);
 // Ce que la carte sait de son démarrage : cause, mémoire RTC gardée, broches maintenues. Rien au premier allumage.
 vm.boot=io.boot||null;io.boot=null
 if(vm.boot?.held?.size){vm.nap=sleepNew();vm.nap.holds=new Set(vm.boot.held);vm.nap.kept=new Set(vm.boot.held);vm.nap.holdAll=vm.boot.holdAll}
 // Raspberry Pi 5 : les broches passent par le contrôleur RP1 (rp1.js).
 if(rp1Has(model))vm.rp1=rp1New()
 // Autres cartes Linux : chaque broche choisit une fonction (pinmux.js).
 if(muxHas(model))vm.mux=muxNew(model)
 if(sketch)avrInstall(vm,text)
 const interrupts=new Map(),digitalState=new Map(),avr=serialAvr(model)
 // Résolution par défaut de l'ADC : 13 bits sur ESP32-S2, 12 sur les autres ESP32, 10 sur 5 V.
 const adcDefault=(adcBits[model])||(vcc===5?10:12)
 vm.stats=new Map()
 Object.assign(cx,{vm,settings,model,digitalState,vcc,funcs,interrupts,avr,vars,rgbPin,sketch,adcDefault,python,text,out,loop,spi})
}
