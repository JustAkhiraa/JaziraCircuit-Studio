// Bibliothèque MFRC522 : lecteur de badges RC522 sur le bus SPI. Le croquis garde ses appels d'origine.
// Le badge vient du bouton « Passer un badge ». Son numéro : quatre à dix octets écrits en hexadécimal, sinon le code de ses lettres.
const rfidConstants={PICC_TYPE_UNKNOWN:0,PICC_TYPE_ISO_14443_4:1,PICC_TYPE_ISO_18092:2,PICC_TYPE_MIFARE_MINI:3,PICC_TYPE_MIFARE_1K:4,PICC_TYPE_MIFARE_4K:5,PICC_TYPE_MIFARE_UL:6,PICC_TYPE_MIFARE_PLUS:7,PICC_TYPE_NOT_COMPLETE:255,STATUS_OK:0,RxGain_min:0,RxGain_avg:64,RxGain_max:112,VersionReg:110}
const adaptRfid=text=>text.includes('MFRC522')?text.replace(/\bMFRC522::(?:PICC_Type|StatusCode|PCD_Register|PCD_RxGain)\b/g,'int'):text
function badgeBytes(uid){
 const text=String(uid||'A001'),hex=text.replace(/[\s:-]/g,'')
 if(/^(?:[\da-f]{2}){4,10}$/i.test(hex)&&[8,14,20].includes(hex.length))return hex.match(/../g).map(h=>parseInt(h,16))
 // Un numéro de badge a 4, 7 ou 10 octets : on complète par des zéros.
 const b=Array.from(text,c=>c.charCodeAt(0)&255).slice(0,10),size=b.length<=4?4:b.length<=7?7:10
 return [...b,...Array(size-b.length).fill(0)]
}
const rfidNew=args=>({ss:args[0],rst:args[1],on:false,state:'idle',uid:{size:0,uidByte:Array(10).fill(0),sak:0}})
// Le lecteur du montage que ces broches commandent vraiment, si le bus est ouvert et le câblage complet.
function rfidPart(vm,s){
 if(!vm.spi)return null
 const net=vm.port,at=(p,k)=>signalPin(p,k,net)
 return parts.find(p=>p.type==='rfid'&&moduleReady(p,net)&&(s.ss==null||at(p,'SDA')===s.ss)&&(s.rst==null||s.rst===255||at(p,'RST')===s.rst)&&at(p,'MOSI')===vm.spi[0]&&at(p,'SCK')===vm.spi[1]&&at(p,'MISO')===vm.miso)||null
}
const rfidNames={0:'Unknown type',1:'PICC compliant with ISO/IEC 14443-4',3:'MIFARE Mini, 320 bytes',4:'MIFARE 1KB',5:'MIFARE 4KB',6:'MIFARE Ultralight or Ultralight C'}
function* rfidMethod(vm,s,op,args,o){
 const [a,b]=args,print=text=>vm.call('Serial.println',[text])
 if(!parts.some(p=>p.type==='rfid'))throw Error('Ajoute le lecteur de badges RC522 au montage.')
 const part=rfidPart(vm,s),card=part&&s.on&&part.badge?part:null
 if(!part?.badge)s.state='idle'
 switch(op){
  case 'PCD_Init':if(typeof a==='number')s.ss=a;if(typeof b==='number')s.rst=b;yield* netSleep(vm,50);s.on=!!rfidPart(vm,s);return 0
  case 'PCD_DumpVersionToSerial':print(part?'Firmware Version: 0x92 = v2.0':'Firmware Version: 0xFF = (unknown)');if(!part)print('WARNING: Communication failure, is the MFRC522 properly connected?');return 0
  case 'PCD_PerformSelfTest':return +!!part
  case 'PCD_ReadRegister':return part?(a===110?146:0):255
  case 'PCD_WriteRegister':case 'PCD_SetAntennaGain':case 'PCD_AntennaOn':case 'PCD_AntennaOff':case 'PCD_StopCrypto1':case 'PCD_Reset':return 0
  case 'PCD_GetAntennaGain':return 64
  case 'PICC_IsNewCardPresent':
   // Sans badge, la bibliothèque attend une réponse pendant 25 ms. Un badge mis en veille se tait jusqu'à son retrait.
   if(!card||s.state==='halt'){yield* netSleep(vm,25);return 0}
   if(s.state==='active'){s.state='idle';yield* netSleep(vm,25);return 0}
   return 1
  case 'PICC_ReadCardSerial':{
   if(!card||s.state==='halt')return 0
   const bytes=badgeBytes(card.uid);s.uid.size=bytes.length;s.uid.sak=8;bytes.forEach((v,i)=>s.uid.uidByte[i]=v);s.state='active';yield* netSleep(vm,3);return 1
  }
  case 'PICC_HaltA':if(s.state==='active')s.state='halt';return 0
  case 'PICC_GetType':return (a&127)===8?4:0
  case 'PICC_GetTypeName':return rfidNames[a]||rfidNames[0]
  case 'PICC_DumpToSerial':case 'PICC_DumpDetailsToSerial':
   print('Card UID:'+s.uid.uidByte.slice(0,s.uid.size).map(v=>' '+v.toString(16).toUpperCase().padStart(2,'0')).join(''));print('Card SAK: 08');print('PICC type: MIFARE 1KB');if(op==='PICC_DumpToSerial')s.state='halt';return 0
 }
 if(/^(?:MIFARE|PCD_Authenticate)/.test(op))throw Error(op+'() lit ou écrit la mémoire du badge. Le studio ne simule que son numéro.')
 unknownNet(o.cls,op)
}
