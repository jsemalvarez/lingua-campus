import type { ComponentType } from "react";
import type { Season } from "@/lib/seasons";
import type { SceneProps } from "./sceneKit";
import { ReyesScene } from "./ReyesScene";
import { BeachScene } from "./BeachScene";
import { EasterScene } from "./EasterScene";
import { AutumnScene } from "./AutumnScene";
import { WinterScene } from "./WinterScene";
import { SpringScene } from "./SpringScene";
import { HalloweenScene } from "./HalloweenScene";

/**
 * El paisaje de cada temática, para el pie del login. Navidad no tiene: lleva los
 * fuegos artificiales y las copas. La tarjeta del saludo usa otro dibujo, uno solo
 * y sin recuadro (`CARD_ART`).
 */
export const WIDE_SCENES: Partial<Record<Season, ComponentType<SceneProps>>> = {
    EPIPHANY: ReyesScene,
    SUMMER: BeachScene,
    EASTER: EasterScene,
    AUTUMN: AutumnScene,
    WINTER: WinterScene,
    SPRING: SpringScene,
    HALLOWEEN: HalloweenScene,
};
