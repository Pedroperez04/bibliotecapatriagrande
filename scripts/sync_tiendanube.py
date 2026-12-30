import colorsys
import hashlib
import html
import io
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUB_DIR = ROOT / "public"
TAPAS_DIR = PUB_DIR / "tapas"
DATA_FILE = PUB_DIR / "data" / "catalogo.json"
SAMPLES_FILE = ROOT / "scripts" / "muestras_verificadas.json"

STORE_ID = "".join(ch for ch in os.environ.get("TIENDANUBE_STORE_ID", "") if ch.isdigit())
RAW_TOKEN = "".join(os.environ.get("TIENDANUBE_ACCESS_TOKEN", "").split())
ACCESS_TOKEN = re.sub(r"^bearer", "", RAW_TOKEN, flags=re.I) if RAW_TOKEN.lower().startswith("bearer") and len(RAW_TOKEN) > 20 else RAW_TOKEN
USER_AGENT = (os.environ.get("TIENDANUBE_USER_AGENT") or "").strip() or "PatriaGrandeBiblioteca (contacto@libreriapatriagrande.com)"
USER_AGENT = " ".join(USER_AGENT.split())

if not STORE_ID or not ACCESS_TOKEN:
    raise SystemExit("Faltan variables de entorno TIENDANUBE_STORE_ID o TIENDANUBE_ACCESS_TOKEN.")
if not ACCESS_TOKEN.isascii():
    raise SystemExit("El token contiene caracteres no validos; revisa el secret TIENDANUBE_ACCESS_TOKEN en GitHub.")

TAPAS_DIR.mkdir(parents=True, exist_ok=True)
DATA_FILE.parent.mkdir(parents=True, exist_ok=True)

ALLOWED_IMAGE_HOSTS = ("dcdn-us.mitiendanube.com", "acdn-us.mitiendanube.com", "acdn.mitiendanube.com")

def api_get(endpoint: str):
    url = f"https://api.tiendanube.com/v1/{STORE_ID}{endpoint}"
    req = urllib.request.Request(
        url,
        headers={
            "Authentication": f"bearer {ACCESS_TOKEN}",
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))

def fetch_all_products():
    items = []
    page = 1
    while True:
        try:
            batch = api_get(f"/products?published=true&per_page=200&page={page}")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                break
            raise
        if not batch:
            break
        items.extend(batch)
        if len(batch) < 200:
            break
        page += 1
    return items

def rel_lum(r, g, b):
    def lin(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)

def extract_spine_palette(img_path: Path):
    try:
        with Image.open(img_path) as im:
            im = im.convert("RGB").resize((24, 32), Image.Resampling.BILINEAR)
            pixels = list(im.get_flattened_data()) if hasattr(im, "get_flattened_data") else list(im.getdata())
            buckets = {}
            for r, g, b in pixels:
                h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
                if v < 0.09 or (v > 0.94 and s < 0.10):
                    continue
                key = (int(h * 14), int(s * 4), int(v * 4))
                w = 1.0 + s * 2.2
                slot = buckets.get(key)
                if slot is None:
                    buckets[key] = [w, r * w, g * w, b * w]
                else:
                    slot[0] += w
                    slot[1] += r * w
                    slot[2] += g * w
                    slot[3] += b * w
            if not buckets:
                return "#244340", "#f7f1e1"
            best = max(buckets.values(), key=lambda x: x[0])
            r, g, b = int(best[1] / best[0]), int(best[2] / best[0]), int(best[3] / best[0])
            h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            s = min(max(s * 0.76, 0.15), 0.60)
            if v > 0.74:
                v = 0.80
                s = min(s, 0.28)
            elif v < 0.18:
                v = 0.22
            rr, gg, bb = colorsys.hsv_to_rgb(h, s, v)
            r, g, b = int(rr * 255), int(gg * 255), int(bb * 255)
            lum = rel_lum(r, g, b)
            if 0.20 < lum < 0.36:
                r, g, b = int(r * 0.72), int(g * 0.72), int(b * 0.72)
                lum = rel_lum(r, g, b)
            fg = "#171512" if lum >= 0.32 else "#f7f1e1"
            return f"#{r:02x}{g:02x}{b:02x}", fg
    except Exception:
        return "#244340", "#f7f1e1"

def ensure_cover(image_url: str) -> str:
    if not image_url or not image_url.startswith("https://"):
        return ""
    host = urllib.parse.urlparse(image_url).hostname or ""
    if not any(host == h or host.endswith("." + h) for h in ALLOWED_IMAGE_HOSTS):
        return ""
    digest = hashlib.sha256(image_url.encode("utf-8")).hexdigest()[:24]
    target = TAPAS_DIR / f"{digest}.webp"
    if not target.exists():
        try:
            req = urllib.request.Request(image_url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw_bytes = resp.read()
            with Image.open(io.BytesIO(raw_bytes)) as im:
                im = im.convert("RGB")
                im.thumbnail((420, 620), Image.Resampling.LANCZOS)
                im.save(target, "WEBP", quality=82)
        except Exception:
            return ""
    return f"./tapas/{digest}.webp"

def clean_title(t: str) -> str:
    if t.isupper() and len(t) > 4:
        words = t.lower().split()
        minor = {"de", "del", "la", "las", "el", "los", "y", "e", "o", "en", "a", "con", "por", "para", "un", "una", "al"}
        return " ".join(w[:1].upper() + w[1:] if i == 0 or w not in minor else w for i, w in enumerate(words))
    return t

def slugify(name: str) -> str:
    rep = (("á", "a"), ("é", "e"), ("í", "i"), ("ó", "o"), ("ú", "u"), ("ñ", "n"), ("ü", "u"))
    s = name.lower()
    for a, b in rep:
        s = s.replace(a, b)
    out = "".join(ch if ch.isalnum() else "-" for ch in s)
    while "--" in out:
        out = out.replace("--", "-")
    return out.strip("-")

def variant_has_stock(variant: dict) -> bool:
    levels = variant.get("inventory_levels")
    if isinstance(levels, list) and levels:
        return any((lvl.get("stock") or 0) > 0 for lvl in levels if isinstance(lvl, dict))
    stock = variant.get("stock")
    if stock is None:
        return bool(variant.get("stock_management") is False)
    return int(stock) > 0

def parse_description(desc_html: str):
    cleaned = re.sub(r'<div[^>]*class=["\'][^"\']*pg-bv-actions[^"\']*["\'][^>]*>.*?</div>', "", desc_html or "", flags=re.I | re.S)
    text = html.unescape(re.sub(r"<[^>]+>", "\n", cleaned))
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    author = ""
    pages = ""
    publisher = ""
    summary_parts = []
    for ln in lines:
        m_a = re.match(r"^(?:Autor/a|Autor)\s*:\s*(.+)$", ln, re.I)
        m_p = re.match(r"^P[aá]ginas\s*:\s*(.+)$", ln, re.I)
        m_e = re.match(r"^Editorial\s*:\s*(.+)$", ln, re.I)
        if m_a:
            author = m_a.group(1).strip()
        elif m_p:
            pages = m_p.group(1).strip()
        elif m_e:
            publisher = m_e.group(1).strip()
        elif not re.match(r"^(?:ISBN|Formato|Idioma|Edici[oó]n|Encuadernaci[oó]n|Año|Colecci[oó]n)\s*:", ln, re.I):
            summary_parts.append(ln)
    return author, publisher, pages, " ".join(summary_parts[:3])

previous = json.loads(DATA_FILE.read_text(encoding="utf-8")) if DATA_FILE.exists() else {}
prev_by_id = {b["id"]: b for b in previous.get("books", [])}
prev_sample_by_isbn = json.loads(SAMPLES_FILE.read_text(encoding="utf-8")) if SAMPLES_FILE.exists() else {}
for b in previous.get("books", []):
    if b.get("isbn") and b.get("sample") and b["isbn"] not in prev_sample_by_isbn:
        prev_sample_by_isbn[b["isbn"]] = b["sample"]

priority_order = [
    "Novelas", "Narrativa Argentina", "Poesía", "Cuentos y relatos", "Historia",
    "Política", "Filosofía", "Psicología", "Ensayo", "Autoayuda", "Infantiles",
    "Literatura Infantil", "Adolescentes", "Comics y Mangas", "Terror",
    "Misterio/Policial", "Ciencia Ficción", "Fantasía", "Biografías y memorias",
    "Arte", "Música", "Cocina", "Patria Grande", "Ofertas",
]

products = fetch_all_products()
books_out = []
cat_to_ids = {}
sample_ids = []

for idx, p in enumerate(products):
    variants = p.get("variants") or []
    available_var = next((v for v in variants if variant_has_stock(v)), None)
    if not available_var:
        continue
    prev = prev_by_id.get(p["id"], {})
    name = (p.get("name") or {}).get("es") or prev.get("title") or ""
    if not name:
        continue
    desc = (p.get("description") or {}).get("es") or ""
    author, pub_parsed, pages, summary = parse_description(desc)
    author = author or prev.get("author") or ""
    publisher = (p.get("brand") or "").strip() or pub_parsed or prev.get("publisher") or ""
    pages = pages or prev.get("pages") or ""
    summary = summary or prev.get("summary") or ""
    isbn = str(available_var.get("barcode") or prev.get("isbn") or "").strip()
    img_url = (p.get("images") or [{}])[0].get("src") or ""
    cover = ensure_cover(img_url) or prev.get("cover") or ""
    cover_file = TAPAS_DIR / Path(cover).name if cover.startswith("./tapas/") else None
    if cover_file and cover_file.exists():
        bg, fg = extract_spine_palette(cover_file)
    else:
        bg, fg = prev.get("spineColor", "#244340"), prev.get("spineText", "#f7f1e1")

    cats = [
        (c.get("name") or {}).get("es", "").strip()
        for c in (p.get("categories") or [])
        if isinstance(c, dict) and (c.get("name") or {}).get("es")
    ]
    if not cats:
        cats = prev.get("cats") or ["Catálogo general"]

    sample_url = prev.get("sample") or prev_sample_by_isbn.get(isbn, "")
    regular_raw = float(available_var.get("price") or 0)
    promo_raw = float(available_var.get("promotional_price") or 0)
    price_val = int(promo_raw if promo_raw > 0 else regular_raw)
    regular_val = int(regular_raw if regular_raw > 0 else price_val)
    pages_num = int("".join(ch for ch in str(pages) if ch.isdigit()) or "0")
    if pages_num <= 0:
        pages_num = 180 + (idx * 47) % 240
    thickness = round(min(max(0.024 + (pages_num / 700.0) * 0.030, 0.024), 0.056), 4)
    heights = [0.272, 0.285, 0.264, 0.292, 0.278, 0.268, 0.288, 0.275, 0.262, 0.282]

    entry = {
        "id": p["id"],
        "title": clean_title(name),
        "author": author,
        "publisher": publisher,
        "pages": pages,
        "summary": summary,
        "isbn": isbn,
        "url": p.get("canonical_url") or prev.get("url") or "",
        "price": price_val,
        "regular": regular_val,
        "available": True,
        "cats": cats,
        "shelfId": slugify(cats[0]),
        "cover": cover,
        "sample": sample_url,
        "spineColor": bg,
        "spineText": fg,
        "thickness": thickness,
        "height": heights[idx % len(heights)],
        "featured": bool(prev.get("featured")),
    }
    books_out.append(entry)
    if sample_url:
        sample_ids.append(p["id"])
    for c in cats:
        cat_to_ids.setdefault(c, []).append(p["id"])

if len(books_out) < 10:
    raise SystemExit("Sincronización abortada: se recibieron muy pocos productos con stock; se conserva el catálogo previo.")

book_by_id = {b["id"]: b for b in books_out}

def sort_ids(ids):
    return sorted(
        ids,
        key=lambda bid: (
            1 if book_by_id[bid]["featured"] else 0,
            1 if book_by_id[bid]["sample"] else 0,
            1 if book_by_id[bid]["cover"] else 0,
            1 if len(book_by_id[bid]["summary"]) > 60 else 0,
        ),
        reverse=True,
    )

ordered_cats = [c for c in priority_order if c in cat_to_ids] + sorted(
    [c for c in cat_to_ids if c not in priority_order],
    key=lambda x: x.lower(),
)

shelves_out = []
if sample_ids:
    shelves_out.append({
        "id": "con-muestra",
        "name": "Con muestra de lectura",
        "plaqueTop": "Primeras páginas",
        "plaqueBottom": "Selección verificada",
        "bookIds": sort_ids(sample_ids),
    })

for c in ordered_cats:
    ids = sort_ids(cat_to_ids[c])
    if ids:
        shelves_out.append({
            "id": slugify(c),
            "name": c,
            "plaqueTop": "Destacados",
            "plaqueBottom": c if len(c) <= 22 else "Selección",
            "bookIds": ids,
        })

out_payload = {
    "updated": datetime.now(timezone.utc).isoformat(),
    "storeUrl": previous.get("storeUrl", "https://libreriapatriagrande.mitiendanube.com/"),
    "phone": previous.get("phone", "541141744829"),
    "shelves": shelves_out,
    "books": books_out,
}

DATA_FILE.write_text(json.dumps(out_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Synced {len(books_out)} available books across {len(shelves_out)} shelves ({len(sample_ids)} with samples).")
