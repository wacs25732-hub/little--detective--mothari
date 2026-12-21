import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  getDocs,
  collection,
  limit,
  query,
  setDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
  where,
} from "firebase/firestore";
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
    await assertFails(getDocs(collection(attackerDb, "users", "victim", "watchNotes")));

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

  test("13. Enforces strict validation and owner-only isolation on watchNotes", async () => {
    await seedValidUser("user1");
    const db = verifiedAuth("user1");
    await assertSucceeds(
      setDoc(doc(db, "users", "user1", "watchNotes", "note-1"), {
        ownerId: "user1",
        noteId: "note-1",
        episodeId: "conan-ep-1",
        category: "theory",
        title: "Black Coat Suspect",
        content: "Gin and Vodka spotted near Tropical Land.",
        timestampSeconds: 615,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(db, "users", "user1", "watchNotes", "note-2"), {
        ownerId: "user1",
        noteId: "note-2",
        episodeId: "conan-ep-1",
        category: "invalid_cat",
        title: "Test",
        content: "Valid body",
        timestampSeconds: -1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(db, "users", "user1", "watchNotes", "note-3"), {
        ownerId: "user1",
        noteId: "note-3",
        episodeId: "conan-ep-1",
        category: "note",
        title: "Too Big",
        content: "x".repeat(2500),
        timestampSeconds: -1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, "users", "user1", "watchNotes", "note-1"), {
        episodeId: "conan-ep-2",
        updatedAt: serverTimestamp(),
      })
    );
    const attackerDb = verifiedAuth("attacker");
    await assertFails(getDoc(doc(attackerDb, "users", "user1", "watchNotes", "note-1")));
  });

  test("14. Allows public reads on catalog but enforces verified staff RBAC and isolation on catalog mutations", async () => {
    const primaryAdminDb = verifiedAuth("admin-uid", "wacs25732@gmail.com");
    const regularUserDb = verifiedAuth("regular-user", "member@example.com");
    const unverifiedAdminDb = testEnv
      .authenticatedContext("spoof-uid", { email: "wacs25732@gmail.com", email_verified: false })
      .firestore();

    // Primary admin can create show, episode, tombstone, and staff-only note
    await assertSucceeds(
      setDoc(doc(primaryAdminDb, "catalogShows", "conan-episodes"), {
        id: "conan-episodes",
        title: "Detective Conan Episodes",
        description: "Main anime episodes.",
        coverImage: "conan-main",
        releaseYear: "1996",
        status: "ongoing",
        imdbRating: "8.5",
        genres: ["Mystery"],
        updatedBy: "admin-uid",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      setDoc(doc(primaryAdminDb, "catalogShows", "conan-episodes", "episodes", "conan-ep-1"), {
        id: "conan-ep-1",
        showId: "conan-episodes",
        title: "Roller Coaster Murder Case",
        link: "https://drive.google.com/file/d/abc/view",
        seasonNumber: 1,
        episodeNumber: 1,
        watchLinks: [{ quality: "Google Drive", url: "https://drive.google.com/file/d/abc/view" }],
        downloadLinks: [],
        staff: "Mothari Subs",
        description: "First case.",
        type: "manga",
        coverImage: "conan-main",
        duration: "24:00",
        releaseDate: "1996-01-08",
        status: "published",
        arc: "Prologue",
        orderIndex: 1,
        updatedBy: "admin-uid",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      setDoc(doc(primaryAdminDb, "catalogEpisodeNotes", "conan-ep-1"), {
        episodeId: "conan-ep-1",
        adminNotes: "Internal staff check",
        updatedBy: "admin-uid",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Public visitor & regular user can read & list bounded public catalog
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(regularUserDb, "catalogShows", "conan-episodes")));
    await assertSucceeds(getDoc(doc(regularUserDb, "catalogShows", "conan-episodes", "episodes", "conan-ep-1")));
    await assertSucceeds(getDocs(query(collection(anonDb, "catalogTombstones"), limit(1500))));
    await assertSucceeds(getDocs(query(collection(anonDb, "catalogShows"), limit(50))));
    await assertSucceeds(
      getDocs(
        query(
          collection(anonDb, "catalogShows", "conan-episodes", "episodes"),
          where("showId", "==", "conan-episodes"),
          limit(2000)
        )
      )
    );
    await assertFails(getDocs(collection(anonDb, "catalogTombstones")));

    // Non-staff CANNOT read internal staff notes or write catalog/staff docs
    await assertFails(getDoc(doc(regularUserDb, "catalogEpisodeNotes", "conan-ep-1")));
    await assertFails(
      setDoc(doc(regularUserDb, "catalogTombstones", "conan-ep-1"), {
        episodeId: "conan-ep-1",
        showId: "conan-episodes",
        deletedBy: "regular-user",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(regularUserDb, "catalogStaff", "regular-user"), {
        uid: "regular-user",
        role: "admin",
        label: "Self escalation",
        grantedBy: "regular-user",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(unverifiedAdminDb, "catalogShows", "conan-movies"), {
        id: "conan-movies",
        title: "Movies",
        description: "Movies",
        coverImage: "",
        releaseYear: "1997",
        status: "ongoing",
        imdbRating: "8.5",
        genres: ["Movie"],
        updatedBy: "spoof-uid",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  test("15. Enforces monotonic XP progression, bounded reads, and owner isolation on /detectiveLeaderboard", async () => {
    await seedValidUser("sleuth1");
    const sleuthDb = verifiedAuth("sleuth1");
    const attackerDb = verifiedAuth("attacker");
    const anonDb = testEnv.unauthenticatedContext().firestore();

    await assertSucceeds(
      setDoc(doc(sleuthDb, "detectiveLeaderboard", "sleuth1"), {
        uid: "sleuth1",
        displayName: "Shinichi Kudo",
        photoURL: "",
        totalXp: 240,
        gamesPlayed: 3,
        bestStreak: 5,
        casesSolved: 1,
        quizBestPct: 80,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Public/anon can read & list bounded leaderboard, but unbounded list is rejected
    await assertSucceeds(getDocs(query(collection(anonDb, "detectiveLeaderboard"), limit(25))));
    await assertFails(getDocs(collection(anonDb, "detectiveLeaderboard")));

    // Rejects decreasing XP or hijacking another user's row
    await assertFails(
      updateDoc(doc(sleuthDb, "detectiveLeaderboard", "sleuth1"), {
        totalXp: 100,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(attackerDb, "detectiveLeaderboard", "sleuth1"), {
        totalXp: 9999,
        updatedAt: serverTimestamp(),
      })
    );

    // Monotonic upward update succeeds
    await assertSucceeds(
      updateDoc(doc(sleuthDb, "detectiveLeaderboard", "sleuth1"), {
        totalXp: 360,
        gamesPlayed: 4,
        updatedAt: serverTimestamp(),
      })
    );
  });
});


