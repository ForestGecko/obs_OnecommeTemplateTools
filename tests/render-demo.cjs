// npm package Playwrightが利用できる開発環境で実行。音量は模擬入力。
const { chromium } = require('playwright');
const { createServer } = require('../server');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
 const server = createServer(); await new Promise(r => server.listen(0, '127.0.0.1', r));
 let browser;
 try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/overlay.html`);
  await page.locator('canvas[data-ready=true]').waitFor({timeout:60000});

  await page.addStyleTag({ content: 'body{background:radial-gradient(ellipse at 20% 40%,#294456,#101d29 80%)}.demo-label{position:absolute;left:64px;top:64px;color:#b6cfd9;font:16px Arial;letter-spacing:3px}.demo-label h1{font-size:44px;letter-spacing:1px;color:#e2f3fa;margin:20px 0}.demo-label p{color:#7f9cae;font-size:14px;line-height:2;letter-spacing:1px}#voice-state{color:#65e9ad;font-size:20px;position:absolute;left:64px;bottom:64px}' });
  await page.evaluate(() => {
   const label = document.createElement('div'); label.className='demo-label';
   label.innerHTML='<div>STL AVATAR</div><h1>COLOR EDITION</h1><p>WHITE / BLACK / BLUE<br>SIMULATED VOICE INPUT</p>';
   document.body.append(label);
   const state = document.createElement('div');state.id='voice-state';document.body.append(state);
  });
  const dir=path.resolve('work/demo-stl-colored');fs.mkdirSync(dir,{recursive:true});
  const frames=Number(process.env.DEMO_FRAMES||60);
  for(let i=0;i<frames;i++) {
   await page.evaluate(async ({i,frames}) => {
    const post=(route,data)=>fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if(i===0)globalThis.token=(await(await post('start',{})).json()).token;
    const speaking=i>=Math.floor(frames*.2)&&i<Math.floor(frames*.77);
    if(i%4===0)await post('settings',{yaw:90+Math.sin(i/10)*25});
    await post('level',{token:globalThis.token,level:speaking?.05+Math.abs(Math.sin(i/2))*.12:0});
    document.getElementById('voice-state').textContent=speaking?'● VOICE ON':'○ IDLE';
   },{i,frames});
   await page.waitForTimeout(80);
   await page.screenshot({path:path.join(dir,`${String(i).padStart(3,'0')}.png`)});
  }
 } finally {if(browser)await browser.close();server.stopStreams();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
