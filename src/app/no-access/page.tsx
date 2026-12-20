import { SignOutButton } from "@/components/sign-out";

export const metadata = { title: "No access yet" };

export default function NoAccess() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <img src="/logo.svg" alt="BOBonajob" className="h-8" />
      <h1 className="text-xl font-semibold">You're signed in, but not linked to a business yet</h1>
      <p className="text-sm text-mute">
        Ask Radin to send you an invite, or call or text 437-602-0069. Use the same email the invite goes to.
      </p>
      <SignOutButton />
    </main>
  );
}
