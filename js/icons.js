// Tracés à l'échelle de 24 unités.
const icons = {
 phone:'M8 2.5h8q1.5 0 1.5 1.5v16q0 1.5-1.5 1.5H8q-1.5 0-1.5-1.5V4q0-1.5 1.5-1.5ZM11 18.5h2',
 mesh:'M5 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4M19 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4M19 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6.4 6.4l4.2 4.2M17.2 8l-3.5 2.7M10.7 13.6l-3.5 3.8M13.6 13.3l3.8 3.4',
 power:'M12 3v8M7 6a8 8 0 1 0 10 0',
 bell:'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
 link:'M9.5 14.5l5-5M11 7l2-2a4 4 0 0 1 6 6l-2 2M13 17l-2 2a4 4 0 0 1-6-6l2-2',
 move:'M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4',
 wifi:'M2 9q10-9 20 0M5.5 13q6.5-6 13 0M9 16.5q3-2.5 6 0M12 20v.01',
 eye:'M2 12q10-14 20 0-10 14-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 pen:'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',
 folder:'M3 18V6a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
 save:'M6 17a5 5 0 0 1-1-10 7 7 0 0 1 13 1 5 5 0 0 1 1 9 M8 15l3 3 6-7',
 sun:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 moon:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
 play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',
 pause:'M6 4h4v16H6zM15 4h4v16h-4z',
 stop:'M5 4h14q1 0 1 1v14q0 1-1 1H5q-1 0-1-1V5q0-1 1-1Z',
 stepOver:'M4 13a8 6.5 0 0 1 14.6-3M19 4.5V10h-5.5M12 18.5h.01',
 stepInto:'M12 3v11M7.5 9.8 12 14.3l4.5-4.5M12 19.5h.01',
 stepOut:'M12 14.5V3.5M7.5 8 12 3.5 16.5 8M12 19.5h.01',
 bug:'M8 9a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0ZM8 12h8M12 12v7M4 8.5l4 2M20 8.5l-4 2M4 19.5l4-3M20 19.5l-4-3M3 14h5M16 14h5M9.5 5.3 8 3M14.5 5.3 16 3',
 step:'M5 5l10 7-10 7zM19 5v14',
 timer:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 14l3-4M10 2h4M18 7l2-2',
 download:'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 3v12m-5-5 5 5 5-5',
 down:'m6 9 6 6 6-6', left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6', up:'m6 15 6-6 6 6', side:'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1M10 4v16',
 search:'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0M15 15l6 6',
 chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 wire:'M3 3h6v6H3zM15 15h6v6h-6zM9 6h6q3 0 3 3v6M6 9v6q0 3 3 3h1',
 schema:'M2 12h5m10 0h5M7 8h10v8H7zM12 3v5m0 8v5',
 code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
 cursor:'M4 3l16 9-7 1 4 6-3 2-4-7-4 5Z',
 hand:'M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7q0 7-7 7-4 0-6-4l-3-5q0-3 2-2l2 2',
 undo:'M9 5l-6 6 6 6M4 11h10q7 0 7 8',
 redo:'M15 5l6 6-6 6m5-6H10q-7 0-7 8',
 grid:'M4 4h.3M12 4h.3M20 4h.3M4 12h.3M12 12h.3M20 12h.3M4 20h.3M12 20h.3M20 20h.3',
 magnet:'m4 10 7-7 4 4-7 7a2 2 0 0 0 3 3l7-7 4 4-7 7A8 8 0 0 1 4 10ZM8 6l4 4m3 3 4 4',
 minus:'M5 12h14', plus:'M5 12h14M12 5v14', fit:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M9 9h6v6H9z',
 serial:'M4 6l6 6-6 6m9 0h7', wave:'M2 12h5l3-9 4 18 3-9h5',
 book:'M4 4v16m5-16v16m5-15 6 14',
 share:'M12 15V3M8 7l4-4 4 4M8 10H5v11h14V10h-3',
 addHome:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM12 8v8M8 12h8',
 more:'M5 12h.01M12 12h.01M19 12h.01',
 close:'M6 6l12 12M6 18 18 6', check:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
 rotate:'M4 4v6h6M4 10a8 8 0 1 1 1 7',
 trash:'M3 6h18M10 3h4M6 6l1 15h10l1-15M10 10v7m4-7v7',
 box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 expand:'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',
 bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
 enclose:'M3 3h3m3 0h2m3 0h2m3 0h2v3m0 3v2m0 3v2m0 3v2h-3m-3 0h-2m-3 0H9m-3 0H3v-3m0-3v-2m0-3v-2m0-3V3M8.5 8.5h7v7h-7z',
 touch:'M2 2h3m3 0h2m3 0h2v3m0 3v2M2 5v2m0 3v2m0 3v2h3m3 0h2M10 10h11v11H10z'
}
function icon(name){
 return `<svg aria-hidden="true" class="i ${name}" viewBox="0 0 24 24" fill="${['play','stop','pause'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-width="${name==='grid'?3:1.8}" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[name]}"/></svg>`
}
// Un libellé peut venir d'un fichier reçu : il ne doit jamais sortir de son attribut. Les entités déjà écrites restent intactes.
const attrText=v=>String(v).replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function button(id,label,symbol,caption='',css=''){
 return `<button id="${attrText(id)}" title="${attrText(label)}" aria-label="${attrText(label)}" class="${attrText(css)}">${symbol?icon(symbol):''}${caption?'<span>'+caption+'</span>':''}</button>`
}
const $=id=>document.getElementById(id)
