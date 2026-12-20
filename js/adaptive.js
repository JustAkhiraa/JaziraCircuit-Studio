// Formats d'écran : téléphone, paysage, tablette, écran pliable.
// La mise en page vit dans css/adaptive.css ; ce fichier garde le comportement qui va avec.

// Classes de taille, comme sur iOS et Android. Mêmes seuils que les feuilles de style.
function sizeClass(){
 const w=innerWidth,h=innerHeight
 return {width:w<=660?'compacte':w<=1010?'moyenne':'large',height:h<=500?'compacte':'normale'}
}

// Montrer le montage seulement s'il est caché (un seul panneau à la fois).
// Sur tablette, le montage reste visible à côté du catalogue ou du code.
function showCanvas(){
 if(!$('canvas').offsetWidth)mobileView('work')
}

// Ce que le navigateur dit de l'écran : utile pour régler un appareil.
function screenInfo(){
 const probe=document.createElement('div')
 probe.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
 document.body.append(probe)
 const s=getComputedStyle(probe),q=m=>matchMedia(m).matches,size=sizeClass()
 const inset=[s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft].map(v=>parseFloat(v)||0)
 probe.remove()
 const segments=window.viewport?.segments?.length||(q('(horizontal-viewport-segments: 2)')||q('(vertical-viewport-segments: 2)')?2:1)
 const rows=[
  ['Fenêtre',innerWidth+' × '+innerHeight+' px'],
  ['Classe de taille','largeur '+size.width+', hauteur '+size.height],
  ['Zones sûres','haut '+inset[0]+', droite '+inset[1]+', bas '+inset[2]+', gauche '+inset[3]+' px'],
  ['Écran',screen.width+' × '+screen.height+' px, densité '+devicePixelRatio],
  ['Orientation',screen.orientation?.type?.startsWith('landscape')||innerWidth>innerHeight?'paysage':'portrait'],
  ['Appli d’écran d’accueil',q('(display-mode: standalone)')||navigator.standalone?'oui':'non'],
  ['Toucher',q('(pointer: coarse)')?'oui':'non'],
  ['Écran pliable',segments>1?segments+' segments':'un seul segment']
 ]
 panel('Écran et zones sûres','<dl class="screenInfo">'+rows.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>')
}
register('Affichage','Écran et zones sûres',screenInfo,'expand','taille paysage tablette pliable iPhone iPad')
