import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';

test('job-specific role gates, ordering, recruiter decisions and restoration', () => {
  const items = new Map();
  const panel = {innerHTML:'',addEventListener(){}};
  const ctx = vm.createContext({
    console, window:{addEventListener(){}},
    document:{getElementById:id=>id==='view-shortlist'?panel:null,addEventListener(){}},
    localStorage:{getItem:key=>items.get(key),setItem:(key,value)=>items.set(key,value),removeItem:key=>items.delete(key)}
  });
  for (const file of fs.readdirSync('js').sort()) {
    if (!file.endsWith('.js') || /^(15|16)-/.test(file)) continue;
    vm.runInContext(fs.readFileSync('js/'+file,'utf8'),ctx,{filename:file});
  }
  vm.runInContext(`
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    state.jobId='test';
    state.runJD={title:'Chair',jd:'School board'};
    const entry=(roleTitle,start,end)=>({roleTitle,iv:{start,end},tenure:'test dates'});
    const create=(id,rank,entries)=>({id,name:id,rank,overallFitScore:99-rank,mandatoryChecks:[],ranking:{reasons:['evidence'],compare:['initial']},extra:{employment:{entries}}});
    const junior=create('Junior',1,[entry('Assistant Director',24000,24120)]);
    const director=create('Senior',2,[entry('Director',24000,24036),entry('Head of Division',24024,24060)]);
    const other=create('Other',3,[entry('Head of Division',24000,24084)]);
    const result=state.analysisResult={candidates:[junior,director,other]};
    const settings=shortlistSettings();
    settings.rules.push({titles:['Director','Head of Division'],months:60});
    saveShortlist(settings);
    check(junior.rank==='—' && effectiveElig(junior).status==='pending','Exact title boundary');
    check(director.roleReview.checks[0].months===60 && director.rank===1,'Overlapping and equivalent positions');
    check(!$('view-shortlist').innerHTML.includes('undefined'),'Rendered review');
    moveShortlist('Other',-1);
    check(other.rank===1 && other.overallFitScore===96,'Manual order preserves scores');
    saveReviewField('Other','decision','Reject');
    check(other.rank==='—' && director.rank===1 && effectiveElig(other).status==='ineligible','Rejected candidate');
    saveReviewField('Senior','decision','Hold');
    check(result.candidates.every(c=>c.rank==='—') && result.executiveSummary.startsWith('No eligible'),'No eligible people');
    saveReviewField('Other','decision','');
    saveReviewField('Senior','decision','');
    check(other.rank===1,'Saved order');
    saveShortlist({...shortlistSettings(),order:[]});
    check(director.rank===1,'Reset to screening order');
    saveShortlist({...shortlistSettings(),exceptions:{Junior:'Verified equivalent role'}});
    check(junior.rank===1,'Recruiter exception');
    saveReviewField('Junior','decision','Reject');
    check(junior.rank==='—','Reject beats exception');
    state.jobId='different';
    check(shortlistSettings().rules.length===0,'Job isolation');
  `,ctx);
});
