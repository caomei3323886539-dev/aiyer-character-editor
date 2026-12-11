/* Personal archive read adapter, independent of formal game. */
window.AstralArchiveStore=Object.freeze({read(){try{const M=window.AstralArchiveMigration;M.migrate(localStorage);const d=JSON.parse(localStorage.getItem(M.ARCHIVE)||'null');return {list:Array.isArray(d?.list)?d.list:[],active:d?.active??null}}catch{return {list:[],active:null}}}});
