import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';

interface AboutTabProps {
  onNavigateTab: (tab: 'project' | 'developer' | 'about') => void;
}

const VignetteNoiseShader = {
  uniforms: {
    tDiffuse: {value: null},
    uTime: {value: 0},
    uSpeed: {value: 0},
    uResolution: {value: new THREE.Vector2(1, 1)},
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpeed;
    uniform vec2 uResolution;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Subtle split-RGB chromatic shift near edges + motion
      float shift = (0.0014 + uSpeed * 0.0045) * dist;
      float r = texture2D(tDiffuse, vUv + vec2(shift, 0.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - vec2(shift, 0.0)).b;
      vec3 col = vec3(r, g, b);

      // Fine RGB grain noise
      float nR = hash(vUv * uResolution + uTime * 17.3) - 0.5;
      float nG = hash(vUv * uResolution + uTime * 23.7 + 11.1) - 0.5;
      float nB = hash(vUv * uResolution + uTime * 31.1 + 29.3) - 0.5;
      col += vec3(nR, nG, nB) * 0.028;

      // Vignette tightens as you move faster
      float vigOuter = mix(0.95, 0.72, clamp(uSpeed * 1.8, 0.0, 1.0));
      float vig = smoothstep(vigOuter, 0.22, dist);
      col *= mix(0.28, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export default function AboutTab({onNavigateTab}: AboutTabProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [uiOn, setUiOn] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  const hoverTargetRef = useRef(0);
  const audioRef = useRef<{
    ctx: AudioContext | null;
    master: GainNode | null;
    filter: BiquadFilterNode | null;
    isInitialized: boolean;
    muted: boolean;
  }>({
    ctx: null,
    master: null,
    filter: null,
    isInitialized: false,
    muted: true,
  });

  const initAudio = () => {
    const store = audioRef.current;
    if (store.isInitialized) return store;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2200;
      filter.Q.value = 0.7;

      const master = ctx.createGain();
      master.gain.value = 0.0001;

      filter.connect(master);
      master.connect(ctx.destination);

      // Warm night-valley harmonic pad
      const freqs = [110, 164.81, 220, 246.94, 329.63];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        oscGain.gain.value = idx === 0 ? 0.14 : 0.055;

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 0.08 + idx * 0.03;
        lfoGain.gain.value = 0.02;
        lfo.connect(lfoGain);
        lfoGain.connect(oscGain.gain);
        lfo.start();

        osc.connect(oscGain);
        oscGain.connect(filter);
        osc.start();
      });

      store.ctx = ctx;
      store.master = master;
      store.filter = filter;
      store.isInitialized = true;
    } catch {
      // Ignore Web Audio errors in restricted contexts
    }
    return store;
  };

  const toggleSound = () => {
    const store = initAudio();
    if (!store.isInitialized || !store.ctx || !store.master) return;
    if (store.ctx.state === 'suspended') {
      store.ctx.resume().catch(() => {});
    }
    const nextMuted = !store.muted;
    store.muted = nextMuted;
    const now = store.ctx.currentTime;
    store.master.gain.cancelScheduledValues(now);
    store.master.gain.setTargetAtTime(nextMuted ? 0.0001 : 0.22, now, 0.25);
    setIsMuted(nextMuted);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: 'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x020305, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x03050a, 0.026);

    const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 160);

    // Closed serpentine valley spline
    const pathPoints: THREE.Vector3[] = [];
    const SEGMENTS = 24;
    const RADIUS = 68;
    for (let i = 0; i < SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2;
      const r = RADIUS + Math.sin(a * 3) * 14 + Math.cos(a * 2) * 8;
      const y = 3.2 + Math.sin(a * 4) * 1.4;
      pathPoints.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const valleyPath = new THREE.CatmullRomCurve3(pathPoints, true, 'catmullrom', 0.5);

    const riverHalfWidth = (u: number) => 3.45 + 0.45 * Math.sin(u * Math.PI * 12);
    const bankRise = (distanceFromWater: number) => Math.pow(Math.max(0, distanceFromWater) * 0.21, 1.3);
    const riverClock = {value: 0};
    const riverHover = {value: 0};
    const riverGeometry = new THREE.BufferGeometry();
    const riverPositions: number[] = [];
    const riverCoordinates: number[] = [];
    const riverIndices: number[] = [];
    const riverSections = 384;
    const bankOffsets = [4.5, 7, 12, 18];
    const columns = bankOffsets.length * 2 + 3;
    const riverPoint = new THREE.Vector3();
    const riverTangent = new THREE.Vector3();
    const riverSide = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 1, 0);

    for (let section = 0; section <= riverSections; section++) {
      const u = section / riverSections;
      valleyPath.getPointAt(u % 1, riverPoint);
      valleyPath.getTangentAt(u % 1, riverTangent);
      riverSide.crossVectors(riverTangent, upVec).normalize();
      const width = riverHalfWidth(u);
      const offsets = [...bankOffsets.map((offset) => -offset).reverse(), -width, 0, width, ...bankOffsets];
      for (let column = 0; column < columns; column++) {
        const offset = offsets[column];
        riverPositions.push(
          riverPoint.x + riverSide.x * offset,
          riverPoint.y - 2.6 + bankRise(Math.abs(offset) - width),
          riverPoint.z + riverSide.z * offset,
        );
        riverCoordinates.push(offset / width, u);
        if (section < riverSections && column < columns - 1) {
          const vertex = section * columns + column;
          riverIndices.push(vertex, vertex + columns, vertex + 1,
            vertex + 1, vertex + columns, vertex + columns + 1);
        }
      }
    }
    riverGeometry.setAttribute('position', new THREE.Float32BufferAttribute(riverPositions, 3));
    riverGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(riverCoordinates, 2));
    riverGeometry.setIndex(riverIndices);
    const riverMaterial = new THREE.ShaderMaterial({
      uniforms: {uTime: riverClock, uHover: riverHover},
      side: THREE.DoubleSide,
      transparent: true,
      vertexShader: `
        varying vec2 vRiver;
        varying vec3 vWorld;
        varying float vDepth;
        void main() {
          vRiver = uv;
          vWorld = position;
          vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
          vDepth = -viewPosition.z;
          gl_Position = projectionMatrix * viewPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uHover;
        varying vec2 vRiver;
        varying vec3 vWorld;
        varying float vDepth;

        float wave(float phase) {
          float detail = 1.0 - smoothstep(0.35, 2.8, fwidth(phase));
          return sin(phase) * detail;
        }

        vec2 shimmerGrain(vec2 cell, vec2 local) {
          float seed = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
          vec2 offset = vec2(seed, fract(seed * 19.7)) * 0.64 + 0.18;
          vec2 grain = (local - offset) * vec2(1.0, 0.68);
          float radius = length(grain);
          float core = 1.0 - smoothstep(0.025, 0.105, radius);
          float halo = 1.0 - smoothstep(0.06, 0.22, radius);
          float twinkle = 0.62 + 0.38 * sin(uTime * (3.0 + seed * 2.0) + seed * 39.0);
          return vec2(core, halo) * smoothstep(0.32, 0.88, seed) * twinkle;
        }

        void main() {
          float across = vRiver.x;
          float shore = abs(across);
          float along = vRiver.y * 6.2831853;
          vec2 ground = vWorld.xz;
          float grain = sin(ground.x * 6.7 + sin(ground.y * 12.4))
                      * sin(ground.y * 8.3 - ground.x * 3.7);
          vec3 stone = mix(vec3(0.014, 0.025, 0.041), vec3(0.037, 0.059, 0.032),
                           0.5 + 0.24 * sin(ground.x * 1.6 + ground.y * 2.1) + grain * 0.18);

          // The camera advances along the spline, so the water travels toward it.
          float current = along + uTime * mix(0.008, 0.020, 1.0 - clamp(shore, 0.0, 1.0));
          float bend = sin(current * 67.0 + across * 4.3) * 2.1
                     + sin(current * 131.0 - across * 8.5) * 0.8;
          float swell = wave(current * 438.0 + bend + across * 3.8);
          float chop = wave(current * 917.0 + bend * 1.4 - across * 10.0);
          float fine = wave(current * 1463.0 - across * 19.0 + bend);
          float surface = swell * 0.64 + chop * 0.25 + fine * 0.11;

          vec3 eye = normalize(cameraPosition - vWorld);
          float fresnel = pow(1.0 - clamp(eye.y, 0.0, 1.0), 3.0);
          float ribbon = 0.26 + sin(along * 17.0 + sin(along * 9.0)) * 0.21;
          float moonlight = exp(-abs(across - ribbon + chop * 0.13) * 4.5);
          float streak = smoothstep(0.18, 0.86, surface);
          float bankLight = smoothstep(0.44, 0.96, shore);
          vec3 bankTint = mix(vec3(0.13, 0.065, 0.18), vec3(0.18, 0.11, 0.05),
                              0.5 + 0.5 * sin(along * 23.0 + across * 2.3));
          vec3 water = mix(vec3(0.009, 0.017, 0.023), vec3(0.022, 0.040, 0.056), fresnel);
          water += (0.5 + surface * 0.5) * vec3(0.009, 0.018, 0.025);
          water += streak * (0.35 + 0.65 * fresnel)
                 * (vec3(0.026, 0.050, 0.074) + moonlight * vec3(0.17, 0.24, 0.29)
                    + bankLight * bankTint);
          water += bankTint * bankLight * smoothstep(0.985, 0.998, shore) * (0.10 + streak * 0.22);

          // Advect fine blue flecks just inside both banks, with a slower current at the edge.
          float sandAcross = (1.0 - shore) * 35.0;
          float sandAlong = vRiver.y * 1120.0 + uTime * mix(1.5, 2.5, clamp((1.0 - shore) * 5.0, 0.0, 1.0));
          vec2 sandGrid = vec2(sandAcross + 0.24 * sin(current * 81.0), sandAlong);
          float sandDetail = 1.0 - smoothstep(0.2, 1.0, max(fwidth(sandGrid.x), fwidth(sandGrid.y)));
          float sandEdge = smoothstep(0.73, 0.91, shore) * (1.0 - smoothstep(0.985, 1.0, shore));
          if (sandEdge > 0.0) {
            vec2 cell = floor(sandGrid);
            cell.y = mod(cell.y, 1120.0) + step(0.0, across) * 1120.0;
            vec2 sand = shimmerGrain(cell, fract(sandGrid)) * sandEdge * sandDetail;
            water += sand.x * vec3(0.38, 0.76, 1.18) + sand.y * vec3(0.035, 0.13, 0.30);
          }

          vec3 color = mix(water, stone, smoothstep(0.96, 1.04, shore));
          color = mix(color, vec3(0.012, 0.019, 0.033), smoothstep(16.0, 65.0, vDepth) * 0.72);
          color *= 1.0 - smoothstep(46.0, 92.0, vDepth);
          gl_FragColor = vec4(color, 1.0 - smoothstep(0.04, 0.72, uHover));
        }
      `,
    });
    const river = new THREE.Mesh(riverGeometry, riverMaterial);
    river.renderOrder = -1;
    scene.add(river);

    // Flowers, leaves and ferns share the same point cloud.
    const FLOWER_COUNT = 12482;
    const LEAF_COUNT = 2025;
    const FERN_COUNT = 2430;
    const PLANT_COUNT = FLOWER_COUNT + LEAF_COUNT + FERN_COUNT;
    const positions = new Float32Array(PLANT_COUNT * 3);
    const colors = new Float32Array(PLANT_COUNT * 3);
    const sizes = new Float32Array(PLANT_COUNT);
    const seeds = new Float32Array(PLANT_COUNT);
    const types = new Float32Array(PLANT_COUNT); // 0 = flower, 1 = leaf, 2 = fern
    const scatterDirs = new Float32Array(PLANT_COUNT * 3);

    const palette = [
      new THREE.Color('#f5efe2'), // warm cream
      new THREE.Color('#e8d5ff'), // moonlit lavender
      new THREE.Color('#a688fa'), // twilight violet
      new THREE.Color('#f3a8c7'), // night rose
      new THREE.Color('#86e3ce'), // bioluminescent mint
      new THREE.Color('#f9d98c'), // soft nectar gold
    ];
    const leafPalette = [
      new THREE.Color('#1d4b3e'),
      new THREE.Color('#285e4d'),
      new THREE.Color('#3a7560'),
    ];

    const tmpPt = new THREE.Vector3();
    const tmpTan = new THREE.Vector3();
    const tmpSide = new THREE.Vector3();

    for (let i = 0; i < PLANT_COUNT; i++) {
      const u = Math.random();
      valleyPath.getPointAt(u, tmpPt);
      valleyPath.getTangentAt(u, tmpTan);
      tmpSide.crossVectors(tmpTan, upVec).normalize();

      const type = i < FLOWER_COUNT ? 0 : i < FLOWER_COUNT + LEAF_COUNT ? 1 : 2;
      const sideSign = Math.random() < 0.5 ? -1 : 1;
      const bed = u * 36 + (sideSign > 0 ? 0.5 : 0);
      const width = riverHalfWidth(u);
      const bedCenter = width + 4.0 + 1.9 * Math.sin(bed * Math.PI * 2);
      // Mix planted drifts along the banks with scattered plants farther out.
      const bedWidth = type === 0 ? 4 / 1.1 : 4;
      const bankDistance = Math.random() < 0.58
        ? bedCenter + (Math.random() - 0.5) * bedWidth
        : width + 0.85 + Math.pow(Math.random(), 1.45) * 13.0;
      const latDist = bankDistance * sideSign;
      const bankHeight = bankRise(bankDistance - width);
      const yBase = tmpPt.y - 2.6 + bankHeight + 0.5 + Math.random() * 0.85;

      const px = tmpPt.x + tmpSide.x * latDist + (Math.random() - 0.5) * 1.4;
      const py = yBase - (type === 0 ? 0 : 0.25);
      const pz = tmpPt.z + tmpSide.z * latDist + (Math.random() - 0.5) * 1.4;

      positions[i * 3] = px;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = pz;

      types[i] = type;
      seeds[i] = Math.random();

      const plantPalette = type === 0 ? palette : leafPalette;
      const bedIndex = Math.floor(bed);
      const bedColor = (bedIndex + (sideSign > 0 ? 4 : 0)) % palette.length;
      const mixedBed = (bedIndex + (sideSign > 0 ? 1 : 0)) % 3 === 2;
      const colorIndex = type === 0 && !mixedBed
        ? bedColor
        : Math.floor(Math.random() * plantPalette.length);
      const col = plantPalette[colorIndex];

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      const size = Math.random();
      sizes[i] = type === 0 ? (0.48 + size * 1.05) * 1.25 : type === 1 ? 0.7 + size * 0.7 : 1.1 + size * 0.55;

      // Outward radial dispersion direction for hover transition
      const ang = Math.random() * Math.PI * 2;
      scatterDirs[i * 3] = Math.cos(ang) * (4.0 + Math.random() * 10.0);
      scatterDirs[i * 3 + 1] = 2.5 + Math.random() * 12.0;
      scatterDirs[i * 3 + 2] = Math.sin(ang) * (4.0 + Math.random() * 10.0);
    }

    const flowerGeo = new THREE.BufferGeometry();
    flowerGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    flowerGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    flowerGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    flowerGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    flowerGeo.setAttribute('aType', new THREE.BufferAttribute(types, 1));
    flowerGeo.setAttribute('aScatter', new THREE.BufferAttribute(scatterDirs, 3));

    const flowerUniforms = {
      uTime: {value: 0},
      uPixelRatio: {value: Math.min(window.devicePixelRatio, 2)},
      uMouse: {value: new THREE.Vector2(99, 99)},
      uAspect: {value: window.innerWidth / window.innerHeight},
      uHover: {value: 0},
    };

    const flowerMat = new THREE.ShaderMaterial({
      uniforms: flowerUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aSeed;
        attribute float aType;
        attribute vec3 aScatter;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec2 uMouse;
        uniform float uAspect;
        uniform float uHover;

        varying vec3 vColor;
        varying float vSeed;
        varying float vType;
        varying float vGlow;
        varying float vFade;

        void main() {
          vColor = aColor;
          vSeed = aSeed;
          vType = aType;

          vec3 pos = position;
          // Gentle wind sway
          float sway = sin(uTime * 0.9 + aSeed * 12.0 + pos.x * 0.15) * 0.14;
          pos.x += sway;
          pos.y += cos(uTime * 0.7 + aSeed * 9.0) * 0.06;

          // Disperse outward into glowing particles on hover
          pos += aScatter * uHover;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(0.5, -mvPosition.z);

          // Flowers bloom from small to full size as they approach; leaves grow further back
          float bloom = aType < 0.5
            ? smoothstep(54.0, 10.0, dist)
            : smoothstep(72.0, 18.0, dist);
          float sizeFactor = mix(0.28, 1.28, bloom);
          sizeFactor *= mix(1.0, 0.55, uHover);

          vec4 clipPos = projectionMatrix * mvPosition;
          vec2 ndc = clipPos.xy / max(0.001, clipPos.w);

          // Screen-space mouse push + proximity glow
          vec2 delta = ndc - uMouse;
          delta.x *= uAspect;
          float mDist = length(delta);
          float push = exp(-mDist * 6.5) * 0.24;
          vec2 pushDir = mDist > 0.0001 ? normalize(delta) : vec2(0.0);
          clipPos.xy += vec2(pushDir.x / uAspect, pushDir.y) * push * clipPos.w;

          vGlow = exp(-mDist * 5.2);
          vFade = smoothstep(74.0, 22.0, dist) * smoothstep(0.6, 2.4, dist);

          gl_PointSize = aSize * sizeFactor * uPixelRatio * (185.0 / dist);
          gl_PointSize = clamp(gl_PointSize, 1.0, 72.0);
          gl_Position = clipPos;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vSeed;
        varying float vType;
        varying float vGlow;
        varying float vFade;

        uniform float uHover;

        void main() {
          vec2 uv = gl_PointCoord * 2.0 - 1.0;
          float r = length(uv);
          float angle = atan(uv.y, uv.x);

          float alpha = 0.0;
          vec3 col = vColor;

          if (uHover > 0.45) {
            // Soft floating orb during dispersion
            float orb = smoothstep(0.95, 0.05, r);
            alpha = orb * orb;
            col = mix(vColor, vec3(0.96, 0.94, 0.89), 0.35 + vGlow * 0.5);
          } else if (vType < 0.5) {
            // Multi-petal flower sprite
            float petals = 5.0 + floor(vSeed * 2.0);
            float shape = 0.66 + 0.34 * cos(angle * petals + vSeed * 6.2831);
            float petalMask = smoothstep(shape, shape - 0.32, r);
            float core = smoothstep(0.28, 0.0, r);
            alpha = max(petalMask * 0.78, core);
            col = mix(vColor, vec3(0.98, 0.95, 0.86), core * 0.75 + vGlow * 0.6);
          } else if (vType < 1.5) {
            // Botanical leaf sprite
            float rot = vSeed * 6.2831;
            float cs = cos(rot);
            float sn = sin(rot);
            vec2 luv = vec2(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs);
            float leafDist = abs(luv.x) * 1.9 + abs(luv.y) * 0.85;
            alpha = smoothstep(0.95, 0.25, leafDist) * 0.78;
          } else {
            // Tapered frond with staggered leaflets on either side of the stem.
            float tilt = (vSeed - 0.5) * 1.4;
            vec2 frond = vec2(uv.x * cos(tilt) - uv.y * sin(tilt),
                              uv.x * sin(tilt) + uv.y * cos(tilt));
            float height = clamp((0.9 - frond.y) / 1.8, 0.0, 1.0);
            float bend = (vSeed - 0.5) * height * height * 0.65;
            float across = abs(frond.x - bend);
            float width = 0.58 * sin(height * 3.14159) * (1.0 - 0.45 * height);
            float ribs = abs(fract(height * 6.0 - across * 1.25) - 0.5);
            float leaflets = (1.0 - smoothstep(0.10, 0.26, ribs))
              * (1.0 - smoothstep(width - 0.08, width + 0.035, across));
            float stem = 1.0 - smoothstep(0.02, 0.08, across);
            float tips = smoothstep(0.0, 0.1, height) * (1.0 - smoothstep(0.92, 1.0, height));
            alpha = max(leaflets, stem * 0.65) * tips * 0.78;
          }

          if (vType > 0.5 && uHover <= 0.45) {
            // Target 65% of a typical petal's luminance in linear color space.
            float leafLuminance = dot(col, vec3(0.2126, 0.7152, 0.0722));
            col *= (0.65 * 0.64) / leafLuminance;
          }

          alpha *= vFade * (0.72 + vGlow * 0.65);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const flowers = new THREE.Points(flowerGeo, flowerMat);
    flowers.frustumCulled = false;
    scene.add(flowers);

    const butterflyCanvas = document.createElement('canvas');
    butterflyCanvas.width = butterflyCanvas.height = 64;
    const butterflyCtx = butterflyCanvas.getContext('2d');
    if (butterflyCtx) {
      butterflyCtx.translate(32, 32);
      for (const side of [-1, 1]) {
        butterflyCtx.save();
        butterflyCtx.scale(side, 1);
        butterflyCtx.fillStyle = '#f5d1aa';
        butterflyCtx.beginPath();
        butterflyCtx.moveTo(1, 5);
        butterflyCtx.bezierCurveTo(2, -10, 27, -25, 29, -15);
        butterflyCtx.bezierCurveTo(31, -7, 22, 1, 15, 3);
        butterflyCtx.bezierCurveTo(25, 9, 17, 20, 9, 15);
        butterflyCtx.quadraticCurveTo(4, 12, 1, 5);
        butterflyCtx.fill();
        butterflyCtx.fillStyle = '#855643';
        butterflyCtx.beginPath();
        butterflyCtx.ellipse(20, -10, 3.5, 2.5, -0.6, 0, Math.PI * 2);
        butterflyCtx.fill();
        butterflyCtx.restore();
      }
      butterflyCtx.strokeStyle = '#fff2d7';
      butterflyCtx.lineWidth = 2;
      butterflyCtx.beginPath();
      butterflyCtx.moveTo(0, 11);
      butterflyCtx.lineTo(0, -5);
      butterflyCtx.lineTo(-4, -10);
      butterflyCtx.moveTo(0, -5);
      butterflyCtx.lineTo(4, -10);
      butterflyCtx.stroke();
    }
    const butterflyTexture = new THREE.CanvasTexture(butterflyCanvas);
    butterflyTexture.colorSpace = THREE.SRGBColorSpace;
    const butterflies = ['#ffe1b9', '#f6bce0', '#d5d4ff'].map((color, index) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: butterflyTexture,
        color,
        transparent: true,
        depthWrite: false,
      }));
      sprite.visible = false;
      scene.add(sprite);
      return {
        sprite,
        anchor: new THREE.Vector3(),
        along: new THREE.Vector3(),
        side: new THREE.Vector3(),
        phase: 0,
        start: 0,
        end: 0,
        next: (1.5 + index * 3 + Math.random() * 2) / 1.75,
      };
    });

    // Floating night dust / pollen motes
    const DUST_COUNT = 750;
    const dustPos = new Float32Array(DUST_COUNT * 3);
    const dustSeed = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i++) {
      const u = Math.random();
      valleyPath.getPointAt(u, tmpPt);
      dustPos[i * 3] = tmpPt.x + (Math.random() - 0.5) * 32;
      dustPos[i * 3 + 1] = tmpPt.y + (Math.random() - 0.3) * 10;
      dustPos[i * 3 + 2] = tmpPt.z + (Math.random() - 0.5) * 32;
      dustSeed[i] = Math.random();
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1));
    const dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: flowerUniforms.uTime,
        uPixelRatio: flowerUniforms.uPixelRatio,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 0.6 + aSeed * 15.0) * 0.7;
          p.x += cos(uTime * 0.4 + aSeed * 11.0) * 0.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = max(1.0, -mv.z);
          vAlpha = smoothstep(55.0, 10.0, d) * (0.3 + 0.35 * sin(uTime * 1.4 + aSeed * 20.0));
          gl_PointSize = (2.2 + aSeed * 2.5) * uPixelRatio * (40.0 / d);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord * 2.0 - 1.0);
          float a = smoothstep(1.0, 0.1, r) * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(0.96, 0.94, 0.88, a);
        }
      `,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    dust.frustumCulled = false;
    scene.add(dust);

    // Subtle moonlit ray sprites along valley
    const rayCanvas = document.createElement('canvas');
    rayCanvas.width = 64;
    rayCanvas.height = 256;
    const rctx = rayCanvas.getContext('2d');
    if (rctx) {
      const grad = rctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, 'rgba(245, 239, 226, 0.0)');
      grad.addColorStop(0.35, 'rgba(215, 225, 255, 0.10)');
      grad.addColorStop(1, 'rgba(245, 239, 226, 0.0)');
      rctx.fillStyle = grad;
      rctx.fillRect(0, 0, 64, 256);
    }
    const rayTex = new THREE.CanvasTexture(rayCanvas);
    const raySprites: THREE.Sprite[] = [];
    for (let i = 0; i < 14; i++) {
      const spMat = new THREE.SpriteMaterial({
        map: rayTex,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(spMat);
      valleyPath.getPointAt(i / 14, tmpPt);
      sp.position.set(tmpPt.x + (Math.random() - 0.5) * 14, tmpPt.y + 8, tmpPt.z + (Math.random() - 0.5) * 14);
      sp.scale.set(9 + Math.random() * 8, 28 + Math.random() * 12, 1);
      scene.add(sp);
      raySprites.push(sp);
    }

    // Post-processing
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let vigPass: ShaderPass | null = null;
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.78,
        0.62,
        0.26,
      );
      composer.addPass(bloomPass);
      vigPass = new ShaderPass(VignetteNoiseShader);
      vigPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
      composer.addPass(vigPass);
    } catch {
      composer = null;
    }

    // Virtual scroller + mouse state
    let pathT = 0;
    let scrollVel = 0;
    let smoothSpeed = 0;
    let lastTouchY: number | null = null;
    let pointerNdcX = 0;
    let pointerNdcY = 0;
    let smoothCamTiltX = 0;
    let smoothCamTiltY = 0;
    let hoverProgress = 0;

    const onWheel = (e: WheelEvent) => {
      scrollVel += e.deltaY * 0.000018;
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) lastTouchY = e.touches[0].clientY;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0 && lastTouchY !== null) {
        const dy = lastTouchY - e.touches[0].clientY;
        lastTouchY = e.touches[0].clientY;
        // 20x touch multiplier
        scrollVel += dy * 20 * 0.000012;
      }
    };
    const onTouchEnd = () => {
      lastTouchY = null;
    };
    const onPointerMove = (e: PointerEvent) => {
      pointerNdcX = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNdcY = -(e.clientY / window.innerHeight) * 2 + 1;
      flowerUniforms.uMouse.value.set(pointerNdcX, pointerNdcY);
    };

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
      flowerUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
      flowerUniforms.uAspect.value = w / h;
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.setSize(w, h);
      if (vigPass) vigPass.uniforms.uResolution.value.set(w, h);
    };

    window.addEventListener('wheel', onWheel, {passive: true});
    window.addEventListener('touchstart', onTouchStart, {passive: true});
    window.addEventListener('touchmove', onTouchMove, {passive: true});
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('resize', onResize);

    // Trigger loader fade-out + UI reveal
    const loadTimer = window.setTimeout(() => setLoaded(true), 320);
    const introTimer = window.setTimeout(() => setUiOn(true), 680);

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      // Smooth hover dispersion + audio filter muffling
      const hTarget = hoverTargetRef.current;
      hoverProgress += (hTarget - hoverProgress) * 0.055;
      flowerUniforms.uHover.value = hoverProgress;
      flowerUniforms.uTime.value = elapsed;
      riverClock.value = elapsed;
      riverHover.value = hoverProgress;
      river.visible = hoverProgress < 0.72;

      const store = audioRef.current;
      if (store.isInitialized && store.filter && store.ctx) {
        const targetCutoff = hTarget > 0.5 ? 320 : 2200;
        store.filter.frequency.setTargetAtTime(targetCutoff, store.ctx.currentTime, 0.18);
      }

      // Idle drift + virtual scroll eased to a stop during hover
      const flightMix = 1 - hoverProgress;
      const idleDrift = 0.00014 * (dt * 60) * flightMix;
      scrollVel *= Math.pow(0.92, dt * 60);
      const step = idleDrift + scrollVel * flightMix;
      pathT = (pathT + step + 1) % 1;

      smoothSpeed += (Math.min(1, Math.abs(scrollVel) * 140) - smoothSpeed) * 0.08;

      valleyPath.getPointAt(pathT, camPos);
      valleyPath.getPointAt((pathT + 0.018) % 1, lookTarget);

      smoothCamTiltX += (pointerNdcX * 0.85 - smoothCamTiltX) * 0.04;
      smoothCamTiltY += (pointerNdcY * 0.45 - smoothCamTiltY) * 0.04;

      camera.position.copy(camPos);
      camera.lookAt(
        lookTarget.x + smoothCamTiltX * 2.2,
        lookTarget.y - 0.55 + smoothCamTiltY * 1.4,
        lookTarget.z,
      );

      for (const butterfly of butterflies) {
        if (elapsed >= butterfly.next) {
          const ahead = (pathT + 0.016 + Math.random() * 0.014) % 1;
          valleyPath.getPointAt(ahead, butterfly.anchor);
          valleyPath.getTangentAt(ahead, butterfly.along);
          butterfly.side.crossVectors(butterfly.along, upVec).normalize();
          const bank = (4.5 + Math.random() * 3) * (Math.random() < 0.5 ? -1 : 1);
          butterfly.anchor.addScaledVector(butterfly.side, bank);
          butterfly.anchor.y -= 0.6;
          butterfly.phase = Math.random() * Math.PI * 2;
          butterfly.start = elapsed;
          butterfly.end = elapsed + 4 + Math.random() * 3;
          // Flights average 5.5 seconds. Shorten the gap to raise the start rate by 75%.
          const averageGap = (5.5 + 6) / 1.75 - 5.5;
          butterfly.next = butterfly.end + averageGap + (Math.random() - 0.5) * 1.2;
        }

        const {sprite} = butterfly;
        sprite.visible = elapsed < butterfly.end && hoverProgress < 0.45;
        if (!sprite.visible) continue;

        const age = elapsed - butterfly.start;
        const drift = age * 1.6 + butterfly.phase;
        sprite.position.copy(butterfly.anchor)
          .addScaledVector(butterfly.along, Math.sin(drift * 0.6) * 2.7)
          .addScaledVector(butterfly.side, Math.cos(drift) * 1.6);
        sprite.position.y += Math.sin(drift * 1.4) * 0.75 + Math.sin(age * 8) * 0.12;
        const flap = 0.25 + 0.75 * Math.abs(Math.sin(age * 24 + butterfly.phase));
        sprite.scale.set(0.8 * flap, 0.8, 1);
        sprite.material.rotation = Math.cos(drift) * 0.35;
        sprite.material.opacity = Math.min(1, age * 2, (butterfly.end - elapsed) * 2)
          * (1 - hoverProgress);
      }

      if (vigPass) {
        vigPass.uniforms.uTime.value = elapsed;
        vigPass.uniforms.uSpeed.value = smoothSpeed;
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      rafId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(loadTimer);
      window.clearTimeout(introTimer);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);

      if (audioRef.current.ctx) {
        audioRef.current.ctx.close().catch(() => {});
        audioRef.current.ctx = null;
        audioRef.current.isInitialized = false;
      }

      flowerGeo.dispose();
      flowerMat.dispose();
      riverGeometry.dispose();
      riverMaterial.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      butterflyTexture.dispose();
      for (const {sprite} of butterflies) sprite.material.dispose();
      rayTex.dispose();
      for (const sp of raySprites) {
        sp.material.dispose();
      }
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="fernhollow-root">
      <div id="valley" aria-hidden="true">
        <div className="js-canvas-container" ref={containerRef} />
      </div>

      <div className={`ui ${uiOn ? 'on' : ''}`} id="ui">
        <header>
          <a
            className="logo"
            href="#fernhollow"
            aria-label="Fernhollow"
            onClick={(e) => {
              e.preventDefault();
            }}
          >
            Fernhollow
          </a>
          <nav aria-label="Main">
            <a
              href="#work"
              onClick={(e) => {
                e.preventDefault();
                onNavigateTab('project');
              }}
            >
              Work
            </a>
            <a
              href="#about"
              onClick={(e) => {
                e.preventDefault();
              }}
            >
              About
            </a>
            <a
              href="#journal"
              onClick={(e) => {
                e.preventDefault();
                onNavigateTab('developer');
              }}
            >
              Journal
            </a>
            <a
              className="pill"
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                onNavigateTab('project');
              }}
            >
              Let’s talk
            </a>
          </nav>
        </header>

        <section className="hero">
          <h1>Grown, not built.</h1>
          <p className="cap">
            Rooted in nature.
            <br />
            Built for what’s next.
          </p>
          <a
            className="go"
            href="#work"
            id="go"
            aria-label="See our work"
            onPointerEnter={() => {
              hoverTargetRef.current = 1;
            }}
            onPointerLeave={() => {
              hoverTargetRef.current = 0;
            }}
            onClick={(e) => {
              e.preventDefault();
              onNavigateTab('project');
            }}
          >
            <svg viewBox="0 0 24 24">
              <path d="M4 12h16M14 6l6 6-6 6" />
            </svg>
          </a>
        </section>

        <div className="corner">
          <span>Scroll to wander</span>
          <i />
          <button
            type="button"
            className="sound"
            id="sound"
            aria-pressed={!isMuted}
            aria-label="Ambient sound"
            onClick={toggleSound}
          >
            <svg viewBox="0 0 24 24">
              <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5Z" />
              <path className="w" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
              <path className="x" d="m16 10 4 4m0-4-4 4" />
            </svg>
          </button>
        </div>
      </div>

      <div className={`loader ${loaded ? 'gone' : ''}`} id="loader">
        <span />
      </div>
    </div>
  );
}
