// @ts-nocheck

export const fr = Math.fround;

export function quantileSorted(sorted, q){
  const n=sorted.length; if(n===1) return sorted[0];
  const pos=q*(n-1); const lo=Math.floor(pos); const hi=Math.min(lo+1,n-1); const frac=pos-lo;
  return sorted[lo]+(sorted[hi]-sorted[lo])*frac;
}
export function quantiles(x, qs){ const s=Float64Array.from(x).sort((a,b)=>a-b); return qs.map(q=>quantileSorted(s,q)); }
export function mean(x){ let s=0; for(const v of x) s+=v; return s/x.length; }
export function stdBiased(x){ const m=mean(x); let s=0; for(const v of x) s+=(v-m)*(v-m); return Math.sqrt(s/x.length); }
export function stdUnbiased(x){ const m=mean(x); let s=0; for(const v of x) s+=(v-m)*(v-m); return Math.sqrt(s/(x.length-1)); }
export function corrcoef(a,b){
  const n=a.length; const ma=mean(a), mb=mean(b); let sab=0,saa=0,sbb=0;
  for(let i=0;i<n;i++){ const da=a[i]-ma, db=b[i]-mb; sab+=da*db; saa+=da*da; sbb+=db*db; }
  return sab/Math.sqrt(saa*sbb);
}

export function searchsorted(a, v, right){
  let lo=0, hi=a.length;
  while(lo<hi){ const m=(lo+hi)>>1; if(right? a[m]<=v : a[m]<v) lo=m+1; else hi=m; }
  return lo;
}

function fftPow2(re, im, inv){
  const n=re.length;
  for(let i=1,j=0;i<n;i++){ let bit=n>>1; for(;j&bit;bit>>=1) j^=bit; j^=bit; if(i<j){ [re[i],re[j]]=[re[j],re[i]]; [im[i],im[j]]=[im[j],im[i]]; } }
  for(let len=2;len<=n;len<<=1){
    const ang=(inv?2:-2)*Math.PI/len; const wr=Math.cos(ang), wi=Math.sin(ang);
    for(let i=0;i<n;i+=len){ let cr=1, ci=0;
      for(let k=0;k<len/2;k++){ const ur=re[i+k], ui=im[i+k];
        const vr=re[i+k+len/2]*cr-im[i+k+len/2]*ci, vi=re[i+k+len/2]*ci+im[i+k+len/2]*cr;
        re[i+k]=ur+vr; im[i+k]=ui+vi; re[i+k+len/2]=ur-vr; im[i+k+len/2]=ui-vi;
        const ncr=cr*wr-ci*wi; ci=cr*wi+ci*wr; cr=ncr;
      }
    }
  }
}

function dftBluestein(re, im){
  const n=re.length; let m=1; while(m< n*2+1) m<<=1;
  const ar=new Float64Array(m), ai=new Float64Array(m), br=new Float64Array(m), bi=new Float64Array(m);
  const wr=new Float64Array(n), wi=new Float64Array(n);
  for(let k=0;k<n;k++){ const ang=Math.PI*((k*k)%(2*n))/n; wr[k]=Math.cos(ang); wi[k]=-Math.sin(ang);
    ar[k]=re[k]*wr[k]-im[k]*wi[k]; ai[k]=re[k]*wi[k]+im[k]*wr[k]; }
  br[0]=wr[0]; bi[0]=-wi[0];
  for(let k=1;k<n;k++){ br[k]=br[m-k]=wr[k]; bi[k]=bi[m-k]=-wi[k]; }
  fftPow2(ar,ai,false); fftPow2(br,bi,false);
  for(let k=0;k<m;k++){ const r=ar[k]*br[k]-ai[k]*bi[k], i=ar[k]*bi[k]+ai[k]*br[k]; ar[k]=r; ai[k]=i; }
  fftPow2(ar,ai,true); for(let k=0;k<m;k++){ ar[k]/=m; ai[k]/=m; }
  for(let k=0;k<n;k++){ re[k]=ar[k]*wr[k]-ai[k]*wi[k]; im[k]=ar[k]*wi[k]+ai[k]*wr[k]; }
}

export function rfft(x, nfft){
  const re=new Float64Array(nfft), im=new Float64Array(nfft);
  const L=Math.min(x.length, nfft); for(let i=0;i<L;i++) re[i]=x[i];

  if((nfft&(nfft-1))===0) fftPow2(re,im,false); else dftBluestein(re,im);
  const h=(nfft>>1)+1; return {re:re.subarray(0,h), im:im.subarray(0,h)};
}
export function rfftfreq(nfft, d){ const h=(nfft>>1)+1; const out=new Float64Array(h); const s=1/(nfft*d); for(let i=0;i<h;i++) out[i]=i*s; return out; }

export function sosfilt(sos, x){
  const y=Float64Array.from(x);
  for(let s=0;s<sos.length;s++){
    const [b0,b1,b2,a0,a1,a2]=sos[s]; let z1=0,z2=0;
    for(let n=0;n<y.length;n++){ const xn=y[n]; const yn=b0*xn+z1; z1=b1*xn - a1*yn + z2; z2=b2*xn - a2*yn; y[n]=yn; }
  }
  return y;
}
export function linspaceInt(start, stop, num){
  const out=new Float64Array(num); if(num===1){ out[0]=Math.trunc(start); return out; }
  const step=(stop-start)/(num-1); for(let i=0;i<num;i++) out[i]=Math.trunc(start+step*i);
  out[num-1]=Math.trunc(stop); return out;
}
