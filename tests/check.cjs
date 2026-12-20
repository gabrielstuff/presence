const {chromium,webkit}=require('playwright');
const fs=require('fs');
(async()=>{
const engine=process.argv[2]||'chrome'; const mode=process.argv[3]||'both';
const browser=await (engine==='chrome'?chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']}):webkit.launch({headless:true,timeout:20000,env:{...process.env,LIBGL_ALWAYS_SOFTWARE:'1',WEBKIT_DISABLE_COMPOSITING_MODE:'1'}}));
const context=await browser.newContext({viewport:{width:1280,height:1000}});
const page=await context.newPage();page.setDefaultTimeout(25000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>console.log('request failed',r.url(),r.failure()?.errorText));page.on('console',m=>{if(m.type()==='error')console.log('console:',m.text().slice(0,400));});
const fixture='data:image/jpeg;base64,'+fs.readFileSync(['face','facing'].includes(mode)?require('path').join(__dirname,'fixtures/portrait.jpg'):require('path').join(__dirname,'fixtures/pose.jpg')).toString('base64');
await page.goto('http://127.0.0.1:8765');
await page.evaluate(({fixture})=>{
 const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
 MediaDevices.prototype.getUserMedia=async()=>{
   const canvas=document.createElement('canvas');document.body.append(canvas);canvas.style.cssText='position:fixed;width:1px;height:1px;bottom:0;pointer-events:none';canvas.width=640;canvas.height=480;const ctx=canvas.getContext('2d');const img=new Image();img.src=fixture;await img.decode();
   window.fixtureVisible=false;
   function draw(){ctx.fillStyle='#303030';ctx.fillRect(0,0,640,480);if(window.fixtureVisible)ctx.drawImage(img,0,0,640,480);requestAnimationFrame(draw);}draw();
   return canvas.captureStream(15);
 };
},{fixture});
try{
console.log('page loaded',engine);console.log('mock installed',await page.evaluate(()=>navigator.mediaDevices.getUserMedia.toString().slice(0,100)));
if(process.env.PRESENCE_DEMO!=='1')await page.setInputFiles('#file',require('path').join(__dirname,'fixtures/test.mp4'));console.log('file set');
await page.waitForFunction(()=>document.getElementById('source').readyState>=2);
console.log('video ready');if(!await page.$eval('#source',e=>e.paused))throw Error('not paused initially');
await page.locator('body').click({position:{x:5,y:100}});await page.keyboard.press('Space');
if(!await page.locator('#debug').isVisible())throw Error('debug shortcut failed');
await page.keyboard.press('Space');if(await page.locator('#debug').isVisible())throw Error('debug hiding failed');
console.log('debug tested');await page.click('#toggleDebug');await page.selectOption('#mode',mode);await page.click('#closeDebug');await page.click('#start');console.log('start clicked');
await page.waitForFunction(()=>!document.getElementById('stop').disabled||!document.getElementById('start').disabled,{},{timeout:90000});if(await page.$eval('#stop',e=>e.disabled))throw Error(await page.$eval('#message',e=>e.textContent));
console.log('engine ready:',await page.$eval('#message',e=>e.textContent));
await page.click('#toggleDebug');await page.waitForTimeout(2000);
if(!await page.$eval('#source',e=>e.paused))throw Error('plays without presence');
await page.evaluate(()=>window.fixtureVisible=true);
await page.waitForFunction(()=>!document.getElementById('source').paused,{},{timeout:20000});
console.log('presence triggers playback');
await page.waitForTimeout(1200);const before=await page.$eval('#source',e=>e.currentTime);
await page.evaluate(()=>window.fixtureVisible=false);
await page.waitForFunction(()=>document.getElementById('source').paused,{},{timeout:12000});
const pausedAt=await page.$eval('#source',e=>e.currentTime);await page.waitForTimeout(500);
if(Math.abs(await page.$eval('#source',e=>e.currentTime)-pausedAt)>.05)throw Error('pause drift');
await page.evaluate(()=>window.fixtureVisible=true);
await page.waitForFunction(()=>!document.getElementById('source').paused,{},{timeout:20000});
console.log('pause + resume OK',before,pausedAt);
console.log(await page.$eval('#metrics',e=>e.textContent));
await page.screenshot({path:require('path').join(__dirname,`fixtures/${engine}.png`)});
if(mode==='facing'){
 await page.locator('#angle').fill('5');
 await page.waitForFunction(()=>document.getElementById('presence').textContent==='Hors tolérance',{},{timeout:20000});
 await page.waitForTimeout(1200);
 if(!await page.$eval('#source',e=>e.paused))throw Error('visible face outside angle still playing');
 console.log('visible face outside tolerance pauses playback');
 await page.locator('#angle').fill('25');
 await page.waitForFunction(()=>!document.getElementById('source').paused,{},{timeout:20000});
 console.log('restored tolerance resumes playback');
}
await page.click('#stop');if(!await page.$eval('#source',e=>e.paused))throw Error('stop failed');
if(errors.length)throw Error(errors.join('\n'));
console.log(engine,'PASS',browser.version());
}catch(e){console.log('FAIL:',e.message);await page.click('#toggleDebug').catch(()=>{});console.log(await page.$eval('#message',e=>e.textContent).catch(()=>''));console.log(await page.$eval('#metrics',e=>e.textContent).catch(()=>''));await page.screenshot({path:require('path').join(__dirname,`fixtures/${engine}-fail.png`)}).catch(()=>{});process.exitCode=1;}finally{await browser.close();}
})();
