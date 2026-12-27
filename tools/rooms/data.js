import { Color, LatheGeometry, Vector2 } from 'three';
import { npu } from './npu.js';
import { commit, put, putTurned } from '../kit.js';
import { pawnGeometry } from '../pawn.js';
import { addTraces } from '../traces.js';

/** A chess game and its analysis: every bar shows how good the position was for White after one move. */
const POSITION = {
  white: { king: ['g1'], rook: ['d1'], bishop: ['c4'], pawn: ['a2', 'b2', 'e4', 'f2', 'g2', 'h2'] },
  black: { king: ['g8'], rook: ['d8'], bishop: ['e6'], pawn: ['a7', 'b7', 'e5', 'f7', 'g7', 'h7'] },
};
const SHARES = [0.52, 0.55, 0.5, 0.54, 0.58, 0.55, 0.61, 0.57, 0.63, 0.66, 0.62, 0.68, 0.36, 0.33, 0.38, 0.31, 0.35, 0.28];
/** The mistake: the move after which White's advantage was gone. */
const MISTAKE = 12;
const BOARD = { top: 0.5, z: 1.5 };
const CHART = { z: -4.6, height: 4.2, pitch: 0.56 };

const PROFILES = {
  bishop: [[0.36, 0], [0.38, 0.08], [0.25, 0.3], [0.14, 0.9], [0.25, 1], [0.13, 1.06], [0.25, 1.28], [0.16, 1.52], [0.07, 1.6], [0.08, 1.68], [0, 1.72]],
  rook: [[0.38, 0], [0.4, 0.08], [0.27, 0.3], [0.21, 0.88], [0.33, 0.98], [0.33, 1.3], [0.2, 1.3], [0.2, 1.16], [0, 1.16]],
  king: [[0.4, 0], [0.42, 0.08], [0.28, 0.32], [0.17, 1.12], [0.31, 1.24], [0.17, 1.32], [0.3, 1.74], [0.12, 1.84], [0, 1.86]],
};

const profile = (points) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), 28);
const squareOf = (name) => [name.charCodeAt(0) - 97 - 3.5, BOARD.z + 4.5 - Number(name[1])];

export const data = {
  ...npu,

  camera(cue, shot) {
    const pose = { focus: [0, 1.7, -0.9], size: [14, 10.4], yaw: 26, pitch: 33 };
    return [
      shot(cue.in(0.34), { ...pose, yaw: 50 }),
      ...cue.holds(({ time, frame }) => shot(time, { ...pose, frame })),
      shot(cue.out(0.42), { focus: [1.7, 0.4, 0], distance: 10.5, yaw: 2, pitch: 76 }),
      shot(cue.out(1), { focus: [1.7, -9.4, 0], distance: 8, pitch: 84 }),
    ];
  },

  build(kit) {
    kit.monument('DATA', { size: 6.4, depth: 0.9, tracking: 0.07 });
    const pulse = addTraces(kit, 'floor', [
      { points: [[-12, 1], [-5.4, 1]], lanes: 8 },
      { points: [[5.4, 1], [8.4, 1], [10.4, -1], [12, -1]], lanes: 8 },
    ]);

    const white = new Color('#ffffff');
    const dark = new Color('#2a1560');
    const violet = new Color('#7b5cf0');
    const bars = SHARES.length;
    const blocks = kit.swarm(kit.cube(), kit.paint({ gloss: 0.14, self: 0.25 }), 1 + 64 + bars * 2 + 1, { shadows: ['floor', 'back'] });
    let next = 0;
    const box = (color, ...at) => {
      blocks.setColorAt(next, color);
      put(blocks, next, ...at);
      next += 1;
    };

    box(dark, 0, BOARD.top / 2 - 0.03, BOARD.z, 8.7, BOARD.top - 0.06, 8.7);
    for (let i = 0; i < 64; i += 1) {
      const file = i % 8;
      const rank = Math.floor(i / 8);
      // a1 is a dark square.
      const isDark = (file + rank) % 2 === 0;
      box(isDark ? violet : white, file - 3.5, BOARD.top - 0.06, BOARD.z + 3.5 - rank, 0.98, 0.12, 0.98);
    }

    const across = (i) => (i - (bars - 1) / 2) * CHART.pitch;
    box(dark, 0, 0.12, CHART.z, bars * CHART.pitch + 0.4, 0.24, 1);
    SHARES.forEach((share, i) => {
      const light = share * CHART.height;
      const rest = CHART.height - light;
      box(white, across(i), 0.24 + light / 2, CHART.z, CHART.pitch - 0.1, light, 0.6);
      box(dark, across(i), 0.24 + light + rest / 2, CHART.z, CHART.pitch - 0.1, rest, 0.6);
    });
    commit(blocks, true);

    const shapes = { pawn: pawnGeometry(28), ...Object.fromEntries(Object.entries(PROFILES).map(([name, points]) => [name, profile(points)])) };
    Object.entries(shapes).forEach(([kind, shape]) => {
      const men = Object.entries(POSITION).flatMap(([side, pieces]) => pieces[kind].map((square) => [side, square]));
      const swarm = kit.swarm(shape, kit.paint({ gloss: 0.3, self: 0.1 }), men.length, { shadows: [] });
      men.forEach(([side, square], i) => {
        const [x, z] = squareOf(square);
        swarm.setColorAt(i, side === 'white' ? white : dark);
        putTurned(swarm, i, x, BOARD.top, z, 0, 0, 0, 1.12);
      });
      commit(swarm, true);
    });
    // The crosses on the kings.
    const crosses = kit.swarm(kit.cube(), kit.paint({ gloss: 0.3, self: 0.1 }), 4, { shadows: [] });
    ['white', 'black'].forEach((side, i) => {
      const [x, z] = squareOf(POSITION[side].king[0]);
      const y = BOARD.top + 1.86 * 1.12 + 0.16;
      [[0.09, 0.4], [0.3, 0.09]].forEach(([wide, tall], k) => {
        crosses.setColorAt(i * 2 + k, side === 'white' ? white : dark);
        put(crosses, i * 2 + k, x, y, z, wide, tall, 0.09);
      });
    });
    commit(crosses, true);

    return {
      update({ clock }) {
        pulse(clock);
      },
      /** The red bit marks the mistake. */
      bit(_, pose) {
        pose.size = 0.62;
        pose.position.set(across(MISTAKE), 0.24 + CHART.height + 0.31, CHART.z);
      },
    };
  },
};
