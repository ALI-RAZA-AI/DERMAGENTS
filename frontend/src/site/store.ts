import { useSyncExternalStore } from 'react';

/** Tiny shared store: the last agent case, so every section (3D agents, records) can react to it. */
let current: any = null;
const subs = new Set<() => void>();

export function setCase(c: any) { current = c; subs.forEach((f) => f()); }
export function useCase(): any {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => current, () => null);
}

export function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* selected patient record (Patients section -> Scan section) */
let patient: any = null;
const psubs = new Set<() => void>();
export function setPatient(p: any) { patient = p; psubs.forEach((f) => f()); }
export function usePatient(): any {
  return useSyncExternalStore((cb) => { psubs.add(cb); return () => { psubs.delete(cb); }; }, () => patient, () => null);
}
