// Crochets : un fichier ajoute sa part à une étape de l'appli, sans réécrire la fonction d'un autre fichier.
// L’ordre d’ajout est l’ordre de passage. tests/proprete.cjs refuse une étape absente de cette liste.
const hookSteps={
 decorate:'le montage vient d’être dessiné : poser ses repères par-dessus',
 render:'tout l’écran vient d’être dessiné',
 view:'le zoom ou la position du montage a changé',
 run:'l’utilisateur touche « Démarrer » ou « Arrêter »',
 start:'une simulation commence : préparer son enregistrement',
 sample:'une mesure vient d’être relevée ; reçoit les valeurs',
 fine:'répondre vrai si la simulation doit avancer par petits pas',
 stopped:'le débogueur vient d’arrêter une carte ; reçoit la carte',
 failure:'le programme ou le circuit s’est arrêté sur une erreur ; reçoit l’erreur',
 lan:'le réseau simulé vient de naître ; le reçoit'
}
const hooks=Object.fromEntries(Object.keys(hookSteps).map(step=>[step,[]]))
function onStep(step,fn){hooks[step].push(fn)}
function runStep(step,...args){for(const fn of hooks[step])fn(...args)}
// Une question posée aux autres fichiers : vrai dès que l'un répond oui.
const askStep=(step,...args)=>hooks[step].some(fn=>fn(...args))
