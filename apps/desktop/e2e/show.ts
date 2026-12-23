import type { Page } from 'playwright';

import type { Screen } from './screens';

/** Opens a screen and what it is reviewed with, and waits until it is at rest. */
export async function show(window: Page, screen: Screen): Promise<void> {
    // A fresh load per screen, so one screen's view state and popups never leak into the next.
    await window.goto(`${window.url().split('#')[0] ?? ''}#${screen.path}`);
    await window.evaluate('localStorage.clear()');
    // Playwright's reload, not location.reload(): after the page's own reload it waits for a navigation that never ends.
    await window.reload();
    await window.getByRole('heading', { level: 1, name: screen.heading }).waitFor();
    await screen.open?.(window);
    // Away from what it clicked last, which may have moved, so nothing shows its hover color.
    await window.mouse.move(0, 0);
    await settled(window);
}

// Two frames for a transition to start, then until each one ends; a spinner never does.
// A string: the e2e project has no DOM types.
const settledScript = `(async () => {
    for (let frame = 0; frame < 2; frame++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
    }
    await Promise.all(
        document
            .getAnimations()
            .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
            .map(animation => animation.finished.catch(() => undefined))
    );
})()`;

/** Waits until each frame has its content and the transitions end, so the capture and axe see the colors at rest. */
export async function settled(window: Page): Promise<void> {
    // A frame, such as the card preview, loads by itself, and later than the page on a slow machine.
    for (const frame of await window.locator('iframe').all()) {
        await frame.contentFrame().locator('body > *').first().waitFor();
    }
    await window.evaluate(settledScript);
}
