// Run from the repository root. Pairwise comparisons use final rank, including gates.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(p,'utf8');
const dir='tests/eval/sets';
const input={value:'',addEventListener(){}};
const ctx=vm.createContext({console,window:{addEventListener(){}}, document:{getElementById:id=>id==='jdTextInput'?input:null},crypto,TextEncoder,structuredClone,URL, setTimeout, clearTimeout});
for(const f of fs.readdirSync('js').filter(f=>f.endsWith('.js') && !['15-account.js','16-chart-theme.js'].includes(f)).sort()) vm.runInContext(read('js/'+f),ctx,{filename:f});
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(Boolean)) rows.push(row); row = []; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows; return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
const reqKind = t => /\byears?\b/i.test(t) ? 'years' : /\b(degree|bachelor|master|ph\.?d|doctorate|mba)\b/i.test(t) ? 'degree' : null;
let agree=0,total=0,short=0,passed=0;
for(const set of fs.readdirSync(dir)){
 const path=dir+'/'+set, jd=input.value=read(path+'/jd.txt'), title=(jd.match(/^\s*Role:\s*(.+)$/m)||[,jd.split('\n')[0]])[1].trim();
 const cvs=fs.readdirSync(path+'/cvs').filter(f=>f.endsWith('.txt')).map(f=>ctx.jdCopyStrip({id:f.slice(0,-4),name:f,fileName:f,text:read(path+'/cvs/'+f)},jd).cv);
 const jdCtx=ctx.buildJDContext(title,jd);
 const result=ctx.normalizeResult(ctx.localAnalyze(title,jd,cvs,jdCtx),cvs,title,'local',jdCtx);
 ctx.enrichResult(result,cvs,jdCtx);

 assert.equal(result.candidates.length,cvs.length);
 assert(result.candidates.every(c=>c.ranking.compare.length && !c.extra.error));
 if(set==='cloud-architect'){
   const c=result.candidates.find(c=>c.id==='a06');
   assert(c.extra.employment.entries.some(e=>e.roleTitle==='Lead Cloud Architect'));
   assert(c.mandatoryChecks.some(m=>m.status==='met' && reqKind(m.requirement)==='years'));
   const first=structuredClone(result.candidates[0]);
   const twin={...structuredClone(first),id:'twin',name:'Zed'};
   const tied={candidates:[first,twin]};
   ctx.rankAndSummarise(tied,[twin,first]);
   assert.equal(tied.candidates[0].id,'twin');
   assert.match(twin.ranking.compare[0],/upload order/);
 }
 for (const candidate of result.candidates) {
   const matrix = candidate.screen?.matrix || [];
   if (matrix.some(row => row.status === 'partial')) {
     assert(candidate.ranking.reasons[0].includes('of ' + matrix.length + ' responsibilities covered'));
   }
 }
 const labels=parseCSV(read(path+'/labels.csv'));
 let pairs=0,correct=0;
 const tiers={shortlist:2,maybe:1,reject:0};
 for(const l of labels){
 const c=result.candidates.find(x=>x.id===l.id);
 assert(c);
 if(l.verdict==='shortlist'){short++; if(ctx.autoEligibility(c).status==='eligible')passed++}
 for(const other of labels)if(tiers[l.verdict]>tiers[other.verdict]){
   pairs++;correct+=Number(c.rank<result.candidates.find(x=>x.id===other.id).rank);
 }
 for(const k of ['years','degree']){
 const ms=c.mandatoryChecks.filter(x=>reqKind(x.requirement)===k);
 const got=!ms.length?'missing':ms.some(x=>x.status==='not_met')?'not_met':ms.some(x=>x.status==='unclear')?'unclear':'met';
 total++; if(got===l[k])agree++;
 }
 }
 console.log(set,correct,pairs);
}
console.log('requirements',agree,total,'shortlist',passed,short);
const role=(start,end)=>({e:{roleTitle:'Teacher',iv:{start,end},months:end-start},org:{sector:'education'},blob:'teaching'});
const score=roles=>ctx.screenCandidate({},[],roles,'',{},[],'');
const now=new Date().getFullYear()*12;
const roles=[role(now-18,now-6),role(now-12,now)];
assert.equal(score(roles).domYears,1.5);
assert.equal(score(roles.reverse()).domYears,1.5);
assert.equal(ctx.parseParagraphRoles('Since 2017, the company has hired a Manager at Example.').length,0);
const edu=ctx.extractEducationRecords('Education\nBBA 2016\nAwards\nBest Graduate 2018',[]);
assert.equal(edu[0].endYear,2016);
console.log('Overlap, order, prose and education checks passed');

assert.equal(ctx.degreeLevel('M.Ed, University of Sindh'), 3);
assert.equal(ctx.degreeLevel('B.Ed, University of Sindh'), 2);
assert.equal(ctx.extractEducationRecords('BBA, Lahore School of Economics, 2025',[])[0].endYear, 2025);
assert.equal(ctx.extractEducationRecords('BBA required from a university by 2026',[]).length, 0);
const cloud = ctx.termTest('enterprise cloud architecture');
assert.equal(cloud.test('Enterprise software sales and account management'),false);
assert.equal(cloud.test('Lead Cloud Architect'),true);
assert.equal(cloud.test('AWS Solutions Architect'),true);
console.log('Education, partial evidence and cloud requirements passed');
