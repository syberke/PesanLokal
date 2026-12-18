import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { gsap, prefersReducedMotion } from '../../lib/gsap.js';

// lapisan interaksi global: kursor kustom, tombol magnetis, teks acak saat hover, dan reveal saat terlihat
const INTERACTIVE = 'a, button, [role="button"], [role="tab"], summary, label[for], [data-cursor]';
const NATIVE = 'input, textarea, select, [contenteditable="true"], .leaflet-container';
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

function useReveal() {
  const { pathname } = useLocation();
  useEffect(() => {
    const reduce = prefersReducedMotion();
    const seen = new WeakSet();
    const from = {
      up: { y: 40, autoAlpha: 0 },
      fade: { autoAlpha: 0 },
      left: { x: -40, autoAlpha: 0 },
      right: { x: 40, autoAlpha: 0 },
      scale: { scale: 0.92, autoAlpha: 0 },
      clip: { clipPath: 'inset(0 0 100% 0 round 24px)' },
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        const el = e.target;
        const targets = el.hasAttribute('data-reveal-stagger') ? el.children : el;
        const to = el.dataset.reveal === 'clip'
          ? { clipPath: 'inset(0 0 0% 0 round 24px)', duration: 1.2, ease: 'expo.out' }
          : { x: 0, y: 0, scale: 1, autoAlpha: 1, duration: 0.9, ease: 'expo.out', stagger: 0.07 };
        gsap.to(targets, { ...to, clearProps: 'transform,clipPath' });
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    const scan = (root) => {
      root.querySelectorAll?.('[data-reveal]').forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        if (reduce) return;
        const targets = el.hasAttribute('data-reveal-stagger') ? el.children : el;
        gsap.set(targets, from[el.dataset.reveal] ?? from.up);
        io.observe(el);
      });
    };
    scan(document);
    // tampilan dashboard berganti tanpa ganti rute, jadi elemen baru dipantau lewat MutationObserver
    const mo = new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && scan(n.parentElement ?? n))));
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [pathname]);
}

export default function InteractionLayer() {
  const dot = useRef(null);
  const ring = useRef(null);
  const labelRef = useRef(null);
  const [canUseCursor] = useState(() => typeof window !== 'undefined' && finePointer() && !prefersReducedMotion());
  const { pathname } = useLocation();
  // Keep the pointer exactly on the click target for map search, pins and detail controls.
  const enabled = canUseCursor && !/^\/explore\/?$/.test(pathname);
  useReveal();

  useEffect(() => {
    if (!enabled) return undefined;
    const html = document.documentElement;
    html.classList.add('has-custom-cursor');
    const d = dot.current;
    const r = ring.current;
    gsap.set([d, r], { xPercent: -50, yPercent: -50, autoAlpha: 0 });
    const dx = gsap.quickTo(d, 'x', { duration: 0.12, ease: 'power3.out' });
    const dy = gsap.quickTo(d, 'y', { duration: 0.12, ease: 'power3.out' });
    const rx = gsap.quickTo(r, 'x', { duration: 0.45, ease: 'power3.out' });
    const ry = gsap.quickTo(r, 'y', { duration: 0.45, ease: 'power3.out' });
    let last = { x: 0, y: 0, t: performance.now() };
    let mode = 'default';
    let magnet = null;
    let visible = false;

    const setMode = (next, text = '') => {
      if (next === mode && labelRef.current.textContent === text) return;
      mode = next;
      labelRef.current.textContent = text;
      const sizes = { default: 34, hover: 58, label: 84, native: 0, down: 24 };
      gsap.to(r, {
        width: sizes[next], height: sizes[next], duration: 0.45, ease: 'expo.out', overwrite: 'auto',
        backgroundColor: next === 'label' ? '#FFC914' : 'rgba(255,255,255,0)',
        borderWidth: next === 'label' ? 0 : 1.5, autoAlpha: next === 'native' ? 0 : 1,
      });
      gsap.to(labelRef.current, { autoAlpha: next === 'label' ? 1 : 0, scale: next === 'label' ? 1 : 0.6, duration: 0.3 });
      gsap.to(d, { autoAlpha: next === 'default' || next === 'down' ? 1 : 0, duration: 0.2 });
      r.classList.toggle('cursor-ring--label', next === 'label');
    };

    const move = (e) => {
      if (!visible) { visible = true; gsap.set([d, r], { x: e.clientX, y: e.clientY }); setMode(mode === 'native' ? 'native' : 'default'); gsap.to([d, r], { autoAlpha: 1, duration: 0.3 }); }
      dx(e.clientX); dy(e.clientY);
      if (magnet) {
        const b = magnet.getBoundingClientRect();
        const cx = b.left + b.width / 2;
        const cy = b.top + b.height / 2;
        rx(cx + (e.clientX - cx) * 0.25); ry(cy + (e.clientY - cy) * 0.25);
        gsap.to(magnet, { x: (e.clientX - cx) * 0.3, y: (e.clientY - cy) * 0.3, duration: 0.5, ease: 'power3.out' });
      } else {
        rx(e.clientX); ry(e.clientY);
      }
      // cincin meregang searah gerak, makin cepat makin panjang
      const now = performance.now();
      const vx = (e.clientX - last.x) / Math.max(1, now - last.t);
      const vy = (e.clientY - last.y) / Math.max(1, now - last.t);
      const speed = Math.min(Math.hypot(vx, vy), 3);
      if (mode === 'default') gsap.to(r, { rotation: Math.atan2(vy, vx) * 57.3, scaleX: 1 + speed * 0.18, scaleY: 1 - speed * 0.1, duration: 0.3, overwrite: 'auto' });
      last = { x: e.clientX, y: e.clientY, t: now };
    };

    const over = (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest(NATIVE)) return setMode('native');
      const m = t.closest('[data-magnetic]');
      if (m !== magnet) {
        if (magnet) gsap.to(magnet, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' });
        magnet = m;
      }
      const hit = t.closest(INTERACTIVE);
      if (hit?.dataset.cursor) setMode('label', hit.dataset.cursor);
      else if (hit) setMode('hover');
      else setMode('default');
      if (mode !== 'default') gsap.to(r, { rotation: 0, scaleX: 1, scaleY: 1, duration: 0.3 });
      const s = t.closest('[data-scramble]');
      if (s && !s.dataset.scrambling) {
        s.dataset.scrambling = '1';
        const text = s.dataset.scrambleText ?? (s.dataset.scrambleText = s.textContent);
        gsap.to(s, { duration: 0.6, scrambleText: { text, chars: 'upperAndLowerCase', speed: 0.6 }, onComplete: () => { delete s.dataset.scrambling; } });
      }
    };

    const down = () => gsap.to(r, { scale: 0.75, duration: 0.15 });
    const up = (e) => {
      gsap.to(r, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' });
      const rip = document.createElement('span');
      rip.className = 'cursor-ripple';
      document.body.appendChild(rip);
      gsap.fromTo(rip, { x: e.clientX, y: e.clientY, xPercent: -50, yPercent: -50, scale: 0, autoAlpha: 0.6 },
        { scale: 1, autoAlpha: 0, duration: 0.7, ease: 'expo.out', onComplete: () => rip.remove() });
    };
    const leave = () => { visible = false; gsap.to([d, r], { autoAlpha: 0, duration: 0.3 }); };

    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerover', over);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      html.classList.remove('has-custom-cursor');
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerover', over);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      document.documentElement.removeEventListener('pointerleave', leave);
      gsap.killTweensOf([d, r]);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <>
      <div ref={ring} className="cursor-ring" aria-hidden="true">
        <span ref={labelRef} className="cursor-label" />
      </div>
      <div ref={dot} className="cursor-dot" aria-hidden="true" />
    </>
  );
}
