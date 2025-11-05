// Paste your Firebase config values below, then deploy to GitHub Pages.
/*
How to get config:
Firebase console → Project settings → Your apps → Web app → SDK setup and configuration.
Enable: Authentication (Anonymous) and Firestore.
*/
window.FB = window.FB || {};
const firebaseConfig = {
  apiKey: "AIzaSyCfWf8g3PGUYwQE1vtfO0Rbs5kns8MNJWY",
  authDomain: "acv-inventory.firebaseapp.com",
  projectId: "acv-inventory",
  storageBucket: "acv-inventory.firebasestorage.app",
  messagingSenderId: "781028088486",
  appId: "1:781028088486:web:a0cc87add7093fbbc6b267",
  measurementId: "G-M36ZTXQX23"
};

(function(){
  const app = firebase.initializeApp(window.FB.config);
  const auth = firebase.auth();
  const db = firebase.firestore();
  window.FB.app = app;
  window.FB.auth = auth;
  window.FB.db = db;
})();
