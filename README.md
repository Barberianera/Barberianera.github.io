# Barberia Nera

Site vitrine et réservation en ligne.

## Fichiers principaux

- `index.html` : page d’accueil.
- `css/style.css` : styles du site.
- `js/config.js` : tarifs, horaires, fuseau tunisien et URL du service Google Apps Script.
- `js/main.js` : affichage des services, calendrier et formulaire de réservation.

## Photos

- `1.jpg` : image de couverture.
- `2.jpg` à `8.jpg` : galerie.

## Réservations Google Sheets

Le site utilise Google Apps Script comme service de réservation et la feuille Google nommée `Bookings`.

- Fuseau horaire : `Africa/Tunis`.
- Horaires configurés : lundi à samedi, 09:00–19:00 ; dimanche fermé.
- Un seul rendez-vous à la fois.
- Durées et tarifs en TND configurés dans `js/config.js`.
- Les créneaux sont lus depuis Apps Script ; les réservations sont envoyées au script.
- Le script doit bloquer la durée du service et les 10 minutes de pause qui suivent.

### Important : activer JSONP côté Apps Script

Google Apps Script Content Service ne fournit pas une API CORS classique pour les appels navigateur. Le site utilise donc JSONP pour lire les disponibilités. Dans le projet Apps Script, modifiez `doGet(e)` pour retourner JSONP lorsque le paramètre `callback` est fourni :

```javascript
function doGet(e) {
  try {
    const action = e.parameter.action;
    let data;

    if (action === "services") {
      data = SERVICES;
    } else if (action === "availability") {
      data = {
        date: e.parameter.date,
        service: e.parameter.service,
        availableSlots: getAvailableSlots(e.parameter.date, e.parameter.service)
      };
    } else {
      data = { error: "Unknown action." };
    }

    return jsonpOutput(data, e.parameter.callback);
  } catch (error) {
    return jsonpOutput({ error: error.message }, e.parameter.callback);
  }
}

function jsonpOutput(data, callback) {
  const json = JSON.stringify(data);
  if (callback && /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}
```

Keep the existing `doPost(e)` that accepts JSON in `e.postData.contents`. The website sends it as `text/plain` to avoid a browser preflight request. The page then checks availability again to verify that the selected slot became blocked.

After editing Apps Script, save and deploy a **new version** of the existing web app deployment. Keep execution as you and access set to anyone. Do not create a new deployment URL unless necessary.

### Testing

1. Open the live site.
2. Select a service and a future date.
3. Confirm that available times appear.
4. Submit a test booking with your own contact details.
5. Check the `Bookings` tab in Google Sheets.
6. Confirm that the appointment and the 10-minute break are blocked on a second availability check.

Do not use real customer bookings until the end-to-end test succeeds. The current public Apps Script endpoint is not protected against spam or automated abuse; add abuse controls before broad public promotion.

## GitHub Pages

Expected address: https://barberianera.github.io/
