import { AuthShell, googleErrorMessage, SignInForm } from "@cod/ui";

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { error } = await searchParams;
  return (
    <AuthShell product="Backoffice" title="Backoffice" intro="For the head pastor and the admin.">
      <SignInForm googleError={googleErrorMessage(error)} />
    </AuthShell>
  );
}
