import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import DeleteAccountDialog, { deletionErrorMessage } from "./DeleteAccountDialog";
import { translate } from "../../../i18n/core";

const mockDelete = { impl: async () => ({ unlinkFailures: 0 }), called: 0 };
jest.mock("../../../services/firebase", () => ({
  deleteMyAccount: (...args) => {
    mockDelete.called += 1;
    return mockDelete.impl(...args);
  },
}));

const renderDialog = () =>
  render(
    <MemoryRouter initialEntries={["/profile/me"]}>
      <Routes>
        <Route
          path="/profile/me"
          element={<DeleteAccountDialog open onClose={() => {}} email="me@example.com" />}
        />
        <Route path="/" element={<div>ana sayfa</div>} />
      </Routes>
    </MemoryRouter>
  );

test("onay kelimesi yazılmadan silme butonu kapalı; yazılınca siler ve ana sayfaya gider", async () => {
  mockDelete.called = 0;
  renderDialog();
  const button = screen.getByRole("button", { name: /Hesabımı sil/ });
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(/Onaylamak için/), { target: { value: "sil" } });
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  await waitFor(() => expect(screen.getByText("ana sayfa")).toBeTruthy());
  expect(mockDelete.called).toBe(1);
  expect(window.sessionStorage.getItem("mp_account_deleted")).toBe("1");
});

test("hata durumunda pencere açık kalır ve mesaj gösterilir", async () => {
  mockDelete.impl = async () => {
    const e = new Error("closed");
    e.code = "auth/popup-closed-by-user";
    throw e;
  };
  renderDialog();
  fireEvent.change(screen.getByLabelText(/Onaylamak için/), { target: { value: "SİL" } });
  fireEvent.click(screen.getByRole("button", { name: /Hesabımı sil/ }));
  expect(await screen.findByText(/iptal edildi/)).toBeTruthy();
});

test("hata mesajları", () => {
  const t = (k, p) => translate("en", k, p);
  expect(deletionErrorMessage({ code: "auth/user-mismatch" }, t)).toMatch(/different Google account/);
  expect(deletionErrorMessage({ message: "boom" }, t)).toMatch(/\(boom\)/);
});
