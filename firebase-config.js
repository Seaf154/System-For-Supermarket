    // firebase-config.js
    // Central Firebase setup used by every page in the project.

    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
    import {
    getFirestore,
    collection,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    where,
    getDocs,
    orderBy,
    serverTimestamp,
    writeBatch,
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
    import {
    getAuth,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

    const firebaseConfig = {
    apiKey: "AIzaSyA2WfhwQRX2wtBEzOwEvokuVS1zSkd380g",
    authDomain: "system-for-supermarket.firebaseapp.com",
    projectId: "system-for-supermarket",
    storageBucket: "system-for-supermarket.firebasestorage.app",
    messagingSenderId: "981077965579",
    appId: "1:981077965579:web:c3cb9e4b8f0e05b7ce400e",
    measurementId: "G-PNXR43RJK5",
    };

    const app = initializeApp(firebaseConfig);
    const db = getFirestore(app);
    const auth = getAuth(app);

    const PURCHASES_COLLECTION = "purchases";
    const PAYMENTS_COLLECTION = "payments";

    export {
    db,
    auth,
    collection,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    where,
    getDocs,
    orderBy,
    serverTimestamp,
    writeBatch,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    PURCHASES_COLLECTION,
    PAYMENTS_COLLECTION,
    };