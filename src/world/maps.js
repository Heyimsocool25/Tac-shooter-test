import { buildMap as buildGornaya } from './map.js';

export const MAPS = [
  {
    id: 'gornaya',
    name: 'Gornaya Vershina',
    region: 'Altai Mountains · Russia',
    mode: 'BOMB (2 SITES)',
    desc: 'Three-tier snowbound research outpost with breachable ceiling hatches, basement server room, and exterior railcar cover.',
    ready: true,
    build: buildGornaya
  }
  // Future maps go right here! Example:
  // { id: 'konsulat', name: 'Konsulat', region: 'Abidjan · Ivory Coast', mode: 'BOMB (2 SITES)', desc: '...', ready: true, build: buildKonsulat }
];

export const getMapInfo = id => MAPS.find(m => m.id === id) || MAPS[0];
