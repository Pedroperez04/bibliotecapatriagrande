export interface BookItem {
  id: number;
  title: string;
  author: string;
  publisher: string;
  pages: string;
  summary: string;
  isbn: string;
  url: string;
  price: number;
  regular: number;
  available: boolean;
  cats: string[];
  shelfId: string;
  cover: string;
  sample: string;
  spineColor: string;
  spineText: string;
  thickness: number;
  height: number;
  featured: boolean;
}

export interface ShelfDefinition {
  id: string;
  name: string;
  plaqueTop: string;
  plaqueBottom: string;
  bookIds: number[];
}

export interface CatalogData {
  updated: string;
  storeUrl: string;
  phone: string;
  shelves: ShelfDefinition[];
  books: BookItem[];
}

export type ViewMode = "shelves" | "desk";
export type LightMode = "mural" | "lamp";
