// Paste your Firebase config values below, then deploy to GitHub Pages.
/*
How to get config:
Firebase console → Project settings → Your apps → Web app → SDK setup and configuration.
Enable: Authentication (Anonymous) and Firestore.
*/
window.FB = window.FB || {};
window.FB.config = {
  apiKey: "PASTE_HERE",
  authDomain: "PASTE_HERE.firebaseapp.com",
  projectId: "PASTE_HERE",
  storageBucket: "PASTE_HERE.appspot.com",
  messagingSenderId: "PASTE_HERE",
  appId: "PASTE_HERE"
};

(function(){
  const app = firebase.initializeApp(window.FB.config);
  const auth = firebase.auth();
  const db = firebase.firestore();
  window.FB.app = app;
  window.FB.auth = auth;
  window.FB.db = db;
})();