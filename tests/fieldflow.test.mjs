import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {sortCatalog,filterCatalog,entryRoute,safeTournamentURL,CONFIG} from '../fieldflow/core.js';

const rows=[
 {slug:'old-rugby',name:'Copa Colegio',sport:'rugby',edition_year:2027,organizer:'Craighouse',published_at:'2026-01-01T00:00:00Z',starts_on:'2027-12-01'},
 {slug:'new-hockey',name:'Copa Hockey',sport:'hockey',edition_year:2026,organizer:'Otro Colegio',published_at:'2026-12-07T00:00:00Z',starts_on:'2026-01-01'},
];
test('publication order is independent from event dates',()=>assert.equal(sortCatalog(rows)[0].slug,'new-hockey'));
test('preserves database publication precision within the same millisecond',()=>{
 const sameMillisecond=[{slug:'a-earlier',published_at:'2026-12-07T12:00:00.000001Z'},{slug:'z-later',published_at:'2026-12-07T12:00:00.000002Z'}];
 assert.equal(sortCatalog(sameMillisecond)[0].slug,'z-later');
});
test('sport, season and accent-insensitive search compose',()=>{
 assert.deepEqual(filterCatalog(rows,{sport:'rugby',year:2027,query:'CRÁIGHOUSE'}).map(t=>t.slug),['old-rugby']);
 assert.deepEqual(filterCatalog(rows,{sport:'hockey',year:2027}),[]);
});
test('one assignment opens directly; multiple require selection',()=>{
 assert.equal(entryRoute([rows[0]],null),'old-rugby');
 assert.equal(entryRoute(rows,null),null);
 assert.equal(entryRoute([],null),null);
});
test('a URL cannot select an unassigned tournament',()=>{
 assert.equal(entryRoute(rows,'not-assigned'),null);
 assert.equal(entryRoute(rows,'new-hockey'),'new-hockey');
});
test('reject script URLs and destinations outside approved tournament origins',()=>{
 assert.equal(safeTournamentURL('javascript:alert(1)'),null);
 assert.equal(safeTournamentURL('https://fieldflowapp.github.io.evil.test/'),null);
 assert.equal(safeTournamentURL('https://evil.test/'),null);
 assert.equal(safeTournamentURL('https://script.google.com/a/example/exec',{admin:true}),null);
 assert.ok(safeTournamentURL('https://fieldflowapp.github.io/rugbytournaments/cda-intergeneraciones/'));
});
test('tournament auth storage is separate from other apps',()=>assert.equal(CONFIG.storageKey,'fieldflow-tournaments-auth-v1'));
test('service worker activation only removes caches belonging to its own app',async()=>{
 const handlers={},deleted=[];
 const context={SETTINGS:{name:'fieldflow-public',version:'test',files:[],admin:false},URL,Promise,
  self:{registration:{scope:'https://fieldflowapp.github.io/ctd-football-2026/fieldflow/'},addEventListener:(name,fn)=>handlers[name]=fn,clients:{claim:async()=>{}}},
  caches:{keys:async()=>['fieldflow-public-old','fieldflow-public-test','fieldflow-admin-old','athletics-v9'],delete:async key=>deleted.push(key)}};
 vm.runInNewContext(fs.readFileSync(new URL('../fieldflow/sw-runtime.js',import.meta.url),'utf8'),context);
 let done;handlers.activate({waitUntil:p=>done=p});await done;
 assert.deepEqual(deleted,['fieldflow-public-old']);
});
