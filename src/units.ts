export const AU_KM = 149_597_870.7;
export const PC_AU = 206_264.806;
export const PC_LY = 3.261564;
/** Light, in kilometres a second. */
export const LIGHT = 299_792.458;
export const DAY = 86_400_000;

/** Days since J2000. */
export const daysAt = (time: number) => time / DAY + 2_440_587.5 - 2_451_545;
/** The time so many days after J2000. */
export const timeAt = (days: number) => (days + 2_451_545 - 2_440_587.5) * DAY;
/** Julian centuries since J2000. */
export const centuries = (time: number) => daysAt(time) / 36_525;
