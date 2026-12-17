'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const white = 0xfaffff,
  red = 0xe81835,
  ink = 0x241d36,
  gold = 0xffac12;

export default function WinterFriends() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
    });
    if (!context) return;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      alpha: true,
      antialias: true,
    });
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-8, 8, 5, -0.5, 0.1, 60);
    camera.position.z = 25;
    scene.add(new THREE.HemisphereLight(0xfffaff, 0x95baff, 1.85));
    const light = new THREE.DirectionalLight(0xffefd7, 2.05);
    light.position.set(-4, 7, 4);
    scene.add(light);
    const sphere = new THREE.SphereGeometry(1, 20, 14);
    const cylinder = new THREE.CylinderGeometry(1, 1, 2, 24);
    const cone = new THREE.ConeGeometry(1, 2, 24);
    const materials = new Map<number, THREE.MeshStandardMaterial>();
    function group(parent: THREE.Object3D, x: number, y: number, z = 0) {
      const g = new THREE.Group();
      parent.add(g);
      g.position.set(x, y, z);
      return g;
    }
    function part(
      parent: THREE.Object3D,
      color: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h = w,
      d = w,
      geometry: THREE.BufferGeometry = sphere,
    ) {
      if (!materials.has(color))
        materials.set(
          color,
          new THREE.MeshStandardMaterial({ color, roughness: 0.64 }),
        );
      const m = new THREE.Mesh(geometry, materials.get(color));
      m.position.set(x, y, z);
      m.scale.set(w, h, d);
      parent.add(m);
      return m;
    }

    const santa = group(scene, 0, 0);
    const coat = group(santa, 0, 0.35);
    part(coat, red, 0, 0.79, 0, 1.14, 1.08, 0.89);
    part(coat, white, 0, 0.12, 0, 1.05, 0.25, 0.82);
    part(coat, ink, 0, 0.61, 0, 1.15, 0.18, 0.9, cylinder);
    part(coat, gold, 0, 0.61, 0.93, 0.28, 0.23, 0.07);
    part(coat, ink, 0, 0.61, 1, 0.15, 0.11, 0.04);
    const head = group(coat, 0, 2, 0.12);
    const skin = 0xffaf75;
    part(head, skin, 0, 0, 0, 1.04, 0.95, 0.87);
    part(head, white, 0, -0.53, 0.34, 1.05, 0.83, 0.68);
    for (const side of [-1, 1]) {
      part(santa, ink, side * 0.55, 0.18, 0.18, 0.5, 0.23, 0.61);
      part(coat, red, side * 1.03, 1.05, 0, 0.36, 0.68, 0.39).rotation.z =
        side * 0.37;
      part(coat, white, side * 1.1, 0.78, 0.32, 0.36, 0.27, 0.36);
      part(coat, 0x15785a, side * 0.95, 0.76, 0.62, 0.34, 0.36, 0.34);
      part(head, white, side * 0.93, 0, 0.13, 0.23, 0.58, 0.43);
      part(head, 0xff6854, side * 0.58, -0.08, 0.69, 0.29, 0.17, 0.09);
      part(head, white, side * 0.4, 0.42, 0.8, 0.29, 0.085, 0.09).rotation.z =
        side * 0.19;
      for (let i = -2; i <= 2; i++) {
        part(
          head,
          ink,
          side * 0.39 + i * 0.073,
          0.15 - i * i * 0.022,
          0.852,
          0.063,
        );
      }
    }
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.43;
      part(
        head,
        white,
        Math.sin(a) * 0.9,
        -0.23 - Math.cos(a) * 0.84,
        0.59,
        0.27,
        0.32,
        0.29,
      );
    }
    const mouth = group(head, 0, -0.55, 1.02);
    part(mouth, 0x611632, 0, 0, 0, 0.36, 0.32, 0.065);
    part(mouth, 0xf45468, 0, -0.155, 0.05, 0.21, 0.11, 0.03);
    for (const side of [-1, 1])
      part(head, white, side * 0.32, -0.29, 1.05, 0.44, 0.19, 0.18).rotation.z =
        -side * 0.27;
    part(head, 0xff8460, 0, -0.1, 1.1, 0.26, 0.21, 0.2);
    part(head, red, -0.07, 0.92, 0, 1, 0.82, 0.81).rotation.z = -0.12;
    part(head, red, -0.69, 1.43, 0, 0.38, 0.71, 0.47).rotation.z = -1.15;
    part(head, white, -1.24, 1.01, 0.06, 0.32);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      part(
        head,
        white,
        Math.cos(a) * 0.97,
        0.71 + 0.09 * Math.cos(a),
        Math.sin(a) * 0.78,
        0.27,
        0.23,
        0.26,
      );
    }

    const snow = group(scene, 0, 0);
    part(snow, white, 0, 1, 0, 1.22, 1.09, 1.06);
    for (const y of [0.56, 1.04, 1.51])
      part(snow, ink, 0, y, 1.055 - Math.abs(1 - y) * 0.3, 0.105);
    const scarf = group(snow, 0, 1.85);
    part(scarf, red, 0, 0, 0, 1.02, 0.24, 0.94);
    part(scarf, red, 0.57, -0.38, 0.86, 0.23, 0.65, 0.13).rotation.z = 0.26;
    part(scarf, gold, 0.69, -0.74, 0.985, 0.215, 0.07, 0.04).rotation.z = 0.26;
    const face = group(snow, 0, 2.55);
    part(face, white, 0, 0, 0, 0.98, 0.89, 0.92);
    for (const side of [-1, 1]) {
      part(face, ink, side * 0.35, 0.13, 0.858, 0.106, 0.147, 0.085);
      part(face, white, side * 0.35 - 0.025, 0.18, 0.939, 0.033);
      part(face, 0xff9b94, side * 0.55, -0.14, 0.748, 0.165, 0.094, 0.044);
    }
    for (let i = -2; i <= 2; i++)
      part(face, ink, i * 0.16, -0.38 + i * i * 0.037, 0.84, 0.052);
    part(face, 0xff7300, 0, -0.06, 1.17, 0.145, 0.39, 0.145, cone).rotation.x =
      Math.PI / 2;
    const hat = group(face, 0, 0.68);
    hat.rotation.z = -0.14;
    part(hat, 0x162449, 0, 0, 0, 1.06, 0.085, 1.02, cylinder);
    part(hat, 0x172448, 0, 0.42, 0, 0.72, 0.45, 0.72, cylinder);
    part(hat, red, 0, 0.22, 0, 0.742, 0.14, 0.742, cylinder);
    part(hat, 0x0a9860, 0.5, 0.36, 0.57, 0.15, 0.31, 0.075).rotation.z = -0.6;
    part(hat, red, 0.43, 0.22, 0.67, 0.12);
    const arms = [-1, 1].map((side) => {
      const arm = group(snow, side * 0.84, 1.36);
      part(arm, 0x693e35, 0, 0.58, 0, 0.069, 0.66, 0.069, cylinder);
      part(
        arm,
        0x693e35,
        side * 0.14,
        1,
        0,
        0.052,
        0.27,
        0.052,
        cylinder,
      ).rotation.z = -side * 0.67;
      arm.rotation.z = -side * 0.91;
      return arm;
    });

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    function draw(t: number) {
      const laugh = Math.max(0, Math.sin(t * 1.52)) ** 2;
      const bounce = laugh * (0.5 + 0.5 * Math.sin(t * 15));
      coat.position.y = 0.35 + bounce * 0.14;
      coat.rotation.z = 0.04 * Math.sin(t * 2);
      head.rotation.x = -0.05 - 0.21 * bounce;
      mouth.scale.y = 0.33 + bounce * 0.83;
      santa.rotation.y = 0.29 + 0.14 * Math.sin(t * 1.4);
      snow.rotation.y = -0.35 + 0.22 * Math.sin(t * 0.92);
      face.rotation.z = 0.1 * Math.sin(t * 1.7);
      arms[1]!.rotation.z =
        -0.72 + 0.36 * Math.sin(t * 4) * Math.max(0, Math.cos(t * 1.52));
      renderer.render(scene, camera);
    }
    function resize() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.setSize(w, h, false);
      camera.right = (2.75 * w) / h;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
      santa.position.x = -camera.right * 0.636;
      snow.position.x = camera.right * 0.636;
      draw(0);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    let last = 0;
    function animate() {
      renderer.setAnimationLoop(
        reduced.matches || document.hidden
          ? null
          : (ms) => {
              if (ms - last < 32) return;
              last = ms;
              draw(ms / 1000);
            },
      );
      if (reduced.matches) draw(0);
    }
    animate();
    document.addEventListener('visibilitychange', animate);
    reduced.addEventListener('change', animate);
    return () => {
      document.removeEventListener('visibilitychange', animate);
      reduced.removeEventListener('change', animate);
      observer.disconnect();
      renderer.setAnimationLoop(null);
      for (const m of materials.values()) m.dispose();
      for (const g of [sphere, cylinder, cone]) g.dispose();
      renderer.dispose();
    };
  }, []);
  return (
    <canvas ref={ref} className="absolute inset-x-0 top-0 h-[33%] w-full" />
  );
}
