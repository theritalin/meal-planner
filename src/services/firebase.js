import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  getDocs,
  getDoc,
  setDoc,
  doc,
  updateDoc,
  deleteDoc,
  arrayRemove,
} from "firebase/firestore";
import {
  getAuth,
  signInWithPopup,
  signInWithCredential,
  signOut,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  deleteUser,
} from "firebase/auth";
import { isNativeApp } from "./platform";

// Firebase yapılandırması - .env dosyasından alınıyor
const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID,
  measurementId: process.env.REACT_APP_FIREBASE_MEASUREMENT_ID,
};

// Yapılandırma kontrolü
if (!firebaseConfig.apiKey) {
  console.error(
    "Firebase yapılandırma bilgileri eksik. .env dosyasını kontrol edin."
  );
}

// Firebase uygulamasını başlat
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Aynı kullanıcı için kullanıcı belgesi kontrolünü tek seferde yap
// (birden fazla dinleyici aynı anda tetiklenebilir).
const userCheckCache = new Map();
const ensureUserDoc = (user) => {
  if (!userCheckCache.has(user.uid)) {
    userCheckCache.set(user.uid, checkAndAddUser(user));
  }
  return userCheckCache.get(user.uid);
};

// Oturum durumu değişikliklerini dinle
// Statik index.html'deki reklam betiği, ana sayfada yalnızca oturum açmamış
// ziyaretçilere AdSense yükler; bunun için oturum durumu işaretlenir.
const markSignedIn = (signedIn) => {
  try {
    if (signedIn) window.localStorage.setItem("mp_signed_in", "1");
    else window.localStorage.removeItem("mp_signed_in");
  } catch (e) {
    /* yoksay */
  }
};

export const listenToAuthChanges = (callback) => {
  return onAuthStateChanged(auth, (user) => {
    markSignedIn(Boolean(user));
    if (user) {
      ensureUserDoc(user).finally(() => callback(user));
    } else {
      callback(null);
    }
  });
};

// Yemekleri Firestore'a ekleyen fonksiyon
export const addDefaultMealsToFirestore = async (meals) => {
  try {
    const mealsCollectionRef = collection(db, "default_meals");

    // Her yemek için bir belge oluştur
    for (const meal of meals) {
      await setDoc(doc(mealsCollectionRef, meal.id), meal);
    }
    return true;
  } catch (error) {
    console.error("Yemekleri eklerken hata oluştu:", error);
    return false;
  }
};

// Firestore'dan yemekleri getiren fonksiyon
export const getMealsFromFirestore = async (
  collectionName = "default_meals"
) => {
  try {
    const mealsCollectionRef = collection(db, collectionName);
    const mealsSnapshot = await getDocs(mealsCollectionRef);
    const mealsList = mealsSnapshot.docs.map((doc) => doc.data());
    return mealsList;
  } catch (error) {
    console.error("Yemekleri getirirken hata oluştu:", error);
    return [];
  }
};

// Kullanıcı yemek planını Firestore'a kaydeden fonksiyon
export const saveMealPlanToFirestore = async (userId, mealPlan) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    // Kullanıcı belgesinin altına mealPlan alanı olarak kaydet
    await setDoc(
      doc(db, "users", userId),
      {
        mealPlan: mealPlan,
        updatedAt: new Date(),
      },
      { merge: true }
    ); // merge: true ile mevcut belgeyi koruyup sadece belirtilen alanları güncelle
    return true;
  } catch (error) {
    console.error("Yemek planını kaydederken hata oluştu:", error);
    return false;
  }
};

// Kullanıcı yemek planını Firestore'dan getiren fonksiyon
export const getMealPlanFromFirestore = async (userId) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists() && userSnap.data().mealPlan) {
      return userSnap.data().mealPlan;
    } else {
      return null;
    }
  } catch (error) {
    console.error("Yemek planını getirirken hata oluştu:", error);
    return null;
  }
};

// Google ile giriş yapma fonksiyonu.
// Web: açılır pencere. Android (Capacitor): WebView'da açılır pencere
// çalışmadığı için yerel Google girişi yapılır, dönen kimlik bilgisiyle
// Firebase JS SDK'da oturum açılır (capacitor.config.json: skipNativeAuth).
export const signInWithGoogle = async () => {
  if (isNativeApp()) {
    const { FirebaseAuthentication } = await import(
      "@capacitor-firebase/authentication"
    );
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result?.credential?.idToken;
    if (!idToken) {
      const err = new Error("Google kimlik bilgisi alınamadı");
      err.code = "auth/popup-closed-by-user";
      throw err;
    }
    const credential = GoogleAuthProvider.credential(idToken);
    const userCredential = await signInWithCredential(auth, credential);
    return userCredential.user;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await signInWithPopup(auth, provider);
  return result.user;
};

// Oturumu kapat (Android'de yerel Google oturumu da kapatılır)
export const signOutUser = async () => {
  if (isNativeApp()) {
    try {
      const { FirebaseAuthentication } = await import(
        "@capacitor-firebase/authentication"
      );
      await FirebaseAuthentication.signOut();
    } catch (err) {
      console.error("Yerel oturum kapatılamadı:", err);
    }
  }
  await signOut(auth);
};

/**
 * Oturum açmış kullanıcının kimliğini Google ile yeniden doğrular.
 * Hesap silme gibi hassas işlemler için Firebase yakın zamanda giriş ister.
 */
const reauthenticateWithGoogle = async (user) => {
  if (isNativeApp()) {
    const { FirebaseAuthentication } = await import(
      "@capacitor-firebase/authentication"
    );
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result?.credential?.idToken;
    if (!idToken) {
      const err = new Error("Google kimlik bilgisi alınamadı");
      err.code = "auth/popup-closed-by-user";
      throw err;
    }
    await reauthenticateWithCredential(user, GoogleAuthProvider.credential(idToken));
    return;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account", login_hint: user.email || "" });
  await reauthenticateWithPopup(user, provider);
};

/**
 * Hesabı ve tüm verileri kalıcı olarak siler:
 *  1. Google ile yeniden kimlik doğrulama (yanlış hesap seçilirse Firebase reddeder)
 *  2. Takip bağlantılarını temizleme (diğer kullanıcıların listelerinden kendini çıkarma)
 *  3. users/{uid} belgesini silme (profil, tarifler, kaydedilenler, yemekler, plan)
 *  4. Firebase Authentication hesabını silme ve yerel oturumu kapatma
 *
 * @param {(step: "reauth"|"links"|"data"|"account"|"done") => void} [onStep]
 * @returns {Promise<{ unlinkFailures: number }>}
 */
export const deleteMyAccount = async (onStep = () => {}) => {
  const user = auth.currentUser;
  if (!user) {
    const err = new Error("Oturum açılmamış");
    err.code = "auth/no-current-user";
    throw err;
  }
  const uid = user.uid;

  onStep("reauth");
  await reauthenticateWithGoogle(user);

  onStep("links");
  const userRef = doc(db, "users", uid);
  const snap = await getDoc(userRef);
  const data = snap.exists() ? snap.data() : {};
  const others = (list) =>
    Array.isArray(list) ? [...new Set(list)].filter((id) => id && id !== uid) : [];
  const jobs = [
    // Takip ettiklerimin takipçi listesinden çık
    ...others(data.following).map((id) =>
      updateDoc(doc(db, "users", id), { followers: arrayRemove(uid) })
    ),
    // Beni takip edenlerin "takip edilenler" listesinden çık
    ...others(data.followers).map((id) =>
      updateDoc(doc(db, "users", id), { following: arrayRemove(uid) })
    ),
  ];
  const results = await Promise.allSettled(jobs);
  const unlinkFailures = results.filter((r) => r.status === "rejected").length;
  if (unlinkFailures) {
    console.error("Bazı takip bağlantıları temizlenemedi:", unlinkFailures);
  }

  onStep("data");
  await deleteDoc(userRef);

  onStep("account");
  await deleteUser(user);
  userCheckCache.delete(uid);

  if (isNativeApp()) {
    try {
      const { FirebaseAuthentication } = await import(
        "@capacitor-firebase/authentication"
      );
      await FirebaseAuthentication.signOut();
    } catch (err) {
      console.error("Yerel oturum kapatılamadı:", err);
    }
  }
  try {
    ["mp_signed_in", "mp_ads_consent"].forEach((k) => window.localStorage.removeItem(k));
  } catch (e) {
    /* yoksay */
  }

  onStep("done");
  return { unlinkFailures };
};

// Mevcut kullanıcıyı getir
export const getCurrentUser = () => {
  return auth.currentUser;
};

// Kullanıcı kontrolü ve ekleme fonksiyonu
export const checkAndAddUser = async (user) => {
  if (!user) return;

  try {
    // Kullanıcı belgesini kontrol et
    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef);

    // Kullanıcı yoksa ekle
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || "",
        photoURL: user.photoURL || "",
        createdAt: new Date(),
        // Yönetici yetkisi güvenlik nedeniyle istemciden verilmez;
        // Firebase Console üzerinden isAdmin: true olarak ayarlanır.
        isAdmin: false,
      });
    }

    return true;
  } catch (error) {
    console.error("Kullanıcı kontrolü sırasında hata:", error);
    return false;
  }
};

// Kullanıcının admin olup olmadığını kontrol eden fonksiyon
export const isUserAdmin = async (userId) => {
  try {
    if (!userId) return false;

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists() && userSnap.data().isAdmin) {
      return true;
    }

    return false;
  } catch (error) {
    console.error("Admin kontrolü sırasında hata:", error);
    return false;
  }
};

// Kullanıcının kişisel yemeklerini getiren fonksiyon
export const getUserMeals = async (userId) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists() && userSnap.data().personalMeals) {
      return userSnap.data().personalMeals;
    } else {
      return [];
    }
  } catch (error) {
    console.error("Kişisel yemekleri getirirken hata oluştu:", error);
    return [];
  }
};

// Kullanıcının kişisel yemeğini ekleyen fonksiyon
export const addUserMeal = async (userId, meal) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    if (!meal || !meal.name || !meal.type) {
      throw new Error("Geçerli bir yemek nesnesi gerekli");
    }

    // Yemek ID'si oluştur
    const mealId = `user_meal_${Date.now()}_${Math.floor(
      Math.random() * 1000
    )}`;
    const newMeal = {
      ...meal,
      id: mealId,
      isPersonal: true,
      createdAt: new Date(),
    };

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    let personalMeals = [];
    if (userSnap.exists() && userSnap.data().personalMeals) {
      personalMeals = [...userSnap.data().personalMeals];
    }

    personalMeals.push(newMeal);

    await setDoc(
      userRef,
      {
        personalMeals,
      },
      { merge: true }
    );
    return newMeal;
  } catch (error) {
    console.error("Kişisel yemek eklerken hata oluştu:", error);
    throw error;
  }
};

// Kullanıcının kişisel yemeğini silen fonksiyon
export const deleteUserMeal = async (userId, mealId) => {
  try {
    if (!userId || !mealId) {
      throw new Error("Kullanıcı kimliği ve yemek kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists() || !userSnap.data().personalMeals) {
      throw new Error("Kullanıcı veya kişisel yemekler bulunamadı");
    }

    const personalMeals = userSnap
      .data()
      .personalMeals.filter((meal) => meal.id !== mealId);

    await setDoc(
      userRef,
      {
        personalMeals,
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error("Kişisel yemek silerken hata oluştu:", error);
    return false;
  }
};

// Tarifleri Firestore'dan getiren fonksiyon
export const getRecipesFromFirestore = async () => {
  try {
    const recipesCollectionRef = collection(db, "recipes");
    const recipesSnapshot = await getDocs(recipesCollectionRef);
    const recipesList = recipesSnapshot.docs.map((doc) => doc.data());
    return recipesList;
  } catch (error) {
    console.error("Tarifleri getirirken hata oluştu:", error);
    return [];
  }
};

// Tarifi default_meals içindeki bir yemeğe ekleyen fonksiyon
export const addRecipeToDefaultMeal = async (mealId, recipe) => {
  try {
    if (!mealId || !recipe) {
      throw new Error("Yemek ID ve tarif gerekli");
    }

    // Tarif ID'si oluştur (eğer yoksa)
    const recipeId =
      recipe.id || `recipe_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newRecipe = {
      ...recipe,
      id: recipeId,
      createdAt: new Date(),
    };

    // Yemeği Firestore'dan getir
    const mealRef = doc(db, "default_meals", mealId);
    const mealSnap = await getDoc(mealRef);

    if (!mealSnap.exists()) {
      throw new Error("Belirtilen yemek bulunamadı");
    }

    const mealData = mealSnap.data();

    // Yemeğin recipes dizisini kontrol et ve oluştur (yoksa)
    const recipes = mealData.recipes || [];

    // Yeni tarifi ekle
    recipes.push(newRecipe);

    // Yemeği güncelle
    await setDoc(mealRef, { ...mealData, recipes }, { merge: true });
    return newRecipe;
  } catch (error) {
    console.error("Tarif eklerken hata oluştu:", error);
    throw error;
  }
};

// Tarifi default_meals içinden silen fonksiyon
export const deleteRecipeFromDefaultMeal = async (mealId, recipeId) => {
  try {
    if (!mealId || !recipeId) {
      throw new Error("Yemek ID ve tarif ID gerekli");
    }

    // Yemeği Firestore'dan getir
    const mealRef = doc(db, "default_meals", mealId);
    const mealSnap = await getDoc(mealRef);

    if (!mealSnap.exists()) {
      throw new Error("Belirtilen yemek bulunamadı");
    }

    const mealData = mealSnap.data();

    // Yemeğin recipes dizisini kontrol et
    if (!mealData.recipes || !Array.isArray(mealData.recipes)) {
      return false; // Tarif yok, silme işlemi başarısız
    }

    // Tarifi filtrele
    const updatedRecipes = mealData.recipes.filter(
      (recipe) => recipe.id !== recipeId
    );

    // Eğer tarif bulunamadıysa
    if (updatedRecipes.length === mealData.recipes.length) {
      return false; // Tarif bulunamadı, silme işlemi başarısız
    }

    // Yemeği güncelle
    await setDoc(
      mealRef,
      { ...mealData, recipes: updatedRecipes },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error("Tarif silerken hata oluştu:", error);
    return false;
  }
};

// Kullanıcının kişisel tariflerini getiren fonksiyon
export const getUserRecipes = async (userId) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists() && userSnap.data().personalRecipes) {
      return userSnap.data().personalRecipes;
    } else {
      return [];
    }
  } catch (error) {
    console.error("Kişisel tarifleri getirirken hata oluştu:", error);
    return [];
  }
};

// Kullanıcının kişisel tarifini ekleyen fonksiyon
export const addUserRecipe = async (userId, recipe) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    if (!recipe || !recipe.name) {
      throw new Error("Geçerli bir tarif nesnesi gerekli");
    }

    // Tarif ID'si oluştur - daha güvenilir bir yöntem
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(2, 10);
    const recipeId = `user_recipe_${timestamp}_${randomStr}_${userId.substring(
      0,
      5
    )}`;

    const newRecipe = {
      ...recipe,
      id: recipeId,
      isPersonal: true,
      createdAt: new Date(),
    };

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    let personalRecipes = [];
    if (userSnap.exists() && userSnap.data().personalRecipes) {
      personalRecipes = [...userSnap.data().personalRecipes];
    }

    personalRecipes.push(newRecipe);

    await setDoc(
      userRef,
      {
        personalRecipes,
      },
      { merge: true }
    );
    return newRecipe;
  } catch (error) {
    console.error("Kişisel tarif eklerken hata oluştu:", error);
    throw error;
  }
};

// Kullanıcının kişisel tarifini silen fonksiyon
export const deleteUserRecipe = async (userId, recipeId) => {
  try {
    if (!userId || !recipeId) {
      throw new Error("Kullanıcı kimliği ve tarif kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists() || !userSnap.data().personalRecipes) {
      throw new Error("Kullanıcı veya kişisel tarifler bulunamadı");
    }

    const personalRecipes = userSnap
      .data()
      .personalRecipes.filter((recipe) => recipe.id !== recipeId);

    await setDoc(
      userRef,
      {
        personalRecipes,
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error("Kişisel tarif silerken hata oluştu:", error);
    return false;
  }
};

// Kullanıcının kişisel tarifini güncelleyen fonksiyon
export const updateUserRecipe = async (userId, recipeId, updates) => {
  if (!userId || !recipeId) {
    throw new Error("Kullanıcı kimliği ve tarif kimliği gerekli");
  }

  const userRef = doc(db, "users", userId);
  const userSnap = await getDoc(userRef);
  const personalRecipes = userSnap.exists()
    ? userSnap.data().personalRecipes || []
    : [];

  let updated = null;
  const next = personalRecipes.map((recipe) => {
    if (recipe.id !== recipeId) return recipe;
    updated = { ...recipe, ...updates, id: recipeId, updatedAt: new Date() };
    return updated;
  });

  if (!updated) throw new Error("Tarif bulunamadı");

  await setDoc(userRef, { personalRecipes: next }, { merge: true });
  return updated;
};

// Varsayılan tarifleri Firestore'a ekleyen fonksiyon
export const addDefaultRecipesToFirestore = async (recipes) => {
  try {
    // Her tarif için bir belge oluştur
    for (const recipe of recipes) {
      await setDoc(doc(db, "recipes", recipe.id), recipe);
    }
    return true;
  } catch (error) {
    console.error("Tarifleri eklerken hata oluştu:", error);
    return false;
  }
};

// Kullanıcı profilini getiren fonksiyon
export const getUserProfile = async (userId) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      return { uid: userId, ...userSnap.data() };
    } else {
      return null;
    }
  } catch (error) {
    console.error("Kullanıcı profili getirilirken hata oluştu:", error);
    return null;
  }
};

// Kullanıcı profilini güncelleyen fonksiyon
export const updateUserProfile = async (userId, profileData) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    await setDoc(userRef, profileData, { merge: true });
    return true;
  } catch (error) {
    console.error("Kullanıcı profili güncellenirken hata oluştu:", error);
    throw error;
  }
};

// Kullanıcının tarifi kaydetmesi için fonksiyon
export const saveRecipeForUser = async (userId, recipe) => {
  try {
    if (!userId || !recipe) {
      throw new Error("Kullanıcı kimliği ve tarif gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    let savedRecipes = [];
    if (userSnap.exists() && userSnap.data().savedRecipes) {
      savedRecipes = [...userSnap.data().savedRecipes];

      // Tarif zaten kaydedilmiş mi kontrol et
      const isAlreadySaved = savedRecipes.some((r) => r.id === recipe.id);
      if (isAlreadySaved) {
        return savedRecipes;
      }
    }

    // Tarifi kaydet
    savedRecipes.push(recipe);

    await setDoc(
      userRef,
      {
        savedRecipes,
      },
      { merge: true }
    );
    return savedRecipes;
  } catch (error) {
    console.error("Tarif kaydedilirken hata oluştu:", error);
    throw error;
  }
};

// Kullanıcının kaydettiği tarifi kaldırması için fonksiyon
export const unsaveRecipeForUser = async (userId, recipeId) => {
  try {
    if (!userId || !recipeId) {
      throw new Error("Kullanıcı kimliği ve tarif kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists() || !userSnap.data().savedRecipes) {
      return [];
    }

    // Tarifi kaldır
    const savedRecipes = userSnap
      .data()
      .savedRecipes.filter((recipe) => recipe.id !== recipeId);

    await setDoc(
      userRef,
      {
        savedRecipes,
      },
      { merge: true }
    );
    return savedRecipes;
  } catch (error) {
    console.error("Tarif kaldırılırken hata oluştu:", error);
    throw error;
  }
};

// Kullanıcının takip ettiği kullanıcıları getiren fonksiyon
export const getUserFollowing = async (userId) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists() && userSnap.data().following) {
      return userSnap.data().following;
    } else {
      return [];
    }
  } catch (error) {
    console.error("Takip edilen kullanıcılar getirilirken hata oluştu:", error);
    return [];
  }
};

// Kullanıcının takipçilerini getiren fonksiyon
export const getUserFollowers = async (userId) => {
  try {
    if (!userId) {
      throw new Error("Kullanıcı kimliği gerekli");
    }

    const userRef = doc(db, "users", userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists() && userSnap.data().followers) {
      return userSnap.data().followers;
    } else {
      return [];
    }
  } catch (error) {
    console.error("Takipçiler getirilirken hata oluştu:", error);
    return [];
  }
};

// Kullanıcı arama fonksiyonu
export const searchUsers = async (searchTerm) => {
  try {
    if (!searchTerm || searchTerm.length < 2) {
      return [];
    }

    const usersCollectionRef = collection(db, "users");
    const usersSnapshot = await getDocs(usersCollectionRef);

    // Kullanıcıları filtrele
    const filteredUsers = usersSnapshot.docs
      .map((doc) => ({ uid: doc.id, ...doc.data() }))
      .filter((user) => {
        // İsim veya email içinde arama yap (büyük/küçük harf duyarsız)
        const displayNameMatch =
          user.displayName &&
          user.displayName.toLowerCase().includes(searchTerm.toLowerCase());
        const emailMatch =
          user.email &&
          user.email.toLowerCase().includes(searchTerm.toLowerCase());

        return displayNameMatch || emailMatch;
      })
      .slice(0, 10); // Maksimum 10 sonuç döndür

    return filteredUsers;
  } catch (error) {
    console.error("Kullanıcı arama sırasında hata oluştu:", error);
    return [];
  }
};

export { db, auth };
