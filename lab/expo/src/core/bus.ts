/** How a test page talks to the extra screens it opens. */
export const screens: { scrollTo?: (y: number) => void; ended?: (closing: boolean) => void; ready?: () => void; detent?: (index: number) => void } = {};
