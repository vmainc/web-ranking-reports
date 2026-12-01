/**
 * Inlined in `nuxt.config` app.head — must run before lazy `/_nuxt/*` chunks load.
 * The client plugin cannot self-heal when those chunks 503 during/after deploy.
 */
export const NUXT_ASSET_RETRY_INLINE_SCRIPT = `(function(){
var KEY='wrr-nuxt-asset-reload-attempts',MAX=4;
function reload(u){
  if(!u||String(u).indexOf('/_nuxt/')<0)return;
  var n=0;
  try{
    n=parseInt(sessionStorage.getItem(KEY)||'0',10)||0;
    if(n>=MAX)return;
    sessionStorage.setItem(KEY,String(n+1));
  }catch(e){return;}
  var p=location.pathname,h=location.hash||'',b='__r='+Date.now();
  location.replace(p+(p.indexOf('?')>=0?'&':'?')+b+h);
}
window.addEventListener('error',function(e){
  var t=e.target;
  if(!t||!t.tagName)return;
  if(t.tagName!=='SCRIPT'&&t.tagName!=='LINK')return;
  var u=t.src||t.href;
  if(u)reload(u);
},true);
window.addEventListener('unhandledrejection',function(e){
  var m=String((e.reason&&(e.reason.message||e.reason))||'');
  if(m.indexOf('dynamically imported module')<0&&m.indexOf('/_nuxt/')<0)return;
  reload('/_nuxt/');
});
})();`