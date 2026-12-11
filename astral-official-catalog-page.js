(function(){
 'use strict';
 const client=window.AstralAccountClient.create();
 document.getElementById('catalog-back').onclick=()=>{
  let from;
  try{from=new URL(document.referrer)}catch{}
  if(from?.origin===location.origin&&history.length>1)history.back();
  else location.replace('index.html');
 };
 window.AstralOfficialCatalog.mount(document.getElementById('catalog'),{load:()=>client.catalog()});
})();
