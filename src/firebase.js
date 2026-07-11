// IKI Terminal Firebase Realtime Database (RTDB) Connector
import { initializeApp } from 'firebase/app';
import { 
  getDatabase, 
  ref, 
  set, 
  push, 
  update, 
  remove, 
  onValue, 
  get 
} from 'firebase/database';

const firebaseConfig = {
  databaseURL: "https://fahmi-com-952c2-default-rtdb.firebaseio.com/"
};

// Initialize Firebase App
const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
db.isMock = false;

// Custom Auth State Management synchronized with RTDB
let currentUser = null;
try {
  const saved = localStorage.getItem('iki_auth_current_user');
  if (saved) currentUser = JSON.parse(saved);
} catch (e) {
  console.error(e);
}

const authListeners = new Set();

function triggerAuthListeners() {
  authListeners.forEach(listener => listener(currentUser));
}

export const auth = {
  get currentUser() {
    return currentUser;
  }
};

export function onAuthStateChanged(authObj, callback) {
  authListeners.add(callback);
  setTimeout(() => callback(currentUser), 10);
  return () => {
    authListeners.delete(callback);
  };
}

export async function createUserWithEmailAndPassword(authObj, email, password) {
  // Get all users from users_auth to check duplicate
  const usersRef = ref(db, '/users_auth');
  const snapshot = await get(usersRef);
  const users = snapshot.val() || {};

  if (Object.values(users).some(u => u.email.toLowerCase() === email.toLowerCase())) {
    throw new Error('auth/email-already-in-use');
  }

  const uid = 'user_' + Math.random().toString(36).substring(2, 11);
  const username = email.split('@')[0];
  const newAccount = { uid, email, password, username, createdAt: new Date().toISOString() };

  // Write credentials and profile info to RTDB
  await set(ref(db, `/users_auth/${uid}`), newAccount);
  await set(ref(db, `/users/${uid}`), {
    uid,
    username,
    email,
    theme: 'matrix',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    createdAt: new Date().toISOString()
  });

  currentUser = { uid, email, displayName: username };
  localStorage.setItem('iki_auth_current_user', JSON.stringify(currentUser));
  triggerAuthListeners();

  return { user: currentUser };
}

export async function signInWithEmailAndPassword(authObj, email, password) {
  const usersRef = ref(db, '/users_auth');
  const snapshot = await get(usersRef);
  const users = snapshot.val() || {};

  const match = Object.values(users).find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!match) {
    throw new Error('auth/user-not-found');
  }
  if (match.password !== password) {
    throw new Error('auth/wrong-password');
  }

  currentUser = { uid: match.uid, email: match.email, displayName: match.username };
  localStorage.setItem('iki_auth_current_user', JSON.stringify(currentUser));
  triggerAuthListeners();

  return { user: currentUser };
}

export async function signOut(authObj) {
  currentUser = null;
  localStorage.removeItem('iki_auth_current_user');
  triggerAuthListeners();
  return Promise.resolve();
}

// RTDB Mappings for Firestore-like APIs
export function collection(dbObj, name) {
  return { type: 'collection', name };
}

export function doc(dbObj, collectionName, docId) {
  if (typeof dbObj === 'object' && dbObj.type === 'collection') {
    return { type: 'document', collectionName: dbObj.name, docId: collectionName };
  }
  return { type: 'document', collectionName, docId };
}

export function query(collectionRef, ...constraints) {
  return { ...collectionRef, constraints };
}

export function where(field, operator, value) {
  return { type: 'where', field, operator, value };
}

export function orderBy(field, direction = 'asc') {
  return { type: 'orderBy', field, direction };
}

export async function addDoc(collectionRef, data) {
  const collectionName = collectionRef.name;
  const dbRef = ref(db, `/${collectionName}`);
  const newRef = push(dbRef);
  const id = newRef.key;

  const newDoc = { ...data, id };
  if (collectionName === 'tasks') newDoc.taskId = id;
  if (collectionName === 'notes') newDoc.noteId = id;
  if (collectionName === 'projects') newDoc.projectId = id;
  if (collectionName === 'events') newDoc.eventId = id;
  if (collectionName === 'history') newDoc.historyId = id;

  await set(newRef, newDoc);
  return { id };
}

export async function setDoc(docRef, data, options) {
  const collectionName = docRef.collectionName;
  const docId = docRef.docId;
  const dbRef = ref(db, `/${collectionName}/${docId}`);

  if (options && options.merge) {
    await update(dbRef, data);
  } else {
    await set(dbRef, data);
  }
}

export async function updateDoc(docRef, data) {
  const collectionName = docRef.collectionName;
  const docId = docRef.docId;
  const dbRef = ref(db, `/${collectionName}/${docId}`);
  await update(dbRef, data);
}

export async function deleteDoc(docRef) {
  const collectionName = docRef.collectionName;
  const docId = docRef.docId;
  const dbRef = ref(db, `/${collectionName}/${docId}`);
  await remove(dbRef);
}

export function onSnapshot(refObj, callback) {
  if (refObj.type === 'document') {
    // Single document listener
    const dbRef = ref(db, `/${refObj.collectionName}/${refObj.docId}`);
    return onValue(dbRef, (snapshot) => {
      const data = snapshot.val();
      const exists = snapshot.exists();
      callback({
        exists: () => exists,
        data: () => data
      });
    });
  } else {
    // Query / Collection listener
    const collectionName = refObj.name || refObj.collectionName;
    const dbRef = ref(db, `/${collectionName}`);

    return onValue(dbRef, (snapshot) => {
      const rawVal = snapshot.val() || {};
      const docs = [];

      Object.keys(rawVal).forEach(key => {
        const item = rawVal[key];
        let matches = true;

        if (refObj.constraints) {
          for (const c of refObj.constraints) {
            if (c.type === 'where') {
              if (c.operator === '==' && item[c.field] !== c.value) {
                matches = false;
              }
            }
          }
        }

        if (matches) {
          docs.push({
            id: key,
            data: () => ({ ...item, id: key })
          });
        }
      });

      callback({ docs });
    });
  }
}

export const isFirebaseConfigured = true;
