import { createContext, useContext } from "react";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";

/** Whether what stands under a seal has its turn yet. Anywhere else everything has. */
export const TurnContext = createContext(true);

/** Turns true once a person can see what is about to move: bars that grow and numbers that count wait for it. */
export const useMyTurn = (): boolean => useAfter(useContext(TurnContext), beat.wait);
