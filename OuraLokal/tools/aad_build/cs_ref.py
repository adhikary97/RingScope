"""Bessere Referenz fuer cumulative_stress: Eingaben so gewaehlt, dass die 9 Features
nahe fa_model_mean liegen -> variierte, NICHT gesaettigte Ausgaben. Dumpt auch das
Zwischenfeature X (Prozessor-Eingang) fuer einen Schichttest."""
import json, math, warnings, torch, numpy as np, zlib
import os as _os
_MD = _os.environ.get('MODELS') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0')
_OUT = _os.environ.get('GOLDEN_OUT') or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..', '..', 'ring_reader', 'test', 'golden')
_os.makedirs(_OUT, exist_ok=True)

warnings.filterwarnings('ignore')
MP=_os.path.join(_MD, 'cumulative_stress_1_2_2.pt')
m = torch.jit.load(MP, map_location='cpu'); m.eval()
t = lambda x: torch.tensor(x, dtype=torch.float32)
c = lambda x: torch.tensor([[v] for v in x], dtype=torch.float32)
NAN=float('nan'); T0_MS=1577836800_000; EP=840

def case(seed, f):
    """f = dict of 9 target feature levels; build 31-day inputs to hit them."""
    rng=np.random.default_rng(seed)

    gu=[max(0.0, 2.5+f['gu_sd']*math.sin(i*1.3)+0.15*rng.standard_normal()) for i in range(31)]
    rest=[52.0+0.4*math.sin(i) for i in range(31)]
    lhr=[rest[i]*f['nhrmin']*(1+0.01*math.sin(i*2.1)) for i in range(31)]
    ahrv=[60.0+3*math.sin(i*0.7) for i in range(31)]
    lsh=[ahrv[i]/f['mbr']*(1+0.01*math.cos(i*1.7)) for i in range(31)]
    tsd=[f['tsd']*(1+0.02*math.sin(i)) for i in range(31)]

    sfi=[f['sfi']*100*(1+0.05*math.sin(i*1.1)) for i in range(30)]
    nhrv=[f['nhrv']*(1+0.02*math.sin(i*0.9)) for i in range(30)]
    mhq=[f['mhq']*(1+0.02*math.sin(i*1.3)) for i in range(30)]
    iqr=[f['iqr']*(1+0.05*math.sin(i*1.7)) for i in range(30)]
    ntw=[f['ntw']*(1+0.01*math.sin(i*2.3)) for i in range(30)]
    amet=[f['amet']*(1+0.05*math.sin(i*0.5)) for i in range(30)]
    htemp=[34.5+0.2*math.sin(i) for i in range(31)]
    tdev=[0.1]*31; tbase=[0.4]*31

    phases=[float(1+((i//3)%4)) for i in range(EP)]
    hrv_items=[58.0+5*math.sin(i/6.0) for i in range(120)]
    medHR=[52.0+2*math.sin(i/9.0) for i in range(EP)]
    qual=[f['mhq']*100]*EP
    tskin=[33.0+0.3*math.sin(i/7.0) for i in range(EP)]
    args=dict(got_ups=c(gu), lowest_heart_rate=c(lhr), average_hrv=c(ahrv),
      resting_hr_average=c(rest), long_sleep_hrv=c(lsh), highest_temperature=c(htemp),
      temperature_dev=c(tdev), temperature_dev_baseline=c(tbase), total_sleep_duration=c(tsd),
      cycle_phase=c([0.0]*31), interpreted_cycle_phase=c([0.0]*30),
      sleep_fragmentation_index=c(sfi), norm_hrv_medianHR_5min=c(nhrv),
      median_hrv_quality_5min=c(mhq), normalised_iqr=c(iqr), norm_temp_wake=t(ntw),
      average_met_minutes=c(amet), sleep_phase_30_sec=t(phases), hrv_items=t(hrv_items),
      hrv_medianHR_5min=t(medHR), hrv_quality_5min=t(qual), temp_skin=t(tskin),
      temperature_avg=t([34.0]), n_days_to_ovulation=t([NAN]), n_days_to_period=t([NAN]),

      bedtime_start=torch.tensor([T0_MS], dtype=torch.int64),
      temp_skin_timestamps=torch.tensor([T0_MS+30_000*i for i in range(EP)], dtype=torch.int64))
    return args

FM=[0.1046,0.9930,0.2498,1.1227,0.8812,1.4997,0.3919,0.9997,0.9669]
def lv(**kw):
    d=dict(gu_sd=0.9, nhrmin=0.993, sfi=0.25, nhrv=1.123, mhq=0.881, amet=1.50, iqr=0.392, mbr=1.00, ntw=0.967, tsd=25200.0)
    d.update(kw); return d
cases={
 'nahe_mittel': lv(),
 'mild_stress': lv(nhrmin=1.02, sfi=0.33, nhrv=1.17, mhq=0.83, iqr=0.30, ntw=0.95),
 'gut_erholt':  lv(nhrmin=0.96, sfi=0.18, nhrv=1.07, mhq=0.93, iqr=0.47, ntw=0.98),
 'gemischt_a':  lv(nhrmin=1.00, sfi=0.28, nhrv=1.15, mhq=0.86, amet=1.35, iqr=0.34, mbr=0.98, ntw=0.96),
 'gemischt_b':  lv(nhrmin=0.98, sfi=0.22, nhrv=1.10, mhq=0.90, amet=1.62, iqr=0.44, mbr=1.02, ntw=0.975),
 'temp_hoch':   lv(ntw=1.00, mhq=0.85, sfi=0.30),
 'iqr_tief':    lv(iqr=0.25, nhrv=1.16, sfi=0.31),
 'ausgeglichen2': lv(gu_sd=0.6, nhrmin=0.995, sfi=0.24, nhrv=1.12, mhq=0.885, amet=1.49, iqr=0.40, mbr=1.001, ntw=0.968),
}
out={}
for name,f in cases.items():
    args=case(zlib.crc32(name.encode())&0xffff, f)
    try:
        with torch.no_grad(): o=m(**args)
        vals=[float(x.flatten()[0]) for x in o]

        print(f"{name:14s} score={vals[0]:6.1f}  contrib={[round(vals[i],1) for i in range(1,6)]}  ui={[round(vals[i],1) for i in range(12,17)]}")

        ser={k:(v.flatten().tolist()) for k,v in args.items()}
        outs=[None if (isinstance(x,float) and x!=x) else x for x in
              [ (o[i].flatten().tolist() if o[i].numel()>1 else float(o[i].flatten()[0])) for i in range(len(o))]]
        out[name]={'args':ser,'out':outs}
    except Exception as e:
        print(f"{name:14s} FEHLER {str(e)[-120:]}")
def clean(o):
    if isinstance(o, float):
        return None if (o != o or o in (float('inf'), float('-inf'))) else o
    if isinstance(o, list):
        return [clean(x) for x in o]
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    return o
json.dump(clean(out), open(_os.path.join(_OUT, 'cumstress_golden.json'), 'w'), allow_nan=False)
print('cases:', len(out), '-> golden_cumstress.json (NaN->null)')
