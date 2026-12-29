// Captures de l'app (données de démonstration), au format d'un écran d'iPhone sans la barre d'état.
const {chromium}=require('playwright');const {spawn}=require('child_process');const path=require('path');
const R=path.join(__dirname,'../..'),O=path.join(__dirname,'../public/shots/');
(async()=>{const srv=[[8871,R+'/src'],[8872,R+'/dist-web']].map(([p,d])=>spawn('python3',['-m','http.server',String(p),'--bind','127.0.0.1','-d',d],{stdio:'ignore'}));await new Promise(r=>setTimeout(r,700));
const b=await chromium.launch({env:{...process.env,LANG:'fr_FR.UTF-8',LANGUAGE:'fr'},args:['--lang=fr-FR']});const base={viewport:{width:393,height:798},deviceScaleFactor:3,hasTouch:true,isMobile:true,timezoneId:'Indian/Reunion',locale:'fr-FR'};
const app=async()=>{const x=await b.newContext(base);const p=await x.newPage();p.setDefaultTimeout(7000);await p.clock.install({time:new Date('2026-10-13T10:20:00+04:00')});await p.goto('http://127.0.0.1:8871/?demo');await p.clock.runFor(1500);await p.waitForTimeout(400);await p.fill('#onboardingUrl','https://ade.example.fr/a.ics');await p.click('#onboardingSubmit');for(let i=0;i<6;i++){await p.clock.runFor(1000);await p.waitForTimeout(120)}return p};
const shot=async(p,n)=>{await p.evaluate(()=>{document.activeElement.blur();scrollTo(0,0)});await p.clock.runFor(7000);await p.waitForTimeout(250);await p.screenshot({path:O+n+'.png'})};
const run=(n,f)=>f().catch(e=>console.log(n,e.message.slice(0,300)));
await Promise.all([
 run('jour',async()=>shot(await app(),'jour')),
 run('absences',async()=>{const p=await app();await p.locator('[data-open-tab=absences]:visible').first().click();await p.clock.runFor(500);
  const add=async(day,n,just)=>{await p.click('#absAddBtn');await p.fill('#absDay',day);const c=p.locator('#absCourseList input');const k=await c.count();for(let i=0;i<Math.min(n,k);i++)await c.nth(i).check();if(just)await p.check('#absJustified');await p.click('#absSave');await p.clock.runFor(6500)};
  await p.click('[data-hours]');await p.fill('#hoursInput','427');await p.click('#hoursForm .btn-primary');await p.clock.runFor(500);await add('2026-10-12',2,0);await add('2026-10-13',1,1);await shot(p,'absences')}),
 run('devoirs',async()=>{const p=await app();await p.click('.tab[data-tab=homework]');for(const t of ['Anglais jeudi préparer l\'oral','R106 lundi exercices 4 à 9'])
  {await p.fill('#quickInput',t);await p.press('#quickInput','Enter');await p.clock.runFor(6500)}await shot(p,'devoirs-avant');
  await p.fill('#quickInput','R101 vendredi TP boucles');await p.clock.runFor(500);await p.waitForTimeout(150);await p.screenshot({path:O+'devoirs-saisie.png'});await p.press('#quickInput','Enter');await p.clock.runFor(300);await shot(p,'devoirs')}),
 run('site',async()=>{const x=await b.newContext({...base,viewport:{width:393,height:690},serviceWorkers:'block',userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'});const p=await x.newPage();await p.goto('http://127.0.0.1:8872/');await p.waitForTimeout(2500);await p.screenshot({path:O+'site.png'})}),
]);await b.close();srv.forEach(s=>s.kill())})();
