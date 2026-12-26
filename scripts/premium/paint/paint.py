"""Local paint-over: SDXL base 1.0 on the CPU, image-to-image inside a mask. Loads once, runs a list of jobs (JSON)."""
import json, os, sys, time, torch, numpy as np
from PIL import Image, ImageFilter
from diffusers import StableDiffusionXLPipeline, AutoencoderKL, DPMSolverMultistepScheduler
M = os.environ.get('SDXL_MODEL', 'sdxl')  # folder with SDXL base 1.0 in diffusers layout
torch.set_num_threads(4)
def load():
    vae = AutoencoderKL.from_pretrained(M + '/vae', torch_dtype=torch.float32); p = StableDiffusionXLPipeline.from_pretrained(M, vae=vae, torch_dtype=torch.bfloat16, add_watermarker=False); p.vae.to(torch.float32); p.scheduler = DPMSolverMultistepScheduler.from_config(p.scheduler.config, use_karras_sigmas=True, algorithm_type='dpmsolver++')
    p.unet.to(memory_format=torch.channels_last); p.set_progress_bar_config(disable=True); return p
PIPE = None
@torch.no_grad()
def run(j):
    """init: picture; mask: white = may change (soft edges = less change); strength; steps; prompt; negative; seed; guidance; out"""
    global PIPE; PIPE = PIPE or load(); p = PIPE; t0 = time.time()
    im = Image.open(j['init']).convert('RGB'); W, H = im.size; assert W % 64 == 0 and H % 64 == 0
    vae = p.vae; x = torch.from_numpy(np.asarray(im)).float().permute(2, 0, 1)[None] / 127.5 - 1
    z0 = vae.encode(x).latent_dist.mode() * vae.config.scaling_factor
    m = Image.open(j['mask']).convert('L').resize((W // 8, H // 8), Image.BOX) if j.get('mask') else Image.new('L', (W // 8, H // 8), 255)
    m = torch.from_numpy(np.asarray(m)).float()[None, None] / 255
    pe, ne, pp, np_ = p.encode_prompt(j['prompt'], negative_prompt=j.get('negative', ''), do_classifier_free_guidance=True, num_images_per_prompt=1, device='cpu')
    ids = torch.tensor([[H, W, 0, 0, H, W]], dtype=torch.bfloat16); emb = torch.cat([ne, pe]).to(torch.bfloat16); add = {'text_embeds': torch.cat([np_, pp]).to(torch.bfloat16), 'time_ids': torch.cat([ids, ids])}
    s = p.scheduler; s.set_timesteps(j.get('steps', 30)); st = j.get('strength', .5); k = max(0, len(s.timesteps) - round(len(s.timesteps) * st)); ts = s.timesteps[k:]
    if hasattr(s, 'set_begin_index'): s.set_begin_index(k)
    g = torch.Generator().manual_seed(j.get('seed', 1)); noise = torch.randn(z0.shape, generator=g); z = s.add_noise(z0, noise, ts[:1]) if st < 1 else noise * s.init_noise_sigma; cfg = j.get('guidance', 6)
    for i, t in enumerate(ts):
        inp = s.scale_model_input(torch.cat([z, z]), t).to(torch.bfloat16).to(memory_format=torch.channels_last); e = p.unet(inp, t, encoder_hidden_states=emb, added_cond_kwargs=add).sample.float(); u, c = e.chunk(2)
        z = s.step(u + cfg * (c - u), t, z, generator=g).prev_sample
        # The soft mask works as a "how much may change" map: a value of .5 frees that spot only in the last half of the steps.
        if i < len(ts) - 1: free = (m > (1 - (i + 1) / len(ts)) * .98 if j.get('graded') else m > .5).float(); z = z * free + s.add_noise(z0, noise, ts[i + 1:i + 2]) * (1 - free)
        else: free = (m > .02).float() if j.get('graded') else (m > .5).float(); z = z * free + z0 * (1 - free)
    o = vae.decode(z.float() / vae.config.scaling_factor).sample[0].permute(1, 2, 0).clamp(-1, 1).numpy(); Image.fromarray(((o + 1) * 127.5).round().astype('uint8')).save(j['out']); print(j['out'], f'{time.time() - t0:.0f}s', len(ts), 'steps', flush=True)
if __name__ == '__main__':
    for j in json.load(open(sys.argv[1])):
        if not os.path.exists(j['out']): run(j)  # a stopped list goes on where it was
