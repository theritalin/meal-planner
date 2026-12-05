// Hesap silme akışının sırası ve takip temizliği (Firebase modülleri sahte).
// Not: CRA Jest ayarı (resetMocks) jest.fn uygulamalarını her testten önce
// sıfırladığı için sahteler düz fonksiyonlarla yazıldı.
const calls = [];
const mockState = { reauthError: null };

jest.mock("firebase/app", () => ({ initializeApp: () => ({}) }));
jest.mock("./platform", () => ({ isNativeApp: () => false }));
jest.mock("firebase/firestore", () => ({
  getFirestore: () => ({}),
  collection: jest.fn(),
  getDocs: jest.fn(),
  setDoc: jest.fn(),
  doc: (_db, col, id) => ({ path: `${col}/${id}` }),
  getDoc: async (ref) => {
    calls.push(["getDoc", ref.path]);
    return {
      exists: () => true,
      data: () => ({ following: ["a", "b", "me"], followers: ["b", "c"] }),
    };
  },
  updateDoc: async (ref, data) => {
    calls.push(["updateDoc", ref.path, Object.keys(data)[0]]);
    if (ref.path === "users/c") throw new Error("permission-denied");
  },
  deleteDoc: async (ref) => calls.push(["deleteDoc", ref.path]),
  arrayRemove: (v) => ({ remove: v }),
}));

const mockUser = { uid: "me", email: "me@example.com" };
jest.mock("firebase/auth", () => ({
  getAuth: () => ({ currentUser: mockUser }),
  signInWithPopup: jest.fn(),
  signInWithCredential: jest.fn(),
  signOut: jest.fn(),
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  onAuthStateChanged: jest.fn(),
  reauthenticateWithCredential: jest.fn(),
  reauthenticateWithPopup: async () => {
    if (mockState.reauthError) throw mockState.reauthError;
    calls.push(["reauth"]);
  },
  deleteUser: async (u) => calls.push(["deleteUser", u.uid]),
}));

const { deleteMyAccount } = require("./firebase");

test("önce yeniden doğrular, bağlantıları temizler, veriyi ve hesabı siler", async () => {
  const steps = [];
  const result = await deleteMyAccount((s) => steps.push(s));

  expect(steps).toEqual(["reauth", "links", "data", "account", "done"]);
  expect(calls[0]).toEqual(["reauth"]);
  // takip ettiklerim (a, b) → followers'tan; beni takip edenler (b, c) → following'den
  const updates = calls.filter((c) => c[0] === "updateDoc").map((c) => `${c[1]}:${c[2]}`);
  expect(updates.sort()).toEqual(
    ["users/a:followers", "users/b:followers", "users/b:following", "users/c:following"].sort()
  );
  // bir bağlantı hatası silmeyi durdurmaz
  expect(result.unlinkFailures).toBe(1);
  const order = calls.map((c) => c[0]);
  expect(order.indexOf("deleteDoc")).toBeGreaterThan(order.lastIndexOf("updateDoc"));
  expect(order.indexOf("deleteUser")).toBeGreaterThan(order.indexOf("deleteDoc"));
  expect(calls).toContainEqual(["deleteDoc", "users/me"]);
});

test("doğrulama iptal edilirse hiçbir şey silinmez", async () => {
  calls.length = 0;
  const e = new Error("closed");
  e.code = "auth/popup-closed-by-user";
  mockState.reauthError = e;
  await expect(deleteMyAccount()).rejects.toMatchObject({ code: "auth/popup-closed-by-user" });
  expect(calls.find((c) => c[0] === "deleteDoc" || c[0] === "deleteUser")).toBeUndefined();
});
