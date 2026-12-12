import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, serverTimestamp, Timestamp } from "firebase/firestore";
import fs from "fs";

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "ivory-apparatus-g07pf",
    firestore: {
      rules: fs.readFileSync("firestore.rules", "utf8"),
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

const verifiedAuth = (uid: string, email = `${uid}@example.com`) =>
  testEnv.authenticatedContext(uid, { email, email_verified: true }).firestore();

const unverifiedAuth = (uid: string) =>
  testEnv.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: false }).firestore();

async function seedValidUser(uid: string) {
  const db = verifiedAuth(uid);
  await setDoc(doc(db, "users", uid), {
    uid,
    displayName: "Conan Edogawa",
    email: `${uid}@example.com`,
    photoURL: "",
    phoneMode: false,
    language: "ar",
    preferredPlayer: "drive",
    quizBestPct: 0,
    quizzesCompleted: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

describe("Firestore Security Rules - Dirty Dozen", () => {
  test("1. Rejects shadow field injection (isAdmin) on user profile create", async () => {
    const db = verifiedAuth("user1");
    await assertFails(
      setDoc(doc(db, "users", "user1"), {
        uid: "user1",
        phoneMode: false,
        language: "ar",
        preferredPlayer: "drive",
        quizBestPct: 0,
        quizzesCompleted: 0,
        isAdmin: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("2. Rejects identity spoofing (mismatched uid)", async () => {
    const db = verifiedAuth("attacker");
    await assertFails(
      setDoc(doc(db, "users", "attacker"), {
        uid: "victim",
        phoneMode: false,
        language: "ar",
        preferredPlayer: "drive",
        quizBestPct: 0,
        quizzesCompleted: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("3. Rejects unverified email accounts", async () => {
    const db = unverifiedAuth("user1");
    await assertFails(
      setDoc(doc(db, "users", "user1"), {
        uid: "user1",
        phoneMode: false,
        language: "ar",
        preferredPlayer: "drive",
        quizBestPct: 0,
        quizzesCompleted: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("4. Rejects listing /users or reading another user's PII profile", async () => {
    await seedValidUser("victim");
    const attackerDb = verifiedAuth("attacker");
    await assertFails(getDocs(collection(attackerDb, "users")));
    await assertFails(getDoc(doc(attackerDb, "users", "victim")));
  });

  test("5. Rejects ID poisoning on subcollection documents", async () => {
    await seedValidUser("user1");
    const db = verifiedAuth("user1");
    await assertFails(
      setDoc(doc(db, "users", "user1", "episodeStates", "bad.id$slash"), {
        ownerId: "user1",
        episodeId: "bad.id$slash",
        isFavorite: true,
        completed: false,
        currentSeconds: 0,
        durationSeconds: 1440,
        progressPct: 0,
        source: "drive",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("6. Rejects orphaned bookmark write when parent user doc is missing", async () => {
    const db = verifiedAuth("user1");
    await assertFails(
      setDoc(doc(db, "users", "user1", "bookmarks", "bm-1"), {
        ownerId: "user1",
        bookmarkId: "bm-1",
        episodeId: "conan-ep-1",
        seconds: 120,
        label: "Clue",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("7. Rejects client-forged timestamp instead of server request.time", async () => {
    const db = verifiedAuth("user1");
    await assertFails(
      setDoc(doc(db, "users", "user1"), {
        uid: "user1",
        phoneMode: false,
        language: "ar",
        preferredPlayer: "drive",
        quizBestPct: 0,
        quizzesCompleted: 0,
        createdAt: Timestamp.fromMillis(1000000),
        updatedAt: Timestamp.fromMillis(1000000),
      })
    );
  });

  test("8. Rejects mutating immutable ownerId or createdAt on update", async () => {
    await seedValidUser("user1");
    const db = verifiedAuth("user1");
    await assertSucceeds(
      setDoc(doc(db, "users", "user1", "episodeStates", "conan-ep-1"), {
        ownerId: "user1",
        episodeId: "conan-ep-1",
        isFavorite: false,
        completed: false,
        currentSeconds: 60,
        durationSeconds: 1440,
        progressPct: 4,
        source: "drive",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, "users", "user1", "episodeStates", "conan-ep-1"), {
        ownerId: "user2",
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("9. Rejects disallowed player engine value", async () => {
    const db = verifiedAuth("user1");
    await assertFails(
      setDoc(doc(db, "users", "user1"), {
        uid: "user1",
        phoneMode: false,
        language: "ar",
        preferredPlayer: "moktada",
        quizBestPct: 0,
        quizzesCompleted: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("10. Rejects disallowed progress source value", async () => {
    await seedValidUser("user1");
    const db = verifiedAuth("user1");
    await assertFails(
      setDoc(doc(db, "users", "user1", "episodeStates", "conan-ep-1"), {
        ownerId: "user1",
        episodeId: "conan-ep-1",
        isFavorite: false,
        completed: false,
        currentSeconds: 60,
        durationSeconds: 1440,
        progressPct: 4,
        source: "moktada",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("11. Rejects out-of-range progressPct and oversized bookmark label", async () => {
    await seedValidUser("user1");
    const db = verifiedAuth("user1");
    await assertFails(
      setDoc(doc(db, "users", "user1", "episodeStates", "conan-ep-1"), {
        ownerId: "user1",
        episodeId: "conan-ep-1",
        isFavorite: false,
        completed: false,
        currentSeconds: 60,
        durationSeconds: 1440,
        progressPct: 999,
        source: "mega",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(db, "users", "user1", "bookmarks", "bm-1"), {
        ownerId: "user1",
        bookmarkId: "bm-1",
        episodeId: "conan-ep-1",
        seconds: 120,
        label: "a".repeat(200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("12. Rejects cross-tenant subcollection list queries and invalid notification fields", async () => {
    await seedValidUser("victim");
    const attackerDb = verifiedAuth("attacker");
    await assertFails(getDocs(collection(attackerDb, "users", "victim", "bookmarks")));
    await assertFails(getDocs(collection(attackerDb, "users", "victim", "episodeStates")));
    await assertFails(getDocs(collection(attackerDb, "users", "victim", "watchDays")));

    const victimDb = verifiedAuth("victim");
    await assertFails(
      updateDoc(doc(victimDb, "users", "victim"), {
        alertFrequency: "hourly",
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(victimDb, "users", "victim"), {
        alertEmail: "x".repeat(300),
        updatedAt: serverTimestamp(),
      })
    );
  });
});
