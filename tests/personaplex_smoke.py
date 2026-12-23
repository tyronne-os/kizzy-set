import sys,types,torch,numpy as np
sys.path.insert(0,'/home/claude/ppspace')
sp=types.ModuleType('spaces'); sp.GPU=lambda **k:(lambda f:f); sys.modules['spaces']=sp
import huggingface_hub
def bad(*a,**k): raise RuntimeError('401 gated')
huggingface_hub.hf_hub_download=bad
import app; print('no-token status:',app.status()[:60])
from moshi.models import loaders
loaders._lm_kwargs.update(dim=128,num_heads=4,num_layers=2,depformer_dim=64,depformer_num_heads=4,depformer_num_layers=1)
loaders.load_model=lambda m,f:None
app.DEVICE='cpu'; S=app.S; S['error']=None
S['mimi'],S['mimi2']=(loaders.get_mimi('x.safetensors','cpu') for _ in range(2))
S['lm']=loaders.get_moshi_lm(None,device='cpu',dtype=torch.float32).eval()
class T:
    encode=lambda s,x:[5]*20
    id_to_piece=lambda s,i:'\u2581w'
S['tok']=T()
import sphn; t=np.arange(24000*3)/24000
sphn.write_wav('/tmp/u.wav',(0.2*np.sin(2*np.pi*200*t)).astype(np.float32),24000)
(sr,x),txt=app.talk('/tmp/u.wav','You are kind.',voice_audio='/tmp/u.wav',reply_seconds=4)
print('ok',sr,x.shape,x.dtype,len(txt), 'gpu',app.gpu_time('/tmp/u.wav'))
