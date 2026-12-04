# Sources des scènes 3D du site

- `dakota3d.js` → `public/assets/js/dakota-3d.js` (modèle du drone de levage, page /lift)
- `demo-surveillance.js` → `public/assets/js/demo-surveillance.js` (démo des 4 scénarios, page /surveillance)

Construire (Node.js) :

```
npm install three esbuild
npx esbuild src3d/dakota3d.js --bundle --minify --format=esm --target=es2019 --outfile=public/assets/js/dakota-3d.js
npx esbuild src3d/demo-surveillance.js --bundle --minify --format=esm --target=es2019 --outfile=public/assets/js/demo-surveillance.js
```

Après une reconstruction, changer le `?v=` de l'appel au script dans la page (les fichiers de /assets sont gardés une semaine en cache).
