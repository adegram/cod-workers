import { AuthShell, googleErrorMessage, SignInForm } from "@cod/ui";

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { error } = await searchParams;
  return (
    <AuthShell
      product="Workers Portal"
      title="Welcome back"
      intro="Sign in with the phone number your department registered."
    >
      <SignInForm signUp googleError={googleErrorMessage(error)} />
    </AuthShell>
  );
}
