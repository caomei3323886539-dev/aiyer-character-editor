/* Isolated archive migration. Never modifies legacy storage. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./astral-archive-purity.js'));else root.AstralArchiveMigration=factory(root.AstralArchivePurity)})(globalThis,function(P){
'use strict';
const LEGACY='aiyer_character_editor_v2',BACKUP='astral_acd_v1_legacy_backup',ARCHIVE='astral_acd_v1_archive';
function migrate(storage){if(storage.getItem(ARCHIVE)!==null)return {status:'already_migrated'};const raw=storage.getItem(LEGACY);if(raw===null)return {status:'empty'};const next=P.prepare(raw),encoded=JSON.stringify(next.archive);const existing=storage.getItem(ARCHIVE);if(existing!==null)return {status:'already_migrated'};const backup=storage.getItem(BACKUP);if(backup!==null&&backup!==raw)throw Error('Legacy backup conflict');if(backup===null)storage.setItem(BACKUP,raw);if(storage.getItem(BACKUP)!==raw)throw Error('Backup verification failed');if(storage.getItem(LEGACY)!==raw)throw Error('Legacy changed during migration');storage.setItem(ARCHIVE,encoded);if(storage.getItem(ARCHIVE)!==encoded)throw Error('Archive verification failed');return {status:'migrated',count:next.archive.list.length}}
return Object.freeze({migrate,LEGACY,BACKUP,ARCHIVE});
});
