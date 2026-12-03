/**
 * Writes assets/skin-night-{1,2,3}.png: 64 x 64 RGBA Ghost_Skins, one per Night.
 * Run: pnpm --filter paper-ghost-shop exec tsx scripts/make-night-skins.ts
 *
 * Each skin is 64 rows of 64 palette characters. The body area is filled with
 * the Night's base color (so each ghost reads as a distinct color) and
 * decorations sit on top. Cells outside the ghost silhouette (alpha < 128 at
 * the cell center of ghost-silhouette.webp, 234 x 235) stay '.', transparent.
 * Decorations avoid the Face area (rows ~25-34, cols ~22-42).
 * The PNG is written with a tiny encoder on node:zlib, so no new dependency.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const SIZE = 64;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');

/** Palette character -> RRGGBB. '.' is transparent. */
const PALETTE: Record<string, string> = {
  W: 'F5ECD6', // cream (sugar skull base)
  K: '2B2233', // ink
  R: 'E0405A', // red
  B: '3A7BD5', // blue
  Y: 'F2C230', // marigold yellow
  G: '3FA34D', // green
  g: '2E7D32', // dark green
  P: 'E86BA8', // pink
  O: 'F28C28', // pumpkin orange
  D: 'C96A12', // dark orange (ribs)
  L: 'FFE9B0', // light highlight
  r: 'A62B25', // barn red
  d: '7A1D1A', // dark barn red (planks)
};

const SUGAR_SKULL: string[] = [
  '...........................WWWWWWWWWW...........................',
  '........................WWWWWWWWWWWWWWWW........................',
  '.....................WWWWWRWWRWWRWWRWWWWWWW.....................',
  '....................WWWWWWWWWWWWWWWWWWWWWWWW....................',
  '..................WWWWWWWWWWWWWWWWWWWWWWWWWWWW..................',
  '................WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW................',
  '................WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW................',
  '..............WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW..............',
  '..............WWWWWWWWWWWWWWWWWOOOWWWWWWWWWWWWWWWW..............',
  '.............WWWWWWWWWWWWWWYYYOOOOOYYYWWWWWWWWWWWWW.............',
  '............WWWWWWWWWWWWWWYYYYOOOOYYYYYWWWWWWWWWWWWW............',
  '...........WWWWWWWWWWWWWWWYYYYOOOOYYYYYWWWWWWWWWWWWWW...........',
  '...........WWWWWWWWWWWWWWWYYYYYOOOYYYYYWWWWWWWWWWWWWW...........',
  '...........WWWWWWWWWWWWWWWOYYYWRRRWYYYOWWWWWWWWWWWWWW...........',
  '..........WWWWWWWWWWWWWWWOOOOORRRRROOOOOWWWWWWWWWWWWWW..........',
  '..........WWWWWWWWWWWWWWWOOOOORRKRROOOOOWWWWWWWWWWWWWW..........',
  '.........WWWWWWWWWWWWWWWWOOOOORRRRROOOOOWWWWWWWWWWWWWWW.........',
  '.........WWWBWWWWWWWWWWWWWOOOYWRRRWYYYOWWWWWWWWWWWWWBWW.........',
  '.........WWBBBWWWWWWWWWWWWYYYYYOOOYYYYYWWWWWWWWWWWWBBBW.........',
  '........WWBWYWBWWWWWWWWWWWYYYYYOOOOYYYYWWWWWWWWWWWBWYWBW........',
  '........WBBYYYBBWWWWWWWWWWYYYYYOOOOYYYYWWWWWWWWWWBBYYYBB........',
  '........WWBWYWBWWWWWWWWWWWWYYYOOOOOYYYWWWWWWWWWWWWBWYWBW........',
  '........WWWBBBWWWWWWWWWWWWWWWWWOOOWWWWWWWWWWWWWWWWWBBBWW........',
  '..WWWWW.WWWWBWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWBWWW.WWWWW..',
  '..WWWWWWWWWWWWPWPWPWPWPWWWWWWWWWWWWWWWWWWWPWPWPWPWPWWWWWWWWWWW..',
  '.WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW.',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  '.WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW.',
  '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW..',
  '..WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW..',
  '...WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW...',
  '....WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW....',
  '.....WWWWWPWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWPWWWW.....',
  '.....WWWWPPPWWWWWWWWWWKWWKWWKWWKWWKWWKWWKWWKWWWWWWWWWPPPWWW.....',
  '.....WWWPWYWPWWWWWWWWWKWWKWWKWWKWWKWWKWWKWWKWWWWWWWWPWYWPWW.....',
  '.....WWPPYYYPPWWWWWWKKKKKKKKKKKKKKKKKKKKKKKKKWWWWWWPPYYYPPW.....',
  '.....WWWPWYWPWWWWWWWWWKWWKWWKWWKWWKWWKWWKWWKWWWWWWWWPWYWPWW.....',
  '.....WWWWPPPWWWWWWWWWWKWWKWWKWWKWWKWWKWWKWWKWWWWWWWWWPPPWWW.....',
  '....WWWWWWPWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWPWWWWW....',
  '....WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW....',
  '...WWWWWWWWWWWWWGWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWGWWWWWWWWWWWW...',
  '..WWWWWWWWWWWWWGGGWWWWWWWWWWWWWWWWWWWWWWWWWWWWWGGGWWWWWWWWWWWW..',
  '..WWWWWWWWWWWWGWYWGWWWWWWWWWWWWWWWWWWWWWWWWWWWGWYWGWWWWWWWWWWW..',
  '.WWWWWWWWWWWWGGYYYGGWWWWWWWWWWWWWWWWWWWWWWWWWGGYYYGGWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWGWYWGWWWWWWWWWWWWWWWWWWWWWWWWWWWGWYWGWWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWWGGGWWWWWWWWWWWWWWWWWWWWWWWWWWWWWGGGWWWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWWWGWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWGWWWWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWBWWWPWWWBWWWPWWWBWWWPWWWBWWWPWWWBWWWPWWWWWWWWWWWW.',
  '..WWWWWWWWWWWWRWWWRWWWRWWWRWWWRWWWRWWWRWWWRWWWRWWWRWWWWWWWWWWW..',
  '...WWWWWWWWWWWBWWWPWWWBWWWPWWWBWWWPWWWBWWWPWWWBWWWPWWWWWWWWWW...',
  '.....WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW.....',
  '........WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW........',
  '........WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW........',
  '.........WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW.........',
  '..........WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW..........',
  '...........WWWWWWWW....WWWWWWWWWWWWWWWWWW....WWWWWWWW...........',
  '..............WWW.......WWWWWWWWWWWWWWWW.......WWW..............',
  '..........................WWWWWWWWWWWW..........................',
  '............................WWWWWWWW............................',
];

const PUMPKIN_VINE: string[] = [
  '...........................OOOgGGgOOO...........................',
  '........................OOOOOOgGGgOOOOOO........................',
  '.....................OOOOOOOOOgGGgOOOOOOOOO.....................',
  '....................OOOOOOOOOOgGGgOOOOOOOOOO....................',
  '..................OOOOOOOOOOOOgGGgOOOOOOOOOOOO..................',
  '................OOOOOOOOOOOOOOgGggOOOOOOOOOOOOOO................',
  '................OOOOOOOOOOOOOOGgOOOOOOOOOOOOOOOO................',
  '..............OOOOOOOOOOOOOOOGgOOOOOOOOOOOOOOOOOOO..............',
  '..............DOOOOOOODOOOOOGgOOOOOOOOOOOODOOOOOOO..............',
  '.............ODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOOG.............',
  '............OODOOOOOOODOOOOGgOOOOOOOOOOOOODOOOOOOOGO............',
  '...........OOODOOOOOOODOOOGgOOOOOOOOOOOOOODOOOOOOGDOG...........',
  '...........OOODOOOOOOODOOOGgOOOOOOOOOOOOOODOGOOOGODOO...........',
  '...........OOODOOOOOOODOOGgOOOOOOOOOOOOOOODOOGOOOODOO...........',
  '..........OOOODOOOOOOGDOOGgOOOOOOOOOOOOOOODOOOOOGODOOO..........',
  '..........OOOODOOOOOGGGOOOGgOOOOOOOOOOOOOODOOGGGOODOOO..........',
  '.........OOOOODOOOOOOGGGOOGgOOOOOOOOOOOOOODOOOOOOODOOOO.........',
  '.........OOOOODOOOOOOOGGGOOGgOOOOOOOOOOOOODOOOOOOODOOOO.........',
  '.........OOOOODOOOOOOODGgGOOOOOOOOOOOOOOOODOOOOOOODOOOO.........',
  '........OOOOOODOOOOOOODOGOOGgOOOOOOOOOOOOODOOOOOOODOOOOO........',
  '........OOOOOODOOLOOOODOOLOOGgOOOOOOOOOLOODOOOOLOODOOOOO........',
  '........OOOOOODOOOOOOODOOOOOOGgOOOOOOOOOOODOOOOOOODOOOOO........',
  '........OOOOOODOOOOOOODOOOOOOGgOOOOOOOOOOODOOOOOOODOOOOO........',
  '..OOOOO.OOOOOODOOLOOOODOOLOOOOGgOOOOOOOLOODOOOOLOODOOOOO.OOOOO..',
  '..OOOOOOOOOOOODOOOOOOODOOOOOOOGgOOOOOOOOOODOOOOOOODOOOOOOOOOOO..',
  '.OOOOOOOOOOOOODOOOOOOODOOOOOOOOGgOOOOOOOOODOOOOOOODOOOOOOOOOOOO.',
  'OOOOOOOOOOOOOODOOLOOOODOOLOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOOOOOOO',
  'OOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOO',
  'OOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOO',
  'OOOOOOOOOOOOOODOOLOOOODOOLOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOOOOOOO',
  '.OOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOO.',
  '.OOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOO.',
  '.OOOOOOOOOOOOODOOLOOOODOOLOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOOOOOO.',
  '..OOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOO..',
  '..OOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOO..',
  '...OOOOOOOOOOODOOLOOOODOGgOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOOOO...',
  '....OOOOOOOOOGDOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOO....',
  '.....OOOOOOOGGGOOOOOOODGgOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOO.....',
  '.....OOOOOOOOGGGOLOOOOGgOLOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOO.....',
  '.....OOOOOOOOOGGGOOOOGgOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOO.....',
  '.....OOOOOOOOODGgGOOGgDOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOO.....',
  '.....OOOOOOOOODOGLOOGgDOOLOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOO.....',
  '.....OOOOOOOOODOOOOGgODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOO.....',
  '....OOOOOOOOOODOOOOGgODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOO....',
  '....OOOOOOOOOODOOLOOGgDOOGOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOOO....',
  '...OOOOOOOOOOODOOOOOOODOGGGOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOO...',
  '..OOOOOOOOOOOODOOOOOGgDGGGOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOO..',
  '..OOOOOOOOOOOODOOLOOOGGGGLOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOOOOO..',
  '.OOOOOOOOOOOOODOOOOOOGgGOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOO.',
  '.OOOOOOOOOOOOODOOOOOOOGgOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOO.',
  '.OOOOOOOOOOOOODOOLOOOODOOLOOOOOOOOOOOOOLOODOOOOLOODOOOOOOOOOOOO.',
  '.OOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOO.',
  '.OOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOOO.',
  '..OOOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOOO..',
  '...OOOOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOOOO...',
  '.....OOOOOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOOOOO.....',
  '........OOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOO........',
  '........OOOOOODOOOOOOODOOOOOOOOOOOOOOOOOOODOOOOOOODOOOOO........',
  '.........OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO.........',
  '..........OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO..........',
  '...........OOOOOOOO....OOOOOOOOOOOOOOOOOO....OOOOOOOO...........',
  '..............OOO.......OOOOOOOOOOOOOOOO.......OOO..............',
  '..........................OOOOOOOOOOOO..........................',
  '............................OOOOOOOO............................',
];

const BARN_TULIP: string[] = [
  '...........................rrrrrrrrrr...........................',
  '........................rrrrrrrrrrrrrrrr........................',
  '.....................rrrrrrrrrrrrrrrrrrrrrr.....................',
  '....................rrrrrrrrrrrrrrrrrrrrrrrr....................',
  '..................rrrrrrrrrrrrrrrrrrrrrrrrrrrr..................',
  '................rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr................',
  '................dddddddddddddddddddddddddddddddd................',
  '..............rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr..............',
  '..............rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr..............',
  '.............rrrrrdrrrrrrrrrdrrrrrrrrrdrrrrrrrrrdrr.............',
  '............rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr............',
  '...........rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr...........',
  '...........dddddddddddddddddddddddddddddddddddddddddd...........',
  '...........rrrLrrrrrrrrrrrrrrrrrLrrrrrrrrrrrrrrrrrLrr...........',
  '..........rrrLYLrrrrrrrrrrrrrrrLYLrrrrrrrrrrrrrrrLYLrr..........',
  '..........rrrrLrrrrrrrrrrrrrrrrrLrrrrrrrrrrrrrrrrrLrrr..........',
  '.........rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr.........',
  '.........rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr.........',
  '.........dddddddddddddddddddddddddddddddddddddddddddddd.........',
  '........rrrrrrrrrrrrrrLrrrrrrrrrrrrrrrrrrrLrrrrrrrrrrrrr........',
  '........rrrrrrrrrrrrrLYLrrrrrrrrrrrrrrrrrLYLrrrrrrrrrrrr........',
  '........dYrYrrrrrrdrrrLrrrrrdrrrrrrrrrdrrrLrrrrrdrrrrYrY........',
  '........rYYYrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrYYY........',
  '..rrrrr.rYYYrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrYYY.rrrrr..',
  '..dddddddYYYdddddddddddddddddddddddddddddddddddddddddYYYdddddd..',
  '.rrrrrrrrrGrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrGrrrrrrrr.',
  'rrrrrrrrrrGrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrGrrrrrrrrr',
  'rrrrrrrrrrGrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrGrrrrrrrrr',
  'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr',
  'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr',
  '.dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd.',
  '.rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr.',
  '.rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr.',
  '..rrrrrrdrrrrrrrrrdrrrrrrrrrdrrrrrrrrrdrrrrrrrrrdrrrrrrrrrdrrr..',
  '..rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr..',
  '...rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr...',
  '....ddddddddddddddddddddrrrrrrrrrrrrrrrrrddddddddddddddddddd....',
  '.....rrrrrrrrrrrrrrrrrrrrrrrYYrrYYrrYYrrrrrrrrrrrrrrrrrrrrr.....',
  '.....rrrrrrrrrrrrrrrrrrrrrrrYYrrYYrrYYrrrrrrrrrrrrrrrrrrrrr.....',
  '.....rrrrrrrLrrrrrrrrrrrrrrrYYrrYYrrYYrrrrrrrrrrrrrrLrrrrrr.....',
  '.....rrrrrrLYLrrrrrrrrrrrrrrYYYYYYYYYYrrrrrrrrrrrrrLYLrrrrr.....',
  '.....rrrrrrrLrrrrrrrrrrrrrrrYYYYYYYYYYrrrrrrrrrrrrrrLrrrrrr.....',
  '.....dddddddddddddddddddrrrrYYYPPPPYYYrrrdddddddddddddddddd.....',
  '....rrrrrrrrrrrrrrrrrrrrrrrrYYYPPPPYYYrrrrrrrrrrrrrrrrrrrrrr....',
  '....rrrrrrrrrrrrrrrrrrrrrrrrYYYPPPPYYYrrrrrrrrrrrrrrrrrrrrrr....',
  '...rrrrrdrrrrrLrrrdrrrrrrrrrYYYPPPPYYYdrrrrrrrrrdrLrrrrrrrdrr...',
  '..rrrrrrrrrrrLYLrrrrrrrrrrrrrYYPPPPYYrrrrrrrrrrrrLYLrrrrrrrrrr..',
  '..rrrrrrrrrrrrLrrrrrrrrrrrrGrrrrGgrrrrGrrrrrrrrrrrLrrrrrrrrrrr..',
  '.dddddddddddddddddddddddrrrGGrrrGgrrrGGrrdddddddddddddddddddddd.',
  '.rrrrrrrrrrrrrrrrrrrrrrrrrrrGGrrGgrrGGrrrrrrrrrrrrrrrrrrrrrrrrr.',
  '.rrrrrrrrrrrrrrrrrrrrrrrrrrrrGGrGgrGGrrrrrrrrrrrrrrrrrrrrrrrrrr.',
  '.rrrrrrrrrrrrrrrrrrrrrLrrrrrrrGGGgGGrrrrrrLrrrrrrrrrrrrrrrrrrrr.',
  '.rrrrrrrrrrrrrrrrrrrrLYLrrrrrrrGGgGrrrrrrLYLrrrrrrrrrrrrrrrrrrr.',
  '..rrrrrrrrrrrrrrrrrrrrLrrrrrrrrrGgrrrrrrrrLrrrrrrrrrrrrrrrrrrr..',
  '...dddddddddddddddddddddrrrrrrrrGgrrrrrrrdddddddddddddddddddd...',
  '.....rrrrrrrrrrrrrrrrrrrrrrrrrrrGgrrrrrrrrrrrrrrrrrrrrrrrrr.....',
  '........rrrrrrrrrrrrrrrrrrrrrrrrGgrrrrrrrrrrrrrrrrrrrrrr........',
  '........drrrrrrrrrdrrrrrrrrrdrrrrrrrrrdrrrrrrrrrdrrrrrrr........',
  '.........rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr.........',
  '..........rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr..........',
  '...........rrrrrrrr....rrrrrrrrrrrrrrrrrr....rrrrrrrr...........',
  '..............rrr.......rrrrrrrrrrrrrrrr.......rrr..............',
  '..........................rrrrrrrrrrrr..........................',
  '............................rrrrrrrr............................',
];

const SKINS: Array<[string, string[]]> = [
  ['skin-night-1.png', SUGAR_SKULL],
  ['skin-night-2.png', PUMPKIN_VINE],
  ['skin-night-3.png', BARN_TULIP],
];

function toRgba(rows: string[], name: string): Buffer {
  if (rows.length !== SIZE) throw new Error(`${name}: ${rows.length} rows, expected ${SIZE}`);
  const px = Buffer.alloc(SIZE * SIZE * 4);
  rows.forEach((row, y) => {
    if (row.length !== SIZE) throw new Error(`${name}: row ${y} has ${row.length} chars`);
    for (let x = 0; x < SIZE; x++) {
      const ch = row[x]!;
      if (ch === '.') continue;
      const hex = PALETTE[ch];
      if (!hex) throw new Error(`${name}: unknown palette char '${ch}' at row ${y}`);
      const i = (y * SIZE + x) * 4;
      px[i] = parseInt(hex.slice(0, 2), 16);
      px[i + 1] = parseInt(hex.slice(2, 4), 16);
      px[i + 2] = parseInt(hex.slice(4, 6), 16);
      px[i + 3] = 255;
    }
  });
  return px;
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(rgba: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let y = 0; y < SIZE; y++) {
    rgba.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4); // filter byte 0
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
for (const [file, rows] of SKINS) {
  writeFileSync(join(OUT, file), encodePng(toRgba(rows, file)));
  console.log('wrote', file);
}
