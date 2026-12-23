// Mémoire d'un badge MIFARE Classic 1K : 16 secteurs de 4 blocs, deux clés par secteur, droits d'accès et blocs de valeur.
// Le montage garde seulement les blocs qui diffèrent d'un badge neuf : p.cards = {'A001': {4: 'hexadécimal'}}.
const badgeKeyF='FFFFFFFFFFFF',badgeTrailer=badgeKeyF+'FF078069'+badgeKeyF,badgeMaker='6263646566676869'
const hexBytes=h=>(h.match(/../g)||[]).map(x=>parseInt(x,16)),bytesHex=b=>Array.from(b,v=>(v&255).toString(16).toUpperCase().padStart(2,'0')).join('')
const badgeName=p=>String(p.uid||'A001')
// Bloc d'un badge neuf : le numéro dans le bloc 0, les clés FF dans le quatrième bloc de chaque secteur.
function badgeFresh(uid,n){
 if(n===0){const u=badgeBytes(uid).slice(0,7),b=u.length===4?[...u,u.reduce((a,v)=>a^v),8,4,0]:[...u,8,0x44];return bytesHex([...b,...hexBytes(badgeMaker)].slice(0,16))}
 return n%4===3?badgeTrailer:'0'.repeat(32)
}
const badgeBlock=(p,n)=>hexBytes(n&&p.cards?.[badgeName(p)]?.[n]||badgeFresh(p.uid,n))
function badgeStore(p,n,bytes){
 const name=badgeName(p),text=bytesHex(bytes),all=p.cards??={},own=all[name]??={}
 if(text===badgeFresh(p.uid,n))delete own[n];else own[n]=text
 if(!Object.keys(own).length)delete all[name]
 if(!Object.keys(all).length)delete p.cards
}
// Ce qu'un fichier de projet a le droit de contenir : huit badges, blocs 1 à 63, 32 chiffres hexadécimaux.
function cleanCards(cards){
 const out={}
 if(cards&&typeof cards==='object'&&!Array.isArray(cards))for(const [name,own] of Object.entries(cards).slice(0,8)){
  if(!own||typeof own!=='object'||['__proto__','constructor','prototype'].includes(name))continue
  const kept=Object.entries(own).filter(([n,h])=>/^\d{1,2}$/.test(n)&&+n>0&&+n<64&&typeof h==='string'&&/^[\da-f]{32}$/i.test(h)).map(([n,h])=>[+n,h.toUpperCase()])
  if(kept.length)out[name.slice(0,32)]=Object.fromEntries(kept)
 }
 return Object.keys(out).length?out:undefined
}
// Droits du secteur, lus dans les octets 6 à 8 de son quatrième bloc. Chaque bit y est écrit deux fois, dont une à l'envers.
function badgeAccess(trailer){
 const [x,y,z]=trailer.slice(6,9),c1=y>>4,c2=z&15,c3=z>>4
 if(c1!==(~x&15)||c2!==(~(x>>4)&15)||c3!==(~y&15))return null
 return [0,1,2,3].map(i=>(c1>>i&1)<<2|(c2>>i&1)<<1|c3>>i&1)
}
// Qui peut lire, écrire, augmenter, diminuer un bloc de données, pour chaque valeur C1 C2 C3.
const badgeData=[['AB','AB','AB','AB'],['AB','','','AB'],['AB','','',''],['B','B','',''],['AB','B','',''],['B','','',''],['AB','B','B','AB'],['','','','']]
// Et pour le bloc des clés : écrire la clé A, lire puis écrire les droits, lire puis écrire la clé B.
const badgeKeys=[['A','A','','A','A'],['A','A','A','A','A'],['','A','','A',''],['B','AB','B','','B'],['B','AB','','','B'],['','AB','B','',''],['','AB','','',''],['','AB','','','']]
const badgeRights=(bits,trailer)=>trailer?badgeKeys[bits]:badgeData[bits]
function crcA(bytes){let c=0x6363;for(let b of bytes){b=(b^c)&255;b=(b^b<<4)&255;c=(c>>8^b<<8^b<<3^b>>4)&0xFFFF}return [c&255,c>>8]}
const rfidStatus={ok:0,timeout:3,room:4,invalid:6,nack:255}
const rfidStatusNames={0:'Success.',1:'Error in communication.',2:'Collision detected.',3:'Timeout in communication.',4:'A buffer is not big enough.',5:'Internal error in the code. Should not happen.',6:'Invalid argument.',7:'The CRC_A does not match.',255:'A MIFARE PICC responded with NAK.'}
const isValueBlock=b=>[0,1,2,3].every(i=>b[i]===b[i+8]&&b[i]===(~b[i+4]&255))&&b[12]===b[14]&&b[13]===b[15]&&b[12]===(~b[13]&255)
const valueBlock=(v,at)=>{const n=[0,8,16,24].map(k=>v>>k&255);return [...n,...n.map(x=>~x&255),...n,at&255,~at&255,at&255,~at&255]}
const blockValue=b=>b[0]|b[1]<<8|b[2]<<16|b[3]<<24

// Le badge refuse une demande : il répond non, puis se tait jusqu'à ce qu'on le choisisse de nouveau.
function badgeRefuse(s){s.state='idle';s.auth=null;s.transfer=null;return rfidStatus.nack}
function badgeAuth(vm,s,card,cmd,block,key,uid){
 s.crypto=true;s.auth=null
 const mine=badgeBytes(card.uid),sector=block>>2,trailer=block<64?badgeBlock(card,sector*4+3):null
 const asked=(uid?.uidByte||s.uid.uidByte).slice(0,uid?.size??s.uid.size),want=trailer&&(cmd===0x61?trailer.slice(10):trailer.slice(0,6))
 const good=s.state==='active'&&trailer&&badgeAccess(trailer)&&asked.slice(-4).every((v,i)=>(v&255)===mine.slice(-4)[i])&&want.every((v,i)=>v===((key?.keyByte?.[i]??0)&255))
 // Mauvaise clé : le badge ne répond plus, la bibliothèque voit un délai dépassé.
 if(!good){s.state='idle';s.crypto=false;return rfidStatus.timeout}
 s.auth={sector,key:cmd===0x61?'B':'A'}
 // La fiche de NXP refuse une clé B que tout le monde peut lire. Beaucoup de badges compatibles l'acceptent : le studio accepte et prévient.
 if(cmd===0x61&&badgeKeys[badgeAccess(trailer)[3]][3])partTip(vm,card.id,'Dans ce secteur, la clé B peut être lue par tout le monde. Certains badges la refusent alors : utilise la clé A, ou change les droits d’accès.')
 return rfidStatus.ok
}
// Droit demandé sur un bloc, avec la clé qui a ouvert le secteur.
function badgeMay(s,card,block,what){
 if(!s.auth||s.auth.sector!==block>>2)return false
 const bits=badgeAccess(badgeBlock(card,(block>>2)*4+3));if(!bits)return false
 return badgeRights(bits[block&3],block%4===3)[what].includes(s.auth.key)
}
function badgeRead(s,card,block){
 if(block>63)return null
 const b=badgeBlock(card,block)
 if(block%4!==3)return badgeMay(s,card,block,0)?b:null
 if(!badgeMay(s,card,block,1))return null
 // La clé A ne se lit jamais. La clé B seulement si les droits le permettent.
 for(let i=0;i<6;i++){b[i]=0;if(!badgeMay(s,card,block,3))b[10+i]=0}
 return b
}
function badgeWrite(vm,s,card,block,bytes){
 if(!block||block>63)return false
 let b=bytes.slice(0,16).map(v=>v&255)
 if(block%4===3){
  const old=badgeBlock(card,block),can=[badgeMay(s,card,block,0),badgeMay(s,card,block,2),badgeMay(s,card,block,4)];if(!can.some(Boolean))return false
  b=b.map((v,i)=>can[i<6?0:i<10?1:2]?v:old[i])
  if(!badgeAccess(b))partTip(vm,card.id,'Les droits d’accès écrits dans le bloc '+block+' sont faux. Un vrai badge perd ce secteur pour toujours. Ici, tu peux le remettre à neuf dans « Mémoire du badge ».')
 }else if(!badgeMay(s,card,block,1))return false
 badgeStore(card,block,b);vm.dirty=true;card.cardSeen=(card.cardSeen||0)+1;return true
}
const unref=v=>v?.arr?cppMove(v,0):v?.get&&!v.net&&!v.keyByte&&!v.uidByte?v.get():v
// Lecture d'un secteur, mise en forme comme le fait la bibliothèque.
function badgeSectorDump(vm,s,card,key,sector,print){
 const pad=n=>(n<10?'   ':n<100?'  ':' ')+n
 let bits=null
 for(let k=3;k>=0;k--){
  const block=sector*4+k,head=(k===3?(sector<10?'   ':'  ')+sector+'   ':'       ')+pad(block)+'  '
  if(k===3){const r=badgeAuth(vm,s,card,0x60,sector*4,key,s.uid);if(r){print(head+'PCD_Authenticate() failed: '+rfidStatusNames[r]);return}}
  const b=badgeRead(s,card,block);if(!b){badgeRefuse(s);print(head+'MIFARE_Read() failed: '+rfidStatusNames[255]);continue}
  if(k===3)bits=badgeAccess(b)
  const g=bits[k];print(head+b.map((v,i)=>' '+bytesHex([v])+(i%4===3?' ':'')).join('')+' [ '+[g>>2&1,g>>1&1,g&1].join(' ')+' ] '+(k<3&&(g===1||g===6)?' Value=0x'+(blockValue(b)>>>0).toString(16).toUpperCase()+' Adr=0x'+b[12].toString(16).toUpperCase():''))
 }
}
function* badgeMethod(vm,s,op,args,card,print){
 const a=args.map(unref),S=rfidStatus,wait=ms=>netSleep(vm,ms)
 yield* wait(/Write|SetValue|Transfer/.test(op)?6:2)
 const gone=!card||s.state!=='active'
 switch(op){
  case 'PCD_Authenticate':if(!card){yield* wait(35);return S.timeout}{const r=badgeAuth(vm,s,card,a[0],a[1],a[2],a[3]);if(r)yield* wait(35);return r}
  case 'MIFARE_Read':{
   const size=args[2],room=size?.get?size.get():size;if(!Array.isArray(a[1])||room<18)return S.room
   if(gone){yield* wait(35);return S.timeout}
   const b=badgeRead(s,card,a[0]);if(!b)return badgeRefuse(s)
   ;[...b,...crcA(b)].forEach((v,i)=>a[1][i]=v);size?.set?.(18);return S.ok
  }
  case 'MIFARE_Write':case 'MIFARE_SetValue':{
   const value=op==='MIFARE_SetValue',b=value?valueBlock(a[1]|0,a[0]):a[1];if(!Array.isArray(b)||!value&&a[2]<16)return S.invalid
   if(gone){yield* wait(35);return S.timeout}
   return badgeWrite(vm,s,card,a[0],Array.from({length:16},(_,i)=>b[i]??0))?S.ok:badgeRefuse(s)
  }
  case 'MIFARE_GetValue':{
   if(gone){yield* wait(35);return S.timeout}
   const b=badgeRead(s,card,a[0]);if(!b)return badgeRefuse(s)
   args[1]?.set?.(blockValue(b));return S.ok
  }
  case 'MIFARE_Increment':case 'MIFARE_Decrement':case 'MIFARE_Restore':{
   if(gone){yield* wait(35);return S.timeout}
   const b=a[0]<64&&a[0]%4!==3&&badgeMay(s,card,a[0],op==='MIFARE_Increment'?2:3)?badgeBlock(card,a[0]):null;if(!b||!isValueBlock(b))return badgeRefuse(s)
   const d=op==='MIFARE_Restore'?0:a[1]|0;s.transfer={v:blockValue(b)+(op==='MIFARE_Increment'?d:-d)|0,at:b[12]};return S.ok
  }
  case 'MIFARE_Transfer':{
   if(gone){yield* wait(35);return S.timeout}
   if(!s.transfer||a[0]%4===3||!badgeMay(s,card,a[0],3))return badgeRefuse(s)
   badgeStore(card,a[0],valueBlock(s.transfer.v,s.transfer.at));vm.dirty=true;s.transfer=null;return S.ok
  }
  case 'PICC_DumpMifareClassicSectorToSerial':if(gone)return 0;badgeSectorDump(vm,s,card,a[1],a[2],print);return 0
  case 'PICC_DumpMifareClassicToSerial':
   if(gone)return 0
   print('Sector Block   0  1  2  3   4  5  6  7   8  9 10 11  12 13 14 15  AccessBits')
   for(let n=15;n>=0;n--){yield* wait(16);if(!card.badge){print('PCD_Authenticate() failed: '+rfidStatusNames[3]);break}badgeSectorDump(vm,s,card,a[2],n,print);if(s.state==='idle')s.state='active'}
   s.state='halt';s.crypto=false;s.auth=null;return 0
 }
}
// Les trois octets de droits à écrire dans un bloc de clés.
function accessBits(to,g){
 const row=k=>g.reduce((n,v,i)=>n|(v>>k&1)<<i,0),c1=row(2),c2=row(1),c3=row(0)
 to[0]=(~c2&15)<<4|~c1&15;to[1]=c1<<4|~c3&15;to[2]=c3<<4|c2
}
