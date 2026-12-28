// Banc commun des tests : charge l'appli sans écran.
// La liste du moteur et son ordre sont lus dans index.html, nulle part ailleurs.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')

const racine=join(__dirname,'..')
const scripts=page=>[...page.matchAll(/<script src="js\/([\w-]+)\.js">/g)].map(m=>m[1])
const page=readFileSync(join(racine,'index.html'),'utf8')
const ordre=scripts(page)
const entre=(a,b)=>scripts(page.slice(page.indexOf(a),page.indexOf(b)))
const listeMoteur=entre('<!-- Moteur','<!-- Fin du moteur'),montages=entre('<!-- Montages','<!-- Écrans')
const script=nom=>readFileSync(join(racine,nom==='portable'?'tests':'js',nom+'.js'),'utf8')

// Texte du moteur, plus les fichiers demandés. Ceux d'index.html gardent leur place, les autres viennent après.
// L'accueil (home) présente la galerie : il emporte tous les montages d'exemple.
function moteur(...plus){
 const voulus=new Set([...listeMoteur,...(plus.includes('home')?montages:[]),...plus])
 return [...ordre.filter(n=>voulus.has(n)),...plus.filter(n=>!ordre.includes(n))].map(script).join('\n;\n')
}

// Stockage du navigateur, en mémoire.
function stockage(){
 const m=new Map()
 return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),key:i=>[...m.keys()][i]??null,get length(){return m.size}}
}

// Ce qu'un navigateur offre au moteur, puis ce que les écrans lui offrent, réduit au silence.
const monde=(plus={})=>({
 assert,console,localStorage:stockage(),sessionStorage:stockage(),crypto:globalThis.crypto,setTimeout,clearTimeout,
 structuredClone,performance,TextEncoder,TextDecoder,URL,URLSearchParams,Blob,atob,btoa,navigator:{userAgent:'Essai'},
 $:()=>null,code:{value:''},selected:'',toast(){},controls(){},state(){},save(){},halt(){},markStep(){},innerWidth:1280,addEventListener(){},
 ...plus})

// Un projet ouvert, pour les tests qui enregistrent ou exportent.
const projetOuvert=`const storageKey='essai',project=()=>({lab,profiles,name:'Essai',parts,wires,files,activeFile,code:code.value});
$=id=>id==='title'?{value:'Essai'}:null;saveFile=()=>{files[activeFile]=code.value};`

// Exécute un texte, ou une fonction de contrôle, dans l'appli chargée. Toute erreur, même tardive, fait échouer le test.
//   avec    : fichiers à ajouter au moteur
//   donnees : valeurs passées au contrôle, dans cet ordre
//   plus    : ce que le monde offre d'autre, ou remplace
//   decor   : texte exécuté juste avant
//   lance   : la simulation est-elle déjà en marche ?
function jouer(controle,{avec=[],donnees={},plus,decor='',lance=true}={}){
 const suite=typeof controle==='string'?controle:'('+controle+')('+Object.keys(donnees).join(',')+')'
 const fin=runInNewContext(moteur(...avec)+'\n;running='+lance+';'+decor+'\n;'+suite,monde({...plus,...donnees}))
 fin?.catch?.(e=>{console.error(e);process.exitCode=1})
 return fin
}

module.exports={racine,page,ordre,scripts,listeMoteur,montages,script,moteur,stockage,monde,projetOuvert,jouer}
