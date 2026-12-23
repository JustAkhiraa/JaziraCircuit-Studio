// Bibliothèque MFRC522 : lecteur de badges RC522 sur le bus SPI. Le croquis garde ses appels d'origine.
// Le badge vient du bouton « Passer un badge ». Sa mémoire est dans badge-memory.js. Son numéro : quatre à dix octets écrits en hexadécimal, sinon le code de ses lettres.
const rfidConstants={PICC_TYPE_UNKNOWN:0,PICC_TYPE_ISO_14443_4:1,PICC_TYPE_ISO_18092:2,PICC_TYPE_MIFARE_MINI:3,PICC_TYPE_MIFARE_1K:4,PICC_TYPE_MIFARE_4K:5,PICC_TYPE_MIFARE_UL:6,PICC_TYPE_MIFARE_PLUS:7,PICC_TYPE_NOT_COMPLETE:255,PICC_TYPE_MIFARE_DESFIRE:8,PICC_TYPE_TNP3XXX:9,STATUS_OK:0,STATUS_ERROR:1,STATUS_COLLISION:2,STATUS_TIMEOUT:3,STATUS_NO_ROOM:4,STATUS_INTERNAL_ERROR:5,STATUS_INVALID:6,STATUS_CRC_WRONG:7,STATUS_MIFARE_NACK:255,MF_KEY_SIZE:6,PICC_CMD_MF_AUTH_KEY_A:0x60,PICC_CMD_MF_AUTH_KEY_B:0x61,PICC_CMD_MF_READ:0x30,PICC_CMD_MF_WRITE:0xA0,RxGain_min:0,RxGain_avg:64,RxGain_max:112,VersionReg:110}
const adaptRfid=text=>text.includes('MFRC522')?text.replace(/\bMFRC522::(?:PICC_Type|StatusCode|PCD_Register|PCD_RxGain)\b/g,'int').replace(/\bMFRC522::MIFARE_Key\b/g,'MIFARE_Key').replace(/\bMFRC522::Uid\b/g,'MFRC522_Uid'):text
// Clé d'un secteur : le croquis peut la remplir, même s'il ne lit que le numéro du badge.
const rfidKey=()=>({name:'MIFARE_Key',fields:[{name:'keyByte',type:{k:'arr',of:{k:'int',bits:8,un:1},size:6}}],methods:new Map(),ctors:[]})
const rfidUid=()=>{const byte={k:'int',bits:8,un:1};return {name:'MFRC522_Uid',fields:[{name:'size',type:byte},{name:'uidByte',type:{k:'arr',of:byte,size:10}},{name:'sak',type:byte}],methods:new Map(),ctors:[]}}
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
  case 'PCD_StopCrypto1':s.crypto=false;s.auth=null;return 0
  case 'PCD_WriteRegister':case 'PCD_SetAntennaGain':case 'PCD_AntennaOn':case 'PCD_AntennaOff':case 'PCD_Reset':return 0
  case 'PCD_GetAntennaGain':return 64
  case 'PICC_IsNewCardPresent':
   // Sans badge, la bibliothèque attend une réponse pendant 25 ms. Un badge mis en veille se tait jusqu'à son retrait.
   if(!card||s.state==='halt'){yield* netSleep(vm,25);return 0}
   // La liaison chiffrée est restée ouverte : plus aucun badge n'est entendu.
   if(s.crypto){partTip(vm,part.id,'Le lecteur n’entend plus les badges : appelle PCD_StopCrypto1() après avoir lu ou écrit sa mémoire.');yield* netSleep(vm,25);return 0}
   if(s.state==='active'){s.state='idle';yield* netSleep(vm,25);return 0}
   return 1
  case 'PICC_ReadCardSerial':{
   if(!card||s.state==='halt')return 0
   const bytes=badgeBytes(card.uid);s.uid.size=bytes.length;s.uid.sak=8;bytes.forEach((v,i)=>s.uid.uidByte[i]=v);s.state='active';yield* netSleep(vm,3);return 1
  }
  case 'PICC_WakeupA':case 'PICC_RequestA':{
   yield* netSleep(vm,card?2:25);if(!card||op==='PICC_RequestA'&&s.state==='halt'||s.crypto)return 3
   const to=a?.get&&!Array.isArray(a)?a.get():a;if(Array.isArray(to)){to[0]=badgeBytes(card.uid).length>4?0x44:4;to[1]=0}
   s.state='idle';return 0
  }
  case 'PICC_Select':{
   if(!card||s.state==='halt')return 3
   const bytes=badgeBytes(card.uid),to=unref(a)||s.uid;to.size=bytes.length;to.sak=8;bytes.forEach((v,i)=>to.uidByte[i]=v);s.state='active';yield* netSleep(vm,3);return 0
  }
  case 'PICC_HaltA':if(s.state==='active')s.state='halt';s.auth=null;return 0
  case 'GetStatusCodeName':return rfidStatusNames[a]||'Unknown error'
  case 'MIFARE_SetAccessBits':accessBits(unref(a),args.slice(1,5));return 0
  case 'MIFARE_OpenUidBackdoor':case 'MIFARE_SetUid':case 'MIFARE_UnbrickUidSector':
   // Un badge ordinaire garde son numéro : il ne répond pas à cette commande.
   if(args.at(-1)){print('Card did not respond to 0x40 after HALT command. Are you sure it is a UID changeable one?');print('Error name: '+rfidStatusNames[3])}
   s.state='idle';return 0
  case 'PICC_GetType':return (a&127)===8?4:0
  case 'PICC_GetTypeName':return rfidNames[a]||rfidNames[0]
  case 'PICC_DumpToSerial':case 'PICC_DumpDetailsToSerial':
   print('Card UID:'+s.uid.uidByte.slice(0,s.uid.size).map(v=>' '+v.toString(16).toUpperCase().padStart(2,'0')).join(''));print('Card SAK: 08');print('PICC type: MIFARE 1KB')
   if(op==='PICC_DumpToSerial'){yield* badgeMethod(vm,s,'PICC_DumpMifareClassicToSerial',[s.uid,4,{keyByte:Array(6).fill(255)}],card,print);print('');s.state='halt'}
   return 0
 }
 if(/^(?:PCD_Authenticate|MIFARE_(?:Read|Write|SetValue|GetValue|Increment|Decrement|Restore|Transfer)|PICC_DumpMifareClassic(?:Sector)?ToSerial)$/.test(op))return yield* badgeMethod(vm,s,op,args,card,print)
 if(/Ultralight|NTAG/.test(op))throw Error(op+'() sert aux badges Ultralight et NTAG. Celui du studio est un MIFARE Classic 1K.')
 unknownNet(o.cls,op)
}
