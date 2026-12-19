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
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
 page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
 await page.goto('http://127.0.0.1:'+String(port).trim());
 await page.waitForSelector('#btn-play:enabled');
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
 await page.click('#album-menu');
 await page.waitForSelector('.managing');
 const search=page.locator('#sidebar-search-input');
 await search.fill('demo');
 await page.waitForSelector('#albums-grid-view button');
 await search.fill('missing');
 await page.waitForSelector('#albums-grid-view .drum-empty');
 await page.goto(new URL('../dist/index.html',import.meta.url).href);
 await page.waitForSelector('#tags-open:enabled');
 assert.deepEqual(errors,[]);
 console.log('Lado UI OK');
}finally{server.stdin.end();await browser?.close()}
