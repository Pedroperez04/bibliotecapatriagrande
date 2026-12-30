import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
import type { BookItem, CatalogData, LightMode, ViewMode } from "./types/library";
import type { DeviceKind } from "./engine/deviceProfile";
import { LibraryScene } from "./engine/LibraryScene";
import { TopCarousel } from "./components/TopCarousel";
import { BookDrawer } from "./components/BookDrawer";
import { SearchOverlay } from "./components/SearchOverlay";
import { FavoritesDrawer } from "./components/FavoritesDrawer";
import { safeHttpsUrl } from "./utils/security";

function readFavorites(): number[] {
  try {
    const raw = localStorage.getItem("pg:favoritos");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n): n is number => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

function formatPrice(value: number): string {
  if (!value) return "";
  return value.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  });
}

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LibraryScene | null>(null);

  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [loadError, setLoadError] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("shelves");
  const [lightMode, setLightMode] = useState<LightMode>("mural");
  const [shelfIndex, setShelfIndex] = useState(0);
  const [shelfPage, setShelfPage] = useState(0);
  const [booksPerPage, setBooksPerPage] = useState(18);
  const [deviceKind, setDeviceKind] = useState<DeviceKind>("desktop");
  const [deskBookIndex, setDeskBookIndex] = useState(0);
  const [hoveredBook, setHoveredBook] = useState<BookItem | null>(null);
  const [drawerBook, setDrawerBook] = useState<BookItem | null>(null);
  const [searchState, setSearchState] = useState<{ open: boolean; focus: boolean }>({
    open: false,
    focus: false,
  });
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<number[]>(() => readFavorites());

  useEffect(() => {
    let active = true;
    fetch("./data/catalogo.json")
      .then((res) => {
        if (!res.ok) throw new Error("No se pudo cargar el catálogo.");
        return res.json() as Promise<CatalogData>;
      })
      .then((data) => {
        if (!active) return;
        const novelasIdx = data.shelves.findIndex((s) => s.id === "novelas");
        setShelfIndex(novelasIdx >= 0 ? novelasIdx : 0);
        setCatalog(data);
      })
      .catch(() => {
        if (active) setLoadError("No pudimos abrir el catálogo en este momento. Recargá la página o visitá la tienda.");
      });
    return () => {
      active = false;
    };
  }, []);

  const bookMap = useMemo(() => {
    const map = new Map<number, BookItem>();
    if (!catalog) return map;
    for (const b of catalog.books) map.set(b.id, b);
    return map;
  }, [catalog]);

  const currentShelf = catalog?.shelves[shelfIndex] ?? catalog?.shelves[0] ?? null;
  const currentShelfBooks = useMemo(() => {
    if (!currentShelf) return [];
    return currentShelf.bookIds
      .map((id) => bookMap.get(id))
      .filter((b): b is BookItem => !!b);
  }, [currentShelf, bookMap]);

  const totalShelfPages = Math.max(1, Math.ceil(currentShelfBooks.length / booksPerPage));
  const activeDeskBook = currentShelfBooks[deskBookIndex] ?? currentShelfBooks[0] ?? null;

  const favoriteBooks = useMemo(
    () => favoriteIds.map((id) => bookMap.get(id)).filter((b): b is BookItem => !!b),
    [favoriteIds, bookMap],
  );

  const toggleLight = useCallback(() => {
    setLightMode((prev) => {
      const next: LightMode = prev === "mural" ? "lamp" : "mural";
      sceneRef.current?.setLightMode(next);
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((bookId: number) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(bookId)
        ? prev.filter((id) => id !== bookId)
        : [bookId, ...prev];
      try {
        localStorage.setItem("pg:favoritos", JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container || !catalog) return;

    const novelasIdx = catalog.shelves.findIndex((s) => s.id === "novelas");
    const startIdx = novelasIdx >= 0 ? novelasIdx : 0;

    const instance = new LibraryScene(container, catalog, startIdx, {
      onShelfChange: (idx, page, perPage) => {
        setShelfIndex(idx);
        setShelfPage(page);
        setBooksPerPage(perPage);
      },
      onDeskBookChange: (_book, idx) => setDeskBookIndex(idx),
      onHoverBook: (book) => setHoveredBook(book),
      onOpenBookDetails: (book) => setDrawerBook(book),
      onEnterDesk: (sIdx, bIdx) => {
        setShelfIndex(sIdx);
        setDeskBookIndex(bIdx);
        setViewMode("desk");
      },
      onToggleLight: () => {
        setLightMode((prev) => {
          const next: LightMode = prev === "mural" ? "lamp" : "mural";
          instance.setLightMode(next);
          return next;
        });
      },
      onProfileChange: (profile) => {
        setDeviceKind(profile.kind);
        setBooksPerPage(profile.booksPerPage);
      },
    });

    sceneRef.current = instance;

    const params = new URLSearchParams(window.location.search);
    const libroId = Number(params.get("libro"));
    const autoRead = params.get("leer") === "1";
    if (Number.isInteger(libroId) && libroId > 0) {
      const target = catalog.books.find((b) => b.id === libroId);
      if (target) {
        const sampleHref = safeHttpsUrl(target.sample);
        if (autoRead && sampleHref) {
          window.location.replace(sampleHref);
        } else {
          setViewMode("desk");
          instance.focusBookById(target.id);
        }
      }
    }

    return () => {
      instance.dispose();
      sceneRef.current = null;
    };
  }, [catalog]);

  const handleSelectPrev = useCallback(() => {
    if (viewMode === "shelves") {
      sceneRef.current?.setShelf(shelfIndex - 1);
    } else {
      sceneRef.current?.setDeskBook(deskBookIndex - 1);
    }
  }, [viewMode, shelfIndex, deskBookIndex]);

  const handleSelectNext = useCallback(() => {
    if (viewMode === "shelves") {
      sceneRef.current?.setShelf(shelfIndex + 1);
    } else {
      sceneRef.current?.setDeskBook(deskBookIndex + 1);
    }
  }, [viewMode, shelfIndex, deskBookIndex]);

  const handleBackToShelves = useCallback(() => {
    setDrawerBook(null);
    setViewMode("shelves");
    sceneRef.current?.exitDesk();
  }, []);

  const handleEnterActiveShelf = useCallback(() => {
    const startBookIdx = shelfPage * booksPerPage;
    setViewMode("desk");
    sceneRef.current?.enterDesk(shelfIndex, startBookIdx);
  }, [shelfIndex, shelfPage, booksPerPage]);

  const handleLocateBook = useCallback((book: BookItem) => {
    setViewMode("desk");
    sceneRef.current?.focusBookById(book.id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (searchState.open || favoritesOpen || drawerBook) {
        if (e.key === "Escape") {
          setSearchState({ open: false, focus: false });
          setFavoritesOpen(false);
          setDrawerBook(null);
        }
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSelectPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSelectNext();
      } else if (e.key === "Escape" && viewMode === "desk") {
        handleBackToShelves();
      } else if (e.key === "Enter") {
        if (viewMode === "shelves") {
          handleEnterActiveShelf();
        } else if (activeDeskBook) {
          setDrawerBook(activeDeskBook);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    searchState.open,
    favoritesOpen,
    drawerBook,
    viewMode,
    activeDeskBook,
    handleSelectPrev,
    handleSelectNext,
    handleBackToShelves,
    handleEnterActiveShelf,
  ]);

  if (loadError) {
    return (
      <main className="loading-screen">
        <img src="./assets/logo.webp" alt="Librería Patria Grande" className="loading-logo" />
        <p>{loadError}</p>
        <a
          href="https://libreriapatriagrande.mitiendanube.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary"
        >
          Ir a Librería Patria Grande
        </a>
      </main>
    );
  }

  if (!catalog) {
    return (
      <main className="loading-screen" aria-busy="true">
        <img src="./assets/logo.webp" alt="Librería Patria Grande" className="loading-logo" />
        <p>Preparando estanterías…</p>
      </main>
    );
  }

  const prevLabel =
    viewMode === "shelves"
      ? catalog.shelves[shelfIndex - 1]?.name ?? null
      : currentShelfBooks[deskBookIndex - 1]?.title ?? null;

  const activeLabel =
    viewMode === "shelves"
      ? currentShelf?.name ?? ""
      : activeDeskBook?.title ?? currentShelf?.name ?? "";

  const nextLabel =
    viewMode === "shelves"
      ? catalog.shelves[shelfIndex + 1]?.name ?? null
      : currentShelfBooks[deskBookIndex + 1]?.title ?? null;

  const bottomBook = viewMode === "desk" ? activeDeskBook : hoveredBook;
  const safeStoreUrl = safeHttpsUrl(catalog.storeUrl) || "https://libreriapatriagrande.mitiendanube.com/";

  return (
    <div className={`library-root mode-${lightMode} view-${viewMode} device-${deviceKind}`}>
      <div
        className="mural-backdrop"
        style={{ backgroundImage: 'url("./assets/mural.webp")' }}
        aria-hidden="true"
      />
      <div className="mural-vignette" aria-hidden="true" />
      <div ref={stageRef} className="stage-canvas" aria-label="Biblioteca virtual tridimensional" />

      <div className="dof-edge dof-edge-left" aria-hidden="true" />
      <div className="dof-edge dof-edge-right" aria-hidden="true" />

      <TopCarousel
        viewMode={viewMode}
        lightMode={lightMode}
        prevLabel={prevLabel}
        activeLabel={activeLabel}
        nextLabel={nextLabel}
        favoritesCount={favoriteIds.length}
        storeUrl={safeStoreUrl}
        onSelectPrev={handleSelectPrev}
        onSelectNext={handleSelectNext}
        onBackToShelves={handleBackToShelves}
        onOpenSearch={() => setSearchState({ open: true, focus: true })}
        onOpenList={() => setSearchState({ open: true, focus: false })}
        onOpenDetails={() => activeDeskBook && setDrawerBook(activeDeskBook)}
        onOpenFavorites={() => setFavoritesOpen(true)}
        onToggleLight={toggleLight}
      />

      <footer className="bottom-bar">
        <div className="bottom-nav">
          <button
            type="button"
            className="nav-arrow"
            onClick={handleSelectPrev}
            disabled={!prevLabel}
            aria-label={viewMode === "shelves" ? "Estantería anterior" : "Libro anterior"}
          >
            <ChevronLeft size={18} strokeWidth={1.6} />
          </button>

          {bottomBook ? (
            <div className="bottom-book-strip">
              <div className="bottom-book-text">
                <span className="bottom-book-title">{bottomBook.title}</span>
                <span className="bottom-book-meta">
                  {[
                    bottomBook.author,
                    formatPrice(bottomBook.price),
                    viewMode === "desk" ? `${deskBookIndex + 1} / ${currentShelfBooks.length}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              {viewMode === "desk" ? (
                <button
                  type="button"
                  className="bottom-action"
                  onClick={() => setDrawerBook(bottomBook)}
                >
                  <BookOpen size={15} strokeWidth={1.6} />
                  <span>Ver ficha</span>
                </button>
              ) : (
                deviceKind !== "desktop" && (
                  <button
                    type="button"
                    className="bottom-action"
                    onClick={() => sceneRef.current?.openPreviewedBook()}
                  >
                    <BookOpen size={15} strokeWidth={1.6} />
                    <span>Ver libro</span>
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="bottom-shelf-controls">
              <button type="button" className="bottom-hint" onClick={handleEnterActiveShelf}>
                <span>
                  Entrar a {currentShelf?.name} ({currentShelfBooks.length})
                </span>
              </button>
              {totalShelfPages > 1 && (
                <div className="shelf-pager" aria-label="Tandas del estante">
                  <button
                    type="button"
                    className="pager-btn"
                    disabled={shelfPage <= 0}
                    onClick={() => sceneRef.current?.setShelfPage(shelfPage - 1)}
                    aria-label="Tanda anterior de libros"
                  >
                    ‹
                  </button>
                  <span className="pager-label">
                    {shelfPage + 1} / {totalShelfPages}
                  </span>
                  <button
                    type="button"
                    className="pager-btn"
                    disabled={shelfPage >= totalShelfPages - 1}
                    onClick={() => sceneRef.current?.setShelfPage(shelfPage + 1)}
                    aria-label="Siguiente tanda de libros"
                  >
                    ›
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="nav-arrow"
            onClick={handleSelectNext}
            disabled={!nextLabel}
            aria-label={viewMode === "shelves" ? "Estantería siguiente" : "Libro siguiente"}
          >
            <ChevronRight size={18} strokeWidth={1.6} />
          </button>
        </div>
      </footer>

      <BookDrawer
        book={drawerBook}
        updatedDate={catalog.updated}
        isFavorite={drawerBook ? favoriteIds.includes(drawerBook.id) : false}
        onClose={() => setDrawerBook(null)}
        onToggleFavorite={toggleFavorite}
      />

      <SearchOverlay
        open={searchState.open}
        initialFocusSearch={searchState.focus}
        shelves={catalog.shelves}
        books={catalog.books}
        phone={catalog.phone}
        onClose={() => setSearchState({ open: false, focus: false })}
        onGoToShelf={(idx) => sceneRef.current?.setShelf(idx)}
        onLocateBook={handleLocateBook}
        onOpenDetails={(book) => setDrawerBook(book)}
      />

      <FavoritesDrawer
        open={favoritesOpen}
        books={favoriteBooks}
        onClose={() => setFavoritesOpen(false)}
        onLocateBook={handleLocateBook}
        onRemoveFavorite={toggleFavorite}
      />
    </div>
  );
}
