import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/** Drifting 3D particle network ("plexus"). Transparent canvas, reacts to the pointer,
 *  pauses when scrolled out of view and renders a single frame for reduced motion. */
export function Plexus({ className, count = 110, color = 0x38bdf8, linkDist = 0.95, opacity = 0.55 }:
  { className?: string; count?: number; color?: number; linkDist?: number; opacity?: number }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50);
    camera.position.set(0, 0, 6.5);

    const B = { x: 5.2, y: 3.2, z: 2.2 };
    const pos = new Float32Array(count * 3), vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 2 * B.x; pos[i * 3 + 1] = (Math.random() - 0.5) * 2 * B.y; pos[i * 3 + 2] = (Math.random() - 0.5) * 2 * B.z;
      vel[i * 3] = (Math.random() - 0.5) * 0.004; vel[i * 3 + 1] = (Math.random() - 0.5) * 0.004; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.002;
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // round sprite
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!; const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const points = new THREE.Points(pg, new THREE.PointsMaterial({ color, size: 0.09, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: Math.min(1, opacity + 0.35) }));
    const maxL = count * 6;
    const lpos = new Float32Array(maxL * 6), lcol = new Float32Array(maxL * 6);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lpos, 3));
    lg.setAttribute('color', new THREE.BufferAttribute(lcol, 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false }));
    const group = new THREE.Group(); group.add(points, lines); scene.add(group);
    const base = new THREE.Color(color);

    const ptr = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => { const r = el.getBoundingClientRect(); ptr.x = (e.clientX - r.left) / r.width - 0.5; ptr.y = (e.clientY - r.top) / r.height - 0.5; };
    window.addEventListener('pointermove', onMove, { passive: true });

    const step = () => {
      for (let i = 0; i < count; i++) {
        for (const [k, b] of [[0, B.x], [1, B.y], [2, B.z]] as const) {
          pos[i * 3 + k] += vel[i * 3 + k];
          if (Math.abs(pos[i * 3 + k]) > b) vel[i * 3 + k] *= -1;
        }
      }
      let n = 0;
      const d2 = linkDist * linkDist;
      for (let i = 0; i < count && n < maxL; i++) {
        for (let j = i + 1; j < count && n < maxL; j++) {
          const dx = pos[i * 3] - pos[j * 3], dy = pos[i * 3 + 1] - pos[j * 3 + 1], dz = pos[i * 3 + 2] - pos[j * 3 + 2];
          const dd = dx * dx + dy * dy + dz * dz;
          if (dd < d2) {
            const a = 1 - dd / d2;
            lpos.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]], n * 6);
            lcol.set([base.r * a, base.g * a, base.b * a, base.r * a, base.g * a, base.b * a], n * 6);
            n++;
          }
        }
      }
      lg.setDrawRange(0, n * 2);
      lg.attributes.position.needsUpdate = true; lg.attributes.color.needsUpdate = true;
      pg.attributes.position.needsUpdate = true;
      group.rotation.y += (ptr.x * 0.35 - group.rotation.y) * 0.04;
      group.rotation.x += (ptr.y * 0.25 - group.rotation.x) * 0.04;
      renderer.render(scene, camera);
    };
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const loop = () => { step(); raf = requestAnimationFrame(loop); };
    const io = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting && !still) raf = requestAnimationFrame(loop); });
    if (still) step(); else io.observe(el);
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); window.removeEventListener('pointermove', onMove);
      pg.dispose(); lg.dispose(); renderer.dispose(); el.removeChild(renderer.domElement);
    };
  }, [count, color, linkDist, opacity]);
  return <div ref={host} className={className} aria-hidden />;
}
