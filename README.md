# Barberia Nera

Site vitrine et demande de réservation pour Barberia Nera.

## Fichiers principaux

- `index.html` : page d’accueil (nom en minuscules, requis pour GitHub Pages).
- `css/style.css` : styles du site et photo de couverture.
- `js/config.js` : tarifs d’exemple en TND, horaires et fuseau `Africa/Tunis`.
- `js/main.js` : galerie, menu et formulaire de réservation.
- `supabase/` : schéma SQL et fonction Edge pour le backend.

## Photos

Les photos actuellement présentes à la racine du dépôt sont :

- `1.jpg` : image de couverture.
- `2.jpg` à `6.jpg` : galerie.

Les fichiers `7.jpg` et `8.jpg` ne sont pas encore présents dans le dépôt. Ajoutez-les à la racine si vous souhaitez les afficher aussi dans la galerie.

## Publication GitHub Pages

Dans GitHub, ouvrez **Settings → Pages** et choisissez **Deploy from a branch**, branche `main`, dossier `/(root)`, puis **Save**.

Le dépôt s'appelle `Barberianera.github.io`, donc l'adresse attendue est :

https://barberianera.github.io/

## Configuration importante

Les tarifs et le supplément à domicile dans `js/config.js` sont des valeurs d'exemple en TND : vérifiez-les avant d'accepter des réservations. Le fuseau horaire est configuré sur `Africa/Tunis`.

Le formulaire nécessite un projet Supabase correctement configuré et les secrets serveur documentés dans le dossier `supabase`. La clé `service_role` ne doit jamais être publiée dans les fichiers du site.
