// État de la simulation en cours, partagé par le moteur et les écrans. Aucun autre fichier ne déclare ces noms.
let running=false,vm,io,start,frame
// Boutons du montage tenus appuyés, et dernier appui vu par la simulation.
const pressed=new Set()
let lastPress
// Points de la courbe et dernier texte affiché au moniteur série.
let samples=[],lastSample=-1,lastLog=''
// Programme compilé (HEX) choisi par l'utilisateur, sinon null.
let loadedFirmware=null
// Projet ouvert en lecture seule, sinon null.
let viewOnly=null
// Vrai pendant un essai joué d'un trait sur une copie du montage : rien ne s'enregistre ni ne s'affiche.
let trialRun=false
// Pièces que l'essai immédiat commande et regarde.
const testButton=()=>parts.find(p=>['smallButton','button'].includes(p.type))||parts.find(p=>p.type==='touchPad')
const testLED=()=>parts.find(p=>p.type==='led')
