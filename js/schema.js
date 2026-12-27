// Vue schéma : le même circuit que le montage, dessiné par plan.js et modifié par plan-edit.js.
let schematic=false
const schemaArt=()=>planArt(typeof sheet==='undefined'?'':sheet)
function switchView(value){
 schematic=value;selected='';drawing=null;placement=null;planStart='';planNet=''
 hideGuide()
 // Un seul bouton pour les deux vues : il annonce celle où il mène.
 $('schema').innerHTML=icon(value?'wire':'schema')+'<span>'+(value?'Câblage':'Schéma')+'</span>'
 $('schema').title=value?'Revenir au câblage':'Voir le schéma'
 $('schema').setAttribute('aria-label',$('schema').title)
 markTabs()
 $('magnet').hidden=value
 if(!$('schemaEdit')){$('tools').insertAdjacentHTML('beforeend',b('schemaEdit','Feuilles, rangement et connexions','layers'));$('schemaEdit').onclick=()=>planPanel(part(selected))}
 $('schemaEdit').hidden=!value
 setMode('select')
 dx=dy=0;zoom=1
 render()
 if(value)centerAll()
}
