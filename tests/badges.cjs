// Exécuter avec node tests/badges.cjs. Mémoire d'un badge MIFARE Classic : clés, droits, valeurs, erreurs, projet et exemple.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries','esp32-projects','memory-examples')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0})
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,performance,TextEncoder})

function checks(){
 const load=d=>{({parts,wires,files}=validateProject(JSON.parse(JSON.stringify(d))));lab={};activeFile='sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()}
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+50),false)}
 const said=()=>vm.log.map(e=>e.text).join(''),lines=()=>said().trim().split(/\r?\n/)
 const purse=espProjects.find(e=>e.id==='projet-porte-monnaie').make()
 const head='#include <SPI.h>\n#include <MFRC522.h>\nMFRC522 r(5,17);MFRC522::MIFARE_Key k;MFRC522::StatusCode s;byte b[18];byte n=18;\nvoid dire(){Serial.println(MFRC522::GetStatusCodeName(s));}\nbool ouvre(byte bloc,byte v=0xFF,byte cmd=MFRC522::PICC_CMD_MF_AUTH_KEY_A){for(byte i=0;i<6;i++)k.keyByte[i]=v;s=r.PCD_Authenticate(cmd,bloc,&k,&(r.uid));dire();return s==MFRC522::STATUS_OK;}\n'
 // Un croquis d'essai, joué une fois sur un badge posé. Rend les lignes du moniteur.
 const play=(body,cards,uid='A001',extra='')=>{
  const d=JSON.parse(JSON.stringify(purse));d.files['sketch.ino']=head+extra+'void setup(){Serial.begin(115200);SPI.begin();r.PCD_Init();while(!r.PICC_IsNewCardPresent()){}r.PICC_ReadCardSerial();'+body+'}\nvoid loop(){}'
  load(d);const p=part('L');p.uid=uid;if(cards)p.cards=cards;p.badge=true;advance(1500);if(vm.error)throw vm.error;return lines()
 }
 const ok='Success.',no='A MIFARE PICC responded with NAK.',late='Timeout in communication.'

 // Badge neuf : numéro et contrôle dans le bloc 0, clés d'usine, CRC_A de la norme.
 assert.deepEqual([...badgeBlock({uid:'04 A2 2B 7C'},0)].slice(0,8),[4,0xA2,0x2B,0x7C,4^0xA2^0x2B^0x7C,8,4,0]);assert.equal(badgeBlock({uid:'04 A2 2B 7C'},0).length,16)
 assert.equal(bytesHex(badgeBlock({uid:'X'},7)),'FFFFFFFFFFFFFF078069FFFFFFFFFFFF');assert.deepEqual([...crcA([0,0])],[0xA0,0x1E]);assert.deepEqual([...crcA([0x12,0x34])],[0x26,0xCF])
 assert.deepEqual([...badgeAccess(hexBytes(badgeTrailer))],[0,0,0,1]);assert.equal(badgeAccess(hexBytes('00'.repeat(16))),null)
 for(let v=0;v<8;v++){const t=Array(16).fill(0),w=[];accessBits(w,[v,7-v,v^3,v^5]);w.forEach((x,i)=>t[6+i]=x);assert.deepEqual([...badgeAccess(t)],[v,7-v,v^3,v^5])}

 // Écrire, relire, et retrouver l'écriture après un nouveau départ : le projet garde le bloc.
 assert.deepEqual(play('ouvre(4);byte d[16]={1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16};s=r.MIFARE_Write(4,d,16);dire();s=r.MIFARE_Read(4,b,&n);dire();Serial.println(b[15]);Serial.println(b[16],HEX);Serial.println(n);'),[ok,ok,ok,'16',crcA([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16])[0].toString(16).toUpperCase(),'18'])
 const kept=JSON.parse(JSON.stringify(part('L').cards));assert.deepEqual(kept,{A001:{4:'0102030405060708090A0B0C0D0E0F10'}})
 assert.deepEqual(play('ouvre(4);s=r.MIFARE_Read(4,b,&n);dire();Serial.println(b[0]);',kept).slice(-1),['1']);assert.deepEqual(play('ouvre(4);r.MIFARE_Read(4,b,&n);Serial.println(b[0]);',kept,'B002').slice(-1),['0'],'un autre badge a sa propre mémoire')
 // Remettre les octets d'origine ne laisse rien dans le projet.
 play('ouvre(4);byte z[16]={0};r.MIFARE_Write(4,z,16);',kept);assert.equal(part('L').cards,undefined)

 // Refus : autre clé, secteur non ouvert, bloc 0, tampon trop court, badge parti.
 assert.deepEqual(play('ouvre(4,0xA0);s=r.MIFARE_Read(4,b,&n);dire();'),[late,late]);assert.deepEqual(play('ouvre(4);s=r.MIFARE_Read(8,b,&n);dire();'),[ok,no]);assert.deepEqual(play('ouvre(0);byte z[16]={0};s=r.MIFARE_Write(0,z,16);dire();'),[ok,no])
 assert.deepEqual(play('ouvre(4);n=16;s=r.MIFARE_Read(4,b,&n);dire();s=r.MIFARE_Write(4,b,8);dire();'),[ok,'A buffer is not big enough.','Invalid argument.'])
 load({...purse,files:{'sketch.ino':head+'void setup(){Serial.begin(115200);SPI.begin();r.PCD_Init();while(!r.PICC_IsNewCardPresent()){}r.PICC_ReadCardSerial();ouvre(4);delay(500);s=r.MIFARE_Read(4,b,&n);dire();}\nvoid loop(){}'}});part('L').badge=true;advance(300);part('L').badge=false;advance(600);assert.deepEqual(lines(),[ok,late])

 // Droits : clé A cachée à la lecture, nouvelle clé exigée ensuite, bloc réservé à la clé B.
 assert.deepEqual(play('ouvre(4);r.MIFARE_Read(7,b,&n);Serial.println(b[0]);Serial.println(b[10]);').slice(1),['0','255'])
 const lock='ouvre(4);byte t[16];for(byte i=0;i<6;i++){t[i]=0x11;t[10+i]=0x22;}r.MIFARE_SetAccessBits(&t[6],4,6,0,3);t[9]=0x69;s=r.MIFARE_Write(7,t,16);dire();'
 assert.deepEqual(play(lock),[ok,ok]);const locked=JSON.parse(JSON.stringify(part('L').cards)),write='byte d[16]={9};s=r.MIFARE_Write(4,d,16);dire();'
 assert.deepEqual(play('ouvre(4);',locked),[late]);assert.deepEqual(play('ouvre(4,0x11);'+write,locked),[ok,no]);assert.deepEqual(play('ouvre(4,0x22,MFRC522::PICC_CMD_MF_AUTH_KEY_B);'+write,locked),[ok,ok])
 // Des droits faux perdent le secteur, comme sur un vrai badge, et le studio le dit.
 assert.deepEqual(play('ouvre(4);byte z[16]={0};s=r.MIFARE_Write(7,z,16);dire();ouvre(4);'),[ok,ok,late]);assert.match(JSON.stringify([...vm.tips]),/droits d’accès/)

 // Blocs de valeur : poser, ajouter, retirer, transférer. Un bloc ordinaire refuse l'addition.
 assert.deepEqual(play('int32_t v=0;ouvre(4);s=r.MIFARE_SetValue(5,-20);dire();s=r.MIFARE_Increment(5,50);dire();s=r.MIFARE_Transfer(5);dire();s=r.MIFARE_Decrement(5,7);s=r.MIFARE_Transfer(6);r.MIFARE_GetValue(5,&v);Serial.println(v);r.MIFARE_GetValue(6,&v);Serial.println(v);'),[ok,ok,ok,ok,'30','23'])
 assert.deepEqual(play('ouvre(4);s=r.MIFARE_Increment(5,1);dire();'),[ok,no])
 // Sans PCD_StopCrypto1(), plus aucun badge n'est entendu : le lecteur porte un conseil.
 play('ouvre(4);r.PICC_HaltA();while(!r.PICC_IsNewCardPresent()){}Serial.println("vu");');const again2=()=>{part('L').badge=false;advance(200);part('L').badge=true;advance(400)};again2();assert.equal(lines().at(-1),ok);assert.match(JSON.stringify([...vm.tips]),/PCD_StopCrypto1/)

 // Affichage complet : 16 secteurs, 64 blocs, du dernier au premier.
 const dump=play('r.PICC_DumpToSerial(&(r.uid));');assert.equal(dump.filter(l=>/\[ \d \d \d \]/.test(l)).length,64);assert.match(dump.find(l=>/^ +15 +63 /.test(l)),/FF 07 {2}80 69 FF FF {2}FF FF FF FF {2}\[ 0 0 1 \]/);assert.match(dump.at(-1),/^ +0 +41 30 30 31/)
 assert.deepEqual(play('Serial.println(r.PICC_GetTypeName(r.PICC_GetType(r.uid.sak)));MFRC522::Uid u;s=r.PICC_Select(&u);dire();Serial.println(u.size);'),['MIFARE 1KB',ok,'4'])
 assert.throws(()=>play('s=r.MIFARE_Ultralight_Write(4,b,4);'),/MIFARE Classic 1K/)

 // Fichier de projet : tout ce qui n'est pas un bloc correct est écarté.
 const dirty={...purse,parts:purse.parts.map(p=>p.id==='L'?{...p,badgeHeld:true,cards:{A001:{4:'00112233445566778899AABBCCDDEEFF',0:'00'.repeat(16),64:'00'.repeat(16),5:'<img src=x>',6:'zz'.repeat(16)},'<b>':{1:4},X:'non',constructor:{4:'11'.repeat(16)}}}:p)}
 const clean=validateProject(JSON.parse(JSON.stringify(dirty))).parts.find(p=>p.id==='L');assert.deepEqual(JSON.parse(JSON.stringify(clean.cards)),{A001:{4:'00112233445566778899AABBCCDDEEFF'}});assert.equal(clean.badgeHeld,undefined)
 assert.equal(validateProject(JSON.parse(JSON.stringify({...purse,parts:purse.parts.map(p=>p.id==='L'?{...p,cards:[1,2]}:p)}))).parts.find(p=>p.id==='L').cards,undefined)

 // Lecture série : elle attend la fin du message, une seconde au plus.
 const talk=(body,send)=>{load({...purse,files:{'sketch.ino':'char t[8];void setup(){Serial.begin(115200);Serial.setTimeout(300);'+body+'}\nvoid loop(){}'}});for(const [at,text] of send){advance(at);vm.rx+=text}advance(900);return lines()}
 assert.deepEqual(talk("Serial.println(Serial.readStringUntil('#'));Serial.println(millis()<320);",[[50,'bon'],[50,'jour#suite']]),['bonjour','1']);assert.deepEqual(talk("int n=Serial.readBytesUntil('#',t,8);Serial.println(n);Serial.println(t[2]);Serial.println((char)Serial.read());",[[20,'abc#d']]),['3','c','d'])
 assert.deepEqual(talk('Serial.println(Serial.parseInt());Serial.println(Serial.readString());',[[20,'x42 ok']]),['42',' ok']);assert.deepEqual(talk('Serial.println(Serial.readBytes(t,4));Serial.println(millis()>=300);',[[20,'ab']]),['2','1'])

 // L'exemple : recharge, achats, solde vide, et mémoire gardée d'un lancement à l'autre.
 load(purse);const pass=(ms=900)=>{part('L').badge=true;advance(500);part('L').badge=false;advance(ms)}
 advance(200);pass();assert.match(lines().at(-1),/^Solde vide/);pressed.add('B');pass();pressed.delete('B');assert.equal(lines().at(-1),'Recharge. Solde : 5')
 for(const n of [4,3,2,1,0]){pass();assert.equal(lines().at(-1),'Merci. Solde : '+n)}pass();assert.match(lines().at(-1),/^Solde vide/)
 pressed.add('B');pass();pressed.delete('B');const again=part('L').cards;load({...purse,parts:parts.map(p=>({...p}))});assert.deepEqual(JSON.stringify(part('L').cards),JSON.stringify(again));advance(200);pass();assert.equal(lines().at(-1),'Merci. Solde : 4')
 console.log('Badges : clés, droits, blocs de valeur, refus, affichage, lecture série et porte-monnaie vérifiés.')
}
