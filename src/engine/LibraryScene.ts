import * as THREE from "three";
import type { BookItem, CatalogData, LightMode, ViewMode } from "../types/library";
import {
  BOOKS_PER_SHELF_PAGE,
  buildBookcase,
  SHELF_SPACING,
  type BookcaseRig,
} from "./bookcase";
import { createDeskStage, DESK_STAGE_Y, type DeskStage } from "./deskStage";
import { SpringValue } from "./spring";
import { createFallbackCoverTexture, createWoodTextures, type WoodTextures } from "./textures";

export interface SceneCallbacks {
  onShelfChange: (shelfIndex: number, page: number) => void;
  onDeskBookChange: (book: BookItem, index: number) => void;
  onHoverBook: (book: BookItem | null) => void;
  onOpenBookDetails: (book: BookItem) => void;
  onEnterDesk: (shelfIndex: number, bookIndex: number) => void;
  onToggleLight: () => void;
}

export class LibraryScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private catalog: CatalogData;
  private callbacks: SceneCallbacks;
  private wood: WoodTextures;
  private maxAnisotropy: number;
  private loader = new THREE.TextureLoader();
  private mountedCases = new Map<number, BookcaseRig>();
  private shelfPages = new Map<number, number>();
  private deskStage: DeskStage;
  private bookMap = new Map<number, BookItem>();
  private coverTextures = new Map<number, THREE.Texture>();
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private roomKeyLight: THREE.DirectionalLight;
  private wallMesh: THREE.Mesh;
  private wallMat: THREE.MeshStandardMaterial;

  private viewMode: ViewMode = "shelves";
  private activeShelfIndex = 0;
  private activeDeskIndex = 0;
  private hoveredBookId: number | null = null;

  private camX = new SpringValue(0, 150, 23);
  private camY = new SpringValue(0.36, 155, 23);
  private camZ = new SpringValue(3.74, 150, 23);
  private lookX = new SpringValue(0, 155, 23);
  private lookY = new SpringValue(0.24, 155, 23);
  private lightSpring = new SpringValue(0, 105, 19);

  private pointerX = 0;
  private pointerY = 0;
  private pointerMoved = false;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(99, 99);

  private isDragging = false;
  private dragStartX = 0;
  private dragLastX = 0;
  private dragDeltaTotal = 0;
  private dragVelocity = 0;
  private lastDragTime = 0;
  private wheelAccumulator = 0;
  private wheelTimeout: number | null = null;

  private rafId = 0;
  private lastFrameTime = performance.now();
  private disposed = false;

  constructor(
    container: HTMLElement,
    catalog: CatalogData,
    initialShelfIndex: number,
    callbacks: SceneCallbacks,
  ) {
    this.container = container;
    this.catalog = catalog;
    this.callbacks = callbacks;
    this.activeShelfIndex = Math.max(0, Math.min(initialShelfIndex, Math.max(0, catalog.shelves.length - 1)));

    for (const b of catalog.books) {
      this.bookMap.set(b.id, b);
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf6f4e4);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 45);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 4);

    const muralTex = this.loader.load("./assets/mural.webp");
    muralTex.colorSpace = THREE.SRGBColorSpace;
    muralTex.wrapS = THREE.RepeatWrapping;
    muralTex.wrapT = THREE.RepeatWrapping;
    muralTex.repeat.set(9.2, 5.4);
    muralTex.anisotropy = this.maxAnisotropy;

    this.wallMat = new THREE.MeshStandardMaterial({
      map: muralTex,
      color: new THREE.Color(0xf8f6ea),
      roughness: 0.95,
      metalness: 0,
    });

    this.wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), this.wallMat);
    this.wallMesh.position.set(this.activeShelfIndex * SHELF_SPACING, -1.8, -0.34);
    this.wallMesh.receiveShadow = true;
    this.scene.add(this.wallMesh);

    this.ambientLight = new THREE.AmbientLight(0xfff8ea, 0.92);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xfff9ee, 0xcabca4, 0.64);
    this.scene.add(this.hemiLight);

    this.roomKeyLight = new THREE.DirectionalLight(0xfff5e0, 0.58);
    this.roomKeyLight.position.set(1.5, 3.8, 4.2);
    this.scene.add(this.roomKeyLight);

    this.wood = createWoodTextures(this.maxAnisotropy);

    this.deskStage = createDeskStage(this.wood, this.getCoverTexture, this.maxAnisotropy);
    this.scene.add(this.deskStage.group);

    this.syncVisibleBookcases();
    this.loadDeskForShelf(this.activeShelfIndex, 0);
    this.updateCameraTargets(true);

    this.bindEvents();
    this.animate();
  }

  private getCoverTexture = (book: BookItem): THREE.Texture => {
    const cached = this.coverTextures.get(book.id);
    if (cached) return cached;
    if (!book.cover) {
      const fb = createFallbackCoverTexture(book, this.maxAnisotropy);
      this.coverTextures.set(book.id, fb);
      return fb;
    }
    const tex = this.loader.load(book.cover);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.coverTextures.set(book.id, tex);
    if (this.coverTextures.size > 160) {
      const oldest = this.coverTextures.keys().next().value;
      if (oldest !== undefined && oldest !== book.id) {
        this.coverTextures.get(oldest)?.dispose();
        this.coverTextures.delete(oldest);
      }
    }
    return tex;
  };

  private getShelfBooks(shelfIndex: number): BookItem[] {
    const shelf = this.catalog.shelves[shelfIndex];
    if (!shelf) return [];
    return shelf.bookIds
      .map((id) => this.bookMap.get(id))
      .filter((b): b is BookItem => !!b);
  }

  private syncVisibleBookcases() {
    const desired = new Set<number>();
    for (let d = -1; d <= 1; d++) {
      const idx = this.activeShelfIndex + d;
      if (idx >= 0 && idx < this.catalog.shelves.length) {
        desired.add(idx);
      }
    }

    for (const [idx, rig] of this.mountedCases.entries()) {
      const expectedPage = this.shelfPages.get(idx) ?? 0;
      if (!desired.has(idx) || rig.page !== expectedPage) {
        this.scene.remove(rig.group);
        rig.dispose();
        this.mountedCases.delete(idx);
      }
    }

    for (const idx of desired) {
      if (this.mountedCases.has(idx)) continue;
      const shelf = this.catalog.shelves[idx];
      const page = this.shelfPages.get(idx) ?? 0;
      const shelfBooks = this.getShelfBooks(idx);
      const rig = buildBookcase(
        shelf,
        idx,
        shelfBooks,
        page,
        this.wood,
        this.getCoverTexture,
        this.maxAnisotropy,
      );
      this.scene.add(rig.group);
      this.mountedCases.set(idx, rig);
    }
  }

  private loadDeskForShelf(shelfIndex: number, bookIndex: number) {
    const books = this.getShelfBooks(shelfIndex);
    this.activeDeskIndex = Math.max(0, Math.min(bookIndex, Math.max(0, books.length - 1)));
    this.deskStage.group.position.x = shelfIndex * SHELF_SPACING;
    this.deskStage.setBooks(books, this.activeDeskIndex);
  }

  private getResponsiveDistance(mode: ViewMode): number {
    const aspect = (this.container.clientWidth || 1280) / Math.max(this.container.clientHeight || 720, 1);
    if (mode === "shelves") {
      if (aspect < 0.65) return 5.75;
      if (aspect < 0.95) return 4.55;
      if (aspect < 1.25) return 4.05;
      return 3.74;
    }
    if (aspect < 0.65) return 2.65;
    if (aspect < 1.05) return 2.24;
    return 1.94;
  }

  private updateCameraTargets(instant = false) {
    const dist = this.getResponsiveDistance(this.viewMode);
    const aspect = (this.container.clientWidth || 1280) / Math.max(this.container.clientHeight || 720, 1);
    const shelfCenterX = this.activeShelfIndex * SHELF_SPACING;
    if (this.viewMode === "shelves") {
      const ty = 0.36;
      const ly = 0.24;
      if (instant) {
        this.camX.snap(shelfCenterX);
        this.camY.snap(ty);
        this.camZ.snap(dist);
        this.lookX.snap(shelfCenterX);
        this.lookY.snap(ly);
      } else {
        this.camX.setTarget(shelfCenterX);
        this.camY.setTarget(ty);
        this.camZ.setTarget(dist);
        this.lookX.setTarget(shelfCenterX);
        this.lookY.setTarget(ly);
      }
    } else {
      const tx = shelfCenterX + (aspect < 0.8 ? -0.22 : 0.14);
      const ty = DESK_STAGE_Y + 0.08;
      const ly = DESK_STAGE_Y + 0.03;
      if (instant) {
        this.camX.snap(tx);
        this.camY.snap(ty);
        this.camZ.snap(dist);
        this.lookX.snap(tx);
        this.lookY.snap(ly);
      } else {
        this.camX.setTarget(tx);
        this.camY.setTarget(ty);
        this.camZ.setTarget(dist);
        this.lookX.setTarget(tx);
        this.lookY.setTarget(ly);
      }
    }
  }

  setLightMode(mode: LightMode) {
    this.lightSpring.setTarget(mode === "lamp" ? 1 : 0);
  }

  setShelf(index: number) {
    const clamped = Math.max(0, Math.min(index, this.catalog.shelves.length - 1));
    this.activeShelfIndex = clamped;
    this.viewMode = "shelves";
    this.syncVisibleBookcases();
    this.updateCameraTargets(false);
    this.callbacks.onShelfChange(clamped, this.shelfPages.get(clamped) ?? 0);
  }

  setShelfPage(page: number) {
    const shelf = this.catalog.shelves[this.activeShelfIndex];
    if (!shelf) return;
    const totalPages = Math.max(1, Math.ceil(shelf.bookIds.length / BOOKS_PER_SHELF_PAGE));
    const clampedPage = Math.max(0, Math.min(page, totalPages - 1));
    this.shelfPages.set(this.activeShelfIndex, clampedPage);
    this.syncVisibleBookcases();
    this.callbacks.onShelfChange(this.activeShelfIndex, clampedPage);
  }

  enterDesk(shelfIndex: number, bookIndex: number) {
    const clampedShelf = Math.max(0, Math.min(shelfIndex, this.catalog.shelves.length - 1));
    this.activeShelfIndex = clampedShelf;
    this.syncVisibleBookcases();
    const books = this.getShelfBooks(clampedShelf);
    const clampedBook = Math.max(0, Math.min(bookIndex, Math.max(0, books.length - 1)));
    this.loadDeskForShelf(clampedShelf, clampedBook);
    this.viewMode = "desk";
    this.updateCameraTargets(false);
    this.callbacks.onShelfChange(clampedShelf, this.shelfPages.get(clampedShelf) ?? 0);
    if (books[clampedBook]) {
      this.callbacks.onDeskBookChange(books[clampedBook], clampedBook);
    }
  }

  exitDesk() {
    this.viewMode = "shelves";
    this.updateCameraTargets(false);
  }

  setDeskBook(bookIndex: number) {
    const books = this.getShelfBooks(this.activeShelfIndex);
    if (!books.length) return;
    const clamped = Math.max(0, Math.min(bookIndex, books.length - 1));
    this.activeDeskIndex = clamped;
    this.deskStage.setActiveIndex(clamped, false);
    this.callbacks.onDeskBookChange(books[clamped], clamped);
  }

  focusBookById(bookId: number) {
    let shelfIndex = this.catalog.shelves.findIndex(
      (s) => s.id !== "con-muestra" && s.bookIds.includes(bookId),
    );
    if (shelfIndex < 0) {
      shelfIndex = this.catalog.shelves.findIndex((s) => s.bookIds.includes(bookId));
    }
    if (shelfIndex < 0) return;
    const bookIndex = this.catalog.shelves[shelfIndex].bookIds.indexOf(bookId);
    const page = Math.floor(Math.max(0, bookIndex) / BOOKS_PER_SHELF_PAGE);
    this.shelfPages.set(shelfIndex, page);
    this.enterDesk(shelfIndex, Math.max(0, bookIndex));
    this.callbacks.onEnterDesk(shelfIndex, Math.max(0, bookIndex));
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.dragStartX = e.clientX;
    this.dragLastX = e.clientX;
    this.dragDeltaTotal = 0;
    this.dragVelocity = 0;
    this.lastDragTime = performance.now();
    this.renderer.domElement.setPointerCapture(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerX = nx;
    this.pointerY = ny;
    this.pointerNdc.set(nx, ny);

    if (this.isDragging) {
      const now = performance.now();
      const dx = e.clientX - this.dragLastX;
      const dt = Math.max(now - this.lastDragTime, 8) / 1000;
      this.dragVelocity = dx / dt;
      this.dragDeltaTotal += Math.abs(dx);
      this.dragLastX = e.clientX;
      this.lastDragTime = now;

      if (this.viewMode === "shelves") {
        const shift = -dx * 0.0046;
        this.camX.setTarget(
          THREE.MathUtils.clamp(
            this.camX.target + shift,
            -0.55,
            (this.catalog.shelves.length - 1) * SHELF_SPACING + 0.55,
          ),
        );
        this.lookX.setTarget(this.camX.target);
      }
      return;
    }

    this.pointerMoved = true;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.isDragging) return;
    this.isDragging = false;
    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {}

    const totalDx = e.clientX - this.dragStartX;

    if (this.dragDeltaTotal < 9) {
      this.handleClick(e);
      return;
    }

    if (this.viewMode === "shelves") {
      let nextShelf = Math.round(this.camX.target / SHELF_SPACING);
      if (Math.abs(this.dragVelocity) > 420) {
        nextShelf = this.activeShelfIndex + (this.dragVelocity < 0 ? 1 : -1);
      } else if (Math.abs(totalDx) > 70) {
        nextShelf = this.activeShelfIndex + (totalDx < 0 ? 1 : -1);
      }
      this.setShelf(nextShelf);
    } else {
      if (Math.abs(totalDx) > 48 || Math.abs(this.dragVelocity) > 360) {
        const step = totalDx < 0 ? 1 : -1;
        this.setDeskBook(this.activeDeskIndex + step);
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    this.wheelAccumulator += dominant;
    if (this.wheelTimeout !== null) window.clearTimeout(this.wheelTimeout);
    this.wheelTimeout = window.setTimeout(() => {
      this.wheelAccumulator = 0;
    }, 180);

    if (Math.abs(this.wheelAccumulator) > 65) {
      const dir = this.wheelAccumulator > 0 ? 1 : -1;
      this.wheelAccumulator = 0;
      if (this.viewMode === "shelves") {
        this.setShelf(this.activeShelfIndex + dir);
      } else {
        this.setDeskBook(this.activeDeskIndex + dir);
      }
    }
  };

  private updateHover() {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    let nextHover: number | null = null;
    let cursor = "grab";

    if (this.viewMode === "shelves") {
      const activeCase = this.mountedCases.get(this.activeShelfIndex);
      if (activeCase) {
        const hits = this.raycaster.intersectObjects(
          activeCase.bookRigs.map((r) => r.mesh),
          false,
        );
        if (hits.length > 0) {
          nextHover = hits[0].object.userData.bookId as number;
          cursor = "pointer";
        }
      }
    } else {
      const lampHits = this.raycaster.intersectObjects(this.deskStage.lampHitMeshes, false);
      if (lampHits.length > 0) {
        cursor = "pointer";
      } else {
        const bookHits = this.raycaster.intersectObjects(
          this.deskStage.bookRigs.map((r) => r.mesh),
          false,
        );
        if (bookHits.length > 0) {
          nextHover = bookHits[0].object.userData.bookId as number;
          cursor = "pointer";
        }
      }
    }

    this.renderer.domElement.style.cursor = cursor;

    if (nextHover !== this.hoveredBookId) {
      this.hoveredBookId = nextHover;
      this.deskStage.setHoveredBookId(nextHover);
      this.callbacks.onHoverBook(nextHover ? this.bookMap.get(nextHover) ?? null : null);
    }
  }

  private handleClick(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.viewMode === "shelves") {
      const allBookMeshes = Array.from(this.mountedCases.values()).flatMap((bc) =>
        bc.bookRigs.map((r) => r.mesh),
      );
      const hits = this.raycaster.intersectObjects(allBookMeshes, false);
      if (hits.length > 0) {
        const { bookId, shelfIndex } = hits[0].object.userData as {
          bookId: number;
          shelfIndex: number;
        };
        if (shelfIndex !== this.activeShelfIndex) {
          this.setShelf(shelfIndex);
          return;
        }
        const shelf = this.catalog.shelves[shelfIndex];
        const bookIdx = Math.max(0, shelf.bookIds.indexOf(bookId));
        this.enterDesk(shelfIndex, bookIdx);
        this.callbacks.onEnterDesk(shelfIndex, bookIdx);
      }
      return;
    }

    const lampHits = this.raycaster.intersectObjects(this.deskStage.lampHitMeshes, false);
    if (lampHits.length > 0) {
      this.callbacks.onToggleLight();
      return;
    }

    const bookHits = this.raycaster.intersectObjects(
      this.deskStage.bookRigs.map((r) => r.mesh),
      false,
    );
    if (bookHits.length > 0) {
      const { bookId, index } = bookHits[0].object.userData as {
        bookId: number;
        index: number;
      };
      if (index === this.activeDeskIndex) {
        const book = this.bookMap.get(bookId);
        if (book) this.callbacks.onOpenBookDetails(book);
      } else {
        this.setDeskBook(index);
      }
    }
  }

  private onResize = () => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.updateCameraTargets(false);
  };

  private bindEvents() {
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("resize", this.onResize);
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    const lampFactor = this.lightSpring.step(dt);

    const dayBg = new THREE.Color(0xf6f4e4);
    const nightBg = new THREE.Color(0x282b2e);
    (this.scene.background as THREE.Color).lerpColors(dayBg, nightBg, lampFactor);

    const dayWall = new THREE.Color(0xf8f6ea);
    const nightWall = new THREE.Color(0x46484b);
    this.wallMat.color.lerpColors(dayWall, nightWall, lampFactor);

    this.ambientLight.intensity = THREE.MathUtils.lerp(0.92, 0.22, lampFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.64, 0.16, lampFactor);
    this.roomKeyLight.intensity = THREE.MathUtils.lerp(0.58, 0.12, lampFactor);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.04, 1.10, lampFactor);

    const isDesk = this.viewMode === "desk";

    this.mountedCases.forEach((bc, idx) => {
      const dist = Math.abs(idx - this.activeShelfIndex);
      const isFocused = dist === 0;
      const targetZ = isFocused ? 0 : -0.32;
      bc.group.position.z = THREE.MathUtils.lerp(bc.group.position.z, targetZ, Math.min(1, dt * 7));

      bc.barLight.visible = !isDesk && isFocused;
      bc.fillLight.visible = !isDesk && isFocused;

      const baseBar = THREE.MathUtils.lerp(4.4, 7.6, lampFactor);
      bc.barLight.intensity = baseBar;
      bc.fillLight.intensity = THREE.MathUtils.lerp(1.05, 1.75, lampFactor);
      bc.bulbMaterial.emissiveIntensity = isFocused
        ? THREE.MathUtils.lerp(1.6, 2.7, lampFactor)
        : 0.85;

      for (const rig of bc.bookRigs) {
        const isHovered = !isDesk && rig.book.id === this.hoveredBookId;
        rig.pullSpring.setTarget(isHovered ? 0.085 : 0);
        rig.tiltSpring.setTarget(isHovered ? -0.09 : 0);
        const pull = rig.pullSpring.step(dt);
        const tilt = rig.tiltSpring.step(dt);
        rig.mesh.position.z = rig.baseZ + pull;
        rig.mesh.rotation.y = rig.baseRotY + tilt;
      }
    });

    this.deskStage.lampLight.visible = isDesk;
    this.deskStage.lampGlow.visible = isDesk;
    this.deskStage.lampLight.intensity = THREE.MathUtils.lerp(3.8, 7.4, lampFactor);
    this.deskStage.lampGlow.intensity = THREE.MathUtils.lerp(0.95, 2.1, lampFactor);
    this.deskStage.shadeMat.emissiveIntensity = THREE.MathUtils.lerp(0.24, 0.54, lampFactor);
    if (isDesk) {
      this.deskStage.update(dt, this.pointerX, this.pointerY);
    }

    if (this.pointerMoved && !this.isDragging) {
      this.pointerMoved = false;
      this.updateHover();
    }

    const parallaxX = this.isDragging ? 0 : this.pointerX * (this.viewMode === "shelves" ? 0.055 : 0.045);
    const parallaxY = this.isDragging ? 0 : this.pointerY * 0.025;

    const cx = this.camX.step(dt) + parallaxX;
    const cy = this.camY.step(dt) + parallaxY;
    const cz = this.camZ.step(dt);
    const lx = this.lookX.step(dt);
    const ly = this.lookY.step(dt);

    this.wallMesh.position.x = cx;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(lx, ly, 0);

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    el.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("resize", this.onResize);
    for (const rig of this.mountedCases.values()) rig.dispose();
    this.mountedCases.clear();
    this.deskStage.dispose();
    for (const tex of this.coverTextures.values()) tex.dispose();
    this.coverTextures.clear();
    this.renderer.dispose();
    if (el.parentElement) el.parentElement.removeChild(el);
  }
}
