// src/lib/firebasePerizinan.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyDIfc0FU66aUhOjQzDqgNTQSKXgNeFDMh4",
  authDomain: "catatan-kepulangan.firebaseapp.com",
  projectId: "catatan-kepulangan",
  storageBucket: "catatan-kepulangan.firebasestorage.app",
  messagingSenderId: "890812191262",
  appId: "1:890812191262:web:2fb3658227ad7bc22e940f"
};

// Inisialisasi Firebase aman (hindari inisialisasi ulang jika sudah ada)
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

const db = getFirestore(app);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export { app, db, auth, googleProvider };
