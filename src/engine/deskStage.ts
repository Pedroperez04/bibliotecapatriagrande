import * as THREE from "three";
import type { BookItem } from "../types/library";
import type { DeviceKind } from "./deviceProfile";
import { createBookBoxGeometry } from "./bookcase";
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
  hitMesh: THREE.Mesh;
  shadowPlane: THREE.Mesh;
  restX: number;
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
  setDeviceKind: (kind: DeviceKind) => void;
  setBooks: (books: BookItem[], activeIndex: number) => void;
  setActiveIndex: (activeIndex: number, instant?: boolean) => void;
  setHoveredBookId: (bookId: number | null) => void;
  update: (dt: number, pointerX: number, pointerY: number) => void;
  dispose: () => void;
}

export const DESK_STAGE_Y = -3.35;

const SHARED_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const SHARED_BOOK_BOX = createBookBoxGeometry();
const SHARED_SHADOW_PLANE = new THREE.PlaneGeometry(1, 1);

export function createDeskStage(
  wood: WoodTextures,
  getCoverTexture: (book: BookItem) => THREE.Texture,
  maxAnisotropy: number,
): DeskStage {
  const group = new THREE.Group();
  group.position.set(0, DESK_STAGE_Y, 0);

  let deviceKind: DeviceKind = "desktop";

  const surfaceMat = new THREE.MeshLambertMaterial({ color: 0xe6decb });
  const surface = new THREE.Mesh(SHARED_UNIT_BOX, surfaceMat);
  surface.scale.set(7.2, 0.09, 2.2);
  surface.position.set(0, -0.345, 0.15);
  group.add(surface);

  const deskEdge = new THREE.Mesh(SHARED_UNIT_BOX, new THREE.MeshLambertMaterial({ map: wood.oakMap }));
  deskEdge.scale.set(7.2, 0.055, 0.04);
  deskEdge.position.set(0, -0.35, 1.24);
  group.add(deskEdge);

  const pagesMat = new THREE.MeshLambertMaterial({ map: wood.pagesMap });
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: wood.shadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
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

  const shadeInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffe8b0,
    side: THREE.BackSide,
  });

  const lampGroup = new THREE.Group();
  lampGroup.position.set(0.79, -0.30, 0.12);
  lampGroup.rotation.y = -0.24;
  lampGroup.scale.setScalar(0.84);
  group.add(lampGroup);

  const lampShadow = new THREE.Mesh(SHARED_SHADOW_PLANE, contactShadowMat);
  lampShadow.rotation.x = -Math.PI / 2;
  lampShadow.scale.set(0.42, 0.36, 1);
  lampShadow.position.set(0.79, -0.298, 0.12);
  group.add(lampShadow);

  const lampHitMeshes: THREE.Object3D[] = [];
  const registerLampPart = (mesh: THREE.Mesh) => {
    mesh.userData = { type: "desk-lamp" };
    lampGroup.add(mesh);
    lampHitMeshes.push(mesh);
  };

  const baseBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.024, 24), brassMat);
  baseBottom.position.set(0, 0.012, 0);
  registerLampPart(baseBottom);

  const baseStep = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.108, 0.022, 24), darkBrassMat);
  baseStep.position.set(0, 0.034, 0);
  registerLampPart(baseStep);

  const stemLower = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.24, 14), brassMat);
  stemLower.position.set(0, 0.16, 0);
  registerLampPart(stemLower);

  const stemKnop = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), brassMat);
  stemKnop.position.set(0, 0.285, 0);
  registerLampPart(stemKnop);

  const stemUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.24, 14), brassMat);
  stemUpper.position.set(0, 0.41, 0);
  registerLampPart(stemUpper);

  const yoke = new THREE.Mesh(SHARED_UNIT_BOX, darkBrassMat);
  yoke.scale.set(0.38, 0.016, 0.018);
  yoke.position.set(0, 0.525, 0);
  registerLampPart(yoke);

  const shadeGeom = new THREE.CylinderGeometry(0.072, 0.098, 0.38, 24, 1, true, -Math.PI * 0.62, Math.PI * 1.24);
  const shade = new THREE.Mesh(shadeGeom, shadeMat);
  shade.rotation.z = Math.PI / 2;
  shade.rotation.x = 0.20;
  shade.position.set(0, 0.52, 0.02);
  registerLampPart(shade);

  const shadeInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.094, 0.372, 24, 1, true, -Math.PI * 0.62, Math.PI * 1.24),
    shadeInnerMat,
  );
  shadeInner.rotation.z = Math.PI / 2;
  shadeInner.rotation.x = 0.20;
  shadeInner.position.set(0, 0.52, 0.02);
  lampGroup.add(shadeInner);

  const capGeom = new THREE.CylinderGeometry(0.022, 0.022, 0.018, 12);
  for (const capX of [-0.19, 0.19]) {
    const cap = new THREE.Mesh(capGeom, brassMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(capX, 0.52, 0.02);
    registerLampPart(cap);
  }

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff2cc }),
  );
  bulb.position.set(0, 0.49, 0.02);
  lampGroup.add(bulb);

  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.15, 6), brassMat);
  chain.position.set(-0.095, 0.42, 0.025);
  registerLampPart(chain);

  const pullBead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), brassMat);
  pullBead.position.set(-0.095, 0.34, 0.025);
  registerLampPart(pullBead);

  const bookendGroup = new THREE.Group();
  const bookendVertical = new THREE.Mesh(SHARED_UNIT_BOX, darkBrassMat);
  bookendVertical.scale.set(0.014, 0.21, 0.17);
  bookendVertical.position.set(0.007, 0.105, 0);
  bookendGroup.add(bookendVertical);
  const bookendBase = new THREE.Mesh(SHARED_UNIT_BOX, darkBrassMat);
  bookendBase.scale.set(0.11, 0.01, 0.17);
  bookendBase.position.set(0.055, 0.005, 0);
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
  lampLight.castShadow = false;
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

  function getWindowBounds() {
    if (deviceKind === "mobile") return { left: 1, right: 2, activeCenterX: 0 };
    if (deviceKind === "tablet") return { left: 1, right: 3, activeCenterX: -0.22 };
    return { left: 2, right: 5, activeCenterX: -0.34 };
  }

  function applyLampLayout() {
    if (deviceKind === "mobile") {
      lampGroup.visible = false;
      lampShadow.visible = false;
      lampLight.position.set(0.0, 0.62, 0.72);
      lampGlow.position.set(0.0, 0.55, 0.68);
    } else if (deviceKind === "tablet") {
      lampGroup.visible = true;
      lampShadow.visible = true;
      lampGroup.position.set(0.62, -0.30, 0.12);
      lampGroup.scale.setScalar(0.78);
      lampShadow.position.set(0.62, -0.298, 0.12);
      lampLight.position.set(0.58, 0.16, 0.18);
      lampGlow.position.set(0.56, 0.12, 0.16);
    } else {
      lampGroup.visible = true;
      lampShadow.visible = true;
      lampGroup.position.set(0.79, -0.30, 0.12);
      lampGroup.scale.setScalar(0.84);
      lampShadow.position.set(0.79, -0.298, 0.12);
      lampLight.position.set(0.75, 0.16, 0.18);
      lampGlow.position.set(0.72, 0.12, 0.16);
    }
  }

  function disposeRig(rig: DeskBookRig) {
    const mats = Array.isArray(rig.mesh.material) ? rig.mesh.material : [rig.mesh.material];
    for (const m of mats) {
      if (m !== pagesMat) m.dispose();
    }
    booksContainer.remove(rig.mesh);
    booksContainer.remove(rig.hitMesh);
    booksContainer.remove(rig.shadowPlane);
  }

  function disposeRigs() {
    for (const rig of bookRigs) disposeRig(rig);
    bookRigs = [];
  }

  function buildWindow(activeIndex: number, instant = false) {
    const bounds = getWindowBounds();
    currentActive = Math.max(0, Math.min(activeIndex, Math.max(0, allBooks.length - 1)));
    const start = Math.max(0, currentActive - bounds.left);
    const end = Math.min(allBooks.length - 1, currentActive + bounds.right);

    const existingByIndex = new Map<number, DeskBookRig>();
    for (const rig of bookRigs) {
      if (rig.index >= start && rig.index <= end) {
        existingByIndex.set(rig.index, rig);
      } else {
        disposeRig(rig);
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
      const depth = Math.max(book.thickness * (deviceKind === "mobile" ? 2.15 : 1.72), deviceKind === "mobile" ? 0.072 : 0.056);

      const coverTex = book.cover ? getCoverTexture(book) : createFallbackCoverTexture(book, maxAnisotropy);
      let spineTex = spineCache.get(book.id);
      if (!spineTex) {
        spineTex = createSpineTexture(book, maxAnisotropy, false);
        spineCache.set(book.id, spineTex);
        if (spineCache.size > 40) {
          const firstKey = spineCache.keys().next().value;
          if (firstKey !== undefined) {
            spineCache.get(firstKey)?.dispose();
            spineCache.delete(firstKey);
          }
        }
      }

      const materials = [
        new THREE.MeshLambertMaterial({ map: coverTex }),
        new THREE.MeshLambertMaterial({ map: spineTex }),
        pagesMat,
      ];

      const mesh = new THREE.Mesh(SHARED_BOOK_BOX, materials);
      mesh.scale.set(width, height, depth);
      mesh.position.y = -0.30 + height / 2;
      mesh.userData = { type: "desk-book", bookId: book.id, index: i };
      booksContainer.add(mesh);

      const hitMesh = new THREE.Mesh(SHARED_UNIT_BOX, hitMat);
      hitMesh.position.y = -0.30 + height / 2;
      hitMesh.userData = { type: "desk-book", bookId: book.id, index: i };
      booksContainer.add(hitMesh);

      const shadowPlane = new THREE.Mesh(SHARED_SHADOW_PLANE, contactShadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.set(0, -0.298, 0);
      booksContainer.add(shadowPlane);

      const spawnX = i < currentActive ? -0.95 : 0.75;
      nextRigs.push({
        book,
        index: i,
        mesh,
        hitMesh,
        shadowPlane,
        restX: spawnX,
        xSpring: new SpringValue(spawnX, 180, 24),
        zSpring: new SpringValue(-0.04, 310, 28),
        rotYSpring: new SpringValue(Math.PI / 2, 280, 26),
        ySpring: new SpringValue(-0.30 + height / 2, 280, 26),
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

    const { activeCenterX } = getWindowBounds();
    const activeHalfW = activeRig.width / 2;
    const isMobile = deviceKind === "mobile";
    const spineGap = isMobile ? 0.016 : 0.006;

    const leftRigs = bookRigs
      .filter((r) => r.index < currentActive)
      .sort((a, b) => b.index - a.index);

    let leftCursor = activeCenterX - activeHalfW - (isMobile ? 0.036 : 0.024);
    for (const rig of leftRigs) {
      const tx = leftCursor - rig.depth / 2;
      leftCursor -= rig.depth + spineGap;
      const tz = -0.05;
      const tr = Math.PI / 2;
      rig.restX = tx;
      rig.hitMesh.scale.set(rig.depth + (isMobile ? 0.03 : 0.006), rig.height, rig.width);
      rig.hitMesh.position.set(tx, -0.30 + rig.height / 2, tz + 0.02);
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

    activeRig.restX = activeCenterX;
    activeRig.hitMesh.scale.set(activeRig.width, activeRig.height, activeRig.depth + 0.04);
    activeRig.hitMesh.position.set(activeCenterX, -0.30 + activeRig.height / 2, 0.055);
    const activeRotY = isMobile ? 0.0 : 0.06;
    if (instant) {
      activeRig.xSpring.snap(activeCenterX);
      activeRig.zSpring.snap(0.055);
      activeRig.rotYSpring.snap(activeRotY);
    } else {
      activeRig.xSpring.setTarget(activeCenterX);
      activeRig.zSpring.setTarget(0.055);
      activeRig.rotYSpring.setTarget(activeRotY);
    }

    const rightRigs = bookRigs
      .filter((r) => r.index > currentActive)
      .sort((a, b) => a.index - b.index);

    let rightCursor = activeCenterX + activeHalfW + (isMobile ? 0.036 : 0.026);
    for (const rig of rightRigs) {
      const tx = rightCursor + rig.depth / 2;
      rightCursor += rig.depth + spineGap;
      const tz = -0.04;
      const tr = Math.PI / 2;
      rig.restX = tx;
      rig.hitMesh.scale.set(rig.depth + (isMobile ? 0.03 : 0.006), rig.height, rig.width);
      rig.hitMesh.position.set(tx, -0.30 + rig.height / 2, tz + 0.02);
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

    const bookendX = Math.min(rightCursor + 0.01, deviceKind === "tablet" ? 0.44 : 0.56);
    bookendGroup.visible = !isMobile && rightRigs.length > 0;
    if (instant) {
      bookendXSpring.snap(bookendX);
    } else {
      bookendXSpring.setTarget(bookendX);
    }
  }

  function setDeviceKind(kind: DeviceKind) {
    if (deviceKind === kind) return;
    deviceKind = kind;
    applyLampLayout();
    if (allBooks.length > 0) {
      disposeRigs();
      buildWindow(currentActive, true);
    }
  }

  function setBooks(books: BookItem[], activeIndex: number) {
    disposeRigs();
    allBooks = books;
    applyLampLayout();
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
    const isMobile = deviceKind === "mobile";
    for (const rig of bookRigs) {
      const isActive = rig.index === currentActive;
      const isHovered = rig.book.id === hoveredBookId;
      const restZ = isActive ? 0.06 : rig.index < currentActive ? -0.05 : -0.04;
      const restY = -0.30 + rig.height / 2;

      if (isActive) {
        rig.zSpring.setTarget(restZ);
        rig.rotYSpring.setTarget((isMobile ? 0 : 0.06) + (isMobile ? 0 : pointerX * 0.08));
        rig.ySpring.setTarget(restY + (isHovered ? 0.015 : 0));
      } else if (isHovered && !isMobile) {
        const cleared = rig.zSpring.value > restZ + 0.20;
        rig.zSpring.setTarget(restZ + 0.34);
        rig.rotYSpring.setTarget(cleared ? 0.08 : Math.PI / 2);
        rig.ySpring.setTarget(cleared ? restY + 0.16 : restY + 0.02);
      } else {
        const aligned = rig.rotYSpring.value > 1.28;
        rig.rotYSpring.setTarget(Math.PI / 2);
        rig.ySpring.setTarget(restY);
        rig.zSpring.setTarget(aligned ? restZ : restZ + 0.24);
      }

      const mx = rig.xSpring.step(dt);
      const my = rig.ySpring.step(dt);
      const mz = rig.zSpring.step(dt);
      const mry = rig.rotYSpring.step(dt);

      rig.mesh.position.set(mx, my, mz);
      rig.mesh.rotation.y = mry;
      rig.mesh.rotation.x = isActive ? (isMobile ? -0.015 : -0.025 + pointerY * 0.04) : isHovered ? -0.02 : 0;

      rig.shadowPlane.position.set(mx, -0.298, mz);
      const sw = isActive || isHovered ? rig.width * 1.15 : rig.depth * 2.1;
      const sd = isActive || isHovered ? rig.depth * 2.8 : rig.width * 1.1;
      rig.shadowPlane.scale.set(sw, sd, 1);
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
    setDeviceKind,
    setBooks,
    setActiveIndex,
    setHoveredBookId,
    update,
    dispose,
  };
}
