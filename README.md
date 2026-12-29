# Biblioteca Virtual · Librería Patria Grande

Biblioteca virtual interactiva en 3D construida con **React, TypeScript, Three.js y Vite**, integrada con el catálogo de **Tiendanube** y preparada para despliegue estático gratuito en **GitHub Pages**.

## Características

- **Dos vistas conectadas por zoom con física de muelles:** estanterías de madera 3D navegables con profundidad de campo lateral y primer plano de escritorio con lámpara de lectura en latón y verde petróleo.
- **Identidad de Librería Patria Grande:** pared con el mural ilustrado crema (`#f9fae8`), logo original y alternancia instantánea entre *luz de mural* y *luz cálida de lámpara*.
- **Catálogo completo:** carga perezosa de muebles 3D y portadas para recorrer más de 2.200 libros reales con stock en 48 categorías sin perder fluidez.
- **Ficha editorial y descubrimiento:** buscador por título, autor, editorial e ISBN con salto directo al estante, biblioteca personal de deseados local (`localStorage`), enlace a muestras oficiales verificadas y compra directa en Tiendanube.
- **Seguridad y despliegue gratuito:** sin credenciales en el cliente, validación estricta de URLs `https://`, política CSP en `index.html` y actualización diaria del catálogo mediante GitHub Actions con secretos cifrados.

## Desarrollo local

```powershell
npm install
npm run dev
```

Compilación de producción:

```powershell
npm run build
```
