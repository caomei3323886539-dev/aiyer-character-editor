/* Fail-closed client game boundary. No local archive fallback.
 * Until trusted account transport and official APB adapter are wired, game access is disabled.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AstralGameAccess=api})(globalThis,function(){
'use strict';
function create(registry){function read(){const x=registry?.read();return {list:[],active:null,status:x?.accountId?'official_adapter_pending':'account_required'}}function authorize(){return false}return Object.freeze({read,authorize})}
return Object.freeze({create,read:()=>({list:[],active:null,status:'official_transport_pending'}),authorize:()=>false});
});
