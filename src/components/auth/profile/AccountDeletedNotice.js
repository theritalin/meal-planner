import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Alert, Snackbar } from "@mui/material";
import { useI18n } from "../../../i18n";
import { ACCOUNT_DELETED_FLAG } from "./DeleteAccountDialog";

/** Hesap silindikten sonra (bir kez) onay mesajı gösterir. */
const AccountDeletedNotice = () => {
  const { t } = useI18n();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(ACCOUNT_DELETED_FLAG) === "1") {
        window.sessionStorage.removeItem(ACCOUNT_DELETED_FLAG);
        setOpen(true);
      }
    } catch (e) {
      /* yoksay */
    }
  }, [location.pathname]);

  return (
    <Snackbar
      open={open}
      autoHideDuration={8000}
      onClose={() => setOpen(false)}
      anchorOrigin={{ vertical: "top", horizontal: "center" }}
    >
      <Alert severity="success" variant="filled" onClose={() => setOpen(false)}>
        {t("auth.deleteAccount.success")}
      </Alert>
    </Snackbar>
  );
};

export default AccountDeletedNotice;
