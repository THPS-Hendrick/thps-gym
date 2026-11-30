# Strength Journal & Tempo Coach

A lightweight, mobile-first static web app (no build step required) pre-loaded with your 6-day morning strength & Assault Bike plan.

## Files Included
- `index.html` — App layout, guided metronome player, log review modal, and progress chart view.
- `styles.css` — Dark-mode, thumb-friendly mobile UI.
- `app.js` — Workout plan, Web Audio metronome & rep counter, rest timer, Chart.js progress graphs, and LocalStorage + Firebase Firestore sync.
- `firebase-config.js` — Paste your Firebase web config here when ready.

---

## 1. Deploy to GitHub + Free Vercel (2 Minutes)
1. Create a **Private** repository on GitHub (e.g., `strength-journal`).
2. Upload these 4 files (`index.html`, `styles.css`, `app.js`, `firebase-config.js`) to the root of the repository.
3. Go to [vercel.com](https://vercel.com), click **Add New → Project**, and import your private GitHub repository.
4. Leave Framework Preset as **Other** and click **Deploy**.
5. Open the Vercel URL on your phone and tap **Share → Add to Home Screen** so it feels like a native app.

*(The app works immediately in Local Mode even before setting up Firebase.)*

---

## 2. Hook Up Private Firebase Sync (5 Minutes)
1. Go to [console.firebase.google.com](https://console.firebase.google.com) and create a free Spark-plan project.
2. **Add a Web App:** Project Overview → Web icon (`</>`) → copy the `firebaseConfig` object and paste it into `firebase-config.js` in your GitHub repo (Vercel auto-redeploys).
3. **Enable Email/Password Auth:**
   - Go to **Build → Authentication → Sign-in method** and enable **Email/Password**.
   - Go to **Users → Add user** and create your own private email + password (this way nobody else can sign up).
4. **Enable Firestore Database:**
   - Go to **Build → Firestore Database → Create database** (Start in Production mode).
   - Go to the **Rules** tab and paste these rules so only your signed-in account can read/write your data:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/workoutLogs/{logId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

5. Open your Vercel app, tap the **Account icon (top right)**, and sign in with the email/password you created. Your workouts will now sync privately across devices.
