import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './auth';
import {
  BLUEPRINT_MAX_PHOTO_URL,
  ensureUserProfileDoc,
  isValidBlueprintId,
} from './firestoreVault';
import { getEffectiveMemberIdentity, sanitizeAvatarUrl } from './memberProfile';

// Validation Synchronicity constants matching firebase-blueprint.json & firestore.rules
export const COMMENT_COLLECTION = 'comments';
export const COMMENT_MAX_CONTENT = 1000;
export const COMMENT_MAX_DISPLAY_NAME = 60;
export const COMMENT_MAX_TARGET_LABEL = 120;
export const COMMENT_LIST_LIMIT = 50;

export interface CloudComment {
  commentId: string;
  ownerId: string;
  targetId: string;
  targetLabel: string;
  displayName: string;
  photoURL: string;
  content: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CreateCommentInput {
  targetId: string;
  targetLabel: string;
  content: string;
}

function toTimestampMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return Date.now();
}

function sanitizeDisplayName(user: User): string {
  const identity = getEffectiveMemberIdentity(user, 'عضو المحقق');
  return (identity.displayName || 'عضو المحقق').slice(0, COMMENT_MAX_DISPLAY_NAME);
}

function sanitizePhotoUrl(user: User): string {
  const identity = getEffectiveMemberIdentity(user);
  const safe = sanitizeAvatarUrl(identity.photoURL);
  return safe.slice(0, BLUEPRINT_MAX_PHOTO_URL);
}

function sanitizeTargetId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  return isValidBlueprintId(cleaned) ? cleaned : 'general';
}

function sanitizeTargetLabel(raw: string): string {
  const cleaned = raw.trim().slice(0, COMMENT_MAX_TARGET_LABEL);
  return cleaned.length >= 1 ? cleaned : 'نقاش عام';
}

function generateCommentId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `cmt_${Date.now()}_${rand}`;
}

export async function fetchComments(maxCount = COMMENT_LIST_LIMIT): Promise<CloudComment[]> {
  const safeLimit = Math.max(1, Math.min(COMMENT_LIST_LIMIT, Math.floor(maxCount)));
  const path = COMMENT_COLLECTION;

  try {
    const q = query(
      collection(db, COMMENT_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        commentId: typeof data.commentId === 'string' ? data.commentId : docSnap.id,
        ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
        targetId: typeof data.targetId === 'string' ? data.targetId : 'general',
        targetLabel: typeof data.targetLabel === 'string' ? data.targetLabel : 'نقاش عام',
        displayName: typeof data.displayName === 'string' ? data.displayName : 'عضو',
        photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
        content: typeof data.content === 'string' ? data.content : '',
        createdAtMs: toTimestampMs(data.createdAt),
        updatedAtMs: toTimestampMs(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCommentsForTarget(
  targetId: string,
  maxCount = COMMENT_LIST_LIMIT
): Promise<CloudComment[]> {
  const safeLimit = Math.max(1, Math.min(COMMENT_LIST_LIMIT, Math.floor(maxCount)));
  const safeTargetId = sanitizeTargetId(targetId);
  const path = COMMENT_COLLECTION;

  try {
    // Query with where + limit only (no composite index needed), then sort newest-first client-side.
    const q = query(
      collection(db, COMMENT_COLLECTION),
      where('targetId', '==', safeTargetId),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          commentId: typeof data.commentId === 'string' ? data.commentId : docSnap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
          targetId: typeof data.targetId === 'string' ? data.targetId : safeTargetId,
          targetLabel: typeof data.targetLabel === 'string' ? data.targetLabel : 'نقاش عام',
          displayName: typeof data.displayName === 'string' ? data.displayName : 'عضو',
          photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
          content: typeof data.content === 'string' ? data.content : '',
          createdAtMs: toTimestampMs(data.createdAt),
          updatedAtMs: toTimestampMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createComment(
  user: User,
  input: CreateCommentInput
): Promise<CloudComment> {
  if (!user || !user.emailVerified || !isValidBlueprintId(user.uid)) {
    throw new Error('Verified Google account required to post comments.');
  }

  const content = input.content.trim().slice(0, COMMENT_MAX_CONTENT);
  if (content.length < 1) {
    throw new Error('Comment content cannot be empty.');
  }

  const commentId = generateCommentId();
  const targetId = sanitizeTargetId(input.targetId);
  const targetLabel = sanitizeTargetLabel(input.targetLabel);
  const displayName = sanitizeDisplayName(user);
  const photoURL = sanitizePhotoUrl(user);
  const path = `${COMMENT_COLLECTION}/${commentId}`;

  // Ensure /users/{uid} exists to satisfy hasParentUser(request.auth.uid) rule
  await ensureUserProfileDoc(user);

  try {
    await setDoc(doc(db, COMMENT_COLLECTION, commentId), {
      commentId,
      ownerId: user.uid,
      targetId,
      targetLabel,
      displayName,
      photoURL,
      content,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const now = Date.now();
    return {
      commentId,
      ownerId: user.uid,
      targetId,
      targetLabel,
      displayName,
      photoURL,
      content,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateComment(
  user: User,
  commentId: string,
  newContent: string
): Promise<{ content: string; displayName: string; photoURL: string; updatedAtMs: number }> {
  if (!user || !user.emailVerified || !isValidBlueprintId(user.uid)) {
    throw new Error('Verified Google account required to edit comments.');
  }
  if (!isValidBlueprintId(commentId)) {
    throw new Error('Invalid comment ID.');
  }

  const content = newContent.trim().slice(0, COMMENT_MAX_CONTENT);
  if (content.length < 1) {
    throw new Error('Comment content cannot be empty.');
  }

  const displayName = sanitizeDisplayName(user);
  const photoURL = sanitizePhotoUrl(user);
  const path = `${COMMENT_COLLECTION}/${commentId}`;

  try {
    await updateDoc(doc(db, COMMENT_COLLECTION, commentId), {
      content,
      displayName,
      photoURL,
      updatedAt: serverTimestamp(),
    });

    return {
      content,
      displayName,
      photoURL,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteComment(commentId: string): Promise<void> {
  if (!isValidBlueprintId(commentId)) {
    throw new Error('Invalid comment ID.');
  }
  const path = `${COMMENT_COLLECTION}/${commentId}`;

  try {
    await deleteDoc(doc(db, COMMENT_COLLECTION, commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
