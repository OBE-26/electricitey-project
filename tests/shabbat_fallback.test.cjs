const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const source=fs.readFileSync('Electricity-circuit.py','utf8').match(/<script>\s*(\/\/ Jerusalem Shabbat schedule[\s\S]*?)\n  <\/script>/)[1];
const bundle=JSON.parse(fs.readFileSync('data/shabbat_jerusalem.json','utf8'));
const bundled=bundle.intervals;
// The behavioral fixture is deliberately independent of the rolling calendar.
const fixture=[{start:'2026-10-23T17:18:00+03:00',end:'2026-10-24T18:34:00+03:00'}];
async function scenario(now,intervals,expected,unknown){
 const dom=new JSDOM('<div id="app"><button>תרגול</button></div>',{url:'https://fresh-offline.test/',runScripts:'outside-only'}),w=dom.window;
 w.Date.now=()=>Date.parse(now);w.setInterval=()=>1;w.fetch=async()=>{throw Error('offline')};
 w.eval(source.replace('/* SHABBAT_FALLBACK */[]',JSON.stringify(intervals)));
 w.ShabbatMode.configure({isQA:()=>false,canUseApp:()=>true,onUnlock:()=>{}});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(w.ShabbatMode.isLocked(),expected,now);
 if(expected)assert.equal(w.document.querySelector('#shabbat-screen').classList.contains('schedule-unavailable'),unknown);
 w.close();
}
(async()=>{
 await scenario('2026-10-24T12:00:00+03:00',fixture,true,false);
 await scenario('2026-10-22T12:00:00+03:00',fixture,false,false);
 await scenario('2026-10-24T23:00:00+03:00',fixture,false,false);
 await scenario('2026-10-24T12:00:00+03:00',[],true,true);
 await scenario('2026-10-24T18:00:00+03:00',[{start:'2026-10-30T16:00:00+02:00',end:'2026-10-31T17:15:00+02:00'}],true,true);
 // Separately exercise the real generated bundle at dates that move with it.
 assert.ok(bundled.length,'generated bundle must contain Shabbat intervals');
 const first=bundled[0],start=Date.parse(first.start),end=Date.parse(first.end);
 assert.ok(Number.isFinite(start)&&Number.isFinite(end)&&start<end,'invalid first bundled interval');
 const iso=ms=>new Date(ms).toISOString();
 await scenario(iso(start-36*3600000),bundled,false,false);
 await scenario(iso(start+(end-start)/2),bundled,true,false);
 await scenario(iso(end+60000),bundled,false,false);
 // The generated schedule must also cover its own refresh time.
 const generated=Date.parse(bundle.generated_at);
 assert.ok(Number.isFinite(generated),'generated_at must be a valid date');
 const active=bundled.some(x=>Date.parse(x.start)<=generated&&generated<Date.parse(x.end));
 await scenario(iso(generated),bundled,active,false);
 console.log('Shabbat fallback: fixed behavior and rolling bundle coverage passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
