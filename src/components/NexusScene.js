import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/*
  O Nexus da fila, em 3D.
  Anéis rúnicos giram em eixos diferentes em volta de um cristal. Dois invocadores
  (orbes dourado e arcano) orbitam procurando um ao outro, se fecham no cristal,
  o Nexus pulsa com uma onda de choque e os dois passam a orbitar juntos: duo encontrado.
*/

const GOLD = new THREE.Color('#e9c47e');
const ARCANE = new THREE.Color('#4fd6e3');
const CYCLE = 9; // segundos por ciclo completo

// fases do ciclo (fração de 0 a 1)
const MATCH_AT = 0.52;
const FOUND_UNTIL = 0.9;

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const NexusScene = ({ onPhase, centered = false }) => {
  const mountRef = useRef(null);
  const phaseCb = useRef(onPhase);
  phaseCb.current = onPhase;

  useEffect(() => {
    const mount = mountRef.current;
    const reduce = false; // a cena é a identidade do login: sempre animada
    const disposables = [];
    const track = (o) => { disposables.push(o); return o; };

    // ---------- renderer / cena / câmera ----------
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070d18, 0.045);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.6, 11);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.5, 0.12);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const nexus = new THREE.Group();
    scene.add(nexus);

    // ---------- cristal central ----------
    const crystalGeo = track(new THREE.OctahedronGeometry(0.7, 0));
    const crystalMat = track(new THREE.MeshBasicMaterial({ color: ARCANE, transparent: true, opacity: 0.85 }));
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.scale.set(0.8, 1.25, 0.8);
    nexus.add(crystal);

    const shellGeo = track(new THREE.IcosahedronGeometry(1.15, 0));
    const shellMat = track(new THREE.MeshBasicMaterial({ color: GOLD, wireframe: true, transparent: true, opacity: 0.55 }));
    const shell = new THREE.Mesh(shellGeo, shellMat);
    nexus.add(shell);

    // ---------- anéis rúnicos ----------
    const rings = [
      { r: 2.4, tube: 0.018, color: GOLD, tilt: [1.15, 0.2, 0], speed: [0, 0, 0.25] },
      { r: 3.05, tube: 0.012, color: ARCANE, tilt: [0.4, 0.9, 0], speed: [0.12, 0, -0.18] },
      { r: 3.7, tube: 0.022, color: GOLD, tilt: [1.45, -0.35, 0.3], speed: [0, 0.1, 0.09] },
    ].map(({ r, tube, color, tilt, speed }) => {
      const geo = track(new THREE.TorusGeometry(r, tube, 8, 220));
      const mat = track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(...tilt);
      nexus.add(mesh);
      return { mesh, speed };
    });

    // marcações do anel externo (como o relógio da fila)
    const tickGeo = track(new THREE.BoxGeometry(0.035, 0.2, 0.035));
    const tickMat = track(new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.7 }));
    const TICKS = 72;
    const ticks = new THREE.InstancedMesh(tickGeo, tickMat, TICKS);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < TICKS; i++) {
      const a = (i / TICKS) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 4.45, Math.sin(a) * 4.45, 0);
      dummy.rotation.set(0, 0, a + Math.PI / 2);
      const s = i % 6 === 0 ? 1.8 : 1;
      dummy.scale.set(1, s, 1);
      dummy.updateMatrix();
      ticks.setMatrixAt(i, dummy.matrix);
    }
    const tickRing = new THREE.Group();
    tickRing.add(ticks);
    tickRing.rotation.x = 0.18;
    nexus.add(tickRing);

    // arco de progresso da fila (enche enquanto procura)
    const progressMat = track(new THREE.MeshBasicMaterial({ color: ARCANE }));
    let progressGeo = null;
    const progress = new THREE.Mesh(new THREE.BufferGeometry(), progressMat);
    progress.rotation.z = Math.PI / 2;
    tickRing.add(progress);
    let lastArc = -1;
    const setProgress = (p) => {
      const arc = Math.max(0.001, p) * Math.PI * 2;
      if (Math.abs(arc - lastArc) < 0.01) return;
      lastArc = arc;
      if (progressGeo) progressGeo.dispose();
      progressGeo = new THREE.TorusGeometry(4.2, 0.03, 6, 160, arc);
      progress.geometry = progressGeo;
    };

    // ---------- orbes (os dois jogadores) ----------
    const glowTex = track(makeGlowTexture());
    const makeOrb = (color) => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 24, 24)), track(new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.5) })));
      const halo = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      halo.scale.setScalar(0.95);
      g.add(core, halo);

      // rastro
      const TRAIL = 40;
      const positions = new Float32Array(TRAIL * 3);
      const colors = new Float32Array(TRAIL * 3);
      for (let i = 0; i < TRAIL; i++) {
        const f = 1 - i / TRAIL;
        colors.set([color.r * f, color.g * f, color.b * f], i * 3);
      }
      const trailGeo = track(new THREE.BufferGeometry());
      trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const trail = new THREE.Line(trailGeo, track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending })));
      nexus.add(g, trail);
      return { g, trail, positions, TRAIL, primed: false };
    };
    const orbA = makeOrb(GOLD);
    const orbB = makeOrb(ARCANE);

    const pushTrail = (orb) => {
      const { positions, TRAIL, g } = orb;
      if (!orb.primed) {
        for (let i = 0; i < TRAIL; i++) positions.set([g.position.x, g.position.y, g.position.z], i * 3);
        orb.primed = true;
      }
      positions.copyWithin(3, 0, (TRAIL - 1) * 3);
      positions[0] = g.position.x;
      positions[1] = g.position.y;
      positions[2] = g.position.z;
      orb.trail.geometry.attributes.position.needsUpdate = true;
    };

    // ---------- onda de choque ----------
    const shockMat = track(new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    const shock = new THREE.Mesh(track(new THREE.RingGeometry(0.96, 1, 96)), shockMat);
    nexus.add(shock);

    // ---------- poeira arcana ----------
    const DUST = 1400;
    const dustPos = new Float32Array(DUST * 3);
    const dustCol = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) {
      const r = 5 + Math.random() * 16;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      dustPos.set([r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th) * 0.6, r * Math.cos(ph) - 4], i * 3);
      const c = Math.random() < 0.65 ? GOLD : ARCANE;
      dustCol.set([c.r, c.g, c.b], i * 3);
    }
    const dustGeo = track(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
    const dust = new THREE.Points(dustGeo, track(new THREE.PointsMaterial({ size: 0.05, vertexColors: true, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false })));
    scene.add(dust);

    // ---------- layout responsivo ----------
    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloom.setSize(w, h);
      camera.aspect = w / h;
      // telas largas: Nexus no meio, entre o texto e o formulário.
      // telas estreitas: o layout empilha e o Nexus sobe para o topo.
      const narrow = w < 1100;
      if (centered) {
        // dentro de um quadro (ex.: tela da fila): Nexus no meio, enquadrado pela proporção
        camera.position.z = w / h < 1 ? 19 : 15;
        nexus.position.set(0, 1.9, 0); // um pouco acima do centro, para o cronômetro caber embaixo
      } else {
        camera.position.z = narrow ? (w / h < 1 ? 17 : 14) : 15;
        nexus.position.set(narrow ? 0 : 3.4, narrow ? (w / h < 1 ? 4.2 : 2.6) : 0.5, 0);
      }
      camera.updateProjectionMatrix();
      // sem loop de animação (movimento reduzido), redesenha o quadro parado
      if (reduce && typeof drawStill === 'function') drawStill();
    };
    let drawStill = null;
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // ---------- paralaxe do mouse ----------
    const pointer = { x: 0, y: 0 };
    const onMove = (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove);

    // ---------- loop ----------
    let phase = null;
    const setPhase = (p) => {
      if (p !== phase) {
        phase = p;
        phaseCb.current?.(p);
      }
    };

    const clock = new THREE.Clock();
    let raf = 0;
    const frame = () => {
      const time = reduce ? CYCLE * 0.7 : clock.getElapsedTime();
      const t = (time % CYCLE) / CYCLE;

      // anéis e cristal
      rings.forEach(({ mesh, speed }) => {
        mesh.rotation.x += speed[0] * 0.016;
        mesh.rotation.y += speed[1] * 0.016;
        mesh.rotation.z += speed[2] * 0.016;
      });
      tickRing.rotation.z -= 0.0025;
      shell.rotation.y += 0.006;
      shell.rotation.x += 0.003;
      crystal.rotation.y -= 0.012;

      // orbes: procurando -> encontro -> juntos -> dispersam
      let radius;
      let spread; // separação angular entre os dois (pi = lados opostos)
      if (t < MATCH_AT) {
        const k = easeInOut(t / MATCH_AT);
        radius = 3.3 - k * 3.0;
        spread = Math.PI * (1 - k * 0.92);
        setPhase('searching');
        setProgress(k);
      } else if (t < FOUND_UNTIL) {
        const k = clamp01((t - MATCH_AT) / 0.08);
        radius = 0.3 + easeInOut(k) * 1.5;
        spread = 0.35;
        setPhase('found');
        setProgress(1);
      } else {
        const k = easeInOut((t - FOUND_UNTIL) / (1 - FOUND_UNTIL));
        radius = 1.8 + k * 1.5;
        spread = 0.35 + k * (Math.PI - 0.35);
        setProgress(1 - k);
      }
      const base = time * 1.4;
      const tilt = 0.45;
      const place = (orb, angle) => {
        orb.g.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius * Math.cos(tilt), Math.sin(angle) * radius * Math.sin(tilt));
        pushTrail(orb);
      };
      place(orbA, base);
      place(orbB, base + spread);

      // pulso do Nexus e onda de choque no momento do encontro
      const sinceMatch = t - MATCH_AT;
      const pulse = sinceMatch >= 0 && sinceMatch < 0.12 ? 1 - sinceMatch / 0.12 : 0;
      crystal.scale.set(0.8 + pulse * 0.5, 1.25 + pulse * 0.7, 0.8 + pulse * 0.5);
      crystalMat.color.copy(ARCANE).lerp(new THREE.Color('#ffffff'), pulse);
      bloom.strength = 0.85 + pulse * 1.4;
      if (sinceMatch >= 0 && sinceMatch < 0.2) {
        const k = sinceMatch / 0.2;
        shock.scale.setScalar(0.5 + k * 6);
        shockMat.opacity = (1 - k) * 0.9;
      } else {
        shockMat.opacity = 0;
      }
      shock.lookAt(camera.position);

      // paralaxe suave
      nexus.rotation.y += (pointer.x * 0.35 - nexus.rotation.y) * 0.04;
      nexus.rotation.x += (pointer.y * 0.2 - nexus.rotation.x) * 0.04;
      dust.rotation.y += 0.0006;

      composer.render();
      if (!reduce) raf = requestAnimationFrame(frame);
    };
    drawStill = frame;
    frame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      disposables.forEach((d) => d.dispose?.());
      progressGeo?.dispose();
      composer.dispose?.();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, [centered]);

  return <div ref={mountRef} className="nexus-scene" aria-hidden="true" />;
};

export default NexusScene;
