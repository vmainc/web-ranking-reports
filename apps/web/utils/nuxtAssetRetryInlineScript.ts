/**
 * Inlined in `nuxt.config` app.head — must run before lazy `/_nuxt/*` chunks load.
 * The client plugin cannot self-heal when those chunks 503 during/after deploy.
 */
export const NUXT_ASSET_RETRY_INLINE_SCRIPT = `(function(){
var KEY='wrr-nuxt-asset-reload-attempts',MAX=4;
function reload(reason){
  var n=0;
  try{
    n=parseInt(sessionStorage.getItem(KEY)||'0',10)||0;
    if(n>=MAX)return;
    sessionStorage.setItem(KEY,String(n+1));
  }catch(e){return;}
  var p=location.pathname,h=location.hash||'',b='__r='+Date.now();
  location.replace(p+(p.indexOf('?')>=0?'&':'?')+b+h);
}
function chunkFailureMessage(reason){
  var m=String(reason||'');
  return m.indexOf('dynamically imported module')>=0||m.indexOf('Failed to fetch dynamically imported module')>=0||(
    m.indexOf('/_nuxt/')>=0&&(m.indexOf('Importing a module script failed')>=0||m.indexOf('error loading dynamically imported module')>=0)
  );
}
/* Do not listen to window "error" on SCRIPT/LINK: Chrome + Cloudflare return 503 for Speculation
   Rules prefetch (Sec-Purpose: prefetch); those look like chunk failures but real loads are 200. */
window.addEventListener('unhandledrejection',function(e){
  var reason=e&&e.reason;
  var m=String((reason&&(reason.message||reason))||'');
  if(!chunkFailureMessage(m))return;
  reload(m);
});
function checkHealth(){
  var meta=document.querySelector('meta[name="wrr-build-id"]');
  var local=meta&&meta.getAttribute('content');
  if(!local||local==='dev'||local==='unknown')return;
  fetch('/api/health',{credentials:'same-origin',cache:'no-store'})
    .then(function(r){if(!r.ok)return;return r.json();})
    .then(function(h){
      if(!h||!h.build||h.build==='unknown'||h.build==='dev')return;
      if(h.build!==local)reload('build-mismatch');
    })
    .catch(function(){});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',checkHealth);
else setTimeout(checkHealth,80);
})();`