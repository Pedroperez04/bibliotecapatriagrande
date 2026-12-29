import { ExternalLink, Trash2, X } from "lucide-react";
import type { BookItem } from "../types/library";
import { safeHttpsUrl } from "../utils/security";

interface FavoritesDrawerProps {
  open: boolean;
  books: BookItem[];
  onClose: () => void;
  onLocateBook: (book: BookItem) => void;
  onRemoveFavorite: (bookId: number) => void;
}

export function FavoritesDrawer({
  open,
  books,
  onClose,
  onLocateBook,
  onRemoveFavorite,
}: FavoritesDrawerProps) {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="book-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Mi biblioteca"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <span className="drawer-kicker">Mi biblioteca ({books.length})</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar Mi biblioteca">
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="drawer-body">
          {books.length === 0 ? (
            <div className="empty-state">
              <p>Todavía no guardaste libros. Tocá un ejemplar y guardalo para armar tu estante personal.</p>
            </div>
          ) : (
            <div className="favorites-list">
              {books.map((book) => {
                const storeHref = safeHttpsUrl(book.url);
                return (
                  <div key={book.id} className="result-row">
                    {book.cover ? (
                      <img src={book.cover} alt="" className="result-thumb" />
                    ) : (
                      <div className="result-thumb" />
                    )}
                    <div className="result-info">
                      <div className="result-title">{book.title}</div>
                      <div className="result-sub">{book.author}</div>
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
                        Ver
                      </button>
                      {storeHref && (
                        <a
                          href={storeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="icon-btn"
                          aria-label={`Comprar ${book.title} en Tiendanube`}
                          title="Comprar en Tiendanube"
                        >
                          <ExternalLink size={15} strokeWidth={1.6} />
                        </a>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onRemoveFavorite(book.id)}
                        aria-label={`Quitar ${book.title}`}
                      >
                        <Trash2 size={15} strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
