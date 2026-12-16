import time,numpy as np,jiwer,torch
from datasets import load_dataset
from transformers import pipeline
from transformers.models.whisper.english_normalizer import BasicTextNormalizer
N=BasicTextNormalizer();ds=load_dataset("hf-internal-testing/librispeech_asr_dummy","clean",split="validation")
refs=[N(x) for x in ds["text"]];auds=[np.asarray(a["array"],np.float32) for a in ds["audio"]];rng=np.random.default_rng(0)
def noisy(a,snr):return a+rng.normal(0,np.sqrt(np.mean(a**2)/10**(snr/10)),a.shape).astype(np.float32) if snr else a
dev=0 if torch.cuda.is_available() else -1;rows=["| Model | Noise (SNR dB) | WER | Sec/clip |","|---|---|---|---|"]
for m in ["openai/whisper-tiny.en","openai/whisper-base.en"]:
    p=pipeline("automatic-speech-recognition",m,device=dev)
    for snr in [None,20,10,5]:
        t=time.time();hyp=[N(p({"raw":noisy(a,snr),"sampling_rate":16000})["text"]) for a in auds]
        rows.append(f"| {m.split('/')[1]} | {snr or 'clean'} | {jiwer.wer(refs,hyp):.3f} | {(time.time()-t)/len(auds):.2f} |")
print(f"## Speech-to-text WER (LibriSpeech sample, {len(auds)} clips, white noise)\n\n"+"\n".join(rows))
