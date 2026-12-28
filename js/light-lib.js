// Lumières en C++ : FastLED (rubans et modules RVB), LedControl et MD_MAX72XX (matrices MAX7219).
// Les calculs de couleur suivent FastLED 3.10 : mêmes arrondis sur huit bits, mêmes couleurs nommées, mêmes palettes.
const low8=v=>v&255,scale8=(v,s)=>low8(v)*(1+low8(s))>>8,scaleVideo=(v,s)=>(low8(v)*low8(s)>>8)+(low8(v)&&low8(s)?1:0)
const scale16=(v,s)=>Math.floor((v&65535)*(1+(s&65535))/65536),clamp8=v=>Math.max(0,Math.min(255,v))
// Mélange de deux octets : calcul sur 32 bits, ou sur 16 bits pour les petites cartes AVR, comme la bibliothèque.
const blend8=(a,b,n,small)=>small?((a<<8|b)+b*n-a*n+128&65535)>>8:Math.floor((a*65536+(b-a)*n*257+32768)/65536)&255
const smallChip=vm=>['uno','nano','mega','tiny','latte','delta'].includes(vm?.model)
const fastNames=Object.fromEntries('AliceBlueF0F8FF Amethyst9966CC AntiqueWhiteFAEBD7 Aqua00FFFF Aquamarine7FFFD4 AzureF0FFFF BeigeF5F5DC BisqueFFE4C4 Black000000 BlanchedAlmondFFEBCD Blue0000FF BlueViolet8A2BE2 BrownA52A2A BurlyWoodDEB887 CadetBlue5F9EA0 Chartreuse7FFF00 ChocolateD2691E CoralFF7F50 CornflowerBlue6495ED CornsilkFFF8DC CrimsonDC143C Cyan00FFFF DarkBlue00008B DarkCyan008B8B DarkGoldenrodB8860B DarkGrayA9A9A9 DarkGreyA9A9A9 DarkGreen006400 DarkKhakiBDB76B DarkMagenta8B008B DarkOliveGreen556B2F DarkOrangeFF8C00 DarkOrchid9932CC DarkRed8B0000 DarkSalmonE9967A DarkSeaGreen8FBC8F DarkSlateBlue483D8B DarkSlateGray2F4F4F DarkSlateGrey2F4F4F DarkTurquoise00CED1 DarkViolet9400D3 DeepPinkFF1493 DeepSkyBlue00BFFF DimGray696969 DimGrey696969 DodgerBlue1E90FF FireBrickB22222 FloralWhiteFFFAF0 ForestGreen228B22 FuchsiaFF00FF GainsboroDCDCDC GhostWhiteF8F8FF GoldFFD700 GoldenrodDAA520 Gray808080 Grey808080 Green008000 GreenYellowADFF2F HoneydewF0FFF0 HotPinkFF69B4 IndianRedCD5C5C Indigo4B0082 IvoryFFFFF0 KhakiF0E68C LavenderE6E6FA LavenderBlushFFF0F5 LawnGreen7CFC00 LemonChiffonFFFACD LightBlueADD8E6 LightCoralF08080 LightCyanE0FFFF LightGoldenrodYellowFAFAD2 LightGreen90EE90 LightGreyD3D3D3 LightPinkFFB6C1 LightSalmonFFA07A LightSeaGreen20B2AA LightSkyBlue87CEFA LightSlateGray778899 LightSlateGrey778899 LightSteelBlueB0C4DE LightYellowFFFFE0 Lime00FF00 LimeGreen32CD32 LinenFAF0E6 MagentaFF00FF Maroon800000 MediumAquamarine66CDAA MediumBlue0000CD MediumOrchidBA55D3 MediumPurple9370DB MediumSeaGreen3CB371 MediumSlateBlue7B68EE MediumSpringGreen00FA9A MediumTurquoise48D1CC MediumVioletRedC71585 MidnightBlue191970 MintCreamF5FFFA MistyRoseFFE4E1 MoccasinFFE4B5 NavajoWhiteFFDEAD Navy000080 OldLaceFDF5E6 Olive808000 OliveDrab6B8E23 OrangeFFA500 OrangeRedFF4500 OrchidDA70D6 PaleGoldenrodEEE8AA PaleGreen98FB98 PaleTurquoiseAFEEEE PaleVioletRedDB7093 PapayaWhipFFEFD5 PeachPuffFFDAB9 PeruCD853F PinkFFC0CB PlaidCC5533 PlumDDA0DD PowderBlueB0E0E6 Purple800080 RedFF0000 RosyBrownBC8F8F RoyalBlue4169E1 SaddleBrown8B4513 SalmonFA8072 SandyBrownF4A460 SeaGreen2E8B57 SeashellFFF5EE SiennaA0522D SilverC0C0C0 SkyBlue87CEEB SlateBlue6A5ACD SlateGray708090 SlateGrey708090 SnowFFFAFA SpringGreen00FF7F SteelBlue4682B4 TanD2B48C Teal008080 ThistleD8BFD8 TomatoFF6347 Turquoise40E0D0 VioletEE82EE WheatF5DEB3 WhiteFFFFFF WhiteSmokeF5F5F5 YellowFFFF00 YellowGreen9ACD32 FairyLightFFE42D FairyLightNCCFF9D2A VioletRedD02090'.split(' ').map(s=>[s.slice(0,-6),parseInt(s.slice(-6),16)]))
const ledRgb=(r,g,b)=>({$:'CRGB',r:low8(r),g:low8(g),b:low8(b)}),rgbOf=n=>ledRgb(n>>>16,n>>>8,n)
const toRgb=v=>v?.get&&!v.$?toRgb(v.get()):v?.$==='CRGB'?v:v?.$==='CHSV'?hsvRainbow(v):Array.isArray(v)?toRgb(v[0]):rgbOf(Number(v)||0)
// Arc-en-ciel de FastLED : huit parts égales pour l'œil, avec un vrai jaune et un vrai orange.
function hsvRainbow({h,s,v}){
 const step=(h&31)<<3,third=scale8(step,85),two=scale8(step,170);let c
 switch(h>>5){
  case 0:c=[255-third,third,0];break
  case 1:c=[171,85+third,0];break
  case 2:c=[171-two,170+third,0];break
  case 3:c=[0,255-third,third];break
  case 4:c=[0,171-two,85+two];break
  case 5:c=[third,0,255-third];break
  case 6:c=[85+third,0,171-third];break
  default:c=[170+third,0,85-third]
 }
 if(s!==255){if(!s)c=[255,255,255];else{let low=255-s;low=scaleVideo(low,low);c=c.map(x=>scale8(x,255-low)+low)}}
 if(v!==255){v=scaleVideo(v,v);c=v?c.map(x=>scale8(x,v)):[0,0,0]}
 return ledRgb(...c)
}
const rgbSet=(o,c)=>{o.r=low8(c.r);o.g=low8(c.g);o.b=low8(c.b);return o}
const rgbMap=(o,f)=>rgbSet(o,{r:f(o.r),g:f(o.g),b:f(o.b)})
const rgbPair=f=>(a,b)=>{const x=toRgb(b);return ledRgb(f(a.r,x.r),f(a.g,x.g),f(a.b,x.b))}
const byNumber=v=>typeof v==='number'
const rgbWork={'+':rgbPair((x,y)=>Math.min(255,x+y)),'-':rgbPair((x,y)=>Math.max(0,x-y)),'|':(a,b)=>byNumber(b)&&b<256?rgbPair(Math.max)(a,ledRgb(b,b,b)):rgbPair(Math.max)(a,b),'&':(a,b)=>byNumber(b)&&b<256?rgbPair(Math.min)(a,ledRgb(b,b,b)):rgbPair(Math.min)(a,b),
 '*':(a,n)=>ledRgb(...[a.r,a.g,a.b].map(x=>Math.min(255,x*n))),'/':(a,n)=>ledRgb(...[a.r,a.g,a.b].map(x=>Math.trunc(x/n))),'%':(a,n)=>ledRgb(...[a.r,a.g,a.b].map(x=>scaleVideo(x,n))),'>>':(a,n)=>ledRgb(a.r>>n,a.g>>n,a.b>>n),'<<':(a,n)=>ledRgb(...[a.r,a.g,a.b].map(x=>Math.min(255,x<<n)))}
const sameRgb=(a,b)=>{const x=toRgb(b);return a.r===x.r&&a.g===x.g&&a.b===x.b}
const rgbLuma=o=>scale8(o.r,54)+scale8(o.g,183)+scale8(o.b,18)
const crgbStruct=()=>({name:'CRGB',fields:['r','g','b'].map(name=>({name,type:byte8})),alias:{red:'r',green:'g',blue:'b'},ctors:[],consts:fastNames,
 methods:new Map([...natives({
  setRGB:(o,[r,g,b])=>rgbSet(o,{r,g,b}),setHSV:(o,[h,s,v])=>rgbSet(o,hsvRainbow({h:low8(h),s:low8(s),v:low8(v)})),setHue:(o,[h])=>rgbSet(o,hsvRainbow({h:low8(h),s:255,v:255})),setColorCode:(o,[n])=>rgbSet(o,rgbOf(n)),
  nscale8:(o,[n])=>n?.$?rgbSet(o,{r:scale8(o.r,n.r),g:scale8(o.g,n.g),b:scale8(o.b,n.b)}):rgbMap(o,x=>scale8(x,n)),nscale8_video:(o,[n])=>rgbMap(o,x=>scaleVideo(x,n)),
  fadeToBlackBy:(o,[n])=>rgbMap(o,x=>scale8(x,255-n)),fadeLightBy:(o,[n])=>rgbMap(o,x=>scaleVideo(x,255-n)),addToRGB:(o,[n])=>rgbMap(o,x=>Math.min(255,x+n)),subtractFromRGB:(o,[n])=>rgbMap(o,x=>Math.max(0,x-n)),
  maximizeBrightness:(o,[n=255])=>{const top=Math.max(o.r,o.g,o.b)||1;return rgbMap(o,x=>x*Math.trunc(n*256/top)>>8)},lerp8:(o,[b,n],ts,vm)=>rgbBlend(o,toRgb(b),n,smallChip(vm))},kitObj('CRGB')),
  ...natives({getLuma:rgbLuma,getAverageLight:o=>scale8(o.r,85)+scale8(o.g,85)+scale8(o.b,85)},byte8)]),
 native:{name:'CRGB',make:v=>v.length>=3?ledRgb(...v):v.length?{...toRgb(v[0])}:ledRgb(0,0,0),from:true,
  ops:{...Object.fromEntries(Object.entries(rgbWork).flatMap(([k,f])=>[[k,{t:kitObj('CRGB'),f:(a,b)=>f(toRgb(a),b)}],[k+'=',{t:kitObj('CRGB'),f:(a,b)=>rgbSet(a,f(a,b))}]])),'==':{t:cppTypes.bool,f:(a,b)=>+sameRgb(a,b)},'!=':{t:cppTypes.bool,f:(a,b)=>+!sameRgb(a,b)},bool:{f:o=>+!!(o.r||o.g||o.b)}}}})
const chsvStruct=()=>({name:'CHSV',fields:['h','s','v'].map(name=>({name,type:byte8})),alias:{hue:'h',sat:'s',saturation:'s',val:'v',value:'v'},ctors:[],methods:new Map(natives({setHSV:(o,[h,s,v])=>Object.assign(o,{h:low8(h),s:low8(s),v:low8(v)})},kitObj('CHSV'))),
 native:{name:'CHSV',make:v=>v[0]?.$==='CHSV'?{...v[0]}:{$:'CHSV',h:low8(v[0]||0),s:low8(v[1]||0),v:low8(v[2]||0)}}})
const rgbBlend=(a,b,n,small)=>ledRgb(blend8(a.r,b.r,n,small),blend8(a.g,b.g,n,small),blend8(a.b,b.b,n,small))

// ── Palettes de 16 couleurs ────────────────────────────────────────────
const palText={Cloud:'Blue DarkBlue DarkBlue DarkBlue DarkBlue DarkBlue DarkBlue DarkBlue Blue DarkBlue SkyBlue SkyBlue LightBlue White LightBlue SkyBlue',
 Lava:'Black Maroon Black Maroon DarkRed DarkRed Maroon DarkRed DarkRed DarkRed Red Orange White Orange Red DarkRed',Ocean:'MidnightBlue DarkBlue MidnightBlue Navy DarkBlue MediumBlue SeaGreen Teal CadetBlue Blue DarkCyan CornflowerBlue Aquamarine SeaGreen Aqua LightSkyBlue',
 Forest:'DarkGreen DarkGreen DarkOliveGreen DarkGreen Green ForestGreen OliveDrab Green SeaGreen MediumAquamarine LimeGreen YellowGreen LightGreen LawnGreen MediumAquamarine ForestGreen',
 Rainbow:'FF0000 D52A00 AB5500 AB7F00 ABAB00 56D500 00FF00 00D52A 00AB55 0056AA 0000FF 2A00D5 5500AB 7F0081 AB0055 D5002B',RainbowStripe:'FF0000 000000 AB5500 000000 ABAB00 000000 00FF00 000000 00AB55 000000 0000FF 000000 5500AB 000000 AB0055 000000',
 Party:'5500AB 84007C B5004B E5001B E81700 B84700 AB7700 ABAB00 AB5500 DD2200 F2000E C2003E 8F0071 5F00A1 2F00D0 0007F9',Heat:'000000 330000 660000 990000 CC0000 FF0000 FF3300 FF6600 FF9900 FFCC00 FFFF00 FFFF33 FFFF66 FFFF99 FFFFCC FFFFFF'}
const palettes=Object.fromEntries(Object.entries(palText).map(([k,s])=>[k+'Colors_p',s.split(' ').map(c=>c in fastNames?fastNames[c]:parseInt(c,16))]));palettes.RainbowStripesColors_p=palettes.RainbowStripeColors_p
const ready16=new Set(Object.values(palettes)) // Un dégradé de quatre étapes compte aussi seize nombres.
// Dégradé entre deux places, bornes comprises.
function rgbGradient(list,from,a,to,b){
 if(to<from)[from,a,to,b]=[to,b,from,a]
 const far=to-from||1,part=k=>Math.trunc((b[k]-a[k])*128/far)*2,d={r:part('r'),g:part('g'),b:part('b')},x={r:a.r<<8,g:a.g<<8,b:a.b<<8}
 for(let i=from;i<=to&&i<list.length;i++){rgbSet(list[i],{r:x.r>>8,g:x.g>>8,b:x.b>>8});for(const k in x)x[k]=x[k]+d[k]&65535}
 return list
}
const palNew=()=>Array.from({length:16},()=>ledRgb(0,0,0))
function palFill(colors){const e=palNew();colors.forEach((c,k)=>{if(k)rgbGradient(e,Math.trunc((k-1)*16/(colors.length-1)),colors[k-1],k===colors.length-1?15:Math.trunc(k*16/(colors.length-1)),c)});return e}
// Table « place, rouge, vert, bleu » de DEFINE_GRADIENT_PALETTE.
function palGradient(list){
 const stops=[];for(let k=0;k+3<list.length;k+=4){stops.push([list[k],ledRgb(...list.slice(k+1,k+4))]);if(list[k]===255)break}
 const e=palNew();let last=0
 for(let k=1;k<stops.length;k++){let a=stops[k-1][0]>>4,b=stops[k][0]>>4;if(stops.length<16){if(a<=last&&last<15){a=last+1;if(b<a)b=a}last=b}if(k===1)a=0;rgbGradient(e,a,stops[k-1][1],b,stops[k][1])}
 return e
}
const palOf=v=>v?.get&&!v.$?palOf(v.get()):v?.$==='CRGBPalette16'?v.entries:Array.isArray(v)&&typeof v[0]!=='number'?v:Array.isArray(v)?ready16.has(v)?v.map(rgbOf):palGradient(v):palNew()
function palMake(v){
 let e=palNew()
 if(v.length===1&&(Array.isArray(v[0])||v[0]?.$==='CRGBPalette16'))e=palOf(v[0]).map(c=>({...toRgb(c)}))
 else if(v.length===1)e=palNew().map(()=>({...toRgb(v[0])}))
 else if(v.length>=2&&v.length<=4)e=palFill(v.map(toRgb))
 else if(v.length>=16)e=v.slice(0,16).map(c=>({...toRgb(c)}))
 return {$:'CRGBPalette16',entries:e}
}
const palStruct=()=>({name:'CRGBPalette16',fields:[{name:'entries',type:{k:'arr',of:kitObj('CRGB'),n:kitNum(16)}}],ctors:[],methods:new Map(),
 native:{name:'CRGBPalette16',make:palMake,from:true,ops:{'[]':{t:kitObj('CRGB'),f:(o,k)=>o.entries[k&15]},'==':{t:cppTypes.bool,f:(a,b)=>+a.entries.every((c,k)=>sameRgb(c,b.entries[k]))}}}})
function palColor(pal,at,light=255,mix=1){
 const e=palOf(pal);at=low8(at);if(mix===2)at=Math.trunc(at*239/255)
 const k=at>>4,n=at&15;let a=toRgb(e[k]);a=[a.r,a.g,a.b]
 if(n&&mix){const b=toRgb(e[k+1&15]),f=n<<4;a=[b.r,b.g,b.b].map((x,j)=>low8(scale8(a[j],255-f)+scale8(x,f)))}
 light=low8(light);return light===255?ledRgb(...a):light?ledRgb(...a.map(x=>scale8(x,light+1))):ledRgb(0,0,0)
}

// ── Ondes, hasard et tempo ─────────────────────────────────────────────
const sine8=[0,49,49,41,90,27,117,10],sineBase=[0,6393,12539,18204,23170,27245,30273,32137],sineSlope=[49,48,44,38,31,23,14,4]
function sin8(t){t=low8(t);let o=t&64?255-t:t;o&=63;let n=o&15;if(t&64)n++;const k=(o>>4)*2,y=(sine8[k+1]*n>>4)+sine8[k];return low8(128+(t&128?-y:y))}
function sin16(t){t&=65535;let o=(t&0x3fff)>>3;if(t&0x4000)o=2047-o;const k=o>>8,y=sineSlope[k]*(low8(o)>>1)+sineBase[k];return t&0x8000?-y:y}
const ease8=i=>{i=low8(i);const j=i&128?255-i:i,q=low8(scale8(j,j)<<1);return i&128?255-q:q},easeCubic=i=>{i=low8(i);const a=scale8(i,i);return clamp8(3*a-2*scale8(a,i))},tri8=i=>{i=low8(i);return low8((i&128?255-i:i)<<1)}
const beat88=(vm,bpm,from=0)=>Math.floor((millisOf(vm)-from)*bpm*280/65536)&65535,beat16=(vm,bpm,from)=>beat88(vm,bpm<256?bpm*256:bpm,from)
const fastSeed=vm=>{vm.fast??={seed:1337};return vm.fast},fastRand=vm=>{const f=fastSeed(vm);return f.seed=f.seed*2053+13849&65535}
const rand8=vm=>{const n=fastRand(vm);return low8((n&255)+(n>>8))}
const ledList=v=>{v=kitBuf(v);const spot=v?.arr||v?.base?cppSpot(v):null;if(spot)return spot.base.slice(spot.at);if(v?.$==='CRGBPalette16')return v.entries;if(!Array.isArray(v))throw Error('Cette fonction attend le tableau des LED, par exemple leds.');return v}
const eachLed=(v,n,f)=>{const l=ledList(v);for(let k=0;k<Math.min(n,l.length);k++)f(l[k],k,l)}
const oct='uint8_t'
const fastCalls={
 fill_solid:['void',(vm,[l,n,c])=>{c=toRgb(c);eachLed(l,n,o=>rgbSet(o,c))}],
 fill_rainbow:['void',(vm,[l,n,h,d=5])=>eachLed(l,n,(o,k)=>rgbSet(o,hsvRainbow({h:low8(h+k*d),s:240,v:255})))],
 // Deux écritures : (leds, début, couleur, fin, couleur) ou (leds, nombre, deux à quatre couleurs). CRGB::Red est un nombre de 32 bits.
 fill_gradient_RGB:['void',(vm,[l,a,b,c,d,e],ts)=>{const list=ledList(l),all=v=>v.map(toRgb);if(ts.length===5&&byNumber(c)&&!(ts[3].bits===32&&ts[3].un)){rgbGradient(list,a,toRgb(b),c,toRgb(d));return}const s=all([b,c,d,e].filter(x=>x!==undefined)),end=a-1;s.forEach((x,k)=>{if(k)rgbGradient(list,Math.trunc((k-1)*(s.length===2?end:a/(s.length-1))),s[k-1],k===s.length-1?end:Math.trunc(k*a/(s.length-1)),x)})}],
 fill_palette:['void',(vm,[l,n,at,step,pal,light=255,mix=1])=>eachLed(l,n,(o,k)=>rgbSet(o,palColor(pal,at+k*step,light,mix)))],
 fadeToBlackBy:['void',(vm,[l,n,f])=>eachLed(l,n,o=>rgbMap(o,x=>scale8(x,255-f)))],fade_raw:['void',(vm,a)=>fastCalls.fadeToBlackBy[1](vm,a)],nscale8:['void',(vm,[l,n,f])=>eachLed(l,n,o=>rgbMap(o,x=>scale8(x,f)))],
 nscale8_video:['void',(vm,[l,n,f])=>eachLed(l,n,o=>rgbMap(o,x=>scaleVideo(x,f)))],fadeLightBy:['void',(vm,[l,n,f])=>eachLed(l,n,o=>rgbMap(o,x=>scaleVideo(x,255-f)))],fade_video:['void',(vm,a)=>fastCalls.fadeLightBy[1](vm,a)],
 blur1d:['void',(vm,[l,n,f])=>{let left=ledRgb(0,0,0);eachLed(l,n,(o,k,all)=>{const part=rgbMap({...o},x=>scale8(x,f>>1));rgbMap(o,x=>scale8(x,255-f));rgbSet(o,rgbWork['+'](o,left));if(k)rgbSet(all[k-1],rgbWork['+'](all[k-1],part));left=part})}],
 blend:[kitObj('CRGB'),(vm,[a,b,n])=>rgbBlend(toRgb(a),toRgb(b),n,smallChip(vm))],nblend:[kitObj('CRGB'),(vm,[a,b,n,m])=>{if(m!==undefined){const x=ledList(b);eachLed(a,n,(o,k)=>rgbSet(o,rgbBlend(o,toRgb(x[k]),m,smallChip(vm))));return ledRgb(0,0,0)}const o=toRgb(a);return rgbSet(o,rgbBlend(o,toRgb(b),n,smallChip(vm)))}],
 HeatColor:[kitObj('CRGB'),(vm,[t])=>{const x=scaleVideo(t,191),up=low8((x&63)<<2);return x&128?ledRgb(255,255,up):x&64?ledRgb(255,up,0):ledRgb(up,0,0)}],
 ColorFromPalette:[kitObj('CRGB'),(vm,[p,k,l=255,m=1])=>palColor(p,k,l,m)],
 nblendPaletteTowardPalette:['void',(vm,[a,b,most=24])=>{const x=palOf(a),y=palOf(b).map(toRgb);let done=0;for(let k=0;k<48&&done<most;k++){const o=x[Math.trunc(k/3)],f='rgb'[k%3],to=y[Math.trunc(k/3)][f];if(o[f]===to)continue;if(o[f]<to){o[f]++;done++}else{o[f]--;done++;if(o[f]>to)o[f]--}}}],
 hsv2rgb_rainbow:['void',(vm,[h,o])=>{rgbSet(toRgb(o),hsvRainbow(h.$?h:h.get()))}],
 sin8:[oct,(vm,[t])=>sin8(t)],cos8:[oct,(vm,[t])=>sin8(t+64)],sin16:['int16_t',(vm,[t])=>sin16(t)],cos16:['int16_t',(vm,[t])=>sin16(t+16384)],triwave8:[oct,(vm,[i])=>tri8(i)],quadwave8:[oct,(vm,[i])=>ease8(tri8(i))],cubicwave8:[oct,(vm,[i])=>easeCubic(tri8(i))],ease8InOutQuad:[oct,(vm,[i])=>ease8(i)],ease8InOutCubic:[oct,(vm,[i])=>easeCubic(i)],
 beat88:['uint16_t',(vm,[b,f])=>beat88(vm,b,f)],beat16:['uint16_t',(vm,[b,f])=>beat16(vm,b,f)],beat8:[oct,(vm,[b,f])=>beat16(vm,b,f)>>8],
 beatsin8:[oct,(vm,[b,lo=0,hi=255,from=0,turn=0])=>low8(lo+scale8(sin8((beat16(vm,b,from)>>8)+turn),hi-lo))],beatsin16:['uint16_t',(vm,[b,lo=0,hi=65535,from=0,turn=0])=>lo+scale16(sin16(beat16(vm,b,from)+turn)+32768,hi-lo)&65535],beatsin88:['uint16_t',(vm,[b,lo=0,hi=65535,from=0,turn=0])=>lo+scale16(sin16(beat88(vm,b,from)+turn)+32768,hi-lo)&65535],
 random8:[oct,(vm,[a,b])=>{const n=rand8(vm);return a===undefined?n:b===undefined?low8(n*a>>8):low8((n*low8(b-a)>>8)+a)}],random16:['uint16_t',(vm,[a,b])=>{const n=fastRand(vm);return a===undefined?n:b===undefined?Math.floor(n*a/65536):Math.floor(n*(b-a&65535)/65536)+a&65535}],
 random8_add_entropy:['void',(vm,[n])=>{const f=fastSeed(vm);f.seed=f.seed+n&65535}],random16_add_entropy:['void',(vm,[n])=>{const f=fastSeed(vm);f.seed=f.seed+n&65535}],random16_set_seed:['void',(vm,[n])=>{fastSeed(vm).seed=n&65535}],random8_set_seed:['void',(vm,[n])=>{fastSeed(vm).seed=n&65535}],
 scale8:[oct,(vm,[v,s])=>scale8(v,s)],scale8_video:[oct,(vm,[v,s])=>scaleVideo(v,s)],scale16:['uint16_t',(vm,[v,s])=>scale16(v,s)],qadd8:[oct,(vm,[a,b])=>Math.min(255,low8(a)+low8(b))],qsub8:[oct,(vm,[a,b])=>Math.max(0,low8(a)-low8(b))],qmul8:[oct,(vm,[a,b])=>Math.min(255,low8(a)*low8(b))],add8:[oct,(vm,[a,b])=>low8(a+b)],sub8:[oct,(vm,[a,b])=>low8(a-b)],avg8:[oct,(vm,[a,b])=>low8(a)+low8(b)>>1],abs8:[oct,(vm,[a])=>Math.abs(a<<24>>24)],mod8:[oct,(vm,[a,b])=>low8(a)%low8(b)],
 lerp8by8:[oct,(vm,[a,b,f])=>b>a?a+scale8(b-a,f):a-scale8(a-b,f)],map8:[oct,(vm,[v,a,b])=>low8(a+scale8(v,b-a))],dim8_raw:[oct,(vm,[v])=>scale8(v,v)],dim8_video:[oct,(vm,[v])=>scaleVideo(v,v)],brighten8_raw:[oct,(vm,[v])=>255-scale8(255-v,255-v)],sqrt16:[oct,(vm,[v])=>Math.floor(Math.sqrt(v&65535))],
 jzEvery:['bool',(vm,[id,n,unit])=>{const f=fastSeed(vm).every??=new Map(),now=millisOf(vm),at=Math.trunc(unit===4?now/36e5:unit===3?now/6e4:unit===2?now/1000:now),last=f.get(id);if(last===undefined){f.set(id,at);return 0}if(at-last<n)return 0;f.set(id,at);return 1}]}
const fastInt={uint8_t:byte8,uint16_t:{k:'int',bits:16,un:1},int16_t:{k:'int',bits:16,un:0}}
for(const v of Object.values(fastCalls))v[0]=fastInt[v[0]]||v[0]
fastCalls.beat8[1]=(vm,[b,f])=>beat16(vm,b,f)>>8

// ── FastLED ────────────────────────────────────────────────────────────
// Le module lit vert, rouge, bleu. Avec un autre ordre dans addLeds<…>, les couleurs s'échangent, comme en vrai.
const fastGrb=new Set(['NEOPIXEL']),fastOther=/^(?:APA102|SK9822|DOTSTAR|WS2801|WS2803|LPD8806|LPD6803|P9813|SM16716)/
function fastAdd(s,[type,...rest]){
 if(fastOther.test(type))throw Error(type+' se branche avec une horloge en plus. Les rubans du studio n’ont qu’un fil de données : choisis WS2812B.')
 const order=typeof rest[1]==='string'?rest.splice(1,1)[0]:fastGrb.has(type)?'GRB':'RGB',[pin,leds,a,b]=rest
 if(!Number.isInteger(pin))throw Error('Écris la broche entre les chevrons : FastLED.addLeds<WS2812B, 6, GRB>(leds, 8);')
 const strip={pin,order,leds,from:b===undefined?0:a,n:b===undefined?a:b,cor:0};s.strips.push(strip);return new NetObject('CLEDController',strip)
}
function fastShow(vm,s,light=s.light){
 let time=0
 for(const t of s.strips){
  if(!t.on){t.on=true;vm.call('pinMode',[t.pin,1])}
  const all=ledList(t.leds).slice(t.from,t.from+t.n).map(c=>{const o=toRgb(c),v={R:scale8(o.r,light),G:scale8(o.g,light),B:scale8(o.b,light)},[x,y,z]=t.order;return light?[v[y],v[x],v[z]]:[0,0,0]})
  vm.luminance?.delete(t.pin);sendPixels(vm,t.pin,all,1);flushPixels(t.pin,all,vm);time+=all.length*.03+.05
 }
 s.shown=(s.shown||0)+1;const from=netClock(vm);s.fps=s.last==null?0:Math.round(1000/Math.max(1,from-s.last));s.last=from;vm.wake=Math.max(vm.wake,from+time)
}
kit.CFastLED={
 make:()=>({strips:[],light:255}),types:{addLeds:'CLEDController',getBrightness:byte8,size:'int',getFPS:'int',count:'int','[]':'CLEDController'},
 run:function*(vm,s,op,args){
  const [a]=args
  switch(op){
   case 'addLeds':return fastAdd(s,args)
   case '[]':if(!s.strips[a])throw Error('FastLED['+a+'] n’existe pas : aucun addLeds pour ce ruban.');return new NetObject('CLEDController',s.strips[a])
   case 'show':fastShow(vm,s,a);return 0
   case 'setBrightness':s.light=low8(a);return 0
   case 'getBrightness':return s.light
   case 'clear':case 'clearData':for(const t of s.strips)eachLed(ledList(t.leds).slice(t.from),t.n,o=>rgbSet(o,ledRgb(0,0,0)));if(a)fastShow(vm,s);return 0
   case 'showColor':{const c=toRgb(a),kept=s.strips.map(t=>t.leds);s.strips.forEach(t=>{t.leds=Array.from({length:t.from+t.n},()=>c)});fastShow(vm,s,args[1]);s.strips.forEach((t,k)=>{t.leds=kept[k]});return 0}
   case 'delay':fastShow(vm,s);yield* kitWait(vm,a);return 0
   case 'size':return s.strips.reduce((n,t)=>n+t.n,0)
   case 'count':return s.strips.length
   case 'getFPS':return s.fps||0
   case 'setCorrection':case 'setTemperature':case 'setDither':case 'setMaxRefreshRate':case 'setMaxPowerInVoltsAndMilliamps':case 'setMaxPowerInMilliWatts':case 'countFPS':return 0
  }
  noMethod('FastLED',op)
 }}
kit.CLEDController={make:()=>({}),types:Object.fromEntries('setCorrection setTemperature setDither setLeds'.split(' ').map(k=>[k,'CLEDController'])),run(vm,s,op,args,o){
 if(/^set(?:Correction|Temperature|Dither|Rgbw)$/.test(op))return o
 if(op==='setLeds'){s.leds=args[0];s.n=args[1];return o}
 if(op==='size')return s.n
 if(op==='showLeds'){fastShow(vm,{strips:[s],light:255},args[0]??255);return 0}
 if(op==='clearLedData'){eachLed(ledList(s.leds).slice(s.from),s.n,x=>rgbSet(x,ledRgb(0,0,0)));return 0}
 noMethod('CLEDController',op)
}}
// Une partie de la suite garde les mêmes LED : les changer change la suite. leds(9,0) la parcourt à l'envers.
function ledRange(l,from,to){const all=ledList(l),out=[];for(let k=from;from<=to?k<=to:k>=to;k+=from<=to?1:-1)if(all[k])out.push(all[k]);return out}
function ledFill(l,v){const c=Array.isArray(v)||v?.arr||v?.base?ledList(v).map(o=>({...o})):toRgb(v);l.forEach((o,k)=>{const x=Array.isArray(c)?c[k]:c;if(x)rgbSet(o,x)});return l}
function ledSuite(vm,l,op,args){const all=ledList(l);if(op==='size')return all.length;fastCalls[op][1](vm,[all,all.length,...args],[{},{},...args.map(()=>({}))]);return l}
kitConst('FastLED.h',{...palettes,NOBLEND:0,LINEARBLEND:1,LINEARBLEND_NOWRAP:2,BINARY_DITHER:1,DISABLE_DITHER:0,TypicalLEDStrip:0xffb0f0,TypicalSMD5050:0xffb0f0,TypicalPixelString:0xffe08c,Typical8mmPixel:0xffe08c,UncorrectedColor:0xffffff,UncorrectedTemperature:0xffffff,Candle:0xff9329,Tungsten40W:0xffc58f,Tungsten100W:0xffd6aa,Halogen:0xfff1e0,DirectSunlight:0xffffff,OvercastSky:0xc9e2ff,ClearBlueSky:0x409cff,
 HUE_RED:0,HUE_ORANGE:32,HUE_YELLOW:64,HUE_GREEN:96,HUE_AQUA:128,HUE_BLUE:160,HUE_PURPLE:192,HUE_PINK:224,NUM_STRIPS:1})
delete kitConsts['FastLED.h'].NUM_STRIPS
const fastPal=kitObj('CRGBPalette16')
kitMacro('FastLED.h',{FL_PROGMEM:'',GET_MILLIS:'millis',FL_PIN_CLOCKLESS_1:t=>smallChip({model:t})?3:4,FL_PIN_SPI_DATA_1:t=>t==='esp'?23:/^(?:s2|s3|x3)/.test(t)?11:1,FL_PIN_SPI_CLOCK_1:t=>t==='esp'?18:/^(?:s2|s3|x3)/.test(t)?12:2})
kitHeads['FastLED.h']={structs:{CRGB:crgbStruct,CHSV:chsvStruct,CRGBPalette16:palStruct},names:{CLEDController:'CLEDController'},globals:{FastLED:'CFastLED'},calls:fastCalls,types:{TBlendType:cppTypes.int,TProgmemRGBPalette16:fastPal,TProgmemPalette16:fastPal,CRGBSet:{k:'ptr',of:kitObj('CRGB'),set:true},CRGBPalette32:fastPal,CRGBPalette256:fastPal,fract8:byte8,accum88:fastInt.uint16_t,saccum78:fastInt.int16_t}}

// ── MAX7219 : LedControl ───────────────────────────────────────────────
// Envoi d'un octet de registre à un module de la chaîne : les autres reçoivent « ne rien faire ».
function maxSend(vm,s,frame){
 const hard=s.din==null
 vm.call('digitalWrite',[s.cs,0])
 for(const b of frame)if(hard)vm.call('SPI.transfer',[b]);else vm.call('shiftOut',[s.din,s.clk,1,b])
 vm.call('digitalWrite',[s.cs,1])
}
const maxFrame=(n,pick)=>{const out=[];for(let k=n-1;k>=0;k--)out.push(...(pick(k)||[0,0]));return out}
const ledChars={45:1,95:8,44:128,46:128,72:55,104:55,74:14,106:14,76:14,108:14,80:103,112:103,110:21,111:29},ledDigits=[126,48,109,121,51,91,95,112,127,123,119,31,13,61,79,71]
const ledChar=c=>c<16?ledDigits[c]:c>=48&&c<=57?ledDigits[c-48]:(c>=65&&c<=70||c>=97&&c<=102)?ledDigits[(c&31)+9]:({76:14,108:14,74:0,106:0})[c]??ledChars[c]??0
function controlPart(vm,s,k,reg,v){maxSend(vm,s,maxFrame(s.n,j=>j===k?[reg,v]:null))}
kit.LedControl={
 make:([din,clk,cs,n]=[])=>({din,clk,cs,n:n>0&&n<=8?n:8,dig:new Uint8Array(64)}),types:{getDeviceCount:'int'},
 born(vm,s){
  if(s.din==null)return
  for(const p of [s.din,s.clk,s.cs])vm.call('pinMode',[p,1]);vm.call('digitalWrite',[s.cs,1])
  for(let k=0;k<s.n;k++){controlPart(vm,s,k,15,0);controlPart(vm,s,k,11,7);controlPart(vm,s,k,9,0);for(let r=1;r<9;r++)controlPart(vm,s,k,r,0);controlPart(vm,s,k,12,0)}
 },
 run(vm,s,op,[k,a,b,c]){
  if(op==='getDeviceCount')return s.n
  const put=(row,v)=>{s.dig[k*8+row]=v;controlPart(vm,s,k,row+1,v)},led=(row,col,on)=>{const m=128>>col;put(row,on?s.dig[k*8+row]|m:s.dig[k*8+row]&~m)}
  if(!['shutdown','setScanLimit','setIntensity','clearDisplay','setLed','setRow','setColumn','setDigit','setChar'].includes(op))noMethod('LedControl',op)
  if(!(k>=0&&k<s.n)||op!=='shutdown'&&op!=='setIntensity'&&op!=='clearDisplay'&&!(a>=0&&a<8))return 0
  switch(op){
   case 'shutdown':controlPart(vm,s,k,12,a?0:1);break
   case 'setScanLimit':controlPart(vm,s,k,11,a);break
   case 'setIntensity':if(a>=0&&a<16)controlPart(vm,s,k,10,a);break
   case 'clearDisplay':for(let r=0;r<8;r++)put(r,0);break
   case 'setLed':if(b>=0&&b<8)led(a,b,c);break
   case 'setRow':put(a,low8(b));break
   case 'setColumn':for(let r=0;r<8;r++)led(r,a,b>>7-r&1);break
   case 'setDigit':if(b<16)put(a,ledDigits[b]|(c?128:0));break
   case 'setChar':put(a,ledChar(low8(b)>127?32:low8(b))|(c?128:0));break
  }return 0
 }}
kitHeads['LedControl.h']={names:{LedControl:'LedControl'}}

// ── MAX7219 : MD_MAX72XX ───────────────────────────────────────────────
// Le programme dessine en lignes et colonnes. Le type de module dit comment les LED sont reliées à la puce.
const maxTypes={GENERIC_HW:'cr',FC16_HW:'d',PAROLA_HW:'dc',ICSTATION_HW:'dcr',DR0CR0RR0_HW:'',DR0CR0RR1_HW:'r',DR0CR1RR0_HW:'c',DR0CR1RR1_HW:'cr',DR1CR0RR0_HW:'d',DR1CR0RR1_HW:'dr',DR1CR1RR0_HW:'dc',DR1CR1RR1_HW:'dcr'}
maxTypes.GENERIC_HW='c'
const maxKinds=Object.keys(maxTypes),maxAsk='SHUTDOWN SCANLIMIT INTENSITY TEST DECODE'.split(' '),maxTurns='TSL TSR TSU TSD TFLR TFUD TRC TINV'.split(' ')
const maxEnums={...Object.fromEntries(maxKinds.map((k,i)=>[k,i])),...Object.fromEntries(maxAsk.map((k,i)=>[k,i])),UPDATE:10,WRAPAROUND:11,OFF:0,ON:1,...Object.fromEntries(maxTurns.map((k,i)=>[k,i]))}
const maxColumns=code=>{const g=glyph5(code),w=code===32?[0,0]:[4,3,2,1,0].map(b=>g.reduce((v,row,y)=>v|(row>>b&1)<<y,0));while(w.length>1&&!w[0]&&code!==32)w.shift();while(w.length>1&&!w.at(-1)&&code!==32)w.pop();return w}
// Police fournie par le croquis : « F », version, premier et dernier caractère, hauteur, puis largeur et colonnes.
function maxFont(data){
 const l=kitBuf(data);if(!Array.isArray(l))return null
 const v=l[0]===70?l[1]:0,first=v===2?l[2]*256+l[3]:v===1?l[2]:0,last=v===2?l[4]*256+l[5]:v===1?l[3]:255,font={h:v===2?l[6]:v===1?l[4]:8,at:new Map(),max:0}
 for(let i=v===2?7:v===1?5:l[0]===70?2:0,c=first;c<=last&&i<l.length;c++){font.at.set(c,l.slice(i+1,i+1+l[i]));font.max=Math.max(font.max,l[i]);i+=l[i]+1}
 return font
}
const maxLetter=(s,c)=>s.font?s.font.at.get(c)||[]:maxColumns(c)
function maxFlush(vm,s,force){
 if(!s.update&&!force)return
 const how=maxTypes[maxKinds[s.kind]],by=how.includes('d'),dig=(k,d)=>{let v=0;for(let b=0;b<8;b++){const x=how.includes('r')?7-d:d,y=how.includes('c')?7-b:b;if(s.px[by?x:y][k*8+(by?y:x)])v|=1<<b}return v}
 for(let d=0;d<8;d++){
  const now=Array.from({length:s.n},(_,k)=>dig(k,d)),same=k=>s.sent[k]?.[d]===now[k]
  if(now.every((v,k)=>same(k)))continue
  maxSend(vm,s,maxFrame(s.n,k=>same(k)?null:[d+1,now[k]]));now.forEach((v,k)=>{(s.sent[k]??=[])[d]=v})
 }
}
const maxCol=(s,c)=>{let v=0;for(let r=0;r<8;r++)if(s.px[r][c])v|=1<<r;return v},maxPut=(s,c,v)=>{if(!(c>=0&&c<s.n*8))return false;for(let r=0;r<8;r++)s.px[r][c]=v>>r&1;return true}
kit.MD_MAX72XX={
 enums:maxEnums,types:{getFont:{k:'ptr',of:{k:'int',bits:8,un:1}},...Object.fromEntries('begin control getPoint setPoint setRow setColumn setBuffer getBuffer transform clear setFont'.split(' ').map(k=>[k,'bool']))},
 make(args=[]){const [kind,...r]=args.filter(a=>typeof a==='number'),soft=r.length>=3&&!args.some(a=>a?.net);const [din,clk,cs,n]=soft?r:[null,null,r[0],r[1]];return {kind:kind??1,din,clk,cs,n:n||1,px:Array.from({length:8},()=>new Uint8Array((n||1)*8)),sent:[],update:true,wrap:false,inFn:null,outFn:null}},
 run:function*(vm,s,op,args){
  const wide=s.n*8,[a,b,c,d]=args,all=(reg,v,from=0,to=s.n-1)=>maxSend(vm,s,maxFrame(s.n,k=>k>=from&&k<=to?[reg,v]:null)),done=v=>{maxFlush(vm,s);return v}
  const control=(from,to,what,v)=>{if(what===10){s.update=!!v;if(v)maxFlush(vm,s);return}if(what===11){s.wrap=!!v;return}const [reg,x]=[[12,v?0:1],[11,Math.min(7,v)],[10,Math.min(15,v)],[15,v?1:0],[9,v?255:0]][what]||[];if(reg)all(reg,x,from,to)}
  const move=function*(from,to,way){
   const lo=from*8,hi=to*8+7,copy=s.px.map(r=>r.slice())
   if(way<2){
    const last=way===0?hi:lo,first=way===0?lo:hi;let fill=0
    if(s.wrap)fill=maxCol(s,last);else if(s.outFn)yield* vm.flow(s.outFn,[way===0?to:from,way,maxCol(s,last)])
    for(let r=0;r<8;r++)for(let x=lo;x<=hi;x++){const q=way===0?x-1:x+1;s.px[r][x]=q<lo||q>hi?0:copy[r][q]}
    if(!s.wrap&&s.inFn)fill=(yield* vm.flow(s.inFn,[way===0?from:to,way]))||0
    maxPut(s,first,fill);return
   }
   for(let r=0;r<8;r++)for(let x=lo;x<=hi;x++){const k=x&~7,j=x&7
    s.px[r][x]=way===2?(r<7?copy[r+1][x]:s.wrap?copy[0][x]:0):way===3?(r?copy[r-1][x]:s.wrap?copy[7][x]:0):way===4?copy[r][hi-(x-lo)]:way===5?copy[7-r][x]:way===6?copy[j][k+7-r]:1-copy[r][x]}
  }
  switch(op){
   case 'begin':
    if(s.din==null)vm.call('SPI.begin',[]);else{vm.call('pinMode',[s.din,1]);vm.call('pinMode',[s.clk,1])}
    vm.call('pinMode',[s.cs,1]);vm.call('digitalWrite',[s.cs,1]);all(15,0);all(11,7);all(10,7);all(9,0);s.sent=[];maxFlush(vm,s,true);all(12,1);return true
   case 'control':if(args.length>3)control(a,b,c,d);else if(args.length>2)control(a,a,b,c);else control(0,s.n-1,a,b);return true
   case 'getDeviceCount':return s.n
   case 'getColumnCount':return wide
   case 'clear':{const [x,y]=args.length?[a,b??a]:[0,s.n-1];for(const r of s.px)r.fill(0,x*8,y*8+8);return done(true)}
   case 'getPoint':return !!s.px[a]?.[b]
   case 'setPoint':if(!(a>=0&&a<8&&b>=0&&b<wide))return false;s.px[a][b]=+!!c;return done(true)
   case 'setRow':{const [x,y,r,v]=args.length>3?args:args.length>2?[a,a,b,c]:[0,s.n-1,a,b];if(!(r>=0&&r<8))return false;for(let k=x;k<=y;k++)for(let j=0;j<8;j++)s.px[r][k*8+j]=v>>j&1;return done(true)}
   case 'getRow':{let v=0;for(let j=0;j<8;j++)if(s.px[b]?.[a*8+j])v|=1<<j;return v}
   case 'setColumn':return done(args.length>2?maxPut(s,a*8+b,c):maxPut(s,a,b))
   case 'getColumn':return maxCol(s,b===undefined?a:a*8+b)
   case 'setBuffer':{if(!(a>=0&&a<wide))return false;const l=kitBuf(c);for(let k=0;k<b;k++)maxPut(s,a-k,l[k]);return done(true)}
   case 'getBuffer':{if(!(a>=0&&a<wide))return false;const l=kitBuf(c);for(let k=0;k<b;k++)l[k]=maxCol(s,a-k);return true}
   case 'setChar':{const g=maxLetter(s,b);g.forEach((v,k)=>maxPut(s,a-k,v));return done(g.length)}
   case 'getChar':{const g=maxLetter(s,a),l=kitBuf(c);if(g.length>b)return 0;g.forEach((v,k)=>{l[k]=v});return g.length}
   case 'transform':yield* (args.length>2?move(a,b,c):args.length>1?move(a,a,b):move(0,s.n-1,a));return done(true)
   case 'update':if(!args.length)maxFlush(vm,s,true);else{s.update=!!a;if(a)maxFlush(vm,s)}return 0
   case 'wraparound':s.wrap=!!a;return 0
   case 'setShiftDataInCallback':s.inFn=a||null;return 0
   case 'setShiftDataOutCallback':s.outFn=a||null;return 0
   case 'setFont':s.fontData=a||0;s.font=a?maxFont(a):null;return true
   case 'getFont':return s.fontData??0
   case 'setModuleType':s.kind=a;s.sent=[];return done(0)
   case 'getMaxFontWidth':return s.font?.max??5
   case 'getFontHeight':return s.font?.h??8
  }
  noMethod('MD_MAX72XX',op)
 }}
kitHeads['MD_MAX72xx.h']={names:{MD_MAX72XX:'MD_MAX72XX'},types:{fontType_t:{k:'int',bits:8,un:1}}};kitHeads['MD_MAX72XX.h']=kitHeads['MD_MAX72xx.h']
kitConst('MD_MAX72xx.h',{MAX_INTENSITY:15,MAX_SCANLIMIT:7,COL_SIZE:8,ROW_SIZE:8})
