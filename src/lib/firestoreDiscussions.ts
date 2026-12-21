import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './auth';
import {
  BLUEPRINT_MAX_PHOTO_URL,
  ensureUserProfileDoc,
  isValidBlueprintId,
} from './firestoreVault';
import { getEffectiveMemberIdentity, sanitizeAvatarUrl } from './memberProfile';

// Validation Synchronicity constants matching firebase-blueprint.json & firestore.rules
export const DISCUSSION_COLLECTION = 'discussions';
export const DISCUSSION_MAX_TITLE = 120;
export const DISCUSSION_MAX_BODY = 3000;
export const DISCUSSION_MAX_REPLY = 1500;
export const DISCUSSION_MAX_DISPLAY_NAME = 60;
export const DISCUSSION_LIST_LIMIT = 50;
export const DISCUSSION_REPLIES_LIMIT = 100;

export type DiscussionCategory =
  | 'general'
  | 'theory'
  | 'episode'
  | 'movie'
  | 'character';

export interface DiscussionTopic {
  topicId: string;
  ownerId: string;
  displayName: string;
  photoURL: string;
  title: string;
  body: string;
  category: DiscussionCategory;
  spoiler: boolean;
  replyCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DiscussionReply {
  replyId: string;
  topicId: string;
  ownerId: string;
  displayName: string;
  photoURL: string;
  content: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const VALID_CATEGORIES = new Set<DiscussionCategory>([
  'general',
  'theory',
  'episode',
  'movie',
  'character',
]);

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function getRealDisplayName(user: User): string {
  const identity = getEffectiveMemberIdentity(user, 'عضو المحقق');
  return (identity.displayName || 'عضو المحقق').slice(0, DISCUSSION_MAX_DISPLAY_NAME);
}

function getSafePhotoURL(user: User): string {
  const identity = getEffectiveMemberIdentity(user);
  const safe = sanitizeAvatarUrl(identity.photoURL);
  return safe.slice(0, BLUEPRINT_MAX_PHOTO_URL);
}

function makeId(prefix: 'dsc' | 'rpl'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function fetchDiscussionTopics(
  maxCount = DISCUSSION_LIST_LIMIT
): Promise<DiscussionTopic[]> {
  const safeLimit = Math.max(1, Math.min(DISCUSSION_LIST_LIMIT, Math.floor(maxCount)));
  try {
    const q = query(
      collection(db, DISCUSSION_COLLECTION),
      orderBy('updatedAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const cat = VALID_CATEGORIES.has(d.category as DiscussionCategory)
        ? (d.category as DiscussionCategory)
        : 'general';
      return {
        topicId: typeof d.topicId === 'string' ? d.topicId : docSnap.id,
        ownerId: typeof d.ownerId === 'string' ? d.ownerId : '',
        displayName: typeof d.displayName === 'string' && d.displayName.trim() ? d.displayName : 'عضو',
        photoURL: typeof d.photoURL === 'string' ? d.photoURL : '',
        title: typeof d.title === 'string' ? d.title : '',
        body: typeof d.body === 'string' ? d.body : '',
        category: cat,
        spoiler: Boolean(d.spoiler),
        replyCount: Math.max(0, Math.floor(Number(d.replyCount || 0))),
        createdAtMs: toMs(d.createdAt),
        updatedAtMs: toMs(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, DISCUSSION_COLLECTION);
  }
}

export async function createDiscussionTopic(
  user: User,
  input: {
    title: string;
    body: string;
    category: DiscussionCategory;
    spoiler: boolean;
  }
): Promise<DiscussionTopic> {
  if (!user || !user.emailVerified || !isValidBlueprintId(user.uid)) {
    throw new Error('Verified Google account required.');
  }
  const title = input.title.trim().slice(0, DISCUSSION_MAX_TITLE);
  const body = input.body.trim().slice(0, DISCUSSION_MAX_BODY);
  if (title.length < 2) throw new Error('Title too short.');
  if (body.length < 2) throw new Error('Body too short.');

  const category: DiscussionCategory = VALID_CATEGORIES.has(input.category)
    ? input.category
    : 'general';

  await ensureUserProfileDoc(user);

  const topicId = makeId('dsc');
  const displayName = getRealDisplayName(user);
  const photoURL = getSafePhotoURL(user);
  const path = `${DISCUSSION_COLLECTION}/${topicId}`;

  try {
    await setDoc(doc(db, DISCUSSION_COLLECTION, topicId), {
      topicId,
      ownerId: user.uid,
      displayName,
      photoURL,
      title,
      body,
      category,
      spoiler: Boolean(input.spoiler),
      replyCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
  return {
    topicId,
    ownerId: user.uid,
    displayName,
    photoURL,
    title,
    body,
    category,
    spoiler: Boolean(input.spoiler),
    replyCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function deleteDiscussionTopic(topicId: string): Promise<void> {
  if (!isValidBlueprintId(topicId)) return;
  const path = `${DISCUSSION_COLLECTION}/${topicId}`;
  try {
    await deleteDoc(doc(db, DISCUSSION_COLLECTION, topicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchDiscussionReplies(
  topicId: string,
  maxCount = DISCUSSION_REPLIES_LIMIT
): Promise<DiscussionReply[]> {
  if (!isValidBlueprintId(topicId)) return [];
  const safeLimit = Math.max(1, Math.min(DISCUSSION_REPLIES_LIMIT, Math.floor(maxCount)));
  const path = `${DISCUSSION_COLLECTION}/${topicId}/replies`;

  try {
    // where + limit only (zero composite index needed), sort chronologically client-side
    const q = query(
      collection(db, DISCUSSION_COLLECTION, topicId, 'replies'),
      where('topicId', '==', topicId),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          replyId: typeof d.replyId === 'string' ? d.replyId : docSnap.id,
          topicId: typeof d.topicId === 'string' ? d.topicId : topicId,
          ownerId: typeof d.ownerId === 'string' ? d.ownerId : '',
          displayName: typeof d.displayName === 'string' && d.displayName.trim() ? d.displayName : 'عضو',
          photoURL: typeof d.photoURL === 'string' ? d.photoURL : '',
          content: typeof d.content === 'string' ? d.content : '',
          createdAtMs: toMs(d.createdAt),
          updatedAtMs: toMs(d.updatedAt),
        };
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDiscussionReply(
  user: User,
  topicId: string,
  rawContent: string
): Promise<DiscussionReply> {
  if (!user || !user.emailVerified || !isValidBlueprintId(user.uid)) {
    throw new Error('Verified Google account required.');
  }
  if (!isValidBlueprintId(topicId)) throw new Error('Invalid topicId.');
  const content = rawContent.trim().slice(0, DISCUSSION_MAX_REPLY);
  if (content.length < 1) throw new Error('Reply cannot be empty.');

  await ensureUserProfileDoc(user);

  const replyId = makeId('rpl');
  const displayName = getRealDisplayName(user);
  const photoURL = getSafePhotoURL(user);
  const path = `${DISCUSSION_COLLECTION}/${topicId}/replies/${replyId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, DISCUSSION_COLLECTION, topicId, 'replies', replyId), {
      replyId,
      topicId,
      ownerId: user.uid,
      displayName,
      photoURL,
      content,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, DISCUSSION_COLLECTION, topicId), {
      replyCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
  return {
    replyId,
    topicId,
    ownerId: user.uid,
    displayName,
    photoURL,
    content,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function deleteDiscussionReply(
  topicId: string,
  replyId: string
): Promise<void> {
  if (!isValidBlueprintId(topicId) || !isValidBlueprintId(replyId)) return;
  const path = `${DISCUSSION_COLLECTION}/${topicId}/replies/${replyId}`;
  try {
    await deleteDoc(doc(db, DISCUSSION_COLLECTION, topicId, 'replies', replyId));
    await updateDoc(doc(db, DISCUSSION_COLLECTION, topicId), {
      replyCount: increment(-1),
      updatedAt: serverTimestamp(),
    }).catch(() => {
      /* ignore count sync failure if topic already deleted */
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
