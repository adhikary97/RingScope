import { useState } from 'react';
import { getUserProfile, validateProfile, type UserProfile } from './config/userProfile';

export function ProfileEditor({ disabled, onSave }: { disabled: boolean; onSave: (p: UserProfile) => Promise<void> }) {
  const p = getUserProfile();
  const [values, setValues] = useState({ age: String(p.age), weightKg: String(p.weightKg), heightCm: String(p.heightM * 100), restingHr: String(p.restingHr), hrvMs: String(p.hrvMs), ringSize: String(p.ringSize), sex: p.sex });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const fields = [['age','Alter (Jahre)'], ['weightKg','Gewicht (kg)'], ['heightCm','Größe (cm)'], ['restingHr','Ruhepuls (bpm)'], ['hrvMs','HRV-Basiswert (ms)'], ['ringSize','Ringgröße']] as const;
  return <form onSubmit={async (e) => {
    e.preventDefault(); setMessage(''); setBusy(true);
    try {
      const number = (v: string) => Number(v.replace(',', '.'));
      const next = validateProfile({ age: number(values.age), sex: values.sex, weightKg: number(values.weightKg), heightM: number(values.heightCm) / 100, restingHr: number(values.restingHr), hrvMs: number(values.hrvMs), ringSize: number(values.ringSize) });
      await onSave(next); setMessage('Profil gespeichert. Ergebnisse wurden neu berechnet.');
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }} className="space-y-3">
    <p className="text-sm text-mut">Eigene Körperdaten und Basiswerte eintragen. Sie bleiben lokal auf diesem Gerät. Änderungen berechnen gespeicherte Ergebnisse neu.</p>
    <fieldset disabled={disabled || busy} className="space-y-3">
      {fields.map(([key, label]) => <label key={key} className="block text-sm">{label}<input required inputMode="decimal" value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} className="mt-1 block w-full rounded-lg border border-line bg-card2 p-2 text-tx" /></label>)}
      <label className="block text-sm">Geschlecht für die Modellberechnung<select value={values.sex} onChange={(e) => setValues({ ...values, sex: e.target.value as 'M' | 'F' })} className="mt-1 block w-full rounded-lg border border-line bg-card2 p-2 text-tx"><option value="M">Männlich</option><option value="F">Weiblich</option></select></label>
      <button type="submit" className="rounded-lg bg-tx px-4 py-2 text-bg disabled:opacity-50">{busy ? 'Speichert und berechnet …' : 'Profil speichern'}</button>
    </fieldset>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
