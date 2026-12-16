const googleErrors: Record<string, string> = {
  signup_disabled: "No worker account uses that Google email. Sign in with your phone number.",
  access_denied: "Google sign-in was cancelled.",
};

/** Explains the ?error= that a failed Google sign-in comes back with. */
export const googleErrorMessage = (error: unknown) =>
  typeof error === "string"
    ? (googleErrors[error] ?? "Google sign-in didn't work. Try again or use your phone number.")
    : undefined;
