declare module 'firebase/app' {
  export const initializeApp: any;
  export const getApps: any;
  export const getApp: any;
}

declare module 'firebase/firestore' {
  export const getFirestore: any;
  export const collection: any;
  export const addDoc: any;
  export const getDocs: any;
  export const deleteDoc: any;
  export const doc: any;
  export const updateDoc: any;
  export const query: any;
  export const orderBy: any;
  export const setDoc: any;
  export const getDoc: any;
  export const where: any;
  export const onSnapshot: any;
}

declare module 'firebase/auth' {
  export const getAuth: any;
  export const GoogleAuthProvider: any;
  export const signInWithPopup: any;
  export const signOut: any;
  export const onAuthStateChanged: any;
  export type User = any;
}
