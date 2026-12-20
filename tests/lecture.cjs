// Exécuter avec node tests/lecture.cjs. Lecture seule (86) et liens de démonstration (87).
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const zlib=require('node:zlib')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const base=readFileSync(join(__dirname,'accueil.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const order=[...readFileSync(join(root,'index.html'),'utf8').matchAll(/js\/([\w-]+)\.js/g)].map(m=>m[1])
const wanted=new Set(['version',...base,'cross','fixtures','share','net-examples','formats','import-check','view-link','model-versions','model-catalogue'])
const source=order.filter(n=>wanted.has(n)).map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')
const store={getItem:()=>null,setItem(){},removeItem(){},length:0,key:()=>null}
const messages=[]
runInNewContext(source+';const escapeText=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");let code={value:""},vm=null,io=null,drawing=null,selected="";const pressed=new Set(),previous=[],next=[],syntax=()=>{};('+verify+')().then(done,fail)',{console,assert,zlib,messages,done:n=>console.log(n),fail:e=>{console.error(e);process.exit(1)},localStorage:store,sessionStorage:store,crypto:globalThis.crypto,toast:t=>messages.push(t),setTimeout,clearTimeout,structuredClone,TextEncoder,TextDecoder,URLSearchParams,atob,btoa,Blob,Response,CompressionStream,performance})

async function verify(){
 const plain=v=>JSON.parse(JSON.stringify(v)),same=(a,b,m)=>assert.deepEqual(plain(a),plain(b),m)
 // ── Décompression maison comparée à zlib : blocs bruts, fixes et dynamiques ──
 let n=0,seed=7;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648
 const texts=['','a','abc'.repeat(3000),JSON.stringify(exampleList().map(e=>e.make())),Array.from({length:70000},()=>String.fromCharCode(32+rnd()*90)).join(''),'é∑😀'.repeat(500)]
 for(const t of texts)for(const level of [0,1,6,9])for(const strategy of [zlib.constants.Z_DEFAULT_STRATEGY,zlib.constants.Z_FIXED,zlib.constants.Z_HUFFMAN_ONLY]){
  const raw=new TextEncoder().encode(t),packed=new Uint8Array(zlib.deflateRawSync(raw,{level,strategy}))
  assert.equal(new TextDecoder().decode(inflateRaw(packed)),t);n++
 }
 // Une bombe s'arrête à la limite, un lien abîmé donne un message clair, jamais une page bloquée.
 const bomb=new Uint8Array(zlib.deflateRawSync(new Uint8Array(20e6)));assert.throws(()=>inflateRaw(bomb),/trop volumineux/)
 const good=new Uint8Array(zlib.deflateRawSync(texts[3]))
 for(let i=0;i<400;i++){const bad=good.slice(0,1+Math.floor(rnd()*good.length));for(let k=0;k<4;k++)bad[Math.floor(rnd()*bad.length)]^=1<<Math.floor(rnd()*8);try{inflateRaw(bad)}catch(e){assert.match(e.message,/abîmé|volumineux/)}}
 for(const t of ['','q','zzz','j%%%','z'+'A'.repeat(40),'jYWJj'])assert.throws(()=>unpackSnapshot(t),/abîmé|inconnu/)

 // ── 86. L'instantané garde le montage, les programmes et les réglages ──
 for(const e of exampleList()){
  const d=validateProject(e.make()),link='#voir&projet='+await packSnapshot(snapshotOf(d,{list:[]})),back=viewProject(parseView(link))
  same(back.parts,d.parts,e.id);same(back.wires.map(w=>w.slice(0,6)),d.wires.map(w=>w.slice(0,6)),e.id);same(back.files,d.files,e.id);assert.equal(back.activeFile,d.activeFile);assert.equal(back.name,d.name)
  assert.ok(!d.lab.net||JSON.stringify(back.lab.net)===JSON.stringify(d.lab.net),e.id)
  assert.ok(link.length<9000,e.id+' : '+link.length+' caractères')
 }
 // Clés cachées, adresses de passerelle effacées, y compris dans un lien fabriqué.
 const secret=validateProject({...exampleProject(0),lab:{net:{allow:['http://192.168.1.9:80']}},garde:{jeton:'jeton-invente-77'},files:{'sketch.ino':'const char* password="cle-inventee-42";\nvoid setup(){WiFi.begin("Maison",password);}\nvoid loop(){}'},activeFile:'sketch.ino'})
 const packed=JSON.stringify(unpackSnapshot(await packSnapshot(snapshotOf(secret))))
 assert.ok(!/cle-inventee-42|jeton-invente-77|192\.168|Maison/.test(packed),packed);assert.match(packed,/<<PASSWORD>>|<<CLE_WI_FI>>/)
 const forged='#voir&projet='+await packSnapshot({...exampleProject(0),lab:{net:{allow:['http://192.168.1.9:80'],mode:'wokwi'}}})
 assert.equal(viewProject(parseView(forged)).lab.net?.allow,undefined)
 // Un ancien projet reçu par lien passe aussi par la mise à niveau.
 assert.equal(viewProject(parseView('#voir&projet='+await packSnapshot({name:'Vieux',parts:[{id:'D',type:'led',x:0,y:0}],wires:[],code:'void setup(){}void loop(){}'}))).parts[0].anodeRight,false)

 // Un texte reçu ne devient jamais une balise dans le dessin.
 const trap='<img src=x onerror=alert(1)>',drawn=extendedArt({id:'c',type:'customChip',ports:['A'],rawType:'chip-x',wasm:'AAAA',chipLabel:trap})+txt(0,0,trap)+txt(0,0,esc(trap))
 assert.ok(!drawn.includes('<img')&&drawn.split('&lt;img').length===4,drawn.slice(-300))

 // Le montage revient à son état d'origine, les capteurs gardent leur valeur.
 const open=raw=>{const d=validateProject(raw);({parts,wires,files,activeFile,lab}=d);code.value=files[activeFile];viewStart({})}
 open(exampleProject(1));const before=JSON.stringify(wires)
 part('sensor').temperature=31;part('sensor').unplugged=true;assert.equal(viewGuard(),false,'bouger un capteur est permis')
 for(const spoil of [()=>wires.pop(),()=>parts.pop(),()=>{part('D').x+=16},()=>{part('R').value=1},()=>{part('D').color='#000000'},()=>{code.value='rien'},()=>{files['autre.h']='x'},()=>{wires[0][2]=3},()=>parts.push({id:'z',type:'led',x:0,y:0}),()=>{part('cpu').type='s3'}]){
  messages.length=0;spoil();assert.equal(viewGuard(),true,spoil+'');assert.match(messages[0],/Créer ma copie/);assert.equal(viewGuard(),false)
  assert.equal(JSON.stringify(wires),before);assert.equal(parts.length,4);assert.equal(part('D').x,506);assert.equal(part('sensor').temperature,31);assert.equal(part('sensor').unplugged,true);assert.ok(code.value.length>50)
 }
 viewOnly=null;assert.equal(viewGuard(),false)

 // ── 87. Le lien choisit la vue, le fichier, les lignes, l'instant et l'écran ──
 for(const h of ['','#led-s3','#voirie','#exemple-bouton'])assert.equal(parseView(h),null)
 const full=viewLink('https://exemple.test/',{example:'s3-bouton',view:'code',file:'sketch.ino',lines:'3-7',piece:'D',at:2500,tool:'broches',text:'Appuie & regarde « D » <b>'})
 const link=parseView(full.slice(full.indexOf('#')))
 same([link.example,link.view,link.file,link.lines,link.piece,link.at,link.run,link.tool,link.text],['s3-bouton','code','sketch.ino',[3,7],'D',2500,false,'broches','Appuie & regarde « D » <b>'])
 assert.equal(viewProject(link).name,exampleList().find(e=>e.id==='s3-bouton').make().name)
 assert.equal(parseView('#voir&exemple=x&marche=1').run,true)
 const junk=parseView('#voir&exemple=../x&vue=constructor&fichier=../a.py&ligne=-3&piece=a b&temps=1e99&outil=toString&texte='+'x'.repeat(500))
 same([junk.example,junk.view,junk.file,junk.lines,junk.piece,junk.tool,junk.text.length],['','','',null,'','',200]);assert.equal(junk.at,600000)
 assert.throws(()=>viewProject(parseView('#voir&exemple=disparu')),/n’existe pas/);assert.throws(()=>viewProject(parseView('#voir')),/aucun montage/)
 for(const title of Object.values(viewTools))assert.ok(viewActions.has(title))
 return n+' décompressions, '+exampleList().length+' instantanés et les réglages de lien vérifiés.'
}
