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
  private pendingMounts: number[] = [];
  private deskStage: DeskStage;
  private bookMap = new Map<number, BookItem>();
  private coverTextures = new Map<number, THREE.Texture>();
  private hemiLight: THREE.HemisphereLight;
  private roomKeyLight: THREE.DirectionalLight;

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
  private smoothPointerX = 0;
  private smoothPointerY = 0;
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
  private dirtyFrames = 12;
  private slowFrameStreak = 0;
  private currentDpr = 1;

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

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 45);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: true,
    });
    this.renderer.setClearColor(0x000000, 0);

    const gl = this.renderer.getContext();
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "") : "";
    const isSoftware = /swiftshader|llvmpipe|software|microsoft basic render/i.test(rendererStr);

    this.currentDpr = isSoftware
      ? 0.85
      : Math.min(window.devicePixelRatio || 1, width > 1200 ? 1.25 : 1.5);
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = isSoftware ? 1 : Math.min(this.renderer.capabilities.getMaxAnisotropy(), 4);

    this.hemiLight = new THREE.HemisphereLight(0xfff9ee, 0xcabca4, 1.38);
    this.scene.add(this.hemiLight);

    this.roomKeyLight = new THREE.DirectionalLight(0xfff4dd, 0.55);
    this.roomKeyLight.position.set(1.2, 3.6, 4.0);
    this.scene.add(this.roomKeyLight);

    this.wood = createWoodTextures(this.maxAnisotropy);

    this.deskStage = createDeskStage(this.wood, this.getCoverTexture, this.maxAnisotropy);
    this.deskStage.group.visible = false;
    this.scene.add(this.deskStage.group);

    this.syncVisibleBookcases(true);
    this.loadDeskForShelf(this.activeShelfIndex, 0);
    this.updateCameraTargets(true);

    this.bindEvents();
    this.wake(24);
    this.animate();
  }

  private wake(frames = 8) {
    if (this.dirtyFrames < frames) this.dirtyFrames = frames;
  }

  private getCoverTexture = (book: BookItem): THREE.Texture => {
    const cached = this.coverTextures.get(book.id);
    if (cached) return cached;
    if (!book.cover) {
      const fb = createFallbackCoverTexture(book, this.maxAnisotropy);
      this.coverTextures.set(book.id, fb);
      return fb;
    }
    const tex = this.loader.load(book.cover, () => this.wake(4));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.coverTextures.set(book.id, tex);
    if (this.coverTextures.size > 120) {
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

  private mountBookcase(idx: number) {
    if (this.mountedCases.has(idx)) return;
    const shelf = this.catalog.shelves[idx];
    if (!shelf) return;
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
    this.wake(6);
  }

  private syncVisibleBookcases(mountAllImmediately = false) {
    const desired = new Set<number>();
    const order = [this.activeShelfIndex, this.activeShelfIndex - 1, this.activeShelfIndex + 1];
    for (const idx of order) {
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

    this.pendingMounts = [];
    for (const idx of order) {
      if (!desired.has(idx) || this.mountedCases.has(idx)) continue;
      if (mountAllImmediately || idx === this.activeShelfIndex) {
        this.mountBookcase(idx);
      } else {
        this.pendingMounts.push(idx);
      }
    }
    this.wake(12);
  }

  private loadDeskForShelf(shelfIndex: number, bookIndex: number) {
    const books = this.getShelfBooks(shelfIndex);
    this.activeDeskIndex = Math.max(0, Math.min(bookIndex, Math.max(0, books.length - 1)));
    this.deskStage.group.position.x = shelfIndex * SHELF_SPACING;
    this.deskStage.setBooks(books, this.activeDeskIndex);
    this.wake(12);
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
    this.wake(20);
  }

  setLightMode(mode: LightMode) {
    this.lightSpring.setTarget(mode === "lamp" ? 1 : 0);
    this.wake(30);
  }

  setShelf(index: number) {
    const clamped = Math.max(0, Math.min(index, this.catalog.shelves.length - 1));
    this.activeShelfIndex = clamped;
    this.viewMode = "shelves";
    this.hoveredBookId = null;
    this.callbacks.onHoverBook(null);
    this.syncVisibleBookcases(false);
    this.updateCameraTargets(false);
    this.callbacks.onShelfChange(clamped, this.shelfPages.get(clamped) ?? 0);
  }

  setShelfPage(page: number) {
    const shelf = this.catalog.shelves[this.activeShelfIndex];
    if (!shelf) return;
    const totalPages = Math.max(1, Math.ceil(shelf.bookIds.length / BOOKS_PER_SHELF_PAGE));
    const clampedPage = Math.max(0, Math.min(page, totalPages - 1));
    this.shelfPages.set(this.activeShelfIndex, clampedPage);
    this.hoveredBookId = null;
    this.callbacks.onHoverBook(null);
    this.syncVisibleBookcases(false);
    this.callbacks.onShelfChange(this.activeShelfIndex, clampedPage);
  }

  enterDesk(shelfIndex: number, bookIndex: number) {
    const clampedShelf = Math.max(0, Math.min(shelfIndex, this.catalog.shelves.length - 1));
    this.activeShelfIndex = clampedShelf;
    this.hoveredBookId = null;
    this.deskStage.setHoveredBookId(null);
    this.callbacks.onHoverBook(null);
    this.syncVisibleBookcases(false);
    const books = this.getShelfBooks(clampedShelf);
    const clampedBook = Math.max(0, Math.min(bookIndex, Math.max(0, books.length - 1)));
    this.loadDeskForShelf(clampedShelf, clampedBook);
    this.viewMode = "desk";
    this.deskStage.group.visible = true;
    this.updateCameraTargets(false);
    this.callbacks.onShelfChange(clampedShelf, this.shelfPages.get(clampedShelf) ?? 0);
    if (books[clampedBook]) {
      this.callbacks.onDeskBookChange(books[clampedBook], clampedBook);
    }
  }

  exitDesk() {
    this.viewMode = "shelves";
    this.hoveredBookId = null;
    this.deskStage.setHoveredBookId(null);
    this.callbacks.onHoverBook(null);
    this.updateCameraTargets(false);
  }

  setDeskBook(bookIndex: number) {
    const books = this.getShelfBooks(this.activeShelfIndex);
    if (!books.length) return;
    const clamped = Math.max(0, Math.min(bookIndex, books.length - 1));
    this.activeDeskIndex = clamped;
    this.deskStage.setActiveIndex(clamped, false);
    this.wake(30);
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
    this.wake(10);
  };

  private onPointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerX = nx;
    this.pointerY = ny;
    this.pointerNdc.set(nx, ny);
    this.wake(10);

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
        const slotHits = this.raycaster.intersectObjects(
          activeCase.bookRigs.map((r) => r.hitMesh),
          false,
        );
        if (slotHits.length > 0) {
          nextHover = slotHits[0].object.userData.bookId as number;
          cursor = "pointer";
        } else if (this.hoveredBookId !== null) {
          const hoveredRig = activeCase.bookRigs.find((r) => r.book.id === this.hoveredBookId);
          if (hoveredRig) {
            const raisedHits = this.raycaster.intersectObject(hoveredRig.mesh, false);
            if (raisedHits.length > 0) {
              nextHover = this.hoveredBookId;
              cursor = "pointer";
            }
          }
        }
      }
    } else {
      const lampHits = this.raycaster.intersectObjects(this.deskStage.lampHitMeshes, false);
      if (lampHits.length > 0) {
        cursor = "pointer";
      } else {
        const slotHits = this.raycaster.intersectObjects(
          this.deskStage.bookRigs.map((r) => r.hitMesh),
          false,
        );
        if (slotHits.length > 0) {
          nextHover = slotHits[0].object.userData.bookId as number;
          cursor = "pointer";
        } else if (this.hoveredBookId !== null) {
          const hoveredRig = this.deskStage.bookRigs.find((r) => r.book.id === this.hoveredBookId);
          if (hoveredRig) {
            const raisedHits = this.raycaster.intersectObject(hoveredRig.mesh, false);
            if (raisedHits.length > 0) {
              nextHover = this.hoveredBookId;
              cursor = "pointer";
            }
          }
        }
      }
    }

    this.renderer.domElement.style.cursor = cursor;

    if (nextHover !== this.hoveredBookId) {
      this.hoveredBookId = nextHover;
      this.deskStage.setHoveredBookId(nextHover);
      this.callbacks.onHoverBook(nextHover ? this.bookMap.get(nextHover) ?? null : null);
      this.wake(35);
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
      const allTargets = Array.from(this.mountedCases.values()).flatMap((bc) => [
        ...bc.bookRigs.map((r) => r.hitMesh),
        ...bc.bookRigs.map((r) => r.mesh),
      ]);
      const hits = this.raycaster.intersectObjects(allTargets, false);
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

    const deskTargets = [
      ...this.deskStage.bookRigs.map((r) => r.hitMesh),
      ...this.deskStage.bookRigs.map((r) => r.mesh),
    ];
    const bookHits = this.raycaster.intersectObjects(deskTargets, false);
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
    this.wake(10);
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

    if (this.pendingMounts.length > 0) {
      const nextIdx = this.pendingMounts.shift()!;
      this.mountBookcase(nextIdx);
    }

    const now = performance.now();
    const rawDt = now - this.lastFrameTime;
    const dt = Math.min(rawDt / 1000, 0.05);
    this.lastFrameTime = now;

    if (this.pointerMoved && !this.isDragging) {
      this.pointerMoved = false;
      this.updateHover();
    }

    const ptrDelta =
      Math.abs(this.pointerX - this.smoothPointerX) + Math.abs(this.pointerY - this.smoothPointerY);
    const hasActiveSprings =
      !this.camX.isSettled() ||
      !this.camY.isSettled() ||
      !this.camZ.isSettled() ||
      !this.lookX.isSettled() ||
      !this.lookY.isSettled() ||
      !this.lightSpring.isSettled() ||
      ptrDelta > 0.002 ||
      this.isDragging ||
      this.dirtyFrames > 0;

    let bookAnimating = false;
    if (this.viewMode === "shelves") {
      const activeCase = this.mountedCases.get(this.activeShelfIndex);
      if (activeCase) {
        for (const rig of activeCase.bookRigs) {
          if (
            !rig.pullSpring.isSettled() ||
            !rig.liftSpring.isSettled() ||
            !rig.rotYSpring.isSettled()
          ) {
            bookAnimating = true;
            break;
          }
        }
      }
    } else {
      for (const rig of this.deskStage.bookRigs) {
        if (
          !rig.xSpring.isSettled() ||
          !rig.ySpring.isSettled() ||
          !rig.zSpring.isSettled() ||
          !rig.rotYSpring.isSettled()
        ) {
          bookAnimating = true;
          break;
        }
      }
    }

    if (!hasActiveSprings && !bookAnimating) {
      return;
    }

    if (this.dirtyFrames > 0) this.dirtyFrames--;

    if (rawDt > 38 && this.currentDpr > 0.78) {
      this.slowFrameStreak++;
      if (this.slowFrameStreak >= 10) {
        this.slowFrameStreak = 0;
        this.currentDpr = Math.max(0.75, this.currentDpr - 0.15);
        this.renderer.setPixelRatio(this.currentDpr);
      }
    } else {
      this.slowFrameStreak = 0;
    }

    const ptrLerp = Math.min(1, dt * 8);
    this.smoothPointerX += (this.pointerX - this.smoothPointerX) * ptrLerp;
    this.smoothPointerY += (this.pointerY - this.smoothPointerY) * ptrLerp;

    const lampFactor = this.lightSpring.step(dt);

    this.hemiLight.intensity = THREE.MathUtils.lerp(1.38, 0.34, lampFactor);
    this.roomKeyLight.intensity = THREE.MathUtils.lerp(0.55, 0.12, lampFactor);

    const parallaxX = this.isDragging ? 0 : this.smoothPointerX * (this.viewMode === "shelves" ? 0.05 : 0.04);
    const parallaxY = this.isDragging ? 0 : this.smoothPointerY * 0.022;

    const cx = this.camX.step(dt) + parallaxX;
    const cy = this.camY.step(dt) + parallaxY;
    const cz = this.camZ.step(dt);
    const lx = this.lookX.step(dt);
    const ly = this.lookY.step(dt);

    const showShelves = cy > -2.4;
    const showDesk = cy < -0.6;
    const isDesk = this.viewMode === "desk";

    this.mountedCases.forEach((bc, idx) => {
      bc.group.visible = showShelves;
      if (!showShelves) return;

      const dist = Math.abs(idx - this.activeShelfIndex);
      const isFocused = dist === 0;
      const targetZ = isFocused ? 0 : -0.32;
      bc.group.position.z = THREE.MathUtils.lerp(bc.group.position.z, targetZ, Math.min(1, dt * 7));

      bc.barLight.visible = !isDesk && isFocused;
      bc.fillLight.visible = !isDesk && isFocused;

      bc.barLight.intensity = THREE.MathUtils.lerp(4.4, 7.6, lampFactor);
      bc.fillLight.intensity = THREE.MathUtils.lerp(1.05, 1.75, lampFactor);

      for (const rig of bc.bookRigs) {
        const isHovered = !isDesk && isFocused && rig.book.id === this.hoveredBookId;
        if (rig.isFaceOut) {
          rig.pullSpring.setTarget(isHovered ? 0.14 : 0);
          rig.liftSpring.setTarget(isHovered ? 0.025 : 0);
          rig.rotYSpring.setTarget(isHovered ? 0.0 : rig.baseRotY);
          rig.rotXSpring.setTarget(isHovered ? -0.02 : rig.baseRotX);
        } else if (isHovered) {
          const clearedShelf = rig.pullSpring.value > 0.25;
          rig.pullSpring.setTarget(0.42);
          rig.rotYSpring.setTarget(clearedShelf ? 0.02 : Math.PI / 2);
          rig.liftSpring.setTarget(clearedShelf ? 0.17 : 0.02);
          rig.rotXSpring.setTarget(clearedShelf ? -0.025 : 0);
        } else {
          const alignedSpine = rig.rotYSpring.value > 1.28;
          rig.rotYSpring.setTarget(Math.PI / 2);
          rig.rotXSpring.setTarget(0);
          rig.liftSpring.setTarget(0);
          rig.pullSpring.setTarget(alignedSpine ? 0 : 0.28);
        }

        const pull = rig.pullSpring.step(dt);
        const lift = rig.liftSpring.step(dt);
        const rotY = rig.rotYSpring.step(dt);
        const rotX = rig.rotXSpring.step(dt);
        const edgeShift = !rig.isFaceOut && pull > 0.01
          ? THREE.MathUtils.clamp(rig.baseX, -0.82, 0.82) - rig.baseX
          : 0;
        const shiftFactor = Math.min(1, pull / 0.42);

        rig.mesh.position.set(rig.baseX + edgeShift * shiftFactor, rig.baseY + lift, rig.baseZ + pull);
        rig.mesh.rotation.set(rotX, rotY, 0);
      }
    });

    this.deskStage.group.visible = showDesk;
    this.deskStage.lampLight.visible = showDesk;
    this.deskStage.lampGlow.visible = showDesk;
    if (showDesk) {
      this.deskStage.lampLight.intensity = THREE.MathUtils.lerp(3.8, 7.4, lampFactor);
      this.deskStage.lampGlow.intensity = THREE.MathUtils.lerp(0.95, 2.1, lampFactor);
      this.deskStage.shadeMat.emissiveIntensity = THREE.MathUtils.lerp(0.24, 0.54, lampFactor);
      this.deskStage.update(dt, this.smoothPointerX, this.smoothPointerY);
    }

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
