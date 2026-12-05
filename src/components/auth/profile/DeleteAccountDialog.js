import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import {
  CheckCircleOutline as CheckIcon,
  DeleteForever as DeleteForeverIcon,
  RemoveCircleOutline as RemoveIcon,
} from "@mui/icons-material";
import { deleteMyAccount } from "../../../services/firebase";
import { useI18n } from "../../../i18n";
import { CONTACT_EMAIL } from "./utils";

export const ACCOUNT_DELETED_FLAG = "mp_account_deleted";

const STEP_KEYS = ["reauth", "links", "data", "account"];

/** Firebase / Google hata nesnesini kullanıcıya gösterilecek metne çevirir. */
export const deletionErrorMessage = (err, t) => {
  const code = err?.code || "";
  const msg = String(err?.message || "");
  if (
    /popup-closed|cancelled-popup|cancel/i.test(code) ||
    (!code && /cancel/i.test(msg))
  ) {
    return t("auth.deleteAccount.errors.cancelled");
  }
  if (code === "auth/user-mismatch")
    return t("auth.deleteAccount.errors.mismatch");
  if (code === "auth/popup-blocked")
    return t("auth.deleteAccount.errors.popupBlocked");
  if (code === "auth/network-request-failed" || /network/i.test(msg)) {
    return t("auth.deleteAccount.errors.network");
  }
  if (code === "auth/requires-recent-login") {
    return t("auth.deleteAccount.errors.recentLogin");
  }
  const detail = code || msg;
  return `${t("auth.deleteAccount.errors.generic")}${
    detail ? ` (${detail.slice(0, 120)})` : ""
  }`;
};

/**
 * Hesabı kalıcı olarak silme penceresi. Onay için kullanıcıdan onay kelimesini
 * yazması istenir; ardından Google ile yeniden doğrulama yapılır.
 */
const DeleteAccountDialog = ({ open, onClose, email }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(null);
  const [error, setError] = useState(null);

  const word = t("auth.deleteAccount.confirmWord");
  const confirmed =
    confirmText.trim().toLocaleUpperCase("tr-TR") ===
      word.toLocaleUpperCase("tr-TR") ||
    confirmText.trim().toUpperCase() === word.toUpperCase();

  const handleClose = () => {
    if (busy) return;
    setConfirmText("");
    setError(null);
    setStep(null);
    onClose();
  };

  const handleDelete = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteMyAccount(setStep);
      try {
        window.sessionStorage.setItem(ACCOUNT_DELETED_FLAG, "1");
      } catch (e) {
        /* yoksay */
      }
      navigate("/", { replace: true });
    } catch (err) {
      console.error("Hesap silinemedi:", err);
      setError(err);
      setStep(null);
      setBusy(false);
    }
  };

  const items = t("auth.deleteAccount.items");
  const mailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
    t("auth.profile.account.mailSubject"),
  )}&body=${encodeURIComponent(
    t("auth.profile.account.mailBody", { email: email || "" }),
  )}`;

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="sm"
      aria-labelledby="delete-account-title"
    >
      <DialogTitle
        id="delete-account-title"
        sx={{ display: "flex", alignItems: "center", gap: 1 }}
      >
        <DeleteForeverIcon color="error" />
        {t("auth.deleteAccount.title")}
      </DialogTitle>
      <DialogContent dividers>
        <Typography sx={{ mb: 1.5 }}>
          {t("auth.deleteAccount.intro")}
        </Typography>
        <List dense disablePadding sx={{ mb: 1.5 }}>
          {(Array.isArray(items) ? items : []).map((item) => (
            <ListItem key={item} disableGutters>
              <ListItemIcon sx={{ minWidth: 34 }}>
                <RemoveIcon color="error" fontSize="small" />
              </ListItemIcon>
              <ListItemText primary={item} />
            </ListItem>
          ))}
        </List>
        <Alert severity="warning" sx={{ mb: 2 }}>
          {t("auth.deleteAccount.irreversible")}
        </Alert>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t("auth.deleteAccount.savedCopiesNote")}
        </Typography>

        {busy ? (
          <List dense disablePadding aria-live="polite">
            {STEP_KEYS.map((key) => {
              const index = STEP_KEYS.indexOf(key);
              const current = STEP_KEYS.indexOf(step);
              const done = current > index || step === "done";
              const active = current === index;
              return (
                <ListItem key={key} disableGutters>
                  <ListItemIcon sx={{ minWidth: 34 }}>
                    {done ? (
                      <CheckIcon color="success" fontSize="small" />
                    ) : active ? (
                      <CircularProgress size={18} />
                    ) : (
                      <Box sx={{ width: 18 }} />
                    )}
                  </ListItemIcon>
                  <ListItemText
                    primary={t(`auth.deleteAccount.steps.${key}`)}
                    primaryTypographyProps={{
                      color: done || active ? "text.primary" : "text.secondary",
                      fontWeight: active ? 600 : 400,
                    }}
                  />
                </ListItem>
              );
            })}
          </List>
        ) : (
          <TextField
            fullWidth
            size="medium"
            label={t("auth.deleteAccount.confirmLabel", { word })}
            placeholder={word}
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            autoComplete="off"
            inputProps={{ "aria-describedby": "delete-account-reauth" }}
          />
        )}

        <Typography
          id="delete-account-reauth"
          variant="body2"
          color="text.secondary"
          sx={{ mt: 1.5 }}
        >
          {t("auth.deleteAccount.reauthHint")}
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {deletionErrorMessage(error, t)}{" "}
            {t("auth.deleteAccount.mailFallback")}{" "}
            <Link href={mailto}>{CONTACT_EMAIL}</Link>
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={handleClose} disabled={busy}>
          {t("common.actions.cancel")}
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={handleDelete}
          disabled={!confirmed || busy}
          startIcon={
            busy ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              <DeleteForeverIcon />
            )
          }
        >
          {busy
            ? t("auth.deleteAccount.deleting")
            : t("auth.deleteAccount.confirmButton")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default DeleteAccountDialog;
