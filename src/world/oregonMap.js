// ============================================================================
// oregonMap.js - Complete 3-Floor Oregon Map (Client 3D + Node.js Server Safe)
// ============================================================================
import * as THREE from 'three';

const OREGON_FLOORS = [
  // FLOOR 0: BASEMENT (Laundry, Supply, Pillar, Freezer, Bunker, Blue)
  [
    "........................",
    "....################....",
    "....#  B  S   B    #....",
    "....#     S        #....",
    "....###D######D#####....",
    "....#  U  #  Pillar#....",
    "....#     S        #....",
    "....###D######D#####....",
    "....#Freezer#Bunker#....",
    "....#  U    S      #....",
    "....#########D######....",
    "........# Blue #........",
    "........#  U   #........",
    "........########........",
    "........................",
    "........................"
  ],
  // FLOOR 1: FIRST FLOOR (Kitchen, Dining, Main Hall, Lobby, Meeting, Sm Tower)
  [
    "........................",
    "....########D#######....",
    "....#Kitchen S Dining#..",
    "....#  B    S   B  #....",
    "....#  H    D      #....",
    "....###D########D###....",
    "....# Main  #  Lobby#...",
    "....#  U    D       D...",
    "....###D########D###....",
    "....#Meeting Hall  #....",
    "....#      H       #....",
    "....########D#######....",
    "........#SmTower#.......",
    "........#   U   #.......",
    "........#########.......",
    "........................"
  ],
  // FLOOR 2: SECOND FLOOR (Kids' Dorms, Dorms Main, Master, Attic, Big Tower)
  [
    "........................",
    "....################....",
    "....#Kids'  S Dorms#....",
    "....#  B    S   B  #....",
    "....#       D      #....",
    "....###D########D###....",
    "....#  H    #Master#....",
    "....#       S      #....",
    "....###D########D###....",
    "....#    Attic     #....",
    "....#      H       #....",
    "....########D#######....",
    "........#BigTwr #.......",
    "........#       #.......",
    "........#########.......",
    "........................"
  ]
];

function getOregonColliderData(tileSize = 3, wallHeight = 3.2) {
  const colliders = [];
  const bombSites = [];

  OREGON_FLOORS.forEach((grid, floorIdx) => {
    const baseY = floorIdx * wallHeight;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        const cell = grid[r][c];
        if (cell === '.') continue;
        const x = (c - grid[r].length / 2) * tileSize;
        const z = (r - grid.length / 2) * tileSize;
        const belowCell = floorIdx > 0 ? OREGON_FLOORS[floorIdx - 1][r]?.[c] : null;

        if (cell !== 'H' && belowCell !== 'U') {
          colliders.push({ x, y: baseY, z, w: tileSize, h: 0.25, d: tileSize, type: 'floor', floor: floorIdx });
        }
        if (cell === '#') colliders.push({ x, y: baseY + wallHeight / 2, z, w: tileSize, h: wallHeight, d: tileSize, type: 'solid_wall', floor: floorIdx });
        else if (cell === 'S') colliders.push({ x, y: baseY + wallHeight / 2, z, w: tileSize, h: wallHeight, d: tileSize, type: 'soft_wall', floor: floorIdx, reinforced: false, hp: 100 });
        else if (cell === 'D') colliders.push({ x, y: baseY + (wallHeight * 0.9) / 2, z, w: tileSize * 0.95, h: wallHeight * 0.9, d: tileSize * 0.25, type: 'barricade', floor: floorIdx, hp: 3 });
        else if (cell === 'H') colliders.push({ x, y: baseY, z, w: tileSize * 0.85, h: 0.2, d: tileSize * 0.85, type: 'hatch', floor: floorIdx, reinforced: false, broken: false });
        else if (cell === 'B') bombSites.push({ x, y: baseY + 0.7, z, floor: floorIdx });
      }
    }
  });

  const roofY = OREGON_FLOORS.length * wallHeight;
  OREGON_FLOORS[2].forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '.') continue;
      colliders.push({ x: (c - row.length / 2) * tileSize, y: roofY, z: (r - OREGON_FLOORS[2].length / 2) * tileSize, w: tileSize, h: 0.25, d: tileSize, type: 'roof', floor: 3 });
    }
  });

  return { colliders, bombSites };
}

function buildOregonMap3D(scene, renderer = null, tileSize = 3, wallHeight = 3.2) {
  if (typeof THREE === 'undefined') return null;

  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  scene.add(new THREE.HemisphereLight(0xddeeff, 0x3a3228, 0.9));
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.4);
  sun.position.set(25, 45, 20);
  sun.castShadow = true;
  scene.add(sun);

  const mapGroup = new THREE.Group();
  const interactables = [];

  const mats = {
    solid: new THREE.MeshStandardMaterial({ color: 0x4a4e54, roughness: 0.85 }),
    soft: new THREE.MeshStandardMaterial({ color: 0x8c6239, roughness: 0.8 }),
    barricade: new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.7 }),
    hatch: new THREE.MeshStandardMaterial({ color: 0x6e4726, roughness: 0.75 }),
    stair: new THREE.MeshStandardMaterial({ color: 0x636870, roughness: 0.8 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x2d3036, roughness: 0.9 }),
    bomb: new THREE.MeshStandardMaterial({ color: 0xd9383a, emissive: 0x330505 }),
    floor: [
      new THREE.MeshStandardMaterial({ color: 0x383b40, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0x706c61, roughness: 0.75 }),
      new THREE.MeshStandardMaterial({ color: 0x7a5c43, roughness: 0.7 })
    ]
  };

  const wallGeo = new THREE.BoxGeometry(tileSize, wallHeight, tileSize);
  const floorGeo = new THREE.BoxGeometry(tileSize, 0.25, tileSize);
  const hatchGeo = new THREE.BoxGeometry(tileSize * 0.85, 0.2, tileSize * 0.85);
  const bombGeo = new THREE.BoxGeometry(tileSize * 0.5, 1.2, tileSize * 0.5);

  OREGON_FLOORS.forEach((grid, floorIdx) => {
    const baseY = floorIdx * wallHeight;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        const cell = grid[r][c];
        if (cell === '.') continue;
        const x = (c - grid[r].length / 2) * tileSize;
        const z = (r - grid.length / 2) * tileSize;
        const belowCell = floorIdx > 0 ? OREGON_FLOORS[floorIdx - 1][r]?.[c] : null;

        if (cell !== 'H' && belowCell !== 'U') {
          const floorMesh = new THREE.Mesh(floorGeo, mats.floor[floorIdx]);
          floorMesh.position.set(x, baseY, z);
          floorMesh.receiveShadow = true;
          mapGroup.add(floorMesh);
        }

        if (cell === '#') {
          const wall = new THREE.Mesh(wallGeo, mats.solid);
          wall.position.set(x, baseY + wallHeight / 2, z);
          wall.castShadow = wall.receiveShadow = true;
          wall.userData = { type: 'solid_wall' };
          mapGroup.add(wall);
        } else if (cell === 'S') {
          const softWall = new THREE.Mesh(wallGeo, mats.soft);
          softWall.position.set(x, baseY + wallHeight / 2, z);
          softWall.castShadow = softWall.receiveShadow = true;
          softWall.userData = { type: 'soft_wall', reinforced: false, hp: 100 };
          mapGroup.add(softWall);
          interactables.push(softWall);
        } else if (cell === 'D') {
          const door = new THREE.Mesh(wallGeo, mats.barricade);
          door.scale.set(0.95, 0.9, 0.25);
          door.position.set(x, baseY + (wallHeight * 0.9) / 2, z);
          door.userData = { type: 'barricade', hp: 3 };
          mapGroup.add(door);
          interactables.push(door);
        } else if (cell === 'H') {
          const hatch = new THREE.Mesh(hatchGeo, mats.hatch);
          hatch.position.set(x, baseY, z);
          hatch.userData = { type: 'hatch', reinforced: false, broken: false };
          mapGroup.add(hatch);
          interactables.push(hatch);
        } else if (cell === 'U') {
          const rampLen = Math.hypot(tileSize, wallHeight);
          const rampGeo = new THREE.BoxGeometry(tileSize * 0.85, 0.25, rampLen);
          const ramp = new THREE.Mesh(rampGeo, mats.stair);
          ramp.position.set(x, baseY + wallHeight / 2, z);
          ramp.rotation.x = -Math.atan2(wallHeight, tileSize);
          ramp.userData = { type: 'stairs' };
          mapGroup.add(ramp);
        } else if (cell === 'B') {
          const bomb = new THREE.Mesh(bombGeo, mats.bomb);
          bomb.position.set(x, baseY + 0.7, z);
          bomb.userData = { type: 'bomb_site', floor: floorIdx };
          mapGroup.add(bomb);
          interactables.push(bomb);
        }
      }
    }
  });

  const roofY = OREGON_FLOORS.length * wallHeight;
  OREGON_FLOORS[2].forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '.') continue;
      const roofTile = new THREE.Mesh(floorGeo, mats.roof);
      roofTile.position.set((c - row.length / 2) * tileSize, roofY, (r - OREGON_FLOORS[2].length / 2) * tileSize);
      roofTile.castShadow = roofTile.receiveShadow = true;
      mapGroup.add(roofTile);
    }
  });

  scene.add(mapGroup);
  return { mapGroup, interactables };
}

if (typeof window !== 'undefined') {
  window.OREGON_FLOORS = OREGON_FLOORS;
  window.getOregonColliderData = getOregonColliderData;
  window.buildOregonMap3D = buildOregonMap3D;
}

export { OREGON_FLOORS, getOregonColliderData, buildOregonMap3D };

