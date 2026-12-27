// Ordre des commandes de l'Atelier : les plus utiles en haut, les plus rares à la fin de leur groupe.
// Une commande absente d'ici reste visible, à la fin du groupe donné par register().
const workshopOrder=[
 ['Souvent utiles',['Mes projets','Vérifier le montage','Brochage des composants','Débogueur','Mesures et chronologie','Bibliothèques du projet','Exercices et pannes','Confort et accessibilité']],
 ['Projet',['Nouveau projet · carte et langage','Exemples de montages','Dupliquer ce projet','Versions et modèles','Partager en lecture seule ou par un lien','Partager sans les clés','Importer un projet JSON','Échange Wokwi · diagram.json','Brouillons à récupérer','Corbeille des projets','Valeurs à renseigner','Version et mode hors ligne']],
 ['Montage',['Explorer les cartes','Fiche de la carte','Broches par fonction','Gérer les fils','Ranger les fils','Câbler au clavier','Sélection et duplication','Annotations et feuilles','Nomenclature et câblage','Programmer plusieurs cartes','Comparer au schéma de référence','Ajouter une jonction au croisement de deux fils','Longueur des fils','Outils de précision']],
 ['Programme',['Exemples de code','Gérer ou importer des fichiers','Recherche et renommage','Blocs reliés au texte et temps par fonction','Exporter les sources ZIP','Compiler sur cet ordinateur','Programme compilé et symboles','EEPROM et vecteur RESET']],
 ['Simulation',['Redémarrer','Pannes pendant la simulation','Scénarios et tests','Réglages électriques','Paramètres physiques avancés','Rapport de diagnostic','Commandes sur un deuxième écran']],
 ['Mesures',['État des broches','Continuité entre deux bornes','Analyseur logique','Courbe attendue et tolérance','Nommer une mesure']],
 ['Réseau et liaisons',['Réseau Wi-Fi et services','Bluetooth et téléphone virtuel','Liaisons série','Zigbee et Thread','Passerelle locale']],
 ['Cartes et modules',['Fonctions des broches','Écran en grand','Fichiers de la carte','Veille et consommation','Mémoire du badge','Contrôleur RP1 du Raspberry Pi 5','Ordinateur hôte et microcontrôleur (LattePanda)','Puces WebAssembly et leurs limites']],
 ['Électricité',['Pont diviseur avec une charge','Charge d’un condensateur (RC)','Moteurs sous charge','Balayer la valeur d’un composant','Point de repos avant le programme','Seuils logiques des entrées','Mauvais contacts','Creux de tension au démarrage','Coupure d’une bobine et diode de roue libre','Effet de l’instrument de mesure']],
 ['Apprentissage',['Montages guidés · bus et capteurs','Exemples à compléter ou câbler','Exemples Uno et essais comparés','Variante aléatoire du bouton Uno','Quiz et statistiques des dés','Bilan de l’exercice','Bilan de séance','Exporter les notes anonymes des tests']],
 ['Affichage',['Mettre le studio sur l’écran d’accueil','Décrire le montage','Fluidité du montage','Écran et zones sûres']],
 ['Comparer',['Deux essais ou programmes','Catalogue des modèles','Banc d’essai des composants','Galerie et mesures Wokwi','Modules et firmwares Wokwi','Modèles manquants et améliorations','Archiver un échec']]
]
// Rend les commandes rangées : { place, group, action }, où place est le rang dans la liste d'origine.
function orderedActions(list){
 const groups=workshopOrder.map(([name])=>[name,[]]),spot=new Map()
 workshopOrder.forEach(([,titles],g)=>titles.forEach((t,i)=>spot.set(t,[g,i])))
 list.forEach((action,place)=>{
  let [g,i]=spot.get(action.title)||[groups.findIndex(x=>x[0]===action.group),1e3+place]
  if(g<0)g=groups.push([action.group,[]])-1
  groups[g][1].push({place,rank:i,action})
 })
 return groups.flatMap(([group,items])=>items.sort((a,b)=>a.rank-b.rank).map(({place,action})=>({place,group,action})))
}
// Recherche : « wifi » trouve « Wi-Fi », les mots se tapent dans n'importe quel ordre.
// Un titre qui correspond passe avant une commande trouvée par ses mots-clés.
const actionText=s=>normalize(s).replaceAll('’',"'").replaceAll('-','')
function findActions(list,query){
 const words=actionText(query).split(/\s+/).filter(Boolean),all=orderedActions(list)
 if(!words.length)return all
 const has=text=>{const t=actionText(text);return words.every(w=>t.includes(w))}
 const inTitle=x=>has(x.action.title)
 const found=all.filter(x=>has(x.group+' '+x.action.group+' '+x.action.title+' '+(x.action.help||'')))
 return [...found.filter(inTitle),...found.filter(x=>!inTitle(x))]
}
