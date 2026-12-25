import { announceBack } from "#src/lib/back-button.ts";

// Runs in the browser before the app starts, so this listener comes before the router's own.
announceBack();
