// The directory line of the owner whose agent can be asked about a flat, or undefined (BH-284, BH-311).
import { directory } from "../directory.js";

// ponytail: before data/directory.json is read, the one demo owner of the samples stands in for it
const DEMO = [{ name: "Lindenhof Homes", kind: "landlord", domain: "lindenhof.example", demo: true }];

export const ownerOf = (flat) => flat?.ref ? (directory.lines ?? DEMO).find((line) => line.kind === "landlord" && flat.text?.includes(`Anbieter: ${line.name}`)) : undefined;
