export type SignOutSteps = Readonly<{
  /** False when it did not go through: a browser without a connection, where the player stays signed in. */
  signOut: () => Promise<boolean>;
  /** Says that it did not go through; `again` is another try. */
  sayFailed: (again: () => void) => void;
  /** What follows once nobody is signed in here. */
  next: () => void;
}>;

/** Signs out and goes on. When it did not go through the player stays where they are and is offered another try. */
export async function signOutThen(steps: SignOutSteps): Promise<void> {
  if (await steps.signOut()) {
    steps.next();
    return;
  }
  steps.sayFailed(() => void signOutThen(steps));
}
