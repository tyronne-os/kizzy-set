import asyncio,base64,sys,http.server,threading,functools
from playwright.async_api import async_playwright
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='/home/claude/arena/dist')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8125),functools.partial(Q,directory='/home/claude/arena/dist'));threading.Thread(target=srv.serve_forever,daemon=True).start()
clips=[base64.b64encode(open(f'c{i}.webm','rb').read()).decode() for i in range(4)]
img=base64.b64encode(open('up/lulu-side.webp','rb').read()).decode()
mock='''window.__calls=[];window.__delay=700;window.__dailiesMock=async({space,api,data,onStage,register})=>{window.__calls.push({space,api,data:data.map(d=>d instanceof Blob?'BLOB:'+d.type:d)});
const B=(b,t)=>new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],{type:t});let dead;const c=new Promise((_,j)=>dead=()=>j(new Error('Cancelled')));register&&register(dead);
if(/qwen/.test(space))return{blob:B(IMG,'image/webp')};
onStage({stage:'In line, 2 ahead',frac:null});const W=ms=>Promise.race([new Promise(r=>setTimeout(r,ms)),c]);await W(window.__delay);onStage({stage:'Rendering',frac:.45});await W(window.__delay);
if(window.__fail&&space.includes(window.__fail))throw new Error('You have exceeded your GPU quota (60s requested vs. 12s left).');
const k=/LTX/.test(space)?0:/SANA/.test(space)?1:/kandinsky/i.test(space)?2:3;return{blob:B(CL[k],'video/webm')}};'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']);pg=await b.new_page(viewport={'width':1500,'height':900})
        errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script('const CL=%s;const IMG="%s";'%(clips,img)+mock)
        await pg.goto('http://127.0.0.1:8125/');await pg.wait_for_timeout(900);S=lambda n:pg.screenshot(path=n+'.png')
        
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
        await pg.set_input_files('input[accept="image/*"]',[{'name':n,'mimeType':'image/webp','buffer':open(f,'rb').read()} for n,f in (('lulu-diamond-2.jpg','up/lulu-front.webp'),('lulu-side.jpg','up/lulu-side.webp'),('lulu-theback-4.jpg','up/lulu-back.webp'))]);await pg.wait_for_timeout(500)
        await t('Director');await S('d0');await pg.fill('#idea','She walks up the stairs, then turns around and says "Come find me."')
        await pg.click('text=Direct this shot');await pg.wait_for_timeout(600);print('OFFLINE',await pg.input_value('[aria-label="Directed prompt"]'));print(await pg.locator('.notice').all_inner_texts())
        await S('d1');await pg.click('text=Fix the body');await pg.wait_for_timeout(400);print(await pg.locator('.push').nth(1).inner_text())
        await t('Setup');await pg.click('text=llama.cpp');await t('Director');await pg.click('text=Direct again from my prompt');await pg.wait_for_timeout(1500)
        print('ONLINE',len(bodies),[len(b['messages'][1]['content'])-1 for b in bodies],(await pg.input_value('[aria-label="Directed prompt"]'))[-700:])
        await pg.fill('[aria-label="Tell the director what to change"]','her voice sounds too young');await pg.click('text=Try again');await pg.wait_for_timeout(900);print('challenge sent','too young' in bodies[-1]['messages'][1]['content'][0]['text'])
        await pg.locator('.dir').evaluate('e=>e.parentElement.scrollTop=560');await S('d2')
        await pg.evaluate('window.__calls=[]');await pg.click('text=Build sheet with Qwen');await pg.wait_for_timeout(900);await pg.locator('.dir').evaluate('e=>e.parentElement.scrollTop=9999');await S('d3')
        await pg.click('button.run:not(.small)');await pg.wait_for_timeout(2500);c=[x for x in await pg.evaluate('window.__calls') if 'reference' in x['space']][0]['data'];print(c[0][:420]);print(c[1:])
        print('ERR',errs[:5]);await b.close()
asyncio.run(main())
