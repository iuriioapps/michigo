/** Waits for the enter transition, so axe reads the colors at full opacity. */
export async function settled(element: Element) {
    // A transition starts a frame after the element mounts; collect it only then.
    for (let frame = 0; frame < 2; frame++) {
        await new Promise(resolve => {
            requestAnimationFrame(resolve);
        });
    }
    await Promise.all(
        element
            .getAnimations({ subtree: true })
            // A spinner never finishes; only the transitions settle.
            .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
            .map(async animation => animation.finished)
    );
}
