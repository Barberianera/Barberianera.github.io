# Barberia-Nera
Premium Barber Studio
Site vitrine & réservation en ligne — Barbier premium (salon + domicile).


## Déploiement (GitHub Pages)

1. Settings → **Pages** → Branch: `main` / Folder: `/ (root)` → **Save**
2. Site en ligne sur `https://VOTRE-USER.github.io/barberia-nera/`
3. (Optionnel) Domaine personnalisé : Settings → Pages → Custom domain → `barberianera.fr`

## Personnalisation

| Élément | Où modifier |
|---|---|
| Prix & durées | `index.html` → section `#services` + `js/main.js` → `getBasePrice()` |
| Photos galerie | Remplacez les fichiers dans `images/` |
| Horaires | `js/main.js` → `renderSlots()` (startH / endH) |
| Adresse & contact | `index.html` → section `<footer>` |
| Couleurs | `css/style.css` → variables `:root` |

## Prochaines étapes

- [ ] Remplacer les photos par les vôtres
- [ ] Brancher un backend (Supabase) pour auth + RDV réels
- [ ] Webhook → Make.com → Google Sheets (suivi Excel)
- [ ] Acheter le domaine `barberianera.fr`   
