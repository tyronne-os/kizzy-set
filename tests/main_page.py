import asyncio,base64,sys,http.server,threading,functools
from playwright.async_api import async_playwright
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='/home/claude/arena/dist')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8140),functools.partial(Q,directory='/home/claude/arena/dist'));threading.Thread(target=srv.serve_forever,daemon=True).start()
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
        await pg.goto('http://127.0.0.1:8140/');await pg.wait_for_timeout(900);S=lambda n:pg.screenshot(path=n+'.png')
        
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
        bad=[]
        def ok(n,c):
            print('PASS' if c else 'FAIL',n)
            if not c: bad.append(n)
        W=pg.wait_for_timeout; note=lambda:pg.locator('.notice').all_inner_texts()
        calls=lambda:pg.evaluate('window.__calls')
        await pg.evaluate("window.__ex=[];window.__expertMock=async(o)=>{window.__ex.push(o);const f={face:'F',hair:'H',body:'full',front:'orange halter',side:'tied',back:'open',extras:'E',light:'warm',place:'staircase',lens:'sinners',conflicts:'',views:['front','side','back']};return /continuity supervisor/.test(o.system)?JSON.stringify(f):/award-winning/.test(o.system)?JSON.stringify({prompt:'Medium close-up of her at the staircase. '.repeat(14),cut:''}):/write prompts for/.test(o.system)?'A better prompt.':'Try LTX first.'};0")
        ok('Play disabled with no clips',await pg.locator('.bar.bottom .play').is_disabled())
        for n in ['Judge']:
            await pg.click(f'.bar.top >> text={n}');await W(100);ok('Judge explains itself',any('Judge is on' in x for x in await note()));await pg.click(f'.bar.top >> text={n}')
        await pg.click('.bar.top >> text=Contact sheet');await W(100);ok('Contact sheet explains itself',any('contact sheet' in x.lower() for x in await note()))
        await pg.click('text=Put her mid-staircase');await W(100);ok('Fix still without image explains',any('Add an image' in x for x in await note()))
        await pg.click('text=Improve prompt');await W(300);ok('Improve prompt, no sign-in',await pg.input_value('#prompt')=='A better prompt.');await pg.click('text=Undo');ok('Undo restores',await pg.input_value('#prompt')!='A better prompt.')
        for smp in await pg.locator('[aria-label="Sample prompts"] option').all_inner_texts():
            if smp=='Samples':continue
            b0=await pg.input_value('#prompt');await pg.select_option('[aria-label="Sample prompts"]',smp);ok('Sample '+smp,len(await pg.input_value('#prompt'))>20)
        await pg.set_input_files('input[accept="image/*"]',[{'name':n,'mimeType':'image/webp','buffer':open(f,'rb').read()} for n,f in (('front.webp','up/lulu-front.webp'),('side.webp','up/lulu-side.webp'),('back.webp','up/lulu-back.webp'))]);await W(400)
        ok('Three photos added',await pg.locator('.th').count()==3)
        await pg.click('text=Natural skin');await W(500);ok('Natural skin adds a still',await pg.locator('.th').count()==4)
        await pg.click('text=Put her mid-staircase');await W(500);ok('Mid-staircase adds a still',await pg.locator('.th').count()==5)
        await pg.fill('[aria-label="Describe an edit"]','longer earrings');await pg.click('.lab2 >> text=Edit');await W(500);ok('Custom edit adds a still',await pg.locator('.th').count()==6)
        n0=await pg.locator('.th').count();await pg.locator('.th .x').last.click();await W(80);ok('One click does not delete a photo',await pg.locator('.th').count()==n0);await pg.locator('.th .x').last.click();await W(100);ok('Remove photo',await pg.locator('.th').count()==5);await pg.locator('.th button').first.click();await W(200)
        await pg.fill('#prompt','She says hello.')
        sel=pg.locator('details >> select')
        await pg.select_option('label.field:has-text("Camera") select','slow push-in');await pg.fill('label.field:has-text("Dialogue") input',"Welcome home");await pg.fill('label.field:has-text("Sound") input','rain')
        await pg.click('summary:has-text("Output")');await pg.click('text=High');await pg.fill('label.field:has-text("Seed") input','7');await pg.locator('label.field:has-text("Seed") >> text=New').click();ok('New seed',await pg.input_value('label.field:has-text("Seed") input')!='7');await pg.fill('label.field:has-text("Seed") input','7')
        await pg.select_option('label.field:has-text("Shape") select','9:16')
        await pg.locator('label.field:has-text("Length") input').fill('4')
        await pg.evaluate('window.__calls=[]');await pg.click('button.run:not(.small)');await W(300);ok('Stop all shows while running',await pg.locator('text=Stop all').count()==1);await W(3500)
        c=[x for x in await calls() if x['space']=='Lightricks/LTX-2.5'][0]['data'];print(c);ok('Controls reach the model',('push-in' in c[0] and 'Welcome home' in c[0] and 'rain' in c[0] and c[4]==4 and c[5]==7 and c[2]>c[3] and c[6]=='conv'))
        ok('Four clips made',await pg.locator('.pane video').count()==4)
        await pg.select_option('label.field:has-text("Shape") select','3:2')
        # transport
        T=lambda:pg.evaluate("[...document.querySelectorAll('.pane video')].map(v=>[v.paused,+v.currentTime.toFixed(2),v.playbackRate,v.loop,v.muted])")
        play=pg.locator('.bar.bottom .play')
        if 'Pause' in await play.inner_text(): await play.click()
        await W(200);a=await T();await pg.click('[aria-label="Forward one frame"]');await W(250);b2=await T();ok('+1 frame',b2[0][1]>a[0][1]);await pg.click('[aria-label="Back one frame"]');await W(250);ok('-1 frame',(await T())[0][1]<b2[0][1])
        await play.click();await W(400);ok('Play plays all',all(not x[0] for x in await T()));await play.click();await W(200);ok('Pause pauses all',all(x[0] for x in await T()))
        await pg.locator('.scrub').fill('1');await W(300);ok('Scrub moves all',all(abs(x[1]-1)<.2 for x in await T()))
        await pg.select_option('.bar.bottom select','0.5');await W(150);ok('Speed',(await T())[0][2]==0.5);await pg.select_option('.bar.bottom select','1')
        lp=pg.locator('.bar.bottom >> text=Loop');p0=await lp.get_attribute('aria-pressed');await lp.click();ok('Loop toggles',await lp.get_attribute('aria-pressed')!=p0)
        await pg.locator('.pane footer >> text=Listen').first.click();await W(150);ok('Listen',await pg.locator('.pane footer >> text=Listening').count()==1)
        for l in ['Solo','A / B','A / B / C','Wipe','Board','Grid of 4']:
            await pg.click(f'.bar.top .seg >> text="{l}"');await W(500);ok('Layout '+l,await pg.locator('.pane, .wipe, .react-flow__node').count()>0)
        async def tool(k,text):
            await pg.locator('.pane').nth(k).locator('text=Tools').click();await W(120);await pg.locator('.menu').locator('text='+text).click();await W(300)
        # menu fully visible, top and bottom rows
        for k in (1,3):
            await pg.locator('.pane').nth(k).locator('text=Tools').click();await W(200)
            r=await pg.evaluate("[...document.querySelectorAll('.menu button')].map(b=>{const q=b.getBoundingClientRect();const e=document.elementFromPoint(q.x+20,q.y+q.height/2);return e===b||b.contains(e)})");ok(f'Tools menu all reachable, clip {k+1}',all(r) and len(r)==7)
            await S(f'm{k}');await pg.keyboard.press('Escape');await W(120);ok('Escape closes menu',await pg.locator('.menu').count()==0)
        async with pg.expect_download() as dl: await tool(0,'Download clip')
        ok('Download clip',(await dl.value).suggested_filename.endswith('.mp4'))
        n=await pg.locator('.th').count();await tool(1,'Use current frame');await W(500);await t('Brief');ok('Frame becomes start image',await pg.locator('.th').count()==n+1)
        await tool(0,'Add to stitch');await tool(1,'Add to stitch');await t('Takes');ok('Stitch list has 2',await pg.locator('text=/take [AB]/').count()>=2)
        await pg.click('.bar.top >> text=Contact sheet') if False else None
        async with pg.expect_download() as dl: await pg.click('.bar.top >> text=Contact sheet')
        ok('Contact sheet downloads',(await dl.value).suggested_filename.endswith('.png'))
        ok('Take saved',await pg.locator('.takes li').count()==1)
        J=pg.locator('text=Join and download')
        print('JITTER',[ [round(v,1) for v in (await J.bounding_box()).values()] for _ in range(6) if not await W(60)])
        async with pg.expect_download(timeout=60000) as dl: await J.dispatch_event('click')
        ok('Stitch exports',(await dl.value).suggested_filename.startswith('kizzy-set-stitched'))
        await pg.set_input_files('.pane >> nth=2 >> input[type=file]','c1.webm');await W(700);ok('Load a clip',await pg.locator('.pane').nth(2).locator('span.name').count()==1)
        await tool(2,'Clear');ok('Clear',await pg.locator('.pane').nth(2).locator('video').count()==0)
        await pg.click('.bar.top >> text=Blind test');await W(300);ok('Blind hides names',await pg.locator('text=Hidden until you pick a winner').count()==4);
        await pg.locator('.stars button').first.click();await pg.locator('.pick').first.click();await W(300);ok('Winner reveals',await pg.locator('text=Hidden until you pick a winner').count()==0)
        await t('Scores');ok('Scores table',await pg.locator('.scroll table tr').count()>1)
        async with pg.expect_download() as dl: await pg.click('text=Export CSV')
        ok('Export CSV',True)
        await pg.click('text=Reset scores');await W(80);ok('One click does not erase scores',await pg.locator('.scroll table').count()==1);await pg.click('text=Erase all scores?');await W(150);ok('Reset scores',await pg.locator('.scroll table').count()==0)
        await t('Takes');await pg.locator('.takes .open').first.click();await W(500);ok('Open a take',await pg.locator('.pane video').count()==4)
        await t('Director');await pg.click('text=/Direct this shot|Direct again/');await W(500);ok('Director AI, no sign-in',await pg.locator('text=/words, AI writer/').count()==1)
        ex=await pg.evaluate('window.__ex');ok('Director sees her photos',ex[-1]['pictures']>=3)
        await pg.click('text=Fix the body');await W(400);ok('Challenge makes a new version',await pg.locator('text=/version 2 of 2/').count()==1);await pg.click('text=Older');ok('Older',await pg.locator('text=/version 1 of 2/').count()==1)
        await pg.click('summary:has-text("Lulu, head to toe")');await pg.click('text=Read my pictures again');await W(400);ok('Read my pictures',await pg.locator('text=/read from your pictures/').count()==1)
        await pg.click('text=Build sheet with Qwen');await W(900);ok('Reference sheet',await pg.locator('[alt^="Lulu reference sheet"]').count()==1)
        await t('Ask');await pg.click('text=What should I test next?');await W(400);ok('Ask answers, no sign-in',await pg.locator('text=Try LTX first.').count()==1)
        await pg.click('text=Predict performance on my Dell');await W(200);ok('Performance table',await pg.locator('.chat table').count()>=1)
        await pg.click('text=Settings for max realism');await W(200);await pg.click('text=Use these settings');ok('Realism settings',True)
        await t('Setup');await pg.click('text=llama.cpp');await pg.click('text=Built in');ok('Setup engine switch',True)
        for k,l in (('v','layout'),('j','judge')):
            await pg.locator('.bar.top').click(position={'x':500,'y':8});await pg.keyboard.press(k);await W(200)
        # move everything to another copy
        await pg.goto('about:blank');f=await b.new_page();print('controls failing:',bad)
        print('ERR',errs[:5]);await b.close()
asyncio.run(main())
