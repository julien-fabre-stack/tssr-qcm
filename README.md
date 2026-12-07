# QCM TSSR

PWA de révision du Graduate TSSR : QCM par drill et par compétence, sur téléphone, hors connexion.

- Questions génériques, sans aucune valeur d'un lab ni secret : `questions.json`.
- Feuille de suivi du plan (bouton 📋) : drills faits et restant à faire, `suivi.json` (titres et dates seulement).
- Progression et commentaires gardés sur l'appareil ; sauvegarde et restauration en `.json` (⬇ / ⬆).
- Aucune requête vers un autre site que le sien (politique de sécurité du navigateur).
- Déploiement par GitHub Actions vers GitHub Pages à chaque push sur `main`.

Format d'une question : `drill`, `cp`, `q`, `a` (4 réponses, la bonne en premier : l'appli les mélange), `ok` = 0, `exp`, `en`, `id`.
