// 필요한 Firebase 기능만 골라 한 파일로 묶는다 (tools/build-site.mjs)
export { initializeApp } from "firebase/app";
export { initializeAuth, connectAuthEmulator, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, setPersistence, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendEmailVerification, sendPasswordResetEmail, verifyBeforeUpdateEmail, reauthenticateWithCredential, EmailAuthProvider, updatePassword, deleteUser } from "firebase/auth";
export { getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, collection, query, where, limit, Bytes, writeBatch, setDoc, deleteDoc, serverTimestamp, deleteField } from "firebase/firestore/lite";
