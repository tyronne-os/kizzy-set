import asyncio,base64,sys,http.server,threading,functools
from playwright.async_api import async_playwright
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='/home/claude/arena/dist')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8130),functools.partial(Q,directory='/home/claude/arena/dist'));threading.Thread(target=srv.serve_forever,daemon=True).start()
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
        await pg.goto('http://127.0.0.1:8130/');await pg.wait_for_timeout(900);S=lambda n:pg.screenshot(path=n+'.png')
        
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
            await pg.fill('.vchat form input[aria-label^=Talk]',q);await pg.locator('.vchat form >> text=Make it').last.click();await pg.wait_for_timeout(2600)
        await pg.click('text=Invent a voice');await pg.fill('[placeholder="Name, such as Lulu"]','Lulu');await pg.click('text=Create and save');await pg.wait_for_timeout(1500)
        await pg.evaluate(open('expert.js').read())
        await S('e0');print('signin buttons',await pg.locator('.vchat >> text=/sign in/i').count())
        await pg.set_input_files('.vchat input[type=file]','lowm.wav');await pg.wait_for_timeout(3500);print('LOW',await pg.locator('.heard').inner_text())
        ex=await pg.evaluate('window.__ex');print(ex[-1]['system'][-560:-1]);print(await pg.locator('.vlog .msg').all_inner_texts());await S('e1')
        await ask('hello');await ask('give me options for a villain');await pg.wait_for_timeout(500);print((await pg.locator('.vlog .msg').all_inner_texts())[-1])
        await ask('master for audiobook');await pg.wait_for_timeout(1500);print((await pg.locator('.vlog .msg').all_inner_texts())[-1]);await S('e2')
        await ask('use https://www.youtube.com/watch?v=dQw4w9WgXcQ at 2:15 but younger');print((await pg.locator('.vlog .msg').all_inner_texts())[-1][:90],await pg.locator('.cue iframe').get_attribute('src'));await S('e3')
        await pg.evaluate("async()=>{const c=new AudioContext();const b=await c.decodeAudioData(await (await fetch('data:audio/wav;base64,'+window.__hif)).arrayBuffer());navigator.mediaDevices.getDisplayMedia=async()=>{const s=c.createBufferSource();s.buffer=b;s.loop=true;const d=c.createMediaStreamDestination();s.connect(d);s.start();return d.stream}}")
        await pg.click('text=Listen for 15 seconds');await pg.wait_for_timeout(19500);print('HIGH',await pg.locator('.heard').inner_text());print((await pg.evaluate('window.__ex'))[-1]['text'])
        await pg.click('text=I have permission, clone it exactly');await pg.wait_for_timeout(600);print('clone blocked until confirmed',await pg.locator('text=Clone and save').first.is_disabled())
        await ask('https://www.audible.com/pd/x 1:02:10');await pg.wait_for_timeout(500);print((await pg.locator('.vlog .msg').all_inner_texts())[-1])
        await pg.set_viewport_size({'width':390,'height':844});await pg.wait_for_timeout(300);print('phone',await pg.evaluate('document.documentElement.scrollWidth'))
        print('ERR',errs[:6]);await b.close()
asyncio.run(main())
