import * as THREE from "three";
import type { BookItem } from "../types/library";
import { SpringValue } from "./spring";
import {
  createFallbackCoverTexture,
  createSpineTexture,
  type WoodTextures,
} from "./textures";

export interface DeskBookRig {
  book: BookItem;
  index: number;
  mesh: THREE.Mesh;
  xSpring: SpringValue;
  zSpring: SpringValue;
  rotYSpring: SpringValue;
  ySpring: SpringValue;
  width: number;
  height: number;
  depth: number;
}

export interface DeskStage {
  group: THREE.Group;
  lampLight: THREE.SpotLight;
  lampGlow: THREE.PointLight;
  shadeMat: THREE.MeshStandardMaterial;
  lampHitMeshes: THREE.Object3D[];
  bookRigs: DeskBookRig[];
  setBooks: (books: BookItem[], activeIndex: number) => void;
  setActiveIndex: (activeIndex: number, instant?: boolean) => void;
  setHoveredBookId: (bookId: number | null) => void;
  update: (dt: number, pointerX: number, pointerY: number) => void;
  dispose: () => void;
}

export const DESK_STAGE_Y = -3.35;

const WINDOW_LEFT = 2;
const WINDOW_RIGHT = 5;

export function createDeskStage(
  wood: WoodTextures,
  getCoverTexture: (book: BookItem) => THREE.Texture,
  maxAnisotropy: number,
): DeskStage {
  const group = new THREE.Group();
  group.position.set(0, DESK_STAGE_Y, 0);

  const surfaceMat = new THREE.MeshStandardMaterial({
    color: 0xe6decb,
    roughness: 0.74,
    metalness: 0.01,
  });

  const surface = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.09, 2.2), surfaceMat);
  surface.position.set(0, -0.345, 0.15);
  surface.receiveShadow = true;
  group.add(surface);

  const deskEdge = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.055, 0.04),
    new THREE.MeshStandardMaterial({
      map: wood.oakMap,
      roughness: 0.62,
      metalness: 0.05,
    }),
  );
  deskEdge.position.set(0, -0.35, 1.24);
  group.add(deskEdge);

  const pagesMat = new THREE.MeshStandardMaterial({
    map: wood.pagesMap,
    roughness: 0.88,
    metalness: 0,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc8a458,
    roughness: 0.24,
    metalness: 0.88,
  });

  const darkBrassMat = new THREE.MeshStandardMaterial({
    color: 0x8d6e34,
    roughness: 0.36,
    metalness: 0.82,
  });

  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0x0b4b44,
    emissive: 0x0e4f47,
    emissiveIntensity: 0.32,
    roughness: 0.16,
    metalness: 0.16,
    side: THREE.FrontSide,
  });

  const shadeInnerMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffd788,
    emissiveIntensity: 1.45,
    roughness: 0.4,
    side: THREE.BackSide,
  });

  const lampGroup = new THREE.Group();
  lampGroup.position.set(0.79, -0.30, 0.12);
  lampGroup.rotation.y = -0.24;
  lampGroup.scale.setScalar(0.84);
  group.add(lampGroup);

  const lampHitMeshes: THREE.Object3D[] = [];
  const registerLampPart = (mesh: THREE.Mesh) => {
    mesh.userData = { type: "desk-lamp" };
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    lampGroup.add(mesh);
    lampHitMeshes.push(mesh);
  };

  const baseBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.024, 32), brassMat);
  baseBottom.position.set(0, 0.012, 0);
  registerLampPart(baseBottom);

  const baseStep = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.108, 0.022, 32), darkBrassMat);
  baseStep.position.set(0, 0.034, 0);
  registerLampPart(baseStep);

  const stemLower = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.24, 20), brassMat);
  stemLower.position.set(0, 0.16, 0);
  registerLampPart(stemLower);

  const stemKnop = new THREE.Mesh(new THREE.SphereGeometry(0.028, 20, 16), brassMat);
  stemKnop.position.set(0, 0.285, 0);
  registerLampPart(stemKnop);

  const stemUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.24, 20), brassMat);
  stemUpper.position.set(0, 0.41, 0);
  registerLampPart(stemUpper);

  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.016, 0.018), darkBrassMat);
  yoke.position.set(0, 0.525, 0);
  registerLampPart(yoke);

  const shadeGeom = new THREE.CylinderGeometry(0.072, 0.098, 0.38, 32, 1, true, -Math.PI * 0.62, Math.PI * 1.24);
  const shade = new THREE.Mesh(shadeGeom, shadeMat);
  shade.rotation.z = Math.PI / 2;
  shade.rotation.x = 0.20;
  shade.position.set(0, 0.52, 0.02);
  registerLampPart(shade);

  const shadeInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.094, 0.372, 32, 1, true, -Math.PI * 0.62, Math.PI * 1.24),
    shadeInnerMat,
  );
  shadeInner.rotation.z = Math.PI / 2;
  shadeInner.rotation.x = 0.20;
  shadeInner.position.set(0, 0.52, 0.02);
  lampGroup.add(shadeInner);

  for (const capX of [-0.19, 0.19]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 16), brassMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(capX, 0.52, 0.02);
    registerLampPart(cap);
  }

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff2cc }),
  );
  bulb.position.set(0, 0.49, 0.02);
  lampGroup.add(bulb);

  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.15, 8), brassMat);
  chain.position.set(-0.095, 0.42, 0.025);
  registerLampPart(chain);

  const pullBead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 10), brassMat);
  pullBead.position.set(-0.095, 0.34, 0.025);
  registerLampPart(pullBead);

  const bookendGroup = new THREE.Group();
  const bookendVertical = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.21, 0.17), darkBrassMat);
  bookendVertical.position.set(0.007, 0.105, 0);
  bookendVertical.castShadow = true;
  bookendVertical.receiveShadow = true;
  bookendGroup.add(bookendVertical);
  const bookendBase = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.17), darkBrassMat);
  bookendBase.position.set(0.055, 0.005, 0);
  bookendBase.receiveShadow = true;
  bookendGroup.add(bookendBase);
  bookendGroup.position.set(0.45, -0.30, -0.04);
  group.add(bookendGroup);

  const bookendXSpring = new SpringValue(0.45, 145, 22);

  const lampLight = new THREE.SpotLight(0xffdca0, 4.8, 4.2, Math.PI / 2.1, 0.88, 1.45);
  lampLight.position.set(0.75, 0.16, 0.18);
  const lampTarget = new THREE.Object3D();
  lampTarget.position.set(0.04, -0.32, 0.02);
  group.add(lampTarget);
  lampLight.target = lampTarget;
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.bias = -0.0008;
  group.add(lampLight);

  const lampGlow = new THREE.PointLight(0xffd088, 1.25, 2.6, 1.9);
  lampGlow.position.set(0.72, 0.12, 0.16);
  group.add(lampGlow);

  const booksContainer = new THREE.Group();
  group.add(booksContainer);

  let allBooks: BookItem[] = [];
  let bookRigs: DeskBookRig[] = [];
  let currentActive = 0;
  let hoveredBookId: number | null = null;
  const spineCache = new Map<number, THREE.CanvasTexture>();

  function disposeRigs() {
    for (const rig of bookRigs) {
      rig.mesh.geometry.dispose();
      const mats = Array.isArray(rig.mesh.material) ? rig.mesh.material : [rig.mesh.material];
      for (const m of mats) {
        if (m !== pagesMat) m.dispose();
      }
      booksContainer.remove(rig.mesh);
    }
    bookRigs = [];
  }

  function buildWindow(activeIndex: number, instant = false) {
    currentActive = Math.max(0, Math.min(activeIndex, Math.max(0, allBooks.length - 1)));
    const start = Math.max(0, currentActive - WINDOW_LEFT);
    const end = Math.min(allBooks.length - 1, currentActive + WINDOW_RIGHT);

    const existingByIndex = new Map<number, DeskBookRig>();
    for (const rig of bookRigs) {
      if (rig.index >= start && rig.index <= end) {
        existingByIndex.set(rig.index, rig);
      } else {
        rig.mesh.geometry.dispose();
        const mats = Array.isArray(rig.mesh.material) ? rig.mesh.material : [rig.mesh.material];
        for (const m of mats) {
          if (m !== pagesMat) m.dispose();
        }
        booksContainer.remove(rig.mesh);
      }
    }

    const nextRigs: DeskBookRig[] = [];
    for (let i = start; i <= end; i++) {
      const existing = existingByIndex.get(i);
      if (existing) {
        nextRigs.push(existing);
        continue;
      }

      const book = allBooks[i];
      const height = book.height * 1.96;
      const width = height * 0.68;
      const depth = Math.max(book.thickness * 1.72, 0.056);

      const coverTex = book.cover ? getCoverTexture(book) : createFallbackCoverTexture(book, maxAnisotropy);
      let spineTex = spineCache.get(book.id);
      if (!spineTex) {
        spineTex = createSpineTexture(book, maxAnisotropy);
        spineCache.set(book.id, spineTex);
        if (spineCache.size > 48) {
          const firstKey = spineCache.keys().next().value;
          if (firstKey !== undefined) {
            spineCache.get(firstKey)?.dispose();
            spineCache.delete(firstKey);
          }
        }
      }
      const backColor = new THREE.Color(book.spineColor || "#244340").multiplyScalar(0.84);

      const materials = [
        pagesMat,
        new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.78, metalness: 0.01 }),
        pagesMat,
        pagesMat,
        new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.48, metalness: 0.02 }),
        new THREE.MeshStandardMaterial({ color: backColor, roughness: 0.68, metalness: 0.01 }),
      ];

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.y = -0.30 + height / 2;
      mesh.userData = { type: "desk-book", bookId: book.id, index: i };
      booksContainer.add(mesh);

      const spawnX = i < currentActive ? -0.95 : 0.75;
      nextRigs.push({
        book,
        index: i,
        mesh,
        xSpring: new SpringValue(spawnX, 145, 22),
        zSpring: new SpringValue(-0.04, 155, 23),
        rotYSpring: new SpringValue(Math.PI / 2, 130, 21),
        ySpring: new SpringValue(-0.30 + height / 2, 180, 24),
        width,
        height,
        depth,
      });
    }

    bookRigs = nextRigs;
    layoutTargets(instant);
  }

  function layoutTargets(instant = false) {
    const activeRig = bookRigs.find((r) => r.index === currentActive);
    if (!activeRig) return;

    const activeCenterX = -0.34;
    const activeHalfW = activeRig.width / 2;

    const leftRigs = bookRigs
      .filter((r) => r.index < currentActive)
      .sort((a, b) => b.index - a.index);

    let leftCursor = activeCenterX - activeHalfW - 0.024;
    for (const rig of leftRigs) {
      const tx = leftCursor - rig.depth / 2;
      leftCursor -= rig.depth + 0.006;
      const tz = -0.05;
      const tr = Math.PI / 2;
      if (instant) {
        rig.xSpring.snap(tx);
        rig.zSpring.snap(tz);
        rig.rotYSpring.snap(tr);
      } else {
        rig.xSpring.setTarget(tx);
        rig.zSpring.setTarget(tz);
        rig.rotYSpring.setTarget(tr);
      }
    }

    if (instant) {
      activeRig.xSpring.snap(activeCenterX);
      activeRig.zSpring.snap(0.055);
      activeRig.rotYSpring.snap(0.06);
    } else {
      activeRig.xSpring.setTarget(activeCenterX);
      activeRig.zSpring.setTarget(0.055);
      activeRig.rotYSpring.setTarget(0.06);
    }

    const rightRigs = bookRigs
      .filter((r) => r.index > currentActive)
      .sort((a, b) => a.index - b.index);

    let rightCursor = activeCenterX + activeHalfW + 0.026;
    for (const rig of rightRigs) {
      const tx = rightCursor + rig.depth / 2;
      rightCursor += rig.depth + 0.006;
      const tz = -0.04;
      const tr = Math.PI / 2;
      if (instant) {
        rig.xSpring.snap(tx);
        rig.zSpring.snap(tz);
        rig.rotYSpring.snap(tr);
      } else {
        rig.xSpring.setTarget(tx);
        rig.zSpring.setTarget(tz);
        rig.rotYSpring.setTarget(tr);
      }
    }

    const bookendX = Math.min(rightCursor + 0.01, 0.56);
    bookendGroup.visible = rightRigs.length > 0;
    if (instant) {
      bookendXSpring.snap(bookendX);
    } else {
      bookendXSpring.setTarget(bookendX);
    }
  }

  function setBooks(books: BookItem[], activeIndex: number) {
    disposeRigs();
    allBooks = books;
    buildWindow(activeIndex, true);
  }

  function setActiveIndex(activeIndex: number, instant = false) {
    buildWindow(activeIndex, instant);
  }

  function setHoveredBookId(bookId: number | null) {
    hoveredBookId = bookId;
  }

  function update(dt: number, pointerX: number, pointerY: number) {
    bookendGroup.position.x = bookendXSpring.step(dt);
    for (const rig of bookRigs) {
      const isActive = rig.index === currentActive;
      const isHovered = rig.book.id === hoveredBookId;

      const baseZ = isActive ? 0.06 : rig.index < currentActive ? -0.05 : -0.04;
      const hoverZ = !isActive && isHovered ? 0.075 : 0;
      rig.zSpring.setTarget(baseZ + hoverZ);

      const baseRot = isActive ? 0.06 + pointerX * 0.08 : Math.PI / 2;
      rig.rotYSpring.setTarget(baseRot);

      const baseY = -0.30 + rig.height / 2 + (isActive && isHovered ? 0.012 : 0);
      rig.ySpring.setTarget(baseY);

      rig.mesh.position.x = rig.xSpring.step(dt);
      rig.mesh.position.y = rig.ySpring.step(dt);
      rig.mesh.position.z = rig.zSpring.step(dt);
      rig.mesh.rotation.y = rig.rotYSpring.step(dt);
      rig.mesh.rotation.x = isActive ? -0.025 + pointerY * 0.04 : 0;
    }
  }

  function dispose() {
    disposeRigs();
    for (const tex of spineCache.values()) tex.dispose();
    spineCache.clear();
  }

  return {
    group,
    lampLight,
    lampGlow,
    shadeMat,
    lampHitMeshes,
    get bookRigs() {
      return bookRigs;
    },
    setBooks,
    setActiveIndex,
    setHoveredBookId,
    update,
    dispose,
  };
}
