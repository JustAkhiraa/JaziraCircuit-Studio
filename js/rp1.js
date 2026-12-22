// Contrôleur d'entrées-sorties RP1 du Raspberry Pi 5 (point 43). Aucun accès à la page.
// Source : « RP1 Peripherals », Raspberry Pi, 93 pages. Tableau 4 : fonctions des broches. 3.1.2 : interruptions.
// Tableaux 7, 8 et 21 : registres STATUS, CTRL et PADS. Table des fonctions recoupée avec le pilote Linux pinctrl-rp1.
// Les réglages faits à la demande du programme suivent ce pilote : entrée et sortie activées, événement effacé avant l'appel.
// Non simulés : filtre anti-rebond, DMA, PIO, DPI, I²S, SDIO, USB, Ethernet et durée du trajet sur PCI Express.
const rp1Source='https://datasheets.raspberrypi.com/rp1/rp1-peripherals.pdf'
const rp1Range=(n,f)=>Array.from({length:n},(_,i)=>f(i))
// Une ligne par fonction (a0 à a8), une colonne par GPIO (0 à 27). « - » : réservé dans le document.
const rp1Alt=[
 ['SPI0_SIO[3]','SPI0_SIO[2]','SPI0_CSn[3]','SPI0_CSn[2]','GPCLK[0]','GPCLK[1]','GPCLK[2]','SPI0_CSn[1]','SPI0_CSn[0]','SPI0_SIO[1]','SPI0_SIO[0]','SPI0_SCLK','PWM0[0]','PWM0[1]','PWM0[2]','PWM0[3]',
  'SPI1_CSn[2]','SPI1_CSn[1]','SPI1_CSn[0]','SPI1_SIO[1]','SPI1_SIO[0]','SPI1_SCLK','SDIO0_CLK','SDIO0_CMD','SDIO0_DAT[0]','SDIO0_DAT[1]','SDIO0_DAT[2]','SDIO0_DAT[3]'],
 ['DPI_PCLK','DPI_DE','DPI_VSYNC','DPI_HSYNC',...rp1Range(24,i=>'DPI_D['+i+']')],
 [...rp1Range(16,i=>'UART'+((i>>2)+1)+'_'+['TX','RX','CTS','RTS'][i&3]),'MIPI0_DSI_TE','MIPI1_DSI_TE','I2S0_SCLK','I2S0_WS',...rp1Range(8,i=>'I2S0_'+(i&1?'SDO':'SDI')+'['+(i>>1)+']')],
 [...rp1Range(16,i=>'I2C'+((i>>1)&3)+'_'+(i&1?'SCL':'SDA')),'-','-','PWM0[2]','PWM0[3]','GPCLK[0]','GPCLK[1]','I2C3_SDA','I2C3_SCL','-','AUDIO_IN_CLK','AUDIO_IN_DAT0','AUDIO_IN_DAT1'],
 ['-','-','UART0_IR_RX','UART0_IR_TX','UART0_RI','UART0_DTR','UART0_DCD','UART0_DSR','-','-','-','-','AUDIO_OUT_L','AUDIO_OUT_R','UART0_TX','UART0_RX','UART0_CTS','UART0_RTS','I2S1_SCLK','I2S1_WS',...rp1Range(8,i=>'I2S1_'+(i&1?'SDO':'SDI')+'['+(i>>1)+']')],
 rp1Range(28,i=>'SYS_RIO['+i+']'),
 rp1Range(28,i=>'PROC_RIO['+i+']'),
 rp1Range(28,i=>'PIO['+i+']'),
 ['SPI2_CSn[0]','SPI2_SIO[1]','SPI2_SIO[0]','SPI2_SCLK','SPI3_CSn[0]','SPI3_SIO[1]','SPI3_SIO[0]','SPI3_SCLK','SPI4_CSn[0]','SPI4_SIO[0]','SPI4_SIO[1]','SPI4_SCLK','SPI5_CSn[0]','SPI5_SIO[1]','SPI5_SIO[0]','SPI5_SCLK',
  '-','-','GPCLK[1]','-','-','-','-','-','SPI2_CSn[1]','SPI3_CSn[1]','SPI5_CSn[1]','SPI1_CSn[1]']
]
const rp1Gpio=5,rp1None=31
const rp1Functions=n=>rp1Alt.map(a=>a[n]||'-')
const rp1Find=(n,test)=>{const alt=rp1Alt.findIndex(a=>test.test(a[n]||''));return alt<0?null:{alt,name:rp1Alt[alt][n],unit:+rp1Alt[alt][n].match(/^(?:I2C|UART|SPI|PWM)(\d)/)[1]}}
const rp1Valid=n=>Number.isInteger(n)&&n>=0&&n<28

// ── Contrôleurs atteints par une broche ────────────────────────────────
// Toutes les paires SDA et SCL du connecteur, avec leur contrôleur.
const rp1Pairs=rp1Range(27,n=>{const a=rp1Find(n,/^I2C\d_SDA$/),b=rp1Find(n+1,/^I2C\d_SCL$/);return a&&b&&a.unit===b.unit?{unit:a.unit,sda:n,scl:n+1}:null}).filter(Boolean)
function rp1Wire(sda,scl){
 const a=rp1Valid(sda)&&rp1Find(sda,/^I2C\d_SDA$/),b=rp1Valid(scl)&&rp1Find(scl,/^I2C\d_SCL$/)
 if(a&&b&&a.unit===b.unit)return a.unit
 if(rp1Pairs.some(p=>p.sda===scl&&p.scl===sda))throw Error('SDA et SCL sont inversées : la paire du RP1 est SDA sur GPIO '+scl+' et SCL sur GPIO '+sda+'.')
 throw Error('GPIO '+sda+' et GPIO '+scl+' ne mènent à aucun contrôleur I²C du RP1. Paires SDA et SCL possibles : '+rp1Pairs.map(p=>p.sda+' et '+p.scl).join(', ')+'.')
}
// Brochages SPI complets : horloge, donnée sortante (SIO[0]), donnée entrante (SIO[1]).
const rp1SpiSets=[0,1,2,3,5].map(unit=>{
 const at=name=>rp1Range(28,n=>n).find(n=>rp1Functions(n).includes('SPI'+unit+'_'+name))
 return {unit,sck:at('SCLK'),mosi:at('SIO[0]'),miso:at('SIO[1]')}
})
function rp1Spi(sck,mosi,miso){
 const absent=n=>n==null||n<0
 const found=rp1SpiSets.find(s=>s.sck===sck&&(absent(mosi)||s.mosi===mosi)&&(absent(miso)||s.miso===miso))
 if(found)return found.unit
 if(sck===11&&mosi===9&&miso===10)throw Error('MOSI et MISO sont inversées : sur SPI0, MOSI est GPIO 10 et MISO est GPIO 9.')
 throw Error('Ces broches ne mènent à aucun contrôleur SPI du RP1. Brochages possibles (SCK, MISO, MOSI) : '+rp1SpiSets.map(s=>s.sck+', '+s.miso+', '+s.mosi).join(' ; ')+'.')
}
function rp1Uart(tx,rx){
 const a=tx==null?null:rp1Valid(tx)&&rp1Find(tx,/^UART\d_TX$/)||false,b=rx==null?null:rp1Valid(rx)&&rp1Find(rx,/^UART\d_RX$/)||false
 if(a===false||b===false||a&&b&&a.unit!==b.unit)throw Error('GPIO '+[tx,rx].filter(n=>n!=null).join(' et ')+' ne mènent pas à une liaison série du RP1. Paires TX et RX possibles : 14 et 15, 0 et 1, 4 et 5, 8 et 9, 12 et 13.')
 return (a||b)?.unit??null
}
// Voie de PWM matérielle : GPIO 12 à 15, 18 et 19. Ailleurs, un Raspberry Pi fait sa PWM par logiciel.
const rp1Pwm=n=>{const alt=rp1Alt.findIndex(a=>/^PWM0\[/.test(a[n]||''));return alt<0?null:{alt,name:rp1Alt[alt][n],channel:+rp1Alt[alt][n].match(/\[(\d)\]/)[1]}}

// ── État tenu pendant la simulation ────────────────────────────────────
const rp1New=()=>({pins:rp1Range(28,()=>({bound:null,mask:0,events:0,irqs:0,edges:0,at:null,used:false})),i2c:{},spi:{},uart:{},notes:new Set()})
const rp1Bits={edgeLow:1<<20,edgeHigh:1<<21}
const rp1Bind=(c,n,alt,name)=>{if(rp1Valid(n)){c.pins[n].bound={alt,name};c.pins[n].used=true}}
const rp1Free=(c,list)=>{for(const n of list)if(rp1Valid(n))c.pins[n].bound=null}
// Interruption demandée : le masque choisit les fronts. Un nouveau réglage efface les événements gardés.
function rp1Watch(c,n,mode){
 if(!rp1Valid(n))return
 const p=c.pins[n]
 p.mask=mode===1?rp1Bits.edgeLow|rp1Bits.edgeHigh:mode===3?rp1Bits.edgeHigh:mode===2?rp1Bits.edgeLow:0
 p.events=0;p.used=true
}
// Un front arrive : il est gardé dans STATUS. S'il est autorisé, l'hôte est prévenu et le pilote efface l'événement.
function rp1Edge(c,n,level,now){
 const p=c.pins[n]
 p.edges++;p.events|=level?rp1Bits.edgeHigh:rp1Bits.edgeLow
 if(!(p.events&p.mask))return false
 p.irqs++;p.at=now;p.events=0
 return true
}
function rp1I2c(vm,sda,scl){
 const c=vm.rp1,key=sda+','+scl
 if(vm.softWire?.has(key)){for(const n of [sda,scl])rp1Bind(c,n,rp1Gpio,'I²C par logiciel');return null}
 const unit=rp1Wire(sda,scl),old=c.i2c[unit]
 if(!old||old.sda!==sda||old.scl!==scl){
  // Une entrée de périphérique ne se choisit que sur une broche à la fois : l'ancienne paire est libérée.
  if(old)rp1Free(c,[old.sda,old.scl])
  c.i2c[unit]={sda,scl,frames:0,bytes:0,missing:0,last:null}
 }
 rp1Bind(c,sda,3,'I2C'+unit+'_SDA');rp1Bind(c,scl,3,'I2C'+unit+'_SCL')
 return c.i2c[unit]
}
// Avant chaque appel de la carte : vérifie que les broches demandées mènent bien au périphérique voulu.
function rp1Before(vm,call,args){
 const c=vm.rp1,[a,b,x]=args
 switch(call){
  case 'pinMode':if(rp1Valid(a)){c.pins[a].bound=null;c.pins[a].used=true}return
  case 'digitalWrite':case 'digitalRead':case 'analogWrite':case 'tone':case 'pulseDuty':case 'pulseNs':case 'servoWrite':if(rp1Valid(a))c.pins[a].used=true;return
  case 'Wire.begin':rp1I2c(vm,a??2,b??3);return
  case 'Wire.setClock':if(+a>1e6)throw Error('Les contrôleurs I²C du RP1 vont jusqu’à 1 MHz (Fast mode plus).');return
  case 'scanBus':rp1I2c(vm,a,b);return
  case 'SPI.begin':{
   const [sck,miso,mosi]=a==null?[11,9,10]:[a,b,x],unit=rp1Spi(sck,mosi,miso),alt=unit<2?0:8
   rp1Bind(c,sck,alt,'SPI'+unit+'_SCLK');if(mosi>=0)rp1Bind(c,mosi,alt,'SPI'+unit+'_SIO[0]');if(miso>=0)rp1Bind(c,miso,alt,'SPI'+unit+'_SIO[1]')
   c.spi[unit]??={sck,mosi,miso,bytes:0};c.spiUnit=unit;return
  }
  case 'SPI.transfer':if(c.spi[c.spiUnit])c.spi[c.spiUnit].bytes++;return
 }
}
// Après l'appel : deux broches branchées sur la même voie de PWM portent le même signal.
function rp1After(vm,call,args){
 if(call!=='analogWrite'&&call!=='pulseDuty'&&call!=='pulseNs')return
 const n=args[0],own=rp1Valid(n)&&rp1Pwm(n),io=vm.port
 if(!own)return
 for(let k=0;k<28;k++)if(k!==n&&k in io.pwm&&rp1Pwm(k)?.channel===own.channel){
  io.pwm[k]=io.pwm[n];io.level[k]=io.level[n]
  if(vm.pwmHz&&n in vm.pwmHz)vm.pwmHz[k]=vm.pwmHz[n]
  vm.rp1.notes.add('GPIO '+Math.min(k,n)+' et GPIO '+Math.max(k,n)+' partagent la voie '+own.name+' : elles portent le même signal.')
 }
}
// Chaque trame I²C passe par le contrôleur des broches en cours.
function rp1Frame(vm,{address,bytes=[],found}){
 const [sda,scl]=vm.wire||[2,3],unit=rp1I2c(vm,sda,scl)
 if(!unit)return
 unit.frames++;unit.bytes+=bytes.length;if(!found)unit.missing++
 unit.last={address,found}
}
function rp1Serial(vm,tx,rx){
 const unit=rp1Uart(tx,rx);if(unit==null)return
 const alt=unit?2:4
 if(tx!=null)rp1Bind(vm.rp1,tx,alt,'UART'+unit+'_TX')
 if(rx!=null)rp1Bind(vm.rp1,rx,alt,'UART'+unit+'_RX')
 vm.rp1.uart[unit]={tx,rx}
}

// ── Lecture : fonction, sens, niveau et registres d'une broche ─────────
function rp1Pin(vm,n){
 const c=vm.rp1,io=vm.port,p=c.pins[n],mode=io.modes[n],pwm=n in io.pwm&&rp1Pwm(n),tone=vm.tones?.has(n),soft=!pwm&&(n in io.pwm||tone)
 const used=!!(p.bound||mode!=null||n in io.pwm||p.used||p.mask)
 const fsel=!used?rp1None:pwm?pwm.alt:p.bound?p.bound.alt:rp1Gpio
 const oe=!!(used&&(pwm||soft||mode===1||p.bound&&/_TX$|_SCLK$|SIO\[0\]$/.test(p.bound.name)))
 // Un bus I²C au repos est tiré à 3,3 V par ses rappels : les trames, trop brèves, se lisent dans l'analyseur.
 const bus=!!p.bound&&/^I2C|^I²C/.test(p.bound.name),volts=bus?3.3:io.read(n)??0,level=used&&volts>1.65?1:0,out=+((io.level[n]||0)>0)
 const pull=!used?'inconnu':bus||mode===2?'haut':mode===3?'bas':'aucun'
 const name=!used?'Aucune':pwm?pwm.name:p.bound?p.bound.name:'SYS_RIO['+n+']'
 return {n,used,fsel,name,oe,out,level,volts,pull,soft:soft?(tone?'Son fait par logiciel':'PWM par logiciel'):'',duty:n in io.pwm?io.pwm[n]:null,mask:p.mask,events:p.events,irqs:p.irqs,edges:p.edges,at:p.at}
}
const rp1Hex=v=>'0x'+(v>>>0).toString(16).padStart(8,'0')
function rp1Registers(vm,n){
 const p=rp1Pin(vm,n),irq=!!(p.events&p.mask),on=p.used
 // PADS : valeurs de départ OD=1, IE=0, force 4 mA, trigger de Schmitt. Une broche choisie a OD=0 et IE=1.
 const pad=(on?0:1<<7)|(on?1<<6:0)|1<<4|(p.pull==='haut'?1<<3:0)|(p.pull==='bas'?1<<2:0)|1<<1
 const ctrl=(p.fsel|4<<5|p.mask)>>>0
 const status=((irq?1<<29|1<<28:0)|(p.level?1<<23:1<<22)|p.events|(p.level?1<<19|1<<18|1<<17:0)|(p.oe?1<<13|1<<12:0)|(p.oe&&p.out?1<<9|1<<8:0))>>>0
 return {status,ctrl,pad,addresses:{status:0x400d0000+n*8,ctrl:0x400d0004+n*8,pad:0x400f0004+n*4}}
}
// Autorisations d'interruption vers le processeur, une par broche (PCIE_INTE).
const rp1Enabled=vm=>vm.rp1.pins.reduce((v,p,n)=>p.mask?(v|1<<n)>>>0:v,0)
const rp1Has=type=>type==='pi5'
// Registres lus en français : un intitulé, une valeur et les bits qui comptent.
function rp1Decode(vm,n){
 const r=rp1Registers(vm,n),bit=k=>r.status>>>k&1,p=rp1Pin(vm,n),fronts=[p.mask&rp1Bits.edgeHigh&&'montant',p.mask&rp1Bits.edgeLow&&'descendant'].filter(Boolean),kept=[p.events&rp1Bits.edgeHigh&&'montant',p.events&rp1Bits.edgeLow&&'descendant'].filter(Boolean)
 return [
  {name:'GPIO'+n+'_CTRL',address:r.addresses.ctrl,value:r.ctrl,facts:['FUNCSEL = '+p.fsel+(p.fsel===rp1None?' : aucune fonction':' : '+p.name),fronts.length?'Interruption sur front '+fronts.join(' et '):'Aucune interruption autorisée']},
  {name:'GPIO'+n+'_STATUS',address:r.addresses.status,value:r.status,facts:['Niveau lu : '+(bit(23)?'haut':'bas'),bit(13)?'Sortie active, à '+(bit(9)?1:0):'Sortie coupée',kept.length?'Front '+kept.join(' et ')+' gardé, sans appel':'Aucun front en attente']},
  {name:'PADS GPIO'+n,address:r.addresses.pad,value:r.pad,facts:[r.pad>>6&1?'Entrée activée (IE)':'Entrée coupée',r.pad>>7&1?'Sortie interdite (OD)':'Sortie permise','Rappel : '+(r.pad>>3&1?'vers 3,3 V':r.pad>>2&1?'vers la masse':p.used?'aucun':'valeur de départ non modélisée'),'Force : 4 mA','Trigger de Schmitt activé']}
 ]
}
