// @ts-nocheck

import * as D from './dspV2.ts';
import { ALL, KEEP } from './columns.ts';
import { buildV2Scalars } from '../config/userProfile.ts';
export interface Tensor { data: Float64Array; shape: number[]; }
export interface Inputs { acm_v: Tensor; acm_t: Tensor; ibi_v: Tensor; ibi_t: Tensor; tmp_v: Tensor; tmp_t: Tensor; scal: Tensor; bed: Tensor; }
const fr=D.fr;
const NAN=NaN, INT64_MIN=-9223372036854775808;

function dropBadStartEnd(time, values, ncol){
  const n=time.length;
  let startIdx=0, mn=time[0]; const q=Math.floor(n/4);
  for(let i=0;i<q;i++) if(time[i]<mn){ mn=time[i]; startIdx=i; }
  const o3=Math.floor(n*3/4); let endIdx=o3, mx=time[o3];
  for(let i=o3;i<n;i++) if(time[i]>mx){ mx=time[i]; endIdx=i; }
  const t2=time.slice(startIdx,endIdx+1);
  const v2=[]; for(let i=startIdx;i<=endIdx;i++) v2.push(values.slice(i*ncol,i*ncol+ncol));
  return {time:t2, values:v2};
}
function fixTime(timeIn){
  const time=Float64Array.from(timeIn); const n=time.length;
  const tdiff=new Float64Array(n); tdiff[0]=time[0]-(time[0]-1); for(let i=1;i<n;i++) tdiff[i]=time[i]-time[i-1];
  const idxAll=[]; for(let i=0;i<n;i++) if(tdiff[i]<=0) idxAll.push(i);
  let i=0;
  while(i<idxAll.length){
    const start=idxAll[i]; const tstart=time[start-1];
    let stop=n; for(let k=start;k<n;k++){ if(time[k]>tstart){ stop=k; break; } }
    const cnt=stop-start;
    let tstop0; if(start+cnt<n) tstop0=time[stop]; else tstop0=tstart+1;

    const tstop1=(tstop0>tstart+1)? tstart+1 : tstop0;

    const lin=D.linspaceInt(tstart, tstop1, cnt+2);
    for(let k=0;k<cnt;k++) time[start+k]=lin[k+1];
    let i1=i; while(i1<idxAll.length && idxAll[i1]<stop) i1++;
    i = i1>i? i1 : i+1;
  }
  return time;
}
function getCumsumTime(time, ibi, gapS){
  const n=time.length; const intervals=Float64Array.from(ibi);
  const tdiff=new Float64Array(n); tdiff[0]=time[0]-time[0]; for(let i=1;i<n;i++) tdiff[i]=time[i]-time[i-1];
  for(let i=0;i<n;i++) if(tdiff[i]>gapS*1000) intervals[i]=tdiff[i];
  const cs=new Float64Array(n); let s=0; for(let i=0;i<n;i++){ s+=intervals[i]; cs[i]=s; } return cs;
}
function filterIbi(cumsum, ibi, validity){
  const n=validity.length; const valid=new Uint8Array(n); for(let i=0;i<n;i++) valid[i]=(validity[i]===1)?1:0;

  const valid2=new Uint8Array(n);
  if(n>=3){ const w=new Uint8Array(n-2); for(let i=0;i<n-2;i++) w[i]=(valid[i]&&valid[i+1]&&valid[i+2])?1:0;
    valid2[0]=w[0]; for(let i=0;i<n-2;i++) valid2[i+1]=w[i]; valid2[n-1]=w[n-3]; }
  else for(let i=0;i<n;i++) valid2[i]=valid[i];
  const ibiF=new Float64Array(n), timeF=new Float64Array(n);
  for(let i=0;i<n;i++){ if(valid2[i]){ ibiF[i]=fr(ibi[i]); timeF[i]=cumsum[i]; } else { ibiF[i]=NAN; timeF[i]=INT64_MIN; } }
  return {timeF, ibiF};
}
function createWindows(t1, windowSec){
  const step=windowSec*1000; const lo=Math.round(t1[0]/step)*step; const hi=Math.round(t1[t1.length-1]/step)*step;
  const nE=Math.round((hi-lo)/step)+1; const epochs=new Float64Array(nE); for(let i=0;i<nE;i++) epochs[i]=lo+i*step;
  const end=new Int32Array(nE), lb1=new Int32Array(nE), lb5=new Int32Array(nE);
  for(let i=0;i<nE;i++){
    end[i]=D.searchsorted(t1, epochs[i], false);
    lb1[i]=((epochs[i]-60000)>=lo)? D.searchsorted(t1, epochs[i]-60000, false) : -1;
    lb5[i]=((epochs[i]-300000)>=lo)? D.searchsorted(t1, epochs[i]-300000, false) : -1;
  }
  return {epochs, lb5, lb1, end};
}

const BR_SOS=[[0.0002280496119,0.0004560992238,0.0002280496119,1,-1.256098509,0.4230321348],
 [1,2,1,1,-1.219077468,0.5135181546],[1,2,1,1,-1.695942402,0.7255245447],
 [1,-2,1,1,-1.368142366,0.787265718],[1,-2,1,1,-1.839701653,0.8581900597],
 [1,-2,1,1,-1.938355446,0.9541428089]];
const HF=[150,400], LF=[40,150], VLF=[3,40], SCALE=1000.0;

function interp1d(x, y, xnew){
  const out=new Float64Array(xnew.length);
  for(let i=0;i<xnew.length;i++){
    let low=D.searchsorted(x, xnew[i], true)-1; if(low<0)low=0; if(low>x.length-2)low=x.length-2; const high=low+1;
    const frac=(xnew[i]-x[low])/(x[high]-x[low]);
    out[i]=y[low]+(y[high]-y[low])*frac;
  }
  return out;
}
function periodogram(x, f, nfft){
  const d=0.001/f; const P=D.rfftfreq(nfft, d); const win = nfft>x.length? x.length : nfft;
  const {re,im}=D.rfft(x, nfft); const h=P.length; const psd=new Float64Array(h);
  for(let i=0;i<h;i++) psd[i]=(re[i]*re[i]+im[i]*im[i])/(win*f);
  if(nfft%2){ for(let i=1;i<h;i++) psd[i]*=2; } else { for(let i=1;i<h-1;i++) psd[i]*=2; }
  return {bins:P, psd};
}
function bandpower(bins, psd, band){
  const res=bins[1]-bins[0]; let s=0, prev=null;
  for(let i=0;i<bins.length;i++){ if(bins[i]>=band[0]&&bins[i]<=band[1]){ if(prev!==null) s+=(prev+psd[i])/2*res; prev=psd[i]; } }
  return s/SCALE;
}
function breathingRate(x, freq){
  const ST=1/freq; const bf=D.sosfilt(BR_SOS, x);
  if(bf.length<=40) return [NAN,NAN];
  const locs=[]; for(let i=1;i<bf.length-1;i++) if(bf[i]>bf[i-1]&&bf[i]>bf[i+1]) locs.push(i);
  if(locs.length<=1) return [NAN,NAN];
  const pks=locs.map(l=>bf[l]); const sortedPks=Float64Array.from(pks).sort((a,b)=>a-b);
  const ix=Math.floor(0.75*sortedPks.length+0.5)-1; if(ix>=sortedPks.length) return [NAN,NAN];
  const peak75=sortedPks[ix]; const pks0=pks.map(v=>v/peak75);
  const timePks=locs.map(l=>((l-1)*ST)/60.0);

  const sel=[]; for(let j=1;j<pks0.length-1;j++){ if(pks0[j]>0.3 && pks0[j+1]>0.3 && (timePks[j+1]-timePks[j])>0.035) sel.push(j); }
  const stp=sel.map(j=>timePks[j]); const stp1=sel.map(j=>timePks[j+1]);
  const cyc=stp.map((v,k)=>stp1[k]-v); let sum=0; for(const c of cyc) sum+=c; const cycles=stp.length;
  if(!(cycles>0 && sum>0)) return [NAN,NAN];
  const br=(1/sum)*cycles; if(!(br<22)) return [NAN,NAN];
  let brv=0; if(cyc.length>=2){ const inv=cyc.map(c=>1/c); brv=D.stdBiased(inv); }
  return [br, brv];
}
function computeHRV(quality, time, nni0, freq, nfft, onemin){
  const nfeat=onemin?17:18;
  if(quality!==quality) return new Float64Array(nfeat).fill(NAN);
  const nni=Float64Array.from(nni0, fr);
  const diff=new Float64Array(nni.length-1); for(let i=0;i<diff.length;i++) diff[i]=nni[i+1]-nni[i];
  let ms2=0; for(const d of diff) ms2+=d*d; const rMSSD=Math.sqrt(ms2/diff.length);
  const hr=Float64Array.from(nni, v=>60000/v);
  const q=D.quantiles(hr,[0,0.25,0.5,0.75,1]); const medianHR=q[2], iqrHR=q[3]-q[1], rangeNN=60000/q[0]-60000/q[4];
  const cvNN=D.stdBiased(nni)/D.mean(nni);
  const tms=Float64Array.from(time, v=>v-time[0]);
  const upsampled=Math.floor(tms[tms.length-1]*freq/1000);
  const tinterp=D.linspaceInt(0, upsampled*1000/freq, upsampled+1);
  let pp=interp1d(tms, nni, tinterp); const mp=D.mean(pp); pp=Float64Array.from(pp, v=>v-mp);
  const {bins,psd}=periodogram(pp, freq, nfft);
  const HF_P=bandpower(bins,psd,HF), LF_P=bandpower(bins,psd,LF), VLF_P=bandpower(bins,psd,VLF);

  let hfMaxV=-Infinity, hfMaxB=NAN, hfMaxRaw=-Infinity; let lfMaxV=-Infinity, lfMaxB=NAN;
  for(let i=0;i<bins.length;i++){
    if(bins[i]>=HF[0]&&bins[i]<HF[1]){ if(psd[i]>hfMaxRaw){ hfMaxRaw=psd[i]; hfMaxB=bins[i]; } }
    if(bins[i]>=LF[0]&&bins[i]<LF[1]){ if(psd[i]>lfMaxV){ lfMaxV=psd[i]; lfMaxB=bins[i]; } }
  }
  const HFmaxf=hfMaxB/SCALE, LFmaxf=lfMaxB/SCALE, HFamp=hfMaxRaw/HF_P;
  const [BR,BRV]=breathingRate(pp, freq);

  let meanZCI=NAN, cvZCI=NAN; const zc=[]; for(let i=1;i<pp.length;i++){ if((pp[i]<0)!==(pp[i-1]<0)) zc.push(i-1); }
  if(zc.length>0){ const zci=[]; for(let i=1;i<zc.length;i++) zci.push(zc[i]-zc[i-1]);
    if(zci.length>2){ meanZCI=D.mean(zci); cvZCI=D.stdBiased(zci)/D.mean(zci); } }

  const nn=nni.length; const a=nni.subarray(0,nn-1), b=nni.subarray(1,nn); const r2=1.4142135623730951;
  const x1=new Float64Array(nn-1), x2=new Float64Array(nn-1);
  for(let i=0;i<nn-1;i++){ x1[i]=(a[i]-b[i])/r2; x2[i]=(a[i]+b[i])/r2; }
  const csi=D.stdUnbiased(x2)/D.stdUnbiased(x1); const rRR=D.corrcoef(a,b);
  const rv=[rMSSD,medianHR,iqrHR,rangeNN,cvNN,HF_P,LF_P];
  if(!onemin) rv.push(VLF_P);
  rv.push(HFmaxf,LFmaxf,HFamp,BR,BRV,meanZCI,cvZCI,csi,rRR,quality);
  return rv;
}
const ARGSORT=[0,12,30,11,29,6,23,10,28,8,26,7,24,9,27,25,15,33,5,22,14,32,3,20,13,31,2,19,17,35,1,18,16,34,4,21];

export function computeHrvLow(inp){
  const bed=inp.bed.data; const bmin=Math.min(...bed), bmax=Math.max(...bed);
  const ref=Math.floor(Math.floor((bmin+bmax)/2)/60000)*60000;
  const N=inp.ibi_t.data.length; const time=new Float64Array(N); for(let i=0;i<N;i++) time[i]=inp.ibi_t.data[i]-ref;
  const values=inp.ibi_v.data;
  const {time:t0, values:v0}=dropBadStartEnd(time, values, 3);
  const ibi=v0.map(r=>r[0]); const validity=v0.map(r=>r[2]);
  const t1=fixTime(t0); const cumsum=getCumsumTime(t1, ibi, 5);
  const {timeF, ibiF}=filterIbi(cumsum, ibi, validity);
  const {epochs, lb5, lb1, end}=createWindows(t1, 30);
  const rows=[];
  for(let i=0;i<epochs.length;i++){
    const row=new Float64Array(36).fill(NAN); row[0]=epochs[i]/1000.0;
    if(lb1[i]>=0){ const wn=[]; const tm=[]; for(let j=lb1[i];j<end[i];j++){ if(ibiF[j]===ibiF[j]){ wn.push(ibiF[j]); } if(timeF[j]!==INT64_MIN){ tm.push(timeF[j]); } }
      if(wn.length>=20){ const q=wn.length/(end[i]-lb1[i])*100; const f=computeHRV(q,tm,wn,4,400,true); for(let c=0;c<17;c++) row[1+c]=f[c]; } }
    if(lb5[i]>=0){ const wn=[]; const tm=[]; for(let j=lb5[i];j<end[i];j++){ if(ibiF[j]===ibiF[j]){ wn.push(ibiF[j]); } if(timeF[j]!==INT64_MIN){ tm.push(timeF[j]); } }
      if(wn.length>=20){ const q=wn.length/(end[i]-lb5[i])*100; const f=computeHRV(q,tm,wn,4,1333,false); for(let c=0;c<18;c++) row[18+c]=f[c]; } }
    rows.push(row);
  }

  const out=rows.map(r=>{ const nr=new Float64Array(36); for(let c=0;c<36;c++) nr[c]=r[ARGSORT[c]]; return nr; });
  let first=0; for(;first<out.length;first++){ let ok=true; for(let c=0;c<36;c++) if(out[first][c]!==out[first][c]){ ok=false; break; } if(ok) break; }
  return out.slice(first);
}

function roll(x, w, center, minPeriods){
  const n=x.length; if(w>n) return null;
  const mp = minPeriods===0? w : minPeriods;
  const pad = center? (w>>1) : (w-1);
  const padL = pad, padR = center? (w>>1) : 0;
  const m = padL + n + padR;
  const x0=new Float64Array(m).fill(NAN); for(let i=0;i<n;i++) x0[padL+i]=x[i];
  const nout = m - w + 1;
  const wins=[]; const nanMask=new Uint8Array(nout);
  for(let i=0;i<nout;i++){ const win=x0.subarray(i,i+w); let cntNan=0; for(let j=0;j<w;j++) if(win[j]!==win[j]) cntNan++;
    wins.push(win); nanMask[i]=((w-cntNan)<mp)?1:0; }
  return {wins, nanMask};
}
function nanmean(win){ let s=0,c=0; for(const v of win) if(v===v){ s+=v; c++; } return c? s/c : NAN; }
function nanstdDdof(win, ddof){ let s=0,c=0; for(const v of win) if(v===v){ s+=v; c++; } if(c===0) return NAN; const m=s/c;
  let ss=0; for(const v of win) if(v===v) ss+=(v-m)*(v-m); return Math.sqrt(ss/(c-ddof)); }
function nanquantileArr(vals, q){ const s=vals.filter(v=>v===v).sort((a,b)=>a-b); if(s.length===0) return NAN; return D.quantileSorted(s,q); }
function applyRoll(x, w, center, mp, fn){ const r=roll(x,w,center,mp); if(!r) return new Float64Array(x.length).fill(NAN);
  const out=new Float64Array(r.wins.length); for(let i=0;i<r.wins.length;i++) out[i]= r.nanMask[i]? NAN : fn(r.wins[i]); return out; }
const rollingMean=(x,w,c,mp)=>applyRoll(x,w,c,mp,nanmean);
const rollingMedian=(x,w,c,mp)=>applyRoll(x,w,c,mp,win=>nanquantileArr(Array.from(win),0.5));
const rollingMax=(x,w,c,mp)=>applyRoll(x,w,c,mp,win=>nanquantileArr(Array.from(win),1.0));
const rollingMin=(x,w,c,mp)=>applyRoll(x,w,c,mp,win=>nanquantileArr(Array.from(win),0.0));
const rollingStd=(x,w,c,mp,ddof)=>applyRoll(x,w,c,mp,win=>nanstdDdof(win,ddof));
const rollingLids=(x,w,c,mp)=>applyRoll(x,w,c,mp,win=>{ const t=Array.from(win,v=> v===v? 1/(v+1) : NAN); return nanmean(t); });
function robustScale(X){ const qr=[5,95,50].map(v=>v/100); const s=Array.from(X).filter(v=>v===v).sort((a,b)=>a-b);
  if(s.length===0) return Float64Array.from(X); const qlow=D.quantileSorted(s,qr[0]), qhigh=D.quantileSorted(s,qr[1]), med=D.quantileSorted(s,qr[2]);
  const den=qhigh-qlow; if(den===0) return Float64Array.from(X); return Float64Array.from(X, v=>(v-med)/den); }
function col(mat, c){ return Float64Array.from(mat, r=>r[c]); }
function colStack(cols){ const n=cols[0].length; const out=[]; for(let i=0;i<n;i++){ const r=new Float64Array(cols.length); for(let c=0;c<cols.length;c++) r[c]=cols[c][i]; out.push(r); } return out; }

const KEEP_IDX=KEEP.slice(1).map(n=>ALL.indexOf(n));
const IN_COLNAMES=["timestamp","hrv_BRV_1min","hrv_BRV_5min","hrv_BR_1min","hrv_BR_5min","hrv_HF_1min","hrv_HF_5min","hrv_HFamp_1min","hrv_HFamp_5min","hrv_HFmaxf_1min","hrv_HFmaxf_5min","hrv_LF_1min","hrv_LF_5min","hrv_LFmaxf_1min","hrv_LFmaxf_5min","hrv_VLF_5min","hrv_csi_1min","hrv_csi_5min","hrv_cvNN_1min","hrv_cvNN_5min","hrv_cvZCI_1min","hrv_cvZCI_5min","hrv_iqrHR_1min","hrv_iqrHR_5min","hrv_meanZCI_1min","hrv_meanZCI_5min","hrv_medianHR_1min","hrv_medianHR_5min","hrv_quality_1min","hrv_quality_5min","hrv_rMSSD_1min","hrv_rMSSD_5min","hrv_rRR_1min","hrv_rRR_5min","hrv_rangeNN_1min","hrv_rangeNN_5min"];
const COLS_DUPLI=["hrv_rMSSD_1min","hrv_medianHR_1min","hrv_iqrHR_1min","hrv_meanZCI_1min","hrv_HF_5min","hrv_LF_5min","hrv_HFmaxf_5min","hrv_LFmaxf_5min","hrv_HFamp_5min","hrv_BR_5min","hrv_BRV_5min","hrv_rRR_5min","hrv_csi_5min"];
const HRV_OUT_ORDER=ALL.slice(30,30+147);

function hrvLowToHigh(low){
  const feats={};
  const orderAdded=[];
  for(let i=0;i<IN_COLNAMES.length;i++){ const name=IN_COLNAMES[i]; if(name==="timestamp") continue;
    const c=col(low,i);
    feats[name]=c;
    feats[name+"_rollmean_cen15min"]=rollingMean(c,31,true,15);
    feats[name+"_rollstd_cen15min"]=rollingStd(c,31,true,15,0);
    feats[name+"_rollmean_past10min"]=rollingMean(c,20,false,10);
    orderAdded.push(name, name+"_rollmean_cen15min", name+"_rollstd_cen15min", name+"_rollmean_past10min");
  }
  const colsHrv=orderAdded.filter(cc=>cc!=="hrv_quality_1min"&&cc!=="hrv_quality_5min");
  for(const c of COLS_DUPLI) feats[c+"_raw"]=Float64Array.from(feats[c]);
  for(const name of colsHrv) feats[name]=robustScale(feats[name]);
  const ts=col(low,0);
  const outCols=[ts, ...HRV_OUT_ORDER.map(n=>feats[n])];
  return colStack(outCols);
}

function roundTs30(mat){
  const rows=mat.map(r=>Float64Array.from(r)); for(const r of rows) r[0]=Math.floor(r[0]/30+0.5)*30;
  const keep=[]; let prev=null; for(let i=0;i<rows.length;i++){ if(prev===null||rows[i][0]!==prev){ keep.push(rows[i]); prev=rows[i][0]; } }
  return keep;
}
function acmLowToHigh(mat){
  let d=roundTs30(mat); d=d.map(r=>{ const nr=Float64Array.from(r); for(let c=1;c<4;c++) nr[c]=Math.floor(nr[c]*4095+0.5)/4095; for(let c=4;c<7;c++) nr[c]=Math.floor(nr[c]*255+0.5)/255; return nr; });
  const ts=col(d,0), madIqr=col(d,1),madMax=col(d,2),madMean=col(d,3), dzIqr=col(d,4),dzMax=col(d,5),dzMean=col(d,6);
  const RS=robustScale;
  const cols=[ts,
    madIqr, RS(rollingMean(madIqr,2,false,0)), RS(rollingMean(madIqr,10,false,5)),
    madMax, RS(rollingMean(madMax,2,false,0)), RS(rollingMean(madMax,10,false,5)),
    madMean, RS(rollingMean(madMean,2,false,0)), RS(rollingMean(madMean,10,false,5)),
    RS(rollingLids(madMean,31,true,15)), RS(rollingMax(madMean,31,true,15)), RS(rollingMedian(madMean,61,true,30)), RS(rollingStd(madMean,31,true,15,1)),
    dzIqr, RS(rollingMean(dzIqr,2,false,0)), RS(rollingMean(dzIqr,10,false,5)),
    dzMax, RS(rollingMean(dzMax,2,false,0)), RS(rollingMean(dzMax,10,false,5)),
    dzMean, RS(rollingMean(dzMean,2,false,0)), RS(rollingMean(dzMean,10,false,5)),
    RS(rollingLids(dzMean,31,true,15)), RS(rollingMax(dzMean,31,true,15)), RS(rollingMedian(dzMean,61,true,30)), RS(rollingStd(dzMean,31,true,15,1))];
  return colStack(cols);
}
function tempLowToHigh(mat){
  let d=roundTs30(mat); const ts=col(d,0); const temp=col(d,1).map(v=> v<10? NAN : v); const tempF=Float64Array.from(temp);
  const RS=robustScale;
  const cols=[ts, tempF, RS(Float64Array.from(temp)),
    RS(rollingMax(temp,31,true,15)), RS(rollingMax(temp,20,false,10)),
    RS(rollingMean(temp,31,true,15)), RS(rollingMean(temp,20,false,10)), RS(rollingMean(temp,2,false,0)),
    RS(rollingMin(temp,31,true,15)), RS(rollingMin(temp,20,false,10)),
    RS(rollingStd(temp,31,true,15,0)), RS(rollingStd(temp,20,false,10,0))];
  return colStack(cols);
}
function makeTime(bstart, bend){
  const tstart=bstart - ((bstart%30)+30)%30; const tend=bend - ((bend%30)+30)%30;
  const ts=[]; for(let t=tstart;t<=tend;t+=30) ts.push(t); const n=ts.length;
  const cols=[Float64Array.from(ts)];
  const cosine=new Float64Array(n), decay=new Float64Array(n), linear=new Float64Array(n), hours=new Float64Array(n);
  for(let i=0;i<n;i++){ cosine[i]=Math.sin((i+0.5)*(Math.PI/n)); decay[i]=Math.exp(i*-0.003); linear[i]=i/(n-1); hours[i]=i/120; }
  cols.push(cosine, decay, hours, linear); return colStack(cols);
}
function makeDemo(timestamps, age, bmi, sex){
  const age0=(age<0||age>150)?NAN:age; const bmi0=(bmi<0||bmi>100)?NAN:bmi;
  let sex0; if(sex===-1) sex0=2; else if(sex===0) sex0=NAN; else sex0=sex;
  const da=Math.floor(age0/5+0.5)*5, db=Math.floor(bmi0/5+0.5)*5;
  return colStack([timestamps, Float64Array.from(timestamps,()=>da), Float64Array.from(timestamps,()=>db), Float64Array.from(timestamps,()=>sex0)]);
}

function cropRightToLeft(left, right){
  const li0=left[0][0], liN=left[left.length-1][0];
  let start=0; while(start<right.length && !(right[start][0]>=li0)) start++;
  let end=0; while(end<right.length && (right[end][0]<=liN)) end++;
  if(end===0) end=start+left.length;
  return right.slice(start,end);
}
function leftJoin(left, rights){
  const rows=left.length; let cols0=left[0].length; for(const r of rights) cols0+=r[0].length-1;
  const joined=[]; for(let i=0;i<rows;i++){ const r=new Float64Array(cols0).fill(NAN); r[0]=left[i][0]; joined.push(r); }
  const leftIndex=new Map(); for(let i=0;i<rows;i++) leftIndex.set(left[i][0], i);
  let offset=left[0].length;
  for(const rr of rights){ const w=rr[0].length;
    if(rr.length>0){ const rc=cropRightToLeft(left, rr);
      for(const row of rc){ const idx=leftIndex.get(row[0]); if(idx!==undefined){ for(let c=1;c<w;c++) joined[idx][offset+c-1]=row[c]; } } }
    offset += w-1;
  }
  return joined;
}
function combine(acm, hrv, temp, demo, time, bstart, bend){
  const tstart=bstart-((bstart%30)+30)%30, tend=bend-((bend%30)+30)%30;
  const left=[]; for(let t=tstart;t<=tend;t+=30) left.push(Float64Array.of(t));
  return leftJoin(left, [acm, demo, hrv, temp, time]);
}

function relSec(tsArr, ref){ return Float64Array.from(tsArr, t=> fr(t-ref)/fr(1000)); }
function sortByCol0(mat){ return mat.slice().sort((a,b)=>a[0]-b[0]); }
function cropTimestamps(mat, cb){ return mat.filter(r=> r[0]>=cb[0] && r[0]<=cb[1]); }

export function buildFeatures(inp, scalars: number[] = buildV2Scalars(), cropBedtime: [number,number]|null = null){
  const bed=inp.bed.data; const bmin=Math.min(...bed), bmax=Math.max(...bed);
  const ref=Math.floor(Math.floor((bmin+bmax)/2)/60000)*60000;
  const acmRel=relSec(inp.acm_t.data, ref); const tmpRel=relSec(inp.tmp_t.data, ref);
  const acmV=inp.acm_v.data;
  let acmInput=[]; for(let i=0;i<acmRel.length;i++){ const r=new Float64Array(7); r[0]=acmRel[i]; for(let c=0;c<6;c++) r[c+1]=acmV[i*6+c]; acmInput.push(r); }
  let tempInput=[]; for(let i=0;i<tmpRel.length;i++) tempInput.push(Float64Array.of(tmpRel[i], inp.tmp_v.data[i]));
  acmInput=sortByCol0(acmInput); tempInput=sortByCol0(tempInput);
  let hrvLow=computeHrvLow(inp);
  if(cropBedtime){ acmInput=cropTimestamps(acmInput,cropBedtime); hrvLow=cropTimestamps(hrvLow,cropBedtime); tempInput=cropTimestamps(tempInput,cropBedtime); }
  const acmF=acmLowToHigh(acmInput); const hrvF=hrvLowToHigh(hrvLow); const tempF=tempLowToHigh(tempInput);
  let tb; if(cropBedtime) tb=cropBedtime; else tb=[tempF[0][0], tempF[tempF.length-1][0]];
  const timeF=makeTime(tb[0], tb[1]); const demoF=makeDemo(col(timeF,0), scalars[0],scalars[1],scalars[2]);
  const combined=combine(acmF, hrvF, tempF, demoF, timeF, tb[0], tb[1]);
  return {combined, ref};
}
export function classifierInput(combined){ return combined.map(r=>{ const o=new Float64Array(182); for(let i=0;i<182;i++) o[i]=r[KEEP_IDX[i]]; return o; }); }

function bedtimeRel(inp, ref){ const bed=inp.bed.data; return [fr(bed[0]-ref)/fr(1000), fr(bed[1]-ref)/fr(1000)]; }
function bedtimeGrid(bedRel){ const bs=bedRel[0], be=bedRel[1];
  const tstart=bs-((bs%30)+30)%30, tend=be-((be%30)+30)%30; const g=[]; for(let t=tstart;t<tend;t+=30) g.push(t); return g; }
export function adjustToBedtime(mat, bedRel){
  const grid=bedtimeGrid(bedRel); const left=grid.map(t=>Float64Array.of(t));
  return {joined:leftJoin(left,[mat]), grid};
}
export { bedtimeRel, ALL, KEEP };
