# Repas de la semaine

PWA personnelle, en français : planning des repas de la semaine et liste de courses triée par magasin et par rayon.
HTML, CSS et JavaScript natifs, sans dépendance ni build. Les données restent sur l'appareil (IndexedDB).

## Lancer sur PC

```powershell
node tools/serve.mjs
```

Puis ouvrir http://localhost:8080. Les modules ES et le service worker ne fonctionnent pas en `file://`.
Pour journaliser les requêtes : `$env:SERVE_LOG='1'; node tools/serve.mjs`.

## Tests

```powershell
node --test tests/
```

## Régénérer les icônes

```powershell
node tools/make-icons.mjs
```

## Publier une nouvelle version

1. Incrémenter `APP_VERSION` dans `js/version.js` **et** `CACHE_VERSION` dans `sw.js` (un test vérifie qu'ils sont identiques).
2. Si un fichier est ajouté, l'ajouter à la liste `ASSETS` de `sw.js` (un test le vérifie aussi).
3. Publier. À l'ouverture suivante, l'app affiche « Une nouvelle version est disponible » avec un bouton « Recharger ».

## Publication sur GitHub Pages (HTTPS gratuit)

1. Installer Git (`winget install --id Git.Git -e`) et créer un compte GitHub.
2. Créer un dépôt, par exemple `repas`. Il peut être privé si votre offre GitHub le permet pour Pages ; sinon public.
   Le code est public, mais vos données ne le sont pas : elles restent dans le téléphone.
3. Dans ce dossier :
   ```powershell
   git init
   git add .
   git commit -m "Version 1.0.0"
   git branch -M main
   git remote add origin https://github.com/<utilisateur>/repas.git
   git push -u origin main
   ```
   `PROMPT-opus.md` est exclu par `.gitignore`.
4. Sur GitHub : Settings → Pages → Source « Deploy from a branch », branche `main`, dossier `/ (root)`.
5. Après une minute, l'app est en ligne sur `https://<utilisateur>.github.io/repas/`. Tous les chemins sont relatifs : le sous-dossier fonctionne.

## Installation sur le Samsung Galaxy A55

1. Ouvrir l'adresse GitHub Pages dans **Chrome**.
2. Attendre le chargement complet (le service worker met l'app en cache).
3. Menu **⋮** → **Installer l'application** (ou **Ajouter à l'écran d'accueil**, puis **Installer**).
4. L'icône « Repas » apparaît sur l'écran d'accueil. L'app s'ouvre en plein écran et fonctionne en mode avion.
5. Conseil : exporter régulièrement les données (Réglages → Exporter) et garder le fichier JSON en lieu sûr.

## Architecture

- `js/core/` : logique métier pure, testée avec Node (générateur, courses, unités, schéma, données d'exemple). Aucun accès au DOM ni à IndexedDB.
- `js/db.js` : module IndexedDB ; `js/store.js` : état en mémoire et persistance.
- `js/ui/` : une vue par onglet, plus le détail d'un créneau.
- Évolution prévue : les recettes détaillées iront dans `meal.recipe` (aujourd'hui `null`), via une migration `migrations[1]` dans `js/core/schema.js`.

### Générateur

Glouton avec score et départage pseudo-aléatoire (mulberry32, graine affichée sous le planning). Les créneaux les plus contraints sont traités d'abord.
Ordre de relâchement quand un créneau n'a aucun candidat : doublon autorisé, puis temps dépassé (repas le plus court), puis les deux, sinon créneau vide. Chaque relâchement produit un avertissement lisible.
