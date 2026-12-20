// Outil facultatif pour construire les exemples à partir des croquis de exemples/uno.
import {execFileSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync,renameSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('..',import.meta.url))
const mac='/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli'
const cli=process.env.ARDUINO_CLI||(existsSync(mac)?mac:'arduino-cli')
const build=mkdtempSync(join(tmpdir(),'ocs-uno-'))
const images={}
try{
 for(const id of ['blink','rouge','bouton','inverse','suite','de','diagonale']){
  const dir=join(build,id)
  execFileSync(cli,['compile','--fqbn','arduino:avr:uno','--build-path',dir,join(root,'exemples','uno',id)],{stdio:'inherit'})
  images[id]=readFileSync(join(dir,id+'.ino.hex'),'utf8')
 }
 execFileSync(process.execPath,[join(root,'tests','avr.cjs'),build],{stdio:'inherit'})
 const target=join(root,'js','firmwares-locaux.js')
 writeFileSync(target+'.tmp','const localAvrFiles='+JSON.stringify(images)+'\n')
 renameSync(target+'.tmp',target)
 console.log('Ouvre Exemples-Uno.html et choisis le mode Programme compilé.')
}finally{
 rmSync(build,{recursive:true,force:true})
}
