import { Bookmark, BookOpenText, ExternalLink, X } from "lucide-react";
import type { BookItem } from "../types/library";
import { safeHttpsUrl } from "../utils/security";

interface BookDrawerProps {
  book: BookItem | null;
  updatedDate: string;
  isFavorite: boolean;
  onClose: () => void;
  onToggleFavorite: (bookId: number) => void;
}

function formatPrice(value: number): string {
  if (!value) return "";
  return value.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  });
}

function formatDate(iso: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function BookDrawer({
  book,
  updatedDate,
  isFavorite,
  onClose,
  onToggleFavorite,
}: BookDrawerProps) {
  if (!book) return null;

  const formattedPrice = formatPrice(book.price);
  const storeHref = safeHttpsUrl(book.url);
  const sampleHref = safeHttpsUrl(book.sample);
  const sampleLabel = sampleHref.toLowerCase().endsWith(".pdf")
    ? "Leer primer capítulo"
    : "Leer muestra";

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="book-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={book.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <span className="drawer-kicker">{book.cats[0] ?? "Catálogo"}</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar ficha">
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-hero">
            {book.cover && <img src={book.cover} alt={book.title} className="drawer-cover" />}
            <div className="drawer-meta">
              <h2 className="drawer-title">{book.title}</h2>
              {book.author && <p className="drawer-author">{book.author}</p>}
              {formattedPrice && (
                <div className="drawer-price-block">
                  <span className="drawer-price">{formattedPrice}</span>
                  {updatedDate && (
                    <span className="drawer-price-note">
                      Ref. catálogo {formatDate(updatedDate)} · precio definitivo en tienda
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="drawer-actions">
            {storeHref && (
              <a
                href={storeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary"
              >
                <span>Comprar en Tiendanube</span>
                <ExternalLink size={15} strokeWidth={1.7} />
              </a>
            )}

            <div className="drawer-secondary-row">
              {sampleHref && (
                <a
                  href={sampleHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                >
                  <BookOpenText size={15} strokeWidth={1.7} />
                  <span>{sampleLabel}</span>
                </a>
              )}
              <button
                type="button"
                className={`btn-secondary ${isFavorite ? "is-saved" : ""}`}
                onClick={() => onToggleFavorite(book.id)}
              >
                <Bookmark size={15} strokeWidth={1.7} fill={isFavorite ? "currentColor" : "none"} />
                <span>{isFavorite ? "En Mi biblioteca" : "Guardar"}</span>
              </button>
            </div>
          </div>

          {book.summary && (
            <section className="drawer-section">
              <h3 className="drawer-section-title">Sinopsis</h3>
              <p className="drawer-summary">{book.summary}</p>
            </section>
          )}

          <dl className="drawer-specs">
            {book.publisher && (
              <>
                <dt>Editorial</dt>
                <dd>{book.publisher}</dd>
              </>
            )}
            {book.pages && (
              <>
                <dt>Páginas</dt>
                <dd>{book.pages}</dd>
              </>
            )}
            {book.isbn && (
              <>
                <dt>ISBN</dt>
                <dd className="mono">{book.isbn}</dd>
              </>
            )}
          </dl>
        </div>
      </aside>
    </div>
  );
}
