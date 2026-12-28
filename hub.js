/* CardCollection: Startmenü. Läuft vor allen Spielen. */
(function(){
var mode=sessionStorage.getItem('ccStart');sessionStorage.removeItem('ccStart');
if(location.hash||location.search){
  addEventListener('load',function(){
    if(location.hash==='#schach'){
      if(mode==='sp'){openPlaySetup('standard');setGameMode('bot');}
      if(mode==='mp')openOnline();
      return;
    }
    var box=document.getElementById('main-menu-rest');
    if(box){var b=document.createElement('button');b.className='btn btn-ghost';b.textContent='← CardCollection';
      b.onclick=function(){location.href=location.pathname;};box.appendChild(b);}
    if(mode)showMenu(mode==='sp'?'singleplayer':'multiplayer');
  });
  return;
}
window.ccPlay=function(hash,m){sessionStorage.setItem('ccStart',m);location.hash=hash;location.reload();};
function game(icon,name,text,hash){return '<article><span class="i">'+icon+'</span><h2>'+name+'</h2><p>'+text+'</p>'+
 '<button onclick="ccPlay(\''+hash+'\',\'sp\')">Einzelspieler</button><button onclick="ccPlay(\''+hash+'\',\'mp\')">Mehrspieler</button></article>';}
var soon='';for(var n=3;n<=7;n++)soon+='<article class="soon"><span class="i">📦</span><h2>Spiel '+n+'</h2><p>Kommt in einem späteren Update</p></article>';
document.write('<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CardCollection</title><style>'+
'@font-face{font-family:P;src:url(Fonts/Poppins-Bold.woff)}*{box-sizing:border-box}'+
'body{margin:0;min-height:100vh;padding:24px 16px;font-family:P,system-ui,sans-serif;color:#3a2312;background:#6e4a2c repeating-linear-gradient(90deg,#0000 0 9px,#0000001c 9px 12px)}'+
'h1{text-align:center;color:#f3ddb5;font-size:clamp(2rem,9vw,4rem);margin:8px 0 24px;text-shadow:0 4px 0 #3a2312}'+
'main{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:20px;max-width:1000px;margin:auto}'+
'article{position:relative;background:#cfa46c repeating-linear-gradient(0deg,#0000 0 5px,#8a5a2c22 5px 7px);border:3px solid #7a5030;border-radius:6px;padding:18px;text-align:center;box-shadow:0 7px 0 #3a2312}'+
'h2{margin:4px 0}p{margin:4px 0 12px;font-size:.85rem}.i{font-size:3rem}'+
'button{display:block;width:100%;margin-top:10px;padding:11px;font:inherit;background:#f3ddb5;color:#3a2312;border:2px solid #7a5030;border-radius:4px;box-shadow:0 4px 0 #7a5030;cursor:pointer}'+
'button:active{transform:translateY(3px);box-shadow:0 1px 0 #7a5030}button:focus-visible{outline:3px solid #fff}'+
'.soon{background-color:#a98a65}.soon:after{content:"";position:absolute;top:-6px;left:35%;width:30%;height:24px;background:#e8d29acc;transform:rotate(-3deg)}'+
'</style></head><body><h1>CardCollection</h1><main>'+
game('⛳','CardGolf','Minigolf aus Pappe','golf')+game('♞','CardSchach','3D-Schach mit Pappfiguren','schach')+soon+
'</main></body></html><plaintext style="display:none">');
})();
