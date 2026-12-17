export const firebaseConfig = {
  apiKey: "AIzaSyAzDiMDULLrPlLcgHA5QS5yGYAEFx2HZs0",
  authDomain: "thps-gym.firebaseapp.com",
  projectId: "thps-gym",
  storageBucket: "thps-gym.firebasestorage.app",
  messagingSenderId: "992966539313",
  appId: "1:992966539313:web:9b981a61085b3ce16f7d10"
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.apiKey !== "YOUR_API_KEY" &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== "YOUR_PROJECT_ID"
  );
}
