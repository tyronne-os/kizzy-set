import asyncio,base64,sys,http.server,threading,functools
from playwright.async_api import async_playwright
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='/home/claude/arena/dist')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8129),functools.partial(Q,directory='/home/claude/arena/dist'));threading.Thread(target=srv.serve_forever,daemon=True).start()
clips=[base64.b64encode(open(f'c{i}.webm','rb').read()).decode() for i in range(4)]
img=base64.b64encode(open('up/lulu-side.webp','rb').read()).decode()
mock='''window.__calls=[];window.__delay=700;window.__dailiesMock=async({space,api,data,onStage,register})=>{window.__calls.push({space,api,data:data.map(d=>d instanceof Blob?'BLOB:'+d.type:d)});
const B=(b,t)=>new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],{type:t});let dead;const c=new Promise((_,j)=>dead=()=>j(new Error('Cancelled')));register&&register(dead);
if(/Qwen3-TTS|VoxCPM|Seed-VC|OmniVoice|drama-3|Chatterbox|personaplex/.test(space)){await new Promise(r=>setTimeout(r,150));return{blob:B(AU,'audio/wav'),raw:[null,'ok']}}if(/qwen/.test(space))return{blob:B(IMG,'image/webp')};
onStage({stage:'In line, 2 ahead',frac:null});const W=ms=>Promise.race([new Promise(r=>setTimeout(r,ms)),c]);await W(window.__delay);onStage({stage:'Rendering',frac:.45});await W(window.__delay);
if(window.__fail&&space.includes(window.__fail))throw new Error('You have exceeded your GPU quota (60s requested vs. 12s left).');
const k=/LTX/.test(space)?0:/SANA/.test(space)?1:/kandinsky/i.test(space)?2:3;return{blob:B(CL[k],'video/webm')}};'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']);pg=await b.new_page(viewport={'width':1500,'height':900})
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script('const AU="%s";const CL=%s;const IMG="%s";'%(base64.b64encode(open('out.wav','rb').read()).decode(),clips,img)+mock)
        await pg.goto('http://127.0.0.1:8129/');await pg.wait_for_timeout(900);S=lambda n:pg.screenshot(path=n+'.png')
        
        import json
        await pg.route('https://huggingface.co/api/**',lambda r:r.fulfill(json=[],headers={'access-control-allow-origin':'*'}))
        bodies=[]
        async def ll(r):
            if r.request.method=='OPTIONS': return await r.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'})
            H={'access-control-allow-origin':'*'}
            if 'models' in r.request.url: return await r.fulfill(json={'data':[{'id':'q'}]},headers=H)
            d=json.loads(r.request.post_data);bodies.append(d);sy=d['messages'][0]['content']
            c=json.dumps({'face':'F','hair':'H','body':'full hourglass, natural proportions','front':'orange halter gown','side':'tied nape','back':'open back','extras':'E','light':'warm','place':'staircase','lens':'sinners','conflicts':'','views':['front','side','back']}) if 'continuity supervisor' in sy else 'ok '+json.dumps({'prompt':'Full-length frame on a staircase. '+'She climbs the red steps slowly and with care, '*9,'cut':''})
            await r.fulfill(json={'choices':[{'message':{'content':c}}]},headers=H)
        await pg.route('http://localhost:8080/**',ll)
        t=lambda n:pg.click(f'role=tab[name={n}]')
        await pg.set_input_files('input[accept="image/*"]',[{'name':'lulu-front.webp','mimeType':'image/webp','buffer':open('up/lulu-front.webp','rb').read()}]);await pg.wait_for_timeout(500)
        await pg.evaluate("()=>{const o=AudioBufferSourceNode.prototype.start;window.__st=0;AudioBufferSourceNode.prototype.start=function(...a){if(!(this.context instanceof OfflineAudioContext))window.__st++;return o.apply(this,a)}}")
        await pg.click('text=HOLLA voice studio')
        async def ask(q):
            await pg.fill('.vchat input',q);await pg.click('.vchat form button');await pg.wait_for_timeout(2600)
        await pg.click('text=Invent a voice');await pg.fill('[placeholder="Name, such as Lulu"]','Lulu');await pg.click('text=Create and save');await pg.wait_for_timeout(1500)
        await S('n0')
        await pg.click('text=Compare all 5');await pg.wait_for_timeout(1800);print('bench',await pg.locator('.bench li small').all_inner_texts());print([(c['space'],len(c['data'])) for c in (await pg.evaluate('window.__calls'))[-5:]])
        await pg.locator('.bench li').nth(3).get_by_text('B',exact=True).click();await pg.locator('.bench li').nth(2).get_by_text('Use',exact=True).click();print('engine',await pg.locator('[aria-label="Voice model"]').input_value())
        await pg.evaluate(open('relay.js').read())
        await pg.click('text=Providers');await pg.fill('[aria-label="NVIDIA NIM API key"]','nvapi-bad');await pg.locator('.provider').first.get_by_text('Connect').click();await pg.wait_for_timeout(300);print(await pg.locator('.provider').first.inner_text())
        await pg.fill('[aria-label="NVIDIA NIM API key"]','export NVIDIA_API_KEY="nvapi-good-9876"');await pg.locator('.provider').first.get_by_text('Connect').click();await pg.wait_for_timeout(300);print('sent',(await pg.evaluate('window.__rl'))[-1]);print('brain',await pg.locator('[aria-label=Brain]').input_value());await S('n1');await pg.locator('.prov >> text=Close').click()
        await ask('make it smoky');print(await pg.locator('.vlog .msg').all_inner_texts());print('stored in localStorage?',await pg.evaluate("localStorage.getItem('holla.nvidia')"))
        await pg.select_option('[aria-label=Brain]','persona');print('mic',await pg.locator('.mic').inner_text());await pg.click('.mic');await pg.wait_for_timeout(1200);await pg.click('.mic');await pg.wait_for_timeout(2500);print((await pg.locator('.vlog .msg').all_inner_texts())[-2:]);print([ (c['space'],[str(x)[:30] for x in c['data']]) for c in (await pg.evaluate('window.__calls'))[-1:]])
        async with pg.expect_download() as dl: await pg.click('text=Back up voices')
        await (await dl.value).save_as('bk.json')
        await pg.evaluate("indexedDB.deleteDatabase('holla')");await pg.reload();await pg.click('text=HOLLA voice studio');await pg.wait_for_timeout(500);n=await pg.locator('.face').count();await pg.set_input_files('input[accept*=json]','bk.json');await pg.wait_for_timeout(700);print('restore',n,'->',await pg.locator('.face').count(),await pg.locator('.notice').all_inner_texts())
        await pg.set_viewport_size({'width':390,'height':844});await pg.wait_for_timeout(300);print('phone',await pg.evaluate('document.documentElement.scrollWidth'))
        print('ERR',errs[:6]);await b.close()
asyncio.run(main())
