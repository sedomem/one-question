(function(){
'use strict';
var C=window.OQ_CONFIG,D=window.OQ_DEMO,M=window.OQ_MAP;
var $=function(s,r){return (r||document).querySelector(s)};
var app=$('#app'),screens=[].slice.call(document.querySelectorAll('.screen')),dots=[].slice.call(document.querySelectorAll('.steps li'));
var state={step:1,pick:null,active:'TR',locked:false};

/* ---------- Olay takibi (anonim; kimlik, çerez, kişisel veri yok) ---------- */
function track(name,params){
  var p=params||{};
  try{(window.dataLayer=window.dataLayer||[]).push(Object.assign({event:'oq_'+name},p))}catch(e){}
  try{if(typeof window.fbq==='function')window.fbq('trackCustom','OQ_'+name,p)}catch(e){}
  try{if(C.eventEndpoint&&navigator.sendBeacon)navigator.sendBeacon(C.eventEndpoint,JSON.stringify({e:name,p:p,t:Date.now()}))}catch(e){}
}

/* ---------- Mağaza bağlantısı ---------- */
function platform(){
  var ua=navigator.userAgent||'';
  if(/android/i.test(ua))return 'android';
  if(/iphone|ipad|ipod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1))return 'ios';
  return 'desktop';
}
var PLAT=platform();
function utm(){
  var q=new URLSearchParams(location.search),out={},keys=['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
  keys.forEach(function(k){var v=(q.get(k)||'').replace(/[^A-Za-z0-9_.\-]/g,'').slice(0,60);if(v)out[k]=v});
  Object.keys(C.defaultUtm).forEach(function(k){if(!out[k])out[k]=C.defaultUtm[k]});
  return out;
}
function playLink(){
  var u=utm(),ref=Object.keys(u).map(function(k){return k+'='+u[k]}).join('&');
  return C.playUrl+'&referrer='+encodeURIComponent(ref);
}
function iosLink(){var u=utm();return C.appStoreUrl+'?ct='+encodeURIComponent(u.utm_campaign)}
var primary=PLAT==='ios'?{label:'APP STORE\'DAN İNDİR',href:iosLink(),store:'app_store'}:{label:'GOOGLE PLAY\'DEN İNDİR',href:playLink(),store:'google_play'};
var secondary=PLAT==='ios'?{label:'Android mi kullanıyorsun? Google Play',href:playLink(),store:'google_play'}:{label:'iPhone mu kullanıyorsun? App Store',href:iosLink(),store:'app_store'};
var storeBtn=$('#storeBtn'),other=$('#otherStore');
storeBtn.textContent=primary.label;storeBtn.href=primary.href;
other.textContent=secondary.label;other.href=secondary.href;
var fbTimer=null;
function onStore(s,from){
  return function(){
    track('store_click',{store:s.store,from:from,platform:PLAT});
    clearTimeout(fbTimer);
    // Mağaza uygulaması/sekmesi açılırsa sayfa gizlenir; açılmazsa kullanıcıya yol göster.
    fbTimer=setTimeout(function(){if(!document.hidden){$('#fallback').hidden=false;if(state.step!==4)go(4)}},2600);
  };
}
storeBtn.addEventListener('click',function(){onStore(primary,'step'+state.step)()});
other.addEventListener('click',function(){onStore(secondary,'secondary')()});
document.addEventListener('visibilitychange',function(){if(document.hidden)clearTimeout(fbTimer)});
$('#copy').addEventListener('click',function(){
  var link=primary.href,done=function(){toast('Bağlantı kopyalandı')};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(link).then(done,function(){toast('Kopyalanamadı. Play Store\'da "One Question" ara.')});
  else toast('Kopyalanamadı. Play Store\'da "One Question" ara.');
});
var tt;function toast(m){var t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(function(){t.hidden=true},3200)}

/* ---------- Harita ---------- */
var NS='http://www.w3.org/2000/svg';
function baseMap(opts){
  var cs=D.countries,h='<svg viewBox="'+(opts.vb||'300 40 600 330')+'" xmlns="'+NS+'" aria-hidden="true" focusable="false">';
  h+='<path class="land" d="'+M.land+'"/>';
  cs.forEach(function(c){h+='<path class="'+(opts.interactive?'cty':'hl')+'" data-c="'+c.code+'" d="'+M.c[c.code]+'"'+(opts.interactive?' tabindex="-1"':'')+'/>'});
  h+='<path class="bord" d="'+M.borders+'"/>';
  return h;
}
function map1(){
  var p=M.p,h=baseMap({vb:'290 10 620 440'}),from=p.TR;
  ['DE','JP','BR'].forEach(function(k){var to=p[k],mx=(from[0]+to[0])/2,my=Math.min(from[1],to[1])-70;h+='<path class="arc" d="M'+from[0]+','+from[1]+' Q'+mx+','+my+' '+to[0]+','+to[1]+'"/>'});
  D.countries.forEach(function(c,i){var q=p[c.code];h+='<circle class="ping" style="animation-delay:'+(i*.45)+'s" cx="'+q[0]+'" cy="'+q[1]+'" r="8"/><circle class="dot" cx="'+q[0]+'" cy="'+q[1]+'" r="8"/>'});
  $('#map1').innerHTML=h+'</svg>';
}
function shade(v){ // 0..50 → açık maviden koyu maviye
  var t=Math.max(0,Math.min(1,(v-8)/42)),a=[185,211,250],b=[31,103,220];
  return 'rgb('+a.map(function(x,i){return Math.round(x+(b[i]-x)*t)}).join(',')+')';
}
function map3(){
  var p=M.p,h=baseMap({interactive:true}),pick=state.pick;
  D.countries.forEach(function(c){var q=p[c.code],dx=c.code==='JP'?-4:0;h+='<text class="mlabel" x="'+(q[0]+dx)+'" y="'+(q[1]-18)+'" text-anchor="middle">'+c.name+'</text><circle class="dot" cx="'+q[0]+'" cy="'+q[1]+'" r="8"/>'});
  var el=$('#map3');el.innerHTML=h+'</svg>';
  [].forEach.call(el.querySelectorAll('.cty'),function(n){
    var c=D.countries.filter(function(x){return x.code===n.getAttribute('data-c')})[0];
    n.style.fill=shade(c.share[pick]);
    n.addEventListener('click',function(){setActive(c.code)});
  });
}
function setActive(code){
  state.active=code;
  [].forEach.call(document.querySelectorAll('.cty'),function(n){n.classList.toggle('on',n.getAttribute('data-c')===code)});
  [].forEach.call(document.querySelectorAll('.row'),function(n){n.classList.toggle('on',n.getAttribute('data-c')===code)});
}

/* ---------- Ekranlar ---------- */
function buildOptions(){
  $('#qtext').textContent=D.question;
  var h='';D.options.forEach(function(o,i){h+='<button class="opt" type="button" data-o="'+o.id+'"><i>'+'ABCD'[i]+'</i><span>'+o.label+'</span></button>'});
  $('#opts').innerHTML=h;
  $('#opts').addEventListener('click',function(e){
    var b=e.target.closest('.opt');if(!b||state.locked)return;
    state.locked=true;state.pick=b.getAttribute('data-o');
    [].forEach.call(document.querySelectorAll('.opt'),function(x){x.classList.toggle('picked',x===b);x.disabled=true});
    if(navigator.vibrate)try{navigator.vibrate(12)}catch(e){}
    track('question_selected',{option:state.pick});
    setTimeout(function(){go(3)},520);
  });
}
function label(id){return D.options.filter(function(o){return o.id===id})[0].label}
function buildResults(){
  var pick=state.pick;
  $('#youpick').innerHTML='Sen <b>'+label(pick)+'</b> dedin. Aynı cevabı verenlerin örnek oranları:';
  $('#disc').textContent=D.disclaimer;
  var h='';
  D.countries.forEach(function(c){
    var top=D.options.slice().sort(function(a,b){return c.share[b.id]-c.share[a.id]})[0];
    h+='<li class="row" data-c="'+c.code+'"><div class="l"><span>'+c.name+'</span><b>%'+c.share[pick]+'</b></div><div class="bar" aria-hidden="true"><span data-w="'+c.share[pick]+'"></span></div><div class="top1">'+(top.id===pick?'Bu ülkede en çok seçilen cevap':'Bu ülkede en çok seçilen: '+top.label+' (%'+c.share[top.id]+')')+'</div></li>';
  });
  $('#rows').innerHTML=h;
  [].forEach.call(document.querySelectorAll('.row'),function(n){n.addEventListener('click',function(){setActive(n.getAttribute('data-c'))})});
  map3();setActive(state.active);
  requestAnimationFrame(function(){requestAnimationFrame(function(){[].forEach.call(document.querySelectorAll('.bar span'),function(s){s.style.width=Math.min(100,s.getAttribute('data-w')*1.9)+'%'})})});
}

var VIEW={1:'intro',2:'question',3:'results',4:'download'};
function go(n,opts){
  opts=opts||{};
  var back=n<state.step;
  if(n===3&&!state.pick)n=2;
  state.step=n;
  if(n===2){state.locked=false;state.pick=null;[].forEach.call(document.querySelectorAll('.opt'),function(x){x.disabled=false;x.classList.remove('picked')})}
  if(n===3)buildResults();
  screens.forEach(function(s){var on=+s.getAttribute('data-screen')===n;s.hidden=!on;s.classList.toggle('back',on&&back)});
  dots.forEach(function(d,i){d.className=i+1===n?'on':(i+1<n?'done':'')});
  var dock=n===3||n===4;$('#dock').hidden=!dock;document.body.classList.toggle('has-dock',dock);
  if(!opts.fromPop)try{history.pushState({s:n},'')}catch(e){}
  window.scrollTo(0,0);
  var h=$('.screen[data-screen="'+n+'"] h1,.screen[data-screen="'+n+'"] h2');if(h&&!opts.noFocus)h.focus({preventScroll:true});
  track('screen_view',{screen:VIEW[n]});
  if(n===3)track('results_view',{option:state.pick});
}
window.addEventListener('popstate',function(e){var s=(e.state&&e.state.s)||1;go(s,{fromPop:true})});
document.addEventListener('click',function(e){var b=e.target.closest('[data-go]');if(b)go(+b.getAttribute('data-go'))});

/* ---------- Başlat ---------- */
function start(){
  if(!M||!D||!C){document.body.insertAdjacentHTML('afterbegin','<p class="nojs">Deneyim yüklenemedi. One Question\'ı <a href="'+(C&&C.playUrl||'https://play.google.com/store/apps/details?id=com.sedomem.onequestion')+'">Google Play\'den</a> indirebilirsin.</p>');return}
  map1();buildOptions();app.hidden=false;
  try{history.replaceState({s:1},'')}catch(e){}
  track('demo_open',{platform:PLAT});
  go(1,{fromPop:true,noFocus:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
