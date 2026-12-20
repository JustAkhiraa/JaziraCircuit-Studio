// PWM matériel des ESP32 en C++ (cœur Arduino 3) : ledcAttach, ledcWrite, ledcWriteTone, analogWriteResolution…
// Le rapport cyclique est exact. Les courbes gardent la fréquence d'affichage réglée dans les paramètres physiques.
const ledcNotes=[4186,4435,4699,4978,5274,5588,5920,6272,6645,7040,7459,7902]
const ledcConstants=Object.fromEntries('NOTE_C NOTE_Cs NOTE_D NOTE_Eb NOTE_E NOTE_F NOTE_Fs NOTE_G NOTE_Gs NOTE_A NOTE_Bb NOTE_B'.split(' ').map((k,i)=>[k,i]))
const ledcBoards=/^(?:esp|esp38|s2|s2m|s3|s3cam|s31|c\d+|h\d+|p4|x3|xC\d)$/
// Compteur de 14 bits sur S2, S3, C2 et C3, de 20 bits sur les autres.
const ledcBits=model=>/^(?:s2|s2m|s3|s3cam|c2|c3|x3|xC3)$/.test(model)?14:20
function ledcCall(op,args,vm){
 const model=vm.model||'esp';let [pin,a,b]=args;const own=vm.ledc??=new Map()
 if(op==='analogWriteResolution'||op==='analogWriteFrequency'||op==='analogWriteFreq'){
  if(/^(?:uno|nano|mega|tiny)$/.test(model))throw Error(op+'() n’existe pas sur cette carte : analogWrite() y va de 0 à 255.')
  const v=args.length>1?a:pin
  if(op==='analogWriteResolution'){if(!(v>=1&&v<=20))throw Error('analogWriteResolution() accepte 1 à 20 bits.');vm.pwmBits=v|0}
  return 0
 }
 if(!ledcBoards.test(model))throw Error(op+'() est propre aux cartes ESP32. Utilise analogWrite().')
 if(op==='ledcSetup'||op==='ledcAttachPin'||op==='ledcDetachPin')throw Error(op+'() a disparu du cœur ESP32 version 3. Écris ledcAttach(broche, fréquence, bits), puis ledcWrite(broche, valeur).')
 if(op==='ledcAttach'||op==='ledcAttachChannel'){
  if(!(a>0)||!(b>=1)||b>ledcBits(model)||a*2**b>80e6)throw Error('Réglage PWM impossible : '+a+' Hz sur '+b+' bits. Fréquence × 2^bits ne doit pas dépasser 80 MHz, avec '+ledcBits(model)+' bits au plus.')
  own.set(pin,{hz:a,bits:b,duty:0,invert:false});vm.call('pinMode',[pin,1]);ledcApply(vm,pin);return 1
 }
 const s=own.get(pin)
 if(!s)throw Error(op+'() : la broche '+pin+' n’est pas prête. Ajoute ledcAttach('+pin+', 5000, 8) dans setup().')
 const max=2**s.bits-1
 switch(op){
  case 'ledcWrite':s.duty=Math.max(0,Math.min(max+1,a|0));vm.tones?.delete(pin);ledcApply(vm,pin);return 1
  case 'ledcRead':return s.duty
  case 'ledcReadFreq':return s.duty?s.hz:0
  case 'ledcChangeFrequency':if(!(a>0)||a*2**b>80e6)throw Error('Fréquence PWM impossible : '+a+' Hz sur '+b+' bits.');s.hz=a;s.bits=b;ledcApply(vm,pin);return a
  case 'ledcOutputInvert':s.invert=!!a;ledcApply(vm,pin);return 1
  case 'ledcWriteNote':a=ledcNotes[a]/2**(8-b);if(!(a>0))throw Error('ledcWriteNote() attend une note et une octave de 0 à 8.')
  case 'ledcWriteTone': // Rapport de moitié sur 10 bits ; 0 Hz se tait.
   if(!a){s.duty=0;vm.call('noTone',[pin]);return 0}
   s.hz=Math.round(a);s.bits=10;s.duty=511;vm.call('tone',[pin,a]);return s.hz
  case 'ledcDetach':own.delete(pin);vm.call('noTone',[pin]);vm.call('digitalWrite',[pin,0]);return 1
 }
 throw Error(op+'() n’est pas encore simulée. Change la valeur petit à petit avec ledcWrite().')
}
function ledcApply(vm,pin){
 const s=vm.ledc.get(pin),max=2**s.bits-1
 // La dernière valeur donne une sortie toujours haute, comme dans le cœur Arduino.
 const part=s.duty>=max&&max>1?1:s.duty/(max+1)
 vm.call('pulseDuty',[pin,s.hz,s.invert?1-part:part,1])
}
