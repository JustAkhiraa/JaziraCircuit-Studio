// Blocs reliés au texte (point 56). Le texte reste la seule source : chaque bloc connaît sa place exacte dans le
// programme, et une modification ne remplace que ces caractères. Commentaires et mise en page sont conservés.
// Une instruction que les blocs ne savent pas montrer devient un bloc « texte », à modifier dans l'éditeur.
const blockLevels=['HIGH','LOW'],blockModes=['OUTPUT','INPUT','INPUT_PULLUP','INPUT_PULLDOWN']
// Fonction → [famille, phrase, libellés des valeurs, choix proposés]
const blockCalls={
 pinMode:['broche','Régler la broche',['Broche','Mode'],[,blockModes]],digitalWrite:['broche','Mettre la broche',['Broche','État'],[,blockLevels]],
 analogWrite:['broche','Sortie progressive (PWM)',['Broche','Force 0 à 255']],servoWrite:['broche','Tourner le servomoteur',['Broche','Angle']],rgbLedWrite:['broche','Couleur de la LED RVB',['Broche','Rouge','Vert','Bleu']],
 tone:['broche','Jouer une note',['Broche','Fréquence (Hz)','Durée (ms)']],noTone:['broche','Arrêter la note',['Broche']],
 delay:['temps','Attendre',['Millisecondes']],delayMicroseconds:['temps','Attendre',['Microsecondes']],
 'Serial.begin':['serie','Ouvrir le port série',['Débit']],'Serial.print':['serie','Écrire sans aller à la ligne',['Valeur','Format']],'Serial.println':['serie','Écrire une ligne',['Valeur','Format']],
 display:['serie','Afficher sur l’écran',['Texte']],attachInterrupt:['broche','Réagir à un changement',['Entrée','Fonction','Quand'],[,,['RISING','FALLING','CHANGE']]]
}
const blockFamilies={broche:'Broches',temps:'Temps',serie:'Messages',logique:'Décisions et boucles',variable:'Variables',appel:'Fonctions',texte:'Texte'}
// Blocs proposés à l'ajout. ¤ marque le début du contenu.
const blockPalette=[
 ['broche','Mettre une broche à HIGH','digitalWrite(13, HIGH);'],['broche','Mettre une broche à LOW','digitalWrite(13, LOW);'],['broche','Régler une broche','pinMode(13, OUTPUT);'],['broche','Sortie progressive (PWM)','analogWrite(5, 128);'],
 ['temps','Attendre','delay(500);'],['serie','Écrire une ligne','Serial.println("Bonjour");'],['serie','Ouvrir le port série','Serial.begin(115200);'],
 ['logique','Si','if (digitalRead(4) == LOW) {\n}'],['logique','Si, sinon','if (digitalRead(4) == LOW) {\n} else {\n}'],['logique','Répéter 10 fois','for (int i = 0; i < 10; i++) {\n}'],['logique','Tant que','while (digitalRead(4) == LOW) {\n  delay(10);\n}'],
 ['variable','Créer une variable','int compteur = 0;'],['variable','Changer une variable','compteur = compteur + 1;'],['variable','Lire une entrée analogique','int mesure = analogRead(4);']
]
// Lecture du programme : fonctions, variables du haut et constantes #define.
function blockTree(text){
 let tree;try{tree=cppParse(cppPreprocess(text,{...typeof cppDefines==='function'?cppDefines():{},...typeof airDefines==='function'?airDefines(text):{}},true)+(typeof kitNote==='function'?kitNote(text):''),true)}catch(e){return {error:(e.line?'Ligne '+e.line+' · ':'')+e.message,line:e.line,functions:[],globals:[],texts:[]}}
 const lineOf=at=>text.slice(0,at).split('\n').length,texts=[]
 const field=(label,n,options)=>({label,from:n.from,to:n.to,value:text.slice(n.from,n.to),options:options||null})
 const nameOf=f=>f.k==='name'?f.v:f.k==='member'&&f.a.k==='name'?f.a.v+'.'+f.v:null
 const words=(from,to,label)=>({label,from,to,value:text.slice(from,to),options:null})
 function body(label,n){
  if(!n)return null
  if(n.k==='block')return {label,from:n.from+1,to:n.to-1,braces:true,items:n.items.filter(x=>x.from!=null).map(make)}
  return {label,from:n.from,to:n.to,braces:false,items:[make(n)]}
 }
 function make(n){
  const b={from:n.from,to:n.to,line:lineOf(n.from),kind:'texte',title:'',fields:[],bodies:[]}
  const fail=why=>{b.kind='texte';b.title=why||'Instruction à écrire en texte';b.source=text.slice(n.from,n.to);b.fields=[];b.bodies=[];texts.push(b);return b}
  switch(n.k){
   case 'empty':return Object.assign(b,{kind:'logique',title:'Rien à faire'})
   case 'expr':{
    const e=n.a
    if(e.k==='call'){
     const name=nameOf(e.fn),known=blockCalls[name];if(!name)return fail()
     if(known&&e.args.length<=known[2].length)return Object.assign(b,{kind:known[0],title:known[1],call:name,fields:e.args.map((a,k)=>field(known[2][k],a,known[3]?.[k]))})
     if(e.args.every(a=>a.from!=null))return Object.assign(b,{kind:'appel',title:'Appeler '+name+'()',call:name,fields:e.args.map((a,k)=>field('Valeur '+(k+1),a))})
     return fail()
    }
    if(e.k==='assign'&&e.a.k!=='call'){const op=e.op;return Object.assign(b,{kind:'variable',title:op==='='?'Donner une valeur à':op==='+='?'Ajouter à':op==='-='?'Retirer de':'Modifier ('+op+')',fields:[words(n.from,text.lastIndexOf(op,e.b.from),'Variable'),field(op==='='?'Valeur':'Combien',e.b)].map(f=>{const v=f.value.trimEnd();return {...f,to:f.from+v.length,value:v}})})}
    if(e.k==='step'){const v=text.slice(n.from,n.to).replace(/\+\+|--|;/g,'').trim(),at=text.indexOf(v,n.from);return Object.assign(b,{kind:'variable',title:e.by>0?'Ajouter 1 à':'Retirer 1 de',fields:[words(at,at+v.length,'Variable')]})}
    return fail()
   }
   case 'decl':{
    const v=n.vars[0]
    if(n.vars.length!==1||v.args)return fail('Déclaration à écrire en texte')
    const src=text.slice(n.from,n.to),m=src.match(new RegExp('\\b'+v.name+'\\b'))
    if(!m)return fail()
    const at=n.from+m.index,type=src.slice(0,m.index).trim(),f=[words(at,at+v.name.length,'Nom')]
    if(v.type.k==='arr'){if(!v.init||v.init.from==null&&v.init.k!=='list')return fail('Tableau à écrire en texte');const s=text.indexOf('{',at);if(s<0||s>n.to)return fail('Tableau à écrire en texte');f.push(words(s,text.lastIndexOf('}',n.to)+1,'Valeurs'))}
    else if(v.init){if(v.init.from==null)return fail('Déclaration à écrire en texte');f.push(field('Valeur',v.init))}
    return Object.assign(b,{kind:'variable',title:(v.type.k==='arr'?'Créer un tableau ':'Créer une variable ')+type,fields:f})
   }
   case 'if':{
    if(n.every)return Object.assign(b,{kind:'temps',title:'Répéter à intervalle régulier',fields:[field('Toutes les ('+n.unit+')',n.every)],bodies:[body('Faire',n.yes)]})
    b.kind='logique';b.title='Si';b.fields=[field('Condition',n.a)];b.bodies=[body('Alors',n.yes)]
    if(n.no)b.bodies.push(body('Sinon',n.no))
    return b
   }
   case 'while':return Object.assign(b,{kind:'logique',title:'Tant que',fields:[field('Condition',n.a)],bodies:[body('Répéter',n.body)]})
   case 'for':{
    const v=n.init?.k==='decl'&&n.init.vars.length===1?n.init.vars[0]:null,c=n.a
    if(v?.init?.from!=null&&c?.k==='bin'&&['<','<=','>','>='].includes(c.op)&&c.a.k==='name'&&c.a.v===v.name&&n.inc?.k==='step'){
     const cut=text.slice(c.from,c.to).search(/[<>]=?/)+c.from+c.op.length,end=text.slice(cut,c.to),lead=end.length-end.trimStart().length
     return Object.assign(b,{kind:'logique',title:'Répéter avec '+v.name,fields:[field('De',v.init),words(cut+lead,c.to,({'<':'Jusqu’avant','<=':'Jusqu’à','>':'Descendre jusqu’après','>=':'Descendre jusqu’à'})[c.op])],bodies:[body('Répéter',n.body)]})
    }
    if(!c)return Object.assign(b,{kind:'logique',title:'Répéter sans fin',bodies:[body('Répéter',n.body)]})
    return fail('Boucle for à écrire en texte')
   }
   case 'return':return Object.assign(b,{kind:'appel',title:n.a?'Rendre la valeur':'Quitter la fonction',fields:n.a?.from!=null?[field('Valeur',n.a)]:[]})
   case 'break':return Object.assign(b,{kind:'logique',title:'Sortir de la boucle'})
   case 'continue':return Object.assign(b,{kind:'logique',title:'Passer au tour suivant'})
  }
  return fail(({switch:'Choix multiple (switch) à écrire en texte',do:'Boucle do… while à écrire en texte',each:'Boucle sur un tableau à écrire en texte'})[n.k])
 }
 // Deux fonctions de même nom restent deux blocs.
 const functions=[...tree.funcs.values()].flatMap(cppChain).filter(f=>f.body&&!f.name.startsWith('λ')).sort((a,b)=>a.body.from-b.body.from).map(f=>({name:f.name,title:f.name==='setup'?'Au démarrage · setup()':f.name==='loop'?'En boucle · loop()':'Fonction '+f.name+'()',line:lineOf(f.body.from),body:body('',f.body)}))
 const defines=[...text.matchAll(/^[ \t]*#[ \t]*define[ \t]+(\w+)[ \t]+([^\n]+?)[ \t]*(?=\/\/|$)/gm)].map(m=>{const from=m.index+m[0].indexOf(m[2],m[0].indexOf(m[1])+m[1].length);return {from:m.index,to:m.index+m[0].length,line:lineOf(m.index),kind:'variable',title:'Constante '+m[1],fields:[words(from,from+m[2].length,'Valeur')],bodies:[],fixed:true}})
 const globals=[...defines,...tree.globals.filter(g=>g.k==='decl'&&g.from!=null).map(g=>({...make(g),fixed:true}))].sort((a,b)=>a.from-b.from)
 return {error:null,functions,globals,texts,structs:tree.structs.size}
}
// --- Modifications du texte. Chacune rend { text } ou { error } et vérifie que le programme se relit.
function blockApply(before,after){
 const was=blockTree(before),now=blockTree(after)
 return now.error&&!was.error?{error:now.error}:{text:after}
}
function blockSetField(text,field,value){
 const v=String(value).trim()
 if(!v)return {error:'Cette valeur ne peut pas être vide.'}
 // Une valeur reste une valeur : pas de point-virgule ni d'accolade hors d'un texte ou d'un tableau.
 const bare=v.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g,'')
 if(/;|\n|\/\/|\/\*/.test(bare)||/[{}]/.test(bare)&&!/^\{.*\}$/.test(bare))return {error:'Écris une seule valeur, sans point-virgule. Pour plusieurs instructions, ajoute des blocs.'}
 return blockApply(text,text.slice(0,field.from)+v+text.slice(field.to))
}
const lineStart=(text,at)=>text.lastIndexOf('\n',at-1)+1
const indentAt=(text,at)=>text.slice(lineStart(text,at)).match(/^[ \t]*/)[0]
// Ligne entière si le bloc y est seul, avec son commentaire de fin de ligne.
function blockSpan(text,b){
 const start=lineStart(text,b.from),rest=text.slice(b.to).match(/^[ \t]*(?:\/\/[^\n]*)?(\n|$)/)
 return text.slice(start,b.from).trim()||!rest?[b.from,b.to]:[start,b.to+rest[0].length]
}
function blockRemove(text,parent,index){
 const b=parent.items[index]
 if(!parent.braces)return blockApply(text,text.slice(0,b.from)+'{}'+text.slice(b.to))
 const [from,to]=blockSpan(text,b);return blockApply(text,text.slice(0,from)+text.slice(to))
}
function blockInsert(text,parent,index,code){
 const dress=(indent,s)=>s.split('\n').map(l=>l?indent+l:l).join('\n')
 if(!parent.braces){ // Une seule instruction sans accolades : on les ajoute.
  const one=text.slice(parent.from,parent.to),outer=indentAt(text,parent.from).slice(0,/^\s*$/.test(text.slice(lineStart(text,parent.from),parent.from))?-2:undefined),inner=outer+'  ',list=[one,code]
  if(index===0)list.reverse()
  return blockApply(text,text.slice(0,parent.from)+'{\n'+list.map(s=>dress(inner,s)).join('\n')+'\n'+outer+'}'+text.slice(parent.to))
 }
 const items=parent.items,before=items[index]
 if(before&&!text.slice(lineStart(text,before.from),before.from).trim()){
  const at=lineStart(text,before.from);return blockApply(text,text.slice(0,at)+dress(indentAt(text,before.from),code)+'\n'+text.slice(at))
 }
 const outer=indentAt(text,parent.from-1),last=items.at(-1),inner=last&&!text.slice(lineStart(text,last.from),last.from).trim()?indentAt(text,last.from):outer+'  '
 const head=text.slice(0,before?before.from:parent.to).trimEnd(),tail=before?'\n'+inner+text.slice(before.from):'\n'+outer+text.slice(parent.to)
 return blockApply(text,head+'\n'+dress(inner,code)+tail)
}
function blockMove(text,parent,index,step){
 const a=parent.items[Math.min(index,index+step)],b=parent.items[Math.max(index,index+step)]
 if(!a||!b)return {error:'Ce bloc est déjà au bout.'}
 const [f1,t1]=blockSpan(text,a),[f2,t2]=blockSpan(text,b),whole=text[t1-1]==='\n'&&text[t2-1]==='\n'
 const [x1,y1,x2,y2]=whole?[f1,t1,f2,t2]:[a.from,a.to,b.from,b.to]
 return blockApply(text,text.slice(0,x1)+text.slice(x2,y2)+text.slice(y1,x2)+text.slice(x1,y1)+text.slice(y2))
}
function blockDuplicate(text,parent,index){
 const b=parent.items[index],indent=indentAt(text,b.from),code=text.slice(b.from,b.to).split('\n').map((l,k)=>k&&l.startsWith(indent)?l.slice(indent.length):l).join('\n')
 return blockInsert(text,parent,index+1,code)
}
