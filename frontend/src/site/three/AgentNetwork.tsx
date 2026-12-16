import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export const AGENT_NODES = [
  { id: 'PatientAgent', label: 'Patient', color: 0xf4f5f2 },
  { id: 'ClinicEnvironmentAgent', label: 'Clinic', color: 0x9c9ea3 },
  { id: 'AIDiagnosticAgent', label: 'AI Diagnostic', color: 0x5fd883 },
  { id: 'DermatologistAgent', label: 'Dermatologist', color: 0xd7f56b },
  { id: 'TreatmentAgent', label: 'Treatment', color: 0x7dd3fc },
];

/** LangGraph node -> the agent that executes it. */
const NODE_AGENT: Record<string, string> = {
  patient_intake: 'PatientAgent', ai_diagnosis: 'AIDiagnosticAgent', confidence_evaluation: 'AIDiagnosticAgent',
  further_assessment: 'DermatologistAgent', dermatologist_review: 'DermatologistAgent', kg_verification: 'DermatologistAgent',
  reassessment: 'ClinicEnvironmentAgent', treatment_simulation: 'TreatmentAgent', follow_up: 'TreatmentAgent',
};
const DEFAULT_ROUTE = ['patient_intake', 'ai_diagnosis', 'confidence_evaluation', 'dermatologist_review', 'kg_verification', 'treatment_simulation', 'follow_up'];

/** Agent hand-offs of a case: consecutive distinct agents along the LangGraph route (intake also admits via the clinic). */
export function hopsFromRoute(route?: string[]): string[] {
  const r = route?.length ? route : DEFAULT_ROUTE;
  const seq: string[] = [];
  r.forEach((n, i) => {
    const a = NODE_AGENT[n]; if (!a) return;
    if (seq[seq.length - 1] !== a) seq.push(a);
    if (i === 0 && n === 'patient_intake') seq.push('ClinicEnvironmentAgent');
  });
  return seq;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.2, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** 3D view of the five agents. Pulses travel along the hand-offs of the last case (route).
 *  Drag to rotate. `focus` highlights one agent. `counts` sizes nodes by logged actions. */
/** Message hand-offs to animate: real sender->receiver pairs when available, else the route. */
export function pairsFor(route?: string[], messages?: any[]): [string, string][] {
  if (messages?.length) return messages.filter((m) => m.sender !== m.receiver).map((m) => [m.sender, m.receiver]);
  const h = hopsFromRoute(route);
  return h.slice(1).map((b, i) => [h[i], b]);
}

export function AgentNetwork({ route, messages, focus, counts, className, onLabels, onStep }: {
  route?: string[]; messages?: any[]; focus?: string | null; counts?: Record<string, number>; className?: string;
  onLabels?: (pos: Record<string, { x: number; y: number; z: number }>) => void; onStep?: (i: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ route, messages, focus, counts, onLabels, onStep });
  live.current = { route, messages, focus, counts, onLabels, onStep };

  useEffect(() => {
    const el = host.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab';
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 1.4, 7.2); camera.lookAt(0, 0, 0);
    const world = new THREE.Group(); scene.add(world);
    const glow = glowTexture();

    // starfield
    const sp = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) { const r = 9 + Math.random() * 8, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1); sp.set([r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xb6f0c7, size: 0.035, transparent: true, opacity: 0.45 })));

    // core = the patient case
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: 0x5fd883, wireframe: true, transparent: true, opacity: 0.85 }));
    const coreIn = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshBasicMaterial({ color: 0xd7f56b }));
    const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x5fd883, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    coreGlow.scale.setScalar(2.2);
    world.add(core, coreIn, coreGlow);

    // agents on a tilted pentagon
    const R = 2.6;
    const nodes = AGENT_NODES.map((a, i) => {
      const t = (i / AGENT_NODES.length) * Math.PI * 2 - Math.PI / 2;
      const p = new THREE.Vector3(Math.cos(t) * R, Math.sin(i * 1.7) * 0.45, Math.sin(t) * R);
      const g = new THREE.Group(); g.position.copy(p);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 20), new THREE.MeshBasicMaterial({ color: a.color }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: a.color, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.scale.setScalar(1.1);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.006, 8, 64), new THREE.MeshBasicMaterial({ color: a.color, transparent: true, opacity: 0.5 }));
      ring.rotation.x = Math.PI / 2;
      g.add(ball, halo, ring); world.add(g);
      // spoke to core
      const spoke = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), p]),
        new THREE.LineDashedMaterial({ color: 0x2a2d33, dashSize: 0.08, gapSize: 0.08, transparent: true, opacity: 0.8 }));
      spoke.computeLineDistances(); world.add(spoke);
      return { ...a, p, g, ball, halo, ring, heat: 0 };
    });
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

    // curved channels between every pair (messages can flow any way the workflow routes)
    const curves: Record<string, THREE.QuadraticBezierCurve3> = {};
    for (const a of nodes) for (const b of nodes) {
      if (a.id >= b.id) continue;
      const mid = a.p.clone().add(b.p).multiplyScalar(0.5); mid.y += 0.9;
      const c = new THREE.QuadraticBezierCurve3(a.p, mid, b.p);
      curves[`${a.id}|${b.id}`] = c;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.getPoints(40)), new THREE.LineBasicMaterial({ color: 0x1d2024, transparent: true, opacity: 0.9 }));
      world.add(line);
    }
    const curveFor = (a: string, b: string) => {
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      return { c: curves[k], rev: a > b };
    };

    // message pulse + trail
    const pulse = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pulse.scale.setScalar(0.55); world.add(pulse);
    const trailN = 18;
    const trail = Array.from({ length: trailN }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xd7f56b, transparent: true, opacity: 0.5 * (1 - i / trailN), depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.setScalar(0.3 * (1 - i / trailN) + 0.05); world.add(s); return s;
    });
    const history: THREE.Vector3[] = [];

    // interaction: drag to rotate
    let yaw = 0.3, pitch = 0.12, vyaw = 0.0018, drag = false, lx = 0, ly = 0;
    const down = (e: PointerEvent) => { drag = true; lx = e.clientX; ly = e.clientY; renderer.domElement.style.cursor = 'grabbing'; };
    const move = (e: PointerEvent) => { if (!drag) return; yaw += (e.clientX - lx) * 0.006; pitch = Math.max(-0.5, Math.min(0.6, pitch + (e.clientY - ly) * 0.004)); lx = e.clientX; ly = e.clientY; };
    const up = () => { drag = false; renderer.domElement.style.cursor = 'grab'; };
    renderer.domElement.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);

    const resize = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.position.z = Math.max(7.2, 3.7 / (Math.tan((21 * Math.PI) / 180) * camera.aspect) + 0.6); camera.updateProjectionMatrix(); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(el);

    let hopIdx = 0, hopT = 0, pairs = pairsFor(live.current.route, live.current.messages), routeKey = '', pause = 0;
    const tmp = new THREE.Vector3();
    let last = performance.now(), elapsed = 0;
    const frame = () => {
      const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now; elapsed += dt;
      const L = live.current;
      const key = (L.route || []).join(',') + '|' + (L.messages?.length || 0);
      if (key !== routeKey) { routeKey = key; pairs = pairsFor(L.route, L.messages); hopIdx = 0; hopT = 0; history.length = 0; L.onStep?.(0); }
      if (!drag) yaw += vyaw;
      world.rotation.set(pitch, yaw, 0);
      core.rotation.y += dt * 0.6; core.rotation.x += dt * 0.25;
      coreGlow.material.opacity = 0.45 + Math.sin(elapsed * 2) * 0.1;

      // advance the message along hand-offs
      if (pause > 0) pause -= dt;
      else if (pairs.length) {
        hopT += dt / 0.85;
        if (hopT >= 1) {
          hopT = 0; byId[pairs[hopIdx][1]].heat = 1; hopIdx++;
          if (hopIdx >= pairs.length) { hopIdx = 0; pause = 1.2; }
          history.length = 0; L.onStep?.(hopIdx);
        }
        const [a, b] = pairs[hopIdx];
        const { c, rev } = curveFor(a, b);
        c.getPoint(rev ? 1 - hopT : hopT, tmp);
        pulse.position.copy(tmp);
        history.unshift(tmp.clone()); if (history.length > trailN * 2) history.pop();
        trail.forEach((s, i) => { const h = history[i * 2]; s.visible = !!h; if (h) s.position.copy(h); });
      }
      pulse.visible = pause <= 0 && pairs.length > 0;

      const maxCount = Math.max(1, ...Object.values(L.counts || {}));
      nodes.forEach((n) => {
        n.heat = Math.max(0, n.heat - dt * 0.9);
        const focused = L.focus === n.id;
        const size = 1 + 0.35 * ((L.counts?.[n.id] || 0) / maxCount);
        n.ball.scale.setScalar(size * (1 + n.heat * 0.35) * (focused ? 1.25 : 1));
        n.halo.scale.setScalar(1.1 * size + n.heat * 1.4 + (focused ? 0.8 : 0));
        n.halo.material.opacity = 0.3 + n.heat * 0.5 + (focused ? 0.3 : 0);
        n.ring.rotation.z += dt * (0.4 + n.heat * 3);
        (n.ring.material as THREE.MeshBasicMaterial).opacity = focused ? 0.95 : 0.45 + n.heat * 0.5;
      });

      // project label anchors for the HTML overlay
      if (L.onLabels) {
        const w = el.clientWidth, h = el.clientHeight, out: Record<string, { x: number; y: number; z: number }> = {};
        nodes.forEach((n) => { n.g.getWorldPosition(tmp); const v = tmp.project(camera); out[n.id] = { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, z: v.z }; });
        L.onLabels(out);
      }
      renderer.render(scene, camera);
    };
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const loop = () => { frame(); raf = requestAnimationFrame(loop); };
    const io = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(still ? frame : loop); } });
    io.observe(el);
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      scene.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      glow.dispose(); renderer.dispose(); el.removeChild(renderer.domElement);
    };
  }, []);
  return <div ref={host} className={className} />;
}
