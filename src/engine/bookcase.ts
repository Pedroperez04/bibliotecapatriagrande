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
  hitMesh: THREE.Mesh;
  isFaceOut: boolean;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseRotY: number;
  baseRotX: number;
  pullSpring: SpringValue;
  liftSpring: SpringValue;
  rotYSpring: SpringValue;
  rotXSpring: SpringValue;
}

export interface BookcaseRig {
  shelf: ShelfDefinition;
  index: number;
  page: number;
  group: THREE.Group;
  barLight: THREE.SpotLight;
  fillLight: THREE.PointLight;
  bulbMaterial: THREE.MeshBasicMaterial;
  bookRigs: ShelfBookRig[];
  dispose: () => void;
}

export const SHELF_WIDTH = 2.48;
export const SHELF_HEIGHT = 1.94;
export const SHELF_DEPTH = 0.44;
export const SHELF_SPACING = 2.86;
export const BOOKS_PER_SHELF_PAGE = 18;

export function createBookBoxGeometry(): THREE.BoxGeometry {
  const geom = new THREE.BoxGeometry(1, 1, 1);
  const srcIndex = geom.getIndex()!;
  const arr = srcIndex.array;
  const reordered = new Uint16Array(arr.length);
  const copyFace = (srcFace: number, dstFace: number) => {
    for (let i = 0; i < 6; i++) {
      reordered[dstFace * 6 + i] = arr[srcFace * 6 + i];
    }
  };
  copyFace(4, 0);
  copyFace(1, 1);
  copyFace(0, 2);
  copyFace(2, 3);
  copyFace(3, 4);
  copyFace(5, 5);
  geom.setIndex(new THREE.BufferAttribute(reordered, 1));
  geom.clearGroups();
  geom.addGroup(0, 6, 0);
  geom.addGroup(6, 6, 1);
  geom.addGroup(12, 24, 2);
  return geom;
}

const SHARED_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const SHARED_BOOK_BOX = createBookBoxGeometry();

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

  const oakMat = trackMat(new THREE.MeshLambertMaterial({ map: wood.oakMap }));
  const backMat = trackMat(new THREE.MeshLambertMaterial({ map: wood.planksMap }));
  const darkTrimMat = trackMat(new THREE.MeshLambertMaterial({ map: wood.darkTrimMap }));
  const pagesMat = trackMat(new THREE.MeshLambertMaterial({ map: wood.pagesMap }));
  const hitMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc5a157,
      roughness: 0.30,
      metalness: 0.84,
    }),
  );

  const bulbMaterial = trackMat(new THREE.MeshBasicMaterial({ color: 0xffecc2 }));

  const innerW = SHELF_WIDTH - 0.22;
  const sideW = 0.11;

  const backPanel = new THREE.Mesh(SHARED_UNIT_BOX, backMat);
  backPanel.scale.set(innerW + 0.04, SHELF_HEIGHT - 0.14, 0.03);
  backPanel.position.set(0, -0.04, -SHELF_DEPTH / 2 + 0.02);
  group.add(backPanel);

  const leftSide = new THREE.Mesh(SHARED_UNIT_BOX, darkTrimMat);
  leftSide.scale.set(sideW, SHELF_HEIGHT - 0.08, SHELF_DEPTH);
  leftSide.position.set(-SHELF_WIDTH / 2 + sideW / 2, -0.04, 0);
  group.add(leftSide);

  const rightSide = new THREE.Mesh(SHARED_UNIT_BOX, darkTrimMat);
  rightSide.scale.set(sideW, SHELF_HEIGHT - 0.08, SHELF_DEPTH);
  rightSide.position.set(SHELF_WIDTH / 2 - sideW / 2, -0.04, 0);
  group.add(rightSide);

  const innerLeft = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  innerLeft.scale.set(0.025, SHELF_HEIGHT - 0.14, SHELF_DEPTH - 0.04);
  innerLeft.position.set(-innerW / 2 + 0.012, -0.04, -0.01);
  group.add(innerLeft);

  const innerRight = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  innerRight.scale.set(0.025, SHELF_HEIGHT - 0.14, SHELF_DEPTH - 0.04);
  innerRight.position.set(innerW / 2 - 0.012, -0.04, -0.01);
  group.add(innerRight);

  const frieze = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  frieze.scale.set(innerW + 0.02, 0.12, SHELF_DEPTH + 0.02);
  frieze.position.set(0, SHELF_HEIGHT / 2 - 0.08, 0.01);
  group.add(frieze);

  const crownMid = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  crownMid.scale.set(SHELF_WIDTH + 0.08, 0.055, SHELF_DEPTH + 0.08);
  crownMid.position.set(0, SHELF_HEIGHT / 2 - 0.005, 0.03);
  group.add(crownMid);

  const crownTop = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  crownTop.scale.set(SHELF_WIDTH + 0.16, 0.045, SHELF_DEPTH + 0.14);
  crownTop.position.set(0, SHELF_HEIGHT / 2 + 0.042, 0.05);
  group.add(crownTop);

  const shelfLevels = [
    { y: 0.16, plaque: shelf.plaqueTop },
    { y: -0.56, plaque: shelf.plaqueBottom },
  ];

  for (const level of shelfLevels) {
    const board = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
    board.scale.set(innerW, 0.052, SHELF_DEPTH - 0.04);
    board.position.set(0, level.y, -0.01);
    group.add(board);

    const lip = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
    lip.scale.set(innerW, 0.058, 0.022);
    lip.position.set(0, level.y - 0.002, SHELF_DEPTH / 2 - 0.02);
    group.add(lip);

    const plaqueTex = trackTex(createPlaqueTexture(level.plaque, maxAnisotropy));
    const plaqueMat = trackMat(new THREE.MeshLambertMaterial({ map: plaqueTex }));
    const plaqueMesh = new THREE.Mesh(SHARED_UNIT_BOX, plaqueMat);
    plaqueMesh.scale.set(0.32, 0.038, 0.008);
    plaqueMesh.position.set(-innerW / 2 + 0.25, level.y - 0.002, SHELF_DEPTH / 2 - 0.006);
    group.add(plaqueMesh);
  }

  const basePlinth = new THREE.Mesh(SHARED_UNIT_BOX, darkTrimMat);
  basePlinth.scale.set(SHELF_WIDTH + 0.04, 0.16, SHELF_DEPTH + 0.02);
  basePlinth.position.set(0, -SHELF_HEIGHT / 2 - 0.02, 0.01);
  group.add(basePlinth);

  const barY = SHELF_HEIGHT / 2 + 0.08;
  const barZ = SHELF_DEPTH / 2 + 0.12;

  const lampTube = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.018, 0.018, 1.38, 12)),
    brassMat,
  );
  lampTube.rotation.z = Math.PI / 2;
  lampTube.position.set(0, barY, barZ);
  group.add(lampTube);

  const lampDiffuser = new THREE.Mesh(SHARED_UNIT_BOX, bulbMaterial);
  lampDiffuser.scale.set(1.30, 0.014, 0.022);
  lampDiffuser.position.set(0, barY - 0.014, barZ);
  group.add(lampDiffuser);

  const armGeom = trackGeom(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 8));
  for (const armX of [-0.46, 0.46]) {
    const arm = new THREE.Mesh(armGeom, brassMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(armX, barY + 0.005, barZ - 0.09);
    group.add(arm);
  }

  const barLight = new THREE.SpotLight(0xffe0a6, 5.2, 4.8, Math.PI / 2.6, 0.85, 1.35);
  barLight.position.set(0, barY - 0.03, barZ + 0.06);
  const target = new THREE.Object3D();
  target.position.set(0, -0.22, -0.05);
  group.add(target);
  barLight.target = target;
  barLight.castShadow = false;
  group.add(barLight);

  const fillLight = new THREE.PointLight(0xffcf87, 1.2, 3.2, 1.8);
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
      const spineTex = trackTex(createSpineTexture(book, maxAnisotropy, true));

      const coverMat = trackMat(new THREE.MeshLambertMaterial({ map: coverTex }));
      const spineMat = trackMat(new THREE.MeshLambertMaterial({ map: spineTex }));

      const materials = [coverMat, spineMat, pagesMat];

      const mesh = new THREE.Mesh(SHARED_BOOK_BOX, materials);
      mesh.scale.set(bookW, bookH, bookD);

      if (isFaceOut) {
        if (cursorX + bookW > maxX) return;
        const posX = cursorX + bookW / 2;
        const posY = row.boardY + bookH / 2;
        const posZ = -0.02;
        mesh.position.set(posX, posY, posZ);
        mesh.rotation.set(-0.045, 0.03, 0);
        cursorX += bookW + 0.065;
        mesh.userData = { type: "shelf-book", bookId: book.id, shelfIndex };
        group.add(mesh);

        const hitMesh = new THREE.Mesh(SHARED_UNIT_BOX, hitMat);
        hitMesh.scale.set(bookW, bookH, bookD + 0.04);
        hitMesh.position.set(posX, posY, posZ + 0.02);
        hitMesh.userData = { type: "shelf-book", bookId: book.id, shelfIndex };
        group.add(hitMesh);

        bookRigs.push({
          book,
          shelfIndex,
          mesh,
          hitMesh,
          isFaceOut: true,
          baseX: posX,
          baseY: posY,
          baseZ: posZ,
          baseRotY: 0.03,
          baseRotX: -0.045,
          pullSpring: new SpringValue(0, 300, 28),
          liftSpring: new SpringValue(0, 280, 26),
          rotYSpring: new SpringValue(0.03, 280, 26),
          rotXSpring: new SpringValue(-0.045, 280, 26),
        });
      } else {
        if (cursorX + bookD > maxX) return;
        const posX = cursorX + bookD / 2;
        const posY = row.boardY + bookH / 2;
        const posZ = -0.035 + ((idx % 3) - 1) * 0.012;
        mesh.position.set(posX, posY, posZ);
        mesh.rotation.set(0, Math.PI / 2, 0);
        cursorX += bookD + 0.008;
        if (idx === 4) cursorX += 0.055;
        mesh.userData = { type: "shelf-book", bookId: book.id, shelfIndex };
        group.add(mesh);

        const hitMesh = new THREE.Mesh(SHARED_UNIT_BOX, hitMat);
        hitMesh.scale.set(bookD + 0.006, bookH, bookW);
        hitMesh.position.set(posX, posY, posZ + 0.02);
        hitMesh.userData = { type: "shelf-book", bookId: book.id, shelfIndex };
        group.add(hitMesh);

        bookRigs.push({
          book,
          shelfIndex,
          mesh,
          hitMesh,
          isFaceOut: false,
          baseX: posX,
          baseY: posY,
          baseZ: posZ,
          baseRotY: Math.PI / 2,
          baseRotX: 0,
          pullSpring: new SpringValue(0, 330, 28),
          liftSpring: new SpringValue(0, 290, 26),
          rotYSpring: new SpringValue(Math.PI / 2, 300, 26),
          rotXSpring: new SpringValue(0, 280, 26),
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
