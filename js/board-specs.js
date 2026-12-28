// Caractéristiques vérifiées des cartes (points 41 à 49).
// Broches I²C de Wire.begin() sans argument : relevés Wokwi du 21 décembre 2026 (ESP32, S2, S3, C3, C6, H2),
// définitions du cœur Arduino pour ESP32 (C5, C61, P4, S31, XIAO) et pour Pico, documentation des fabricants
// pour les cartes Linux (broches 3 et 5 du connecteur). LattePanda : microcontrôleur ATmega32U4.
const wirePins={
 esp:[21,22],esp38:[21,22],s2:[8,9],s2m:[8,9],s3:[8,9],s3cam:[8,9],c3:[8,9],c5:[0,1],c6:[23,22],c61:[23,22],h2:[12,22],p4:[7,8],s31:[2,3],
 x3:[5,6],xC3:[6,7],xC6:[22,23],pico:[4,5],picow:[4,5],pico2:[4,5],pico2w:[4,5],
 uno:[18,19],nano:[18,19],mega:[20,21],tiny:[0,2],latte:[2,3],delta:[2,3],
 pi4:[2,3],pi5:[2,3],orange3:[229,228],orange5:[47,46],berry:[3,5],banana0:[3,5],
 bone:[920,919],green:[920,919]
}
// SPI.begin() sans argument : MOSI, SCK, MISO. Mêmes définitions du cœur Arduino ; valeurs de l'ESP32-S3 lues sur une vraie carte.
const spiPins={
 esp:[23,18,19],esp38:[23,18,19],s2:[35,36,37],s2m:[35,36,37],s3:[11,12,13],s3cam:[11,12,13],c3:[6,4,5],c6:[19,21,20],h2:[25,10,11],c5:[8,10,9],c61:[26,28,27],
 p4:[32,36,33],s31:[38,40,39],x3:[9,7,8],xC3:[10,8,9],xC6:[18,19,20],pico:[19,18,16],picow:[19,18,16],pico2:[19,18,16],pico2w:[19,18,16],
 uno:[11,13,12],nano:[11,13,12],mega:[51,52,50],pi4:[10,11,9],pi5:[10,11,9],
 // Cartes Linux : broches 19, 23 et 21 du connecteur, ou SPI0 de P9 (tables de pinmux.js).
 orange3:[231,230,232],orange5:[49,50,48],berry:[19,23,21],banana0:[19,23,21],bone:[918,922,921],green:[918,922,921]
}
// ADC de 13 bits sur l'ESP32-S2 (relevé Wokwi : 8191 au maximum), 12 bits sur les autres ESP32.
const adcBits={s2:13,s2m:13}
// Cartes Linux sans convertisseur analogique : analogRead() y est impossible, comme sur la vraie carte.
const noAnalog=new Set(['pi4','pi5','orange3','orange5','berry','banana0'])

// BeagleBone Black et Green : connecteur P9 (point 46), d'après le manuel de la carte (docs.beagleboard.org).
// Numéros dans le code : P8_n vaut n, P9_n vaut 900 + n. AIN0 à AIN6 sont les entrées analogiques, 1,8 V au plus.
const beagleP9='GND GND 3V3 3V3 5V 5V 5V 5V PWR_BUT SYS_RESETn UART4_RXD GPIO1_28 UART4_TXD EHRPWM1A GPIO1_16 EHRPWM1B I2C1_SCL I2C1_SDA I2C2_SCL I2C2_SDA EHRPWM0B EHRPWM0A GPIO1_17 UART1_TXD GPIO3_21 UART1_RXD GPIO3_19 SPI1_CS0 EHRPWM0B SPI1_D1 EHRPWM0A VADC AIN4 AGND AIN6 AIN5 AIN2 AIN3 AIN0 AIN1 CLKOUT2 ECAPPWM0 GND GND GND GND'.split(' ')
for(const t of ['bone','green'])if(pins[t]&&!pins[t].some(p=>p.id==='p9_1'))pins[t].push(...beagleP9.map((fn,i)=>{
 const n=i+1,power=['GND','3V3','5V','AGND','VADC'].includes(fn),fixed=power||['PWR_BUT','SYS_RESETn'].includes(fn)
 return {id:'p9_'+n,x:49.5+Math.floor(i/2)*17,y:n%2?271.5:254.5,label:power?fn:'P9_'+n,num:fixed?null:900+n,name:'P9.'+n+' · '+fn+(fixed?'':' · '+(900+n))}
}))
const beagleNames=Object.fromEntries([...Array.from({length:44},(_,i)=>['P8_'+(i+3),i+3]),...beagleP9.map((fn,i)=>['P9_'+(i+1),901+i]),...beagleP9.map((fn,i)=>/^AIN\d$/.test(fn)?[fn,901+i]:null).filter(Boolean)])
// Broches PWM du AM335x sur P8 et P9, entrées analogiques et tension maximale par carte.
const beaglePwm=new Set([13,19,34,36,45,46,914,916,921,922,928,929,931,942])
const pwmPins={bone:beaglePwm,green:beaglePwm}
const analogPins={bone:new Set(beagleP9.map((fn,i)=>/^AIN\d$/.test(fn)?901+i:0).filter(Boolean))}
analogPins.green=analogPins.bone
const analogMax={bone:1.8,green:1.8}
const boardConstants={bone:beagleNames,green:beagleNames}

// Noms A0, A1… et LED intégrée : définitions du cœur Arduino pour ESP32 et pour Pico (21 décembre 2026).
const suite=(a,n)=>Array.from({length:n},(_,i)=>a+i)
const analogNames={
 esp:[36,,,39,32,33,34,35,,,4,0,2,15,13,12,14,27,25,26],s2:suite(1,20),c3:suite(0,6),c6:suite(0,7),h2:suite(1,5),c5:suite(1,6),c61:suite(0,4),
 p4:[...suite(16,8),...suite(49,6)],s31:suite(42,16),pico:suite(26,4),x3:[1,2,3,4,5,6,,,7,8,9],xC3:[2,3,4],xC6:[0,1,2]
}
analogNames.esp38=analogNames.esp
for(const t of ['s2m','s3','s3cam'])analogNames[t]=analogNames.s2
for(const t of ['picow','pico2','pico2w'])analogNames[t]=analogNames.pico
// LED RVB intégrée, broche par carte (définitions du cœur Arduino pour ESP32, 21 décembre 2026).
const rgbPins={s2:18,s2m:18,s3:48,s3cam:48,c3:8,c6:8,h2:8,c5:27,c61:8,s31:60}
// LED_BUILTIN d'une LED RVB : nombre de broches de la puce + broche de la LED, comme dans le cœur Arduino.
// Broche du bouton BOOT, selon le cœur Arduino pour ESP32.
const bootPins={esp:0,esp38:0,s2:0,s2m:0,s3:0,s3cam:0,x3:0,c3:9,xC3:9,c6:9,xC6:9,c61:9,h2:9,c5:28,p4:35}
const gpioCount={s2:47,s2m:47,s3:49,s3cam:49,c3:22,c6:31,h2:28,c5:29,c61:30,s31:62}
const builtinLed={esp:2,pico:25,pico2:25,picow:64,pico2w:64,x3:21,xC6:15,...Object.fromEntries(Object.entries(rgbPins).map(([t,n])=>[t,gpioCount[t]+n]))}
// LED simple soudée sur la carte, allumée quand sa broche est à l'état haut.
const boardLed={s3cam:2}

// ESP32-S3 : seules les broches 1 à 20 ont une entrée analogique.
for(const t of ['s3','s3cam'])analogPins[t]=new Set(suite(1,20))
// Module N8R8 : les broches 35 à 37 servent à la PSRAM. Les autres rôles dépendent de ce qui est branché sur la carte.
const reservedPins={s3cam:{35:'PSRAM',36:'PSRAM',37:'PSRAM'}}

// Entrée analogique réelle de l'ESP32-S3. Valeurs brutes pour 850 mV, lues le 21 décembre 2026 dans la calibration
// d'usine d'une vraie puce (révision 0.2), atténuations 0, 2,5, 6 et 12 dB, unités ADC1 puis ADC2.
// Correction de courbe : coefficients publiés par Espressif (ESP-IDF 5.5, esp_adc, licence Apache 2.0).
const s3Adc={
 raw:[[3621,2714,1903,1007],[3538,2665,1860,992]],
 fix:[
  [[-2.7856531419538344,-.0050871540569528,9.798249589e-6],[-2.9831022915028695,-.0049393185868806,1.01379430548e-5],[-2.3285545746296417,-.0147640181047414,2.08385525314e-5],[-.644403418269478,-.0644334888647536,1.297891447611e-4,-7.0769718e-8,1.3515e-11]],
  [[-2.5668651654328927,.0001353548869615,3.6615265189e-6],[-2.3690184690298404,-.0066319894226185,1.18964995959e-5],[-.9452499397020617,-.0200996773954387,2.59011467956e-5],[1.2247719764336924,-.0755717904943462,1.478791187119e-4,-7.9672528e-8,1.5038e-11]]
 ]
}
function s3Millivolts(raw,unit=0,att=3){
 // Mêmes arrondis entiers que la puce : vérifié point par point sur une vraie carte (tests/carte-s3.json).
 const v=Math.floor(raw*Math.floor(65536*850/s3Adc.raw[unit][att])/65536)
 return v?v-s3Adc.fix[unit][att].reduce((s,k,i)=>s+Math.trunc(k*v**i),0):0
}
// L'inverse, par dichotomie sur la courbe sans arrondi : elle est toujours croissante.
function s3Raw(mv,unit=0,att=3){
 const smooth=raw=>{const v=raw*850/s3Adc.raw[unit][att];return v-s3Adc.fix[unit][att].reduce((s,k,i)=>s+k*v**i,0)}
 let lo=0,hi=4095
 if(mv<=0)return 0
 if(mv>=smooth(hi))return hi
 while(lo<hi){const mid=(lo+hi)>>1;if(smooth(mid)<mv)lo=mid+1;else hi=mid}
 return lo
}
const realAdc=(model,settings)=>!!settings?.adcReal&&['s3','s3cam','x3'].includes(model)
