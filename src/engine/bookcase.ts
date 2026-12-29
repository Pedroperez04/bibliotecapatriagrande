import * as THREE from "three";
import type { BookItem, ShelfDefinition } from "../types/library";
import { SpringValue } from "./spring";
import {
  createFallbackCoverTexture,
  createPlaqueTexture,
  createSpineTexture,
  type WoodTextures,
} from "./textures";

export interface ShelfBookRig {
  book: BookItem;
  shelfIndex: number;
  mesh: THREE.Mesh;
  baseZ: number;
  baseRotY: number;
  pullSpring: SpringValue;
  tiltSpring: SpringValue;
}

export interface BookcaseRig {
  shelf: ShelfDefinition;
  index: number;
  page: number;
  group: THREE.Group;
  barLight: THREE.SpotLight;
  fillLight: THREE.PointLight;
  bulbMaterial: THREE.MeshStandardMaterial;
  bookRigs: ShelfBookRig[];
  dispose: () => void;
}

export const SHELF_WIDTH = 2.48;
export const SHELF_HEIGHT = 1.94;
export const SHELF_DEPTH = 0.44;
export const SHELF_SPACING = 2.86;
export const BOOKS_PER_SHELF_PAGE = 18;

export function buildBookcase(
  shelf: ShelfDefinition,
  shelfIndex: number,
  books: BookItem[],
  page: number,
  wood: WoodTextures,
  getCoverTexture: (book: BookItem) => THREE.Texture,
  maxAnisotropy: number,
): BookcaseRig {
  const group = new THREE.Group();
  group.position.set(shelfIndex * SHELF_SPACING, 0, 0);

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTextures.push(t);
    return t;
  };

  const oakMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wood.oakMap,
      bumpMap: wood.oakBump,
      bumpScale: 0.008,
      roughness: 0.62,
      metalness: 0.04,
    }),
  );

  const backMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wood.planksMap,
      bumpMap: wood.planksBump,
      bumpScale: 0.012,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );

  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wood.darkTrimMap,
      roughness: 0.56,
      metalness: 0.06,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc5a157,
      roughness: 0.28,
      metalness: 0.86,
    }),
  );

  const bulbMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: 0xffd58a,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    }),
  );

  const pagesMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wood.pagesMap,
      roughness: 0.88,
      metalness: 0,
    }),
  );

  const innerW = SHELF_WIDTH - 0.22;
  const sideW = 0.11;

  const backPanel = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(innerW + 0.04, SHELF_HEIGHT - 0.14, 0.03)),
    backMat,
  );
  backPanel.position.set(0, -0.04, -SHELF_DEPTH / 2 + 0.02);
  backPanel.receiveShadow = true;
  group.add(backPanel);

  const sideGeom = trackGeom(new THREE.BoxGeometry(sideW, SHELF_HEIGHT - 0.08, SHELF_DEPTH));
  const leftSide = new THREE.Mesh(sideGeom, darkTrimMat);
  leftSide.position.set(-SHELF_WIDTH / 2 + sideW / 2, -0.04, 0);
  leftSide.castShadow = true;
  leftSide.receiveShadow = true;
  group.add(leftSide);

  const rightSide = new THREE.Mesh(sideGeom, darkTrimMat);
  rightSide.position.set(SHELF_WIDTH / 2 - sideW / 2, -0.04, 0);
  rightSide.castShadow = true;
  rightSide.receiveShadow = true;
  group.add(rightSide);

  const innerSideGeom = trackGeom(new THREE.BoxGeometry(0.025, SHELF_HEIGHT - 0.14, SHELF_DEPTH - 0.04));
  const innerLeft = new THREE.Mesh(innerSideGeom, oakMat);
  innerLeft.position.set(-innerW / 2 + 0.012, -0.04, -0.01);
  innerLeft.receiveShadow = true;
  group.add(innerLeft);

  const innerRight = new THREE.Mesh(innerSideGeom, oakMat);
  innerRight.position.set(innerW / 2 - 0.012, -0.04, -0.01);
  innerRight.receiveShadow = true;
  group.add(innerRight);

  const frieze = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(innerW + 0.02, 0.12, SHELF_DEPTH + 0.02)),
    oakMat,
  );
  frieze.position.set(0, SHELF_HEIGHT / 2 - 0.08, 0.01);
  frieze.castShadow = true;
  frieze.receiveShadow = true;
  group.add(frieze);

  const crownMid = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(SHELF_WIDTH + 0.08, 0.055, SHELF_DEPTH + 0.08)),
    oakMat,
  );
  crownMid.position.set(0, SHELF_HEIGHT / 2 - 0.005, 0.03);
  crownMid.castShadow = true;
  crownMid.receiveShadow = true;
  group.add(crownMid);

  const crownTop = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(SHELF_WIDTH + 0.16, 0.045, SHELF_DEPTH + 0.14)),
    oakMat,
  );
  crownTop.position.set(0, SHELF_HEIGHT / 2 + 0.042, 0.05);
  crownTop.castShadow = true;
  crownTop.receiveShadow = true;
  group.add(crownTop);

  const boardGeom = trackGeom(new THREE.BoxGeometry(innerW, 0.052, SHELF_DEPTH - 0.04));
  const lipGeom = trackGeom(new THREE.BoxGeometry(innerW, 0.058, 0.022));
  const plaqueGeom = trackGeom(new THREE.BoxGeometry(0.32, 0.038, 0.008));

  const shelfLevels = [
    { y: 0.16, plaque: shelf.plaqueTop },
    { y: -0.56, plaque: shelf.plaqueBottom },
  ];

  for (const level of shelfLevels) {
    const board = new THREE.Mesh(boardGeom, oakMat);
    board.position.set(0, level.y, -0.01);
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);

    const lip = new THREE.Mesh(lipGeom, oakMat);
    lip.position.set(0, level.y - 0.002, SHELF_DEPTH / 2 - 0.02);
    lip.castShadow = true;
    lip.receiveShadow = true;
    group.add(lip);

    const plaqueTex = trackTex(createPlaqueTexture(level.plaque, maxAnisotropy));
    const plaqueMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.34,
        metalness: 0.62,
      }),
    );
    const plaqueMesh = new THREE.Mesh(plaqueGeom, plaqueMat);
    plaqueMesh.position.set(-innerW / 2 + 0.25, level.y - 0.002, SHELF_DEPTH / 2 - 0.006);
    group.add(plaqueMesh);
  }

  const basePlinth = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(SHELF_WIDTH + 0.04, 0.16, SHELF_DEPTH + 0.02)),
    darkTrimMat,
  );
  basePlinth.position.set(0, -SHELF_HEIGHT / 2 - 0.02, 0.01);
  basePlinth.receiveShadow = true;
  group.add(basePlinth);

  const barY = SHELF_HEIGHT / 2 + 0.08;
  const barZ = SHELF_DEPTH / 2 + 0.12;

  const lampTube = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.018, 0.018, 1.38, 18)),
    brassMat,
  );
  lampTube.rotation.z = Math.PI / 2;
  lampTube.position.set(0, barY, barZ);
  lampTube.castShadow = true;
  group.add(lampTube);

  const lampDiffuser = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(1.30, 0.014, 0.022)),
    bulbMaterial,
  );
  lampDiffuser.position.set(0, barY - 0.014, barZ);
  group.add(lampDiffuser);

  const armGeom = trackGeom(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 10));
  const mountGeom = trackGeom(new THREE.CylinderGeometry(0.014, 0.018, 0.045, 12));
  for (const armX of [-0.46, 0.46]) {
    const arm = new THREE.Mesh(armGeom, brassMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(armX, barY + 0.005, barZ - 0.09);
    group.add(arm);

    const mount = new THREE.Mesh(mountGeom, brassMat);
    mount.position.set(armX, SHELF_HEIGHT / 2 + 0.068, barZ - 0.17);
    group.add(mount);
  }

  const barLight = new THREE.SpotLight(0xffe0a6, 5.2, 4.8, Math.PI / 2.6, 0.85, 1.35);
  barLight.position.set(0, barY - 0.03, barZ + 0.06);
  const target = new THREE.Object3D();
  target.position.set(0, -0.22, -0.05);
  group.add(target);
  barLight.target = target;
  barLight.castShadow = true;
  barLight.shadow.mapSize.set(512, 512);
  barLight.shadow.bias = -0.001;
  group.add(barLight);

  const fillLight = new THREE.PointLight(0xffcf87, 1.25, 3.2, 1.8);
  fillLight.position.set(0, -0.18, SHELF_DEPTH / 2 + 0.25);
  group.add(fillLight);

  const bookRigs: ShelfBookRig[] = [];
  const start = page * BOOKS_PER_SHELF_PAGE;
  const visibleSlice = books.slice(start, start + BOOKS_PER_SHELF_PAGE);
  const half = Math.ceil(visibleSlice.length / 2);
  const rows = [
    { items: visibleSlice.slice(0, Math.min(half, 9)), boardY: 0.16 + 0.026, faceIndices: new Set([0, 6]) },
    { items: visibleSlice.slice(half, half + 9), boardY: -0.56 + 0.026, faceIndices: new Set([0, 5]) },
  ];

  rows.forEach((row) => {
    let cursorX = -innerW / 2 + 0.11;
    const maxX = innerW / 2 - 0.10;

    row.items.forEach((book, idx) => {
      const isFaceOut = row.faceIndices.has(idx);
      const bookH = book.height * 1.46;
      const bookW = bookH * 0.67;
      const bookD = Math.max(book.thickness * 1.48, 0.044);

      const coverTex = book.cover ? getCoverTexture(book) : trackTex(createFallbackCoverTexture(book, maxAnisotropy));
      const spineTex = trackTex(createSpineTexture(book, maxAnisotropy));
      const backColor = new THREE.Color(book.spineColor || "#244340").multiplyScalar(0.84);

      const coverMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: coverTex,
          roughness: 0.48,
          metalness: 0.02,
        }),
      );
      const spineMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: spineTex,
          roughness: 0.78,
          metalness: 0.01,
        }),
      );
      const backCoverMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: backColor,
          roughness: 0.66,
          metalness: 0.01,
        }),
      );

      const materials = [
        pagesMat,
        spineMat,
        pagesMat,
        pagesMat,
        coverMat,
        backCoverMat,
      ];

      const geom = trackGeom(new THREE.BoxGeometry(bookW, bookH, bookD));
      const mesh = new THREE.Mesh(geom, materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      if (isFaceOut) {
        if (cursorX + bookW > maxX) return;
        const posX = cursorX + bookW / 2;
        const posZ = -0.02;
        mesh.position.set(posX, row.boardY + bookH / 2, posZ);
        mesh.rotation.set(-0.045, 0.03, 0);
        cursorX += bookW + 0.065;
        mesh.userData = { type: "shelf-book", bookId: book.id, shelfIndex };
        group.add(mesh);
        bookRigs.push({
          book,
          shelfIndex,
          mesh,
          baseZ: posZ,
          baseRotY: 0.03,
          pullSpring: new SpringValue(0, 210, 24),
          tiltSpring: new SpringValue(0, 190, 22),
        });
      } else {
        if (cursorX + bookD > maxX) return;
        const posX = cursorX + bookD / 2;
        const posZ = -0.035 + ((idx % 3) - 1) * 0.012;
        mesh.position.set(posX, row.boardY + bookH / 2, posZ);
        mesh.rotation.set(0, Math.PI / 2, 0);
        cursorX += bookD + 0.008;
        if (idx === 4) cursorX += 0.055;
        mesh.userData = { type: "shelf-book", bookId: book.id, shelfIndex };
        group.add(mesh);
        bookRigs.push({
          book,
          shelfIndex,
          mesh,
          baseZ: posZ,
          baseRotY: Math.PI / 2,
          pullSpring: new SpringValue(0, 210, 24),
          tiltSpring: new SpringValue(0, 190, 22),
        });
      }
    });
  });

  function dispose() {
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    for (const t of ownedTextures) t.dispose();
  }

  return {
    shelf,
    index: shelfIndex,
    page,
    group,
    barLight,
    fillLight,
    bulbMaterial,
    bookRigs,
    dispose,
  };
}
