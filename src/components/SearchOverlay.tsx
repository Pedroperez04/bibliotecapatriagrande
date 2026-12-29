import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Search, X } from "lucide-react";
import type { BookItem, ShelfDefinition } from "../types/library";
import { safeHttpsUrl } from "../utils/security";

interface SearchOverlayProps {
  open: boolean;
  initialFocusSearch: boolean;
  shelves: ShelfDefinition[];
  books: BookItem[];
  phone: string;
  onClose: () => void;
  onGoToShelf: (shelfIndex: number) => void;
  onLocateBook: (book: BookItem) => void;
  onOpenDetails: (book: BookItem) => void;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const PAGE_STEP = 60;

export function SearchOverlay({
  open,
  initialFocusSearch,
  shelves,
  books,
  phone,
  onClose,
  onGoToShelf,
  onLocateBook,
  onOpenDetails,
}: SearchOverlayProps) {
  const [query, setQuery] = useState("");
  const [selectedShelfId, setSelectedShelfId] = useState<string>("all");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  const indexed = useMemo(
    () =>
      books.map((b) => ({
        book: b,
        haystack: normalizeText([b.title, b.author, b.publisher, b.isbn, b.summary].join(" ")),
      })),
    [books],
  );

  const shelfIdSetMap = useMemo(() => {
    const map = new Map<string, Set<number>>();
    for (const s of shelves) {
      map.set(s.id, new Set(s.bookIds));
    }
    return map;
  }, [shelves]);

  const filtered = useMemo(() => {
    const q = normalizeText(query.trim());
    const words = q ? q.split(/\s+/) : [];
    const allowedIds = selectedShelfId === "all" ? null : shelfIdSetMap.get(selectedShelfId) ?? null;
    const out: BookItem[] = [];
    for (const entry of indexed) {
      if (allowedIds && !allowedIds.has(entry.book.id)) continue;
      if (words.length && !words.every((w) => entry.haystack.includes(w))) continue;
      out.push(entry.book);
    }
    return out;
  }, [indexed, query, selectedShelfId, shelfIdSetMap]);

  useEffect(() => {
    setVisibleLimit(PAGE_STEP);
  }, [query, selectedShelfId, open]);

  if (!open) return null;

  const selectedShelfIndex = shelves.findIndex((s) => s.id === selectedShelfId);
  const cleanPhone = phone.replace(/[^\d]/g, "");
  const whatsappText = encodeURIComponent(
    query.trim()
      ? `Hola Librería Patria Grande, busqué "${query.trim()}" en la biblioteca virtual y no lo encontré. ¿Se puede conseguir a pedido?`
      : "Hola Librería Patria Grande, quería consultar para encargar un libro a pedido.",
  );
  const whatsappHref = cleanPhone ? safeHttpsUrl(`https://wa.me/${cleanPhone}?text=${whatsappText}`) : "";

  const visibleBooks = filtered.slice(0, visibleLimit);

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <section
        className="search-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Buscar y explorar catálogo"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <span className="drawer-kicker">Explorar biblioteca ({books.length} libros)</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar buscador">
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="search-input-wrap">
          <Search size={16} strokeWidth={1.7} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título, autor, editorial o ISBN"
            autoFocus={initialFocusSearch}
            className="search-input"
          />
        </div>

        <div className="shelf-tabs" role="tablist" aria-label="Filtrar por estantería">
          <button
            type="button"
            role="tab"
            aria-selected={selectedShelfId === "all"}
            className={`shelf-tab ${selectedShelfId === "all" ? "is-selected" : ""}`}
            onClick={() => setSelectedShelfId("all")}
          >
            Todos ({books.length})
          </button>
          {shelves.map((shelf) => (
            <button
              key={shelf.id}
              type="button"
              role="tab"
              aria-selected={selectedShelfId === shelf.id}
              className={`shelf-tab ${selectedShelfId === shelf.id ? "is-selected" : ""}`}
              onClick={() => setSelectedShelfId(shelf.id)}
            >
              {shelf.name} ({shelf.bookIds.length})
            </button>
          ))}
        </div>

        {selectedShelfIndex >= 0 && (
          <div className="shelf-jump-bar">
            <span>Estantería: {shelves[selectedShelfIndex].name}</span>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                onGoToShelf(selectedShelfIndex);
                onClose();
              }}
            >
              Ir a este mueble 3D
            </button>
          </div>
        )}

        <div className="search-results">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <p>No encontramos coincidencias en el catálogo actual.</p>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  <span>¿No lo encontraste? Pedínoslo por WhatsApp</span>
                  <ExternalLink size={15} strokeWidth={1.7} />
                </a>
              )}
            </div>
          ) : (
            <>
              {visibleBooks.map((book) => (
                <div key={book.id} className="result-row">
                  {book.cover ? (
                    <img src={book.cover} alt="" className="result-thumb" loading="lazy" />
                  ) : (
                    <div className="result-thumb" />
                  )}
                  <div className="result-info">
                    <div className="result-title">{book.title}</div>
                    <div className="result-sub">
                      {[book.author, book.publisher, book.sample ? "Con muestra" : ""]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <div className="result-actions">
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => {
                        onLocateBook(book);
                        onClose();
                      }}
                    >
                      Ver en estante
                    </button>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => {
                        onOpenDetails(book);
                        onClose();
                      }}
                    >
                      Ficha
                    </button>
                  </div>
                </div>
              ))}
              {visibleLimit < filtered.length && (
                <button
                  type="button"
                  className="btn-secondary load-more-btn"
                  onClick={() => setVisibleLimit((v) => v + PAGE_STEP)}
                >
                  Mostrar más ({filtered.length - visibleLimit} restantes)
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
