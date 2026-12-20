// Exécuter avec node tests/liaisons.cjs. Passerelle, liaisons ouvertes : un montage simulé parle à un serveur MQTT et à un serveur
// WebSocket écrits ici, à travers scripts/passerelle.py. Tout reste sur cet ordinateur.
const { spawn }=require('node:child_process')
const { createServer }=require('node:net')
const { request }=require('node:http')
const { createHash }=require('node:crypto')
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..'),seen={mqtt:[],ws:[],open:0}

// Serveur MQTT minimal : garde les messages retenus et les renvoie aux abonnés.
const field=(b,k)=>[b.subarray(k+2,k+2+b.readUInt16BE(k)).toString(),k+2+b.readUInt16BE(k)]
const word=n=>Buffer.from([n>>8,n&255])
const publish=(topic,payload,qos=0)=>{const body=Buffer.concat([word(Buffer.byteLength(topic)),Buffer.from(topic),qos?word(7):Buffer.alloc(0),Buffer.from(payload)]);return Buffer.concat([Buffer.from([48|qos<<1,...(body.length<128?[body.length]:[body.length%128|128,body.length>>7])]),body])}
const subs=new Set(),broker=createServer(s=>{
 seen.open++;let buf=Buffer.alloc(0);s.topics=[];subs.add(s);s.on('error',()=>{});s.on('close',()=>{seen.open--;subs.delete(s)})
 s.on('data',d=>{
  buf=Buffer.concat([buf,d])
  while(buf.length>1){
   let n=0,k=1,m=1;while(true){if(k>=buf.length)return;n+=(buf[k]&127)*m;m*=128;if(!(buf[k++]&128))break}
   if(buf.length<k+n)return
   const type=buf[0]>>4,b=buf.subarray(k,k+n);buf=buf.subarray(k+n)
   if(type===1){const [proto]=field(b,0),flags=b[7];let at=10,id,user='',pass='';[id,at]=field(b,at);if(flags&128)[user,at]=field(b,at);if(flags&64)[pass,at]=field(b,at);seen.mqtt.push(['connect',proto,b[6],id,user,pass]);s.write(Buffer.from([32,2,0,user==='refus'?5:0]))}
   if(type===3){const [topic,at]=field(b,0),text=b.subarray(at).toString();seen.mqtt.push(['publish',topic,text]);for(const o of subs)if(o.topics.includes(topic))o.write(publish(topic,text,1))}
   if(type===4)seen.mqtt.push(['puback',b.readUInt16BE(0)])
   if(type===8){const [topic]=field(b,2);s.topics.push(topic);seen.mqtt.push(['subscribe',topic]);s.write(Buffer.concat([Buffer.from([144,3]),b.subarray(0,2),Buffer.from([0])]))}
   if(type===12)s.write(Buffer.from([208,0]))
  }
 })
})
// Serveur WebSocket minimal : renvoie chaque message en majuscules, en deux morceaux, et refuse un message non masqué.
const socket=createServer(s=>{
 let buf=Buffer.alloc(0),up=false;s.on('error',()=>{})
 const frame=(op,b,end=128)=>Buffer.concat([Buffer.from(b.length<126?[end|op,b.length]:[end|op,126,b.length>>8,b.length&255]),b])
 s.on('data',d=>{
  buf=Buffer.concat([buf,d])
  if(!up){const e=buf.indexOf('\r\n\r\n');if(e<0)return;const head=buf.subarray(0,e).toString();buf=buf.subarray(e+4);seen.ws.push(head.split('\r\n')[0]);if(/ \/ferme /.test(head)){s.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');return}
   s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+createHash('sha1').update(head.match(/Sec-WebSocket-Key: (\S+)/)[1]+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');up=true}
  while(buf.length>5){
   assert(buf[1]&128,'message non masqué');let n=buf[1]&127,k=2;if(n===126){n=buf.readUInt16BE(2);k=4}
   if(buf.length<k+4+n)return
   const op=buf[0]&15,mask=buf.subarray(k,k+4),text=Buffer.from(buf.subarray(k+4,k+4+n).map((x,i)=>x^mask[i&3]));buf=buf.subarray(k+4+n)
   if(op===8){seen.ws.push('fermé');s.end(frame(8,text));return}
   if(op===10){seen.pong=text.toString();continue}
   seen.ws.push(text.toString());const back=Buffer.from(text.toString().toUpperCase());s.write(frame(9,Buffer.from('p')));s.write(frame(1,back.subarray(0,2),0));s.write(frame(0,back.subarray(2)))
  }
 })
})
const ask=(port,path,body,token)=>new Promise((ok,no)=>{const q=request({host:'127.0.0.1',port,path,method:'POST',headers:{'Content-Type':'application/json','X-Jazira-Jeton':token}},r=>{let t='';r.on('data',d=>t+=d);r.on('end',()=>ok({status:r.statusCode,data:JSON.parse(t||'{}')}))});q.on('error',no);q.end(JSON.stringify(body))})
const listen=s=>new Promise(ok=>s.listen(0,'127.0.0.1',()=>ok(s.address().port)))
;(async()=>{
 const a=await listen(broker),b=await listen(socket),mqtt='mqtt://127.0.0.1:'+a,ws='ws://127.0.0.1:'+b
 const child=spawn('python3',[join(root,'scripts','passerelle.py'),mqtt,ws,'--port','0'],{env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONUNBUFFERED:'1'}})
 let out='',done=false
 const finish=(code,text)=>{if(done)return;done=true;clearTimeout(limit);child.kill();console[code?'error':'log'](text);process.exit(code)}
 const limit=setTimeout(()=>finish(1,'Trop long.\n'+out),40000)
 child.on('error',e=>e.code==='ENOENT'?finish(0,'python3 absent : liaisons non testées.'):finish(1,String(e)));child.stderr.on('data',d=>out+=d)
 child.stdout.on('data',async d=>{
  out+=d;const m=out.match(/127\.0\.0\.1:(\d+)\n[\s\S]*studio : ([\da-f]{32})\n/);if(!m||done||child.started)return;child.started=true
  const port=+m[1],token=m[2],go=(path,body)=>ask(port,path,body,token)
  try{
   // La passerelle seule : destinations, jeton, liaison inconnue, octets illisibles.
   assert.equal((await ask(port,'/ouvrir',{origine:mqtt},'0'.repeat(32))).status,401);assert.equal((await go('/ouvrir',{origine:'mqtt://127.0.0.1:1'})).status,403)
   assert.equal((await go('/relais',{origine:mqtt,chemin:'/',methode:'GET'})).status,400,'HTTP vers MQTT');assert.equal((await go('/recevoir',{liaison:'x'})).status,410);assert.equal(seen.open,0)
   const {liaison}=(await go('/ouvrir',{origine:mqtt})).data;assert.equal((await go('/envoyer',{liaison,octets:'%%'})).status,400);assert.equal((await go('/recevoir',{liaison,attente:0})).data.octets,'');assert.equal((await go('/fermer',{liaison})).status,200);assert.equal((await go('/envoyer',{liaison,octets:''})).status,410)
   for(let k=0;k<8;k++)assert.equal((await go('/ouvrir',{origine:mqtt})).status,200);assert.equal((await go('/ouvrir',{origine:mqtt})).status,429,'huit liaisons au plus')
   child.kill();await new Promise(ok=>child.once('exit',ok));seen.mqtt.length=0
   // Puis un montage complet, avec une passerelle neuve.
   const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',');files.push('library-index','libraries','gate-links')
   const next=spawn('python3',[join(root,'scripts','passerelle.py'),mqtt,ws,'--port','0'],{env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONUNBUFFERED:'1'}});child.kill=()=>next.kill()
   let text='';const [p2,t2]=await new Promise(ok=>next.stdout.on('data',d=>{text+=d;out+=d;const k=text.match(/127\.0\.0\.1:(\d+)\n[\s\S]*studio : ([\da-f]{32})\n/);if(k)ok([+k[1],k[2]])}))
   const call=async(path,body)=>{const r=await ask(p2,path,body,t2);if(r.status!==200)throw Error(r.data.erreur);return r.data}
   const source=files.map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')
   const local=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0})
   await runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,call,mqtt,ws,a,b,seen,localStorage:local(),sessionStorage:local(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,performance,TextEncoder,atob,btoa})
   finish(0,'Liaisons : MQTT, WebSocket, refus, fermeture et destinations vérifiés à travers la passerelle.')
  }catch(e){finish(1,(e?.stack||e)+'\n'+out+'\n'+JSON.stringify(seen))}
 })
})()

async function checks(){
 const start=(sketch,allow=[mqtt,ws])=>{
  parts=[{id:'A',type:'esp',x:0,y:0,rot:0,active:true}];wires=[];lab={};files={'sketch.ino':sketch,'main.py':''};activeFile='sketch.ino';code.value=sketch;vm=null;pressed=new Set();prepareRun()
  io.lan.gate={on:true,allow,busy:0,links:0,call,fetch:async()=>{throw Error('non')}}
 }
 const said=()=>vm.log.map(e=>e.text).join('')
 // Le temps simulé avance avec l'horloge : la réponse vient d'un vrai serveur.
 const until=async(test,what)=>{for(let k=0;k<400;k++){runTo(vm.now+20,false);if(test())return;await new Promise(ok=>setTimeout(ok,10))}throw Error(what+' : '+said()+JSON.stringify(io.lan.journal.slice(-5)))}
 const link='#include <WiFi.h>\nvoid link(){WiFi.begin("Wokwi-GUEST","",6);while(WiFi.status()!=WL_CONNECTED)delay(50);}\n'
 const client=user=>link+'#include <PubSubClient.h>\nWiFiClient w;PubSubClient c(w);void vu(char* t,byte* p,unsigned int n){Serial.print(t);Serial.print("=");for(unsigned int i=0;i<n;i++)Serial.print((char)p[i]);Serial.println();}void setup(){link();c.setServer("127.0.0.1",'+a+');c.setCallback(vu);if(c.connect("carte","'+user+'","secret")){c.subscribe("maison/porte");c.publish("maison/porte","ouverte à 3 h");}else Serial.println(c.state());}void loop(){c.loop();delay(10);}'
 start(client('lina'));await until(()=>said().includes('maison/porte=ouverte à 3 h'),'message MQTT')
 await until(()=>seen.mqtt.some(m=>m[0]==='puback'),'accusé de réception')
 assert.equal(JSON.stringify(seen.mqtt.slice(0,3)),JSON.stringify([['connect','MQTT',4,'carte','lina','secret'],['subscribe','maison/porte'],['publish','maison/porte','ouverte à 3 h']]))
 assert(io.lan.gate.links===1)
 start(client('refus'));await until(()=>said().trim()==='5','identifiants refusés')
 start(client('lina'),[]);const n=seen.mqtt.length;await until(()=>said().trim()!=='','destination non autorisée');assert.equal(seen.mqtt.length,n)
 start(client('lina'),[mqtt.replace('mqtt','http')]);await until(()=>said().trim()!=='','autorisée pour HTTP seulement');assert.equal(seen.mqtt.length,n)
 const web=path=>link+'#include <WebSocketsClient.h>\nWebSocketsClient c;void vu(WStype_t t,uint8_t *p,size_t n){if(t==WStype_CONNECTED){Serial.println("lie");c.sendTXT("été");}if(t==WStype_TEXT){Serial.println((char*)p);c.disconnect();}if(t==WStype_DISCONNECTED)Serial.println("fin");}void setup(){link();c.begin("127.0.0.1",'+b+',"'+path+'");c.setReconnectInterval(60000);c.onEvent(vu);}void loop(){c.loop();delay(5);}'
 start(web('/salon?n=1'));await until(()=>said().includes('fin'),'WebSocket');assert.equal(said().replace(/\r/g,''),'lie\nÉTÉ\nfin\n')
 await until(()=>seen.ws.includes('fermé'),'fermeture')
 assert.equal(seen.ws.join('|'),'GET /salon?n=1 HTTP/1.1|été|fermé');assert.equal(seen.pong,'p')
 start(web('/ferme'));await until(()=>io.lan.journal.some(e=>/403/.test(e.error||'')),'WebSocket refusé');assert.equal(said(),'')
}
