# Strength Journal & Tempo Coach (v2)

Includes the **Custom Exercise Editor** (add, tweak, reorder, remove, and add back exercises without losing progress history).

## Updating Your GitHub Repo
Replace `index.html`, `styles.css`, `app.js`, and `firebase-config.js` in your GitHub repo (`thps-hendrick-thps-gym`) with the files in this archive. Your `thps-gym` Firebase config is already pre-filled in `firebase-config.js`.

## Firestore Rules (So Custom Routines Also Sync Across Devices)
In Firebase Console → **Firestore Database → Rules**, update your rules to cover both `workoutLogs` and `routine`:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```
