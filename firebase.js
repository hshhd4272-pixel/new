import { initializeApp } from "https://www.gstatic.com/firebasejs/10.10.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/10.10.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  serverTimestamp,
  setDoc,
  getDoc,
  increment,
  runTransaction,
} from "https://www.gstatic.com/firebasejs/10.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCc21BCC9sKAPS2_PnsxfWoL7aHVyWrQto",
  authDomain: "resumeiq-a1f35.firebaseapp.com",
  projectId: "resumeiq-a1f35",
  storageBucket: "resumeiq-a1f35.firebasestorage.app",
  messagingSenderId: "873270028327",
  appId: "1:873270028327:web:2e63fb895cf36733fe0602",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const usageStatsRef = doc(db, "app_stats", "usage");

function getAnalysisEventRef(analysisId) {
  return doc(db, "analysis_events", analysisId);
}

function getUserRef(uid) {
  return doc(db, "users", uid);
}

const createStructuredError = (code, message, details = {}, cause = null) => {
  const error = new Error(message);
  error.code = code;
  error.details = details;

  if (cause) {
    error.cause = cause;
  }

  return error;
};

function pickFirstDefined(...values) {
  for (const value of values) {
    if (value !== undefined) {
      return value;
    }
  }

  return undefined;
}

function normalizeNullableString(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const cleanValue = String(value).trim();
  return cleanValue ? cleanValue : null;
}

function normalizeNullableScore(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return null;
  }

  return Math.round(numericValue);
}

function normalizeAnalysisStatus(value, extractionFailed = false) {
  const cleanValue = normalizeNullableString(value);
  if (cleanValue === "failed") {
    return "failed";
  }

  if (cleanValue === "completed") {
    return "completed";
  }

  return extractionFailed ? "failed" : "completed";
}

function warnForIncompleteAnalysisEventPayload(analysisId, payload) {
  const missingRequiredFields = [];

  Object.entries(payload).forEach(([fieldName, value]) => {
    if (value === null) {
      missingRequiredFields.push(fieldName);
    }
  });

  if (missingRequiredFields.length > 0) {
    console.warn("[ResumeIQ Firestore] analysis_events payload is missing required fields. Writing null placeholders.", {
      analysisId,
      missingRequiredFields,
      payload,
    });
  }
}

// Normalize mixed upload/loading/report metadata into one minimal Firestore event record.
function buildAnalysisEventRecord({
  analysisId,
  userId = null,
  analysisData = null,
  pendingAnalysisData = null,
  fileName,
  role,
  status,
  overallScore,
} = {}) {
  const cleanAnalysisId = normalizeNullableString(
    pickFirstDefined(
      analysisId,
      analysisData?.analysisId,
      pendingAnalysisData?.analysisId
    )
  );

  if (!cleanAnalysisId) {
    throw createStructuredError(
      "resumeiq/stats/missing-analysis-id",
      "Missing analysis ID for usage tracking."
    );
  }

  const payload = {
    userId: normalizeNullableString(
      pickFirstDefined(
        userId,
        analysisData?.userId,
        pendingAnalysisData?.userId,
        pendingAnalysisData?.ownerUid,
        auth.currentUser?.uid
      )
    ),
    fileName: normalizeNullableString(
      pickFirstDefined(
        fileName,
        analysisData?.fileName,
        analysisData?.filename,
        pendingAnalysisData?.fileName,
        pendingAnalysisData?.filename
      )
    ),
    role: normalizeNullableString(
      pickFirstDefined(
        role,
        analysisData?.role,
        pendingAnalysisData?.role
      )
    ),
    status: normalizeAnalysisStatus(
      pickFirstDefined(
        status,
        analysisData?.status
      ),
      Boolean(analysisData?.extractionFailed)
    ),
    overallScore: normalizeNullableScore(
      pickFirstDefined(
        overallScore,
        analysisData?.overallScore
      )
    ),
  };

  warnForIncompleteAnalysisEventPayload(cleanAnalysisId, payload);

  return {
    analysisId: cleanAnalysisId,
    payload,
  };
}

export const registerUser = async (name, email, password) => {
  const cleanName = (name || "").trim();
  const userCredential = await createUserWithEmailAndPassword(
    auth,
    email,
    password
  );
  const user = userCredential.user;

  try {
    await setDoc(
      getUserRef(user.uid),
      {
        fullName: cleanName,
        email: user.email || email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (profileError) {
    console.error("registerUser Firestore setup error:", profileError);

    try {
      await deleteUser(user);
      throw createStructuredError(
        "resumeiq/register-profile-rollback",
        "We couldn’t finish creating your account. No account was saved. Please try again.",
        {
          stage: "firestore",
          rollbackSucceeded: true,
          originalCode: profileError?.code || null,
        },
        profileError
      );
    } catch (rollbackError) {
      if (rollbackError?.code === "resumeiq/register-profile-rollback") {
        throw rollbackError;
      }

      console.error("registerUser rollback error:", rollbackError);
      return {
        user,
        warning: createStructuredError(
          "resumeiq/register-profile-partial",
          "Your account was created, but your profile setup did not finish. Please open your profile and save your details again.",
          {
            accountCreated: true,
            stage: "firestore",
            rollbackSucceeded: false,
            originalCode: profileError?.code || null,
          },
          profileError
        ),
      };
    }
  }

  try {
    await runTransaction(db, async (transaction) => {
      const userRef = getUserRef(user.uid);
      const userSnap = await transaction.get(userRef);

      if (!userSnap.exists()) {
        return { counted: false };
      }

      if (userSnap.data()?.usageStatsUserCountedAt) {
        return { counted: false };
      }

      transaction.set(
        usageStatsRef,
        {
          totalUsers: increment(1),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      transaction.set(
        userRef,
        {
          usageStatsUserCountedAt: serverTimestamp(),
        },
        { merge: true }
      );

      return { counted: true };
    });
  } catch (statsError) {
    console.warn("registerUser usage stats update skipped:", statsError);
  }

  if (cleanName) {
    try {
      await updateProfile(user, { displayName: cleanName });
    } catch (profileSyncError) {
      console.error("registerUser display name sync error:", profileSyncError);
      return {
        user,
        warning: createStructuredError(
          "resumeiq/register-display-name-partial",
          "Your account was created, but we could not sync your display name. You can update it from your profile.",
          {
            accountCreated: true,
            stage: "authProfile",
            originalCode: profileSyncError?.code || null,
          },
          profileSyncError
        ),
      };
    }
  }

  return { user, warning: null };
};

export const loginUser = async (email, password) => {
  try {
    const userCredential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );
    return userCredential.user;
  } catch (error) {
    throw error;
  }
};

export const resetPasswordForEmail = async (email) => {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    throw error;
  }
};

export const logoutUser = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    throw error;
  }
};

export const observeAuthState = (callback) => {
  return onAuthStateChanged(auth, callback);
};

export const getUserProfile = async (uid) => {
  try {
    const docRef = getUserRef(uid);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      return docSnap.data();
    }

    return null;
  } catch (error) {
    console.warn("Could not fetch user profile from Firestore:", error);
    return null;
  }
};

export const updateUserFullName = async (uid, newName) => {
  const user = auth.currentUser;

  if (!uid) {
    throw createStructuredError(
      "resumeiq/profile/missing-uid",
      "Missing user ID."
    );
  }

  const cleanName = (newName || "").trim();

  if (!cleanName) {
    throw createStructuredError(
      "resumeiq/profile/name-required",
      "Name cannot be empty."
    );
  }

  try {
    await setDoc(
      getUserRef(uid),
      {
        fullName: cleanName,
        email: user?.email || "",
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    console.error("updateUserFullName Firestore error:", error);
    throw createStructuredError(
      "resumeiq/profile/update-failed",
      "We could not save your profile changes. Please try again.",
      {
        firestoreUpdated: false,
        authProfileUpdated: false,
        originalCode: error?.code || null,
      },
      error
    );
  }

  if (!user) {
    return {
      fullName: cleanName,
      warning: createStructuredError(
        "resumeiq/profile/session-partial",
        "Your profile was updated, but your current session needs to refresh. Please sign in again if the old name still appears.",
        {
          firestoreUpdated: true,
          authProfileUpdated: false,
        }
      ),
    };
  }

  try {
    await updateProfile(user, { displayName: cleanName });
  } catch (error) {
    console.error("updateUserFullName auth profile error:", error);
    return {
      fullName: cleanName,
      warning: createStructuredError(
        "resumeiq/profile/update-partial",
        "Your name was saved to your profile, but the auth profile could not sync. Please sign out and back in if the old name still appears.",
        {
          firestoreUpdated: true,
          authProfileUpdated: false,
          originalCode: error?.code || null,
        },
        error
      ),
    };
  }

  return {
    fullName: cleanName,
    warning: null,
  };
};

export const recordAnalysisCompletion = async ({
  analysisId,
  userId = null,
  analysisData = null,
  pendingAnalysisData = null,
  fileName,
  role,
  status,
  overallScore,
}) => {
  const eventRecord = buildAnalysisEventRecord({
    analysisId,
    userId,
    analysisData,
    pendingAnalysisData,
    fileName,
    role,
    status,
    overallScore,
  });

  return runTransaction(db, async (transaction) => {
    const eventRef = getAnalysisEventRef(eventRecord.analysisId);
    const eventSnap = await transaction.get(eventRef);

    if (eventSnap.exists()) {
      return { counted: false };
    }

    // The marker document makes this increment idempotent for a single analysis attempt.
    transaction.set(eventRef, eventRecord.payload);

    transaction.set(
      usageStatsRef,
      {
        totalAnalyses: increment(1),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return { counted: true };
  });
};

export const getAppUsageStats = async () => {
  const statsSnap = await getDoc(usageStatsRef);

  if (!statsSnap.exists()) {
    return {
      totalAnalyses: 0,
      totalUsers: 0,
      updatedAt: null,
    };
  }

  const data = statsSnap.data() || {};

  return {
    totalAnalyses: Number.isFinite(Number(data.totalAnalyses))
      ? Number(data.totalAnalyses)
      : 0,
    totalUsers: Number.isFinite(Number(data.totalUsers))
      ? Number(data.totalUsers)
      : 0,
    updatedAt: data.updatedAt || null,
  };
};

export { auth };
