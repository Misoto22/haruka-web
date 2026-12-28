import { CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, Vector2, Vector3 } from 'three';

/** What a spacecraft carried and let go on the way; NASA's models show them without it. In the measure and the directions of each model. */
interface Rider { until: number; build(): Group }

const paint = (color: string, metalness: number, roughness: number) => new MeshStandardMaterial({ color, metalness, roughness, side: DoubleSide });
/** A round part from its outline, pairs of radius and height; edges stay sharp. */
const turned = (skin: MeshStandardMaterial, outline: [number, number][]) => new Mesh(new LatheGeometry(outline.flatMap(([r, y], i) => (i && i < outline.length - 1 ? [new Vector2(r, y), new Vector2(r, y - 1e-4)] : [new Vector2(r, y)])), 72), skin);
const bar = (skin: MeshStandardMaterial, r: number, from: Vector3, to: Vector3) => {
  const way = to.clone().sub(from), mesh = new Mesh(new CylinderGeometry(r, r, way.length(), 10), skin);
  mesh.position.copy(from).addScaledVector(way, 0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way.normalize());
  return mesh;
};
/** A blunt cone that opens upwards: its nose lies at `low`, and `high` above that it is `r` wide. */
const shield = (r: number, blunt: number, low: number, high: number): [number, number][] => {
  // The ball at the nose goes over into the cone where both lean the same way.
  const slope = Math.atan2(high, r), R = blunt / Math.sin(slope), sunk = R * (1 - Math.cos(slope));
  const ball = Array.from({ length: 9 }, (_, i): [number, number] => { const a = (i / 8) * slope; return [R * Math.sin(a), low + R * (1 - Math.cos(a))]; });
  return [...ball, [r, low + sunk + (r - blunt) * Math.tan(slope)]].reverse() as [number, number][];
};

export const RIDERS: Record<string, Rider> = {
  // The lander in its heat shield, 3.5 m wide, on the bottom half of the case that kept it free of germs. The top half flew off right after the launch.
  viking1: {
    until: Date.parse('1976-07-20T08:51Z'),
    build() {
      const all = new Group(), white = paint('#e2e0da', 0.05, 0.6), metal = paint('#a9adb2', 0.8, 0.4);
      all.add(turned(white, [[0, -1.08], [1.25, -1.1], [1.7, -1.3], [1.85, -1.55], [1.85, -1.68], [1.76, -1.7]]), turned(paint('#9b6a45', 0.05, 0.85), shield(1.75, 0.45, -2.36, 0.64)));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2, b = a + (i % 2 ? 0.35 : -0.35); all.add(bar(metal, 0.022, new Vector3(Math.sin(a) * 1.05, -0.25, Math.cos(a) * 1.05), new Vector3(Math.sin(b) * 1.2, -1.12, Math.cos(b) * 1.2))); }
      return all;
    },
  },
  // Huygens, 2.7 m wide, on the ring that still stands there empty.
  cassini: {
    until: Date.parse('2004-12-25T02:00Z'),
    build() {
      const all = new Group(), foil = paint('#c98f3c', 0.75, 0.36);
      all.add(turned(foil, [[0, 0.62], [0.7, 0.58], [0.98, 0.36], [1.3, 0.12], [1.35, 0.06]]), turned(foil, shield(1.35, 0.62, -0.42, 0.78)));
      all.rotation.z = Math.PI / 2;
      all.position.set(1.9, -1.16, 0);
      return new Group().add(all);
    },
  },
  // The probe that fell into Jupiter, 1.26 m wide. Its nose looked backwards, over the engine.
  galileo: {
    until: Date.parse('1995-07-13T05:30Z'),
    build() {
      const all = new Group();
      all.add(turned(paint('#7a5a40', 0.05, 0.85), shield(10.7, 3.8, -9, 10.7)), turned(paint('#d8cfbd', 0.05, 0.7), [[0, 5], [6, 4.4], [10.7, 0]]));
      all.rotation.x = Math.PI / 2;
      all.position.z = -38;
      return new Group().add(all);
    },
  },
  // The solid motor that braked it into its orbit and was then thrown off.
  magellan: {
    until: Date.parse('1990-08-10T17:10Z'),
    build() {
      const all = new Group(), ball = new Mesh(new SphereGeometry(0.62, 48, 32), paint('#d6d3cb', 0.2, 0.5));
      ball.position.y = -2.4;
      all.add(ball, turned(paint('#a9adb2', 0.8, 0.4), [[1.02, -1.86], [0.66, -2.3], [0.6, -2.32]]), turned(paint('#4a423d', 0.6, 0.5), [[0, -3.1], [0.14, -3.12], [0.2, -3.25], [0.3, -3.5], [0.37, -3.85], [0.34, -3.85], [0.12, -3.2]]));
      return all;
    },
  },
};
