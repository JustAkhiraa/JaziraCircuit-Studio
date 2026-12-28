// Fonctions des broches des cartes Linux : une broche n'est reliée qu'à un seul contrôleur à la fois. Aucun accès à la page.
// Le Raspberry Pi 5 a son propre fichier (rp1.js).
// Sources, relues le 23 décembre 2026 :
//  pi4 : « BCM2711 ARM Peripherals », 5.3, tableau des fonctions ALT0 à ALT5.
//  orange5 : pilote Linux, rk3588s-pinctrl.dtsi (numéro de fonction et groupe M0 à M4). GPIO n vaut banque × 32 + A0…D7.
//  bone et green : manuel de la BeagleBone Black, chapitre 7, modes 0 à 7 de P8 et P9. Sans les lignes PRU, LCD et GPMC.
//  berry et banana0 : tableaux du connecteur de docs.banana-pi.org (TWI y désigne l'I²C). Aucun numéro de mode publié.
//  orange3 : pilote Linux, pinctrl-sun50i-h616.c (relu le 24 décembre 2026). GPIO n vaut port × 32 + numéro : PC = 64, PH = 224.
const muxTables={
 pi4:{
  0:'0:I2C0_SDA 1:SA5 2:PCLK 3:SPI3_CE0 4:UART2_TX 5:I2C6_SDA',
  1:'0:I2C0_SCL 1:SA4 2:DE 3:SPI3_MISO 4:UART2_RX 5:I2C6_SCL',
  2:'0:I2C1_SDA 1:SA3 2:LCD_VSYNC 3:SPI3_MOSI 4:CTS2 5:I2C3_SDA',
  3:'0:I2C1_SCL 1:SA2 2:LCD_HSYNC 3:SPI3_SCK 4:RTS2 5:I2C3_SCL',
  4:'0:GPCLK0 1:SA1 2:DPI_D0 3:SPI4_CE0 4:UART3_TX 5:I2C3_SDA',
  5:'0:GPCLK1 1:SA0 2:DPI_D1 3:SPI4_MISO 4:UART3_RX 5:I2C3_SCL',
  6:'0:GPCLK2 1:SOE_N/SE 2:DPI_D2 3:SPI4_MOSI 4:CTS3 5:I2C4_SDA',
  7:'0:SPI0_CE1 1:SWE_N/SRW_N 2:DPI_D3 3:SPI4_SCK 4:RTS3 5:I2C4_SCL',
  8:'0:SPI0_CE0 1:SD0 2:DPI_D4 3:BSCSL/CE_N 4:UART4_TX 5:I2C4_SDA',
  9:'0:SPI0_MISO 1:SD1 2:DPI_D5 3:BSCSL/MISO 4:UART4_RX 5:I2C4_SCL',
  10:'0:SPI0_MOSI 1:SD2 2:DPI_D6 3:BSCSLSDA/MOSI 4:CTS4 5:I2C5_SDA',
  11:'0:SPI0_SCK 1:SD3 2:DPI_D7 3:BSCSLSCL/SCLK 4:RTS4 5:I2C5_SCL',
  12:'0:PWM0_0 1:SD4 2:DPI_D8 3:SPI5_CE0 4:UART5_TX 5:I2C5_SDA',
  13:'0:PWM0_1 1:SD5 2:DPI_D9 3:SPI5_MISO 4:UART5_RX 5:I2C5_SCL',
  14:'0:UART0_TX 1:SD6 2:DPI_D10 3:SPI5_MOSI 4:CTS5 5:UART1_TX',
  15:'0:UART0_RX 1:SD7 2:DPI_D11 3:SPI5_SCK 4:RTS5 5:UART1_RX',
  16:'1:SD8 2:DPI_D12 3:CTS0 4:SPI1_CE2 5:CTS1',
  17:'1:SD9 2:DPI_D13 3:RTS0 4:SPI1_CE1 5:RTS1',
  18:'0:PCM_CLK 1:SD10 2:DPI_D14 3:SPI6_CE0 4:SPI1_CE0 5:PWM0_0',
  19:'0:PCM_FS 1:SD11 2:DPI_D15 3:SPI6_MISO 4:SPI1_MISO 5:PWM0_1',
  20:'0:PCM_DIN 1:SD12 2:DPI_D16 3:SPI6_MOSI 4:SPI1_MOSI 5:GPCLK0',
  21:'0:PCM_DOUT 1:SD13 2:DPI_D17 3:SPI6_SCK 4:SPI1_SCK 5:GPCLK1',
  22:'0:SD0_CLK 1:SD14 2:DPI_D18 3:SD1_CLK 4:ARM_TRST 5:I2C6_SDA',
  23:'0:SD0_CMD 1:SD15 2:DPI_D19 3:SD1_CMD 4:ARM_RTCK 5:I2C6_SCL',
  24:'0:SD0_DAT0 1:SD16 2:DPI_D20 3:SD1_DAT0 4:ARM_TDO 5:SPI3_CE1',
  25:'0:SD0_DAT1 1:SD17 2:DPI_D21 3:SD1_DAT1 4:ARM_TCK 5:SPI4_CE1',
  26:'0:SD0_DAT2 2:DPI_D22 3:SD1_DAT2 4:ARM_TDI 5:SPI5_CE1',
  27:'0:SD0_DAT3 2:DPI_D23 3:SD1_DAT3 4:ARM_TMS 5:SPI6_CE1'
 },
 orange5:{
  47:'2:MIPIM0_CAMERA2_CLK 3:SPDIF1M0_TX 4:PCIE30X2_PERSTN_M3 5:HDMIM2_RX_CEC 6:SATA2_ACT_LED_M1 9:I2C5_SDA_M3 10:UART1_RX_M1 11:PWM13_M2',
  46:'2:MIPIM0_CAMERA1_CLK 3:SPDIF0M0_TX 4:PCIE30X2_WAKEN_M3 5:HDMIM2_RX_HPDIN 9:I2C5_SCL_M3 10:UART1_TX_M1',
  54:'3:PDM0_CLK0_M0 9:I2C4_SDA_M4 11:PWM15_M2',
  131:'1:CIF_D3 2:BT1120_D3 4:PCIE30X1_0_CLKREQN_M1 10:UART0_TX_M2',
  132:'1:CIF_D4 2:BT1120_D4 4:PCIE30X1_0_WAKEN_M1 8:SPI2_MISO_M1 9:I2C3_SCL_M2 10:UART0_RX_M2',
  138:'1:CIF_HREF 2:BT1120_D8 3:I2S1M0_SDO1 4:PCIE30X1_1_BUTTON_RSTN 8:SPI0_CE0_M1 9:I2C7_SCL_M3 10:UART8M0_RTSN 11:PWM14_M1 12:CAN1_RX_M1',
  29:'1:I2S1M1_SDO3 2:CPU_BIG1_AVS 8:SPI3_CE1_M2 9:I2C1_SDA_M2 10:CAN2_TX_M1 11:HDMIM1_TX0_SCL 13:SATA_MP_SWITCH',
  139:'1:CIF_VSYNC 2:BT1120_D9 3:I2S1M0_SDO2 4:PCIE20X1_2_BUTTON_RSTN 9:I2C7_SDA_M3 10:UART8M0_CTSN 11:PWM15_M1 12:CAN1_TX_M1',
  28:'1:I2S1M1_SDO2 2:PDM0M1_SDI2 3:PWM3_M0 8:SPI3_CE0_M2 9:I2C1_SCL_M2 10:CAN2_RX_M1 11:HDMIM1_TX0_SDA 12:PCIE30X2_PERSTN_M0 13:SATA_CPDET',
  59:'2:I2S0_SDI1 3:PDM0M0_SDI3 8:SPI1_CE0_M2 9:I2C1_SDA_M4 10:UART4_RX_M0 11:PWM1_M1',
  58:'1:I2S0_SDO3 2:I2S0_SDI2 3:PDM0M0_SDI2 8:SPI1_SCK_M2 9:I2C1_SCL_M4 10:UART4_TX_M0 11:PWM0_M1',
  49:'8:SPI4_MOSI_M0 9:I2C3_SCL_M0 10:UART3_TX_M0',
  48:'8:SPI4_MISO_M0 9:I2C3_SDA_M0 10:UART3_RX_M0',
  92:'1:EMMC_D4 9:I2C1_SCL_M3 10:UART5_RX_M2',
  50:'1:I2S0_MCLK 8:SPI4_SCK_M0 9:I2C6_SDA_M1 10:UART3_RTSN 11:PWM3_M2',
  52:'3:PDM0M0_CLK1 8:SPI4_CE1_M0 9:I2C2_SDA_M3 11:PWM11_M2',
  35:'5:HDMIM2_TX1_SDA 8:SPI4_CE0_M2 9:I2C4_SCL_M3 10:UART6M1_CTSN 11:PWM1_M2'
 },
 bone:{
  3:'7:GPIO1[6]',
  4:'7:GPIO1[7]',
  5:'7:GPIO1[2]',
  6:'7:GPIO1[3]',
  7:'2:TIMER4 7:GPIO2[2]',
  8:'2:TIMER7 7:GPIO2[3]',
  9:'2:TIMER5 7:GPIO2[5]',
  10:'2:TIMER6 7:GPIO2[4]',
  11:'4:EQEP2B_IN 7:GPIO1[13]',
  12:'4:EQEP2A_IN 7:GPIO1[12]',
  13:'4:EHRPWM2B 7:GPIO0[23]',
  14:'4:EHRPWM2_TRIPZONE_IN 7:GPIO0[26]',
  15:'4:EQEP2_STROBE 7:GPIO1[15]',
  16:'4:EQEP2_INDEX 7:GPIO1[14]',
  17:'4:EHRPWM0_SYNCO 7:GPIO0[27]',
  18:'3:MMC2_CLK 7:GPIO2[1]',
  19:'4:EHRPWM2A 7:GPIO0[22]',
  20:'2:MMC1_CMD 7:GPIO1[31]',
  21:'2:MMC1_CLK 7:GPIO1[30]',
  22:'7:GPIO1[5]',
  23:'7:GPIO1[4]',
  24:'7:GPIO1[1]',
  25:'7:GPIO1[0]',
  26:'7:GPIO1[29]',
  27:'7:GPIO2[22]',
  28:'7:GPIO2[24]',
  29:'7:GPIO2[23]',
  30:'7:GPIO2[25]',
  31:'2:EQEP1_INDEX 4:UART5_RX 6:UART5_CTSN 7:GPIO0[10]',
  32:'2:EQEP1_STROBE 6:UART5_RTSN 7:GPIO0[11]',
  33:'2:EQEP1B_IN 6:UART4_RTSN 7:GPIO0[9]',
  34:'2:EHRPWM1B 6:UART3_RTSN 7:GPIO2[17]',
  35:'2:EQEP1A_IN 6:UART4_CTSN 7:GPIO0[8]',
  36:'2:EHRPWM1A 6:UART3_CTSN 7:GPIO2[16]',
  37:'2:EHRPWM1_TRIPZONE_IN 4:UART5_TX 6:UART2_CTSN 7:GPIO2[14]',
  38:'2:EHRPWM0_SYNCO 4:UART5_RX 6:UART2_RTSN 7:GPIO2[15]',
  39:'3:EQEP2_INDEX 7:GPIO2[12]',
  40:'3:EQEP2_STROBE 4:PR1_EDIO_DATA_OUT7 7:GPIO2[13]',
  41:'3:EQEP2A_IN 7:GPIO2[10]',
  42:'3:EQEP2B_IN 7:GPIO2[11]',
  43:'3:EHRPWM2_TRIPZONE_IN 7:GPIO2[8]',
  44:'3:EHRPWM0_SYNCO 7:GPIO2[9]',
  45:'3:EHRPWM2A 7:GPIO2[6]',
  46:'3:EHRPWM2B 7:GPIO2[7]',
  911:'4:MMC1_SDCD 6:UART4_RX 7:GPIO0[30]',
  912:'7:GPIO1[28]',
  913:'4:MMC2_SDCD 6:UART4_TX 7:GPIO0[31]',
  914:'6:EHRPWM1A 7:GPIO1[18]',
  915:'6:EHRPWM1_TRIPZONE_INPUT 7:GPIO1[16]',
  916:'6:EHRPWM1B 7:GPIO1[19]',
  917:'0:SPI0_CE0 1:MMC2_SDWP 2:I2C1_SCL 3:EHRPWM0_SYNCI 4:PR1_UART0_TXD 7:GPIO0[5]',
  918:'0:SPI0_MOSI 1:MMC1_SDWP 2:I2C1_SDA 3:EHRPWM0_TRIPZONE 4:PR1_UART0_RXD 7:GPIO0[4]',
  919:'0:UART1_RTSN 1:TIMER5 2:DCAN0_RX 3:I2C2_SCL 4:SPI1_CE1 5:PR1_UART0_RTS_N 7:GPIO0[13]',
  920:'0:UART1_CTSN 1:TIMER6 2:DCAN0_TX 3:I2C2_SDA 4:SPI1_CE0 5:PR1_UART0_CTS_N 7:GPIO0[12]',
  921:'0:SPI0_MISO 1:UART2_TX 2:I2C2_SCL 3:EHRPWM0B 4:PR1_UART0_RTS_N 7:GPIO0[3]',
  922:'0:SPI0_SCK 1:UART2_RX 2:I2C2_SDA 3:EHRPWM0A 4:PR1_UART0_CTS_N 7:GPIO0[2]',
  923:'6:EHRPWM0_SYNCO 7:GPIO1[17]',
  924:'0:UART1_TX 1:MMC2_SDWP 2:DCAN1_RX 3:I2C1_SCL 5:PR1_UART0_TXD 7:GPIO0[15]',
  925:'1:EQEP0_STROBE 7:GPIO3[21]',
  926:'0:UART1_RX 1:MMC1_SDWP 2:DCAN1_TX 3:I2C1_SDA 5:PR1_UART0_RXD 7:GPIO0[14]',
  927:'1:EQEP0B_IN 7:GPIO3[19]',
  928:'1:EHRPWM0_SYNCI 3:SPI1_CE0 4:ECAPPWM2 7:GPIO3[17]',
  929:'1:EHRPWM0B 3:SPI1_MISO 4:MMC1_SDCD_MUX1 7:GPIO3[15]',
  930:'1:EHRPWM0_TRIPZONE 3:SPI1_MOSI 4:MMC2_SDCD_MUX1 7:GPIO3[16]',
  931:'1:EHRPWM0A 3:SPI1_SCK 4:MMC0_SDCD_MUX1 7:GPIO3[14]',
  941:'0:XDMA_EVENT_INTR1 2:TCLKIN 3:CLKOUT2 4:TIMER7_MUX1 7:GPIO0[20]',
  942:'0:ECAPPWM0 1:UART3_TX 2:SPI1_CE1 3:PR1_ECAP0_ECAP_CAPIN_APWM_O 4:SPI1_SCK 5:MMC0_SDWP 6:XDMA_EVENT_INTR2 7:GPIO0[7]'
 },
 berry:{
  3:'I2C2_SDA PWM5',5:'I2C2_SCL PWM4',7:'PWM1',8:'UART2_TX SPI1_MOSI',10:'UART2_RX SPI1_MISO',11:'UART7_TX',12:'UART2_CTS SPI1_SCK',13:'UART7_RX PWM3',16:'UART2_RTS SPI1_CE0',
  19:'SPI0_MOSI',21:'SPI0_MISO',23:'SPI0_SCK',24:'SPI0_CE0',27:'I2C3_SDA',28:'I2C3_SCL',36:'UART5_RX',37:'UART4_TX',38:'UART5_TX',40:'UART4_RX'
 },
 banana0:{
  3:'I2C0_SDA',5:'I2C0_SCL',7:'PWM1',8:'UART3_TX SPI1_CE0',10:'UART3_RX SPI1_SCK',11:'UART2_RX',12:'UART3_CTS SPI1_MISO',13:'UART2_TX',15:'UART2_CTS',16:'UART3_RTS SPI1_MOSI',
  19:'SPI0_MOSI',21:'SPI0_MISO',22:'UART2_RTS',23:'SPI0_SCK',24:'SPI0_CE0',27:'I2C1_SDA',28:'I2C1_SCL'
 },
 orange3:{
  69:'2:NAND0_RE 3:MMC2_CLK',70:'2:NAND0_RB0 3:MMC2_CMD',71:'2:NAND0_RB1 4:SPI0_CE1',72:'2:NAND0_DQ7 3:MMC2_D3',73:'2:NAND0_DQ6 3:MMC2_D4',
  74:'2:NAND0_DQ5 3:MMC2_D0',75:'2:NAND0_DQ4 3:MMC2_D5',78:'2:NAND0_DQ2 3:MMC2_D6',79:'2:NAND0_DQ1 3:MMC2_D2 4:SPI0_WP',
  226:'2:UART5_TX 3:SPDIF_MCLK 4:PWM2 5:I2C2_SCL',227:'2:UART5_RX 4:PWM1 5:I2C2_SDA',228:'3:SPDIF_OUT 5:I2C3_SCL',229:'2:UART2_TX 3:I2S3_MCLK 4:SPI1_CE0 5:I2C3_SDA',
  230:'2:UART2_RX 3:I2S3_BCLK 4:SPI1_SCK 5:I2C4_SCL',231:'2:UART2_RTS 3:I2S3_SYNC 4:SPI1_MOSI 5:I2C4_SDA',232:'2:UART2_CTS 3:I2S3_DO0 4:SPI1_MISO 5:I2S3_DI1',233:'3:I2S3_DI0 4:SPI1_CE1 5:I2S3_DO1'
 }
}
muxTables.green=muxTables.bone

// ── Lecture des tables ─────────────────────────────────────────────────
const muxHas=t=>Object.hasOwn(muxTables,t)
const muxCache=new Map()
// Fonctions d'une broche : numéro de mode, nom, contrôleur (unit), rôle et groupe du RK3588 (M0 à M4).
function muxFns(type,n){
 const key=type+'/'+n
 if(!muxCache.has(key))muxCache.set(key,(muxTables[type]?.[n]||'').split(' ').filter(Boolean).map(s=>{
  const [,mode,name]=s.match(/^(?:(\d+):)?(.+)$/),bus=name.match(/^((I2C|SPI|UART)\d+)_(SDA|SCL|MOSI|MISO|SCK|CE\d|TX|RX)(?:_(M\d))?$/),pwm=name.match(/^(PWM\d+(?:_\d)?|EHRPWM\d[AB]|ECAPPWM\d)(?:_(M\d))?$/)
  return {mode:mode==null?null:+mode,name,kind:bus?bus[2]:pwm?'PWM':null,unit:bus?.[1]||pwm?.[1]||null,role:bus?.[3]||null,group:bus?.[4]||pwm?.[2]||''}
 }))
 return muxCache.get(key)
}
// Nom d'une broche, tel qu'il est imprimé ou documenté.
function muxPin(type,n){
 if(type==='bone'||type==='green')return n>900?'P9_'+(n-900):'P8_'+n
 if(type==='berry'||type==='banana0')return 'broche '+n
 const at=/^orange/.test(type)&&pins[type].findIndex(p=>p.num===n)
 return 'GPIO '+n+(at>=0&&at!==false?' (broche '+(at+1)+')':'')
}
const muxRoles={I2C:['SDA','SCL'],UART:['TX','RX'],SPI:['SCK','MISO','MOSI']}
const muxTitles={I2C:'I²C',UART:'série',SPI:'SPI'}
const muxPwm=(type,n)=>muxFns(type,n).find(f=>f.kind==='PWM')||null
// Contrôleur commun aux broches demandées. want = {SDA:2, SCL:3} ; une broche absente (null) n'est pas vérifiée.
function muxMatch(type,kind,want){
 const asked=muxRoles[kind].filter(r=>want[r]!=null&&want[r]>=0);if(!asked.length)return null
 const [first,...rest]=asked,options=muxFns(type,want[first]).filter(f=>f.kind===kind&&f.role===first).sort((a,b)=>a.unit<b.unit?-1:1)
 for(const f of options){
  const all=[[want[first],f]]
  for(const r of rest){const g=muxFns(type,want[r]).find(g=>g.unit===f.unit&&g.role===r&&g.group===f.group);if(g)all.push([want[r],g])}
  if(all.length===asked.length)return {unit:f.unit,group:f.group,pins:all}
 }
 return null
}
// Brochages complets d'un type de bus, pour les conseils et pour les noms de Linux.
function muxSets(type,kind){
 const list=[],numbers=Object.keys(muxTables[type]||{}).map(Number),[first,...rest]=muxRoles[kind]
 for(const n of numbers)for(const f of muxFns(type,n).filter(f=>f.kind===kind&&f.role===first)){
  const set={unit:f.unit,group:f.group,[first]:n}
  for(const r of rest){
   // La broche la plus proche ; à distance égale, le même mode, puis la suivante.
   const mode=k=>muxFns(type,k).find(g=>g.unit===f.unit&&g.role===r&&g.group===f.group)?.mode
   const near=numbers.filter(k=>mode(k)!==undefined).sort((a,b)=>Math.abs(a-n)-Math.abs(b-n)||(mode(b)===f.mode)-(mode(a)===f.mode)||b-a)[0]
   if(near!=null)set[r]=near
  }
  if(rest.every(r=>set[r]!=null))list.push(set)
 }
 return list.sort((a,b)=>a.unit<b.unit?-1:a.unit>b.unit?1:0)
}
const muxSay=(type,kind,set)=>muxRoles[kind].map(r=>r+' '+muxPin(type,set[r])).join(', ')
function muxRefuse(type,kind,want){
 const swap=kind==='I2C'?{SDA:want.SCL,SCL:want.SDA}:kind==='UART'?{TX:want.RX,RX:want.TX}:{...want,MOSI:want.MISO,MISO:want.MOSI},pair=kind==='I2C'?'SDA et SCL':kind==='UART'?'TX et RX':'MOSI et MISO'
 const back=muxMatch(type,kind,swap)
 if(back&&!muxRoles[kind].some(r=>want[r]==null||want[r]<0))return pair+' sont inversées : sur '+back.unit+', '+muxSay(type,kind,swap)+'.'
 const seen=new Set(),sets=muxSets(type,kind).filter(s=>{const k=muxSay(type,kind,s);return !seen.has(k)&&seen.add(k)})
 return muxRoles[kind].filter(r=>want[r]!=null&&want[r]>=0).map(r=>muxPin(type,want[r])).join(', ')+' : ces broches ne mènent à aucune liaison '+muxTitles[kind]+' de cette carte. Possibles : '+sets.map(s=>s.unit+' ('+muxSay(type,kind,s)+')').join(' ; ')+'.'
}

// ── État tenu pendant la simulation ────────────────────────────────────
// pins : broche → fonction choisie. units : contrôleur → ses broches et son trafic.
const muxNew=type=>({type,pins:new Map(),units:new Map(),notes:new Set()})
const muxFree=(m,n)=>m.pins.delete(n)
function muxBind(m,n,f){
 const old=m.pins.get(n)
 if(old&&old.unit!==f.unit)m.notes.add(muxPin(m.type,n)+' passe de '+old.name+' à '+f.name+' : '+old.unit+' n’a plus cette broche.')
 m.pins.set(n,f)
}
// Une broche reprise par pinMode() ou par un autre contrôleur est perdue pour le bus, jusqu'à sa prochaine ouverture.
const muxHeld=(m,u)=>u.pins.every(([n,f])=>m.pins.get(n)?.unit===f.unit)
const muxKey=(kind,want)=>muxRoles[kind].map(r=>want[r]??'').join(',')
function muxOpen(vm,kind,want){
 const m=vm.mux
 if(kind==='I2C'&&vm.softWire?.has(want.SDA+','+want.SCL)){
  for(const n of [want.SDA,want.SCL])muxBind(m,n,{mode:null,name:'I²C par logiciel',kind,unit:'I²C par logiciel'})
  return null
 }
 const match=muxMatch(m.type,kind,want)
 if(!match)throw Error(muxRefuse(m.type,kind,want))
 const old=m.units.get(match.unit)
 // Un contrôleur n'écoute qu'un brochage à la fois : l'ancien est libéré.
 if(old&&old.key!==muxKey(kind,want))for(const [n,f] of old.pins)if(m.pins.get(n)?.unit===f.unit)muxFree(m,n)
 const u={count:0,missing:0,...old,kind,unit:match.unit,key:muxKey(kind,want),pins:match.pins}
 for(const [n,f] of match.pins)muxBind(m,n,f)
 m.units.set(match.unit,u);return u
}
// Contrôleur prêt pour ces broches ? Il s'ouvre au premier emploi. Rend false s'il a perdu une broche.
function muxReady(vm,kind,want){
 const key=muxKey(kind,want),u=[...vm.mux.units.values()].find(u=>u.kind===kind&&u.key===key)
 if(!u){muxOpen(vm,kind,want);return true}
 if(muxHeld(vm.mux,u))return true
 vm.mux.notes.add(u.unit+' ne tient plus '+u.pins.filter(([n,f])=>vm.mux.pins.get(n)?.unit!==f.unit).map(([n])=>muxPin(vm.model,n)).join(' ni ')+' : aucun échange ne passe. Ouvre le bus de nouveau.')
 return false
}
const muxWireReady=(vm,pair=vm.wire)=>!pair||muxReady(vm,'I2C',{SDA:pair[0],SCL:pair[1]})
// Un octet SPI : compté sur son contrôleur. Rend false si une broche du bus a changé de fonction.
function muxSpiByte(vm){
 const m=vm.mux,want={SCK:vm.spi[1],MISO:vm.miso,MOSI:vm.spi[0]},key=muxKey('SPI',want)
 if(m.spi?.key!==key||m.units.get(m.spi.unit)!==m.spi||!muxHeld(m,m.spi)){
  if(!muxReady(vm,'SPI',want))return false
  m.spi=[...m.units.values()].find(u=>u.kind==='SPI'&&u.key===key)
 }
 if(m.spi)m.spi.count++
 return true
}
function muxFrame(vm,{found}){
 const [SDA,SCL]=vm.wire||[],u=[...vm.mux.units.values()].find(u=>u.kind==='I2C'&&u.key===muxKey('I2C',{SDA,SCL}))
 if(u){u.count++;if(!found)u.missing++}
}
const muxPwmCalls=new Set(['analogWrite','pulseDuty','pulseNs'])
function muxBefore(vm,call,args){
 const m=vm.mux,n=args[0]
 if(call==='pinMode'){
  const old=m.pins.get(n)
  if(old&&old.kind!=='PWM')m.notes.add('pinMode() reprend '+muxPin(m.type,n)+' : '+old.unit+' n’a plus cette broche.')
  muxFree(m,n);return
 }
 if(call==='Wire.begin'){const [a,b]=n==null?wirePins[m.type]||[]:args;if(a!=null)muxOpen(vm,'I2C',{SDA:a,SCL:b});return}
 if(call==='SPI.begin'){const [sck,miso,mosi]=n==null?[1,2,0].map(i=>(spiPins[m.type]||[])[i]):args;if(sck!=null)muxOpen(vm,'SPI',{SCK:sck,MISO:miso,MOSI:mosi});return}
 if(muxPwmCalls.has(call)&&pwmPins[m.type]&&!pwmPins[m.type].has(n))throw Error(muxPin(m.type,n)+' n’a pas de sortie PWM. Sur cette carte : '+[...pwmPins[m.type]].map(k=>muxPin(m.type,k)).join(', ')+'.')
}
// Après un réglage de PWM : deux broches de la même voie portent le même signal.
// Les voies A et B d'un même EHRPWM ont une seule période : le pilote Linux refuse la seconde si elle diffère.
function muxAfter(vm,call,args){
 if(!muxPwmCalls.has(call))return
 const m=vm.mux,n=args[0],own=muxPwm(m.type,n),io=vm.port
 if(!own||vm.softPwm?.has(n)||!(n in io.pwm))return
 muxBind(m,n,own)
 for(const [k,f] of m.pins)if(k!==n&&f.kind==='PWM'&&k in io.pwm){
  if(f.unit===own.unit){
   io.pwm[k]=io.pwm[n];io.level[k]=io.level[n]
   if(vm.pwmHz&&n in vm.pwmHz)vm.pwmHz[k]=vm.pwmHz[n]
   m.notes.add([k,n].sort((a,b)=>a-b).map(x=>muxPin(m.type,x)).join(' et ')+' partagent la voie '+own.unit+' : elles portent le même signal.')
  }else if(/^EHRPWM/.test(f.unit)&&f.unit.slice(0,-1)===own.unit.slice(0,-1)){
   const a=vm.pwmHz?.[k],b=vm.pwmHz?.[n]
   if(a&&b&&Math.abs(a-b)>.5)throw Error(f.unit+' et '+own.unit+' partagent la même période : '+muxPin(m.type,k)+' est déjà à '+a+' Hz. Donne-lui la même fréquence, ou arrête d’abord l’autre sortie.')
  }
 }
}
function muxSerial(vm,tx,rx){if(tx!=null||rx!=null)muxOpen(vm,'UART',{TX:tx,RX:rx})}
// Ce que fait une broche en ce moment. Une broche jamais employée reste en entrée.
function muxState(vm,n){
 const f=vm.mux.pins.get(n),io=vm.port,used=!!f||io.modes[n]!=null||n in io.pwm
 return {n,used,name:f?f.name:n in io.pwm?'GPIO, PWM par logiciel':used?'GPIO':'Aucune',mode:f?.mode??null,unit:f?.unit||null,duty:n in io.pwm?io.pwm[n]:null,out:!f&&io.modes[n]===1||!!f&&/_TX|_SCK|_MOSI|_CE|PWM/.test(f.name),level:(io.read(n)??0)>1.65?1:0}
}
