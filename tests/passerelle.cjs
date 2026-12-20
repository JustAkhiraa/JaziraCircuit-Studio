// Exécuter avec node tests/passerelle.cjs. Passerelle locale (point 77) : jeton, destinations, limites. Tout reste sur cet ordinateur.
const { spawn }=require('node:child_process')
const { createServer,request }=require('node:http')
const { join }=require('node:path')
const assert=require('node:assert/strict')
const seen=[]
const service=createServer((q,r)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{seen.push({url:q.url,method:q.method,headers:q.headers,body:b});if(q.url==='/ailleurs'){r.writeHead(302,{Location:'http://127.0.0.1:1/'});return r.end()}if(q.url==='/gros'){r.writeHead(200);return r.end('x'.repeat(600000))}r.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});r.end('vu é '+b)})})
const ask=(port,path,body,{token='',host,method='POST'}={})=>new Promise((ok,no)=>{const q=request({host:'127.0.0.1',port,path,method,headers:{...(host?{Host:host}:{}),Origin:'null','Content-Type':'application/json','X-Jazira-Jeton':token}},r=>{let t='';r.on('data',c=>t+=c);r.on('end',()=>ok({status:r.statusCode,headers:r.headers,data:t?JSON.parse(t.startsWith('{')?t:'{}'):null}))});q.on('error',no);q.end(body===undefined?undefined:JSON.stringify(body))})
service.listen(0,'127.0.0.1',()=>{
 const target='http://127.0.0.1:'+service.address().port,child=spawn('python3',[join(__dirname,'..','scripts','passerelle.py'),target,'--port','0'],{env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONUNBUFFERED:'1'}})
 let out='',done=false
 const finish=(code,text)=>{if(done)return;done=true;clearTimeout(limit);child.kill();service.close();service.closeAllConnections?.();console[code?'error':'log'](text);process.exitCode=code}
 const limit=setTimeout(()=>finish(1,'La passerelle ne démarre pas.\n'+out),15000)
 child.on('error',e=>e.code==='ENOENT'?finish(0,'python3 absent : passerelle non testée.'):finish(1,String(e)))
 child.stderr.on('data',d=>out+=d)
 child.stdout.on('data',async d=>{
  out+=d;const m=out.match(/127\.0\.0\.1:(\d+)\n[\s\S]*studio : ([\da-f]{32})\n/);if(!m||done||child.started)return;child.started=true
  const port=+m[1],token=m[2],go=(chemin,plus={})=>ask(port,'/relais',{origine:target,chemin,methode:'GET',...plus},{token})
  try{
   assert.equal((await ask(port,'/etat',{})).status,401,'sans jeton');assert.equal((await ask(port,'/etat',{},{token:'0'.repeat(32)})).status,401,'mauvais jeton');assert.equal(seen.length,0)
   assert.equal((await ask(port,'/etat',{},{token,host:'exemple.test'})).status,403,'autre nom de machine')
   assert.deepEqual((await ask(port,'/etat',{},{token})).data.destinations,[target])
   const pre=await ask(port,'/relais',undefined,{method:'OPTIONS'});assert.equal(pre.status,204);assert.equal(pre.headers['access-control-allow-headers'],'content-type, x-jazira-jeton')
   const r=await go('/mesures?t=1',{methode:'POST',corps:'é=1',entetes:{'X-Essai':'oui',Cookie:'a=b',Host:'pirate.test','Mauvais\r\nX':'y','X-B':'a\r\nb'}});assert.deepEqual([r.status,r.data.statut,r.data.corps],[200,200,'vu é é=1'])
   const got=seen.at(-1);assert.equal(got.url,'/mesures?t=1');assert.equal(got.headers['x-essai'],'oui');assert.equal(got.headers.cookie,undefined);assert.notEqual(got.headers.host,'pirate.test');assert.equal(got.headers['x-b'],undefined)
   const n=seen.length
   assert.equal((await ask(port,'/relais',{origine:'http://127.0.0.1:1',chemin:'/',methode:'GET'},{token})).status,403,'destination non autorisée');for(const chemin of ['sans-barre','/a b','/a\r\nHost: x','//'+'y'.repeat(5000)])assert.equal((await go(chemin)).status,400,JSON.stringify(chemin).slice(0,30))
   assert.equal((await go('/',{methode:'CONNECT'})).status,400);assert.equal(seen.length,n,'aucune de ces demandes ne sort')
   assert.equal((await go('/ailleurs')).data.statut,302,'une redirection n’est pas suivie');assert.equal((await go('/gros')).status,502,'réponse trop longue')
   assert(!out.includes('mesures'),'le journal ne montre pas le chemin')
   finish(0,'Passerelle : jeton, nom de machine, destinations, en-têtes, redirection et taille vérifiés.')
  }catch(e){finish(1,e.stack+'\n'+out)}
 })
})
