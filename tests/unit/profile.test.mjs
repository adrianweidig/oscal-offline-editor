import test from 'node:test';
import assert from 'node:assert/strict';
import {DocumentState,resolveProfile,catalogControls,uuid,workflowDocument,update,validateSchema} from '../../build/core.mjs';
const metadata={title:'Profilprüfung',version:'1','oscal-version':'1.2.3','last-modified':'2026-09-06T00:00:00Z'};
function setup(){
  const catalog=new DocumentState('c.json',JSON.stringify({catalog:{uuid:uuid(),metadata,params:[{id:'root-param',label:'Intervall'}],groups:[{id:'g',title:'Gruppe',params:[{id:'group-param',label:'Gruppenparameter'}],controls:[{id:'a',title:'A',parts:[{id:'a_smt',name:'statement',prose:'{{ insert: param, root-param }} {{ insert: param, group-param }}'}],controls:[{id:'a.1',title:'A.1'}]},{id:'b',title:'B',params:[{id:'b-param',values:['alt']}]}]}]}}));
  const profile=new DocumentState('p.json',JSON.stringify({profile:{uuid:uuid(),metadata,imports:[{href:'c.json','include-all':{}}]}}),undefined,true);
  return {catalog,profile,docs:[catalog,profile]};
}
const ids=result=>catalogControls(result.catalog.current.value.catalog).map(c=>c.value.id);
test('profile defaults flat; selection respects descendants and exclusions and preserves parents',()=>{
  const {catalog,profile,docs}=setup();const original=catalog.current.text;
  assert.deepEqual(ids(resolveProfile(profile,docs)),['a','a.1','b']);
  update(profile,[{path:'/profile/imports/0',value:{href:'c.json','include-controls':[{'with-ids':['a.1']}]}}],'Test');
  assert.deepEqual(ids(resolveProfile(profile,docs)),['a','a.1']);
  update(profile,[{path:'/profile/imports/0',value:{href:'c.json','include-controls':[{'matching':[{pattern:'a*'}],'with-child-controls':'yes'}],'exclude-controls':[{'with-ids':['a']}]}},{path:'/profile/merge',value:{'as-is':true}}],'Test');
  assert.deepEqual(ids(resolveProfile(profile,docs)),['a.1']);assert.equal(catalog.current.text,original);
});
test('profile merge, parameter amendments and ordered additions/removals are exported as valid catalogs',()=>{
  const {profile,docs}=setup();
  update(profile,[{path:'/profile/modify',value:{'set-parameters':[{'param-id':'root-param',values:['monatlich']},{'param-id':'b-param',values:['neu']}],alters:[{'control-id':'a',adds:[{'by-id':'a_smt',position:'after',parts:[{id:'a_obj',name:'assessment-objective',prose:'Vollständigkeit prüfen.'}]}]},{'control-id':'b',removes:[{'by-item-name':'param','by-id':'b-param'}]}]}},{path:'/profile/merge',value:{custom:{groups:[{id:'neu',title:'Geltende Anforderungen','insert-controls':[{'include-all':{},order:'descending'}]}]}}}],'Test');
  const r=resolveProfile(profile,docs);assert.equal(r.complete,true,JSON.stringify(r.issues));assert.deepEqual(validateSchema(r.catalog.current),[]);
  assert.deepEqual(ids(r),['b','a.1','a']);assert.deepEqual(r.catalog.current.value.catalog.params.find(p=>p.id==='root-param').values,['monatlich']);
  const a=catalogControls(r.catalog.current.value.catalog).find(c=>c.value.id==='a').value;
  assert.deepEqual(a.parts.map(p=>p.id),['a_smt','a_obj']);assert.equal(catalogControls(r.catalog.current.value.catalog)[0].value.params,undefined);
});
test('profile removal treats implicit and explicit OSCAL namespaces alike and keeps extensions',()=>{
  const {catalog,profile,docs}=setup();
  catalog.setReadOnly(false);
  update(catalog,[{path:'/catalog/groups/0/controls/0/parts',value:[{id:'implicit',name:'guidance',prose:'Implizit nativ'},{id:'explicit',name:'guidance',ns:'http://csrc.nist.gov/ns/oscal',prose:'Explizit nativ'},{id:'custom',name:'guidance',ns:'urn:test:custom',prose:'Erweiterung'}]}],'Test');
  update(profile,[{path:'/profile/modify',value:{alters:[{'control-id':'a',removes:[{'by-item-name':'part','by-name':'guidance','by-ns':'http://csrc.nist.gov/ns/oscal'}]}]}}],'Test');
  const result=resolveProfile(profile,docs);assert.equal(result.complete,true,result.issues.join('; '));assert.deepEqual(validateSchema(result.catalog.current),[]);
  assert.deepEqual(catalogControls(result.catalog.current.value.catalog).find(control=>control.value.id==='a').value.parts.map(part=>part.id),['custom']);
});
test('nested imports, missing documents and cycles are explicit and cannot yield complete baselines',()=>{
  const {profile,docs}=setup();
  const p2=new DocumentState('p2.json',JSON.stringify(workflowDocument({kind:'profile',source:profile,title:'Verschachtelt',version:'1',organization:'',name:'',description:''},docs)),undefined,true);docs.push(p2);
  assert.deepEqual(ids(resolveProfile(p2,docs)),['a','a.1','b']);
  assert.equal(resolveProfile(p2,[p2,profile]).complete,false);
  update(profile,[{path:'/profile/imports/0/href',value:'p2.json'}],'Test');assert.equal(resolveProfile(p2,docs).complete,false);
});
test('same IDs across multiple profile sources are never silently merged',()=>{
  const {catalog,profile,docs}=setup();const second=new DocumentState('second.json',catalog.current.text);docs.push(second);
  update(profile,[{path:'/profile/imports/-1',value:{href:second.name,'include-all':{}}}],'Test');
  const r=resolveProfile(profile,docs);assert.equal(r.complete,false);assert.match(r.issues.join(' '),/Mehrdeutige Anforderungskennung/);
});

test('as-is moves loose parameters; custom groups inherit source descriptions without duplicated parameters',()=>{
  const {profile,catalog,docs}=setup();
  update(profile,[{path:'/profile/merge',value:{'as-is':true}}],'Test');
  let result=resolveProfile(profile,docs);assert.equal(result.complete,true,result.issues.join('; '));
  assert.equal(result.catalog.current.value.catalog.groups[0].params,undefined);
  assert.deepEqual(result.catalog.current.value.catalog.params.map(p=>p.id),['root-param','group-param']);
  update(profile,[{path:'/profile/merge',value:{custom:{groups:[{id:'g',title:'Eigene Überschrift','insert-controls':[{'include-all':{}}]}]}}}],'Test');
  result=resolveProfile(profile,docs);assert.equal(result.complete,true,result.issues.join('; '));
  assert.equal(result.catalog.current.value.catalog.groups[0].title,'Gruppe');
  assert.equal(result.catalog.current.value.catalog.groups[0].params[0].id,'group-param');
  assert.deepEqual(result.catalog.current.value.catalog.params.map(p=>p.id),['root-param']);
  assert.equal(catalog.current.value.catalog.groups[0].params[0].id,'group-param');
});
