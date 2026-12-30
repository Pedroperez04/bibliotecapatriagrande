import * as THREE from "three";
import type { BookItem, ShelfDefinition } from "../types/library";
import type { DeviceProfile } from "./deviceProfile";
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
  profileKey: string;
  group: THREE.Group;
  barLight: THREE.SpotLight;
  fillLight: THREE.PointLight;
  bulbMaterial: THREE.MeshBasicMaterial;
  bookRigs: ShelfBookRig[];
  dispose: () => void;
}

export const SHELF_HEIGHT = 1.94;
export const SHELF_DEPTH = 0.44;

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
  profile: DeviceProfile,
  wood: WoodTextures,
  getCoverTexture: (book: BookItem) => THREE.Texture,
  maxAnisotropy: number,
): BookcaseRig {
  const shelfW = profile.shelfWidth;
  const group = new THREE.Group();
  group.position.set(shelfIndex * profile.shelfSpacing, 0, 0);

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

  const sideW = profile.kind === "mobile" ? 0.085 : 0.11;
  const innerW = shelfW - sideW * 2;

  const backPanel = new THREE.Mesh(SHARED_UNIT_BOX, backMat);
  backPanel.scale.set(innerW + 0.04, SHELF_HEIGHT - 0.14, 0.03);
  backPanel.position.set(0, -0.04, -SHELF_DEPTH / 2 + 0.02);
  group.add(backPanel);

  const leftSide = new THREE.Mesh(SHARED_UNIT_BOX, darkTrimMat);
  leftSide.scale.set(sideW, SHELF_HEIGHT - 0.08, SHELF_DEPTH);
  leftSide.position.set(-shelfW / 2 + sideW / 2, -0.04, 0);
  group.add(leftSide);

  const rightSide = new THREE.Mesh(SHARED_UNIT_BOX, darkTrimMat);
  rightSide.scale.set(sideW, SHELF_HEIGHT - 0.08, SHELF_DEPTH);
  rightSide.position.set(shelfW / 2 - sideW / 2, -0.04, 0);
  group.add(rightSide);

  const innerLeft = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  innerLeft.scale.set(0.024, SHELF_HEIGHT - 0.14, SHELF_DEPTH - 0.04);
  innerLeft.position.set(-innerW / 2 + 0.012, -0.04, -0.01);
  group.add(innerLeft);

  const innerRight = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  innerRight.scale.set(0.024, SHELF_HEIGHT - 0.14, SHELF_DEPTH - 0.04);
  innerRight.position.set(innerW / 2 - 0.012, -0.04, -0.01);
  group.add(innerRight);

  const frieze = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  frieze.scale.set(innerW + 0.02, 0.12, SHELF_DEPTH + 0.02);
  frieze.position.set(0, SHELF_HEIGHT / 2 - 0.08, 0.01);
  group.add(frieze);

  const crownMid = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  crownMid.scale.set(shelfW + 0.07, 0.055, SHELF_DEPTH + 0.08);
  crownMid.position.set(0, SHELF_HEIGHT / 2 - 0.005, 0.03);
  group.add(crownMid);

  const crownTop = new THREE.Mesh(SHARED_UNIT_BOX, oakMat);
  crownTop.scale.set(shelfW + 0.14, 0.045, SHELF_DEPTH + 0.14);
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
    const plaqueW = profile.kind === "mobile" ? 0.28 : 0.32;
    plaqueMesh.scale.set(plaqueW, 0.038, 0.008);
    plaqueMesh.position.set(-innerW / 2 + plaqueW / 2 + 0.08, level.y - 0.002, SHELF_DEPTH / 2 - 0.006);
    group.add(plaqueMesh);
  }

  const basePlinth = new THREE.Mesh(SHARED_UNIT_BOX, darkTrimMat);
  basePlinth.scale.set(shelfW + 0.04, 0.16, SHELF_DEPTH + 0.02);
  basePlinth.position.set(0, -SHELF_HEIGHT / 2 - 0.02, 0.01);
  group.add(basePlinth);

  const barY = SHELF_HEIGHT / 2 + 0.08;
  const barZ = SHELF_DEPTH / 2 + 0.12;
  const barLen = shelfW * 0.56;

  const lampTube = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.018, 0.018, barLen, 12)),
    brassMat,
  );
  lampTube.rotation.z = Math.PI / 2;
  lampTube.position.set(0, barY, barZ);
  group.add(lampTube);

  const lampDiffuser = new THREE.Mesh(SHARED_UNIT_BOX, bulbMaterial);
  lampDiffuser.scale.set(barLen - 0.06, 0.014, 0.022);
  lampDiffuser.position.set(0, barY - 0.014, barZ);
  group.add(lampDiffuser);

  const armGeom = trackGeom(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 8));
  const armOffset = barLen * 0.34;
  for (const armX of [-armOffset, armOffset]) {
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
  const start = page * profile.booksPerPage;
  const visibleSlice = books.slice(start, start + profile.booksPerPage);
  const perRow = Math.ceil(profile.booksPerPage / 2);
  const topFaces =
    profile.kind === "mobile"
      ? new Set([0])
      : profile.kind === "tablet"
        ? new Set([0, 5])
        : new Set([0, 6]);
  const bottomFaces =
    profile.kind === "mobile"
      ? new Set([3])
      : profile.kind === "tablet"
        ? new Set([0, 4])
        : new Set([0, 5]);

  const rows = [
    { items: visibleSlice.slice(0, perRow), boardY: 0.16 + 0.026, faceIndices: topFaces },
    { items: visibleSlice.slice(perRow, perRow * 2), boardY: -0.56 + 0.026, faceIndices: bottomFaces },
  ];

  const isMobile = profile.kind === "mobile";
  const heightMult = isMobile ? 1.54 : 1.46;
  const minSpineDepth = isMobile ? 0.088 : profile.kind === "tablet" ? 0.056 : 0.044;
  const spineGap = isMobile ? 0.018 : 0.008;
  const faceGap = isMobile ? 0.075 : 0.065;

  rows.forEach((row) => {
    const planned = row.items.map((book, idx) => {
      const isFaceOut = row.faceIndices.has(idx);
      const bookH = book.height * heightMult;
      const bookW = bookH * 0.67;
      const bookD = Math.max(book.thickness * (isMobile ? 2.15 : 1.48), minSpineDepth);
      return { book, idx, isFaceOut, bookH, bookW, bookD };
    });

    const maxSpan = innerW - (isMobile ? 0.16 : 0.21);
    const fitting: typeof planned = [];
    let usedW = 0;
    for (const item of planned) {
      const slotW = item.isFaceOut ? item.bookW + faceGap : item.bookD + spineGap;
      if (usedW + slotW > maxSpan) break;
      fitting.push(item);
      usedW += slotW;
    }

    let cursorX = isMobile ? -usedW / 2 : -innerW / 2 + 0.11;

    fitting.forEach(({ book, idx, isFaceOut, bookH, bookW, bookD }) => {
      const coverTex = book.cover ? getCoverTexture(book) : trackTex(createFallbackCoverTexture(book, maxAnisotropy));
      const spineTex = trackTex(createSpineTexture(book, maxAnisotropy, !isMobile));

      const coverMat = trackMat(new THREE.MeshLambertMaterial({ map: coverTex }));
      const spineMat = trackMat(new THREE.MeshLambertMaterial({ map: spineTex }));

      const materials = [coverMat, spineMat, pagesMat];

      const mesh = new THREE.Mesh(SHARED_BOOK_BOX, materials);
      mesh.scale.set(bookW, bookH, bookD);

      if (isFaceOut) {
        const posX = cursorX + bookW / 2;
        const posY = row.boardY + bookH / 2;
        const posZ = -0.02;
        mesh.position.set(posX, posY, posZ);
        mesh.rotation.set(-0.045, 0.03, 0);
        cursorX += bookW + faceGap;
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
        const posX = cursorX + bookD / 2;
        const posY = row.boardY + bookH / 2;
        const posZ = -0.035 + ((idx % 3) - 1) * 0.012;
        mesh.position.set(posX, posY, posZ);
        mesh.rotation.set(0, Math.PI / 2, 0);
        cursorX += bookD + spineGap;
        if (!isMobile && idx === 4) cursorX += 0.055;
        mesh.userData = { type: "shelf-book", bookId: book.id, shelfIndex };
        group.add(mesh);

        const hitMesh = new THREE.Mesh(SHARED_UNIT_BOX, hitMat);
        hitMesh.scale.set(bookD + (isMobile ? 0.02 : 0.006), bookH, bookW);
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
    profileKey: profile.kind,
    group,
    barLight,
    fillLight,
    bulbMaterial,
    bookRigs,
    dispose,
  };
}
