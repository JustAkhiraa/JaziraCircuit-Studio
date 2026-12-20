// Catalogue versionné des modèles (point 85). Relit chaque modèle, compare son empreinte à celle du catalogue.
//   node scripts/modeles.mjs                         liste les modèles qui ont changé
//   node scripts/modeles.mjs --modeles res,led --note "ce qui change"  force une révision quand seul le comportement change
//   node scripts/modeles.mjs --note "ce qui change"  ajoute une révision aux modèles changés, à la date et à la version de js/version.js
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join,dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import vm from 'node:vm'
const root=join(dirname(fileURLToPath(import.meta.url)),'..'),file=join(root,'js','model-versions.js')
export function modelStates(){
 const list=readFileSync(join(root,'tests','accueil.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
 const source=['version',...list,'formats'].map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')
 const store={getItem:()=>null,setItem(){},removeItem(){},length:0,key:()=>null}
 const read=`;JSON.stringify(Object.fromEntries(Object.keys(catalog).filter(t=>pins[t]).map(t=>[t,{
  name:catalog[t].name,box:catalog[t].box||'',ref:exchangeTypes[t]||'',ranges:ranges[t]||[],support:t==='jonction'?'':fixtureSupport(t),
  pins:pins[t].map(p=>[p.id,p.name||'',p.num??null,p.net||'',p.label||'',p.port||'',p.x,p.y]),
  specs:[wirePins,spiPins,adcBits,analogNames,rgbPins,builtinLed,boardLed,analogMax,reservedPins].map(o=>o[t]??null).concat(noAnalog.has(t),pwmPins[t]?[...pwmPins[t]].join():'',analogPins[t]?[...analogPins[t]].join():'')
 }])))`
 return JSON.parse(vm.runInNewContext(source+read,{console,localStorage:store,sessionStorage:store,crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout}))
}
export const mark=state=>createHash('sha256').update(JSON.stringify(state)).digest('hex').slice(0,12)
export const readCatalogue=()=>vm.runInNewContext(readFileSync(file,'utf8')+';({steps:modelSteps,models:modelVersions})',{})
export function writeCatalogue({steps,models}){
 const line=([t,m])=>' '+JSON.stringify(t)+':'+JSON.stringify(m)
 writeFileSync(file,'// Généré par scripts/modeles.mjs. Ne pas modifier à la main.\n// Étapes : [date, version]. Modèles : empreinte, puis une révision par ligne [étape, ce qui change].\nconst modelSteps='+JSON.stringify(steps)+'\nconst modelVersions={\n'+Object.entries(models).map(line).join(',\n')+'\n}\n')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const states=modelStates(),old=readCatalogue(),models=JSON.parse(JSON.stringify(old.models)),steps=JSON.parse(JSON.stringify(old.steps))
 const j=process.argv.indexOf('--modeles'),forced=j>0?String(process.argv[j+1]||'').split(',').filter(Boolean):[]
 for(const t of forced)if(!states[t])throw Error('Modèle inconnu : '+t)
 const changed=Object.keys(states).filter(t=>forced.includes(t)||models[t]?.e!==mark(states[t])),gone=Object.keys(models).filter(t=>!states[t]),i=process.argv.indexOf('--note'),note=i>0?String(process.argv[i+1]||'').trim():''
 if(gone.length)console.log('Retirés : '+gone.join(', '))
 if(!changed.length)console.log(Object.keys(states).length+' modèles à jour.')
 else if(!note){console.log('Modèles changés : '+changed.join(', ')+'\nAjoute une révision avec --note "ce qui change".');process.exitCode=1}
 else{
  const v=vm.runInNewContext(readFileSync(join(root,'js','version.js'),'utf8')+';[appDate,appVersion]',{})
  let step=steps.findIndex(s=>s[0]===v[0]&&s[1]===v[1]);if(step<0)step=steps.push([v[0],v[1]])-1
  for(const t of changed)(models[t]??={r:[]}).e=mark(states[t]),models[t].r.push([step,models[t].r.length?note:'Premier modèle. '+note])
  writeCatalogue({steps,models});console.log(changed.length+' modèles, nouvelle révision : '+changed.join(', '))
 }
}
