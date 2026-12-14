import express, { Router, type Request, type Response } from "express";
import {
  acceptInvitationController,
  accessibleBranches,
  changePassword,
  chooseActiveBranch,
  confirmEmail,
  confirmResetOtp,
  forgotPassword,
  invitationDetails,
  login,
  logout,
  me,
  onboarding,
  register,
  resendVerification,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import { saveWalkthroughOutcome } from "../controllers/walkthrough.controller.js";
import {
  accountSecurityAction,
  accountSecurityStatus,
  accountMfaLogin,
  activeSessions,
  changePasswordDirectly,
  revokeOneSession,
  revokeSessions,
} from "../controllers/account-security.controller.js";
import {
  loginLimit,
  registerLimit,
  resetLimit,
  otpLimit,
  verificationLimit,
} from "../middleware/rate-limit.js";
import {
  changeEmailRequest,
  profile,
  saveProfile,
  serveAvatar,
  uploadAvatar,
} from "../controllers/profile.controller.js";

export const authRouter = Router();
authRouter.post("/login", ...loginLimit, login);
authRouter.post("/login/mfa", ...otpLimit, accountMfaLogin);
authRouter.post("/register", registerLimit, register);
authRouter.post("/forgot-password", ...resetLimit, forgotPassword);
authRouter.post("/forgot-password/verify", ...otpLimit, confirmResetOtp);
authRouter.post("/forgot-password/reset", ...otpLimit, changePassword);
authRouter.post("/verify-email", verificationLimit, confirmEmail);
authRouter.post(
  "/verify-email/resend",
  verificationLimit,
  authenticate,
  resendVerification,
);
authRouter.get("/invitations/:token", invitationDetails);
authRouter.post("/invitations/accept", acceptInvitationController);
authRouter.get("/me", authenticate, me);
authRouter.get("/branches", authenticate, accessibleBranches);
authRouter.post("/select-branch", authenticate, chooseActiveBranch);
authRouter.put("/walkthrough", authenticate, saveWalkthroughOutcome);
authRouter.get("/profile", authenticate, profile);
authRouter.patch("/profile", authenticate, saveProfile);
authRouter.post(
  "/profile/avatar",
  authenticate,
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp"],
    limit: "5mb",
  }),
  uploadAvatar,
);
authRouter.get("/profile/avatar/:userId", serveAvatar);
authRouter.get("/security", authenticate, accountSecurityStatus);
const securityAction = (action: string) => (req: Request, res: Response) => {
  req.params.action = action;
  void accountSecurityAction(req, res);
};
authRouter.post(
  "/security/email/start",
  authenticate,
  ...otpLimit,
  securityAction("email/start"),
);
authRouter.post(
  "/security/email/confirm",
  authenticate,
  ...otpLimit,
  securityAction("email/confirm"),
);
authRouter.post(
  "/security/password/start",
  authenticate,
  ...otpLimit,
  securityAction("password/start"),
);
authRouter.post(
  "/security/password/confirm",
  authenticate,
  ...otpLimit,
  securityAction("password/confirm"),
);
authRouter.post(
  "/security/mfa/start",
  authenticate,
  ...otpLimit,
  securityAction("mfa/start"),
);
authRouter.post(
  "/security/mfa/confirm",
  authenticate,
  ...otpLimit,
  securityAction("mfa/confirm"),
);
authRouter.post(
  "/security/mfa/disable/start",
  authenticate,
  ...otpLimit,
  securityAction("mfa/disable/start"),
);
authRouter.post(
  "/security/mfa/disable/confirm",
  authenticate,
  ...otpLimit,
  securityAction("mfa/disable/confirm"),
);
authRouter.post(
  "/profile/email-change",
  verificationLimit,
  authenticate,
  changeEmailRequest,
);
authRouter.post(
  "/security/password/direct",
  authenticate,
  ...otpLimit,
  changePasswordDirectly,
);
authRouter.get("/sessions", authenticate, activeSessions);
authRouter.delete("/sessions", authenticate, revokeSessions);
authRouter.delete("/sessions/:id", authenticate, revokeOneSession);
authRouter.post("/onboarding", authenticate, onboarding);
authRouter.post("/logout", logout);
