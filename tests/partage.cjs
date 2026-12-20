// Exécuter avec node tests/partage.cjs. Partage d'un projet sans ses clés (point 79) : repérage, remplacement, valeurs à renseigner.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const list=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',').concat('share')
const source=list.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io;("+verify.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone})

function verify(){
 // Toutes ces valeurs sont inventées pour le test.
 const cpp=`#include <WiFi.h>
#define MQTT_PASS "mqtt-fictif-42"
const char* ssid = "MaisonFictive";
const char *password="ouvre \\"toi\\" 12";
const char* serveur = "http://api.test/v1?ville=Paris&appid=abcdef0123456789";
String jetonApi = "jeton-invente-9";   // jeton-invente-9 : ancien
const char* titre = "Station";
char cle2[] = "a";
void setup(){
  Serial.println("Mot de passe demandé");
  WiFi.begin(ssid, password);
  WiFi.softAP("MaCarte","carte-fictive");
  client.connect("station", "eleveMqtt", MQTT_PASS);
  http.addHeader("Authorization","Bearer zzTop.fictif-123456");
  http.addHeader("X-API-Key", "cle-entete-77");
  http.begin("http://moi:monsecret99@api.test/x");
}
void loop(){}`
 const py=`import network
WIFI_SSID = 'MaisonFictive'
WIFI_PASSWORD = 'autre-fictif'
wlan.connect(WIFI_SSID, WIFI_PASSWORD)
c = MQTTClient('id', 'broker.test', user='bob_mqtt', password='pour-bob-1')
`
 const pem='-----BEGIN PRIVATE KEY-----\\nTUlJRmljdGlm\\n-----END PRIVATE KEY-----'
 const data={name:'Essai',activeFile:'sketch.ino',files:{'sketch.ino':cpp,'main.py':py,'cles.h':'const char* certificat = "'+pem+'";'},wires:[],parts:[{id:'A',type:'esp',x:0,y:0,rot:0,active:true},{id:'B',type:'c3',x:300,y:0,rot:0,source:'void setup(){WiFi.begin("MaisonFictive","ouvre \\"toi\\" 12");}void loop(){}',enabled:true},{id:'ap',type:'wifi',x:0,y:300,note:'MaisonFictive',demoKey:'ouvre "toi" 12',channel:6,enabled:true}],
  lab:{notes:'La clé est mqtt-fictif-42.',nvs:{wifi:{password:'dans-la-memoire',tours:3}},net:cleanNet({mqtt:{host:'broker.test',user:'eleveMqtt',pass:'mqtt-fictif-42',messages:[]},events:[{do:'cle',at:10,value:'cle-du-scenario'}],allow:['http://192.168.1.20:3000']})}}
 const found=findSecrets(data),values=found.map(s=>s.value)
 const secrets=['mqtt-fictif-42','ouvre \\"toi\\" 12','abcdef0123456789','jeton-invente-9','carte-fictive','zzTop.fictif-123456','cle-entete-77','monsecret99','autre-fictif','pour-bob-1','dans-la-memoire','cle-du-scenario']
 for(const v of [...secrets,'MaisonFictive','MaCarte','eleveMqtt','bob_mqtt',pem,'a'])assert(values.includes(v),'repéré : '+v)
 for(const v of ['Station','Mot de passe demandé','Paris','station','broker.test','id'])assert(!values.includes(v),'à tort : '+v)
 assert.equal(new Set(found.map(s=>s.name)).size,found.length,'un nom par valeur');assert(found.every(s=>/^[A-Z][A-Z0-9_]*$/.test(s.name)))
 assert.equal(found.find(s=>s.value==='ouvre \\"toi\\" 12').kind,'cle');assert(found.find(s=>s.value==='MaisonFictive').where.length>=3)

 const before=JSON.stringify(data),copy=shareCopy(data),text=JSON.stringify(copy)
 assert.equal(JSON.stringify(data),before,'le projet d’origine ne change pas')
 for(const v of [...secrets,'ouvre','MaisonFictive','eleveMqtt','TUlJRmljdGlm','192.168.1.20'])assert(!text.includes(v),'encore présent : '+v)
 assert(copy.files['sketch.ino'].includes('Serial.println("Mot de passe demandé")')&&copy.files['sketch.ino'].includes('ville=Paris'),'le reste du programme est intact')
 assert.match(copy.files['sketch.ino'],/char cle2\[\] = "<<[A-Z0-9_]+>>"/);assert.match(copy.parts[2].demoKey,/^<<[A-Z0-9_]+>>$/)
 // Copie relue comme un fichier importé : les libellés suivent, et le programme se lit encore.
 const back=validateProject(JSON.parse(JSON.stringify(copy))),need=neededValues(back)
 assert(need.length>=14&&need.every(n=>back.lab.params.some(p=>p.name===n)));cppParse(cppPreprocess(back.files['sketch.ino'].replace('client.','WiFi.').replace(/http\./g,'WiFi.')))
 // La personne saisit ses valeurs : guillemets protégés dans le programme, bruts dans les réglages.
 const wifi=back.parts[2].demoKey.slice(2,-2),mine=fillValues(back,{[wifi]:'à "moi" \\o/'})
 assert.equal(mine.parts[2].demoKey,'à "moi" \\o/');assert(mine.files['sketch.ino'].includes('password="à \\"moi\\" \\\\o/"'));assert(!neededValues(mine).includes(wifi)&&neededValues(mine).length===need.length-1)
 // Choix de l'utilisateur : seule une partie est cachée.
 const some=shareCopy(data,found.filter(s=>s.kind==='cle'));assert(some.files['sketch.ino'].includes('"MaisonFictive"')&&!some.files['sketch.ino'].includes('mqtt-fictif-42'))
 assert.equal(findSecrets({files:{'sketch.ino':initialCode,'main.py':pyExample},parts:[]}).length,0,'rien à cacher dans l’exemple de départ')
 assert.equal(cleanParams([{name:'A<b>',label:'x'},{name:'OK_1',label:'y',kind:'__proto__'}]).length,1);assert.equal(maskValue('abc'),'••••');assert(!maskValue('motdepasse').includes('otdepass'))
 console.log(found.length+' valeurs repérées et cachées dans une copie, puis renseignées à l’ouverture.')
}
