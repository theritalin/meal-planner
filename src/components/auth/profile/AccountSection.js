import React, { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Typography,
} from "@mui/material";
import {
  ChevronRight as ChevronRightIcon,
  DeleteForever as DeleteForeverIcon,
  PrivacyTip as PrivacyTipIcon,
  Translate as TranslateIcon,
} from "@mui/icons-material";
import SignOutButton from "../SignOut";
import { useI18n } from "../../../i18n";
import LanguageSwitcher from "../../common/LanguageSwitcher";
import DeleteAccountDialog from "./DeleteAccountDialog";

/** Kendi profilinde gösterilen hesap ayarları bölümü. */
const AccountSection = ({ email }) => {
  const { t } = useI18n();
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <Paper
      variant="outlined"
      sx={{ borderRadius: 4, mt: 4, overflow: "hidden" }}
    >
      <Typography variant="h6" component="h2" sx={{ px: 2.5, pt: 2, pb: 1 }}>
        {t("auth.profile.account.title")}
      </Typography>
      <List disablePadding>
        <ListItem disablePadding>
          <ListItemButton component={RouterLink} to="/privacy">
            <ListItemIcon>
              <PrivacyTipIcon />
            </ListItemIcon>
            <ListItemText primary={t("auth.profile.account.privacy")} />
            <ChevronRightIcon color="action" />
          </ListItemButton>
        </ListItem>
        <ListItem sx={{ borderTop: 1, borderColor: "divider", gap: 1 }}>
          <ListItemIcon>
            <TranslateIcon />
          </ListItemIcon>
          <ListItemText primary={t("auth.profile.account.language")} />
          <LanguageSwitcher />
        </ListItem>
        <ListItem disablePadding sx={{ borderTop: 1, borderColor: "divider" }}>
          <ListItemButton onClick={() => setDeleteOpen(true)}>
            <ListItemIcon>
              <DeleteForeverIcon color="error" />
            </ListItemIcon>
            <ListItemText
              primary={t("auth.profile.account.deleteTitle")}
              primaryTypographyProps={{ color: "error.main", fontWeight: 600 }}
              secondary={t("auth.profile.account.deleteSubtitle")}
            />
            <ChevronRightIcon color="action" />
          </ListItemButton>
        </ListItem>
      </List>
      <Box sx={{ px: 2.5, py: 2, borderTop: 1, borderColor: "divider" }}>
        <SignOutButton fullWidth />
      </Box>
      <DeleteAccountDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        email={email}
      />
    </Paper>
  );
};

export default AccountSection;
