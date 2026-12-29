/**
 * The picture for each instrument in the setup picker, by its catalogue id
 * (lib/onboarding/catalog.ts): Femata's blue, with the same dark edge and
 * light rim, and gold and white details.
 *
 * Each is drawn from pieces on a 100x100 square, painted in order:
 * `b` is a shaded piece, `f` a flat detail. Both take a filled path, or a
 * stroked one when given a width. FIT then evens out their sizes.
 */
type Shade = 'blue' | 'deep' | 'gold' | 'white' | 'ice' | 'record'
type Flat = keyof typeof FLAT
interface Shaded { shade: true; col: Shade; d?: string; w?: number; set?: [string, number][]; rot?: number[]; s?: number }
interface Detail { shade?: false; col: Flat; d: string; w: number }
type Piece = Shaded | Detail
type Drawing = [turn: number, pieces: Piece[]]

const FLAT = {
  edge: '#1F7FCB', deep: '#2473B8', gold: '#FFC83D', goldink: '#B87412', goldedge: '#E09A1E',
  groove: '#5B769F', white: '#fff', ice: '#A9D8F5', ink: '#1C2333', sky: '#8FE0FF',
  pale: '#CDEFFF', string: '#8FD0F5', grid: '#6FA9D2',
}

const r1 = (v: number) => +v.toFixed(2)
const R = (x: number, y: number, w: number, h: number, r = 0) => `M${r1(x + r)} ${y}h${r1(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${r1(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${r1(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${r1(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}z`
const E = (x: number, y: number, a: number, c = a) => `M${r1(x - a)} ${y}a${a} ${c} 0 1 0 ${2 * a} 0a${a} ${c} 0 1 0 ${-2 * a} 0z`
const b = (d: string, col: Shade = 'blue', w = 0, o: Partial<Shaded> = {}): Piece => ({ d, col, w, shade: true, ...o })
const f = (d: string, col: Flat, w = 0): Piece => ({ d, col, w })
const seq = <T,>(n: number, fn: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => fn(i))
const dots = (pts: number[][], r: number) => pts.map(([x, y]) => E(x, y, r)).join('')

const VIOLIN = 'M50 35C39.5 35 33 40 33 47.5C33 53 35.5 55.5 32.5 59.5C40 59.5 40.5 66.5 31 68C28 71 27 75.5 27 80.5C27 91 37 97 50 97S73 91 73 80.5C73 75.5 72 71 69 68C59.5 66.5 60 59.5 67.5 59.5C64.5 55.5 67 53 67 47.5C67 40 60.5 35 50 35z'
const VIOLA = 'M50 33C37 33 29.5 38.5 29.5 47C29.5 53 32.5 56 29 60.5C38 60.5 38.5 67 27.5 69C24 72 23 76.5 23 81.5C23 92 34 98 50 98S77 92 77 81.5C77 76.5 76 72 72.5 69C61.5 67 62 60.5 71 60.5C67.5 56 70.5 53 70.5 47C70.5 38.5 63 33 50 33z'

const DRAWINGS = {
  piano: [0, [
    b('M12 86V31C12 15 24 7 38 7C54 7 60 18 62 32C64 45 74 47 82 53C87 57 88 62 88 68V86a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z'),
    f('M24 56V33C24 24 30 19 38 19C46 19 49 25 50 33C52 46 60 53 70 57', 'edge', 3),
    f(R(18, 66, 64, 18, 2.5), 'white'), f('M28.7 77V84M39.3 77V84M50 77V84M60.7 77V84M71.3 77V84', 'ink', 1.8),
    f(R(25.4, 66, 6.6, 11, 1) + R(36, 66, 6.6, 11, 1) + R(57.4, 66, 6.6, 11, 1) + R(68, 66, 6.6, 11, 1), 'ink')]],
  organ: [0, [
    ...[[14, 27], [29, 15], [44, 4], [59, 15], [74, 27]].map(([x, y]) => b(R(x, y, 12, 62 - y, 3), 'gold')),
    f([[17, 46], [32, 42], [47, 38], [62, 42], [77, 46]].map(([x, y]) => R(x, y, 6, 5, 1.5)).join(''), 'goldink'),
    b(R(6, 56, 88, 40, 6)), f(R(16, 64, 68, 13, 2), 'white'),
    f(seq(6, (i) => `M${25.7 + i * 9.7} 71V77`).join(''), 'ink', 1.5), f([22.5, 32.2, 51.6, 61.3, 71].map((x) => R(x, 64, 6, 8, 1)).join(''), 'ink'),
    f(R(16, 83, 68, 6, 3), 'edge'), f(dots([[24, 86], [34, 86], [66, 86], [76, 86]], 2), 'gold')]],
  keyboard: [0, [
    b(R(1, 26, 98, 48, 7)), f(R(38, 32, 24, 11, 2.5), 'ink'), f('M42 39.5V37M46 39.5V35M50 39.5V36M54 39.5V34.5M58 39.5V37.5', 'sky', 2),
    f(dots([[12, 37.5], [23, 37.5]], 4), 'gold'), f(R(70, 34.5, 6, 6, 1.5) + R(79, 34.5, 6, 6, 1.5) + R(88, 34.5, 6, 6, 1.5), 'pale'),
    f(R(7, 49, 86, 19, 2), 'white'), f(seq(9, (i) => `M${15.6 + i * 8.6} 60V68`).join(''), 'ink', 1.5),
    f([0, 1, 3, 4, 5, 7, 8].map((i) => R(13 + i * 8.6, 49, 5.2, 11, 1)).join(''), 'ink')]],
  accordion: [-8, [
    ...seq(5, (i) => b(R(23 + i * 9.6, i % 2 ? 23 : 19, 11, i % 2 ? 54 : 62, 4), i % 2 ? 'blue' : 'deep')),
    b(R(3, 14, 23, 72, 7)), f(dots(seq(8, (i) => [10.5 + (i % 2) * 8, 28 + (i >> 1) * 14.5]), 2.7), 'gold'),
    b(R(71, 14, 27, 72, 7)), f(R(81, 21, 12, 58, 2), 'white'), f(seq(5, (i) => `M81 ${30.7 + i * 9.7}H93`).join(''), 'ink', 1.4),
    f([28.2, 37.9, 57.3, 67].map((y) => R(81, y, 7, 5, 1)).join(''), 'ink'), f('M76 25V75', 'gold', 2.4)]],
  violin: [40, [
    f('M42 11.5H58M42 18.5H58', 'gold', 3.6), b(VIOLIN), f('M39.5 68c-2 2.5 1 6 -1.2 9.5M60.5 68c2 2.5 -1 6 1.2 9.5', 'edge', 2.6),
    b('M45.8 62L46.6 8C46.6 3.5 48 1.5 50 1.5S53.4 3.5 53.4 8L54.2 62z', 'deep'), f('M43.5 73.5H56.5', 'white', 3), f('M45.8 80H54.2L52.6 92.5H47.4z', 'deep')]],
  viola: [-40, [
    f('M3 56L97 33', 'ice', 2.4), f('M2 51C30 42 66 33 95 28', 'gold', 3.6),
    f('M41.5 9.5H58.5M41.5 16.5H58.5', 'gold', 3.6), b(VIOLA), f('M37.5 69c-2.3 3 1.3 7 -1.3 11M62.5 69c2.3 3 -1.3 7 1.3 11', 'edge', 2.8),
    b('M45.3 62L46.2 6C46.2 1.5 48 -.5 50 -.5S53.8 1.5 53.8 6L54.7 62z', 'deep'), f('M42.5 75H57.5', 'white', 3.2), f('M45.5 82H54.5L52.8 93.5H47.2z', 'deep')]],
  cello: [0, [
    f('M50 86V98', 'gold', 3.4), f('M42.5 9H57.5M42.5 15H57.5', 'gold', 3.4),
    b('M50 29C36.5 29 28.5 34 28.5 42.5C28.5 48.5 31 51.5 27.5 56C37 56 37.5 64 26 66C23 69 22 73 22 77C22 87 34 91.5 50 91.5S78 87 78 77C78 73 77 69 74 66C62.5 64 63 56 72.5 56C69 51.5 71.5 48.5 71.5 42.5C71.5 34 63.5 29 50 29z'),
    f('M37.5 62c-2.5 3 1.5 7 -1.3 11.5M62.5 62c2.5 3 -1.5 7 1.3 11.5', 'edge', 2.8),
    b('M45.4 56L46.4 6C46.4 3 48 1.5 50 1.5S53.6 3 53.6 6L54.6 56z', 'deep'), f('M45.4 75H54.6L52.8 87H47.2z', 'deep'),
    f('M11 77L91 55', 'ice', 2.6), f('M10 72C34 63 64 53 90 50', 'gold', 3.6)]],
  'double-bass': [14, [
    f('M50 90V101', 'gold', 3.6), f('M39 3.5H61M39 11H61', 'gold', 4),
    b('M45 25C44 33 36 34 30.5 40C26 45 27 51 28.5 55C30 59 29 62 26 65C20 70 17.5 75 17.5 80.5C17.5 91 31 96 50 96S82.5 91 82.5 80.5C82.5 75 80 70 74 65C71 62 70 59 71.5 55C73 51 74 45 69.5 40C64 34 56 33 55 25z'),
    f('M34 60c-2.5 4 2 9 -1 14.5M66 60c2.5 4 -2 9 1 14.5', 'edge', 3),
    b('M43.5 58L45.2 0C45.2 -4 47.5 -6 50 -6S54.8 -4 54.8 0L56.5 58z', 'deep'), f('M47.7 4L46.8 72M52.3 4L53.2 72', 'pale', 1.1),
    f('M40.5 73H59.5', 'white', 3.6), f('M44.5 78H55.5L53.3 92H46.7z', 'deep')]],
  harp: [0, [
    f('M35 18V80M43.5 24V74M52 28V62M60.5 29V50M69 27V38', 'string', 2.2),
    { shade: true, col: 'blue', set: [['M84 21C88 24 88 29 85 33L52 86C49 90 45 91 40 91H22L74 24C77 20 81 19 84 21z', 0], ['M22 13C36 7 42 25 57 25C67 25 71 17 81 24', 9], ['M22 14V86', 9]] },
    b(R(12, 84, 42, 10, 4.5), 'deep'), b(E(22, 11, 7), 'gold')]],
  guitar: [40, [
    f(dots([[42.5, 3], [42.5, 9], [57.5, 3], [57.5, 9]], 2.5), 'gold'),
    b('M50 38C39 38 32 43.5 32 51.5C32 58 36 60.5 36 65C36 69.5 26 72 26 82C26 92 36.5 98 50 98S74 92 74 82C74 72 64 69.5 64 65C64 60.5 68 58 68 51.5C68 43.5 61 38 50 38z'),
    f(E(50, 64, 8.8), 'white'), f(E(50, 64, 6.6), 'ink'), b('M46.3 58V15L44 -1C44 -3 56 -3 56 -1L53.7 15V58z', 'deep'),
    b(R(40.5, 81, 19, 5.5, 2.5), 'deep'), f('M48.2 58V83M51.8 58V83', 'pale', 1.1)]],
  'electric-guitar': [40, [
    f('M41 5.5H47M41 11H47M41 16.5H47', 'gold', 3.2),
    b('M33 42C28 42 27.5 48 30 54C32 59 31 62.5 27.5 67C22.5 74 23 83 29 89.5C35 96 43 97 50 95.5C59 98 69.5 95 74 87C78 79 75.5 71.5 70.5 66C67 62 68 57.5 70.5 52.5C72.5 48 69 45 65 47.5C60.5 50.5 58.5 55 56 57H45C43 51 39 42 33 42z'),
    f('M42 63C49 60 58 61 63 66C67 70.5 68 78 64 84C61 88 56 85 55 80C52 77 42 78 40 72C39 68 39.5 64.5 42 63z', 'white'),
    b('M46 62L46.5 16L45 4.5C47 1 55 .5 58.5 4.5L54 15L54.5 62z', 'deep'),
    f('M43.5 68.5H57M44 75.5H57.5', 'deep', 3.6), f('M43 85.5H56', 'gold', 4), f(E(66.5, 79, 2.6) + E(65, 87, 2.6), 'gold')]],
  'bass-guitar': [-40, [
    f('M39 -4H46M54 1H61M39 6H46M54 11H61', 'gold', 4.2),
    b('M30 50C25 49 24 54 27 59C31 65 32 68 29 73C25 80 27 88 33 93C39 98 46 98 52 96.5C61 98 70 94 73 86.5C76 79 71 74 67 71C64 68 65 66 67.5 63C70 59.5 67 57 63.5 58.5C60 60 58 63.5 55 64.5H45C42 62 38 51 30 50z'),
    f('M58 68C64 71 69 77 66 84C64 88.5 59 87 57 82z', 'gold'),
    b('M46 68L46.5 14L45 -5C47 -8 54 -8 55.5 -5L53.5 14L54 68z', 'deep'),
    f(R(41, 72, 9, 5, 1.5) + R(50, 77, 9, 5, 1.5), 'ink'), f('M43 89H57', 'white', 4.4), f('M48.3 -2V88M51.7 -2V88', 'pale', 1.2)]],
  ukulele: [16, [
    f(dots([[37, 13], [37, 21], [63, 13], [63, 21]], 3.2), 'gold'),
    b('M50 43C36 43 28 48 28 56C28 62 32 63.5 32 67.5C32 71.5 22 74 22 83C22 93 34 98.5 50 98.5S78 93 78 83C78 74 68 71.5 68 67.5C68 63.5 72 62 72 56C72 48 64 43 50 43z'),
    f(E(50, 65, 11), 'gold'), f(E(50, 65, 7.6), 'ink'), b('M44.5 58V28L40.5 8C44 5 47 9 50 6.5C53 9 56 5 59.5 8L55.5 28V58z', 'deep'),
    f('M44.8 35H55.2M44.8 43H55.2M44.8 51H55.2', 'pale', 1.5), b(R(39, 83, 22, 6, 3), 'white')]],
  banjo: [40, [
    f(dots([[42, 1], [42, 8], [58, 1], [58, 8], [42, 28]], 2.7), 'gold'), f(dots(seq(12, (i) => [50 + 29.5 * Math.sin(i * Math.PI / 6), r1(70 - 29.5 * Math.cos(i * Math.PI / 6))].map(r1)), 2.8), 'gold'),
    b(E(50, 70, 28)), b(E(50, 70, 20.5), 'white'), b('M46 56V13L44.5 -3C46 -5.5 54 -5.5 55.5 -3L54 13V56z', 'deep'),
    f('M47.5 56V88M50 56V88M52.5 56V88', 'edge', 1), f('M43 80H57', 'deep', 3.6), f(R(45, 88, 10, 7, 2), 'gold')]],
  mandolin: [-40, [
    f(dots([[42, -1], [42, 4.5], [42, 10], [58, -1], [58, 4.5], [58, 10]], 2.4), 'gold'),
    b('M50 33C47 45 24 52 24 74C24 89 36 98 50 98S76 89 76 74C76 52 53 45 50 33z'), f(E(50, 66, 9, 6.2), 'white'), f(E(50, 66, 7, 4.3), 'ink'),
    b('M46 58V17L43.5 -4C45 -7 55 -7 56.5 -4L54 17V58z', 'deep'), f('M42 81H58', 'white', 3.6), f('M47.5 60V94M52.5 60V94', 'pale', 1.3), f(R(45, 90, 10, 6, 2), 'gold')]],
  flute: [-35, [
    b(R(-9, 44, 118, 11, 5.5)), b(E(9, 45.5, 9, 5.5), 'gold'), f(E(9, 45, 3.6, 2.2), 'ink'), f('M28 44V55M84 44V55', 'edge', 4), f('M37 42H80', 'gold', 2.2),
    ...[41, 52, 63, 74].map((x) => b(E(x, 49.5, 4.5), 'white')), f(E(94, 49.5, 3.2), 'gold')]],
  piccolo: [-35, [
    b(R(12, 42, 32, 15, 7), 'white'), b(R(38, 42, 50, 15, 7)), f('M42 42V57', 'gold', 4.4), f(E(26, 47.5, 5.5, 3.4), 'ink'),
    ...[53, 65, 77].map((x) => b(E(x, 49.5, 5), 'gold'))]],
  recorder: [35, [
    b('M43 26V9C43 3 45 -1 50 -3C55 -3 57 2 57 9V26z', 'deep'), f(R(46, 13, 8, 7, 1.5), 'ink'),
    b(R(42.5, 24, 15, 56, 3)), b('M42.5 80H57.5L55.5 99C55 102 45 102 44.5 99z'), b(R(39.5, 22, 21, 8, 4), 'white'), b(R(39.5, 75, 21, 8, 4), 'white'),
    f(dots([[50, 36], [50, 44], [50, 52], [50, 60], [50, 68], [51, 90]], 2.7), 'ink')]],
  clarinet: [35, [
    b('M47.5 -4H52.5L56.5 15H43.5z', 'deep'), b('M43 14H57V74C57 84 62 92 66 98C67.5 101 65 102 62 102H38C35 102 32.5 101 34 98C38 92 43 84 43 74z'),
    f('M42 16H58M42 30H58M42 78H58', 'gold', 3.6), f('M61 40V60', 'gold', 3), f('M58 45H61M58 55H61', 'gold', 2.4), f(dots([[50, 38], [50, 47], [50, 56], [50, 65]], 3.2), 'white')]],
  oboe: [-35, [
    f('M50 16V6', 'gold', 3.2), f('M47 -5H53L51.6 8H48.4z', 'gold'), b('M45 15H55L56.5 78H43.5z', 'deep'),
    b('M43.5 77H56.5C64 83 64 92 58.5 101H41.5C36 92 36 83 43.5 77z'), f('M44 34H56M43.5 77H56.5', 'pale', 3),
    f(dots([[50, 24], [50, 42], [50, 50], [50, 58], [50, 68]], 2.8), 'white'), f('M60.5 42V64', 'gold', 2.8), f('M57 47H60M57 59H60', 'gold', 2.2), f(dots([[40, 55], [39.5, 63]], 3), 'gold')]],
  bassoon: [16, [
    f('M39 33C39 12 24 8 14 20', 'gold', 3.2), f('M15.5 18L10 26', 'ice', 4), b(R(33, 31, 12, 44, 3)),
    b(R(49, 0, 13, 78, 3)), b(R(46.5, -5, 18, 9, 4), 'white'), b(R(29.5, 68, 36, 32, 9), 'deep'), f('M30 74H65', 'gold', 3.2), f('M33 42H45M49 26H62M49 50H62', 'edge', 3),
    f(dots([[39, 50], [39, 59], [55.5, 14], [55.5, 36], [55.5, 60]], 3), 'gold'), f(dots([[41, 86], [54, 86]], 3.6), 'white')]],
  saxophone: [0, [
    b('M19 17L28 8', 'deep', 8), b('M27 8.5C36 2 46 5 46 17', 'gold', 6),
    b('M40 17H52L55 62C56 71 65 71 68 63C71 55 68 46 61 39C59 36 60 33 64 33H95C99 33 99 37 97 40C88 50 88 60 84 74C80 90 68 98 54 97C38 96 29 85 31 68z'),
    b(E(80, 35, 18, 5), 'deep'), f('M39 20H53', 'gold', 4), ...[[46, 32], [45, 44], [44, 56], [43, 68]].map(([x, y]) => b(E(x, y, 4.5), 'white')),
    f('M59 34V54', 'gold', 2.6), b(E(74, 67, 6), 'gold'), f(E(56, 86, 4.5), 'gold')]],
  trumpet: [-18, [
    { shade: true, col: 'blue', set: [['M30 45a13 13 0 0 0 0 26H61a13 13 0 0 0 0-26', 6.5], ['M8 41.5H60C74 41.5 84 34 90 19C91 16 96 16.5 96 20V70C96 73.5 91 74 90 71C84 56 74 48.5 60 48.5H8z', 0]] },
    b(R(1, 38, 8, 14, 3), 'gold'), f('M35.7 34V26M47.7 34V26M59.7 34V26', 'edge', 2.6), f('M32.7 25H38.7M44.7 25H50.7M56.7 25H62.7', 'gold', 4.6),
    ...[31.5, 43.5, 55.5].map((x) => b(R(x, 35, 8.5, 41, 3.5), 'white'))]],
  'french-horn': [24, [
    f('M30 19C22 14 14 13 4 16', 'gold', 4), f('M2 10.5L5 21.5', 'gold', 5), { shade: true, col: 'blue', set: [['M43 11a31 31 0 1 0 .1 0z', 9], ['M40 68.5C62 69 80 62 92 42V104C80 86 62 78 40 77.5z', 0]] }, b('M43 26a16 16 0 1 0 .1 0z', 'deep', 6),
    f('M38 14L52 30', 'edge', 4), ...[[35, 44], [43, 38], [51, 32]].map(([x, y]) => b(E(x, y, 5), 'gold')),
    b(E(93, 73, 8.5, 32), 'deep')]],
  trombone: [-22, [
    b('M10 24a16 16 0 0 0 0 32H40', 'blue', 7), b('M10 20.5H42C56 20.5 66 14 72 0C73 -3 78 -3 78 1V46C78 50 73 50 72 47C66 34 56 27.5 42 27.5H10z'),
    b('M26 56H96a8 8 0 0 1 0 16H26', 'ice', 5.5), f('M42 56V72M58 56V72', 'gold', 4), b(R(16, 66, 11, 12, 3), 'gold'), f('M16 24V56', 'gold', 3.6)]],
  euphonium: [10, [
    f('M68 40C80 40 84 32 92 32', 'gold', 4), f('M93 27V37', 'gold', 5),
    { shade: true, col: 'blue', set: [['M38 30V70a19 19 0 0 0 38 0V52a10 10 0 0 0 -20 0V70', 14], ['M11 0H63C67 0 67 4 64 6C49 14 45 22 45 42H31C31 22 27 14 12 6C8 4 8 0 11 0z', 0]] },
    b(R(10, -3, 55, 8, 4), 'gold'), f('M52 36V28M62 36V28M72 36V28', 'edge', 2.8), f('M49 27H55M59 27H65M69 27H75', 'gold', 5), ...[48, 58, 68].map((x) => b(R(x, 36, 8.5, 33, 3.5), 'white'))]],
  tuba: [0, [
    f('M22 46C14 44 10 40 5 40', 'gold', 4), f('M4 34.5V45.5', 'gold', 5),
    { shade: true, col: 'blue', set: [['M46 38a28 28 0 1 0 28 28V30', 16], ['M36 -2H98C102 -2 102 3 99 5C86 12 82 22 82 44H66C66 22 58 12 35 5C32 3 32 -2 36 -2z', 0]] },
    b('M46 54a12 12 0 1 0 .1 0z', 'deep', 6), b(E(67, 1, 41, 13), 'deep'), f(E(67, 0, 30, 7.5), 'ink'),
    f('M31 42V34M42 42V34M53 42V34', 'edge', 2.8), f('M28 33H34M39 33H45M50 33H56', 'gold', 5), ...[26.7, 37.7, 48.7].map((x) => b(R(x, 42, 8.6, 28, 3.5), 'white'))]],
  'drum-kit': [0, [
    f('M12 24L8 96M88 24L92 96', 'string', 2.6), b(E(13, 21, 17, 4.5), 'gold', 0, { rot: [-12, 13, 21] }), b(E(87, 21, 17, 4.5), 'gold', 0, { rot: [12, 87, 21] }),
    b(R(24, 24, 24, 21, 4), 'deep'), b(E(36, 25, 12, 4.5), 'white'), b(R(52, 24, 24, 21, 4), 'deep'), b(E(64, 25, 12, 4.5), 'white'),
    b(R(1, 55, 23, 32, 4), 'deep'), b(E(12.5, 56, 11.5, 4), 'white'), b(R(76, 55, 23, 32, 4), 'deep'), b(E(87.5, 56, 11.5, 4), 'white'),
    f('M30 90L24 98M70 90L76 98', 'gold', 4), b(E(50, 69, 28)), b(E(50, 69, 20), 'white'), f(E(50, 69, 6), 'gold')]],
  percussion: [0, [
    b('M8 4L56 45', 'gold', 5), b('M92 4L44 45', 'gold', 5), b(E(9, 5, 5), 'white'), b(E(91, 5, 5), 'white'),
    b('M10 50V80C10 90 28 97 50 97S90 90 90 80V50z'), f('M22 62V84M36 66V89M50 67V90M64 66V89M78 62V84', 'gold', 3), f('M10 81C14 90 30 94 50 94S86 90 90 81', 'edge', 4),
    b(E(50, 49, 41, 14), 'deep'), b(E(50, 47, 35, 10.5), 'white')]],
  marimba: [0, [
    f('M6 44V98M94 34V98M0 98H12M88 98H100', 'string', 3.6), ...seq(7, (i) => b(R(9 + i * 12, 44, 9, 48 - i * 5.5, 4.5), 'gold')),
    f('M2 22L98 16M2 47L98 36', 'edge', 4), ...seq(7, (i) => b(R(8 + i * 12, 6 + i * 1.7, 11, 50 - i * 4.6, 3), 'blue')),
    f(seq(7, (i) => E(13.5 + i * 12, r1(12.5 + i * 1.4), 1.8) + E(13.5 + i * 12, r1(49.5 - i * 2.6), 1.8)).join(''), 'white')]],
  xylophone: [0, [
    b('M26 4L16 96', 'deep', 7), b('M74 4L84 96', 'deep', 7), ...seq(6, (i) => b(R(r1(22 - i * 4), 4 + i * 15.7, 56 + i * 8, 12, 4), i % 2 ? 'ice' : 'blue')),
    f(seq(6, (i) => E(r1(28 - i * 1.9), r1(10 + i * 15.7), 2) + E(r1(72 + i * 1.9), r1(10 + i * 15.7), 2)).join(''), 'edge'),
    f('M96 96L52 46', 'gold', 4.4), b(E(50, 44, 8), 'gold')]],
  voice: [38, [
    b('M37 44H63L57.5 94C57 100 43 100 42.5 94z'), f('M50 60V72', 'white', 5), b(E(50, 19, 22), 'ice'), f('M34 9C44 15 56 15 66 9M29 20C42 27 58 27 71 20M33 31C44 37 56 37 67 31M42 -1C36 12 36 27 42 39M58 -1C64 12 64 27 58 39', 'grid', 2.2),
    b(R(31, 37, 38, 10, 4.5), 'gold'), f('M20 -2C13 10 13 26 20 38M9 -7C-1 10 -1 27 9 44', 'gold', 4)]],
  // ── the second batch ──
  synthesizer: [0, [
    b(R(9, 12, 82, 42, 6), 'deep'), ...seq(10, (i) => b(E(20 + (i % 5) * 11, 22 + (i >= 5 ? 13 : 0), 3.8), 'gold')), f('M74 19V39M83 19V39', 'pale', 2), f(R(71, 24, 6, 5, 1.5) + R(80, 32, 6, 5, 1.5), 'white'),
    b(R(6, 44, 88, 42, 5)), f(R(13, 53, 74, 26, 2), 'white'), f(seq(7, (i) => `M${r1(22.25 + i * 9.25)} 70V79`).join(''), 'ink', 1.5),
    f([0, 1, 3, 4, 5].map((i) => R(r1(19.25 + i * 9.25), 53, 6, 15, 1)).join(''), 'ink'), b(R(2, 43, 6.5, 44, 3), 'deep'), b(R(91.5, 43, 6.5, 44, 3), 'deep')]],
  melodica: [-10, [
    f('M22 62C4 64 0 44 8 32C14 22 26 24 27 13', 'pale', 4.5), b(R(22, 0, 10, 15, 4), 'gold'),
    b(R(18, 40, 82, 42, 9)), f(R(27, 51, 66, 25, 2), 'white'), f(seq(6, (i) => `M${r1(36.4 + i * 9.43)} 66V76`).join(''), 'ink', 1.5),
    f([0, 1, 3, 4, 5].map((i) => R(r1(33.4 + i * 9.43), 51, 6, 14, 1)).join(''), 'ink'), f('M30 45.5H62', 'edge', 3), f(E(88, 45.5, 2.5), 'gold')]],
  erhu: [10, [
    f('M44 8H76M44 21H76', 'gold', 5), b(R(42, -8, 9, 86, 4), 'deep'), b('M36 70H68L74 78V88L68 96H36L30 88V78z'), b(E(52, 83, 12, 9), 'white'), f('M52 26V82M56 26V82', 'pale', 1.4), f(R(48, 78, 12, 3.5, 1), 'gold'),
    b(R(27, 95, 50, 7, 3), 'deep'), f('M6 63L98 52', 'ice', 2.6), f('M5 58C34 46 68 40 98 47', 'gold', 3.6)]],
  pipa: [0, [
    f('M32 -2H45M55 -2H68M32 8H45M55 8H68', 'gold', 4.2), b('M43 14L42 -4C42 -13 54 -16 60 -8C56 -8 57 0 57 14z', 'deep'),
    b('M43 13H57C58 38 80 48 80 72C80 90 66 99 50 99S20 90 20 72C20 48 42 38 43 13z'),
    f('M43 20H57M42.5 27H57.5M40 35H60M36.5 43H63.5M38 51H62M39.5 59H60.5', 'gold', 2.8), f('M46 14V86M50 14V86M54 14V86', 'pale', 1.2),
    f('M31 62c-4 5 -4 9 0 14M69 62c4 5 4 9 0 14', 'edge', 3.6), f(R(35, 83, 30, 6, 3), 'deep')]],
  guzheng: [-16, [
    f('M20 60L14 84M82 60L88 84', 'gold', 5), b(R(-6, 32, 112, 32, 9)), b(R(-6, 32, 15, 32, 7), 'deep'), b(R(91, 32, 15, 32, 7), 'deep'),
    f(seq(5, (i) => `M9 ${r1(37.5 + i * 5.25)}H91`).join(''), 'pale', 1.5), ...seq(5, (i) => b(`M${24 + i * 11} ${r1(31 + i * 5.25)}L${18.5 + i * 11} ${r1(43.5 + i * 5.25)}H${29.5 + i * 11}z`, 'gold', 0, { s: 12 })), f('M80 34.5V61.5', 'white', 3)]],
  sitar: [40, [
    b(E(64, 2, 11), 'gold'), f(dots([[40, -5], [40, 5], [40, 15], [40, 25]], 3), 'gold'), b('M43 60C41 66 26 66 26 81C26 94 37 101 50 101S74 94 74 81C74 66 59 66 57 60z'),
    f('M33 82C35 92 42 95 50 95S65 92 67 82', 'pale', 2.4), b('M43 66V-9C43 -14 57 -14 57 -9V66z', 'deep'), f(seq(8, (i) => `M43.5 ${-2 + i * 8.5}H56.5`).join(''), 'gold', 2.4),
    f('M48 -8V84M52 -8V84', 'pale', 1.2), f('M41 84H59', 'white', 4)]],
  shamisen: [40, [
    f('M34 -6H48M52 3H66M34 12H48', 'gold', 5), b(R(26, 60, 48, 40, 13)), b(R(33, 66.5, 34, 27, 8), 'white'), b(R(46, -13, 8, 76, 3.5), 'deep'),
    f('M48 62V94M50 62V94M52 62V94', 'edge', 1), f('M42 83H58', 'gold', 4), f(R(44, 93, 12, 6, 2), 'gold')]],
  oud: [-34, [
    f(dots([[60, -2], [67, -7], [74, -11], [63, 10], [71, 6], [79, 1]], 2.6), 'gold'), b('M50 14L78 -6', 'deep', 8),
    b('M44 28C42 46 18 52 18 75C18 91 33 100 50 100S82 91 82 75C82 52 58 46 56 28z'), b('M44.5 42V14C44.5 9 55.5 9 55.5 14V42z', 'deep'),
    b(E(50, 63, 11), 'gold'), f(E(50, 63, 7), 'ink'), f(E(34, 77, 4.6) + E(66, 77, 4.6), 'gold'), f(E(34, 77, 2.6) + E(66, 77, 2.6), 'ink'), f('M47.5 14V89M52.5 14V89', 'pale', 1.3), f('M39 90H61', 'white', 4)]],
  balalaika: [28, [
    f(dots([[42, 0], [42, 8], [58, 4]], 3), 'gold'), b('M44 47C46 41 54 41 56 47L83 90C86 95 84 100 78 100H22C16 100 14 95 17 90z'),
    b('M46 54V16L43.5 -4C45 -8 55 -8 56.5 -4L54 16V54z', 'deep'), f('M46.5 22H53.5M46.5 30H53.5M46.5 38H53.5', 'pale', 1.6),
    f(E(50, 66, 6.5), 'gold'), f(E(50, 66, 4), 'ink'), f('M48 48V95M52 48V95', 'pale', 1.2), f('M41 85H59', 'white', 4), f('M27 93L45 60M73 93L55 60', 'edge', 2)]],
  'pan-flute': [0, [
    ...seq(8, (i) => b(R(4 + i * 11.6, 6, 11, 88 - i * 8.2, 5), i % 2 ? 'deep' : 'blue')), f(seq(8, (i) => E(r1(9.5 + i * 11.6), 10.5, 3.6, 2.2)).join(''), 'ink'),
    b(R(0, 21, 100, 9, 3.5), 'gold'), f('M12 25.5L18 25.5M41 25.5H47M70 25.5H76', 'goldink', 2)]],
  ocarina: [-12, [
    b('M29 36L22 13C21 9 24 7 28 6L38 4C42 3 44 5 45 9L50 32z', 'deep'), f('M27 13L38 10.5', 'pale', 3), b('M5 57C5 38 24 27 48 28C76 29 98 40 98 56C98 60 94 62 88 64C80 80 66 87 47 87C22 87 5 77 5 57z'),
    f(E(28, 52, 6.5) + E(47, 48, 5.5) + E(65, 50, 5) + E(34, 71, 5) + E(53, 68, 6), 'ink'), f(E(80, 53, 3.2), 'gold'), f('M70 74C74 71 77 68 79 65', 'pale', 3)]],
  bagpipes: [0, [
    b('M44 48L30 0', 'deep', 7), b('M57 46L56 -8', 'deep', 7), b('M68 52L84 4', 'deep', 7), f('M35.5 19L42 17M51.5 12H60.5M74 16.5L82.5 19.5M38 32L46 30M52 28H61', 'gold', 4),
    b(E(29.5, 0, 6), 'white'), b(E(56, -8, 6), 'white'), b(E(85, 3, 6), 'white'), f('M20 58C12 52 8 44 7 34', 'gold', 5), f('M7 34L6 27', 'white', 5),
    b('M24 80L10 103', 'deep', 8), f(dots([[21, 85], [17.5, 91], [14, 97]], 1.9), 'white'),
    b('M12 62C12 45 36 39 58 43C82 47 97 56 95 71C92 89 62 94 40 90C22 86 12 78 12 62z'), f('M34 46L38 88M54 45L60 89M74 50L78 84M18 60C40 56 68 58 90 63M18 73C42 70 66 72 90 77', 'pale', 2)]],
  harmonica: [-12, [
    b(R(0, 24, 100, 50, 12)), b(R(-3, 41, 106, 17, 4), 'gold'), f(seq(8, (i) => R(8 + i * 10.9, 44.5, 7.6, 10, 1.5)).join(''), 'ink'), f('M22 32.5H78M22 66.5H78', 'edge', 3), f(E(9, 33, 2.6) + E(91, 33, 2.6) + E(9, 66, 2.6) + E(91, 66, 2.6), 'white')]],
  kalimba: [0, [
    b(R(12, 4, 76, 94, 18)), b(E(50, 77, 12), 'gold'), f(E(50, 77, 8), 'ink'), ...[42, 48, 54, 60, 54, 48, 42].map((y, i) => b(R(19 + i * 9.2, 11, 6.8, y - 11, 3), 'white')), b(R(15, 20, 70, 7, 3), 'gold')]],
  'bass-clarinet': [0, [
    b('M23 18C28 -3 50 -4 50 16', 'gold', 6), b('M22.5 20L18 34', 'deep', 8.5), b('M43 76H57C57 86 65 85 68 77L74 60H97L87 85C80 103 45 104 43 82z', 'gold'), b(E(85.5, 60, 13, 4.5), 'deep'),
    b(R(43, 12, 14, 68, 3)), f('M42 16H58M42 46H58M42 76H58', 'gold', 3.6), f(dots([[50, 25], [50, 35], [50, 57], [50, 67]], 3.6), 'white'), f('M62 28V62M57 34H62M57 55H62', 'gold', 2.8)]],
  sousaphone: [0, [
    f('M20 66C12 62 9 56 4 54', 'gold', 4), f('M5 48L2 60', 'gold', 5), b('M50 33a33 33 0 1 0 .1 0z', 'blue', 14), b('M50 48a18 18 0 1 0 .1 0z', 'deep', 5),
    ...[38, 47, 56].map((x) => b(R(x, 56, 7.5, 25, 3), 'white')), f('M38.5 53H45M47.5 53H54M56.5 53H63', 'gold', 4), b(E(62, 20, 35, 30)), b(E(62, 20, 25, 21), 'deep'), f(E(62, 20, 11, 9), 'ink')]],
  timpani: [0, [
    f('M30 78L18 102M70 78L82 102M50 84V102', 'string', 4), f('M10 102H28M72 102H90M42 102H58', 'gold', 4.5), b('M6 38H94C94 68 74 88 50 88S6 68 6 38z'),
    f('M20 42V58M35 44V64M50 45V66M65 44V64M80 42V58', 'gold', 3), b(E(50, 38, 48, 11), 'deep'), b(E(50, 36, 41, 7.5), 'white'), b('M10 -4L42 30', 'gold', 4), b(E(43, 31, 7), 'ice'), b('M94 -4L64 24', 'gold', 4), b(E(62, 26, 7), 'ice')]],
  triangle: [0, [
    f('M50 14C42 4 46 -4 51 -4S60 4 50 14', 'gold', 3.2), b('M60 86H18C13 86 11 82 13 78L46 20C48 16 52 16 54 20L82 68', 'blue', 9), b('M94 98L62 50', 'gold', 5.5), b(E(95, 99, 5), 'deep')]],
  cymbals: [0, [
    f('M10 12L16 18M90 12L84 18M50 -2V8', 'pale', 4), b(E(31, 54, 19, 43), 'gold', 0, { rot: [16, 31, 54] }), b(E(27, 53, 8, 17), 'deep', 0, { rot: [16, 27, 53] }), f('M26 53C10 40 -2 52 4 66C8 74 18 70 26 55', 'deep', 5),
    b(E(69, 54, 19, 43), 'gold', 0, { rot: [-16, 69, 54] }), b(E(73, 53, 8, 17), 'deep', 0, { rot: [-16, 73, 53] }), f('M74 53C90 40 102 52 96 66C92 74 82 70 74 55', 'deep', 5)]],
  tambourine: [0, [
    b(E(50, 50, 48)), b(E(50, 50, 34), 'white'), f(E(50, 50, 26), 'pale'),
    ...seq(8, (i) => { const a = (i + .5) * 45; return b(R(39.5, 1.5, 21, 10, 5), 'gold', 0, { rot: [a, 50, 50] }) }), f(seq(8, (i) => { const a = (i + .5) * Math.PI / 4; return E(r1(50 + 43.5 * Math.sin(a)), r1(50 - 43.5 * Math.cos(a)), 2) }).join(''), 'goldink')]],
  bongos: [0, [
    b(R(38, 44, 24, 18, 3), 'gold'), b('M2 30H46L40 82C39 87 9 87 8 82z'), b('M50 24H100L93 88C92 94 58 94 57 88z', 'deep'),
    f('M4 42C14 48 34 48 44.5 42M52 38C64 45 86 45 98.5 38', 'gold', 4), f('M13 48V60M24 50V62M35 48V60M64 45V59M75 46V60M86 45V59', 'pale', 2.6), b(E(24, 30, 23, 8), 'white'), b(E(75, 24, 26, 9), 'white')]],
  djembe: [0, [
    b('M12 18H88C88 46 64 50 64 64C64 78 72 86 74 98C74 102 26 102 26 98C28 86 36 78 36 64C36 50 12 46 12 18z'), f('M15 26L25 42L34 28L43 48L50 28L57 48L66 28L75 42L85 26', 'gold', 3), f('M37 62H63M36 69H64', 'gold', 3.4), f('M31 92H69', 'edge', 4),
    b(E(50, 18, 42, 12), 'deep'), b(E(50, 15.5, 35, 8), 'white')]],
  cajon: [0, [
    b('M74 4L92 14V84L74 98z', 'deep'), b(R(12, 2, 64, 97, 6)), f(R(19, 9, 50, 83, 3), 'pale'), f(E(44, 64, 13), 'ink'), f('M30 9V92M58 9V92', 'sky', 2.2), f(E(44, 64, 13), 'ink'),
    f(dots([[24, 15], [44, 15], [64, 15], [24, 86], [44, 86], [64, 86]], 2.4), 'gold')]],
  maracas: [0, [
    b('M36 44L68 98', 'gold', 7.5), b(E(28, 26, 21, 26), 'blue', 0, { rot: [-30, 28, 26] }), b('M64 44L32 98', 'gold', 7.5), b(E(72, 26, 21, 26), 'deep', 0, { rot: [30, 72, 26] }),
    f('M11 35C21 38 36 32 44 20', 'white', 5), f(dots([[23, 15], [33, 40]], 3), 'gold'), f('M56 20C64 32 79 38 89 35', 'gold', 5), f(dots([[77, 15], [67, 40]], 3), 'white')]],
  gong: [0, [
    f('M12 100H30M70 100H88', 'deep', 7), b('M20 98V8M80 98V8', 'deep', 7), b(R(4, 0, 92, 10, 5)), f('M36 10V28M64 10V28', 'pale', 2.4), b(E(50, 52, 29), 'gold'), f('M50 32a20 20 0 1 0 .1 0z', 'goldedge', 2.6), b(E(50, 52, 9), 'gold'),
    b('M98 94L72 66', 'deep', 4.5), b(E(69, 63, 8), 'white')]],
  handbell: [22, [
    f('M4 52C-2 62 -2 74 4 84M96 52C102 62 102 74 96 84', 'pale', 4), b('M43 30V8C43 -10 57 -10 57 8V30', 'gold', 6), f(E(50, 91, 7.5), 'gold'), b(R(40, 25, 20, 9, 4), 'deep'),
    b('M50 32C69 32 68 56 74 70C77 76 83 78 83 82H17C17 78 23 76 26 70C32 56 31 32 50 32z'), b(R(12, 78, 76, 9, 4.5), 'gold'), f('M36 48C34 56 33 62 30 68', 'pale', 4)]],
  turntable: [0, [
    b(R(0, 8, 100, 84, 11)), b(E(41, 50, 34), 'record'), f('M41 25a25 25 0 1 0 .1 0zM41 32a18 18 0 1 0 .1 0z', 'groove', 1.8), b(E(41, 50, 11), 'gold'), f(E(41, 50, 2.4), 'ink'),
    b(E(85, 24, 8.5), 'deep'), b('M85 24V56L64 68', 'white', 4.5), b(R(80, 68, 11, 16, 3), 'deep'), f('M82.5 74H88.5', 'white', 3), f(E(11, 81, 3.2), 'gold')]],
  'drum-machine': [0, [
    b(R(4, 2, 92, 96, 13)), ...seq(4, (i) => b(E(20 + i * 20, 17, 6.2), 'gold')), f([20, 40, 60, 80].map((x, i) => `M${x} 17l${[-3, 0, 3, 2][i]} -4`).join(''), 'goldink', 2),
    ...seq(12, (i) => b(R(11.5 + (i % 4) * 20, 30 + (i >> 2) * 21, 17, 17, 4), (['ice', 'deep', 'deep', 'ice', 'deep', 'gold', 'ice', 'deep', 'deep', 'ice', 'deep', 'deep'] as const)[i]))]],
} satisfies Record<string, Drawing>

export type InstrumentArtId = keyof typeof DRAWINGS

/** Base, dark edge, light rim. */
const PAL: Record<Shade, [string, string, string]> = {
  blue: ['#3DB5F5', '#1F7FCB', '#B4E8FF'], deep: ['#2473B8', '#175389', '#5FAEE6'], gold: ['#FFD04F', '#E09A1E', '#FFF0B5'],
  white: ['#F1F9FF', '#8FBCDF', '#FFFFFF'], ice: ['#C3E8FC', '#74B2DC', '#EFFAFF'], record: ['#2B3B5C', '#17223A', '#5B769F'],
}

/** Scale, then shift: measured from the drawings, so they all look the same size. */
const FIT: Record<InstrumentArtId, [number, number, number]> = {
  piano: [1.178, -8.89, -7.12],
  organ: [1.063, -3.13, -3.13],
  keyboard: [1.061, -3.06, -3.06],
  accordion: [1.016, -1.32, -0.64],
  violin: [1.11, -1.04, -8.43],
  viola: [1.04, -5.12, -1.31],
  cello: [1.058, -3.06, -3.41],
  'double-bass': [0.981, 8.14, 2.58],
  harp: [1.156, -7.39, -6.62],
  guitar: [1.111, -3.69, -6.29],
  'electric-guitar': [1.128, -3.2, -8.28],
  'bass-guitar': [1.078, -2.11, -2.47],
  ukulele: [1.122, -0.13, -9.11],
  banjo: [1.051, -0.28, -3.44],
  mandolin: [1.02, -0.82, 0.54],
  flute: [1.054, -2.35, -2.35],
  piccolo: [1.279, -13.75, -13.53],
  recorder: [1.182, -9.09, -9.09],
  clarinet: [1.076, 1.23, -6.66],
  oboe: [1.114, -7.01, -5.71],
  bassoon: [1.006, 2.53, 1.02],
  saxophone: [1.025, -8.11, -0.93],
  trumpet: [1.04, -2.35, 5.63],
  'french-horn': [0.823, 6.09, 4.86],
  trombone: [0.872, 7.3, 15.14],
  euphonium: [0.984, -7.41, 6.53],
  tuba: [0.858, 3.12, 11.41],
  'drum-kit': [0.969, 1.55, -5.88],
  percussion: [1.008, -0.39, 1.12],
  marimba: [0.94, 3, 0.18],
  xylophone: [0.984, 0.63, 0.79],
  voice: [0.92, 0.45, 18.55],
  synthesizer: [1.083, -4.17, -3.62],
  melodica: [0.98, -1.31, 5.88],
  erhu: [0.915, 3.34, 5.32],
  pipa: [0.931, 3.43, 9.8],
  guzheng: [0.918, 4.73, -2.31],
  sitar: [1.001, -4.89, 2.79],
  shamisen: [0.937, 3.31, 6.43],
  oud: [0.902, -3.8, 13.03],
  balalaika: [0.945, 12.34, -0.42],
  'pan-flute': [0.978, 1.12, 1.12],
  ocarina: [1.066, -5.99, -0.84],
  bagpipes: [0.86, 7.6, 10.03],
  harmonica: [0.981, 0.94, 1.92],
  kalimba: [1.106, -5.32, -6.43],
  'bass-clarinet': [1.037, -8.22, -0.27],
  sousaphone: [0.897, 6.82, 6.97],
  timpani: [0.886, 5.7, 6.44],
  triangle: [0.948, -1.05, 3.37],
  cymbals: [0.971, 1.44, 5.49],
  tambourine: [1.018, -0.92, -0.92],
  bongos: [1.04, -3.04, -5.99],
  djembe: [1.029, -1.45, -5.05],
  cajon: [1.072, -5.75, -4.14],
  maracas: [0.968, 1.6, 0.15],
  gong: [0.943, 0.81, 1.12],
  handbell: [0.922, 10.19, 5.73],
  turntable: [1.04, -2, -2],
  'drum-machine': [1.018, -0.92, -0.92],
}

/** Width and height of a piece, from its first ellipse or rounded rectangle: a small one gets a thinner edge. */
function size(d: string, w = 0): number {
  if (w) return w
  const e = d.match(/a([\d.]+) ([\d.]+) 0 1 0/)
  if (e) return 2 * Math.min(+e[1], +e[2])
  const r = d.match(/^M[-\d. ]+h([\d.]+)a([\d.]+).*?v([\d.]+)a/)
  return r ? Math.min(+r[1], +r[3]) + 2 * +r[2] : 40
}

const path = (d: string, w: number, c: string) => w
  ? `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
  : `<path d="${d}" fill="${c}"/>`

/**
 * A shaded piece, as three layers: the dark edge, the light rim shifted
 * towards the light over it, and the base colour inside both. Only clips and
 * plain shapes: WebKit draws masks at low resolution, which left jagged
 * edges on an iPhone.
 */
function shaded(p: Shaded, id: string, toLight: (v: number) => string): { defs: string; out: string } {
  const [base, edge, rim] = PAL[p.col]
  const set = p.set ?? [[p.d ?? '', p.w ?? 0] as [string, number]]
  const across = p.s ?? (p.set ? 40 : size(p.d ?? '', p.w))
  const e = across < 14 ? 1.5 : across < 30 ? 2.2 : 3.2
  let defs = ''
  const layers = ['', '', '']
  set.forEach(([d, w], k) => {
    layers[0] += path(d, w, edge)
    if (w) {
      // A line: thinner lines nested inside it, so nothing needs clipping.
      const dark = Math.min(e, w * 0.22)
      const light = dark * 0.55
      layers[1] += `<g transform="translate(${toLight(-dark / 2)})">${path(d, r1(w - dark * Math.SQRT2), rim)}</g>`
      layers[2] += `<g transform="translate(${toLight((light - dark) / 2)})">${path(d, r1(w - (dark + light) * Math.SQRT2), base)}</g>`
    } else {
      const a = `${id}a${k}`
      const b2 = `${id}b${k}`
      defs += `<clipPath id="${a}"><path d="${d}"/></clipPath><clipPath id="${b2}"><path d="${d}" transform="translate(${toLight(e * 0.55)})"/></clipPath>`
      const lit = (c: string) => `<g transform="translate(${toLight(-e)})">${path(d, 0, c)}</g>`
      layers[1] += `<g clip-path="url(#${a})">${lit(rim)}</g>`
      layers[2] += `<g clip-path="url(#${a})"><g clip-path="url(#${b2})">${lit(base)}</g></g>`
    }
  })
  const out = layers.join('')
  return { defs, out: p.rot ? `<g transform="rotate(${p.rot.join(' ')})">${out}</g>` : out }
}

function draw(id: InstrumentArtId): string {
  const [turn, pieces] = DRAWINGS[id] as Drawing
  // The light falls from the top left however the instrument is tilted.
  const a = -turn * Math.PI / 180
  const toLight = (v: number) => `${r1(v * Math.cos(a) - v * Math.sin(a))} ${r1(v * Math.sin(a) + v * Math.cos(a))}`
  let defs = ''
  let out = ''
  pieces.forEach((p, i) => {
    if (!p.shade) { out += path(p.d, p.w, FLAT[p.col]); return }
    const piece = shaded(p, `p${i}`, toLight)
    defs += piece.defs
    out += piece.out
  })
  const [scale, x, y] = FIT[id]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 112 112"><defs>${defs}</defs><g transform="translate(${x} ${y}) scale(${scale}) rotate(${turn} 50 50)">${out}</g></svg>`
}

const drawn = new Map<InstrumentArtId, string>()
/** An instrument's picture as an image address, drawn the first time it is asked for. */
export function instrumentArt(id: InstrumentArtId): string {
  let src = drawn.get(id)
  if (!src) drawn.set(id, src = `data:image/svg+xml,${encodeURIComponent(draw(id))}`)
  return src
}
