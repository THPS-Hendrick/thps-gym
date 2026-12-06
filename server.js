import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

function getFirebaseConfigFromEnv() {
  const appletConfigPath = path.join(__dirname, "firebase-applet-config.json");
  if (fs.existsSync(appletConfigPath)) {
    try {
      return JSON.parse(fs.readFileSync(appletConfigPath, "utf-8"));
    } catch {
      // Fall through to env vars
    }
  }

  return {
    apiKey: process.env.FIREBASE_API_KEY || "YOUR_API_KEY",
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || "",
    projectId: process.env.FIREBASE_PROJECT_ID || "YOUR_PROJECT_ID",
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "",
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || "",
    appId: process.env.FIREBASE_APP_ID || ""
  };
}

app.get("/firebase-config.js", (_req, res) => {
  const config = getFirebaseConfigFromEnv();
  res.type("application/javascript");
  res.send(`export const firebaseConfig = ${JSON.stringify(config, null, 2)};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.apiKey !== "YOUR_API_KEY" &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== "YOUR_PROJECT_ID"
  );
}
`);
});

app.use(express.static(__dirname, { dotfiles: "deny" }));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, HOST, () => {
  console.log(`Strength Journal server listening on http://${HOST}:${PORT}`);
});
