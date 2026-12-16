import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/** Glowing wireframe "cell": twisted rings around a soft core (template closing visual). */
export function CellWire({ className, progress = 1 }: { className?: string; progress?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(progress);
  live.current = progress;
  useEffect(() => {
    const el = host.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    camera.position.set(0, 0, 7);
    const group = new THREE.Group(); scene.add(group);
    const mats: THREE.LineBasicMaterial[] = [];
    // twisted rings (each a closed wavy loop)
    for (let r = 0; r < 7; r++) {
      const pts: THREE.Vector3[] = [];
      const R = 1.75 + (r % 3) * 0.08, amp = 0.16 + (r % 2) * 0.06, k = 9 + r, ph = r * 0.9;
      for (let i = 0; i <= 360; i++) {
        const t = (i / 360) * Math.PI * 2;
        const rr = R + Math.sin(t * k + ph) * amp;
        pts.push(new THREE.Vector3(Math.cos(t) * rr, Math.sin(t) * rr, Math.cos(t * k + ph) * amp * 1.4));
      }
      const m = new THREE.LineBasicMaterial({ color: 0x5fd883, transparent: true, opacity: 0.55 });
      mats.push(m);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m);
      line.rotation.set(r * 0.42, r * 0.27, 0);
      group.add(line);
    }
    // core: overlapping spheres outline (nucleus lobes)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const geo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.5, 1));
      const m = new THREE.LineBasicMaterial({ color: 0xd7f56b, transparent: true, opacity: 0.35 });
      mats.push(m);
      const s = new THREE.LineSegments(geo, m);
      s.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, Math.sin(a * 2) * 0.2);
      group.add(s);
    }
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    let raf = 0, t0 = performance.now();
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const frame = () => {
      const t = (performance.now() - t0) / 1000, p = live.current;
      group.rotation.z = t * 0.12; group.rotation.y = Math.sin(t * 0.3) * 0.4; group.rotation.x = Math.cos(t * 0.25) * 0.25;
      const s = 0.85 + p * 0.15 + Math.sin(t * 1.4) * 0.015; group.scale.setScalar(s);
      mats.forEach((m, i) => { m.opacity = (i < 7 ? 0.2 : 0.12) + p * (i < 7 ? 0.5 : 0.3); });
      renderer.render(scene, camera);
    };
    const loop = () => { frame(); raf = requestAnimationFrame(loop); };
    const io = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) raf = requestAnimationFrame(still ? frame : loop); });
    io.observe(el);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); scene.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); renderer.dispose(); el.removeChild(renderer.domElement); };
  }, []);
  return <div ref={host} className={className} aria-hidden />;
}
