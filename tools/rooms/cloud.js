import { Color } from 'three';
import { fifo } from './fifo.js';
import { commit, put } from '../kit.js';
import { lettering } from '../lettering.js';
import { addTraces } from '../traces.js';

/** Three services in containers. They hand each other messages over one queue in front of them. */
const SERVICES = [
  { name: 'AUTH', x: -5.1, color: '#ffffff', ink: '#07272b' },
  { name: 'EVENTS', x: 0, color: '#d9ee45', ink: '#07272b' },
  { name: 'NOTIFY', x: 5.1, color: '#f5b41f', ink: '#07272b' },
];
const BOX = { width: 4.3, height: 2.5, depth: 2.6, base: 0.55, z: -1.6 };
const RIBS = 9;
const QUEUE = { z: 2.5, top: 0.62, pitch: 1.24, length: 17 };
/** The place in the queue that the red bit takes. */
const RED = 10;

export const cloud = {
  ...fifo,

  camera(cue, shot) {
    const pose = { focus: [0.3, 1.5, 0.3], size: [18.4, 6.4], yaw: -20, pitch: 24 };
    return [
      shot(cue.in(0.34), { ...pose, yaw: -40 }),
      ...cue.holds(({ time, frame }) => shot(time, { ...pose, frame })),
      shot(cue.out(0.5), { focus: [0, 5.3, 0], distance: 8.6 }),
      shot(cue.out(1), { focus: [0, 5.3, -16], distance: 7.4 }),
    ];
  },

  build(kit) {
    const { colors } = kit;
    kit.monument('CLOUD', { size: 5.6, tracking: 0.06 });
    const pulse = addTraces(kit, 'floor', [
      { points: [[-13, 4.9], [-6, 4.9], [-4, 6.9], [-4, 14]], lanes: 6 },
      { points: [[13, 4.9], [6, 4.9], [4, 6.9], [4, 14]], lanes: 6 },
    ]);

    const night = new Color('#07272b');
    const parts = [];
    const box = (color, x, y, z, sx, sy, sz) => parts.push({ color: new Color(color), at: [x, y, z, sx, sy, sz] });

    SERVICES.forEach(({ x, color }) => {
      const middle = BOX.base + BOX.height / 2;
      const front = BOX.z + BOX.depth / 2;
      box(night, x, BOX.base / 2, BOX.z, BOX.width + 0.3, BOX.base, BOX.depth + 0.3);
      box(color, x, middle, BOX.z, BOX.width, BOX.height, BOX.depth);
      // Corrugated walls between a frame of beams.
      for (let i = 0; i < RIBS; i += 1) {
        const across = x + ((i + 0.5) / RIBS - 0.5) * (BOX.width - 0.4);
        box(color, across, BOX.base + BOX.height + 0.04, BOX.z, 0.2, 0.1, BOX.depth - 0.3);
      }
      for (let i = 0; i < 6; i += 1) {
        const along = BOX.z + ((i + 0.5) / 6 - 0.5) * (BOX.depth - 0.4);
        box(color, x - BOX.width / 2 - 0.04, middle, along, 0.1, BOX.height - 0.4, 0.18);
      }
      [-1, 1].forEach((side) => {
        box(night, x + side * (BOX.width / 2 - 0.07), middle, front + 0.03, 0.14, BOX.height, 0.1);
        box(night, x, middle + side * (BOX.height / 2 - 0.07), front + 0.03, BOX.width, 0.14, 0.1);
      });
      // Three lamps say that the service is healthy, and a chute leads to the queue.
      for (let i = 0; i < 3; i += 1) box('#2bb3b8', x - 1.6 + i * 0.32, BOX.base + 0.42, front + 0.05, 0.18, 0.18, 0.08);
      box(night, x, 0.3, (front + QUEUE.z) / 2, 1.1, 0.24, QUEUE.z - front);
    });
    const length = QUEUE.length * QUEUE.pitch + 0.6;
    box(night, 0, 0.22, QUEUE.z, length, 0.44, 1.5);
    box(colors.light, 0, 0.47, QUEUE.z - 0.68, length, 0.12, 0.12);
    box(colors.light, 0, 0.47, QUEUE.z + 0.68, length, 0.12, 0.12);

    const still = kit.swarm(kit.cube(), kit.paint({ gloss: 0.12, self: 0.2 }), parts.length, { shadows: ['floor', 'back'] });
    parts.forEach(({ color, at }, i) => {
      still.setColorAt(i, color);
      put(still, i, ...at);
    });
    commit(still, true);

    SERVICES.forEach(({ name, x, ink }) => {
      const word = kit.mesh(lettering(name, { size: 0.8, depth: 0.08, tracking: 0.05 }), kit.paint({ color: ink, self: 0.5 }), {
        shadows: [],
      });
      word.position.set(x, BOX.base + 1, BOX.z + BOX.depth / 2 + 0.1);
    });

    const messages = kit.swarm(kit.cube(), kit.paint({ gloss: 0.14, self: 0.4 }), QUEUE.length);
    const place = (i) => (i - (QUEUE.length - 1) / 2) * QUEUE.pitch;
    for (let i = 0; i < QUEUE.length; i += 1) {
      const size = i === RED ? 1e-4 : 0.74;
      messages.setColorAt(i, new Color(i % 3 === 1 ? '#d9ee45' : '#ffffff'));
      put(messages, i, place(i), 0.44 + size / 2, QUEUE.z, size);
    }
    commit(messages, true);

    return {
      update({ clock }) {
        pulse(clock);
      },
      bit(_, pose) {
        pose.size = 0.8;
        pose.position.set(place(RED), 0.44 + 0.4, QUEUE.z);
      },
    };
  },
};
