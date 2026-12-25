import { EXPEDITION as c } from "@questify/shared";
import { createContext, useContext } from "react";

/** The colour of the ground at the crossroads now, for what is cut out of a card that lies on it. */
export const GroundContext = createContext<string>(c.paper);

export const useGround = (): string => useContext(GroundContext);
