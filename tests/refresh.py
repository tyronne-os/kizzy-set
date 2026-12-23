import asyncio,base64,sys,http.server,threading,functools
from playwright.async_api import async_playwright
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='/home/claude/arena/dist')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8161),functools.partial(Q,directory='/home/claude/arena/dist'));threading.Thread(target=srv.serve_forever,daemon=True).start()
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
        await pg.goto('http://127.0.0.1:8161/');await pg.wait_for_timeout(900);S=lambda n:pg.screenshot(path=n+'.png')
        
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
        t=lambda n:pg.click(f'role=tab[name={n}]');W=pg.wait_for_timeout;bad=[]
        def ok(n,c):
            print('PASS' if c else 'FAIL',n)
            if not c: bad.append(n)
        dl=[]
        async def dlg(d): dl.append(d.type);await d.accept()
        pg.on('dialog',dlg)
        EX="()=>{window.__expertMock=async(o)=>{if(window.__slow)await new Promise(r=>setTimeout(r,window.__slow));return JSON.stringify({reply:'Low and smoky, done.',actions:[{do:'fx',set:{warm:0.4}},{do:'design',name:'Velvet Smoke',voice:'low'}]})}}"
        import base64
        AU=base64.b64encode(open('lowm.wav','rb').read()).decode()
        AUD="()=>{const old=window.__dailiesMock;window.__dailiesMock=async(a)=>/TTS|VoxCPM|OmniVoice|drama|Chatterbox|Seed-VC/.test(a.space)?{blob:new Blob([Uint8Array.from(atob('%s'),c=>c.charCodeAt(0))],{type:'audio/wav'}),raw:[null,'ok']}:old(a)}"%AU
        async def arm(): await pg.evaluate(EX);await pg.evaluate(AUD)
        async def re(): await W(500);await pg.reload();await W(1200);await arm()
        await arm()
        await pg.set_input_files('input[accept="image/*"]',[{'name':n,'mimeType':'image/webp','buffer':open(f,'rb').read()} for n,f in (('front.webp','up/lulu-front.webp'),('side.webp','up/lulu-side.webp'))]);await W(300)
        await pg.locator('.th button').nth(2).click()
        await pg.fill('#prompt','My careful unsaved prompt.');await pg.fill('label.field:has-text("Dialogue") input','Welcome');await pg.click('summary:has-text("Output")');await pg.click('text=High');await pg.fill('label.field:has-text("Seed") input','77')
        await pg.select_option('[aria-label="Model for take D"]','sana')
        await pg.click('button.run:not(.small)');await W(3500)
        await pg.set_input_files('.pane >> nth=2 >> input[type=file]','c1.webm');await W(600)
        await pg.locator('.pane').nth(0).locator('text=Tools').click();await pg.locator('.menu >> text=Add to stitch').click()
        await pg.click('.bar.top .seg >> text="A / B / C"');await t('Ask');await pg.click('text=Predict performance on my Dell');await t('Takes')
        await re()
        ok('No warning when nothing is running',dl==[])
        ok('Same tab',await pg.locator('role=tab[name=Takes][selected=true]').count()==1);ok('Same layout',await pg.locator('.pane').count()==3);ok('Stitch list',await pg.locator('.reel ol li').count()==1);ok('Take kept',await pg.locator('.takes li').count()==1)
        ok('Clips still on screen',await pg.locator('.pane video').count()==3);ok('Imported clip kept',await pg.locator('.pane').nth(2).locator('span.name').count()==1)
        v=await pg.evaluate("[...document.querySelectorAll('.pane video')].map(v=>v.videoWidth>0&&v.readyState>1)");ok('Clips playable',all(v))
        await t('Ask');ok('Ask chat',await pg.locator('.chat .msg').count()==2)
        await t('Brief');ok('Prompt',await pg.input_value('#prompt')=='My careful unsaved prompt.');ok('Dialogue',await pg.input_value('label.field:has-text("Dialogue") input')=='Welcome')
        await pg.click('summary:has-text("Output")');ok('Seed and quality',await pg.input_value('label.field:has-text("Seed") input')=='77' and await pg.locator('button[aria-pressed=true]:text-is("High")').count()==1)
        ok('Chosen photo',await pg.locator('.th.on').count()==1 and 'on' in (await pg.locator('.th').nth(1).get_attribute('class')))
        await pg.click('.bar.top .seg >> text="Grid of 4"');ok('Model choice',await pg.input_value('[aria-label="Model for take D"]')=='sana')
        # HOLLA
        await pg.click('text=HOLLA voice studio');await pg.fill('[aria-label^="Talk to"]','smoky lady');await pg.locator('.vchat form >> text=Send').click();await W(2500)
        await pg.fill('[aria-label^="Talk to"]','a half typed thought');await pg.fill('[aria-label="Line or script to say"]','My script');await pg.click('text=Compare all 5');await W(1500)
        await pg.locator('.card:has-text("New voice") input[type=file]').last.set_input_files('hif.wav') if False else None
        nv=pg.locator('.card').filter(has=pg.locator('text=Upload audio or video'));await nv.locator('input[type=file]').set_input_files('hif.wav');await W(500);await pg.fill('[aria-label="Voice name"][placeholder="Name this voice"]','Draft name')
        n=await pg.locator('.vlog .msg').count();await re()
        ok('HOLLA page',await pg.locator('.holla h2').count()==1);ok('Expert chat',await pg.locator('.vlog .msg').count()==n and n>=3);ok('Chat still plays',await pg.locator('.vlog >> text=Play Velvet Smoke').count()==1)
        ok('Half typed message',await pg.input_value('[aria-label^="Talk to"]')=='a half typed thought');ok('Script',await pg.input_value('[aria-label="Line or script to say"]')=='My script')
        ok('Controls',await pg.locator('label.field:has-text("Warmth") b').inner_text()=='40%');ok('Voice still selected',await pg.locator('.voices li.on').count()==1)
        ok('A/B sounds',await pg.locator('[aria-label="Sound for B"]').input_value()!='');await pg.locator('.holla .play').click();await W(300);ok('A/B plays','Stop' in await pg.locator('.holla .play').inner_text());await pg.locator('.holla .play').click()
        ok('Model test results',await pg.locator('.bench .vp:not([disabled])').count()==5)
        ok('Recording being cloned',await pg.locator('svg.trim').count()==1 and await pg.input_value('[placeholder="Name this voice"]')=='Draft name');ok('Permission tick is not remembered',not await pg.locator('.consent input[type=checkbox]').is_checked())
        # refresh while working
        await pg.evaluate('window.__slow=5000');await pg.locator('.vchat form >> text=Send').click();await W(600);await re()
        ok('Asks before leaving mid-work',dl==['beforeunload']);ok('Interrupted chat explains',await pg.locator('.vlog >> text=/refresh cut me off/').count()==1)
        await pg.click('button:text-is("Picture")');dl.clear();await pg.evaluate('window.__delay=4000');await pg.locator('.pane').nth(3).locator('text=Tools').click();await pg.locator('.menu >> text=/Run this/').click();await W(700);await re()
        ok('Interrupted run explains',await pg.locator('text=This run was cut off by a refresh.').count()==1 and dl==['beforeunload']);ok('Other clips untouched',await pg.locator('.pane video').count()==3)
        await t('Takes');await pg.locator('.takes >> text=Delete').first.click();await W(80);k=await pg.locator('.takes li').count();await pg.click('text=Delete for good?');await W(200);ok('Take deletes on second click only',k==1 and await pg.locator('.takes li').count()==0)
        await re();ok('Deleted stays deleted',await pg.locator('.takes li').count()==0)
        print('failing:',bad)
        print('ERR',errs[:5]);await b.close()
asyncio.run(main())
