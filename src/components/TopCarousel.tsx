import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  LampDesk,
  List,
  Search,
  ExternalLink,
} from "lucide-react";
import type { LightMode, ViewMode } from "../types/library";

interface TopCarouselProps {
  viewMode: ViewMode;
  lightMode: LightMode;
  prevLabel: string | null;
  activeLabel: string;
  nextLabel: string | null;
  favoritesCount: number;
  storeUrl: string;
  onSelectPrev: () => void;
  onSelectNext: () => void;
  onBackToShelves: () => void;
  onOpenSearch: () => void;
  onOpenList: () => void;
  onOpenDetails: () => void;
  onOpenFavorites: () => void;
  onToggleLight: () => void;
}

export function TopCarousel({
  viewMode,
  lightMode,
  prevLabel,
  activeLabel,
  nextLabel,
  favoritesCount,
  storeUrl,
  onSelectPrev,
  onSelectNext,
  onBackToShelves,
  onOpenSearch,
  onOpenList,
  onOpenDetails,
  onOpenFavorites,
  onToggleLight,
}: TopCarouselProps) {
  return (
    <header className="top-chrome">
      <div className="chrome-row">
        <div className="chrome-group chrome-left">
          {viewMode === "desk" ? (
            <button
              type="button"
              className="icon-btn"
              onClick={onBackToShelves}
              aria-label="Volver a las estanterías"
              title="Volver a las estanterías"
            >
              <ArrowLeft size={18} strokeWidth={1.6} />
            </button>
          ) : (
            <a
              href={storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="brand-link"
              aria-label="Librería Patria Grande - Ir a la tienda"
              title="Ir a la tienda Tiendanube"
            >
              <img src="./assets/logo.webp" alt="Librería Patria Grande" className="brand-logo" />
            </a>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenList}
            aria-label="Ver catálogo en lista"
            title="Índice y lista"
          >
            <List size={18} strokeWidth={1.6} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSearch}
            aria-label="Buscar libros"
            title="Buscar libros"
          >
            <Search size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="chrome-group chrome-right">
          {viewMode === "desk" && (
            <button
              type="button"
              className="icon-btn"
              onClick={onOpenDetails}
              aria-label="Ver ficha del libro"
              title="Ficha del libro"
            >
              <BookOpen size={18} strokeWidth={1.6} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenFavorites}
            aria-label={`Mi biblioteca (${favoritesCount} guardados)`}
            title="Mi biblioteca"
          >
            <Bookmark size={18} strokeWidth={1.6} />
            {favoritesCount > 0 && <span className="icon-count">{favoritesCount}</span>}
          </button>
          <button
            type="button"
            className={`icon-btn ${lightMode === "lamp" ? "is-active" : ""}`}
            onClick={onToggleLight}
            aria-label={lightMode === "lamp" ? "Cambiar a luz de mural" : "Encender luz de lámpara"}
            title={lightMode === "lamp" ? "Luz de mural" : "Luz de lámpara"}
          >
            <LampDesk size={18} strokeWidth={1.6} />
          </button>
          <a
            href={storeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="icon-btn"
            aria-label="Abrir tienda Patria Grande"
            title="Volver a Tiendanube"
          >
            <ExternalLink size={17} strokeWidth={1.6} />
          </a>
        </div>
      </div>

      <nav className="title-carousel" aria-label={viewMode === "shelves" ? "Estanterías" : "Libros del estante"}>
        <button
          type="button"
          className="carousel-side carousel-prev"
          onClick={onSelectPrev}
          disabled={!prevLabel}
          tabIndex={prevLabel ? 0 : -1}
        >
          {prevLabel ?? ""}
        </button>

        <h1 className="carousel-active">{activeLabel}</h1>

        <button
          type="button"
          className="carousel-side carousel-next"
          onClick={onSelectNext}
          disabled={!nextLabel}
          tabIndex={nextLabel ? 0 : -1}
        >
          {nextLabel ?? ""}
        </button>
      </nav>
    </header>
  );
}
