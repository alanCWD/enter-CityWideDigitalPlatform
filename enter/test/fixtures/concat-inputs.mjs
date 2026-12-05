const audit = (title, score, scoreDisplayMode = "numeric", description = " original description ") => ({ title, score, scoreDisplayMode, description });
const base = () => ({ requestedUrl: "http://127.0.0.1:9876/", finalUrl: "http://127.0.0.1:9876/", finalDisplayedUrl: " http://127.0.0.1:9876/ ",
  categories: Object.fromEntries([['seo', .91], ['performance', .785], ['best-practices', .6], ['accessibility', .9]].map(([id, score]) => [id, { title: id === 'seo' ? 'SEO' : '', score, auditRefs: [{id:'boundary90',weight:1},{id:'boundary60',weight:1},{id:'below60',weight:1},{id:'negative',weight:1},{id:'none',weight:1},{id:'manual',weight:0},{id:'informative',weight:0},{id:'na',weight:0},{id:'blank',weight:1},null,{id:'absent'}], original: { retained: true } }])),
  audits: { boundary90:audit(' Ninety ',.9), boundary60:audit('Sixty',.6), below60:audit('Below sixty',.594), negative:audit('Negative',-.2), none:audit('None',null), manual:audit('Manual',1,'manual'), informative:audit('Info',1,'informative'), na:audit('NA',1,'notApplicable'), blank:audit(' ',1), 'final-screenshot':{details:{data:'data:image/png;base64,AA=='}} },
  metadata:{preserve:'all source fields'}, configSettings:{formFactor:'desktop'} });
const rule = (id, status, score, message = '') => ({ruleId:id,status,score,message});
const seo = results => ({ url:'http://127.0.0.1:9876/', overallScore:77, crawledPages:1, timestamp:'2026-11-11T00:00:00.000Z', categoryResults:[{categoryId:'core',score:95,results}] });
export function concatFixtures() {
  const normal = seo([rule('Pass Z','pass',null),rule('Warn Mid','warn',60,'Inspect this rule'),rule('Fail zero','fail',0),rule('Pass A','pass',-50),rule('Warn none','warn',null),rule('Ignore','skip',100)]);
  normal.categoryResults.push({categoryId:'perf',score:5,results:[rule('perf must not replace LH','fail',0)]},{categoryId:'mobile',score:0,results:[rule('a11y must not replace LH','fail',0)]});
  const cases = [
    { name:'normal-warning-pass-none-and-negative', pc:base(), seomator:normal },
    { name:'negative-clamped-only-on-clear',pc:base(),seomator:seo([rule('Fail high','fail',95),rule('Fail none','fail',null)]) },
    { name:'zero-rule-count-preserves-LH-only-in-pure-reference',pc:base(),seomator:seo([]) },
    { name:'all-pass-with-none-and-boolean',pc:base(),seomator:seo([rule('pass bool','pass',true),rule('pass null','pass',null)]) },
    { name:'python-half-even-rounding',pc:base(),seomator:seo([rule('one-pass','pass',100),...Array.from({length:31},(_,i)=>rule(`warning-${i}`,'warn',50))]) },
    { name:'40-issue-50-pass-limits',pc:base(),seomator:seo([...Array.from({length:45},(_,i)=>rule(`error-${i}`,'fail',i)),...Array.from({length:9},(_,i)=>rule(`warning-${i}`,'warn',50)),...Array.from({length:55},(_,i)=>rule(`pass-${String(i).padStart(2,'0')}`,'pass',100))]) },
  ];
  const filter = base(); filter.categories.seo.score = null; filter.categories.performance.score = -1; filter.categories.accessibility.score = 5;
  cases.push({name:'filter-missing-negative-clamp-status-and-screenshot',pc:filter,seomator:seo([rule('warn-no-score','warn',null)])});
  return cases;
}
