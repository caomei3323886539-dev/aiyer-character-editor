import test from 'node:test';
import assert from 'node:assert/strict';
import P from '../astral-archive-purity.js';
test('lore projection excludes game fields',()=>{const x={id:'a',name:'A',combat:{attack:999},equipment:{},growth:{},level:90,official:true,skills:[{name:'skill',description:'lore',cost:5,cooldown:2}],companionProfile472:{name:'B',numericDesign840:{},skills:[{name:'b',cost:4}]}};assert.deepEqual(P.project(x),{id:'a',name:'A',skills:[{name:'skill',cost:'5',cooldown:'2',effect:'lore'}],companionProfile472:{name:'B',skills:[{name:'b',cost:'4',effect:''}]}});assert.equal(x.combat.attack,999)});
test('migration preserves original bytes and rejects duplicate IDs',()=>{const raw=' {"list":[{"id":"a","level":90}],"active":"a"} ';const p=P.prepare(raw);assert.equal(p.backup,raw);assert.deepEqual(p.archive,{list:[{id:'a'}],active:'a',schema:1});assert.throws(()=>P.prepare('{"list":[{"id":"a"},{"id":"a"}]}'))});

test('textual skill cost, cooldown and race preset survive projection',()=>{const x={id:'a',talentMode:'preset',talentPreset:'天翼族',talentName:'破皆之能',skills:[{name:'skill',cost:'20',cooldown:'3',multiplier:999}]};assert.deepEqual(P.project(x),{id:'a',talentMode:'preset',talentPreset:'天翼族',talentName:'破皆之能',skills:[{name:'skill',cost:'20',cooldown:'3',effect:''}]})});

test('legacy description and effect merge without duplicating identical text',()=>{assert.deepEqual(P.project({id:'a',skills:[{description:'A',effect:'B'},{description:'same',effect:'same'}]}).skills,[{effect:'A\nB'},{effect:'same'}])});

test('preserves inactive free talent draft without accepting arbitrary fields',()=>{assert.deepEqual(P.project({id:'a',talentMode:'preset',_freeTalentDraft:{name:'original',effect:'text',attack:999}})._freeTalentDraft,{name:'original',effect:'text'})});

test('preserves explicit free talent content and does not synthesize missing legacy field',()=>{for(const free of ['', '自由天赋内容']){const source={id:'draft',_freeTalentDraft:{name:'original',effect:'text',free,combat:{attack:999}}};const result=P.project(source);assert.deepEqual(result._freeTalentDraft,{name:'original',effect:'text',free});assert.deepEqual(P.project(result),result)}const legacy=P.project({id:'old',_freeTalentDraft:{name:'original',effect:'text'}});assert.equal(Object.hasOwn(legacy._freeTalentDraft,'free'),false);const invalid=P.project({id:'bad',_freeTalentDraft:{name:'original',effect:'text',free:{attack:999}}});assert.equal(Object.hasOwn(invalid._freeTalentDraft,'free'),false)});
