import {chromium} from "playwright-core";
import {spawn} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";

const server=spawn("python",["-u","-c",`
import tempfile, server, wave, io, threading, sys
with tempfile.TemporaryDirectory() as root:
    with server.make_server(0,root) as http:
        library=http.library
        album=library.create({'title':'Demo'})
        data=io.BytesIO()
        with wave.open(data,'wb') as wav:
            wav.setparams((1,2,8000,0,'NONE','NONE'))
            wav.writeframes(bytes(160000))
        data.seek(0)
        library.upload(album['id'],'Song.wav',data,160044)
        library.create({'title':'Second'})
        library.create({'title':'Third'})
        print(http.server_port)
        thread=threading.Thread(target=http.serve_forever)
        thread.start()
        sys.stdin.read()
        http.shutdown()
        thread.join()
`],{stdio:['pipe','pipe','inherit']});
let browser;
try {
 const [port]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped')})]);
 const executablePath=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(p=>p&&existsSync(p));
 browser=await chromium.launch({executablePath});
 const page=await browser.newPage();
 page.setDefaultTimeout(4000);
 async function checkTags(){
   await page.click('#tags-open');
   await page.fill('#tag-name','Jazz');
   await page.click('#tag-create-form button');
   await page.waitForSelector('#tag-edit-mode:enabled');
   await page.click('#tag-edit-mode');
   await page.selectOption('#tag-original','Jazz');
   assert.equal(await page.inputValue('#tag-name'),'Jazz');
   await page.fill('#tag-name','Live');
   await page.click('#tag-create-form button');
   await page.waitForSelector('#tag-list .tag-chip:has-text("Live")');
   await page.click('#tags-modal .modal-close-btn');
   await page.reload();
   await page.click('#tags-open');
   await page.waitForSelector('#tag-list .tag-chip:has-text("Live")');
   await page.click('#tags-modal .modal-close-btn');
 }
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
 page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
 await page.goto('http://127.0.0.1:'+String(port).trim());
 await page.waitForSelector('#btn-play:enabled');
 const downloads = page.locator('#tracks-panel');
 let requestedTitle, requestedAlbum, submitted, completedAt=0;
 const jobs=[];
 await page.route('**/api/downloads/*', route => {
   const action = route.request().url().split('/').pop();
   const data=route.request().postDataJSON();
   let json;
   if(action==='queue'){
     if (completedAt && Date.now()>completedAt) Object.assign(jobs[0],{state:'done',file:'test.mp3'});
     json={jobs,paused:false};
   } else if (action === 'start') {
     requestedAlbum = data.albumId;
     requestedTitle = data.title;
     json={id:'test',state:'loading',batch:'single',albumId:data.albumId,title:data.title,format:'mp3'};
     jobs.push(json);
     completedAt=Date.now()+950;
   } else if(action==='playlist'){
     json={url:'https://www.youtube.com/playlist?list=PLdemo',title:'Demo playlist',known:{'0123456789A':['mp3']},
       entries:['First','Second','Third','Unavailable'].map((title,i)=>({title,index:i+1,id:'0123456789'+'ABCD'[i],reason:i===3?'Недоступно':''}))};
   } else if(action==='batch'){
     submitted=data;
     json={id:'entry',state:'queued',batch:'multi',albumId:requestedAlbum,format:'mp3',title:data.entries[0].title,playlistId:'PLdemo',playlistTitle:data.playlistTitle,count:1,skipped:0};
     jobs.push(json);
   } else json={title:'Test video',channel:'Test',duration:91,
     url:'https://youtu.be/0123456789A',embedUrl:'about:blank',thumbnail:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>'};
   return route.fulfill({json});
 });
 await page.click('#tracks-open');
 assert.equal(await page.textContent('#library-title'),'Треки');
 await page.click('#tracks-loose');
 await page.waitForSelector('.drum-empty');
 const chooser = page.waitForEvent('filechooser');
 await page.click('#local-import');
 await (await chooser).setFiles({name:'Artist - Example.wav',mimeType:'audio/wav',buffer:Buffer.from('RIFFdata')});
 await page.waitForSelector('.drum-item-title:has-text("Example")');
 await page.click('.track-more');
 await page.click('#track-menu [data-action=move]');
 const picker = page.locator('#move-target-album');
 assert.equal(await page.locator('.move-tracks-form select').count(),0);
 assert.equal(await picker.getByRole('radio').count(),3);
 await picker.getByText('Second').click();
 assert.ok(await picker.getByRole('radio',{name:/Second/}).isChecked());
 const selectedAlbum = await picker.locator('input:checked').inputValue();
 await page.click('.move-tracks-form [type=submit]');
 await page.waitForSelector('.move-tracks-form',{state:'hidden'});
 assert.equal(await page.inputValue('#library-album-select'),selectedAlbum);
 await page.click('#tracks-all');
 assert.equal(await page.locator('.drum-item').count(),2);
 await page.click('#download-open');
 await page.fill('#download-url','https://youtu.be/0123456789A');
 await page.waitForSelector('#download-title');
 assert.equal(await page.inputValue('#download-title'),'Test video');
 await page.fill('#download-title','Другой трек');
 await page.click('.reset-title');
 assert.equal(await page.inputValue('#download-title'),'Test video');
 await page.fill('#download-title','Мой трек');
 await downloads.locator('.download-cover').click();
 await downloads.locator('iframe').waitFor();
 assert.equal(await page.inputValue('#download-album'),'loose');
 const [destination] = await page.selectOption('#download-album',{label:'Second'});
 await downloads.getByLabel('Формат аудио').selectOption('mp3');
 await downloads.locator('.btn-primary').click();
 await downloads.locator('progress').waitFor();
 assert.equal(requestedTitle,'Мой трек');
 assert.equal(requestedAlbum,destination);
 assert.ok(await page.isDisabled('#download-album'));
 await page.click('#downloads-back');
 await downloads.locator('iframe').waitFor({state:'detached'});
 await page.click('#download-open');
 await downloads.getByText(/test\.mp3/).waitFor();
 await downloads.getByText('Перейти в «Second» →').click();
 assert.equal(await page.inputValue('#library-album-select'),destination);
 await downloads.waitFor({state:'hidden'});
 await page.keyboard.press('Escape');
 await page.click('#downloads-nav');
 await page.fill('#download-url','https://youtube.com/watch?v=0123456789A&list=PLdemo');
 await page.getByText('Весь плейлист').click();
 await page.waitForSelector('.playlist-row');
 assert.equal(await page.locator('.playlist-row input:checked').count(),2);
 assert.equal(await page.locator('.playlist-row input[type=checkbox]:disabled').count(),2);
 await page.getByLabel('Выбрать Third').uncheck();
 await page.getByLabel('Название трека 2').fill('Edited');
 await page.selectOption('#download-album','new');
 assert.equal(await page.inputValue('#new-album-name'),'Demo playlist');
 for(const width of [1280,390,320]){
   await page.setViewportSize({width,height:800});
   assert.ok(await downloads.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 }
 await page.setViewportSize({width:1280,height:800});
 await downloads.locator('.btn-primary').click();
 await page.waitForSelector('.queue-group');
 assert.equal(submitted.newAlbum.title,'Demo playlist');
 assert.deepEqual(submitted.entries,[{id:'0123456789B',title:'Edited',displayTitle:'Second'}]);
 await downloads.getByText('Проверить обновления').click();
 await page.waitForSelector('.playlist-row');
 assert.equal(await page.inputValue('#download-album'),destination);
 await page.click('#downloads-nav');
 await page.unroute('**/api/downloads/*');
 await checkTags();
 await page.click('#btn-play');
 await page.waitForSelector('.player-card.playing');
 await page.click('#btn-shuffle');
 await page.waitForSelector('#btn-shuffle[aria-pressed=true]');
 await page.click('#btn-repeat');
 assert.notEqual(await page.getAttribute('#btn-repeat','data-mode'),'all');
 await page.click('#btn-volume');
 assert.equal(await page.inputValue('#volume-track'),'0');
 await page.click('#btn-volume');
 await page.click('#btn-play');
 await page.waitForSelector('.player-card:not(.playing)');
 await page.waitForSelector('#timeline-track:enabled', {state:'attached'});
 await page.locator('#timeline-track').press('ArrowRight');
 await page.waitForFunction(() => Number(document.querySelector('#timeline-track').value) >= 0.49);
 for (const width of [1280,390]) {
   await page.setViewportSize({width,height:800});
   const arrow=page.locator('#album-next');
   if(width===390) await page.reload();
   await arrow.waitFor({state:'visible'});
   const box=await arrow.boundingBox();
   assert.ok(box.width>=44 && box.height>100);
   const before=await page.textContent('#album-frame-title');
   const titles=await arrow.evaluate(button=>{
     const title=()=>document.querySelector('#album-frame-title').textContent;
     return Array.from({length:3},()=>{button.click();return title()});
   });
   assert.equal(new Set(titles).size,3);
   assert.equal(titles[2],before);
   await page.mouse.click(box.x+box.width/2,box.y+10);
   assert.equal(await page.textContent('#album-frame-title'),titles[0]);
   await page.keyboard.press('ArrowLeft');
   assert.equal(await page.textContent('#album-frame-title'),before);
 }
 await page.setViewportSize({width:1280,height:800});
 await page.click('#album-menu');
 await page.waitForSelector('.managing');
 const search=page.locator('#sidebar-search-input');
 await search.fill('demo');
 await page.waitForSelector('#albums-grid-view button');
 await search.fill('missing');
 await page.waitForSelector('#albums-grid-view .drum-empty');
 await page.goto(new URL('../dist/index.html',import.meta.url).href);
 await page.waitForSelector('#tags-open:enabled');
 await checkTags();
 assert.deepEqual(errors,[]);
 console.log('Lado UI OK');
}finally{server.stdin.end();await browser?.close()}
